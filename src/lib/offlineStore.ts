import { Notebook, NotebookPage } from '../types/notebook';

const DB_NAME = 'copybook_offline_v1';
const DB_VERSION = 1;

const STORE_NOTEBOOKS = 'notebooks';
const STORE_PAGES = 'pages';
const STORE_PENDING = 'pendingOps';

export interface CachedNotebookRecord {
  key: string;
  uid: string;
  id: string;
  data: Notebook;
  updatedMs: number;
}

export interface CachedPageRecord {
  key: string;
  uid: string;
  notebookId: string;
  id: string;
  data: NotebookPage;
  updatedMs: number;
}

export interface PendingSyncOp {
  key: string; // deterministic key to deduplicate rapid offline edits
  uid: string;
  kind: 'page-upsert';
  notebookId: string;
  pageId: string;
  payload: {
    pageNumber: number;
    contentHtml: string;
    cueHtml: string;
    summaryHtml: string;
    headerDate?: string;
  };
  baseUpdatedMs: number;
  queuedAtMs: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NOTEBOOKS)) {
        const s = db.createObjectStore(STORE_NOTEBOOKS, { keyPath: 'key' });
        s.createIndex('uid', 'uid', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        const s = db.createObjectStore(STORE_PAGES, { keyPath: 'key' });
        s.createIndex('uid_nb', ['uid', 'notebookId'], { unique: false });
        s.createIndex('uid', 'uid', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PENDING)) {
        const s = db.createObjectStore(STORE_PENDING, { keyPath: 'key' });
        s.createIndex('uid', 'uid', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open offline database.'));
    };
  });
  return dbPromise;
}

function serializeTimestampable<T extends Record<string, unknown>>(obj: T): T {
  const clone: Record<string, unknown> = { ...obj };
  for (const field of ['createdAt', 'updatedAt', 'lastOpenedAt']) {
    const val = clone[field];
    if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      clone[field] = (val as { toMillis: () => number }).toMillis();
    } else if (val instanceof Date) {
      clone[field] = val.getTime();
    } else if (val && typeof val === 'object' && 'seconds' in val) {
      clone[field] = Number((val as { seconds: number }).seconds) * 1000;
    }
  }
  return clone as T;
}

export async function cacheNotebooksForUser(uid: string, notebooks: Notebook[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NOTEBOOKS, 'readwrite');
    const store = tx.objectStore(STORE_NOTEBOOKS);
    const now = Date.now();
    for (const nb of notebooks) {
      const rec: CachedNotebookRecord = {
        key: `${uid}::${nb.id}`,
        uid,
        id: nb.id,
        data: serializeTimestampable(nb as unknown as Record<string, unknown>) as unknown as Notebook,
        updatedMs: now,
      };
      store.put(rec);
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Non-blocking cache write
  }
}

export async function getCachedNotebooksForUser(uid: string): Promise<Notebook[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NOTEBOOKS, 'readonly');
    const idx = tx.objectStore(STORE_NOTEBOOKS).index('uid');
    const records = await new Promise<CachedNotebookRecord[]>((res, rej) => {
      const req = idx.getAll(uid);
      req.onsuccess = () => res((req.result || []) as CachedNotebookRecord[]);
      req.onerror = () => rej(req.error);
    });
    return records.map((r) => r.data);
  } catch {
    return [];
  }
}

export async function cachePagesForNotebook(
  uid: string,
  notebookId: string,
  pages: NotebookPage[]
): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PAGES, 'readwrite');
    const store = tx.objectStore(STORE_PAGES);
    const now = Date.now();
    for (const pg of pages) {
      const rec: CachedPageRecord = {
        key: `${uid}::${notebookId}::${pg.id}`,
        uid,
        notebookId,
        id: pg.id,
        data: serializeTimestampable(pg as unknown as Record<string, unknown>) as unknown as NotebookPage,
        updatedMs: now,
      };
      store.put(rec);
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Non-blocking cache write
  }
}

export async function cacheSinglePage(
  uid: string,
  notebookId: string,
  pg: NotebookPage
): Promise<void> {
  await cachePagesForNotebook(uid, notebookId, [pg]);
}

export async function getCachedPagesForNotebook(
  uid: string,
  notebookId: string
): Promise<NotebookPage[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PAGES, 'readonly');
    const idx = tx.objectStore(STORE_PAGES).index('uid_nb');
    const records = await new Promise<CachedPageRecord[]>((res, rej) => {
      const req = idx.getAll([uid, notebookId]);
      req.onsuccess = () => res((req.result || []) as CachedPageRecord[]);
      req.onerror = () => rej(req.error);
    });
    return records
      .map((r) => r.data)
      .sort((a, b) => (a.pageNumber || 0) - (b.pageNumber || 0));
  } catch {
    return [];
  }
}

export async function removeCachedNotebook(uid: string, notebookId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction([STORE_NOTEBOOKS, STORE_PAGES, STORE_PENDING], 'readwrite');
    tx.objectStore(STORE_NOTEBOOKS).delete(`${uid}::${notebookId}`);
    const pageIdx = tx.objectStore(STORE_PAGES).index('uid_nb');
    const pageKeys = await new Promise<IDBValidKey[]>((res) => {
      const req = pageIdx.getAllKeys([uid, notebookId]);
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => res([]);
    });
    pageKeys.forEach((k) => tx.objectStore(STORE_PAGES).delete(k));
    await new Promise<void>((res) => {
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // Ignore
  }
}

export async function removeCachedPage(uid: string, notebookId: string, pageId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction([STORE_PAGES, STORE_PENDING], 'readwrite');
    tx.objectStore(STORE_PAGES).delete(`${uid}::${notebookId}::${pageId}`);
    tx.objectStore(STORE_PENDING).delete(`${uid}::${notebookId}::${pageId}`);
    await new Promise<void>((res) => {
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // Ignore
  }
}

export async function enqueuePendingPageOp(op: PendingSyncOp): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PENDING, 'readwrite');
    tx.objectStore(STORE_PENDING).put(op);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function listPendingOpsForUser(uid: string): Promise<PendingSyncOp[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PENDING, 'readonly');
    const idx = tx.objectStore(STORE_PENDING).index('uid');
    return await new Promise<PendingSyncOp[]>((res, rej) => {
      const req = idx.getAll(uid);
      req.onsuccess = () => res((req.result || []) as PendingSyncOp[]);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return [];
  }
}

export async function removePendingOp(key: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_PENDING, 'readwrite');
    tx.objectStore(STORE_PENDING).delete(key);
    await new Promise<void>((res) => {
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // Ignore
  }
}

/**
 * Purges cached private user notebooks and pages on explicit sign-out
 * so another person using a shared computer cannot inspect previous data.
 */
export async function clearUserOfflineCache(uid: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction([STORE_NOTEBOOKS, STORE_PAGES, STORE_PENDING], 'readwrite');
    for (const storeName of [STORE_NOTEBOOKS, STORE_PAGES, STORE_PENDING]) {
      const store = tx.objectStore(storeName);
      const idx = store.index('uid');
      const keys = await new Promise<IDBValidKey[]>((res) => {
        const req = idx.getAllKeys(uid);
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => res([]);
      });
      keys.forEach((k) => store.delete(k));
    }
    await new Promise<void>((res) => {
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // Ignore
  }
}
