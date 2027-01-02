import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId, sanitizeHtml } from './sanitize';
import {
  AttachmentNote,
  CoverStyle,
  Notebook,
  NotebookPage,
  NotebookTemplate,
  PaperAppearance,
  PaperSize,
  ThemePreference,
  UserProfile,
} from '../types/notebook';
import {
  recordDailyEvent,
  removeNotebookIndex,
  syncNotebookIndex,
} from './adminService';
import {
  cacheNotebooksForUser,
  cachePagesForNotebook,
  enqueuePendingPageOp,
  getCachedNotebooksForUser,
  getCachedPagesForNotebook,
  listPendingOpsForUser,
  removeCachedNotebook,
  removeCachedPage,
  removePendingOp,
} from './offlineStore';

const MAX_NOTEBOOKS_QUERY = 100;
const MAX_PAGES_QUERY = 500;
const MAX_ATTACHMENTS_QUERY = 50;

function clampStr(v: string | undefined | null, max: number): string {
  return (v ?? '').trim().slice(0, max);
}

function clampFontSize(n: number | undefined): number {
  const val = Number(n);
  if (!Number.isFinite(val)) return 15;
  return Math.min(28, Math.max(12, Math.round(val)));
}

function validHex(color: string | undefined, fallback: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) return color;
  return fallback;
}

