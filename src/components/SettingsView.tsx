import React, { useEffect, useState } from 'react';
import { Check, FileText, LogOut, MessageSquare, Monitor, Moon, Send, Sun } from 'lucide-react';
import {
  FeedbackCategory,
  FONT_FAMILIES,
  NOTEBOOK_TEMPLATES,
  NotebookTemplate,
  PAPER_DIMENSIONS,
  PaperAppearance,
  PaperSize,
  ThemePreference,
  UserProfile,
} from '../types/notebook';
import { PWAInstallButton } from './PWAInstallButton';
import { useTheme } from '../hooks/useTheme';

interface Props {
  profile: UserProfile | null;
  userEmail: string | null;
  onSaveProfile: (updates: {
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
  }) => Promise<void>;
  onSignOut: () => void;
  onSubmitFeedback?: (input: {
    subject: string;
    message: string;
    category: FeedbackCategory;
  }) => Promise<void>;
}

export const SettingsView: React.FC<Props> = ({
  profile,
  userEmail,
  onSaveProfile,
  onSignOut,
  onSubmitFeedback,
}) => {
  const { theme, setTheme, paperAppearance, setPaperAppearance } = useTheme();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [semester, setSemester] = useState(profile?.semester || '');
  const [academicYear, setAcademicYear] = useState(profile?.academicYear || '2026–2027');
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
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('bug');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const [fbStatus, setFbStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setInstitution(profile.institution || '');
    setSemester(profile.semester || '');
    setAcademicYear(profile.academicYear || '2026–2027');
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
        paperAppearance,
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

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitFeedback) return;
    if (!fbSubject.trim() || !fbMessage.trim()) {
      setFbStatus('Please enter both a subject and message.');
      return;
    }
    setFbBusy(true);
    setFbStatus(null);
    try {
      await onSubmitFeedback({
        subject: fbSubject.trim(),
        message: fbMessage.trim(),
        category: fbCategory,
      });
      setFbSubject('');
      setFbMessage('');
      setFbStatus('Thanks! Your message has been sent to the CopyBook support team.');
    } catch (err) {
      setFbStatus(err instanceof Error ? err.message : 'Unable to send feedback right now.');
    } finally {
      setFbBusy(false);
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
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Application Theme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Switches immediately across your dashboard, editor controls, and menus.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  { id: 'light', label: 'Light Mode', icon: Sun },
                  { id: 'dark', label: 'Dark Mode', icon: Moon },
                  { id: 'system', label: 'System Default', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors ${
                    theme === id
                      ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500 text-[#1E3A5F] dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Editor Paper Appearance
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Keep notebook paper crisp white for printing even in dark mode, or switch to low-glare dark paper.
            </p>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  { id: 'white', label: 'Classic White Paper', desc: 'Printable white sheet' },
                  { id: 'dark', label: 'Dark Paper', desc: 'Charcoal study sheet' },
                  { id: 'follow', label: 'Follow App Theme', desc: 'Matches light/dark mode' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperAppearance(opt.id)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    paperAppearance === opt.id
                      ? 'border-[#1E3A5F] bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div
                    className={`text-xs font-semibold ${
                      paperAppearance === opt.id
                        ? 'text-[#1E3A5F] dark:text-blue-300'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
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

      {/* Feedback & Support */}
      {onSubmitFeedback && (
        <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="w-5 h-5 text-[#1E3A5F] dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Feedback &amp; Support
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Report a bug, suggest a study feature, or ask for help with your account.
              </p>
            </div>
          </div>
          <form onSubmit={handleFeedbackSubmit} className="space-y-3.5">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={fbCategory}
                  onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="bug">Bug report</option>
                  <option value="feature">Feature request</option>
                  <option value="pdf">PDF export issue</option>
                  <option value="sync">Offline sync</option>
                  <option value="account">Account help</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={fbSubject}
                  onChange={(e) => setFbSubject(e.target.value)}
                  placeholder="Short summary of your message"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Message
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Tell us what happened or how we can make CopyBook better..."
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">{fbStatus || ''}</span>
              <button
                type="submit"
                disabled={fbBusy}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {fbBusy ? 'Sending...' : 'Send Feedback'}
              </button>
            </div>
          </form>
        </section>
      )}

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
