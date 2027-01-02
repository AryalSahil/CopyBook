import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getValidAdminSession, registerAdminAuthRoutes } from './server/adminAuth';
import { checkFeatureOrMaintenance, registerControlPlaneRoutes } from './server/controlPlane';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
    return null;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw Object.assign(new Error('Firebase project is not configured.'), { status: 503 });
  }
  const app = getApps().length ? getApp() : initializeAdminApp({ projectId });
  return getAdminAuth(app);
}

async function verifyBearerIdToken(req: express.Request) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw Object.assign(new Error('Missing Authorization Bearer token.'), { status: 401 });
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length < 20) {
    throw Object.assign(new Error('Invalid Authorization Bearer token.'), { status: 401 });
  }
  const adminAuth = getFirebaseAdminAuth();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      throw Object.assign(new Error('Email verification is required for admin operations.'), {
        status: 403,
      });
    }
    return decoded;
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 403) throw err;
    throw Object.assign(new Error('Invalid or expired Firebase ID token.'), { status: 401 });
  }
}

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB raw file limit
const INLINE_UPLOAD_LIMIT = 10 * 1024 * 1024; // Use Files API above 10 MB
const MAX_ZIP_UNCOMPRESSED = 25 * 1024 * 1024; // Zip-bomb safety cap

const ALLOWED_ASPECT_RATIOS = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
] as const;

const ALLOWED_IMAGE_SIZES = ['1K', '2K', '4K'] as const;

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const ALLOWED_MIMES = new Set(Object.values(MIME_BY_EXT));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error('GEMINI_API_KEY is not configured in Settings > Secrets.'), {
      status: 503,
      code: 'MISSING_API_KEY',
    });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function stripXmlTags(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/a:p>/g, '\n')
      .replace(/<\/row>/g, '\n')
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br\/>/g, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim()
  );
}

/**
 * Safe fallback extractor for OOXML (.docx, .xlsx, .pptx) when an upstream
 * endpoint declines a binary Office MIME type. Bounded against zip bombs.
 */
async function extractOfficeText(buffer: Buffer, ext: string): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  let totalRead = 0;
  const parts: string[] = [];

  const readEntry = async (name: string): Promise<string> => {
    const file = zip.file(name);
    if (!file) return '';
    const content = await file.async('string');
    totalRead += content.length;
    if (totalRead > MAX_ZIP_UNCOMPRESSED) {
      throw new Error('Document exceeds safe expansion limit.');
    }
    return content;
  };

  if (ext === '.docx') {
    const docXml = await readEntry('word/document.xml');
    if (docXml) parts.push(stripXmlTags(docXml));
    const notesXml = await readEntry('word/footnotes.xml');
    if (notesXml) parts.push('\nFootnotes:\n' + stripXmlTags(notesXml));
  } else if (ext === '.pptx') {
    const slideNames = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
      .sort((a, b) => {
        const na = Number(a.match(/(\d+)/)?.[1] ?? 0);
        const nb = Number(b.match(/(\d+)/)?.[1] ?? 0);
        return na - nb;
      });
    for (const s of slideNames) {
      const slideNum = s.match(/(\d+)/)?.[1] ?? '';
      const xml = await readEntry(s);
      if (xml) {
        parts.push(`--- Slide ${slideNum} ---\n${stripXmlTags(xml)}`);
      }
    }
  } else if (ext === '.xlsx') {
    const sharedStringsXml = await readEntry('xl/sharedStrings.xml');
    const sharedStrings: string[] = [];
    if (sharedStringsXml) {
      const matches = sharedStringsXml.match(/<si[\s\S]*?<\/si>/g) ?? [];
      for (const m of matches) {
        sharedStrings.push(stripXmlTags(m).replace(/\n/g, ' ').trim());
      }
    }
    const sheetNames = Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
      .sort();
    for (const sheetPath of sheetNames) {
      const sheetXml = await readEntry(sheetPath);
      const sheetRows: string[] = [];
      const rowMatches = sheetXml.match(/<row[\s\S]*?<\/row>/g) ?? [];
      for (const rowXml of rowMatches.slice(0, 400)) {
        const cells: string[] = [];
        const cellMatches = rowXml.match(/<c\b[\s\S]*?<\/c>/g) ?? [];
        for (const cXml of cellMatches) {
          const isShared = /\bt="s"/.test(cXml);
          const vMatch = cXml.match(/<v>([\s\S]*?)<\/v>/);
          const isInline = cXml.match(/<is>([\s\S]*?)<\/is>/);
          if (vMatch) {
            const val = vMatch[1];
            cells.push(isShared ? sharedStrings[Number(val)] ?? val : val);
          } else if (isInline) {
            cells.push(stripXmlTags(isInline[1]));
          } else {
            cells.push('');
          }
        }
        if (cells.some((c) => c.trim().length > 0)) {
          sheetRows.push(cells.join(' | '));
        }
      }
      if (sheetRows.length > 0) {
        const label = sheetPath.match(/sheet(\d+)/i)?.[1] ?? '';
        parts.push(`--- Sheet ${label} ---\n${sheetRows.join('\n')}`);
      }
    }
  }

  return parts.join('\n\n').slice(0, 120000).trim();
}