export function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function formatRelativeTime(ts: unknown): string {
  const ms = timestampToMs(ts);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(ms).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

// LocalStorage crash-recovery draft cache keyed strictly by user & notebook
function draftKey(uid: string, notebookId: string, pageId: string): string {
  return `copybook_draft_${uid}_${notebookId}_${pageId}`;
}

export function saveLocalDraft(
  uid: string,
  notebookId: string,
  pageId: string,
  payload: { contentHtml: string; cueHtml: string; summaryHtml: string; headerDate?: string; updatedMs: number }
) {
  try {
    localStorage.setItem(draftKey(uid, notebookId, pageId), JSON.stringify(payload));
  } catch {
    // Storage quota full — safely ignore
  }
}

export function readLocalDraft(
  uid: string,
  notebookId: string,
  pageId: string
): { contentHtml: string; cueHtml: string; summaryHtml: string; headerDate?: string; updatedMs: number } | null {
  try {
    const raw = localStorage.getItem(draftKey(uid, notebookId, pageId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.contentHtml === 'string') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(uid: string, notebookId: string, pageId: string) {
  try {
    localStorage.removeItem(draftKey(uid, notebookId, pageId));
  } catch {
    // Ignore
  }
}

// ---------- User Profile ----------

export async function ensureUserProfile(
  uid: string,
  defaults: { displayName: string; photoUrl?: string | null }
): Promise<UserProfile> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Authentication is not ready yet. Please sign in and retry.');
  }
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const profile: UserProfile = {
      ownerId: uid,
      displayName: clampStr(defaults.displayName, 120) || 'Student',
      theme: 'light',
      defaultTemplate: 'ruled',
      defaultFontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      defaultFontSize: 15,
      defaultPaperSize: 'A4',
      institution: '',
      semester: '',
      academicYear: '2026–2027',
      ...(defaults.photoUrl ? { photoUrl: clampStr(defaults.photoUrl, 500) } : {}),
    };

    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<{
    displayName: string;
    institution: string;
    semester: string;
    academicYear: string;
    theme: ThemePreference;
    paperAppearance: PaperAppearance;
    defaultTemplate: NotebookTemplate;
    defaultFontFamily: string;
    defaultFontSize: number;
    defaultPaperSize: PaperSize;
    photoUrl: string;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      payload.displayName = clampStr(updates.displayName, 120) || 'Student';
    }
    if (updates.institution !== undefined) payload.institution = clampStr(updates.institution, 180);
    if (updates.semester !== undefined) payload.semester = clampStr(updates.semester, 60);
    if (updates.academicYear !== undefined) payload.academicYear = clampStr(updates.academicYear, 40);
    if (updates.theme !== undefined) payload.theme = updates.theme;
    if (updates.paperAppearance !== undefined) payload.paperAppearance = updates.paperAppearance;
    if (updates.defaultTemplate !== undefined) payload.defaultTemplate = updates.defaultTemplate;
    if (updates.defaultFontFamily !== undefined) {
      payload.defaultFontFamily = clampStr(updates.defaultFontFamily, 80);
    }
    if (updates.defaultFontSize !== undefined) {
      payload.defaultFontSize = clampFontSize(updates.defaultFontSize);
    }
    if (updates.defaultPaperSize !== undefined) payload.defaultPaperSize = updates.defaultPaperSize;
    if (updates.photoUrl !== undefined) payload.photoUrl = clampStr(updates.photoUrl, 500);

    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Notebooks ----------

export async function listNotebooks(uid: string): Promise<Notebook[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return [];
  }
  const path = `users/${uid}/notebooks`;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await getCachedNotebooksForUser(uid);
    return cached.sort(
      (a, b) =>
        timestampToMs(b.lastOpenedAt || b.updatedAt) -
        timestampToMs(a.lastOpenedAt || a.updatedAt)
    );
  }
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(MAX_NOTEBOOKS_QUERY)
    );
    const snap = await getDocs(q);
    const books = snap.docs
      .map((d) => d.data() as Notebook)
      .sort(
        (a, b) =>
          timestampToMs(b.lastOpenedAt || b.updatedAt) -
          timestampToMs(a.lastOpenedAt || a.updatedAt)
      );
    void cacheNotebooksForUser(uid, books);
    return books;
  } catch (err) {
    const cached = await getCachedNotebooksForUser(uid);
    if (cached.length > 0) {
      return cached.sort(
        (a, b) =>
          timestampToMs(b.lastOpenedAt || b.updatedAt) -
          timestampToMs(a.lastOpenedAt || a.updatedAt)
      );
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createNotebook(
  uid: string,
  input: {
    title: string;
    subject: string;
    description?: string;
    coverColor: string;
    coverAccent: string;
    coverStyle: CoverStyle;
    template: NotebookTemplate;
    paperSize: PaperSize;
    includeCover: boolean;
    studentName?: string;
    institution?: string;
    semester?: string;
    academicYear?: string;
    fontFamily: string;
    fontSize: number;
  }
): Promise<{ notebook: Notebook; initialPage: NotebookPage }> {
  const notebookId = generateSafeId('nb');
  const pageId = generateSafeId('pg');
  const nbPath = `users/${uid}/notebooks/${notebookId}`;
  const pagePath = `users/${uid}/notebooks/${notebookId}/pages/${pageId}`;

  const notebookData = {
    id: notebookId,
    ownerId: uid,
    title: clampStr(input.title, 120) || 'Untitled Copy',
    subject: clampStr(input.subject, 80) || 'General',
    description: clampStr(input.description, 500),
    coverColor: validHex(input.coverColor, '#1E3A5F'),
    coverAccent: validHex(input.coverAccent, '#93C5FD'),
    coverStyle: input.coverStyle,
    template: input.template,
    paperSize: input.paperSize,
    includeCover: Boolean(input.includeCover),
    studentName: clampStr(input.studentName, 120),
    institution: clampStr(input.institution, 180),
    semester: clampStr(input.semester, 60),
    academicYear: clampStr(input.academicYear, 40),
    fontFamily: clampStr(input.fontFamily, 80) || "'Plus Jakarta Sans', system-ui, sans-serif",
    fontSize: clampFontSize(input.fontSize),
    pageCount: 1,
    archived: false,
  };

  const todayLabel = new Date().toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const pageData = {
    id: pageId,
    ownerId: uid,
    notebookId,
    pageNumber: 1,
    contentHtml: '',
    cueHtml: '',
    summaryHtml: '',
    headerDate: todayLabel,
  };

  try {
    // Write parent notebook first so Master Gate exists() passes cleanly for the page
    await setDoc(doc(db, nbPath), {
      ...notebookData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastOpenedAt: serverTimestamp(),
    });
    await setDoc(doc(db, pagePath), {
      ...pageData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const now = new Date();
    const createdNotebook: Notebook = {
      ...notebookData,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    };
    if (auth.currentUser) {
      void syncNotebookIndex(auth.currentUser, createdNotebook, true);
    }
    return {
      notebook: createdNotebook,
      initialPage: { ...pageData, createdAt: now, updatedAt: now },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, nbPath);
  }
}

export async function updateNotebookMetadata(
  uid: string,
  notebookId: string,
  updates: Partial<{
    title: string;
    subject: string;
    description: string;
    coverColor: string;
    coverAccent: string;
    coverStyle: CoverStyle;
    template: NotebookTemplate;
    paperSize: PaperSize;
    includeCover: boolean;
    studentName: string;
    institution: string;
    semester: string;
    academicYear: string;
    fontFamily: string;
    fontSize: number;
    pageCount: number;
    archived: boolean;
  }>
): Promise<void> {
  const path = `users/${uid}/notebooks/${notebookId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = clampStr(updates.title, 120) || 'Untitled Copy';
    if (updates.subject !== undefined) payload.subject = clampStr(updates.subject, 80) || 'General';
    if (updates.description !== undefined) payload.description = clampStr(updates.description, 500);
    if (updates.coverColor !== undefined) payload.coverColor = validHex(updates.coverColor, '#1E3A5F');
    if (updates.coverAccent !== undefined) payload.coverAccent = validHex(updates.coverAccent, '#93C5FD');
    if (updates.coverStyle !== undefined) payload.coverStyle = updates.coverStyle;
    if (updates.template !== undefined) payload.template = updates.template;
    if (updates.paperSize !== undefined) payload.paperSize = updates.paperSize;
    if (updates.includeCover !== undefined) payload.includeCover = Boolean(updates.includeCover);
    if (updates.studentName !== undefined) payload.studentName = clampStr(updates.studentName, 120);
    if (updates.institution !== undefined) payload.institution = clampStr(updates.institution, 180);
    if (updates.semester !== undefined) payload.semester = clampStr(updates.semester, 60);
    if (updates.academicYear !== undefined) payload.academicYear = clampStr(updates.academicYear, 40);
    if (updates.fontFamily !== undefined) payload.fontFamily = clampStr(updates.fontFamily, 80);
    if (updates.fontSize !== undefined) payload.fontSize = clampFontSize(updates.fontSize);
    if (updates.pageCount !== undefined) {
      payload.pageCount = Math.min(500, Math.max(1, Math.round(updates.pageCount)));
    }
    if (updates.archived !== undefined) payload.archived = Boolean(updates.archived);

    await updateDoc(doc(db, path), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markNotebookOpened(uid: string, notebookId: string): Promise<void> {
  const path = `users/${uid}/notebooks/${notebookId}`;
  try {
    await updateDoc(doc(db, path), { lastOpenedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function duplicateNotebook(uid: string, source: Notebook): Promise<Notebook> {
  const sourcePages = await listPages(uid, source.id);
  const newId = generateSafeId('nb');
  const nbPath = `users/${uid}/notebooks/${newId}`;

  const copyData = {
    id: newId,
    ownerId: uid,
    title: clampStr(`${source.title} (Copy)`, 120),
    subject: clampStr(source.subject, 80),
    description: clampStr(source.description, 500),
    coverColor: validHex(source.coverColor, '#1E3A5F'),
    coverAccent: validHex(source.coverAccent, '#93C5FD'),
    coverStyle: source.coverStyle,
    template: source.template,
    paperSize: source.paperSize,
    includeCover: Boolean(source.includeCover),
    studentName: clampStr(source.studentName, 120),
    institution: clampStr(source.institution, 180),
    semester: clampStr(source.semester, 60),
    academicYear: clampStr(source.academicYear, 40),
    fontFamily: clampStr(source.fontFamily, 80) || "'Plus Jakarta Sans', system-ui, sans-serif",
    fontSize: clampFontSize(source.fontSize),
    pageCount: Math.max(1, sourcePages.length),
    archived: false,
  };

  try {
    await setDoc(doc(db, nbPath), {
      ...copyData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastOpenedAt: serverTimestamp(),
    });

    const pagesToCopy =
      sourcePages.length > 0
        ? sourcePages
        : [
            {
              id: generateSafeId('pg'),
              ownerId: uid,
              notebookId: newId,
              pageNumber: 1,
              contentHtml: '',
              cueHtml: '',
              summaryHtml: '',
              headerDate: '',
            },
          ];

    // Write pages in batches of 400
    for (let i = 0; i < pagesToCopy.length; i += 400) {
      const batch = writeBatch(db);
      pagesToCopy.slice(i, i + 400).forEach((pg, idx) => {
        const pgId = generateSafeId('pg');
        const ref = doc(db, `users/${uid}/notebooks/${newId}/pages/${pgId}`);
        batch.set(ref, {
          id: pgId,
          ownerId: uid,
          notebookId: newId,
          pageNumber: i + idx + 1,
          contentHtml: sanitizeHtml(pg.contentHtml).slice(0, 450000),
          cueHtml: sanitizeHtml(pg.cueHtml).slice(0, 40000),
          summaryHtml: sanitizeHtml(pg.summaryHtml).slice(0, 40000),
          headerDate: clampStr(pg.headerDate, 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    const now = new Date();
    return { ...copyData, createdAt: now, updatedAt: now, lastOpenedAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, nbPath);
  }
}

export async function deleteNotebookAndPages(uid: string, notebookId: string): Promise<void> {
  const nbPath = `users/${uid}/notebooks/${notebookId}`;
  try {
    // Delete pages FIRST so parentNotebookOwned() passes on each page delete
    const pagesSnap = await getDocs(
      query(
        collection(db, `${nbPath}/pages`),
        where('ownerId', '==', uid),
        where('notebookId', '==', notebookId),
        limit(MAX_PAGES_QUERY)
      )
    );
    for (let i = 0; i < pagesSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      pagesSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    const attSnap = await getDocs(
      query(
        collection(db, `${nbPath}/attachments`),
        where('ownerId', '==', uid),
        where('notebookId', '==', notebookId),
        limit(MAX_ATTACHMENTS_QUERY)
      )
    );
    for (let i = 0; i < attSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      attSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await deleteDoc(doc(db, nbPath));
    void removeCachedNotebook(uid, notebookId);
    void removeNotebookIndex(notebookId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, nbPath);
  }
}

// ---------- Pages ----------

export async function listPages(uid: string, notebookId: string): Promise<NotebookPage[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return [];
  }
  const path = `users/${uid}/notebooks/${notebookId}/pages`;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getCachedPagesForNotebook(uid, notebookId);
  }
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('notebookId', '==', notebookId),
      limit(MAX_PAGES_QUERY)
    );
    const snap = await getDocs(q);
    const pages = snap.docs
      .map((d) => d.data() as NotebookPage)
      .sort((a, b) => (a.pageNumber || 0) - (b.pageNumber || 0));
    void cachePagesForNotebook(uid, notebookId, pages);
    return pages;
  } catch (err) {
    const cached = await getCachedPagesForNotebook(uid, notebookId);
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createPageDoc(
  uid: string,
  notebookId: string,
  page: {
    id?: string;
    pageNumber: number;
    contentHtml: string;
    cueHtml?: string;
    summaryHtml?: string;
    headerDate?: string;
  }
): Promise<NotebookPage> {
  const pageId = page.id || generateSafeId('pg');
  const path = `users/${uid}/notebooks/${notebookId}/pages/${pageId}`;
  const payload = {
    id: pageId,
    ownerId: uid,
    notebookId,
    pageNumber: Math.min(500, Math.max(1, Math.round(page.pageNumber))),
    contentHtml: sanitizeHtml(page.contentHtml).slice(0, 450000),
    cueHtml: sanitizeHtml(page.cueHtml || '').slice(0, 40000),
    summaryHtml: sanitizeHtml(page.summaryHtml || '').slice(0, 40000),
    headerDate: clampStr(page.headerDate, 60),
  };

  try {
    await setDoc(doc(db, path), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date();
    void recordDailyEvent('pageAdded');
    return { ...payload, createdAt: now, updatedAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePageDoc(
  uid: string,
  notebookId: string,
  pageId: string,
  updates: {
    pageNumber?: number;
    contentHtml?: string;
    cueHtml?: string;
    summaryHtml?: string;
    headerDate?: string;
  }
): Promise<void> {
  const path = `users/${uid}/notebooks/${notebookId}/pages/${pageId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.pageNumber !== undefined) {
    payload.pageNumber = Math.min(500, Math.max(1, Math.round(updates.pageNumber)));
  }
  if (updates.contentHtml !== undefined) {
    payload.contentHtml = sanitizeHtml(updates.contentHtml).slice(0, 450000);
  }
  if (updates.cueHtml !== undefined) {
    payload.cueHtml = sanitizeHtml(updates.cueHtml).slice(0, 40000);
  }
  if (updates.summaryHtml !== undefined) {
    payload.summaryHtml = sanitizeHtml(updates.summaryHtml).slice(0, 40000);
  }
  if (updates.headerDate !== undefined) {
    payload.headerDate = clampStr(updates.headerDate, 60);
  }
  try {
    await updateDoc(doc(db, path), payload);
    clearLocalDraft(uid, notebookId, pageId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePageDoc(uid: string, notebookId: string, pageId: string): Promise<void> {
  const path = `users/${uid}/notebooks/${notebookId}/pages/${pageId}`;
  try {
    await deleteDoc(doc(db, path));
    clearLocalDraft(uid, notebookId, pageId);
    void removeCachedPage(uid, notebookId, pageId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Queues an offline page save into IndexedDB using a deterministic key so rapid
 * edits never duplicate operations.
 */
export async function queueOfflinePageSave(
  uid: string,
  notebookId: string,
  page: NotebookPage,
  baseUpdatedMs: number
): Promise<void> {
  await enqueuePendingPageOp({
    key: `${uid}::${notebookId}::${page.id}`,
    uid,
    kind: 'page-upsert',
    notebookId,
    pageId: page.id,
    payload: {
      pageNumber: page.pageNumber,
      contentHtml: sanitizeHtml(page.contentHtml).slice(0, 450000),
      cueHtml: sanitizeHtml(page.cueHtml).slice(0, 40000),
      summaryHtml: sanitizeHtml(page.summaryHtml).slice(0, 40000),
      headerDate: clampStr(page.headerDate, 60),
    },
    baseUpdatedMs,
    queuedAtMs: Date.now(),
  });
  await cachePagesForNotebook(uid, notebookId, [page]);
}

/**
 * Safely flushes queued offline page edits back to Firestore when connectivity returns.
 * Checks remote updatedAt timestamps to avoid silently overwriting newer cloud edits.
 */
export async function flushPendingOfflineOps(uid: string): Promise<{
  synced: number;
  conflicts: number;
}> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return { synced: 0, conflicts: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, conflicts: 0 };
  }
  const ops = await listPendingOpsForUser(uid);
  let synced = 0;
  let conflicts = 0;

  for (const op of ops) {
    const path = `users/${uid}/notebooks/${op.notebookId}/pages/${op.pageId}`;
    try {
      const ref = doc(db, path);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const remote = snap.data() as NotebookPage;
        const remoteMs = timestampToMs(remote.updatedAt);
        // Protect newer remote edits from silent overwrite if content actually diverges
        if (
          op.baseUpdatedMs > 0 &&
          remoteMs > op.baseUpdatedMs + 2000 &&
          remote.contentHtml !== op.payload.contentHtml
        ) {
          conflicts++;
          // Keep local copy safe in localStorage draft so student never loses work
          saveLocalDraft(uid, op.notebookId, op.pageId, {
            contentHtml: op.payload.contentHtml,
            cueHtml: op.payload.cueHtml,
            summaryHtml: op.payload.summaryHtml,
            headerDate: op.payload.headerDate,
            updatedMs: op.queuedAtMs,
          });
          await removePendingOp(op.key);
          continue;
        }
        await updateDoc(ref, {
          ...op.payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: op.pageId,
          ownerId: uid,
          notebookId: op.notebookId,
          ...op.payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await removePendingOp(op.key);
      clearLocalDraft(uid, op.notebookId, op.pageId);
      synced++;
    } catch {
      // Leave op queued for next retry when connectivity stabilizes
    }
  }
  return { synced, conflicts };
}

// ---------- Attachment Analysis Notes ----------

export async function saveAttachmentNote(
  uid: string,
  notebookId: string,
  note: { fileName: string; mimeType: string; fileSize: number; summaryText: string }
): Promise<AttachmentNote> {
  const id = generateSafeId('att');
  const path = `users/${uid}/notebooks/${notebookId}/attachments/${id}`;
  const payload = {
    id,
    ownerId: uid,
    notebookId,
    fileName: clampStr(note.fileName, 200) || 'document',
    mimeType: clampStr(note.mimeType, 160) || 'application/octet-stream',
    fileSize: Math.max(0, Math.min(25000000, Math.round(note.fileSize))),
    summaryText: clampStr(note.summaryText, 100000),
  };
  try {
    await setDoc(doc(db, path), { ...payload, createdAt: serverTimestamp() });
    return { ...payload, createdAt: new Date() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listAttachmentNotes(uid: string, notebookId: string): Promise<AttachmentNote[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return [];
  }
  const path = `users/${uid}/notebooks/${notebookId}/attachments`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('notebookId', '==', notebookId),
      limit(MAX_ATTACHMENTS_QUERY)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttachmentNote)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
