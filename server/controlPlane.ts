import type express from 'express';
import {
  getSecurityEvents,
  getValidAdminSession,
  listActiveAdminSessions,
  recordSecurityEvent,
  revokeAdminSessionByPrefix,
  verifySameOriginOrHeader,
} from './adminAuth';

export interface ServerMaintenanceScopes {
  entireApp: boolean;
  studentDashboard: boolean;
  notebookEditor: boolean;
  registrations: boolean;
  pdfExports: boolean;
  landingPage: boolean;
}

export interface ServerMaintenanceConfig {
  entireApp: boolean;
  emergencyEnabled: boolean;
  scheduledEnabled: boolean;
  scheduledStartAt: string;
  scheduledEndAt: string;
  durationMinutes: number;
  heading: string;
  description: string;
  announcement: string;
  supportEmail: string;
  supportUrl: string;
  allowReadOnlyNotebooks: boolean;
  bypassEmails: string[];
  scopes: ServerMaintenanceScopes;
  reason: string;
  updatedAt: number;
}

export interface ServerFeatureFlags {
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
}

export const DEFAULT_MAINTENANCE_CONFIG: ServerMaintenanceConfig = {
  entireApp: false,
  emergencyEnabled: false,
  scheduledEnabled: false,
  scheduledStartAt: '',
  scheduledEndAt: '',
  durationMinutes: 60,
  heading: 'CopyBook is getting an upgrade!',
  description:
    "We're making CopyBook better for your study experience. Our team is working on improvements. Please check back soon.",
  announcement: '',
  supportEmail: 'support@copybook.app',
  supportUrl: '',
  allowReadOnlyNotebooks: false,
  bypassEmails: [],
  scopes: {
    entireApp: false,
    studentDashboard: false,
    notebookEditor: false,
    registrations: false,
    pdfExports: false,
    landingPage: false,
  },
  reason: '',
  updatedAt: Date.now(),
};

export const DEFAULT_FEATURE_FLAGS: ServerFeatureFlags = {
  newUserRegistration: true,
  googleSignIn: true,
  notebookCreation: true,
  notebookEditing: true,
  pdfExports: true,
  imageUploads: true,
  offlineSync: true,
  pwaInstallPrompts: true,
  publicSharing: false,
  announcements: true,
  updatedAt: Date.now(),
};

let maintenanceConfig: ServerMaintenanceConfig = {
  ...DEFAULT_MAINTENANCE_CONFIG,
  scopes: { ...DEFAULT_MAINTENANCE_CONFIG.scopes },
  bypassEmails: [],
};

let featureFlags: ServerFeatureFlags = { ...DEFAULT_FEATURE_FLAGS };

