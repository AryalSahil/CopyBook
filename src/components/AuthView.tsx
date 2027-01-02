import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, BookOpen, Eye, EyeOff, Loader2 } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { ThemeToggle } from './ThemeToggle';

const HERO_IMG = '/src/assets/images/hero_copybook_desk_1798822073492.jpg';

type AuthMode = 'google' | 'login' | 'signup' | 'reset';

interface AuthViewProps {
  initialMode?: 'login' | 'signup';
  registrationEnabled?: boolean;
  googleSignInEnabled?: boolean;
  maintenanceMode?: boolean;
  onBackToHome?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  registrationEnabled = true,
  googleSignInEnabled = true,
  maintenanceMode = false,
  onBackToHome,
}) => {
  const [mode, setMode] = useState<AuthMode>(
    initialMode === 'signup' && registrationEnabled
      ? 'signup'
      : googleSignInEnabled
      ? 'google'
      : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/popup-closed-by-user') return 'Sign-in popup was closed before completing.';
    if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups for this site and retry.';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). You can continue right away with Google Sign-In.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password.';
    }
    if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
    if (code === 'auth/weak-password') return 'Please choose a password with at least 6 characters.';
    if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
    return msg;
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        if (!password) {
          setError('Please enter your password.');
          return;
        }
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else if (mode === 'signup') {
        if (!registrationEnabled) {
          setError('New student registrations are temporarily paused.');
          return;
        }
        if (!name.trim()) {
          setError('Please enter your full name.');
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) });
        await sendEmailVerification(cred.user).catch(() => undefined);
        setNotice('Account created. A verification link has been sent to your email.');
      } else if (mode === 'reset') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setNotice('If an account matches that email, a password reset link has been sent.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#F4F5F7] dark:bg-[#0D1117]">
      {/* Left Auth Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-14 bg-white dark:bg-[#11161D] border-r border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              CopyBook
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors px-2 py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Home
              </button>
            )}
          </div>
        </div>

        <div className="my-auto py-10 max-w-sm w-full mx-auto lg:mx-0">
          <h1
            className="font-display text-3xl sm:text-[34px] font-semibold text-slate-900 dark:text-white tracking-tight leading-[1.15] mb-3"
            style={{ textWrap: 'balance' }}
          >
            Your exercise books, neatly bound online.
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed mb-8">
            Write study notes on crisp ruled, grid, dotted, and Cornell pages with automatic pagination, offline sync, and print-ready PDF export.
          </p>

          {maintenanceMode && (
            <div className="mb-5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
              CopyBook is currently in maintenance mode. Authorized administrators can still sign in below to manage the platform.
            </div>
          )}
          {!registrationEnabled && (
            <div className="mb-5 p-3.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
              New account registrations are temporarily paused. Existing users can sign in as usual.
            </div>
          )}
          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          {/* Primary Google Sign-In */}
          {googleSignInEnabled ? (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full h-11 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#172D4B] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-3 transition-colors shadow-sm whitespace-nowrap"
              >
                {busy && mode === 'google' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#FFFFFF"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              {/* Subtle divider + Email options */}
              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span>or use email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            </>
          ) : (
            <div className="mb-5 p-3 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              Google Sign-In is temporarily paused. Please sign in with your email and password below.
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg mb-4">
            {(
              [
                { id: 'login', label: 'Sign In', disabled: false },
                { id: 'signup', label: 'Sign Up', disabled: !registrationEnabled },
                { id: 'reset', label: 'Reset', disabled: false },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                disabled={tab.disabled}
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                  mode === tab.id || (mode === 'google' && tab.id === 'login')
                    ? 'bg-white dark:bg-[#1E242E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  autoComplete="name"
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@university.edu"
                autoComplete="email"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  {mode !== 'signup' && (
                    <button
                      type="button"
                      onClick={() => setMode('reset')}
                      className="text-xs text-[#1E3A5F] dark:text-blue-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full h-10 pl-3 pr-10 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              onClick={() => {
                if (mode === 'google') setMode('login');
              }}
              className="w-full h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161B22] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy && mode !== 'google' && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signup'
                ? 'Create account'
                : mode === 'reset'
                ? 'Send reset link'
                : 'Sign in with email'}
            </button>
          </form>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Private, user-isolated cloud storage · Works offline & syncs automatically
        </p>
      </div>

      {/* Right Editorial Showcase Column */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-slate-900 items-stretch">
        <img
          src={HERO_IMG}
          alt="Open ruled student exercise book with navy fountain pen on birchwood desk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/82 via-slate-950/28 to-transparent" />
        <div className="relative z-10 mt-auto p-12 max-w-xl text-white">
          <p className="font-display text-2xl font-medium leading-snug mb-4" style={{ textWrap: 'balance' }}>
            Designed to feel like opening a fresh A4 copy — with every page neatly lined, paginated, and ready to print.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80">
            <span>Ruled, Grid, Dotted & Cornell</span>
            <span aria-hidden="true">·</span>
            <span>Auto-pagination</span>
            <span aria-hidden="true">·</span>
            <span>Vector PDF Export</span>
          </div>
        </div>
      </div>
    </div>
  );
};
