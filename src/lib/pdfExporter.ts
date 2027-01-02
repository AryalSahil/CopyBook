import { jsPDF } from 'jspdf';
import { Notebook, NotebookPage } from '../types/notebook';
import {
  PaperLayout,
  cssPxToPt,
  getAlignedLineHeightPx,
  getBlockSpacingLines,
  getPaperLayout,
  pxToMm,
} from './paperLayout';
import { sanitizeHtml } from './sanitize';

export interface PdfExportOptions {
  notebook: Notebook;
  pages: NotebookPage[];
  selectedPageNumbers: number[];
  includeCover: boolean;
  includePageNumbers: boolean;
  paperStyle?: 'white' | 'dark';
}

interface TextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: [number, number, number];
  bgColor: [number, number, number] | null;
  fontFamily: 'helvetica' | 'times' | 'courier';
  fontSizePt: number;
  lineHeightMm: number;
}

function parseColor(
  cssColor: string | null | undefined,
  fallback: [number, number, number]
): [number, number, number] {
  if (!cssColor) return fallback;
  const s = cssColor.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) {
    return [
      parseInt(s.slice(1, 3), 16),
      parseInt(s.slice(3, 5), 16),
      parseInt(s.slice(5, 7), 16),
    ];
  }
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return [
      parseInt(s[1] + s[1], 16),
      parseInt(s[2] + s[2], 16),
      parseInt(s[3] + s[3], 16),
    ];
  }
  const rgbMatch = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (rgbMatch) {
    if (rgbMatch[4] !== undefined && Number(rgbMatch[4]) === 0) return fallback;
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return fallback;
}

function parseOptionalBgColor(cssColor: string | null | undefined): [number, number, number] | null {
  if (!cssColor) return null;
  const s = cssColor.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none' || s === 'inherit' || s === 'initial') return null;
  if (s === 'rgba(0, 0, 0, 0)' || s === 'rgba(0,0,0,0)') return null;
  const rgbMatch = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (rgbMatch && rgbMatch[4] !== undefined && Number(rgbMatch[4]) <= 0.02) return null;
  return parseColor(cssColor, [255, 255, 255]);
}

function mapFontFamily(
  cssFamily: string | undefined,
  fallback: 'helvetica' | 'times' | 'courier' = 'helvetica'
): 'helvetica' | 'times' | 'courier' {
  const f = (cssFamily || '').toLowerCase();
  if (!f) return fallback;
  if (f.includes('mono') || f.includes('courier') || f.includes('jetbrains')) return 'courier';
  if (f.includes('lora') || f.includes('georgia') || f.includes('times') || f.includes('serif')) {
    return 'times';
  }
  if (f.includes('sans') || f.includes('arial') || f.includes('jakarta') || f.includes('caveat')) {
    return 'helvetica';
  }
  return fallback;
}

function getFontStyle(bold: boolean, italic: boolean): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  if (bold && italic) return 'bolditalic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'normal';
}

function parseCssFontSizePx(raw: string | null | undefined, basePx: number): number | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  const pxMatch = s.match(/^([\d.]+)px$/);
  if (pxMatch) return Number(pxMatch[1]);
  const ptMatch = s.match(/^([\d.]+)pt$/);
  if (ptMatch) return Number(ptMatch[1]) / 0.75;
  const emMatch = s.match(/^([\d.]+)em$/);
  if (emMatch) return Number(emMatch[1]) * basePx;
  return null;
}

function collectRuns(
  node: Node,
  state: Omit<TextRun, 'text'>,
  basePx: number,
  out: TextRun[]
) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (text) {
      out.push({ ...state, text });
    }
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    out.push({ ...state, text: '\n' });
    return;
  }

  const next = { ...state };
  if (
    tag === 'strong' ||
    tag === 'b' ||
    el.style.fontWeight === 'bold' ||
    Number(el.style.fontWeight) >= 600
  ) {
    next.bold = true;
  }
  if (tag === 'em' || tag === 'i' || el.style.fontStyle === 'italic') {
    next.italic = true;
  }
  if (tag === 'u' || el.style.textDecoration?.includes('underline')) {
    next.underline = true;
  }
  if (
    tag === 's' ||
    tag === 'strike' ||
    tag === 'del' ||
    el.style.textDecoration?.includes('line-through')
  ) {
    next.strike = true;
  }
  if (tag === 'code' || tag === 'pre') {
    next.fontFamily = 'courier';
  }
  if (el.style.fontFamily) {
    next.fontFamily = mapFontFamily(el.style.fontFamily, next.fontFamily);
  }
  const fontFaceAttr = el.getAttribute('face');
  if (fontFaceAttr) {
    next.fontFamily = mapFontFamily(fontFaceAttr, next.fontFamily);
  }
  if (el.style.fontSize) {
    const parsedPx = parseCssFontSizePx(el.style.fontSize, basePx);
    if (parsedPx && parsedPx >= 8 && parsedPx <= 48) {
      next.fontSizePt = cssPxToPt(parsedPx);
      next.lineHeightMm = pxToMm(getAlignedLineHeightPx(parsedPx));
    }
  }
  if (el.style.color) {
    next.color = parseColor(el.style.color, next.color);
  }
  const fontAttrColor = el.getAttribute('color');
  if (fontAttrColor) {
    next.color = parseColor(fontAttrColor, next.color);
  }
  const bg = parseOptionalBgColor(el.style.backgroundColor || el.style.background);
  if (bg) {
    next.bgColor = bg;
  }

  el.childNodes.forEach((child) => collectRuns(child, next, basePx, out));
}

