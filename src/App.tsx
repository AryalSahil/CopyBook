import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Archive,
  BookOpen,
  Clock,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  createNotebook,
  deleteNotebookAndPages,
  duplicateNotebook,
  ensureUserProfile,
  flushPendingOfflineOps,
  formatRelativeTime,
  listNotebooks,
  markNotebookOpened,
  timestampToMs,
  updateNotebookMetadata,
  updateUserProfile,
} from './lib/notebookService';
import {
  AdminAccessInfo,
  DEFAULT_APP_SETTINGS,
  fetchAppSettings,
  fetchPublishedAnnouncements,
  resolveAdminAccess,
  submitFeedbackTicket,
  syncNotebookIndex,
  syncUserSummaryOnSession,
} from './lib/adminService';
import { fetchPlatformStatus, PlatformStatusResponse } from './lib/adminAuthClient';
import { isSafeUrl } from './lib/sanitize';
import { clearUserOfflineCache, listPendingOpsForUser } from './lib/offlineStore';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './hooks/useTheme';
import {
  Announcement,
  AppSettings,
  CoverStyle,
  FeedbackCategory,
  Notebook,
  NotebookTemplate,
  PaperAppearance,
  PaperSize,
  ThemePreference,
  UserAccountStatus,
  UserProfile,
} from './types/notebook';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { MaintenancePage } from './components/MaintenancePage';
import { NotebookCoverCard } from './components/NotebookCoverCard';
import { CreateEditNotebookModal } from './components/CreateEditNotebookModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { NotebookEditor } from './components/NotebookEditor';
import { SettingsView } from './components/SettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAStatusBanner } from './components/PWAStatusBanner';
import { ThemeToggle } from './components/ThemeToggle';