function buildAnalysisInstruction(mode: string, question?: string): string {
  switch (mode) {
    case 'summary':
      return 'Summarize this study document clearly for a college student. Include: 1) Core thesis or topic overview, 2) Key concepts and definitions as concise bullets, 3) Important formulas, dates, or facts, and 4) Quick review takeaways. Return clean, well-structured Markdown.';
    case 'extract':
      return 'Extract all structured data from this document (tables, key metrics, comparisons, definitions, chronological lists, or formulas). Format tables using clean Markdown tables and group sections under clear headings. Ground everything strictly in the uploaded file.';
    case 'notes':
      return 'Convert the uploaded document into crisp, exam-ready Cornell-style study notes. Provide a short Topic Heading, a bulleted list of Cue Questions / Keywords, detailed structured Main Notes with bold key terms, and a 2-3 sentence Summary at the bottom.';
    case 'qa':
    default: {
      const q = (question || '').trim().slice(0, 2000);
      return q
        ? `Answer the following question strictly grounded in the uploaded document. Cite specific sections, slide numbers, page details, or values when present. If the document does not contain the answer, say so clearly.\n\nQuestion: ${q}`
        : 'Provide a concise overview of the uploaded document and suggest 5 useful study questions a student could ask about it.';
    }
  }
}

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusHint = (err as { status?: number })?.status;
  const lower = raw.toLowerCase();

  if (statusHint === 503 && lower.includes('gemini_api_key')) {
    return { status: 503, code: 'MISSING_API_KEY', message: raw };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || statusHint === 403) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'API access denied. Check your API key or billing tier in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('quota') || statusHint === 429) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Gemini quota limit reached. For paid-tier models, select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || statusHint === 404) {
    return { status: 404, code: 'NOT_FOUND', message: `Requested model was not found: ${raw}` };
  }
  return {
    status: statusHint && statusHint >= 400 && statusHint < 600 ? statusHint : 500,
    code: 'GEMINI_ERROR',
    message: raw.slice(0, 400) || 'Upstream AI request failed.',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Dedicated password-based admin authentication & session management
  registerAdminAuthRoutes(app);
  // Server-authoritative maintenance mode, feature flags, security logs & session controls
  registerControlPlaneRoutes(app, verifyBearerIdToken);

  // Server-side Firebase ID token verification (no IAM required on Starter Tier)
  app.post('/api/admin/verify', async (req, res) => {
    try {
      const adminSession = getValidAdminSession(req);
      const decoded = await verifyBearerIdToken(req);
      return res.json({
        verified: true,
        adminSessionActive: Boolean(adminSession),
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified: Boolean(decoded.email_verified),
        mode: 'firestore-rules-rbac',
      });
    } catch (err) {
      const status = (err as { status?: number })?.status || 401;
      const message = err instanceof Error ? err.message : 'Unauthorized.';
      return res.status(status).json({ verified: false, error: message });
    }
  });

  app.get('/api/admin/capabilities', async (req, res) => {
    try {
      const adminSession = getValidAdminSession(req);
      if (adminSession) {
        return res.json({
          sessionAuthenticated: true,
          idTokenVerification: true,
          firestoreRulesRbac: true,
          authLevelUserDeletion: false,
          customTokenClaims: false,
          note: 'Password-based admin session and server-side Firebase ID token verification are active. Account suspension, disablement, soft-deletion, roles, settings, announcements, and immutable audit logs are enforced via Firestore Security Rules. Firebase Auth-level user deletion and custom claims require upgrading to a user-owned Google Cloud project with IAM roles.',
        });
      }
      const decoded = await verifyBearerIdToken(req);
      return res.json({
        uid: decoded.uid,
        sessionAuthenticated: false,
        idTokenVerification: true,
        firestoreRulesRbac: true,
        authLevelUserDeletion: false,
        customTokenClaims: false,
        note: 'Server-side ID token verification is active. Account suspension, disablement, soft-deletion, roles, settings, announcements, and immutable audit logs are enforced via Firestore Security Rules. Firebase Auth-level user deletion and custom claims require upgrading to a user-owned Google Cloud project with IAM roles.',
      });
    } catch (err) {
      const status = (err as { status?: number })?.status || 401;
      const message = err instanceof Error ? err.message : 'Unauthorized.';
      return res.status(status).json({ error: message });
    }
  });

  // Document & File Analysis using gemini-helium
  app.post('/api/gemini/analyze-doc', async (req, res) => {
    const gate = checkFeatureOrMaintenance(req, 'editor');
    if (!gate.allowed) {
      return res.status(gate.status).json({ error: gate.message, code: gate.code });
    }
    try {
      const { fileName, mimeType: rawMime, base64Data, mode = 'summary', question = '' } = req.body ?? {};

      if (typeof fileName !== 'string' || !fileName.trim() || fileName.length > 240) {
        return res.status(400).json({ error: 'Invalid file name.' });
      }
      if (typeof base64Data !== 'string' || base64Data.length < 16) {
        return res.status(400).json({ error: 'Missing file data.' });
      }
      if (!['summary', 'extract', 'qa', 'notes'].includes(String(mode))) {
        return res.status(400).json({ error: 'Invalid analysis mode.' });
      }

      const ext = path.extname(fileName).toLowerCase();
      const normalizedMime =
        typeof rawMime === 'string' && ALLOWED_MIMES.has(rawMime)
          ? rawMime
          : MIME_BY_EXT[ext] ?? '';

      if (!normalizedMime || !ALLOWED_MIMES.has(normalizedMime)) {
        return res.status(400).json({
          error: 'Unsupported file type. Please upload a PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file.',
        });
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({
          error: 'File must be non-empty and under 20 MB.',
        });
      }

      const ai = getGeminiClient();
      const prompt = buildAnalysisInstruction(String(mode), typeof question === 'string' ? question : '');
      const systemInstruction =
        'You are CopyBook Study Assistant, a careful academic tutor. Base every claim strictly on the uploaded document. Use clean Markdown formatting with headings, bullet points, bold key terms, and tables where helpful. Avoid meta-commentary.';

      let outputText = '';
      let usedFallback = false;

      try {
        let docBlock:
          | { type: 'document'; mime_type: string; data: string }
          | { type: 'document'; mime_type: string; uri: string };

        if (buffer.length > INLINE_UPLOAD_LIMIT) {
          const uploaded = await ai.files.upload({
            file: new Blob([new Uint8Array(buffer)], { type: normalizedMime }),
            config: { mimeType: normalizedMime, displayName: path.basename(fileName).slice(0, 100) },
          });
          if (!uploaded.uri) {
            throw new Error('Large file upload did not return a URI.');
          }
          docBlock = {
            type: 'document',
            mime_type: normalizedMime,
            uri: uploaded.uri,
          };
        } else {
          docBlock = {
            type: 'document',
            mime_type: normalizedMime,
            data: cleanBase64,
          };
        }

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: [
            docBlock,
            { type: 'text', text: prompt },
          ],
          store: false,
        });
        outputText = interaction.output_text ?? '';
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const isOffice = ext === '.docx' || ext === '.xlsx' || ext === '.pptx';
        const isMimeRejection =
          /mime|unsupported|invalid_argument|cannot process|format/i.test(msg);

        if (isOffice && isMimeRejection) {
          const extracted = await extractOfficeText(buffer, ext);
          if (!extracted) {
            throw new Error('No readable text could be extracted from the uploaded Office document.');
          }
          usedFallback = true;
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: systemInstruction,
            input: `Uploaded file: ${path.basename(fileName)}\n\nExtracted Document Content:\n${extracted}\n\n---\n\n${prompt}`,
            store: false,
          });
          outputText = interaction.output_text ?? '';
        } else {
          throw primaryErr;
        }
      }

      if (!outputText.trim()) {
        return res.status(502).json({ error: 'No analysis text was returned for this document.' });
      }

      return res.json({
        analysis: outputText.trim(),
        fileName: path.basename(fileName),
        mimeType: normalizedMime,
        fileSize: buffer.length,
        mode,
        extractionFallback: usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Image / Diagram Generation with aspect-ratio control (gemini-nano-banana-3)
  app.post('/api/gemini/generate-image', async (req, res) => {
    const gate = checkFeatureOrMaintenance(req, 'imageUpload');
    if (!gate.allowed) {
      return res.status(gate.status).json({ error: gate.message, code: gate.code });
    }
    try {
      const { prompt, aspectRatio = '4:3', imageSize = '1K' } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1500) {
        return res.status(400).json({ error: 'Please enter a valid description (up to 1500 characters).' });
      }
      if (!ALLOWED_ASPECT_RATIOS.includes(aspectRatio)) {
        return res.status(400).json({ error: 'Unsupported aspect ratio.' });
      }
      if (!ALLOWED_IMAGE_SIZES.includes(imageSize)) {
        return res.status(400).json({ error: 'Unsupported image resolution.' });
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-3',
        input: prompt.trim(),
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
          image_size: imageSize,
        },
        store: false,
      });

      const img = interaction.output_image;
      if (!img?.data) {
        return res.status(502).json({
          error: 'No image data was returned. Ensure a billing-enabled API key is configured for gemini-nano-banana-3 in Settings > Secrets.',
          code: 'NO_IMAGE_OUTPUT',
        });
      }

      const mimeType = img.mime_type || 'image/png';
      return res.json({
        imageUrl: `data:${mimeType};base64,${img.data}`,
        mimeType,
        aspectRatio,
        imageSize,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      const userMessage =
        mapped.code === 'PERMISSION_DENIED' || mapped.code === 'QUOTA_EXCEEDED'
          ? 'Image generation with gemini-nano-banana-3 requires a paid API key. Select a billing-enabled key in Settings > Secrets, or upload a local image directly.'
          : mapped.message;
      return res.status(mapped.status).json({ error: userMessage, code: mapped.code });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CopyBook server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
