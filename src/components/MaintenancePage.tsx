import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  ExternalLink,
  Mail,
  Megaphone,
  Shield,
  Wrench,
  X,
} from 'lucide-react';
import { isSafeUrl } from '../lib/sanitize';
import { ThemeToggle } from './ThemeToggle';

const MAINTENANCE_IMG = '/src/assets/images/maintenance_upgrade_scene_1798893848329.jpg';

export interface MaintenancePageProps {
  heading?: string;
  description?: string;
  announcement?: string;
  supportEmail?: string;
  supportUrl?: string;
  scheduledEndAt?: string;
  emergencyActive?: boolean;
  appName?: string;
  preview?: boolean;
  onClosePreview?: () => void;
  onAdminLogin?: () => void;
  onSignOut?: () => void;
  showSignOut?: boolean;
  onOpenReadOnly?: () => void;
}

function formatCountdown(msRemaining: number) {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({
  heading = 'CopyBook is getting an upgrade!',
  description = "We're making CopyBook better for your study experience. Our team is working on improvements. Please check back soon.",
  announcement = '',
  supportEmail = 'support@copybook.app',
  supportUrl = '',
  scheduledEndAt = '',
  emergencyActive = false,
  appName = 'CopyBook',
  preview = false,
  onClosePreview,
  onAdminLogin,
  onSignOut,
  showSignOut = false,
  onOpenReadOnly,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const targetMs = useMemo(() => {
    if (!scheduledEndAt) return null;
    const parsed = new Date(scheduledEndAt).getTime();
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [scheduledEndAt]);

  useEffect(() => {
    if (!targetMs) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  const remainingMs = targetMs ? Math.max(0, targetMs - nowMs) : null;
  const countdown = remainingMs !== null ? formatCountdown(remainingMs) : null;
  const safeSupportUrl = supportUrl && isSafeUrl(supportUrl) ? supportUrl : '';
  const safeEmail = supportEmail && supportEmail.includes('@') ? supportEmail.trim() : '';

  const formattedEta = targetMs
    ? new Date(targetMs).toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className={`${
        preview ? 'rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden' : 'min-h-screen'
      } flex flex-col bg-[#F4F5F7] dark:bg-[#0D1117] text-slate-900 dark:text-slate-100`}
    >
      {preview && (
        <div className="px-4 py-2 bg-[#1E3A5F] text-white text-xs flex items-center justify-between gap-3">
          <span className="font-medium">
            Live Preview — This is how students see the maintenance screen.
          </span>
          {onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Close preview
            </button>
          )}
        </div>
      )}

      {/* Minimal Header */}
      <header className="h-16 px-5 sm:px-10 flex items-center justify-between bg-white/85 dark:bg-[#11161D]/85 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
            {appName || 'CopyBook'}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <ThemeToggle variant="icon" />
          {showSignOut && onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="max-w-4xl w-full bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm grid md:grid-cols-12">
          {/* Illustration Panel */}
          <div className="md:col-span-5 relative min-h-[220px] md:min-h-[380px] bg-[#1E3A5F]">
            <img
              src={MAINTENANCE_IMG}
              alt="Hardcover notebook resting on architectural study desk blueprints"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
            <div className="relative z-10 h-full flex flex-col justify-end p-6 text-white">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 mb-1.5">
                <Wrench className="w-3.5 h-3.5" />
                {emergencyActive ? 'Urgent Maintenance in Progress' : 'Scheduled Upgrade'}
              </div>
              <p className="text-xs text-white/75 leading-relaxed">
                All student notebooks and study pages remain safely stored and untouched.
              </p>
            </div>
          </div>

          {/* Messaging Panel */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              {announcement.trim() && (
                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 flex items-start gap-2.5 text-xs text-[#1E3A5F] dark:text-blue-200">
                  <Megaphone className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{announcement}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <h1
                  className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {heading || 'CopyBook is getting an upgrade!'}
                </h1>
                <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {description ||
                    "We're making CopyBook better for your study experience. Our team is working on improvements. Please check back soon."}
                </p>
              </div>

              {targetMs && countdown && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <CalendarClock className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-blue-400" />
                      {remainingMs && remainingMs > 0
                        ? 'Estimated restoration countdown'
                        : 'Wrapping up final checks'}
                    </span>
                    {formattedEta && (
                      <span className="font-mono-num text-[11px]">{formattedEta}</span>
                    )}
                  </div>

                  {remainingMs !== null && remainingMs > 0 && (
                    <div className="grid grid-cols-4 gap-2.5">
                      {[
                        { label: 'Days', val: countdown.days },
                        { label: 'Hours', val: countdown.hours },
                        { label: 'Mins', val: countdown.minutes },
                        { label: 'Secs', val: countdown.seconds },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className="rounded-lg bg-white dark:bg-[#161B22] border border-slate-200/80 dark:border-slate-800 py-2.5 text-center"
                        >
                          <div className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white leading-none">
                            {String(unit.val).padStart(2, '0')}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">
                            {unit.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {onOpenReadOnly && (
                <div>
                  <button
                    type="button"
                    onClick={onOpenReadOnly}
                    className="h-10 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs sm:text-sm font-medium transition-colors"
                  >
                    Browse notebooks in read-only mode
                  </button>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-4">
                {safeEmail && (
                  <a
                    href={`mailto:${safeEmail}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#1E3A5F] dark:hover:text-blue-400 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {safeEmail}
                  </a>
                )}
                {safeSupportUrl && (
                  <a
                    href={safeSupportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[#1E3A5F] dark:hover:text-blue-400 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Status &amp; Help
                  </a>
                )}
              </div>
              {onAdminLogin && (
                <button
                  type="button"
                  onClick={onAdminLogin}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  <Shield className="w-3 h-3" />
                  Admin Login
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