function drawPaperTemplate(
  doc: jsPDF,
  notebook: Notebook,
  layout: PaperLayout,
  headerDate: string | undefined,
  pageNum: number,
  totalPages: number,
  includePageNumbers: boolean,
  isDarkPaper: boolean
) {
  const { mmWidth: pageW, mmHeight: pageH, headerHMm, bodyHeightMm, lineHeightMm, lineCount } = layout;

  // Paper background
  if (isDarkPaper) {
    doc.setFillColor(20, 26, 36);
  } else {
    doc.setFillColor(255, 255, 255);
  }
  doc.rect(0, 0, pageW, pageH, 'F');

  if (notebook.template === 'ruled') {
    // Double rose-red top header border matching CSS border-double
    doc.setDrawColor(isDarkPaper ? 232 : 220, isDarkPaper ? 110 : 96, isDarkPaper ? 110 : 96);
    doc.setLineWidth(0.28);
    doc.line(0, headerHMm - 0.8, pageW, headerHMm - 0.8);
    doc.setLineWidth(0.2);
    doc.line(0, headerHMm, pageW, headerHMm);

    // Exact N complete horizontal blue ruled lines across full page width
    if (isDarkPaper) {
      doc.setDrawColor(96, 165, 250);
    } else {
      doc.setDrawColor(135, 178, 226);
    }
    doc.setLineWidth(0.18);
    for (let i = 1; i <= lineCount; i++) {
      const ruleY = headerHMm + i * lineHeightMm;
      doc.line(0, ruleY, pageW, ruleY);
    }

    // Left vertical red margin line running full sheet height
    doc.setDrawColor(isDarkPaper ? 232 : 220, isDarkPaper ? 110 : 96, isDarkPaper ? 110 : 96);
    doc.setLineWidth(0.3);
    doc.line(layout.marginLineXMm, 0, layout.marginLineXMm, pageH);
  } else if (notebook.template === 'grid') {
    const minorStep = pxToMm(20);
    const majorStep = pxToMm(100);
    doc.setDrawColor(isDarkPaper ? 56 : 200, isDarkPaper ? 82 : 218, isDarkPaper ? 118 : 238);
    doc.setLineWidth(0.12);
    for (let x = layout.contentLeftMm; x <= pageW - layout.contentRightMm + 0.1; x += minorStep) {
      doc.line(x, headerHMm, x, headerHMm + bodyHeightMm);
    }
    for (let y = headerHMm; y <= headerHMm + bodyHeightMm + 0.1; y += minorStep) {
      doc.line(layout.contentLeftMm, y, pageW - layout.contentRightMm, y);
    }
    doc.setDrawColor(isDarkPaper ? 82 : 164, isDarkPaper ? 118 : 192, isDarkPaper ? 168 : 222);
    doc.setLineWidth(0.2);
    for (let x = layout.contentLeftMm; x <= pageW - layout.contentRightMm + 0.1; x += majorStep) {
      doc.line(x, headerHMm, x, headerHMm + bodyHeightMm);
    }
    for (let y = headerHMm; y <= headerHMm + bodyHeightMm + 0.1; y += majorStep) {
      doc.line(layout.contentLeftMm, y, pageW - layout.contentRightMm, y);
    }
    doc.setDrawColor(isDarkPaper ? 71 : 203, isDarkPaper ? 85 : 213, isDarkPaper ? 105 : 225);
    doc.setLineWidth(0.2);
    doc.line(0, headerHMm, pageW, headerHMm);
  } else if (notebook.template === 'dotted') {
    const step = lineHeightMm;
    doc.setFillColor(isDarkPaper ? 100 : 148, isDarkPaper ? 128 : 163, isDarkPaper ? 168 : 184);
    for (let x = layout.contentLeftMm + step / 2; x <= pageW - layout.contentRightMm; x += step) {
      for (let y = headerHMm + step / 2; y <= headerHMm + bodyHeightMm; y += step) {
        doc.circle(x, y, 0.25, 'F');
      }
    }
    doc.setDrawColor(isDarkPaper ? 71 : 203, isDarkPaper ? 85 : 213, isDarkPaper ? 105 : 225);
    doc.setLineWidth(0.2);
    doc.line(0, headerHMm, pageW, headerHMm);
  } else if (notebook.template === 'cornell') {
    const { cueRightXMm, summaryTopYMm } = layout;

    // Header separator
    doc.setDrawColor(isDarkPaper ? 148 : 100, isDarkPaper ? 163 : 116, isDarkPaper ? 184 : 139);
    doc.setLineWidth(0.32);
    doc.line(0, headerHMm, pageW, headerHMm);

    // Exact N complete horizontal blue ruled lines in main notes column
    if (isDarkPaper) {
      doc.setDrawColor(96, 165, 250);
    } else {
      doc.setDrawColor(135, 178, 226);
    }
    doc.setLineWidth(0.16);
    for (let i = 1; i <= lineCount; i++) {
      const ruleY = headerHMm + i * lineHeightMm;
      doc.line(cueRightXMm, ruleY, pageW, ruleY);
    }

    // Cue vertical divider in rose-red
    doc.setDrawColor(isDarkPaper ? 232 : 220, isDarkPaper ? 110 : 96, isDarkPaper ? 110 : 96);
    doc.setLineWidth(0.3);
    doc.line(cueRightXMm, headerHMm, cueRightXMm, summaryTopYMm);

    // Summary top horizontal divider
    doc.setDrawColor(isDarkPaper ? 148 : 100, isDarkPaper ? 163 : 116, isDarkPaper ? 184 : 139);
    doc.setLineWidth(0.3);
    doc.line(0, summaryTopYMm, pageW, summaryTopYMm);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(isDarkPaper ? 160 : 148, isDarkPaper ? 174 : 163, isDarkPaper ? 192 : 184);
    doc.text('CUES & QUESTIONS', 4.5, headerHMm + 4.5);
    doc.text('SUMMARY', 6, summaryTopYMm + 5);
  } else {
    // Blank template subtle header rule
    doc.setDrawColor(isDarkPaper ? 71 : 226, isDarkPaper ? 85 : 232, isDarkPaper ? 105 : 240);
    doc.setLineWidth(0.2);
    doc.line(0, headerHMm, pageW, headerHMm);
  }

  // Top running header aligned with editor header padding
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(isDarkPaper ? 180 : 100, isDarkPaper ? 194 : 116, isDarkPaper ? 212 : 139);
  const leftLabel = notebook.subject ? `${notebook.subject} — ${notebook.title}` : notebook.title;
  doc.text(leftLabel.slice(0, 62), layout.contentLeftMm, headerHMm - 3.2);

  if (headerDate) {
    doc.text(`Date: ${headerDate}`, pageW - layout.contentRightMm, headerHMm - 3.2, {
      align: 'right',
    });
  }

  // Footer centered inside footer zone matching editor sheet
  const footerCenterY = pageH - layout.footerHMm / 2 + 1;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(isDarkPaper ? 148 : 148, isDarkPaper ? 163 : 163, isDarkPaper ? 184 : 184);
  doc.text(notebook.paperSize, 8.5, footerCenterY);
  if (includePageNumbers) {
    doc.setTextColor(isDarkPaper ? 180 : 100, isDarkPaper ? 194 : 116, isDarkPaper ? 212 : 139);
    doc.text(`Page ${pageNum} of ${totalPages}`, pageW / 2, footerCenterY, { align: 'center' });
  }
}

