import React, { useEffect, useState } from 'react';
import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import {
  FONT_FAMILIES,
  NOTEBOOK_TEMPLATES,
  NotebookTemplate,
  PAPER_DIMENSIONS,
  PaperSize,
  ThemePreference,
  UserProfile,
} from '../types/notebook';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  profile: UserProfile | null;
  userEmail: string | null;
  onSaveProfile: (updates: {
    displayName: string;
    institution: string;
    semester: string;
    academicYear: string;
    theme: ThemePreference;
    defaultTemplate: NotebookTemplate;
    defaultFontFamily: string;
    defaultFontSize: number;
    defaultPaperSize: PaperSize;
  }) => Promise<void>;
  onSignOut: () => void;
}

export const SettingsView: React.FC<Props> = ({
  profile,
  userEmail,
  onSaveProfile,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [semester, setSemester] = useState(profile?.semester || '');
  const [academicYear, setAcademicYear] = useState(profile?.academicYear || '2026–2027');
  const [theme, setTheme] = useState<ThemePreference>(profile?.theme || 'light');
  const [defaultTemplate, setDefaultTemplate] = useState<NotebookTemplate>(
    profile?.defaultTemplate || 'ruled'
  );
  const [defaultFontFamily, setDefaultFontFamily] = useState(
    profile?.defaultFontFamily || FONT_FAMILIES[0].value
  );
  const [defaultFontSize, setDefaultFontSize] = useState(profile?.defaultFontSize || 15);
  const [defaultPaperSize, setDefaultPaperSize] = useState<PaperSize>(
    profile?.defaultPaperSize || 'A4'
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setInstitution(profile.institution || '');
    setSemester(profile.semester || '');
    setAcademicYear(profile.academicYear || '2026–2027');
    setTheme(profile.theme || 'light');
    setDefaultTemplate(profile.defaultTemplate || 'ruled');
    setDefaultFontFamily(profile.defaultFontFamily || FONT_FAMILIES[0].value);
    setDefaultFontSize(profile.defaultFontSize || 15);
    setDefaultPaperSize(profile.defaultPaperSize || 'A4');
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setError(null);
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        institution: institution.trim(),
        semester: semester.trim(),
        academicYear: academicYear.trim(),
        theme,
        defaultTemplate,
        defaultFontFamily,
        defaultFontSize,
        defaultPaperSize,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-8 space-y-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your student profile, appearance, and default notebook setup.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Profile Section */}
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-4">
            {profile?.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={displayName || 'Student'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#1E3A5F] text-white font-display font-semibold flex items-center justify-center text-lg">
                {(displayName || 'S').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Student Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {userEmail || 'Signed-in student account'}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full name
              </label>
              <input
                type="text"
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                College / Institution
              </label>
              <input
                type="text"
                maxLength={180}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="e.g. National Institute of Technology"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default semester
              </label>
              <input
                type="text"
                maxLength={60}
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="e.g. Semester 4"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Academic year
              </label>
              <input
                type="text"
                maxLength={40}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026–2027"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>
        </section>

        {/* Appearance Section */}
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Theme Preference
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                  theme === id
                    ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Notebook Defaults Section */}
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Notebook Defaults
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default template
              </label>
              <select
                value={defaultTemplate}
                onChange={(e) => setDefaultTemplate(e.target.value as NotebookTemplate)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {NOTEBOOK_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default paper size
              </label>
              <select
                value={defaultPaperSize}
                onChange={(e) => setDefaultPaperSize(e.target.value as PaperSize)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {(['A4', 'Letter', 'B5'] as PaperSize[]).map((sz) => (
                  <option key={sz} value={sz}>
                    {PAPER_DIMENSIONS[sz].label} ({PAPER_DIMENSIONS[sz].detail})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default font family
              </label>
              <select
                value={defaultFontFamily}
                onChange={(e) => setDefaultFontFamily(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default font size ({defaultFontSize}px)
              </label>
              <input
                type="range"
                min={12}
                max={24}
                step={1}
                value={defaultFontSize}
                onChange={(e) => setDefaultFontSize(Number(e.target.value))}
                className="w-full accent-[#1E3A5F] mt-2"
              />
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between gap-4">
          <div className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            {savedNotice && (
              <>
                <Check className="w-4 h-4" />
                Settings saved
              </>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Install App */}
      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Install CopyBook
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Install CopyBook on your phone, tablet, or laptop for standalone access and offline note-taking.
          </p>
        </div>
        <PWAInstallButton variant="outline" label="Install App" className="shrink-0" />
      </section>

      {/* Account Management */}
      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Account
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sign out of CopyBook on this device. Your synced notebooks remain safe in the cloud.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </section>
    </div>
  );
};
