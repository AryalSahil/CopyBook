import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Eye,
  History,
  Loader2,
  Plus,
  Power,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  canManageSettings,
  DEFAULT_MAINTENANCE_CONFIG,
  fetchMaintenanceConfig,
  fetchMaintenanceHistory,
  saveMaintenanceConfig,
} from '../../lib/adminService';
import {
  fetchServerMaintenanceConfig,
  pushServerMaintenanceConfig,
} from '../../lib/adminAuthClient';
import { formatRelativeTime } from '../../lib/notebookService';
import {
  AdminRole,
  MaintenanceConfig,
  MaintenanceHistoryEntry,
  MaintenanceScopes,
} from '../../types/notebook';
import { MaintenancePage } from '../MaintenancePage';

interface Props {
  admin: { uid: string; email: string; role: AdminRole } | null;
  onToast: (msg: string) => void;
  onUpdated?: () => void;
}

const SCOPE_META: {
  key: keyof Omit<MaintenanceScopes, 'entireApp'>;
  label: string;
  description: string;
}[] = [
  {
    key: 'studentDashboard',
    label: 'Student Dashboard',
    description: 'Pause the dashboard shelf while keeping login & admin online.',
  },
  {
    key: 'notebookEditor',
    label: 'Notebook Editor',
    description: 'Pause editing & AI document analysis tools across notebooks.',
  },
  {
    key: 'registrations',
    label: 'New Registrations',
    description: 'Temporarily block new student account sign-ups.',
  },
  {
    key: 'pdfExports',
    label: 'PDF Exports',
    description: 'Server-enforced pause on print/PDF export authorization.',
  },
  {
    key: 'landingPage',
    label: 'Public Landing Page',
    description: 'Show the maintenance screen to signed-out public visitors.',
  },
];