function drawCoverPage(doc: jsPDF, notebook: Notebook, pageW: number, pageH: number) {
  const coverRgb = parseColor(notebook.coverColor, [30, 58, 95]);
  const accentRgb = parseColor(notebook.coverAccent, [147, 197, 253]);

  doc.setFillColor(coverRgb[0], coverRgb[1], coverRgb[2]);
  doc.rect(0, 0, pageW, pageH, 'F');

  const spineRgb: [number, number, number] = [
    Math.max(0, coverRgb[0] - 20),
    Math.max(0, coverRgb[1] - 20),
    Math.max(0, coverRgb[2] - 20),
  ];
  doc.setFillColor(spineRgb[0], spineRgb[1], spineRgb[2]);
  doc.rect(0, 0, 14, pageH, 'F');

  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.setLineWidth(0.35);
  doc.rect(24, 22, pageW - 38, pageH - 44);

  const labelW = pageW - 64;
  const labelX = 37;
  const labelY = pageH * 0.24;
  const labelH = 92;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(labelX, labelY, labelW, labelH, 2.5, 2.5, 'F');

  doc.setDrawColor(coverRgb[0], coverRgb[1], coverRgb[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(labelX + 3, labelY + 3, labelW - 6, labelH - 6, 1.5, 1.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(coverRgb[0], coverRgb[1], coverRgb[2]);
  doc.text((notebook.subject || 'NOTEBOOK').toUpperCase(), pageW / 2, labelY + 18, {
    align: 'center',
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(notebook.title || 'Untitled Copy', labelW - 24);
  doc.text(titleLines.slice(0, 2), pageW / 2, labelY + 39, { align: 'center' });

  if (notebook.description) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    const descLines = doc.splitTextToSize(notebook.description, labelW - 28);
    doc.text(descLines.slice(0, 2), pageW / 2, labelY + 66, { align: 'center' });
  }

  const infoY = pageH * 0.66;
  const rows: [string, string][] = [];
  if (notebook.studentName) rows.push(['Student', notebook.studentName]);
  if (notebook.institution) rows.push(['Institution', notebook.institution]);
  if (notebook.semester) rows.push(['Semester', notebook.semester]);
  if (notebook.academicYear) rows.push(['Academic Year', notebook.academicYear]);

  let y = infoY;
  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(label, 38, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(val.slice(0, 52), 78, y);

    doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.setLineWidth(0.18);
    doc.line(78, y + 2, pageW - 32, y + 2);
    y += 13;
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.text(
    `${notebook.paperSize} · ${notebook.template.toUpperCase()} · ${notebook.pageCount} PAGES`,
    pageW / 2,
    pageH - 30,
    { align: 'center' }
  );
}

interface RenderContext {
  doc: jsPDF;
  baseFont: 'helvetica' | 'times' | 'courier';
  baseFontSizePx: number;
  baseFontSizePt: number;
  lineHeightMm: number;
  baselineAboveRuleMm: number;
  gridOriginY: number;
  maxY: number;
  isDarkPaper: boolean;
}

/** Snaps any vertical Y coordinate (top of a block) up to the next ruled line band top. */
function snapBandTopY(ctx: RenderContext, rawTopY: number): number {
  const offset = rawTopY - ctx.gridOriginY;
  if (offset <= 0.05) return ctx.gridOriginY;
  const bands = Math.ceil((offset - 0.15) / ctx.lineHeightMm);
  return ctx.gridOriginY + bands * ctx.lineHeightMm;
}

function renderRunsBand(
  ctx: RenderContext,
  runs: TextRun[],
  x: number,
  maxW: number,
  bandTopRef: { topY: number },
  align: 'left' | 'center' | 'right' | 'justify',
  blockLineHeightMm?: number
) {
  const { doc } = ctx;

  interface Token {
    text: string;
    run: TextRun;
    isNewline: boolean;
    width: number;
  }

  const tokens: Token[] = [];
  for (const run of runs) {
    const pieces = run.text.split(/(\n)/);
    for (const p of pieces) {
      if (p === '\n') {
        tokens.push({ text: '', run, isNewline: true, width: 0 });
      } else if (p.length > 0) {
        const sub = p.split(/(\s+)/).filter((s) => s.length > 0);
        for (const s of sub) {
          doc.setFont(run.fontFamily, getFontStyle(run.bold, run.italic));
          doc.setFontSize(run.fontSizePt);
          tokens.push({ text: s, run, isNewline: false, width: doc.getTextWidth(s) });
        }
      }
    }
  }

  const lines: Token[][] = [[]];
  let curW = 0;

  for (const tok of tokens) {
    if (tok.isNewline) {
      lines.push([]);
      curW = 0;
      continue;
    }
    const isSpace = /^\s+$/.test(tok.text);
    if (curW === 0 && isSpace) continue;

    if (curW + tok.width > maxW && curW > 0 && !isSpace) {
      lines.push([tok]);
      curW = tok.width;
    } else {
      lines[lines.length - 1].push(tok);
      curW += tok.width;
    }
  }

  for (let lIdx = 0; lIdx < lines.length; lIdx++) {
    const lineTokens = lines[lIdx];
    while (lineTokens.length > 0 && /^\s+$/.test(lineTokens[lineTokens.length - 1].text)) {
      lineTokens.pop();
    }

    // Choose exact multiple of lineHeightMm for this line
    let stepMm = blockLineHeightMm ?? ctx.lineHeightMm;
    for (const tok of lineTokens) {
      if (tok.run.lineHeightMm > stepMm) stepMm = tok.run.lineHeightMm;
    }
    const bands = Math.max(1, Math.round(stepMm / ctx.lineHeightMm));
    stepMm = bands * ctx.lineHeightMm;

    if (bandTopRef.topY + stepMm > ctx.maxY + 0.5) break;

    const baselineY = bandTopRef.topY + stepMm - ctx.baselineAboveRuleMm;
    const totalLineW = lineTokens.reduce((acc, t) => acc + t.width, 0);
    const spaceTokens = lineTokens.filter((t) => /^\s+$/.test(t.text));
    const isLastLine = lIdx === lines.length - 1;
    const useJustify = align === 'justify' && !isLastLine && spaceTokens.length > 0 && totalLineW < maxW;
    const extraSpacePerGap = useJustify ? (maxW - totalLineW) / spaceTokens.length : 0;

    let drawX = x;
    if (align === 'center') drawX = x + Math.max(0, (maxW - totalLineW) / 2);
    else if (align === 'right') drawX = x + Math.max(0, maxW - totalLineW);

    for (const tok of lineTokens) {
      const isSpace = /^\s+$/.test(tok.text);
      const tokenDrawW = tok.width + (isSpace && useJustify ? extraSpacePerGap : 0);

      // Highlight background rectangle drawn neatly within the line band
      if (tok.run.bgColor && !/^\s*$/.test(tok.text)) {
        const bgH = Math.max(3.6, tok.run.fontSizePt * 0.44);
        doc.setFillColor(tok.run.bgColor[0], tok.run.bgColor[1], tok.run.bgColor[2]);
        doc.rect(drawX, baselineY - bgH * 0.78, tokenDrawW, bgH, 'F');
      }

      if (!isSpace) {
        doc.setFont(tok.run.fontFamily, getFontStyle(tok.run.bold, tok.run.italic));
        doc.setFontSize(tok.run.fontSizePt);
        doc.setTextColor(tok.run.color[0], tok.run.color[1], tok.run.color[2]);
        doc.text(tok.text, drawX, baselineY);

        if (tok.run.underline) {
          doc.setDrawColor(tok.run.color[0], tok.run.color[1], tok.run.color[2]);
          doc.setLineWidth(0.2);
          doc.line(drawX, baselineY + 0.55, drawX + tok.width, baselineY + 0.55);
        }
        if (tok.run.strike) {
          doc.setDrawColor(tok.run.color[0], tok.run.color[1], tok.run.color[2]);
          doc.setLineWidth(0.2);
          doc.line(drawX, baselineY - tok.run.fontSizePt * 0.11, drawX + tok.width, baselineY - tok.run.fontSizePt * 0.11);
        }
      }
      drawX += tokenDrawW;
    }

    bandTopRef.topY += stepMm;
  }
}

async function resolveImageForPdf(
  src: string
): Promise<{ dataUrl: string; w: number; h: number; format: 'PNG' | 'JPEG' } | null> {
  const loadFromSrc = (url: string) =>
    new Promise<{ w: number; h: number; format: 'PNG' | 'JPEG' } | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const format =
          url.toLowerCase().includes('image/jpeg') || url.toLowerCase().includes('.jpg')
            ? 'JPEG'
            : 'PNG';
        resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300, format });
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });

  if (src.startsWith('data:image/')) {
    const dims = await loadFromSrc(src);
    return dims ? { dataUrl: src, ...dims } : null;
  }

  if (src.startsWith('https://') || src.startsWith('http://')) {
    try {
      const resp = await fetch(src, { mode: 'cors' });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (!dataUrl) return null;
      const dims = await loadFromSrc(dataUrl);
      return dims ? { dataUrl, ...dims } : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function renderHtmlIntoBox(
  ctx: RenderContext,
  html: string,
  boxX: number,
  boxTopY: number,
  boxW: number,
  boxMaxY: number
) {
  const safe = sanitizeHtml(html || '');
  const container = document.createElement('div');
  container.innerHTML = safe;

  const bandTopRef = { topY: boxTopY };
  const localCtx: RenderContext = { ...ctx, gridOriginY: boxTopY, maxY: boxMaxY };
  const defaultInk: [number, number, number] = ctx.isDarkPaper ? [230, 237, 245] : [26, 34, 51];
  const baseLineMm = pxToMm(getAlignedLineHeightPx(ctx.baseFontSizePx));

  const getAlign = (el: HTMLElement): 'left' | 'center' | 'right' | 'justify' => {
    const a = (el.style.textAlign || el.getAttribute('align') || 'left').toLowerCase();
    if (a === 'center' || a === 'right' || a === 'justify') return a;
    return 'left';
  };

  const getExtraIndentMm = (el: HTMLElement): number => {
    const raw = el.style.marginLeft || el.style.paddingLeft || '';
    const pxMatch = raw.match(/([\d.]+)px/);
    if (pxMatch) return pxToMm(Number(pxMatch[1]));
    const emMatch = raw.match(/([\d.]+)em/);
    if (emMatch) return pxToMm(Number(emMatch[1]) * ctx.baseFontSizePx);
    return 0;
  };

  const baseState = (): Omit<TextRun, 'text'> => ({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    color: defaultInk,
    bgColor: null,
    fontFamily: ctx.baseFont,
    fontSizePt: ctx.baseFontSizePt,
    lineHeightMm: baseLineMm,
  });

  const advanceExtraSpacing = (el: HTMLElement) => {
    const isSnapped = el.classList.contains('nb-grid-snap');
    const extraLines = getBlockSpacingLines(
      el.className,
      isSnapped ? '' : el.style.marginBottom
    );
    if (extraLines > 0) {
      bandTopRef.topY = Math.min(boxMaxY, bandTopRef.topY + extraLines * ctx.lineHeightMm);
    }
  };

  const renderElement = async (node: Node, indentMm = 0) => {
    if (bandTopRef.topY + ctx.lineHeightMm > boxMaxY + 0.5) return;

    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').trim();
      if (!t) return;
      renderRunsBand(
        localCtx,
        [{ ...baseState(), text: t }],
        boxX + indentMm,
        Math.max(10, boxW - indentMm),
        bandTopRef,
        'left'
      );
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'hr') {
      const lineY = bandTopRef.topY + ctx.lineHeightMm / 2;
      ctx.doc.setDrawColor(148, 163, 184);
      ctx.doc.setLineWidth(0.28);
      ctx.doc.line(boxX + indentMm, lineY, boxX + boxW, lineY);
      bandTopRef.topY += ctx.lineHeightMm;
      return;
    }

    if (tag === 'br') {
      bandTopRef.topY += ctx.lineHeightMm;
      return;
    }

    if (tag === 'img') {
      const src = el.getAttribute('src') || '';
      const resolved = await resolveImageForPdf(src);
      const availW = Math.max(20, boxW - indentMm);
      const styleW = el.style.width || el.getAttribute('width') || '';
      let targetW = availW * 0.75;
      const pctMatch = styleW.match(/([\d.]+)%/);
      const pxMatch = styleW.match(/^([\d.]+)(?:px)?$/);
      if (pctMatch) {
        targetW = availW * (Math.min(100, Math.max(15, Number(pctMatch[1]))) / 100);
      } else if (pxMatch) {
        targetW = Math.min(availW, pxToMm(Number(pxMatch[1])));
      }

      const maxImgH = Math.max(14, boxMaxY - bandTopRef.topY);
      if (!resolved) {
        const placeholderH = Math.min(ctx.lineHeightMm * 2, maxImgH);
        ctx.doc.setDrawColor(148, 163, 184);
        ctx.doc.setLineWidth(0.2);
        ctx.doc.rect(boxX + indentMm, bandTopRef.topY + 1, Math.min(targetW, availW), placeholderH - 2);
        ctx.doc.setFont('helvetica', 'italic');
        ctx.doc.setFontSize(8);
        ctx.doc.setTextColor(100, 116, 139);
        ctx.doc.text('[External image unavailable in PDF]', boxX + indentMm + 3, bandTopRef.topY + placeholderH / 2 + 1);
        bandTopRef.topY = snapBandTopY(localCtx, bandTopRef.topY + placeholderH);
        return;
      }

      let w = Math.min(availW, targetW);
      let h = (resolved.h / resolved.w) * w;
      if (h > maxImgH) {
        h = maxImgH;
        w = (resolved.w / resolved.h) * h;
      }

      let imgX = boxX + indentMm;
      const ml = el.style.marginLeft;
      const mr = el.style.marginRight;
      if (ml === 'auto' && mr === 'auto') imgX = boxX + indentMm + (availW - w) / 2;
      else if (ml === 'auto') imgX = boxX + indentMm + (availW - w);

      try {
        ctx.doc.addImage(resolved.dataUrl, resolved.format, imgX, bandTopRef.topY, w, h);
        // Snap bottom edge strictly to next ruled line band!
        bandTopRef.topY = snapBandTopY(localCtx, bandTopRef.topY + h);
        advanceExtraSpacing(el);
      } catch {
        // Gracefully skip unsupported binary encodings
      }
      return;
    }

    if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (rows.length === 0) return;
      const availW = Math.max(20, boxW - indentMm);
      const colCount = Math.max(...rows.map((r) => r.children.length), 1);
      const colW = availW / colCount;
      let ty = bandTopRef.topY;

      for (const tr of rows) {
        if (ty + ctx.lineHeightMm > boxMaxY + 0.5) break;
        const cells = Array.from(tr.children) as HTMLElement[];
        let rowH = ctx.lineHeightMm;
        const cellFontPt = Math.max(7.5, ctx.baseFontSizePt - 1);
        const wrappedCells = cells.map((c) => {
          const isHeader = c.tagName.toLowerCase() === 'th';
          ctx.doc.setFont(ctx.baseFont, isHeader ? 'bold' : 'normal');
          ctx.doc.setFontSize(cellFontPt);
          const txt = (c.textContent || '').replace(/\u00a0/g, ' ').trim();
          const lines = txt ? ctx.doc.splitTextToSize(txt, colW - 4) : [''];
          const lineStepMm = Math.max(4.4, cellFontPt * 0.48);
          rowH = Math.max(rowH, Math.ceil((lines.length * lineStepMm + 2.4) / ctx.lineHeightMm) * ctx.lineHeightMm);
          return { lines, isHeader, lineStepMm, align: getAlign(c) };
        });

        wrappedCells.forEach((cell, cIdx) => {
          const cx = boxX + indentMm + cIdx * colW;
          if (cell.isHeader) {
            ctx.doc.setFillColor(ctx.isDarkPaper ? 36 : 241, ctx.isDarkPaper ? 47 : 245, ctx.isDarkPaper ? 64 : 249);
            ctx.doc.setDrawColor(ctx.isDarkPaper ? 100 : 148, ctx.isDarkPaper ? 116 : 163, ctx.isDarkPaper ? 139 : 184);
            ctx.doc.setLineWidth(0.2);
            ctx.doc.rect(cx, ty, colW, rowH, 'FD');
          } else {
            ctx.doc.setFillColor(ctx.isDarkPaper ? 20 : 255, ctx.isDarkPaper ? 26 : 255, ctx.isDarkPaper ? 36 : 255);
            ctx.doc.setDrawColor(ctx.isDarkPaper ? 100 : 148, ctx.isDarkPaper ? 116 : 163, ctx.isDarkPaper ? 139 : 184);
            ctx.doc.setLineWidth(0.2);
            ctx.doc.rect(cx, ty, colW, rowH, 'FD');
          }
          ctx.doc.setFont(ctx.baseFont, cell.isHeader ? 'bold' : 'normal');
          ctx.doc.setFontSize(cellFontPt);
          if (ctx.isDarkPaper) {
            ctx.doc.setTextColor(cell.isHeader ? 248 : 230, cell.isHeader ? 250 : 237, cell.isHeader ? 252 : 245);
          } else {
            ctx.doc.setTextColor(cell.isHeader ? 15 : 26, cell.isHeader ? 23 : 34, cell.isHeader ? 42 : 51);
          }
          const totalTextH = cell.lines.length * cell.lineStepMm;
          const startTextY = ty + (rowH - totalTextH) / 2 + cell.lineStepMm * 0.78;
          cell.lines.forEach((l: string, lIdx: number) => {
            if (cell.align === 'center') {
              ctx.doc.text(l, cx + colW / 2, startTextY + lIdx * cell.lineStepMm, { align: 'center' });
            } else if (cell.align === 'right') {
              ctx.doc.text(l, cx + colW - 2, startTextY + lIdx * cell.lineStepMm, { align: 'right' });
            } else {
              ctx.doc.text(l, cx + 2, startTextY + lIdx * cell.lineStepMm);
            }
          });
        });
        ty += rowH;
      }
      bandTopRef.topY = snapBandTopY(localCtx, ty);
      advanceExtraSpacing(el);
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const listIndent = indentMm + 6.5;
      const children = Array.from(el.children);
      let numCounter = 1;
      for (const child of children) {
        const cTag = child.tagName.toLowerCase();
        if (cTag === 'ul' || cTag === 'ol') {
          await renderElement(child, listIndent);
          continue;
        }
        if (cTag !== 'li') continue;
        if (bandTopRef.topY + ctx.lineHeightMm > boxMaxY + 0.5) break;

        const marker = tag === 'ul' ? '•' : `${numCounter++}.`;
        const baselineY = bandTopRef.topY + baseLineMm - ctx.baselineAboveRuleMm;
        ctx.doc.setFont(ctx.baseFont, 'normal');
        ctx.doc.setFontSize(ctx.baseFontSizePt);
        ctx.doc.setTextColor(ctx.isDarkPaper ? 226 : 30, ctx.isDarkPaper ? 232 : 41, ctx.isDarkPaper ? 240 : 59);
        ctx.doc.text(marker, boxX + indentMm + 1.5, baselineY);

        // Separate nested lists from direct inline content
        const liEl = child as HTMLElement;
        const nestedLists = Array.from(liEl.children).filter((c) =>
          ['ul', 'ol'].includes(c.tagName.toLowerCase())
        );
        const clone = liEl.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('ul, ol').forEach((nl) => nl.remove());

        const runs: TextRun[] = [];
        collectRuns(clone, baseState(), ctx.baseFontSizePx, runs);
        if (runs.length === 0) {
          bandTopRef.topY += ctx.lineHeightMm;
        } else {
          renderRunsBand(
            localCtx,
            runs,
            boxX + listIndent,
            Math.max(10, boxW - listIndent),
            bandTopRef,
            getAlign(liEl),
            baseLineMm
          );
        }
        for (const nl of nestedLists) {
          await renderElement(nl, listIndent);
        }
      }
      advanceExtraSpacing(el);
      return;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const scaleMap: Record<string, number> = { h1: 1.48, h2: 1.25, h3: 1.1, h4: 1.02 };
      const defaultPx = ctx.baseFontSizePx * (scaleMap[tag] || 1.1);
      const explicitPx = parseCssFontSizePx(el.style.fontSize, ctx.baseFontSizePx);
      const px = explicitPx && explicitPx >= 8 && explicitPx <= 48 ? explicitPx : defaultPx;
      const explicitLhPx = parseCssFontSizePx(el.style.lineHeight, px);
      const headingLhMm =
        explicitLhPx && explicitLhPx >= 16
          ? Math.max(1, Math.round(pxToMm(explicitLhPx) / ctx.lineHeightMm)) * ctx.lineHeightMm
          : px > 24
          ? ctx.lineHeightMm * 2
          : ctx.lineHeightMm;
      const runs: TextRun[] = [];
      collectRuns(
        el,
        {
          ...baseState(),
          bold: true,
          color: ctx.isDarkPaper ? [248, 250, 252] : [15, 23, 42],
          fontSizePt: cssPxToPt(px),
          lineHeightMm: headingLhMm,
        },
        px,
        runs
      );
      if (runs.length > 0) {
        renderRunsBand(
          localCtx,
          runs,
          boxX + indentMm + getExtraIndentMm(el),
          Math.max(10, boxW - indentMm - getExtraIndentMm(el)),
          bandTopRef,
          getAlign(el),
          headingLhMm
        );
      } else {
        bandTopRef.topY += headingLhMm;
      }
      advanceExtraSpacing(el);
      return;
    }

    if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
      const extraIndent = getExtraIndentMm(el);
      const bqIndent = tag === 'blockquote' ? 4.2 : 0;
      const hasBlockChild = Array.from(el.children).some((c) =>
        ['table', 'ul', 'ol', 'img', 'h1', 'h2', 'h3', 'h4', 'p', 'div', 'blockquote'].includes(
          c.tagName.toLowerCase()
        )
      );
      if (hasBlockChild) {
        for (const child of Array.from(el.childNodes)) {
          await renderElement(child, indentMm + extraIndent + bqIndent);
        }
        advanceExtraSpacing(el);
        return;
      }

      const runs: TextRun[] = [];
      collectRuns(
        el,
        {
          ...baseState(),
          italic: tag === 'blockquote',
          color: tag === 'blockquote' ? (ctx.isDarkPaper ? [203, 213, 225] : [51, 65, 85]) : defaultInk,
        },
        ctx.baseFontSizePx,
        runs
      );

      const isEmpty = runs.every((r) => !r.text.replace(/\n/g, '').trim());
      if (isEmpty) {
        bandTopRef.topY += ctx.lineHeightMm;
      } else {
        const startY = bandTopRef.topY;
        renderRunsBand(
          localCtx,
          runs,
          boxX + indentMm + extraIndent + bqIndent,
          Math.max(10, boxW - indentMm - extraIndent - bqIndent),
          bandTopRef,
          getAlign(el),
          baseLineMm
        );
        if (tag === 'blockquote' && bandTopRef.topY > startY) {
          ctx.doc.setDrawColor(96, 165, 250);
          ctx.doc.setLineWidth(0.75);
          ctx.doc.line(
            boxX + indentMm + extraIndent + 1,
            startY + 0.4,
            boxX + indentMm + extraIndent + 1,
            bandTopRef.topY - 0.4
          );
        }
      }
      advanceExtraSpacing(el);
      return;
    }

    // Fallback inline wrapper
    const runs: TextRun[] = [];
    collectRuns(el, baseState(), ctx.baseFontSizePx, runs);
    if (runs.length > 0) {
      renderRunsBand(
        localCtx,
        runs,
        boxX + indentMm,
        Math.max(10, boxW - indentMm),
        bandTopRef,
        'left',
        baseLineMm
      );
    }
  };

  for (const child of Array.from(container.childNodes)) {
    await renderElement(child, 0);
  }
}

export async function generateNotebookPdf(options: PdfExportOptions): Promise<{
  blob: Blob;
  url: string;
  fileName: string;
}> {
  const {
    notebook,
    pages,
    selectedPageNumbers,
    includeCover,
    includePageNumbers,
    paperStyle = 'white',
  } = options;
  const isDarkPaper = paperStyle === 'dark';
  const layout = getPaperLayout(notebook.paperSize, notebook.template);
  const format: [number, number] = [layout.mmWidth, layout.mmHeight];

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
    compress: true,
  });

  const filteredPages = pages
    .filter((p) => selectedPageNumbers.includes(p.pageNumber))
    .sort((a, b) => a.pageNumber - b.pageNumber);

  const pagesToRender = filteredPages.length > 0 ? filteredPages : pages.slice(0, 1);

  if (includeCover) {
    drawCoverPage(doc, notebook, layout.mmWidth, layout.mmHeight);
  }

  const baseFont = mapFontFamily(notebook.fontFamily, 'helvetica');
  const baseFontSizePx = notebook.fontSize || 15;
  const baseFontSizePt = cssPxToPt(baseFontSizePx);

  for (let i = 0; i < pagesToRender.length; i++) {
    if (i > 0 || includeCover) {
      doc.addPage(format, 'portrait');
    }
    const pg = pagesToRender[i];
    drawPaperTemplate(
      doc,
      notebook,
      layout,
      pg.headerDate,
      pg.pageNumber,
      pages.length,
      includePageNumbers,
      isDarkPaper
    );

    const ctx: RenderContext = {
      doc,
      baseFont,
      baseFontSizePx,
      baseFontSizePt,
      lineHeightMm: layout.lineHeightMm,
      baselineAboveRuleMm: layout.baselineAboveRuleMm,
      gridOriginY: layout.headerHMm,
      maxY: layout.headerHMm + layout.bodyHeightMm,
      isDarkPaper,
    };

    if (notebook.template === 'cornell') {
      const { cueRightXMm, summaryTopYMm, headerHMm, bodyHeightMm } = layout;
      // Left Cue Column
      await renderHtmlIntoBox(
        { ...ctx, baseFontSizePx: Math.max(12, baseFontSizePx - 1), baseFontSizePt: cssPxToPt(Math.max(12, baseFontSizePx - 1)) },
        pg.cueHtml || '',
        4.5,
        headerHMm + 6,
        cueRightXMm - 8,
        summaryTopYMm - 2
      );
      // Right Main Notes Column
      await renderHtmlIntoBox(
        ctx,
        pg.contentHtml || '',
        cueRightXMm + pxToMm(24),
        headerHMm,
        layout.mmWidth - cueRightXMm - pxToMm(48),
        headerHMm + bodyHeightMm
      );
      // Bottom Summary Box
      await renderHtmlIntoBox(
        { ...ctx, lineHeightMm: pxToMm(22), baseFontSizePx: Math.max(12, baseFontSizePx - 1), baseFontSizePt: cssPxToPt(Math.max(12, baseFontSizePx - 1)) },
        pg.summaryHtml || '',
        6,
        summaryTopYMm + 8,
        layout.mmWidth - 12,
        layout.mmHeight - layout.footerHMm - 2
      );
    } else {
      await renderHtmlIntoBox(
        ctx,
        pg.contentHtml || '',
        layout.contentLeftMm,
        layout.headerHMm,
        layout.contentWidthMm,
        layout.headerHMm + layout.bodyHeightMm
      );
    }
  }

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const safeTitle = (notebook.title || 'CopyBook').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
  return {
    blob,
    url,
    fileName: `${safeTitle}.pdf`,
  };
}
