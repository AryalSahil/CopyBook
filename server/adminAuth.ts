import crypto from 'crypto';
import type express from 'express';

export const ADMIN_COOKIE_NAME = 'copybook_admin_sid';
const SCRYPT_KEYLEN = 64;
const MAX_IP_FAILURES = 5;
const MAX_GLOBAL_FAILURES = 20;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_MAX_MS = 8 * 60 * 60 * 1000;
const SESSION_MAX_AGE_SEC = Math.floor(ABSOLUTE_MAX_MS / 1000);
const MIN_NEW_PASSWORD_LENGTH = 8;

interface PasswordHashRecord {
  saltHex: string;
  hashHex: string;
  mustChangePassword: boolean;
  source: 'env' | 'setup' | 'changed';
  updatedAt: number;
}

export interface AdminSessionRecord {
  tokenHash: string;
  createdAt: number;
  lastActivityAt: number;
  ip: string;
  userAgent: string;
}

interface FailureBucket {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

export interface ServerSecurityEvent {
  id: string;
  action:
    | 'ADMIN_SETUP'
    | 'ADMIN_LOGIN'
    | 'ADMIN_LOGIN_FAILED'
    | 'ADMIN_LOGIN_LOCKED'
    | 'ADMIN_LOGOUT'
    | 'ADMIN_PASSWORD_CHANGED'
    | 'ADMIN_SESSION_REVOKED'
    | 'MAINTENANCE_UPDATED'
    | 'MAINTENANCE_AUTO_ENDED'
    | 'FEATURE_FLAGS_UPDATED'
    | 'FEATURE_BLOCKED';
  summary: string;
  ip: string;
  userAgent: string;
  createdAt: number;
}

const MAX_SECURITY_EVENTS = 300;
let credential: PasswordHashRecord | null = null;
let lastEnvPasscode: string | null = null;
const sessions = new Map<string, AdminSessionRecord>();
const ipFailures = new Map<string, FailureBucket>();
let globalFailure: FailureBucket = { count: 0, firstAttemptAt: 0, lockedUntil: 0 };
const securityEvents: ServerSecurityEvent[] = [];

export function recordSecurityEvent(
  action: ServerSecurityEvent['action'],
  summary: string,
  req?: express.Request
): ServerSecurityEvent {
  const evt: ServerSecurityEvent = {
    id: `sec_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    action,
    summary: summary.slice(0, 320),
    ip: req ? getClientIp(req) : 'server',
    userAgent: req ? String(req.headers['user-agent'] || '').slice(0, 140) : 'system',
    createdAt: Date.now(),
  };
  securityEvents.unshift(evt);
  if (securityEvents.length > MAX_SECURITY_EVENTS) {
    securityEvents.length = MAX_SECURITY_EVENTS;
  }
  return evt;
}

export function getSecurityEvents(limitCount = 150): ServerSecurityEvent[] {
  return securityEvents.slice(0, Math.min(Math.max(1, limitCount), MAX_SECURITY_EVENTS));
}

export function listActiveAdminSessions(currentTokenHash?: string) {
  pruneExpiredState();
  return Array.from(sessions.values())
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
    .map((s) => ({
      idPrefix: s.tokenHash.slice(0, 12),
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt,
      expiresAt: Math.min(s.lastActivityAt + IDLE_TIMEOUT_MS, s.createdAt + ABSOLUTE_MAX_MS),
      ip: s.ip,
      userAgent: s.userAgent,
      current: Boolean(currentTokenHash && s.tokenHash === currentTokenHash),
    }));
}

export function revokeAdminSessionByPrefix(prefix: string): boolean {
  if (!prefix || prefix.length < 8) return false;
  for (const key of sessions.keys()) {
    if (key.startsWith(prefix)) {
      sessions.delete(key);
      return true;
    }
  }
  return false;
}

function hashPasswordScrypt(plain: string): { saltHex: string; hashHex: string } {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN, { N: 16384, r: 8, p: 1 });
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function verifyPasswordScrypt(plain: string, record: PasswordHashRecord): boolean {
  const salt = Buffer.from(record.saltHex, 'hex');
  const expected = Buffer.from(record.hashHex, 'hex');
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN, { N: 16384, r: 8, p: 1 });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Syncs the in-memory hashed credential from server-side process.env.ADMIN_PASSCODE
 * when set (never persisting plaintext or hardcoding a secret in code).
 * A newly set or updated ADMIN_PASSCODE overrides any prior fallback setup hash.
 */
function syncCredentialFromEnv(): PasswordHashRecord | null {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass && envPass !== lastEnvPasscode) {
    lastEnvPasscode = envPass;
    const { saltHex, hashHex } = hashPasswordScrypt(envPass);
    credential = {
      saltHex,
      hashHex,
      mustChangePassword: true,
      source: 'env',
      updatedAt: Date.now(),
    };
    sessions.clear();
  }
  return credential;
}

export function isAdminPasswordConfigured(): boolean {
  return Boolean(syncCredentialFromEnv());
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function getClientIp(req: express.Request): string {
  const ip = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
  return ip.slice(0, 64);
}

export function setAdminSessionCookie(res: express.Response, rawToken: string): void {
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${SESSION_MAX_AGE_SEC}`
  );
}

export function clearAdminSessionCookie(res: express.Response): void {
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

/**
 * CSRF protection for cookie-authenticated mutations: requires either a matching
 * Origin host (vs X-Forwarded-Host or Host) or the explicit X-Requested-With header.
 */
export function verifySameOriginOrHeader(req: express.Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw === 'CopyBook-Admin') return true;

  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!rawHost) return false;

  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === rawHost;
  } catch {
    return false;
  }
}