function toDatetimeLocalValue(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AdminMaintenanceView: React.FC<Props> = ({ admin, onToast, onUpdated }) => {
  const [config, setConfig] = useState<Omit<MaintenanceConfig, 'updatedAt' | 'updatedBy'>>(
    DEFAULT_MAINTENANCE_CONFIG
  );
  const [history, setHistory] = useState<MaintenanceHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [effectiveState, setEffectiveState] = useState<{
    active?: boolean;
    emergencyActive?: boolean;
    scheduledActive?: boolean;
    scheduledUpcoming?: boolean;
  }>({});

  const canEdit = !admin || canManageSettings(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [serverRes, fsConfig, fsHistory] = await Promise.all([
          fetchServerMaintenanceConfig(),
          admin ? fetchMaintenanceConfig().catch(() => null) : Promise.resolve(null),
          admin ? fetchMaintenanceHistory(40).catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;

        const base = (fsConfig || (serverRes?.config as Partial<MaintenanceConfig> | undefined) || DEFAULT_MAINTENANCE_CONFIG);
        setConfig({
          ...DEFAULT_MAINTENANCE_CONFIG,
          ...base,
          scopes: {
            ...DEFAULT_MAINTENANCE_CONFIG.scopes,
            ...(base.scopes || {}),
          },
          bypassEmails: Array.isArray(base.bypassEmails) ? base.bypassEmails : [],
        });
        if (serverRes?.effective) {
          setEffectiveState(serverRes.effective as typeof effectiveState);
        }
        setHistory(fsHistory);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [admin]);

  const persistConfig = async (
    next: Omit<MaintenanceConfig, 'updatedAt' | 'updatedBy'>,
    action: MaintenanceHistoryEntry['action'],
    summary: string
  ) => {
    setSaving(true);
    setSavedNotice(false);
    try {
      const serverPayload = {
        ...next,
        scopes: {
          ...next.scopes,
          entireApp: next.entireApp,
        },
      };
      const serverOk = await pushServerMaintenanceConfig(serverPayload);
      if (!serverOk) {
        onToast('Server rejected maintenance update. Verify your admin session.');
        return;
      }

      if (admin && canManageSettings(admin.role)) {
        await saveMaintenanceConfig(admin, serverPayload, action, summary);
        const latestHistory = await fetchMaintenanceHistory(40).catch(() => []);
        setHistory(latestHistory);
      }

      const freshServer = await fetchServerMaintenanceConfig();
      if (freshServer?.effective) {
        setEffectiveState(freshServer.effective as typeof effectiveState);
      }
      setConfig(serverPayload);
      setSavedNotice(true);
      onToast(summary);
      onUpdated?.();
      setTimeout(() => setSavedNotice(false), 2600);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update maintenance settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEmergency = () => {
    if (!canEdit || saving) return;
    const enabling = !config.emergencyEnabled;
    const next = {
      ...config,
      emergencyEnabled: enabling,
      entireApp: enabling ? true : config.entireApp,
      scopes: { ...config.scopes, entireApp: enabling ? true : config.entireApp },
      reason: config.reason || (enabling ? 'Emergency maintenance activated' : 'Emergency maintenance resolved'),
    };
    void persistConfig(
      next,
      enabling ? 'EMERGENCY_ENABLED' : 'DISABLED',
      enabling
        ? 'Emergency maintenance mode activated immediately.'
        : 'Emergency maintenance mode deactivated.'
    );
  };

  const handleCancelSchedule = () => {
    if (!canEdit || saving) return;
    const next = {
      ...config,
      scheduledEnabled: false,
      scheduledStartAt: '',
      scheduledEndAt: '',
    };
    void persistConfig(next, 'CANCELLED', 'Scheduled maintenance window cancelled.');
  };

  const handleAddBypassEmail = () => {
    const clean = emailInput.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      onToast('Enter a valid email address to allowlist.');
      return;
    }
    if (config.bypassEmails.includes(clean)) {
      setEmailInput('');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      bypassEmails: [...prev.bypassEmails, clean].slice(0, 50),
    }));
    setEmailInput('');
  };

  const handleRemoveBypassEmail = (email: string) => {
    setConfig((prev) => ({
      ...prev,
      bypassEmails: prev.bypassEmails.filter((e) => e !== email),
    }));
  };

  const applyDurationPreset = (minutes: number) => {
    const start = config.scheduledStartAt ? new Date(config.scheduledStartAt) : new Date();
    const startMs = Number.isNaN(start.getTime()) ? Date.now() : start.getTime();
    const endIso = new Date(startMs + minutes * 60_000).toISOString();
    setConfig((prev) => ({
      ...prev,
      scheduledEnabled: true,
      scheduledStartAt: new Date(startMs).toISOString(),
      scheduledEndAt: endIso,
      durationMinutes: minutes,
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    const action: MaintenanceHistoryEntry['action'] = config.emergencyEnabled
      ? 'EMERGENCY_ENABLED'
      : config.entireApp
      ? 'ENABLED'
      : config.scheduledEnabled
      ? 'SCHEDULED'
      : 'UPDATED';
    const summary = config.entireApp
      ? 'Maintenance configuration saved (entire app paused).'
      : config.scheduledEnabled && config.scheduledEndAt
      ? 'Scheduled maintenance window saved.'
      : 'Maintenance settings saved.';
    void persistConfig(config, action, summary);
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading maintenance control center...
      </div>
    );
  }

  const isLive = Boolean(effectiveState.active || config.entireApp || config.emergencyEnabled);

  return (
    <div className="space-y-6">
      {/* Status Banner + Quick Controls */}
      <section
        className={`rounded-xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          effectiveState.emergencyActive || config.emergencyEnabled
            ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-900/60'
            : isLive
            ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60'
            : effectiveState.scheduledUpcoming
            ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60'
            : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            {effectiveState.emergencyActive || config.emergencyEnabled ? (
              <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
            ) : isLive ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <Power className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>
              {effectiveState.emergencyActive || config.emergencyEnabled
                ? 'Emergency Maintenance Active'
                : isLive
                ? 'Maintenance Mode Active'
                : effectiveState.scheduledUpcoming
                ? 'Scheduled Maintenance Upcoming'
                : 'CopyBook Operational'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            Enforced server-side across API endpoints and client workspaces. Administrators with an active server session and allowlisted emails always bypass maintenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview Page
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={handleToggleEmergency}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60 ${
                config.emergencyEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {config.emergencyEnabled ? 'End Emergency Mode' : 'Emergency Maintenance'}
            </button>
          )}
        </div>
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Primary & Granular Scopes */}
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Global Maintenance Switch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pause the entire student-facing CopyBook experience immediately.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  aria-label="Enable entire app maintenance mode"
                  checked={config.entireApp}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      entireApp: e.target.checked,
                      scopes: { ...prev.scopes, entireApp: e.target.checked },
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Granular Module Controls
                </div>
                {SCOPE_META.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 cursor-pointer py-1"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {item.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.description}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={config.scopes[item.key]}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          scopes: { ...prev.scopes, [item.key]: e.target.checked },
                        }))
                      }
                      className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                    />
                  </label>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Allow read-only notebook browsing
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      When maintenance is active, let signed-in students read existing notes without saving edits.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={config.allowReadOnlyNotebooks}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        allowReadOnlyNotebooks: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                  />
                </label>
              </div>
            </section>

            {/* Scheduled Window */}
            <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
                    Scheduled Maintenance Window
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically activates at start time and auto-restores when end time passes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  aria-label="Enable scheduled maintenance"
                  checked={config.scheduledEnabled}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, scheduledEnabled: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Start date &amp; time
                  </label>
                  <input
                    type="datetime-local"
                    disabled={!canEdit}
                    value={toDatetimeLocalValue(config.scheduledStartAt)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        scheduledStartAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : '',
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Expected end date &amp; time
                  </label>
                  <input
                    type="datetime-local"
                    disabled={!canEdit}
                    value={toDatetimeLocalValue(config.scheduledEndAt)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        scheduledEndAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : '',
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                  Quick duration:
                </span>
                {[
                  { label: '30m', mins: 30 },
                  { label: '1h', mins: 60 },
                  { label: '2h', mins: 120 },
                  { label: '4h', mins: 240 },
                ].map((preset) => (
                  <button
                    key={preset.mins}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => applyDurationPreset(preset.mins)}
                    className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    {preset.label}
                  </button>
                ))}
                {canEdit && (config.scheduledEnabled || config.scheduledStartAt) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCancelSchedule}
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 ml-auto"
                  >
                    Cancel schedule
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* Custom Copy & Bypass List */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Custom Maintenance Message
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Heading
                </label>
                <input
                  type="text"
                  maxLength={140}
                  disabled={!canEdit}
                  value={config.heading}
                  onChange={(e) => setConfig((prev) => ({ ...prev, heading: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  disabled={!canEdit}
                  value={config.description}
                  onChange={(e) => setConfig((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Optional announcement bar
                </label>
                <input
                  type="text"
                  maxLength={300}
                  disabled={!canEdit}
                  placeholder="e.g. Upgrading PDF export engine"
                  value={config.announcement}
                  onChange={(e) => setConfig((prev) => ({ ...prev, announcement: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Support email
                  </label>
                  <input
                    type="email"
                    maxLength={160}
                    disabled={!canEdit}
                    value={config.supportEmail}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, supportEmail: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Status / help URL
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    disabled={!canEdit}
                    placeholder="https://..."
                    value={config.supportUrl}
                    onChange={(e) => setConfig((prev) => ({ ...prev, supportUrl: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Internal reason (recorded in history)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  disabled={!canEdit}
                  placeholder="e.g. Database index migration"
                  value={config.reason}
                  onChange={(e) => setConfig((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </section>

            {/* Bypass Allowlist */}
            <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Bypass Allowlist
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verified emails allowed to access CopyBook during maintenance. Verified server admins always bypass.
                </p>
              </div>

              {canEdit && (
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddBypassEmail();
                      }
                    }}
                    placeholder="qa@school.edu"
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddBypassEmail}
                    className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              )}

              {config.bypassEmails.length === 0 ? (
                <p className="text-xs text-slate-400">No extra bypass emails configured.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
                  {config.bypassEmails.map((em) => (
                    <li
                      key={em}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-mono text-slate-700 dark:text-slate-300">
                        {em}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBypassEmail(em)}
                          aria-label={`Remove ${em}`}
                          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        {canEdit && (
          <div className="flex items-center justify-between gap-4 pt-2">
            <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              {savedNotice && (
                <>
                  <Check className="w-4 h-4" />
                  Maintenance policy synced
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Maintenance Settings
            </button>
          </div>
        )}
      </form>

      {/* Immutable Maintenance History */}
      {admin && (
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Maintenance History
            </h3>
          </div>
          {history.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No maintenance events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {entry.summary}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px]">{entry.action}</span>
                      <span>·</span>
                      <span>{entry.actorEmail}</span>
                      {entry.reason && (
                        <>
                          <span>·</span>
                          <span>{entry.reason}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-mono-num text-slate-400 shrink-0">
                    {formatRelativeTime(entry.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm p-4 sm:p-8 flex items-center justify-center overflow-y-auto">
          <div className="max-w-5xl w-full relative my-auto">
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              aria-label="Close preview modal"
              className="sr-only"
            >
              Close
            </button>
            <MaintenancePage
              preview
              heading={config.heading}
              description={config.description}
              announcement={config.announcement}
              supportEmail={config.supportEmail}
              supportUrl={config.supportUrl}
              scheduledEndAt={config.scheduledEndAt}
              emergencyActive={config.emergencyEnabled}
              onClosePreview={() => setPreviewOpen(false)}
            />
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="mt-3 mx-auto flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
            >
              <X className="w-3.5 h-3.5" />
              Exit preview
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
