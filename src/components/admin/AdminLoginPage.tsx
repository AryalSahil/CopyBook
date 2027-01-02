import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Shield,
} from 'lucide-react';
import {
  fetchAdminAuthStatus,
  loginAdminWithPassword,
  setupInitialAdminPassword,
} from '../../lib/adminAuthClient';
import { ThemeToggle } from '../ThemeToggle';

interface Props {
  onSuccess: (mustChangePassword: boolean) => void;
  onBackToHome: () => void;
}

export const AdminLoginPage: React.FC<Props> = ({ onSuccess, onBackToHome }) => {
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchAdminAuthStatus()
      .then((status) => {
        if (!active) return;
        if (status.authenticated) {
          onSuccess(status.mustChangePassword);
          return;
        }
        setSetupRequired(status.setupRequired);
      })
      .catch(() => {
        if (active) setError('Unable to reach authentication server. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onSuccess]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [lockSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0 || submitting) return;
    setError(null);

    if (!password) {
      setError('Please enter the administrator password.');
      return;
    }

    if (setupRequired) {
      if (password.length < 6) {
        setError('Initial password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = setupRequired
        ? await setupInitialAdminPassword(password, confirmPassword)
        : await loginAdminWithPassword(password);

      if (res.ok && res.authenticated) {
        setPassword('');
        setConfirmPassword('');
        onSuccess(Boolean(res.mustChangePassword));
        return;
      }

      if (res.setupRequired) {
        setSetupRequired(true);
      }

      if (res.locked && typeof res.retryAfterSec === 'number' && res.retryAfterSec > 0) {
        setLockSeconds(res.retryAfterSec);
      }

      setError(res.error || 'Authentication failed. Please verify your password.');
      setPassword('');
    } catch {
      setError('Connection error while verifying credentials. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatCountdown = (totalSec: number) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100">
      {/* Minimal Header */}
      <header className="h-16 px-4 sm:px-8 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0F141B]/90 backdrop-blur-md">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to CopyBook
        </button>

        <div className="flex items-center gap-3">
          <ThemeToggle variant="icon" />
        </div>
      </header>

      {/* Centered Admin Password Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#11161D] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-[0_14px_38px_rgba(15,23,42,0.06)] p-7 sm:p-9 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </span>
              <div>
                <div className="font-display text-base font-bold leading-tight text-slate-900 dark:text-white">
                  CopyBook
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Restricted Administration
                </div>
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#1E3A5F] dark:text-blue-400 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </span>
          </div>

          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-[#1E3A5F] dark:text-blue-400" />
              Checking session status...
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {setupRequired ? 'Initial Admin Setup' : 'Admin Login'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {setupRequired
                    ? 'Set the initial administrator password to provision secure server-side access. You will be asked to rotate it immediately after sign-in.'
                    : 'Enter your administrator password to open the CopyBook control panel.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                    lockSeconds > 0
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
                      : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div>{error}</div>
                    {lockSeconds > 0 && (
                      <div className="font-mono-num text-xs font-semibold">
                        Try again in {formatCountdown(lockSeconds)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {setupRequired ? 'Initial Administrator Password' : 'Administrator Password'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={setupRequired ? 'new-password' : 'current-password'}
                      autoFocus
                      disabled={submitting || lockSeconds > 0}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full h-11 pl-10 pr-11 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/25 focus:border-[#1E3A5F] disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {setupRequired && (
                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Confirm Initial Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-confirm-password"
                        type={showConfirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        disabled={submitting}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full h-11 pl-10 pr-11 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/25 focus:border-[#1E3A5F] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || lockSeconds > 0}
                  className="w-full h-11 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {setupRequired
                    ? 'Save Initial Password & Continue'
                    : lockSeconds > 0
                    ? 'Temporarily Locked'
                    : 'Sign In to Admin Panel'}
                </button>
              </form>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                Protected by server-side password verification, automatic lockout, and expiring HTTP-only sessions.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