function checkLockout(bucket: FailureBucket | undefined, now: number): number {
  if (!bucket) return 0;
  if (bucket.lockedUntil > now) {
    return Math.ceil((bucket.lockedUntil - now) / 1000);
  }
  return 0;
}

function recordFailure(ip: string, now: number): { locked: boolean; retryAfterSec: number; remaining: number } {
  // Update IP bucket
  let bucket = ipFailures.get(ip);
  if (!bucket || now - bucket.firstAttemptAt > FAILURE_WINDOW_MS) {
    bucket = { count: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  bucket.count += 1;
  if (bucket.count >= MAX_IP_FAILURES) {
    bucket.lockedUntil = now + LOCKOUT_DURATION_MS;
    bucket.count = 0;
    bucket.firstAttemptAt = now;
  }
  ipFailures.set(ip, bucket);

  // Update global bucket
  if (now - globalFailure.firstAttemptAt > FAILURE_WINDOW_MS) {
    globalFailure = { count: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  globalFailure.count += 1;
  if (globalFailure.count >= MAX_GLOBAL_FAILURES) {
    globalFailure.lockedUntil = now + LOCKOUT_DURATION_MS;
    globalFailure.count = 0;
    globalFailure.firstAttemptAt = now;
  }

  const ipLock = checkLockout(bucket, now);
  const globalLock = checkLockout(globalFailure, now);
  const retryAfterSec = Math.max(ipLock, globalLock);
  return {
    locked: retryAfterSec > 0,
    retryAfterSec,
    remaining: Math.max(0, MAX_IP_FAILURES - bucket.count),
  };
}

function createSession(ip: string, userAgent: string): { rawToken: string; record: AdminSessionRecord } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const record: AdminSessionRecord = {
    tokenHash,
    createdAt: now,
    lastActivityAt: now,
    ip,
    userAgent: userAgent.slice(0, 200),
  };
  sessions.set(tokenHash, record);
  return { rawToken, record };
}

export function getValidAdminSession(req: express.Request): AdminSessionRecord | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[ADMIN_COOKIE_NAME];
  if (!rawToken || rawToken.length < 24) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = sessions.get(tokenHash);
  if (!session) return null;

  const now = Date.now();
  if (now - session.lastActivityAt > IDLE_TIMEOUT_MS || now - session.createdAt > ABSOLUTE_MAX_MS) {
    sessions.delete(tokenHash);
    return null;
  }

  session.lastActivityAt = now;
  return session;
}

export function revokeAdminSession(req: express.Request): void {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[ADMIN_COOKIE_NAME];
  if (!rawToken) return;
  sessions.delete(hashSessionToken(rawToken));
}

function pruneExpiredState(): void {
  const now = Date.now();
  for (const [key, sess] of sessions.entries()) {
    if (now - sess.lastActivityAt > IDLE_TIMEOUT_MS || now - sess.createdAt > ABSOLUTE_MAX_MS) {
      sessions.delete(key);
    }
  }
  for (const [ip, bucket] of ipFailures.entries()) {
    if (bucket.lockedUntil <= now && now - bucket.firstAttemptAt > FAILURE_WINDOW_MS) {
      ipFailures.delete(ip);
    }
  }
}

const cleanupTimer = setInterval(pruneExpiredState, 5 * 60 * 1000);
cleanupTimer.unref?.();

export function registerAdminAuthRoutes(app: express.Express): void {
  // Always prevent caching of auth responses
  app.use('/api/admin/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    next();
  });

  // Check current configuration & admin session status
  app.get('/api/admin/auth/status', (req, res) => {
    const cred = syncCredentialFromEnv();
    const session = getValidAdminSession(req);
    return res.json({
      configured: Boolean(cred),
      setupRequired: !cred,
      authenticated: Boolean(session),
      mustChangePassword: Boolean(session && cred?.mustChangePassword),
      idleTimeoutMinutes: Math.floor(IDLE_TIMEOUT_MS / 60000),
      sessionExpiresAt: session
        ? Math.min(session.lastActivityAt + IDLE_TIMEOUT_MS, session.createdAt + ABSOLUTE_MAX_MS)
        : null,
    });
  });

  // Strict session validation endpoint for protected routes
  app.get('/api/admin/auth/session', (req, res) => {
    const cred = syncCredentialFromEnv();
    const session = getValidAdminSession(req);
    if (!session) {
      clearAdminSessionCookie(res);
      return res.status(401).json({
        authenticated: false,
        error: 'Administrator session required or expired.',
      });
    }
    return res.json({
      authenticated: true,
      mustChangePassword: Boolean(cred?.mustChangePassword),
      credentialSource: cred?.source || 'setup',
      idleTimeoutMinutes: Math.floor(IDLE_TIMEOUT_MS / 60000),
      expiresAt: Math.min(
        session.lastActivityAt + IDLE_TIMEOUT_MS,
        session.createdAt + ABSOLUTE_MAX_MS
      ),
    });
  });

  // One-time initial provisioning setup (ONLY allowed when ADMIN_PASSCODE is unset
  // AND no password hash has been saved yet; atomically locks itself once set).
  app.post('/api/admin/auth/setup', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    if (syncCredentialFromEnv()) {
      return res.status(409).json({
        error: 'Administrator password is already configured. Please sign in instead.',
      });
    }

    const { password, confirmPassword } = req.body ?? {};
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const { saltHex, hashHex } = hashPasswordScrypt(password);
    credential = {
      saltHex,
      hashHex,
      // Prompt immediate rotation after initial provisioning so the first setup password is temporary.
      mustChangePassword: true,
      source: 'setup',
      updatedAt: Date.now(),
    };

    const { rawToken } = createSession(getClientIp(req), String(req.headers['user-agent'] || ''));
    setAdminSessionCookie(res, rawToken);
    recordSecurityEvent(
      'ADMIN_SETUP',
      'Initial administrator password provisioned via one-time setup form.',
      req
    );

    return res.status(201).json({
      authenticated: true,
      mustChangePassword: true,
      message: 'Initial admin password saved. Please set a new permanent password to continue.',
    });
  });

  // Password-only administrator login with scrypt verification, rate limiting & lockout
  app.post('/api/admin/auth/login', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }

    const cred = syncCredentialFromEnv();
    if (!cred) {
      return res.status(503).json({
        setupRequired: true,
        error: 'Administrator password has not been provisioned yet.',
      });
    }

    const ip = getClientIp(req);
    const now = Date.now();
    const lockSec = Math.max(
      checkLockout(ipFailures.get(ip), now),
      checkLockout(globalFailure, now)
    );
    if (lockSec > 0) {
      res.setHeader('Retry-After', String(lockSec));
      const mins = Math.ceil(lockSec / 60);
      return res.status(429).json({
        locked: true,
        retryAfterSec: lockSec,
        error: `Too many failed attempts. Admin login is temporarily locked for ${mins} minute${mins === 1 ? '' : 's'}.`,
      });
    }

    const { password } = req.body ?? {};
    if (typeof password !== 'string' || !password || password.length > 128) {
      return res.status(400).json({ error: 'Please enter the administrator password.' });
    }

    const ok = verifyPasswordScrypt(password, cred);
    if (!ok) {
      const fail = recordFailure(ip, now);
      if (fail.locked) {
        recordSecurityEvent(
          'ADMIN_LOGIN_LOCKED',
          `Admin login temporarily locked after repeated failed attempts (${fail.retryAfterSec}s).`,
          req
        );
        res.setHeader('Retry-After', String(fail.retryAfterSec));
        const mins = Math.ceil(fail.retryAfterSec / 60);
        return res.status(429).json({
          locked: true,
          retryAfterSec: fail.retryAfterSec,
          error: `Too many failed attempts. Admin login is temporarily locked for ${mins} minute${mins === 1 ? '' : 's'}.`,
        });
      }
      recordSecurityEvent(
        'ADMIN_LOGIN_FAILED',
        `Rejected invalid administrator password attempt (${fail.remaining} remaining).`,
        req
      );
      return res.status(401).json({
        authenticated: false,
        remainingAttempts: fail.remaining,
        error: `Invalid administrator password. ${fail.remaining} attempt${fail.remaining === 1 ? '' : 's'} remaining before temporary lockout.`,
      });
    }

    // Success: reset failure counters and issue a fresh rotating session
    ipFailures.delete(ip);
    const existing = getValidAdminSession(req);
    if (existing) {
      sessions.delete(existing.tokenHash);
    }
    const { rawToken } = createSession(ip, String(req.headers['user-agent'] || ''));
    setAdminSessionCookie(res, rawToken);
    recordSecurityEvent(
      'ADMIN_LOGIN',
      'Administrator authenticated successfully via password login.',
      req
    );

    return res.json({
      authenticated: true,
      mustChangePassword: cred.mustChangePassword,
      idleTimeoutMinutes: Math.floor(IDLE_TIMEOUT_MS / 60000),
    });
  });

  // Change admin password (requires valid authenticated admin session + current password)
  app.post('/api/admin/auth/change-password', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }

    const session = getValidAdminSession(req);
    if (!session) {
      clearAdminSessionCookie(res);
      return res.status(401).json({ error: 'Administrator session required or expired.' });
    }

    const cred = syncCredentialFromEnv();
    if (!cred) {
      return res.status(503).json({ error: 'Administrator password is not configured.' });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ error: 'Please enter your current password.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < MIN_NEW_PASSWORD_LENGTH || newPassword.length > 128) {
      return res.status(400).json({
        error: `New password must be at least ${MIN_NEW_PASSWORD_LENGTH} characters long.`,
      });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords do not match.' });
    }
    if (!verifyPasswordScrypt(currentPassword, cred)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    if (verifyPasswordScrypt(newPassword, cred)) {
      return res.status(400).json({
        error: 'New password must be different from your current password.',
      });
    }

    const { saltHex, hashHex } = hashPasswordScrypt(newPassword);
    credential = {
      saltHex,
      hashHex,
      mustChangePassword: false,
      source: 'changed',
      updatedAt: Date.now(),
    };

    // Invalidate all other sessions & rotate the caller's session token
    sessions.clear();
    const { rawToken } = createSession(getClientIp(req), String(req.headers['user-agent'] || ''));
    setAdminSessionCookie(res, rawToken);
    recordSecurityEvent(
      'ADMIN_PASSWORD_CHANGED',
      'Administrator password rotated; all other active admin sessions were invalidated.',
      req
    );

    return res.json({
      success: true,
      mustChangePassword: false,
      message: 'Administrator password updated successfully.',
    });
  });

  // Logout & immediately revoke session server-side
  app.post('/api/admin/auth/logout', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    revokeAdminSession(req);
    clearAdminSessionCookie(res);
    recordSecurityEvent('ADMIN_LOGOUT', 'Administrator session signed out and revoked.', req);
    return res.json({ loggedOut: true });
  });
}
