import React, { useEffect, useState } from 'react';
import { Check, Loader2, Lock } from 'lucide-react';
import {
  canManageSettings,
  DEFAULT_APP_SETTINGS,
  fetchAppSettings,
  saveAppSettings,
} from '../../lib/adminService';
import { AdminRole, AppSettings, ThemePreference } from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; role: AdminRole };
  onSettingsUpdated: (next: AppSettings) => void;
  onToast: (msg: string) => void;
}

export const AdminSettingsView: React.FC<Props> = ({ admin, onSettingsUpdated, onToast }) => {
  const [form, setForm] = useState<Omit<AppSettings, 'updatedAt' | 'updatedBy'>>(DEFAULT_APP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const canEdit = canManageSettings(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const data = await fetchAppSettings();
      if (active) {
        setForm({
          appName: data.appName,
          appDescription: data.appDescription,
          landingAnnouncement: data.landingAnnouncement,
          globalBanner: data.globalBanner,
          maintenanceMode: data.maintenanceMode,
          registrationEnabled: data.registrationEnabled,
          supportEmail: data.supportEmail,
          supportUrl: data.supportUrl,
          logoUrl: data.logoUrl || '',
          faviconUrl: data.faviconUrl || '',
          defaultTheme: data.defaultTheme || 'system',
          appVersion: data.appVersion || '2.4.0',
        });
        setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const updated = await saveAppSettings(admin, form);
      onSettingsUpdated(updated);
      setSavedNotice(true);
      onToast('Global settings saved.');
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading application settings...
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
    <form onSubmit={handleSave} className="space-y-6">
      {!canEdit && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          <Lock className="w-4 h-4 shrink-0" />
          Only SUPER_ADMIN accounts can modify application-wide settings.
        </div>
      )}

      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Branding &amp; Public Messaging
        </h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Application name
            </label>
            <input
              type="text"
              maxLength={80}
              disabled={!canEdit}
              value={form.appName}
              onChange={(e) => setForm((f) => ({ ...f, appName: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Support email
            </label>
            <input
              type="email"
              maxLength={160}
              disabled={!canEdit}
              value={form.supportEmail}
              onChange={(e) => setForm((f) => ({ ...f, supportEmail: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Application description
          </label>
          <textarea
            rows={2}
            maxLength={400}
            disabled={!canEdit}
            value={form.appDescription}
            onChange={(e) => setForm((f) => ({ ...f, appDescription: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Landing page announcement bar (optional)
          </label>
          <input
            type="text"
            maxLength={300}
            disabled={!canEdit}
            placeholder="e.g. New dark paper mode and offline sync are now live!"
            value={form.landingAnnouncement}
            onChange={(e) => setForm((f) => ({ ...f, landingAnnouncement: e.target.value }))}
            className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Application-wide banner (student dashboard)
          </label>
          <input
            type="text"
            maxLength={300}
            disabled={!canEdit}
            placeholder="Shown at top of student workspace when non-empty"
            value={form.globalBanner}
            onChange={(e) => setForm((f) => ({ ...f, globalBanner: e.target.value }))}
            className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Support help URL (optional)
          </label>
          <input
            type="url"
            maxLength={300}
            disabled={!canEdit}
            placeholder="https://..."
            value={form.supportUrl}
            onChange={(e) => setForm((f) => ({ ...f, supportUrl: e.target.value }))}
            className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Custom logo URL (optional)
            </label>
            <input
              type="url"
              maxLength={500}
              disabled={!canEdit}
              placeholder="https://..."
              value={form.logoUrl || ''}
              onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Custom favicon URL (optional)
            </label>
            <input
              type="url"
              maxLength={500}
              disabled={!canEdit}
              placeholder="https://..."
              value={form.faviconUrl || ''}
              onChange={(e) => setForm((f) => ({ ...f, faviconUrl: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default theme for new visitors
            </label>
            <select
              disabled={!canEdit}
              value={form.defaultTheme || 'system'}
              onChange={(e) =>
                setForm((f) => ({ ...f, defaultTheme: e.target.value as ThemePreference }))
              }
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="system">System Default</option>
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Application version
            </label>
            <input
              type="text"
              maxLength={40}
              disabled={!canEdit}
              value={form.appVersion || ''}
              onChange={(e) => setForm((f) => ({ ...f, appVersion: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Platform Availability
        </h3>
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Maintenance mode
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Temporarily pauses student access while displaying a notice. Authorized administrators can always access /admin.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={form.maintenanceMode}
            onChange={(e) => setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))}
            className="mt-1 h-4 w-4 accent-[#1E3A5F]"
          />
        </label>
        <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Allow new student registrations
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                When turned off, new account sign-ups display a temporary notice on the login screen.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.registrationEnabled}
              onChange={(e) => setForm((f) => ({ ...f, registrationEnabled: e.target.checked }))}
              className="mt-1 h-4 w-4 accent-[#1E3A5F]"
            />
          </label>
        </div>
      </section>

      {canEdit && (
        <div className="flex items-center justify-between gap-4">
          <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            {savedNotice && (
              <>
                <Check className="w-4 h-4" />
                Saved to database
              </>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      )}
    </form>
    </div>
  );
};