const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const AdminLoginPage = lazy(() =>
  import('./components/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);

const EMPTY_SHELF_IMG = '/src/assets/images/study_desk_editorial_1798822074908.jpg';

type NavTab = 'dashboard' | 'all' | 'recent' | 'archived' | 'settings';
type SortKey = 'modified' | 'created' | 'name';

export default function App() {
  return (
    <ErrorBoundary>
      <CopyBookApp />
    </ErrorBoundary>
  );
}

function CopyBookApp() {
  const { hydrateThemeFromProfile, registerProfileSync } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [unauthScreen, setUnauthScreen] = useState<'landing' | 'login' | 'signup'>('landing');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const isOnline = useOnlineStatus();

  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const isAdminLoginRoute =
    currentPath === '/admin/login' || currentPath.startsWith('/admin/login/');
  const isAdminMaintenanceRoute =
    currentPath === '/admin/maintenance' || currentPath.startsWith('/admin/maintenance/');
  const isAdminRoute = !isAdminLoginRoute && currentPath.startsWith('/admin');
  const [adminAccess, setAdminAccess] = useState<AdminAccessInfo>({
    isAdmin: false,
    role: null,
    verifiedByServer: false,
  });
  const [loadingAdminAccess, setLoadingAdminAccess] = useState(false);
  const [accountStatus, setAccountStatus] = useState<UserAccountStatus>('active');
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [platformStatus, setPlatformStatus] = useState<PlatformStatusResponse | null>(null);
  const [readOnlyMaintenanceBrowse, setReadOnlyMaintenanceBrowse] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('copybook_dismissed_announcements');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('modified');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Notebook | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const navigateTo = useCallback((path: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    if (path.startsWith('/admin')) {
      setActiveNotebook(null);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const refreshPlatformStatus = useCallback(async (fbUser?: User | null) => {
    const activeUser = fbUser === undefined ? user : fbUser;
    let idToken: string | undefined;
    if (activeUser) {
      idToken = await activeUser.getIdToken().catch(() => undefined);
    }
    const status = await fetchPlatformStatus(idToken);
    if (status) {
      setPlatformStatus(status);
    }
  }, [user]);

  // Load public app settings and server platform status on initial boot
  useEffect(() => {
    void fetchAppSettings().then(setAppSettings);
    void refreshPlatformStatus(null);
  }, []);

  // Re-fetch platform status with verified Firebase ID token when signed-in user changes
  useEffect(() => {
    if (!authReady) return;
    void refreshPlatformStatus(user);
  }, [authReady, user, refreshPlatformStatus]);

  // Safely apply custom favicon URL from General Settings
  useEffect(() => {
    if (!appSettings.faviconUrl || !isSafeUrl(appSettings.faviconUrl)) return;
    const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (link) {
      link.href = appSettings.faviconUrl;
    }
  }, [appSettings.faviconUrl]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setProfile(null);
        setNotebooks([]);
        setActiveNotebook(null);
        setAccountStatus('active');
        setAnnouncements([]);
        setAdminAccess({ isAdmin: false, role: null, verifiedByServer: false });
        setLoadingAdminAccess(false);
      }
    });
    return unsub;
  }, []);

  // Register live theme/paper persistence sync to Firestore for authenticated users
  useEffect(() => {
    if (!user) {
      registerProfileSync(null);
      return;
    }
    registerProfileSync((updates) => {
      void updateUserProfile(user.uid, updates).catch(() => undefined);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    });
    return () => registerProfileSync(null);
  }, [user, registerProfileSync]);

  // Resolve RBAC admin access whenever signed-in user changes
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    setLoadingAdminAccess(true);
    void resolveAdminAccess(user).then((res) => {
      if (active) {
        setAdminAccess(res);
        setLoadingAdminAccess(false);
      }
    });
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Load profile + notebooks once signed in
  const loadWorkspace = useCallback(
    async (fbUser: User) => {
      setLoadingBooks(true);
      setBooksError(null);
      try {
        const [prof, books, pubAnnouncements] = await Promise.all([
          ensureUserProfile(fbUser.uid, {
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student',
            photoUrl: fbUser.photoURL,
          }),
          listNotebooks(fbUser.uid),
          fetchPublishedAnnouncements(),
        ]);
        setProfile(prof);
        hydrateThemeFromProfile(prof.theme, prof.paperAppearance);
        setNotebooks(books);
        setAnnouncements(pubAnnouncements);

        const status = await syncUserSummaryOnSession(fbUser, prof, books);
        setAccountStatus(status);

        // Best-effort metadata index backfill (never copies notebook content)
        if (books.length > 0 && fbUser.emailVerified) {
          void Promise.all(books.map((bk) => syncNotebookIndex(fbUser, bk, false)));
        }
      } catch (err) {
        setBooksError(
          err instanceof Error ? err.message : 'Unable to load your notebooks right now.'
        );
      } finally {
        setLoadingBooks(false);
      }
    },
    [hydrateThemeFromProfile]
  );

  useEffect(() => {
    if (!authReady || !user) return;
    void loadWorkspace(user);
  }, [authReady, user, loadWorkspace]);

  // Monitor pending offline sync ops & automatically flush when online returns
  useEffect(() => {
    if (!user) {
      setPendingSyncCount(0);
      return;
    }
    if (platformStatus && !platformStatus.features.offlineSync) {
      return;
    }
    let active = true;
    const checkAndSync = async () => {
      if (isOnline) {
        const res = await flushPendingOfflineOps(user.uid);
        if (active && res.synced > 0) {
          showToast(`Synced ${res.synced} offline change${res.synced === 1 ? '' : 's'}`);
        }
        if (active && res.conflicts > 0) {
          showToast(`${res.conflicts} edit conflict saved safely as local draft`);
        }
      }
      const ops = await listPendingOpsForUser(user.uid);
      if (active) setPendingSyncCount(ops.length);
    };
    void checkAndSync();
    return () => {
      active = false;
    };
  }, [user, isOnline, platformStatus]);

  // Derived collections
  const activeNotebooks = useMemo(
    () => notebooks.filter((n) => !n.archived),
    [notebooks]
  );
  const archivedNotebooks = useMemo(
    () => notebooks.filter((n) => n.archived),
    [notebooks]
  );
  const totalPages = useMemo(
    () => notebooks.reduce((sum, n) => sum + (n.pageCount || 1), 0),
    [notebooks]
  );
  const mostRecentEdit = useMemo(() => {
    if (notebooks.length === 0) return '—';
    const sorted = [...notebooks].sort(
      (a, b) =>
        timestampToMs(b.updatedAt || b.lastOpenedAt) -
        timestampToMs(a.updatedAt || a.lastOpenedAt)
    );
    return formatRelativeTime(sorted[0].updatedAt || sorted[0].lastOpenedAt);
  }, [notebooks]);

  const recentlyOpened = useMemo(
    () =>
      [...activeNotebooks]
        .sort((a, b) => timestampToMs(b.lastOpenedAt) - timestampToMs(a.lastOpenedAt))
        .slice(0, 4),
    [activeNotebooks]
  );

  const filteredAndSorted = useMemo(() => {
    const base = activeTab === 'archived' ? archivedNotebooks : activeNotebooks;
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? base.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.subject.toLowerCase().includes(q) ||
            (n.description || '').toLowerCase().includes(q)
        )
      : base;

    return [...matched].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return timestampToMs(b.createdAt) - timestampToMs(a.createdAt);
      return (
        timestampToMs(b.updatedAt || b.lastOpenedAt) -
        timestampToMs(a.updatedAt || a.lastOpenedAt)
      );
    });
  }, [activeTab, activeNotebooks, archivedNotebooks, searchQuery, sortBy]);

  // Handlers
  const handleOpenNotebook = (nb: Notebook) => {
    setActiveNotebook(nb);
    if (user) {
      void markNotebookOpened(user.uid, nb.id);
      setNotebooks((prev) =>
        prev.map((item) =>
          item.id === nb.id ? { ...item, lastOpenedAt: new Date() } : item
        )
      );
    }
  };

  const handleSaveNotebookForm = async (data: {
    title: string;
    subject: string;
    description: string;
    coverColor: string;
    coverAccent: string;
    coverStyle: CoverStyle;
    template: NotebookTemplate;
    paperSize: PaperSize;
    includeCover: boolean;
    studentName: string;
    institution: string;
    semester: string;
    academicYear: string;
    fontFamily: string;
    fontSize: number;
  }) => {
    if (!user) return;
    if (editingNotebook) {
      await updateNotebookMetadata(user.uid, editingNotebook.id, data);
      const updated: Notebook = {
        ...editingNotebook,
        ...data,
        updatedAt: new Date(),
      };
      setNotebooks((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      if (activeNotebook?.id === updated.id) {
        setActiveNotebook(updated);
      }
      void syncNotebookIndex(user, updated, false);
      showToast('Notebook updated');
    } else {
      const { notebook } = await createNotebook(user.uid, data);
      setNotebooks((prev) => [notebook, ...prev]);
      setActiveNotebook(notebook);
      void syncNotebookIndex(user, notebook, true);
      showToast('New copy created');
    }
  };

  const handleDuplicate = async (nb: Notebook) => {
    if (!user) return;
    try {
      const copy = await duplicateNotebook(user.uid, nb);
      setNotebooks((prev) => [copy, ...prev]);
      void syncNotebookIndex(user, copy, true);
      showToast(`Duplicated "${nb.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to duplicate copy.');
    }
  };

  const handleToggleArchive = async (nb: Notebook) => {
    if (!user) return;
    const nextArchived = !nb.archived;
    try {
      await updateNotebookMetadata(user.uid, nb.id, { archived: nextArchived });
      const updated = { ...nb, archived: nextArchived, updatedAt: new Date() };
      setNotebooks((prev) =>
        prev.map((item) => (item.id === nb.id ? updated : item))
      );
      void syncNotebookIndex(user, updated, false);
      showToast(nextArchived ? 'Moved to Archive' : 'Restored to library');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update copy.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteNotebookAndPages(user.uid, deleteTarget.id);
      setNotebooks((prev) => prev.filter((n) => n.id !== deleteTarget.id));
      if (activeNotebook?.id === deleteTarget.id) setActiveNotebook(null);
      showToast('Notebook deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete notebook.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleSaveProfile = async (updates: {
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
  }) => {
    if (!user) return;
    await updateUserProfile(user.uid, updates);
    hydrateThemeFromProfile(updates.theme, updates.paperAppearance);
    setProfile((prev) =>
      prev
        ? { ...prev, ...updates }
        : { ownerId: user.uid, ...updates }
    );
    showToast('Preferences saved');
  };

  const handleDismissAnnouncement = (id: string) => {
    setDismissedAnnIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        localStorage.setItem('copybook_dismissed_announcements', JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleSignOut = async () => {
    if (user) {
      await clearUserOfflineCache(user.uid);
    }
    await signOut(auth);
    setReadOnlyMaintenanceBrowse(false);
    setUnauthScreen('landing');
    navigateTo('/');
  };

  const handleSubmitFeedback = async (input: {
    subject: string;
    message: string;
    category: FeedbackCategory;
  }) => {
    if (!user) throw new Error('Please sign in to submit feedback.');
    await submitFeedbackTicket(user, input);
    showToast('Feedback sent. Thank you!');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0D1117]">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E3A5F] dark:text-blue-400" />
      </div>
    );
  }

  // Dedicated password-only /admin/login page
  if (isAdminLoginRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0D1117]">
            <Loader2 className="w-6 h-6 animate-spin text-[#1E3A5F] dark:text-blue-400" />
          </div>
        }
      >
        <AdminLoginPage
          onSuccess={() => navigateTo('/admin')}
          onBackToHome={() => navigateTo('/')}
        />
      </Suspense>
    );
  }

  // Dedicated /admin and /admin/maintenance portal — never blocked by maintenance mode
  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] dark:bg-[#0D1117]">
            <Loader2 className="w-6 h-6 animate-spin text-[#1E3A5F] dark:text-blue-400" />
          </div>
        }
      >
        <AdminPanel
          user={user}
          access={adminAccess}
          loadingAccess={Boolean(user) && loadingAdminAccess}
          initialTab={isAdminMaintenanceRoute ? 'maintenance' : 'overview'}
          platformStatus={platformStatus}
          onRefreshPlatformStatus={() => void refreshPlatformStatus()}
          onNavigateAdminPath={(path) => navigateTo(path)}
          onBackToApp={() => navigateTo('/')}
          onRequireLogin={() => navigateTo('/admin/login')}
          onSignIn={() => {
            navigateTo('/');
            setUnauthScreen('login');
          }}
          onSignOut={() => void handleSignOut()}
          onSettingsUpdated={(next) => setAppSettings(next)}
        />
      </Suspense>
    );
  }

  // Derive effective maintenance & feature flags from server-authoritative control plane + Firestore fallback
  const mnt = platformStatus?.maintenance;
  const flags = platformStatus?.features;
  const bypassMaintenance = Boolean(adminAccess.isAdmin || platformStatus?.bypassAuthorized);
  const globalMaintenanceActive = Boolean(mnt?.active || appSettings.maintenanceMode);
  const landingMaintenanceActive =
    globalMaintenanceActive || Boolean(mnt?.scopes?.landingPage);
  const dashboardMaintenanceActive =
    globalMaintenanceActive || Boolean(mnt?.scopes?.studentDashboard);
  const editorMaintenanceActive =
    globalMaintenanceActive || Boolean(mnt?.scopes?.notebookEditor);
  const registrationsEnabled =
    appSettings.registrationEnabled &&
    (flags ? flags.newUserRegistration : true) &&
    !Boolean(mnt?.scopes?.registrations);
  const googleSignInEnabled = flags ? flags.googleSignIn : true;
  const notebookCreationEnabled =
    (flags ? flags.notebookCreation : true) && !dashboardMaintenanceActive;
  const notebookEditingEnabled =
    (flags ? flags.notebookEditing : true) && !editorMaintenanceActive;
  const pdfExportEnabled =
    (flags ? flags.pdfExports : true) && !Boolean(mnt?.scopes?.pdfExports);
  const imageUploadsEnabled = flags ? flags.imageUploads : true;
  const pwaInstallEnabled = flags ? flags.pwaInstallPrompts : true;
  const announcementsEnabled = flags ? flags.announcements : true;

  if (!user) {
    if (unauthScreen === 'landing' && landingMaintenanceActive && !bypassMaintenance) {
      return (
        <MaintenancePage
          appName={appSettings.appName}
          heading={mnt?.heading}
          description={mnt?.description}
          announcement={mnt?.announcement}
          supportEmail={mnt?.supportEmail || appSettings.supportEmail}
          supportUrl={mnt?.supportUrl || appSettings.supportUrl}
          scheduledEndAt={mnt?.scheduledEndAt}
          emergencyActive={mnt?.emergencyActive}
          onAdminLogin={() => navigateTo('/admin/login')}
        />
      );
    }

    if (unauthScreen === 'landing') {
      return (
        <>
          <LandingPage
            isAuthenticated={false}
            appSettings={appSettings}
            onGetStarted={() => setUnauthScreen('signup')}
            onLogin={() => setUnauthScreen('login')}
            onOpenDashboard={() => setUnauthScreen('login')}
            onAdminLogin={() => navigateTo('/admin/login')}
          />
          <PWAStatusBanner />
        </>
      );
    }
    return (
      <>
        <AuthView
          initialMode={unauthScreen}
          registrationEnabled={registrationsEnabled}
          googleSignInEnabled={googleSignInEnabled}
          maintenanceMode={globalMaintenanceActive}
          onBackToHome={() => setUnauthScreen('landing')}
        />
        <PWAStatusBanner />
      </>
    );
  }

  // Account suspension / disabled block screen (never traps authorized admins)
  if (accountStatus !== 'active' && !adminAccess.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F5F7] dark:bg-[#0D1117]">
        <div className="max-w-md w-full bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Account {accountStatus === 'suspended' ? 'Suspended' : 'Unavailable'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your CopyBook account is currently {accountStatus}. Please contact support
              {appSettings.supportEmail ? ` at ${appSettings.supportEmail}` : ''} if you believe this is a mistake.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="h-10 px-5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Maintenance mode screen for non-bypassed students (never blocks admins or allowlist!)
  if (dashboardMaintenanceActive && !bypassMaintenance && !readOnlyMaintenanceBrowse) {
    return (
      <MaintenancePage
        appName={appSettings.appName}
        heading={mnt?.heading}
        description={mnt?.description}
        announcement={mnt?.announcement}
        supportEmail={mnt?.supportEmail || appSettings.supportEmail}
        supportUrl={mnt?.supportUrl || appSettings.supportUrl}
        scheduledEndAt={mnt?.scheduledEndAt}
        emergencyActive={mnt?.emergencyActive}
        showSignOut
        onSignOut={() => void handleSignOut()}
        onAdminLogin={() => navigateTo('/admin/login')}
        onOpenReadOnly={
          mnt?.allowReadOnlyNotebooks ? () => setReadOnlyMaintenanceBrowse(true) : undefined
        }
      />
    );
  }

  if (activeNotebook) {
    return (
      <>
        <NotebookEditor
          uid={user.uid}
          notebook={activeNotebook}
          readOnly={!bypassMaintenance && (!notebookEditingEnabled || readOnlyMaintenanceBrowse)}
          pdfExportEnabled={bypassMaintenance || pdfExportEnabled}
          imageUploadsEnabled={bypassMaintenance || imageUploadsEnabled}
          onBack={() => {
            setActiveNotebook(null);
            void loadWorkspace(user);
          }}
          onNotebookUpdated={(updated) => {
            setActiveNotebook(updated);
            setNotebooks((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
          }}
          onEditNotebookDetails={(nb) => {
            setEditingNotebook(nb);
            setModalOpen(true);
          }}
        />
        <CreateEditNotebookModal
          open={modalOpen}
          editingNotebook={editingNotebook}
          profile={profile}
          onClose={() => {
            setModalOpen(false);
            setEditingNotebook(null);
          }}
          onSubmit={handleSaveNotebookForm}
        />
        <PWAStatusBanner pendingCount={pendingSyncCount} />
      </>
    );
  }

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all', label: 'All Notebooks', icon: Library, count: activeNotebooks.length },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'archived', label: 'Archived', icon: Archive, count: archivedNotebooks.length },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const firstName =
    (profile?.displayName || user.displayName || 'Student').split(' ')[0];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#11161D] border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            CopyBook
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4">
        <button
          type="button"
          disabled={!bypassMaintenance && !notebookCreationEnabled}
          onClick={() => {
            setEditingNotebook(null);
            setModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full h-10 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Create New Copy
        </button>
      </div>

      <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
        {navItems.map(({ id, label, icon: Icon, count }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </span>
              {typeof count === 'number' && count > 0 && (
                <span className="text-xs font-mono-num text-slate-400">{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Admin Panel Link (shown strictly to authorized admins) */}
      {adminAccess.isAdmin && (
        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigateTo('/admin');
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-[#1E3A5F] dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/60 hover:bg-blue-100/70 dark:hover:bg-blue-950/50 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 shrink-0" />
              Admin Panel
            </span>
          </button>
        </div>
      )}

      {/* Mobile Drawer Theme Toggle + Sidebar PWA Install Button */}
      <div className="px-3 pb-2 space-y-2">
        <div className="lg:hidden">
          <ThemeToggle variant="segmented" className="w-full justify-between" />
        </div>
        {pwaInstallEnabled && (
          <PWAInstallButton variant="sidebar" label="Install CopyBook App" />
        )}
      </div>

      {/* Bottom Profile Summary */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-3 p-2 rounded-lg">
          {profile?.photoUrl || user.photoURL ? (
            <img
              src={profile?.photoUrl || user.photoURL || ''}
              alt={profile?.displayName || 'Student'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#1E3A5F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {firstName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {profile?.displayName || user.displayName || 'Student'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign out"
            aria-label="Sign out"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] dark:bg-[#0D1117]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden h-14 px-4 bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-bold text-slate-900 dark:text-white">
              CopyBook
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            <button
              type="button"
              onClick={() => {
                setEditingNotebook(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Copy
            </button>
          </div>
        </header>

        <main className="flex-1 pb-20 lg:pb-0">
          {activeTab === 'settings' ? (
            <SettingsView
              profile={profile}
              userEmail={user.email}
              onSaveProfile={handleSaveProfile}
              onSignOut={() => void handleSignOut()}
              onSubmitFeedback={handleSubmitFeedback}
            />
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8">
              {/* Top Heading & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
                    {activeTab === 'dashboard'
                      ? `Welcome back, ${firstName}`
                      : activeTab === 'all'
                      ? 'All Notebooks'
                      : activeTab === 'recent'
                      ? 'Recently Opened'
                      : 'Archived Notebooks'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {activeTab === 'dashboard'
                      ? 'Pick up where you left off or start a fresh ruled copy.'
                      : activeTab === 'archived'
                      ? 'Notebooks moved out of your active desk.'
                      : 'Organize, search, and export your study notebooks.'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                  <div className="relative flex-1 min-w-[180px] sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title or subject..."
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                    />
                  </div>
                  <select
                    aria-label="Sort notebooks"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none shrink-0"
                  >
                    <option value="modified">Sort: Last modified</option>
                    <option value="created">Sort: Date created</option>
                    <option value="name">Sort: Name (A–Z)</option>
                  </select>
                  <div className="hidden lg:inline-flex shrink-0">
                    <ThemeToggle variant="icon" />
                  </div>
                </div>
              </div>

              {/* Global Banner & Dismissible Admin Announcements */}
              {appSettings.globalBanner?.trim() && (
                <div className="px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-900/60 text-xs sm:text-sm text-[#1E3A5F] dark:text-blue-200 flex items-start gap-2.5">
                  <Megaphone className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{appSettings.globalBanner}</span>
                </div>
              )}
              {announcementsEnabled && announcements
                .filter((a) => !dismissedAnnIds.includes(a.id))
                .slice(0, 2)
                .map((ann) => (
                  <div
                    key={ann.id}
                    className="px-4 py-3 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Megaphone className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ann.title}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {ann.body}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDismissAnnouncement(ann.id)}
                      aria-label="Dismiss announcement"
                      className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

              {/* Clean Stats Strip on Dashboard */}
              {activeTab === 'dashboard' && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 px-5 sm:px-6 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Total Notebooks</div>
                    <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeNotebooks.length}
                    </div>
                  </div>
                  <div className="lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Pages Written</div>
                    <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {totalPages}
                    </div>
                  </div>
                  <div className="lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Last Edited</div>
                    <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {mostRecentEdit}
                    </div>
                  </div>
                  <div className="lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Archived</div>
                    <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {archivedNotebooks.length}
                    </div>
                  </div>
                </div>
              )}

              {booksError && (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-center justify-between">
                  <span>{booksError}</span>
                  <button
                    type="button"
                    onClick={() => void loadWorkspace(user)}
                    className="underline font-medium ml-4 shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {loadingBooks ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 sm:gap-6">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="space-y-3 animate-pulse">
                      <div className="aspect-[3/4] rounded-r-xl rounded-l-[4px] bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-3 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
                    </div>
                  ))}
                </div>
              ) : activeNotebooks.length === 0 && activeTab !== 'archived' ? (
                <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid md:grid-cols-12 items-stretch">
                  <div className="md:col-span-6 p-7 sm:p-12 flex flex-col justify-center">
                    <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight mb-3">
                      Create your first digital copy
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6 max-w-md">
                      Choose between Standard Ruled, Blank, Grid, Dotted, or Cornell notes. Every page auto-saves as you type, works offline, and exports as a sharp vector PDF.
                    </p>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotebook(null);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        Create New Copy
                      </button>
                    </div>
                  </div>
                  <div className="md:col-span-6 relative min-h-[220px] bg-slate-100 dark:bg-slate-900">
                    <img
                      src={EMPTY_SHELF_IMG}
                      alt="Stack of cloth-bound student notebooks"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {activeTab === 'dashboard' && !searchQuery && recentlyOpened.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          Recently Opened
                        </h2>
                        {activeNotebooks.length > 4 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('all')}
                            className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline"
                          >
                            View all notebooks
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                        {recentlyOpened.map((nb) => (
                          <NotebookCoverCard
                            key={nb.id}
                            notebook={nb}
                            onOpen={handleOpenNotebook}
                            onEdit={(item) => {
                              setEditingNotebook(item);
                              setModalOpen(true);
                            }}
                            onDuplicate={(item) => void handleDuplicate(item)}
                            onToggleArchive={(item) => void handleToggleArchive(item)}
                            onDelete={(item) => setDeleteTarget(item)}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="space-y-4">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {activeTab === 'archived'
                        ? 'Archived Copies'
                        : searchQuery
                        ? `Search results (${filteredAndSorted.length})`
                        : 'All Notebooks'}
                    </h2>
                    {filteredAndSorted.length === 0 ? (
                      <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500">
                        {searchQuery
                          ? `No notebooks match "${searchQuery}".`
                          : 'No archived notebooks yet.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-6">
                        {filteredAndSorted.map((nb) => (
                          <NotebookCoverCard
                            key={nb.id}
                            notebook={nb}
                            onOpen={handleOpenNotebook}
                            onEdit={(item) => {
                              setEditingNotebook(item);
                              setModalOpen(true);
                            }}
                            onDuplicate={(item) => void handleDuplicate(item)}
                            onToggleArchive={(item) => void handleToggleArchive(item)}
                            onDelete={(item) => setDeleteTarget(item)}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Dedicated Mobile Bottom Tab Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#11161D]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {(
            [
              { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
              { id: 'all', label: 'Copies', icon: Library },
              { id: 'recent', label: 'Recent', icon: Clock },
              { id: 'archived', label: 'Archive', icon: Archive },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active
                    ? 'text-[#1E3A5F] dark:text-blue-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Create / Edit Modal */}
      <CreateEditNotebookModal
        open={modalOpen}
        editingNotebook={editingNotebook}
        profile={profile}
        onClose={() => {
          setModalOpen(false);
          setEditingNotebook(null);
        }}
        onSubmit={handleSaveNotebookForm}
      />

      {/* Delete Confirmation */}
      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        description="This notebook and all of its written pages and saved document notes will be permanently removed."
        confirmLabel="Delete notebook"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 sm:right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}

      <PWAStatusBanner pendingCount={pendingSyncCount} />
    </div>
  );
}
