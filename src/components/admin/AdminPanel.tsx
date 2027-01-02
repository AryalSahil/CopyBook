import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ClipboardList,
  Cog,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { AdminAccessInfo, logAdminAction } from '../../lib/adminService';
import {
  logoutAdminSession,
  PlatformStatusResponse,
  validateAdminSession,
} from '../../lib/adminAuthClient';
import { AppSettings } from '../../types/notebook';
import { ThemeToggle } from '../ThemeToggle';
import { AdminOverview } from './AdminOverview';
import { AdminUsersView } from './AdminUsersView';
import { AdminNotebooksView } from './AdminNotebooksView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminAnnouncementsView } from './AdminAnnouncementsView';
import { AdminMaintenanceView } from './AdminMaintenanceView';
import { AdminFeaturesView } from './AdminFeaturesView';
import { AdminFeedbackView } from './AdminFeedbackView';
import { AdminRolesView } from './AdminRolesView';
import { AdminLogsView } from './AdminLogsView';
import { AdminSecurityView } from './AdminSecurityView';
import { AdminSettingsView } from './AdminSettingsView';
import { AdminPasswordChangeCard } from './AdminPasswordChangeCard';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'notebooks'
  | 'analytics'
  | 'announcements'
  | 'maintenance'
  | 'features'
  | 'feedback'
  | 'logs'
  | 'roles'
  | 'security'
  | 'settings';

interface Props {
  user: User | null;
  access: AdminAccessInfo;
  loadingAccess: boolean;
  initialTab?: AdminTab;
  platformStatus?: PlatformStatusResponse | null;
  onRefreshPlatformStatus?: () => void;
  onNavigateAdminPath?: (path: string) => void;
  onBackToApp: () => void;
  onRequireLogin: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSettingsUpdated: (next: AppSettings) => void;
}

const NAV_ITEMS: {
  id: AdminTab;
  label: string;
  icon: typeof LayoutDashboard;
  serverConsoleAllowed?: boolean;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'notebooks', label: 'Notebook Management', icon: Library },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'maintenance', label: 'Maintenance Mode', icon: Wrench, serverConsoleAllowed: true },
  { id: 'features', label: 'Feature Management', icon: Sliders, serverConsoleAllowed: true },
  { id: 'feedback', label: 'Feedback & Support', icon: MessageSquare },
  { id: 'logs', label: 'Activity Logs', icon: ClipboardList },
  { id: 'roles', label: 'Admin Management', icon: Shield },
  { id: 'security', label: 'Security Settings', icon: ShieldCheck, serverConsoleAllowed: true },
  { id: 'settings', label: 'General Settings', icon: Cog },
];

