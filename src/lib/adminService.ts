import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { generateSafeId } from './sanitize';
import {
  AdminLogEntry,
  AdminRole,
  AdminUserRecord,
  AnalyticsDailyRecord,
  Announcement,
  AppSettings,
  Notebook,
  NotebookIndexRecord,
  NotebookTemplate,
  UserAccountStatus,
  UserProfile,
  UserSummary,
} from '../types/notebook';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'CopyBook',
  appDescription:
    'Your personal digital notebook. Write study notes on realistic ruled, grid, dotted, and Cornell pages, work offline, and export crisp PDFs anywhere.',
  landingAnnouncement: '',
  globalBanner: '',
  maintenanceMode: false,
  registrationEnabled: true,
  supportEmail: 'support@copybook.app',
  supportUrl: '',
};

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'sahil265064@gmail.com';

export function todayDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRecentDateKeys(days: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    out.push(todayDateKey(d));
  }
  return out;
}

export interface AdminAccessInfo {
  isAdmin: boolean;
  role: AdminRole | null;
  verifiedByServer: boolean;
  serverNote?: string;
}

export async function verifyTokenWithServer(user: User): Promise<{
  verified: boolean;
  note?: string;
}> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) return { verified: false };
    const capRes = await fetch('/api/admin/capabilities', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (capRes.ok) {
      const cap = (await capRes.json()) as { note?: string };
      return { verified: true, note: cap.note };
    }
    return { verified: true };
  } catch {
    return { verified: false };
  }
}

export async function resolveAdminAccess(user: User | null): Promise<AdminAccessInfo> {
  if (!user || !user.emailVerified) {
    return { isAdmin: false, role: null, verifiedByServer: false };
  }

  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminRef);

    if (snap.exists()) {
      const record = snap.data() as AdminUserRecord;
      const server = await verifyTokenWithServer(user);
      return {
        isAdmin: true,
        role: record.role,
        verifiedByServer: server.verified,
        serverNote: server.note,
      };
    }

    // Only the verified initial owner email is permitted by Firestore security rules
    // to create the first SUPER_ADMIN record; all other users are denied server-side.
    if (user.email?.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      const initial: Omit<AdminUserRecord, 'createdAt' | 'updatedAt'> = {
        uid: user.uid,
        email: user.email.toLowerCase(),
        displayName: (user.displayName || 'Super Admin').slice(0, 120),
        role: 'SUPER_ADMIN',
        assignedBy: 'bootstrap',
      };
      await setDoc(adminRef, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const server = await verifyTokenWithServer(user);
      return {
        isAdmin: true,
        role: 'SUPER_ADMIN',
        verifiedByServer: server.verified,
        serverNote: server.note,
      };
    }
  } catch {
    // Non-admins cleanly receive denied/false
  }

  return { isAdmin: false, role: null, verifiedByServer: false };
}

