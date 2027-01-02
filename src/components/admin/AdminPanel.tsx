import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdminAccessInfo,
  logAdminAction,
} from '../../lib/adminService';
import {
  logoutAdminSession,
  validateAdminSession,
} from '../../lib/adminAuthClient';
import { AppSettings } from '../../types/notebook';
import { ThemeToggle } from '../ThemeToggle';
import { AdminOverview } from './AdminOverview';
import { AdminUsersView } from './AdminUsersView';
import { AdminNotebooksView } from './AdminNotebooksView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminAnnouncementsView } from './AdminAnnouncementsView';
import { AdminRolesView } from './AdminRolesView';
import { AdminLogsView } from './AdminLogsView';
import { AdminSettingsView } from './AdminSettingsView';
import { AdminPasswordChangeCard } from './AdminPasswordChangeCard';

type AdminTab =
  | 'overview'
  | 'users'
  | 'notebooks'
  | 'analytics'
  | 'announcements'
  | 'roles'
  | 'logs'
  | 'settings';

interface Props {
  user: User | null;
  access: AdminAccessInfo;
  loadingAccess: boolean;
  onBackToApp: () => void;
  onRequireLogin: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSettingsUpdated: (next: AppSettings) => void;
}

const NAV_ITEMS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'notebooks', label: 'Notebooks', icon: Library },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'roles', label: 'Admin Roles', icon: Shield },
  { id: 'logs', label: 'Audit Logs', icon: ClipboardList },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminPanel: React.FC<Props> = ({
  user,
  access,
  loadingAccess,
  onBackToApp,
  onRequireLogin,
  onSignIn,
  onSignOut,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const loggedLoginRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  const checkSession = useCallback(async () => {
    try {
      const res = await validateAdminSession();
      if (!res.authenticated) {
        setSessionValid(false);
        setSessionChecking(false);
        onRequireLogin();
        return;
      }
      setSessionValid(true);
      setMustChangePassword(Boolean(res.mustChangePassword));
      setSessionExpiresAt(res.expiresAt);
      setSessionChecking(false);
    } catch {
      setSessionValid(false);
      setSessionChecking(false);
      onRequireLogin();
    }
  }, [onRequireLogin]);

  useEffect(() => {
    void checkSession();
    const timer = window.setInterval(() => {
      void checkSession();
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [checkSession]);

  const handleAdminLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutAdminSession();
    } finally {
      setSessionValid(false);
      setLoggingOut(false);
      onRequireLogin();
    }
  };

  useEffect(() => {
    if (
      sessionValid &&
      !mustChangePassword &&
      user &&
      access.isAdmin &&
      access.role &&
      !loggedLoginRef.current
    ) {
      loggedLoginRef.current = true;
      void logAdminAction(
        { uid: user.uid, email: user.email || '', role: access.role },
        {
          action: 'ADMIN_LOGIN',
          targetType: 'system',
          targetId: user.uid,
          summary: `Admin portal accessed by ${user.email || user.uid}.`,
        }
      );
    }
  }, [sessionValid, mustChangePassword, user, access.isAdmin, access.role]);

  if (sessionChecking || !sessionValid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0D1117]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-[#1E3A5F] dark:text-blue-400" />
          {sessionChecking
            ? 'Verifying administrator session...'
            : 'Redirecting to admin login...'}
        </div>
      </div>
    );
  }

  if (mustChangePassword) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F5F7] dark:bg-[#0D1117]">
        <header className="h-16 px-4 sm:px-8 bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              CopyBook Admin Security
            </span>
          </div>
          <ThemeToggle variant="icon" />
        </header>
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full">
            <AdminPasswordChangeCard
              required
              onChanged={() => {
                setMustChangePassword(false);
                showToast('Administrator password updated.');
                void checkSession();
              }}
              onLogout={() => void handleAdminLogout()}
            />
          </div>
        </main>
      </div>
    );
  }

  if (loadingAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0D1117]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-[#1E3A5F] dark:text-blue-400" />
          Verifying administrator role...
        </div>
      </div>
    );
  }

  if (!user || !access.isAdmin || !access.role) {
    const expiryLabel = sessionExpiresAt
      ? new Date(sessionExpiresAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;

    return (
      <div className="min-h-screen flex flex-col bg-[#F4F5F7] dark:bg-[#0D1117]">
        <header className="h-16 px-4 sm:px-8 bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                CopyBook Admin Console
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Password Session Active
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle variant="icon" />
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleAdminLogout()}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Administrator Session Verified
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  You are signed into the CopyBook admin security portal with a server-verified session
                  {expiryLabel ? ` (expires around ${expiryLabel})` : ''}.
                </p>
              </div>
            </div>

            {user ? (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  Your currently signed-in student account (<strong>{user.email}</strong>) does not have a{' '}
                  <strong>SUPER_ADMIN</strong>, <strong>ADMIN</strong>, or <strong>SUPPORT</strong> Firestore role.
                  Student accounts are never granted database admin privileges.
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                To manage Firestore-protected users, notebooks, announcements, roles, and audit logs, also authenticate with an authorized Firebase administrator account (<strong>SUPER_ADMIN</strong>, <strong>ADMIN</strong>, or <strong>SUPPORT</strong>).
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={user ? onSignOut : onSignIn}
                className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium transition-colors"
              >
                {user ? 'Switch to Authorized Admin Account' : 'Connect Authorized Admin Account'}
              </button>
              <button
                type="button"
                onClick={onBackToApp}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to CopyBook
              </button>
            </div>
          </div>

          <AdminPasswordChangeCard
            onChanged={() => {
              showToast('Administrator password updated.');
              void checkSession();
            }}
          />
        </main>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg">
            {toast}
          </div>
        )}
      </div>
    );
  }

  const adminIdentity = {
    uid: user.uid,
    email: user.email || '',
    name: user.displayName || user.email || 'Admin',
    role: access.role,
  };

  const sidebar = (
    <div className="flex flex-col h-full bg-white dark:bg-[#11161D] border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              CopyBook Admin
            </div>
            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {access.role}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <div className="px-2">
          <ThemeToggle variant="segmented" className="w-full justify-between" />
        </div>
        <button
          type="button"
          onClick={onBackToApp}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Student App
        </button>
        <button
          type="button"
          disabled={loggingOut}
          onClick={() => void handleAdminLogout()}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out Admin
        </button>
      </div>
    </div>
  );

  const currentLabel = NAV_ITEMS.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] dark:bg-[#0D1117]">
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{sidebar}</div>
          <div
            className="flex-1 bg-slate-950/45"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Admin / <span className="text-slate-900 dark:text-white font-medium">{currentLabel}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle variant="icon" />
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
              {user.email}
            </span>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {tab === 'overview' && (
            <AdminOverview onNavigateTab={(next) => setTab(next)} />
          )}
          {tab === 'users' && (
            <AdminUsersView admin={adminIdentity} onToast={showToast} />
          )}
          {tab === 'notebooks' && <AdminNotebooksView />}
          {tab === 'analytics' && <AdminAnalyticsView />}
          {tab === 'announcements' && (
            <AdminAnnouncementsView admin={adminIdentity} onToast={showToast} />
          )}
          {tab === 'roles' && (
            <AdminRolesView admin={adminIdentity} onToast={showToast} />
          )}
          {tab === 'logs' && <AdminLogsView />}
          {tab === 'settings' && (
            <AdminSettingsView
              admin={adminIdentity}
              onSettingsUpdated={onSettingsUpdated}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
};
