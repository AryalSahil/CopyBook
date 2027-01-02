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