export function canManageUsers(role: AdminRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function canManageAnnouncements(role: AdminRole | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function canManageSettings(role: AdminRole | null): boolean {
  return role === 'SUPER_ADMIN';
}

export function canManageAdmins(role: AdminRole | null): boolean {
  return role === 'SUPER_ADMIN';
}

// ---------- Audit Logging ----------

export async function logAdminAction(
  admin: { uid: string; email: string; role: AdminRole },
  entry: {
    action: string;
    targetType: AdminLogEntry['targetType'];
    targetId: string;
    summary: string;
  }
): Promise<void> {
  try {
    const id = generateSafeId('log');
    await setDoc(doc(db, 'adminLogs', id), {
      id,
      adminUid: admin.uid,
      adminEmail: (admin.email || '').slice(0, 200),
      adminRole: admin.role,
      action: entry.action.slice(0, 80),
      targetType: entry.targetType,
      targetId: entry.targetId.slice(0, 128),
      summary: entry.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Never crash core flow if audit write fails
  }
}

export async function fetchAdminLogs(maxRows = 100): Promise<AdminLogEntry[]> {
  const q = query(
    collection(db, 'adminLogs'),
    orderBy('createdAt', 'desc'),
    limit(Math.min(maxRows, 200))
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as AdminLogEntry);
}

// ---------- Privacy-Safe Student Summary & Analytics Sync ----------

export async function syncUserSummaryOnSession(
  user: User,
  profile: UserProfile,
  notebooks: Notebook[]
): Promise<UserAccountStatus> {
  if (!user.emailVerified) return 'active';
  const ref = doc(db, 'userSummaries', user.uid);
  const notebookCount = notebooks.length;
  const pageCount = notebooks.reduce((sum, n) => sum + (n.pageCount || 1), 0);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: (user.email || '').slice(0, 200),
        displayName: (profile.displayName || user.displayName || 'Student').slice(0, 120),
        ...(profile.photoUrl || user.photoURL
          ? { photoUrl: (profile.photoUrl || user.photoURL || '').slice(0, 500) }
          : {}),
        emailVerified: Boolean(user.emailVerified),
        status: 'active' as UserAccountStatus,
        notebookCount,
        pageCount,
        pdfExportCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      void recordDailyEvent('registration');
      void recordDailyEvent('active');
      return 'active';
    }

    const existing = snap.data() as UserSummary;
    const payload: Record<string, unknown> = {
      displayName: (profile.displayName || user.displayName || existing.displayName || 'Student').slice(0, 120),
      emailVerified: Boolean(user.emailVerified),
      notebookCount,
      pageCount,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (profile.photoUrl || user.photoURL) {
      payload.photoUrl = (profile.photoUrl || user.photoURL || '').slice(0, 500);
    }
    await updateDoc(ref, payload);

    // Record active user ping at most once per UTC day per browser
    const pingKey = `copybook_active_${user.uid}_${todayDateKey()}`;
    try {
      if (!localStorage.getItem(pingKey)) {
        localStorage.setItem(pingKey, '1');
        void recordDailyEvent('active');
      }
    } catch {
      // Ignore storage failures
    }

    return existing.status || 'active';
  } catch {
    return 'active';
  }
}

export async function recordPdfExportForUser(uid: string): Promise<void> {
  try {
    const ref = doc(db, 'userSummaries', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        pdfExportCount: increment(1),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    void recordDailyEvent('pdfExport');
  } catch {
    // Best-effort tracking only
  }
}

export async function syncNotebookIndex(
  user: User,
  notebook: Notebook,
  isNew = false
): Promise<void> {
  if (!user.emailVerified) return;
  try {
    const ref = doc(db, 'notebookIndex', notebook.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: notebook.id,
        ownerId: user.uid,
        ownerName: (notebook.studentName || user.displayName || 'Student').slice(0, 120),
        ownerEmail: (user.email || '').slice(0, 200),
        title: (notebook.title || 'Untitled Copy').slice(0, 120),
        subject: (notebook.subject || 'General').slice(0, 80),
        template: notebook.template,
        paperSize: notebook.paperSize,
        pageCount: Math.max(1, Math.min(500, Math.round(notebook.pageCount || 1))),
        archived: Boolean(notebook.archived),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (isNew) {
        void recordDailyEvent('notebookCreated', notebook.template);
      }
    } else {
      await updateDoc(ref, {
        ownerName: (notebook.studentName || user.displayName || 'Student').slice(0, 120),
        title: (notebook.title || 'Untitled Copy').slice(0, 120),
        subject: (notebook.subject || 'General').slice(0, 80),
        template: notebook.template,
        paperSize: notebook.paperSize,
        pageCount: Math.max(1, Math.min(500, Math.round(notebook.pageCount || 1))),
        archived: Boolean(notebook.archived),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Best-effort metadata index sync
  }
}

export async function removeNotebookIndex(notebookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notebookIndex', notebookId));
  } catch {
    // Best-effort cleanup
  }
}

export async function recordDailyEvent(
  event: 'registration' | 'notebookCreated' | 'pageAdded' | 'pdfExport' | 'active',
  template?: NotebookTemplate
): Promise<void> {
  const dateKey = todayDateKey();
  const ref = doc(db, 'analyticsDaily', dateKey);

  const templateField =
    template === 'ruled'
      ? 'templateRuled'
      : template === 'blank'
      ? 'templateBlank'
      : template === 'grid'
      ? 'templateGrid'
      : template === 'dotted'
      ? 'templateDotted'
      : template === 'cornell'
      ? 'templateCornell'
      : null;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        date: dateKey,
        registrations: event === 'registration' ? 1 : 0,
        notebooksCreated: event === 'notebookCreated' ? 1 : 0,
        pagesAdded: event === 'pageAdded' ? 1 : 0,
        pdfExports: event === 'pdfExport' ? 1 : 0,
        activeUsers: event === 'active' ? 1 : 0,
        templateRuled: templateField === 'templateRuled' ? 1 : 0,
        templateBlank: templateField === 'templateBlank' ? 1 : 0,
        templateGrid: templateField === 'templateGrid' ? 1 : 0,
        templateDotted: templateField === 'templateDotted' ? 1 : 0,
        templateCornell: templateField === 'templateCornell' ? 1 : 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (event === 'registration') updates.registrations = increment(1);
      if (event === 'notebookCreated') updates.notebooksCreated = increment(1);
      if (event === 'pageAdded') updates.pagesAdded = increment(1);
      if (event === 'pdfExport') updates.pdfExports = increment(1);
      if (event === 'active') updates.activeUsers = increment(1);
      if (templateField) updates[templateField] = increment(1);
      await updateDoc(ref, updates);
    }
  } catch {
    // Non-blocking analytics increment
  }
}

// ---------- App Settings ----------

export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    if (!snap.exists()) return DEFAULT_APP_SETTINGS;
    return { ...DEFAULT_APP_SETTINGS, ...(snap.data() as Partial<AppSettings>) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveAppSettings(
  admin: { uid: string; email: string; role: AdminRole },
  updates: Omit<AppSettings, 'updatedAt' | 'updatedBy'>
): Promise<AppSettings> {
  const ref = doc(db, 'appSettings', 'global');
  const payload = {
    appName: updates.appName.trim().slice(0, 80) || 'CopyBook',
    appDescription: updates.appDescription.trim().slice(0, 400),
    landingAnnouncement: updates.landingAnnouncement.trim().slice(0, 300),
    globalBanner: updates.globalBanner.trim().slice(0, 300),
    maintenanceMode: Boolean(updates.maintenanceMode),
    registrationEnabled: Boolean(updates.registrationEnabled),
    supportEmail: updates.supportEmail.trim().slice(0, 160),
    supportUrl: updates.supportUrl.trim().slice(0, 300),
    updatedBy: admin.uid,
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  await logAdminAction(admin, {
    action: 'SETTINGS_UPDATED',
    targetType: 'settings',
    targetId: 'global',
    summary: `Updated global settings (maintenance: ${payload.maintenanceMode ? 'ON' : 'OFF'}, registration: ${payload.registrationEnabled ? 'ON' : 'OFF'}).`,
  });
  return { ...payload, updatedAt: new Date() };
}

// ---------- Announcements ----------

export async function fetchPublishedAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(
      collection(db, 'announcements'),
      where('published', '==', true),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Announcement)
      .filter((a) => !a.scheduledFor || new Date(a.scheduledFor).getTime() <= Date.now())
      .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchAllAnnouncements(): Promise<Announcement[]> {
  const q = query(collection(db, 'announcements'), limit(100));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as Announcement)
    .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
}

export async function saveAnnouncement(
  admin: { uid: string; email: string; name: string; role: AdminRole },
  input: {
    id?: string;
    title: string;
    body: string;
    severity: Announcement['severity'];
    published: boolean;
    audience: Announcement['audience'];
    scheduledFor?: string;
  }
): Promise<Announcement> {
  const isEdit = Boolean(input.id);
  const id = input.id || generateSafeId('ann');
  const ref = doc(db, 'announcements', id);

  if (isEdit) {
    await updateDoc(ref, {
      title: input.title.trim().slice(0, 120),
      body: input.body.trim().slice(0, 1200),
      severity: input.severity,
      published: Boolean(input.published),
      audience: input.audience,
      scheduledFor: (input.scheduledFor || '').slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(admin, {
      action: input.published ? 'ANNOUNCEMENT_PUBLISHED' : 'ANNOUNCEMENT_UPDATED',
      targetType: 'announcement',
      targetId: id,
      summary: `Updated announcement "${input.title.trim().slice(0, 80)}".`,
    });
    const fresh = await getDoc(ref);
    return fresh.data() as Announcement;
  }

  const docData = {
    id,
    title: input.title.trim().slice(0, 120),
    body: input.body.trim().slice(0, 1200),
    severity: input.severity,
    published: Boolean(input.published),
    audience: input.audience,
    scheduledFor: (input.scheduledFor || '').slice(0, 40),
    authorUid: admin.uid,
    authorName: (admin.name || admin.email || 'Admin').slice(0, 120),
  };
  await setDoc(ref, {
    ...docData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(admin, {
    action: 'ANNOUNCEMENT_CREATED',
    targetType: 'announcement',
    targetId: id,
    summary: `Created announcement "${docData.title}" (${docData.published ? 'published' : 'draft'}).`,
  });
  return { ...docData, createdAt: new Date(), updatedAt: new Date() };
}

export async function deleteAnnouncement(
  admin: { uid: string; email: string; role: AdminRole },
  announcement: Announcement
): Promise<void> {
  await deleteDoc(doc(db, 'announcements', announcement.id));
  await logAdminAction(admin, {
    action: 'ANNOUNCEMENT_DELETED',
    targetType: 'announcement',
    targetId: announcement.id,
    summary: `Deleted announcement "${announcement.title}".`,
  });
}

// ---------- Admin User & Notebook Queries ----------

export async function fetchUsersList(maxRows = 150): Promise<UserSummary[]> {
  const q = query(collection(db, 'userSummaries'), limit(Math.min(maxRows, 300)));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as UserSummary)
    .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
}

export async function updateUserAccountStatus(
  admin: { uid: string; email: string; role: AdminRole },
  target: UserSummary,
  status: UserAccountStatus
): Promise<void> {
  await updateDoc(doc(db, 'userSummaries', target.uid), {
    status,
    updatedAt: serverTimestamp(),
  });
  const actionMap: Record<UserAccountStatus, string> = {
    active: 'USER_REACTIVATED',
    suspended: 'USER_SUSPENDED',
    disabled: 'USER_DISABLED',
    deleted: 'USER_DELETED',
  };
  await logAdminAction(admin, {
    action: actionMap[status],
    targetType: 'user',
    targetId: target.uid,
    summary: `Changed account status for ${target.email || target.displayName} to "${status}".`,
  });
}

export async function fetchNotebookIndexList(maxRows = 200): Promise<NotebookIndexRecord[]> {
  const q = query(collection(db, 'notebookIndex'), limit(Math.min(maxRows, 300)));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as NotebookIndexRecord)
    .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
}

export async function fetchAdminRoles(): Promise<AdminUserRecord[]> {
  const q = query(collection(db, 'admins'), limit(100));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as AdminUserRecord)
    .sort((a, b) => a.role.localeCompare(b.role));
}

export async function assignAdminRole(
  admin: { uid: string; email: string; role: AdminRole },
  input: { uid: string; email: string; displayName: string; role: AdminRole }
): Promise<AdminUserRecord> {
  const cleanUid = input.uid.trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
    throw new Error('Firebase UID must contain only letters, numbers, underscores, or hyphens.');
  }
  const ref = doc(db, 'admins', cleanUid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      email: input.email.trim().toLowerCase().slice(0, 200),
      displayName: input.displayName.trim().slice(0, 120),
      role: input.role,
      assignedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      uid: cleanUid,
      email: input.email.trim().toLowerCase().slice(0, 200),
      displayName: input.displayName.trim().slice(0, 120),
      role: input.role,
      assignedBy: admin.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await logAdminAction(admin, {
    action: 'ADMIN_ROLE_ASSIGNED',
    targetType: 'admin',
    targetId: cleanUid,
    summary: `Assigned role ${input.role} to ${input.email.trim() || cleanUid}.`,
  });
  const saved = await getDoc(ref);
  return saved.data() as AdminUserRecord;
}

export async function revokeAdminRole(
  admin: { uid: string; email: string; role: AdminRole },
  target: AdminUserRecord
): Promise<void> {
  if (target.uid === admin.uid) {
    throw new Error('You cannot remove your own SUPER_ADMIN access.');
  }
  await deleteDoc(doc(db, 'admins', target.uid));
  await logAdminAction(admin, {
    action: 'ADMIN_ROLE_REVOKED',
    targetType: 'admin',
    targetId: target.uid,
    summary: `Revoked ${target.role} access from ${target.email || target.uid}.`,
  });
}

// ---------- Analytics & Efficient Overview ----------

export interface OverviewMetrics {
  totalUsers: number;
  activeUsersCount: number;
  totalNotebooks: number;
  totalPages: number;
  totalPdfExports: number;
  newRegistrationsToday: number;
  newRegistrationsWeek: number;
  newRegistrationsMonth: number;
  templateCounts: Record<NotebookTemplate, number>;
  series: AnalyticsDailyRecord[];
}

export async function fetchAnalyticsSeries(days: number): Promise<AnalyticsDailyRecord[]> {
  const keys = getRecentDateKeys(days);
  const startKey = keys[0];
  const map = new Map<string, AnalyticsDailyRecord>();

  try {
    const q = query(
      collection(db, 'analyticsDaily'),
      where('date', '>=', startKey),
      orderBy('date', 'asc'),
      limit(Math.min(days + 5, 120))
    );
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      const rec = d.data() as AnalyticsDailyRecord;
      map.set(rec.date, rec);
    });
  } catch {
    // Fallback when empty collection or first run
  }

  return keys.map(
    (date) =>
      map.get(date) || {
        date,
        registrations: 0,
        notebooksCreated: 0,
        pagesAdded: 0,
        pdfExports: 0,
        activeUsers: 0,
        templateRuled: 0,
        templateBlank: 0,
        templateGrid: 0,
        templateDotted: 0,
        templateCornell: 0,
      }
  );
}

export async function fetchAdminOverview(): Promise<{
  metrics: OverviewMetrics;
  recentLogs: AdminLogEntry[];
  recentUsers: UserSummary[];
}> {
  const [
    userCountSnap,
    activeCountSnap,
    nbCountSnap,
    series30,
    users,
    notebooks,
    recentLogs,
  ] = await Promise.all([
    getCountFromServer(collection(db, 'userSummaries')).catch(() => null),
    getCountFromServer(
      query(collection(db, 'userSummaries'), where('status', '==', 'active'))
    ).catch(() => null),
    getCountFromServer(collection(db, 'notebookIndex')).catch(() => null),
    fetchAnalyticsSeries(30),
    fetchUsersList(150).catch(() => [] as UserSummary[]),
    fetchNotebookIndexList(200).catch(() => [] as NotebookIndexRecord[]),
    fetchAdminLogs(12).catch(() => [] as AdminLogEntry[]),
  ]);

  const totalPagesFromNb = notebooks.reduce((s, n) => s + (n.pageCount || 1), 0);
  const totalPagesFromUsers = users.reduce((s, u) => s + (u.pageCount || 0), 0);
  const totalPdfExports = users.reduce((s, u) => s + (u.pdfExportCount || 0), 0);

  const templateCounts: Record<NotebookTemplate, number> = {
    ruled: 0,
    blank: 0,
    grid: 0,
    dotted: 0,
    cornell: 0,
  };
  notebooks.forEach((n) => {
    if (n.template in templateCounts) {
      templateCounts[n.template] += 1;
    }
  });

  const today = series30[series30.length - 1];
  const last7 = series30.slice(-7);

  return {
    metrics: {
      totalUsers: userCountSnap ? userCountSnap.data().count : users.length,
      activeUsersCount: activeCountSnap
        ? activeCountSnap.data().count
        : users.filter((u) => u.status === 'active').length,
      totalNotebooks: nbCountSnap ? nbCountSnap.data().count : notebooks.length,
      totalPages: Math.max(totalPagesFromNb, totalPagesFromUsers),
      totalPdfExports,
      newRegistrationsToday: today?.registrations || 0,
      newRegistrationsWeek: last7.reduce((s, d) => s + d.registrations, 0),
      newRegistrationsMonth: series30.reduce((s, d) => s + d.registrations, 0),
      templateCounts,
      series: series30,
    },
    recentLogs,
    recentUsers: users.slice(0, 6),
  };
}

function toMs(ts: unknown): number {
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