export const AdminPanel: React.FC<Props> = ({
  user,
  access,
  loadingAccess,
  initialTab = 'overview',
  platformStatus,
  onRefreshPlatformStatus,
  onNavigateAdminPath,
  onBackToApp,
  onRequireLogin,
  onSignIn,
  onSignOut,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const loggedLoginRef = useRef(false);

  const hasFirestoreAdmin = Boolean(user && access.isAdmin && access.role);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = useCallback(
    (next: AdminTab) => {
      setTab(next);
      setMobileOpen(false);
      if (onNavigateAdminPath) {
        onNavigateAdminPath(next === 'maintenance' ? '/admin/maintenance' : '/admin');
      }
    },
    [onNavigateAdminPath]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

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

  const adminIdentity = hasFirestoreAdmin
    ? {
        uid: user!.uid,
        email: user!.email || '',
        name: user!.displayName || user!.email || 'Admin',
        role: access.role!,
      }
    : null;

  const isMaintenanceActive = Boolean(platformStatus?.maintenance?.active);
  const isEmergencyActive = Boolean(platformStatus?.maintenance?.emergencyActive);
  const isScheduledUpcoming = Boolean(platformStatus?.maintenance?.scheduledUpcoming);

  const maintenanceBadgeText = isEmergencyActive
    ? 'Emergency Maintenance'
    : isMaintenanceActive
    ? 'Maintenance ON'
    : isScheduledUpcoming
    ? 'Scheduled'
    : 'Operational';

  const maintenanceBadgeColor = isEmergencyActive
    ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60'
    : isMaintenanceActive
    ? 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60'
    : isScheduledUpcoming
    ? 'text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/60'
    : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60';

  const filteredNavItems = quickSearch.trim()
    ? NAV_ITEMS.filter((item) =>
        item.label.toLowerCase().includes(quickSearch.trim().toLowerCase())
      )
    : NAV_ITEMS;

  // In password-only console mode, default to a server-console tab when Firestore tab is selected
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === tab);
  const needsFirebaseAdmin = !hasFirestoreAdmin && !activeNavMeta?.serverConsoleAllowed;

  const sidebar = (
    <div className="flex flex-col h-full bg-white dark:bg-[#11161D] border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              CopyBook Admin
            </div>
            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {hasFirestoreAdmin ? access.role : 'SERVER SESSION'}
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
              onClick={() => selectTab(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0">
        <div className="px-1">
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

  const currentLabel = activeNavMeta?.label || 'Overview';
  const expiryLabel = sessionExpiresAt
    ? new Date(sessionExpiresAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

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
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Admin /{' '}
                <span className="text-slate-900 dark:text-white font-medium">{currentLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick Section Jump Search */}
            <div className="relative hidden md:block w-48 lg:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredNavItems.length > 0) {
                    selectTab(filteredNavItems[0].id);
                    setQuickSearch('');
                  }
                }}
                placeholder="Jump to section..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {quickSearch.trim() && filteredNavItems.length > 0 && (
                <div className="absolute right-0 top-9 w-full bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1 z-40">
                  {filteredNavItems.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        selectTab(item.id);
                        setQuickSearch('');
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => selectTab('maintenance')}
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap ${maintenanceBadgeColor}`}
            >
              <Wrench className="w-3 h-3" />
              {maintenanceBadgeText}
            </button>

            <ThemeToggle variant="icon" />
            <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              {hasFirestoreAdmin ? user?.email : expiryLabel ? `Expires ${expiryLabel}` : 'Admin'}
            </span>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {needsFirebaseAdmin ? (
            <div className="max-w-2xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Connect an Authorized Firebase Admin Account
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Your server-side password session is active, giving you full access to{' '}
                    <strong>Maintenance Mode</strong>, <strong>Feature Management</strong>, and{' '}
                    <strong>Security Settings</strong>. To read or modify Firestore-protected user directories, notebook metadata, announcements, feedback tickets, roles, and audit logs, connect a verified Firebase administrator account (<strong>SUPER_ADMIN</strong>, <strong>ADMIN</strong>, or <strong>SUPPORT</strong>).
                  </p>
                </div>
              </div>
              {user && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                  Current student account <strong>{user.email}</strong> does not have a Firestore admin role.
                </div>
              )}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={user ? onSignOut : onSignIn}
                  className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium"
                >
                  {user ? 'Switch to Authorized Admin Account' : 'Connect Admin Account'}
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('maintenance')}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Open Maintenance Mode
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('security')}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Open Security Settings
                </button>
              </div>
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <AdminOverview
                  platformStatus={platformStatus}
                  onNavigateTab={(next) => selectTab(next)}
                />
              )}
              {tab === 'users' && adminIdentity && (
                <AdminUsersView admin={adminIdentity} onToast={showToast} />
              )}
              {tab === 'notebooks' && <AdminNotebooksView />}
              {tab === 'analytics' && <AdminAnalyticsView />}
              {tab === 'announcements' && adminIdentity && (
                <AdminAnnouncementsView admin={adminIdentity} onToast={showToast} />
              )}
              {tab === 'maintenance' && (
                <AdminMaintenanceView
                  admin={adminIdentity}
                  onToast={showToast}
                  onUpdated={onRefreshPlatformStatus}
                />
              )}
              {tab === 'features' && (
                <AdminFeaturesView
                  admin={adminIdentity}
                  onToast={showToast}
                  onUpdated={onRefreshPlatformStatus}
                />
              )}
              {tab === 'feedback' && adminIdentity && (
                <AdminFeedbackView admin={adminIdentity} onToast={showToast} />
              )}
              {tab === 'logs' && <AdminLogsView />}
              {tab === 'roles' && adminIdentity && (
                <AdminRolesView admin={adminIdentity} onToast={showToast} />
              )}
              {tab === 'security' && (
                <AdminSecurityView
                  onToast={showToast}
                  onSessionUpdated={() => void checkSession()}
                />
              )}
              {tab === 'settings' && adminIdentity && (
                <AdminSettingsView
                  admin={adminIdentity}
                  onSettingsUpdated={onSettingsUpdated}
                  onToast={showToast}
                />
              )}
            </>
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