function parseIsoMs(raw: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function sanitizeSafeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeMaintenanceInput(input: Record<string, unknown>): ServerMaintenanceConfig {
  const rawScopes = (input.scopes ?? {}) as Record<string, unknown>;
  const scopes: ServerMaintenanceScopes = {
    entireApp: Boolean(rawScopes.entireApp ?? input.entireApp ?? maintenanceConfig.scopes.entireApp),
    studentDashboard: Boolean(rawScopes.studentDashboard ?? maintenanceConfig.scopes.studentDashboard),
    notebookEditor: Boolean(rawScopes.notebookEditor ?? maintenanceConfig.scopes.notebookEditor),
    registrations: Boolean(rawScopes.registrations ?? maintenanceConfig.scopes.registrations),
    pdfExports: Boolean(rawScopes.pdfExports ?? maintenanceConfig.scopes.pdfExports),
    landingPage: Boolean(rawScopes.landingPage ?? maintenanceConfig.scopes.landingPage),
  };

  const bypassRaw = Array.isArray(input.bypassEmails) ? input.bypassEmails : [];
  const bypassEmails = bypassRaw
    .map((e) => String(e || '').trim().toLowerCase())
    .filter((e) => e.includes('@') && e.length <= 200)
    .slice(0, 50);

  const scheduledStartAt =
    typeof input.scheduledStartAt === 'string' ? input.scheduledStartAt.trim().slice(0, 40) : '';
  const scheduledEndAt =
    typeof input.scheduledEndAt === 'string' ? input.scheduledEndAt.trim().slice(0, 40) : '';
  const durationMinutes = Math.max(
    5,
    Math.min(10080, Number(input.durationMinutes) || 60)
  );

  const entireApp = Boolean(input.entireApp);
  scopes.entireApp = entireApp;

  return {
    entireApp,
    emergencyEnabled: Boolean(input.emergencyEnabled),
    scheduledEnabled: Boolean(input.scheduledEnabled),
    scheduledStartAt,
    scheduledEndAt,
    durationMinutes,
    heading:
      typeof input.heading === 'string' && input.heading.trim()
        ? input.heading.trim().slice(0, 140)
        : DEFAULT_MAINTENANCE_CONFIG.heading,
    description:
      typeof input.description === 'string' && input.description.trim()
        ? input.description.trim().slice(0, 500)
        : DEFAULT_MAINTENANCE_CONFIG.description,
    announcement:
      typeof input.announcement === 'string' ? input.announcement.trim().slice(0, 300) : '',
    supportEmail:
      typeof input.supportEmail === 'string'
        ? input.supportEmail.trim().slice(0, 160)
        : DEFAULT_MAINTENANCE_CONFIG.supportEmail,
    supportUrl: sanitizeSafeUrl(input.supportUrl),
    allowReadOnlyNotebooks: Boolean(input.allowReadOnlyNotebooks),
    bypassEmails: Array.from(new Set(bypassEmails)),
    scopes,
    reason: typeof input.reason === 'string' ? input.reason.trim().slice(0, 300) : '',
    updatedAt: Date.now(),
  };
}

function sanitizeFeaturesInput(input: Record<string, unknown>): ServerFeatureFlags {
  return {
    newUserRegistration: Boolean(input.newUserRegistration ?? featureFlags.newUserRegistration),
    googleSignIn: Boolean(input.googleSignIn ?? featureFlags.googleSignIn),
    notebookCreation: Boolean(input.notebookCreation ?? featureFlags.notebookCreation),
    notebookEditing: Boolean(input.notebookEditing ?? featureFlags.notebookEditing),
    pdfExports: Boolean(input.pdfExports ?? featureFlags.pdfExports),
    imageUploads: Boolean(input.imageUploads ?? featureFlags.imageUploads),
    offlineSync: Boolean(input.offlineSync ?? featureFlags.offlineSync),
    pwaInstallPrompts: Boolean(input.pwaInstallPrompts ?? featureFlags.pwaInstallPrompts),
    publicSharing: Boolean(input.publicSharing ?? featureFlags.publicSharing),
    announcements: Boolean(input.announcements ?? featureFlags.announcements),
    updatedAt: Date.now(),
  };
}

export function evaluateEffectiveMaintenance(now = Date.now()) {
  const startMs = parseIsoMs(maintenanceConfig.scheduledStartAt);
  const endMs = parseIsoMs(maintenanceConfig.scheduledEndAt);

  let scheduledActive = false;
  let scheduledUpcoming = false;

  if (maintenanceConfig.scheduledEnabled) {
    if (startMs && now < startMs) {
      scheduledUpcoming = true;
    } else if (endMs && now >= endMs) {
      // Automatically deactivate expired scheduled maintenance window
      maintenanceConfig.scheduledEnabled = false;
      recordSecurityEvent(
        'MAINTENANCE_AUTO_ENDED',
        `Scheduled maintenance window automatically ended at ${new Date(endMs).toISOString()}.`
      );
    } else if (startMs && now >= startMs && (!endMs || now < endMs)) {
      scheduledActive = true;
    }
  }

  const entireAppActive =
    maintenanceConfig.emergencyEnabled ||
    maintenanceConfig.entireApp ||
    maintenanceConfig.scopes.entireApp ||
    scheduledActive;

  return {
    serverTime: now,
    active: entireAppActive,
    emergencyActive: maintenanceConfig.emergencyEnabled,
    scheduledActive,
    scheduledUpcoming,
    scheduledStartAt: maintenanceConfig.scheduledStartAt,
    scheduledEndAt: maintenanceConfig.scheduledEndAt,
    durationMinutes: maintenanceConfig.durationMinutes,
    heading: maintenanceConfig.heading,
    description: maintenanceConfig.description,
    announcement: maintenanceConfig.announcement,
    supportEmail: maintenanceConfig.supportEmail,
    supportUrl: maintenanceConfig.supportUrl,
    allowReadOnlyNotebooks: maintenanceConfig.allowReadOnlyNotebooks,
    bypassEmails: maintenanceConfig.bypassEmails,
    scopes: {
      entireApp: entireAppActive,
      studentDashboard: entireAppActive || maintenanceConfig.scopes.studentDashboard,
      notebookEditor: entireAppActive || maintenanceConfig.scopes.notebookEditor,
      registrations:
        entireAppActive ||
        maintenanceConfig.scopes.registrations ||
        !featureFlags.newUserRegistration,
      pdfExports:
        entireAppActive || maintenanceConfig.scopes.pdfExports || !featureFlags.pdfExports,
      landingPage: entireAppActive || maintenanceConfig.scopes.landingPage,
    },
    reason: maintenanceConfig.reason,
    updatedAt: maintenanceConfig.updatedAt,
  };
}

export function isRequestAdminBypassed(req: express.Request): boolean {
  return Boolean(getValidAdminSession(req));
}

export function checkFeatureOrMaintenance(
  req: express.Request,
  requirement: 'editor' | 'pdf' | 'imageUpload'
): { allowed: boolean; status: number; code: string; message: string } {
  if (isRequestAdminBypassed(req)) {
    return { allowed: true, status: 200, code: 'OK', message: '' };
  }

  const eff = evaluateEffectiveMaintenance();

  if (eff.active && !(requirement === 'editor' && eff.allowReadOnlyNotebooks)) {
    recordSecurityEvent(
      'FEATURE_BLOCKED',
      `Blocked ${requirement} request while maintenance mode is active.`,
      req
    );
    return {
      allowed: false,
      status: 503,
      code: 'MAINTENANCE_ACTIVE',
      message: eff.heading || 'CopyBook is currently under maintenance.',
    };
  }

  if (requirement === 'pdf' && eff.scopes.pdfExports) {
    return {
      allowed: false,
      status: 403,
      code: 'PDF_EXPORT_DISABLED',
      message: 'PDF exports are temporarily disabled by an administrator.',
    };
  }

  if (requirement === 'imageUpload' && !featureFlags.imageUploads) {
    return {
      allowed: false,
      status: 403,
      code: 'IMAGE_UPLOAD_DISABLED',
      message: 'Image uploads and generation are currently disabled by an administrator.',
    };
  }

  if (requirement === 'editor' && (eff.scopes.notebookEditor || !featureFlags.notebookEditing)) {
    return {
      allowed: false,
      status: 403,
      code: 'EDITOR_DISABLED',
      message: 'Notebook editing is temporarily paused by an administrator.',
    };
  }

  return { allowed: true, status: 200, code: 'OK', message: '' };
}

export function registerControlPlaneRoutes(
  app: express.Express,
  verifyBearer?: (req: express.Request) => Promise<{ email?: string; email_verified?: boolean }>
): void {
  // Public server-authoritative platform status endpoint (no secrets/PII beyond bypass flag for caller)
  app.get('/api/platform/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const eff = evaluateEffectiveMaintenance();
    const adminBypass = isRequestAdminBypassed(req);
    let userBypass = false;

    if (!adminBypass && eff.bypassEmails.length > 0 && verifyBearer && req.headers.authorization) {
      try {
        const decoded = await verifyBearer(req);
        if (
          decoded.email_verified &&
          decoded.email &&
          eff.bypassEmails.includes(decoded.email.toLowerCase())
        ) {
          userBypass = true;
        }
      } catch {
        userBypass = false;
      }
    }

    return res.json({
      serverTime: eff.serverTime,
      maintenance: {
        active: eff.active,
        emergencyActive: eff.emergencyActive,
        scheduledActive: eff.scheduledActive,
        scheduledUpcoming: eff.scheduledUpcoming,
        scheduledStartAt: eff.scheduledStartAt,
        scheduledEndAt: eff.scheduledEndAt,
        durationMinutes: eff.durationMinutes,
        heading: eff.heading,
        description: eff.description,
        announcement: eff.announcement,
        supportEmail: eff.supportEmail,
        supportUrl: eff.supportUrl,
        allowReadOnlyNotebooks: eff.allowReadOnlyNotebooks,
        scopes: eff.scopes,
        updatedAt: eff.updatedAt,
      },
      features: { ...featureFlags },
      bypassAuthorized: adminBypass || userBypass,
      bypassSource: adminBypass ? 'admin-session' : userBypass ? 'allowlist' : null,
      appVersion: '2.4.0',
    });
  });

  // Server-side PDF export gate check
  app.post('/api/pdf/authorize', (req, res) => {
    const check = checkFeatureOrMaintenance(req, 'pdf');
    if (!check.allowed) {
      return res.status(check.status).json({
        allowed: false,
        code: check.code,
        error: check.message,
      });
    }
    return res.json({ allowed: true });
  });

  // Admin: read full maintenance config
  app.get('/api/admin/maintenance', (req, res) => {
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    const eff = evaluateEffectiveMaintenance();
    return res.json({
      config: maintenanceConfig,
      effective: eff,
    });
  });

  // Admin: update maintenance config (enforced server-side immediately)
  app.post('/api/admin/maintenance', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    const next = sanitizeMaintenanceInput((req.body ?? {}) as Record<string, unknown>);
    maintenanceConfig = next;
    const eff = evaluateEffectiveMaintenance();
    const stateDesc = eff.emergencyActive
      ? 'EMERGENCY MAINTENANCE ENABLED'
      : eff.active
      ? 'Maintenance mode ENABLED'
      : eff.scheduledUpcoming
      ? `Maintenance SCHEDULED (${next.scheduledStartAt || 'pending'})`
      : 'Maintenance mode DISABLED';
    recordSecurityEvent(
      'MAINTENANCE_UPDATED',
      `${stateDesc}${next.reason ? ` — ${next.reason}` : ''}`,
      req
    );
    return res.json({ ok: true, config: maintenanceConfig, effective: eff });
  });

  // Admin: read feature flags
  app.get('/api/admin/features', (req, res) => {
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    return res.json({ features: featureFlags });
  });

  // Admin: update feature flags (enforced on server endpoints immediately)
  app.post('/api/admin/features', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    const next = sanitizeFeaturesInput((req.body ?? {}) as Record<string, unknown>);
    const changed = Object.keys(next).filter(
      (k) => k !== 'updatedAt' && next[k as keyof ServerFeatureFlags] !== featureFlags[k as keyof ServerFeatureFlags]
    );
    featureFlags = next;
    recordSecurityEvent(
      'FEATURE_FLAGS_UPDATED',
      changed.length > 0
        ? `Updated feature flags: ${changed.join(', ')}.`
        : 'Feature flag settings verified and saved.',
      req
    );
    return res.json({ ok: true, features: featureFlags });
  });

  // Admin: security event log (login, failures, lockouts, password rotation, maintenance, features)
  app.get('/api/admin/security/logs', (req, res) => {
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    return res.json({ events: getSecurityEvents(200) });
  });

  // Admin: active session inspection
  app.get('/api/admin/sessions', (req, res) => {
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    return res.json({ sessions: listActiveAdminSessions(session.tokenHash) });
  });

  // Admin: revoke another active admin session
  app.delete('/api/admin/sessions/:idPrefix', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getValidAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator session required.' });
    }
    const prefix = String(req.params.idPrefix || '').trim();
    if (session.tokenHash.startsWith(prefix)) {
      return res.status(400).json({ error: 'Use Sign Out to end your current session.' });
    }
    const removed = revokeAdminSessionByPrefix(prefix);
    if (!removed) {
      return res.status(404).json({ error: 'Active session not found.' });
    }
    recordSecurityEvent(
      'ADMIN_SESSION_REVOKED',
      `Revoked active admin session (${prefix}...).`,
      req
    );
    return res.json({ ok: true, sessions: listActiveAdminSessions(session.tokenHash) });
  });
}
