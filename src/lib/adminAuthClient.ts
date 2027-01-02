export interface AdminAuthStatus {
  configured: boolean;
  setupRequired: boolean;
  authenticated: boolean;
  mustChangePassword: boolean;
  idleTimeoutMinutes: number;
  sessionExpiresAt: number | null;
}

export interface AdminLoginResult {
  ok: boolean;
  status: number;
  authenticated?: boolean;
  mustChangePassword?: boolean;
  setupRequired?: boolean;
  locked?: boolean;
  retryAfterSec?: number;
  remainingAttempts?: number;
  error?: string;
}

const CSRF_HEADER = { 'X-Requested-With': 'CopyBook-Admin' };

async function parseJsonSafe<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    return {} as T;
  }
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/auth/status', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await parseJsonSafe<Partial<AdminAuthStatus>>(res);
  return {
    configured: Boolean(data.configured),
    setupRequired: Boolean(data.setupRequired),
    authenticated: Boolean(data.authenticated),
    mustChangePassword: Boolean(data.mustChangePassword),
    idleTimeoutMinutes: typeof data.idleTimeoutMinutes === 'number' ? data.idleTimeoutMinutes : 30,
    sessionExpiresAt: typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : null,
  };
}

export async function validateAdminSession(): Promise<{
  authenticated: boolean;
  mustChangePassword: boolean;
  expiresAt: number | null;
}> {
  const res = await fetch('/api/admin/auth/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok) {
    return { authenticated: false, mustChangePassword: false, expiresAt: null };
  }
  const data = await parseJsonSafe<{
    authenticated?: boolean;
    mustChangePassword?: boolean;
    expiresAt?: number;
  }>(res);
  return {
    authenticated: Boolean(data.authenticated),
    mustChangePassword: Boolean(data.mustChangePassword),
    expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : null,
  };
}

export async function setupInitialAdminPassword(
  password: string,
  confirmPassword: string
): Promise<AdminLoginResult> {
  const res = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...CSRF_HEADER,
    },
    body: JSON.stringify({ password, confirmPassword }),
  });
  const data = await parseJsonSafe<AdminLoginResult>(res);
  return {
    ...data,
    ok: res.ok,
    status: res.status,
  };
}

export async function loginAdminWithPassword(password: string): Promise<AdminLoginResult> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...CSRF_HEADER,
    },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe<AdminLoginResult>(res);
  return {
    ...data,
    ok: res.ok,
    status: res.status,
  };
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<{ ok: boolean; error?: string; message?: string }> {
  const res = await fetch('/api/admin/auth/change-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...CSRF_HEADER,
    },
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
  });
  const data = await parseJsonSafe<{ error?: string; message?: string }>(res);
  return { ok: res.ok, error: data.error, message: data.message };
}

export async function logoutAdminSession(): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      ...CSRF_HEADER,
    },
  }).catch(() => undefined);
}

export interface PlatformStatusResponse {
  serverTime: number;
  maintenance: {
    active: boolean;
    emergencyActive: boolean;
    scheduledActive: boolean;
    scheduledUpcoming: boolean;
    scheduledStartAt: string;
    scheduledEndAt: string;
    durationMinutes: number;
    heading: string;
    description: string;
    announcement: string;
    supportEmail: string;
    supportUrl: string;
    allowReadOnlyNotebooks: boolean;
    scopes: {
      entireApp: boolean;
      studentDashboard: boolean;
      notebookEditor: boolean;
      registrations: boolean;
      pdfExports: boolean;
      landingPage: boolean;
    };
    updatedAt: number;
  };
  features: {
    newUserRegistration: boolean;
    googleSignIn: boolean;
    notebookCreation: boolean;
    notebookEditing: boolean;
    pdfExports: boolean;
    imageUploads: boolean;
    offlineSync: boolean;
    pwaInstallPrompts: boolean;
    publicSharing: boolean;
    announcements: boolean;
    updatedAt: number;
  };
  bypassAuthorized: boolean;
  bypassSource: 'admin-session' | 'allowlist' | null;
  appVersion: string;
}

export async function fetchPlatformStatus(idToken?: string): Promise<PlatformStatusResponse | null> {
  try {
    const headers: Record<string, string> = {};
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const res = await fetch('/api/platform/status', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
    });
    if (!res.ok) return null;
    return (await res.json()) as PlatformStatusResponse;
  } catch {
    return null;
  }
}

export async function authorizePdfExport(): Promise<{ allowed: boolean; error?: string }> {
  try {
    const res = await fetch('/api/pdf/authorize', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...CSRF_HEADER,
      },
    });
    if (res.ok) return { allowed: true };
    const data = await parseJsonSafe<{ error?: string }>(res);
    return { allowed: false, error: data.error || 'PDF exports are currently unavailable.' };
  } catch {
    return { allowed: true };
  }
}

export async function pushServerMaintenanceConfig(payload: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/maintenance', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...CSRF_HEADER,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerMaintenanceConfig(): Promise<{
  config: Record<string, unknown>;
  effective: Record<string, unknown>;
} | null> {
  try {
    const res = await fetch('/api/admin/maintenance', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      config: Record<string, unknown>;
      effective: Record<string, unknown>;
    };
  } catch {
    return null;
  }
}

export async function pushServerFeatureFlags(payload: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/features', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...CSRF_HEADER,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchSecurityEvents() {
  const res = await fetch('/api/admin/security/logs', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = await parseJsonSafe<{ events?: Array<{
    id: string;
    action: string;
    summary: string;
    ip: string;
    userAgent: string;
    createdAt: number;
  }> }>(res);
  return data.events || [];
}

export async function fetchActiveAdminSessions() {
  const res = await fetch('/api/admin/sessions', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = await parseJsonSafe<{ sessions?: Array<{
    idPrefix: string;
    createdAt: number;
    lastActivityAt: number;
    expiresAt: number;
    ip: string;
    userAgent: string;
    current: boolean;
  }> }>(res);
  return data.sessions || [];
}

export async function revokeOtherAdminSession(idPrefix: string) {
  const res = await fetch(`/api/admin/sessions/${encodeURIComponent(idPrefix)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { ...CSRF_HEADER },
  });
  const data = await parseJsonSafe<{ ok?: boolean; error?: string; sessions?: Array<{
    idPrefix: string;
    createdAt: number;
    lastActivityAt: number;
    expiresAt: number;
    ip: string;
    userAgent: string;
    current: boolean;
  }> }>(res);
  return { ok: res.ok, error: data.error, sessions: data.sessions || [] };
}
