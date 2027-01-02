import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BookOpen,
  FileDown,
  FileText,
  HardDrive,
  Loader2,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import {
  fetchAdminOverview,
  formatStorageSize,
  OverviewMetrics,
} from '../../lib/adminService';
import { PlatformStatusResponse } from '../../lib/adminAuthClient';
import { formatRelativeTime } from '../../lib/notebookService';
import { AdminLogEntry, UserSummary } from '../../types/notebook';
import { useTheme } from '../../hooks/useTheme';

interface Props {
  platformStatus?: PlatformStatusResponse | null;
  onNavigateTab: (
    tab: 'users' | 'notebooks' | 'analytics' | 'logs' | 'maintenance' | 'features'
  ) => void;
}

export const AdminOverview: React.FC<Props> = ({ platformStatus, onNavigateTab }) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [recentLogs, setRecentLogs] = useState<AdminLogEntry[]>([]);
  const [recentUsers, setRecentUsers] = useState<UserSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminOverview();
        if (!active) return;
        setMetrics(res.metrics);
        setRecentLogs(res.recentLogs);
        setRecentUsers(res.recentUsers);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard statistics.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-slate-500 dark:text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading live metrics...
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
        {error || 'Statistics are unavailable right now.'}
      </div>
    );
  }

  const trendData = metrics.series.slice(-14).map((d) => ({
    label: d.date.slice(5),
    Registrations: d.registrations,
    Notebooks: d.notebooksCreated,
    PDFs: d.pdfExports,
  }));

  const templateData = [
    { name: 'Ruled', count: metrics.templateCounts.ruled },
    { name: 'Blank', count: metrics.templateCounts.blank },
    { name: 'Grid', count: metrics.templateCounts.grid },
    { name: 'Dotted', count: metrics.templateCounts.dotted },
    { name: 'Cornell', count: metrics.templateCounts.cornell },
  ];

  const maintenanceActive = Boolean(platformStatus?.maintenance?.active);
  const emergencyActive = Boolean(platformStatus?.maintenance?.emergencyActive);
  const scheduledUpcoming = Boolean(platformStatus?.maintenance?.scheduledUpcoming);

  const kpis = [
    { label: 'Total Users', value: metrics.totalUsers.toLocaleString(), sub: `${metrics.activeUsersCount} active`, icon: Users },
    { label: 'Total Notebooks', value: metrics.totalNotebooks.toLocaleString(), sub: `${metrics.totalPages} total pages`, icon: BookOpen },
    { label: 'PDF Exports', value: metrics.totalPdfExports.toLocaleString(), sub: 'Tracked downloads', icon: FileDown },
    {
      label: 'Est. Storage',
      value: formatStorageSize(metrics.estimatedStorageKb),
      sub: `${metrics.totalPages} pages · metadata est.`,
      icon: HardDrive,
    },
    {
      label: 'New Users (30d)',
      value: metrics.newRegistrationsMonth.toLocaleString(),
      sub: `${metrics.newRegistrationsToday} today · ${metrics.newRegistrationsWeek} / 7d`,
      icon: UserPlus,
    },
  ];

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';
  const tooltipBg = isDark ? '#161B22' : '#FFFFFF';
  const tooltipBorder = isDark ? '#30363D' : '#E2E8F0';

  return (
    <div className="space-y-6">
      {/* Live Platform Availability & Maintenance Strip */}
      <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <Activity
              className={`w-4 h-4 ${
                maintenanceActive
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            <span className="text-slate-500 dark:text-slate-400">Availability:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {emergencyActive
                ? 'Emergency Maintenance'
                : maintenanceActive
                ? 'Paused for Maintenance'
                : 'Operational'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-slate-400" />
            <span className="text-slate-500 dark:text-slate-400">Maintenance:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {emergencyActive
                ? 'Emergency ON'
                : maintenanceActive
                ? 'Active'
                : scheduledUpcoming
                ? 'Scheduled'
                : 'Off'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-400" />
            <span className="text-slate-500 dark:text-slate-400">Pages:</span>
            <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
              {metrics.totalPages.toLocaleString()}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateTab('maintenance')}
            className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            Maintenance Control
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => onNavigateTab('features')}
            className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            Feature Flags
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpis.map(({ label, value, sub, icon: Icon }) => (
          <div
            key={label}
            className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{label}</span>
              <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            </div>
            <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white mt-2">
              {value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{sub}</div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Activity &amp; Growth (Last 14 Days)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily registrations, notebooks created, and PDF exports from aggregated counters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Full analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="nbGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 10,
                    fontSize: 12,
                    color: isDark ? '#e6edf3' : '#0f172a',
                  }}
                />
                <Area type="monotone" dataKey="Registrations" stroke="#2563EB" strokeWidth={2} fill="url(#regGrad)" />
                <Area type="monotone" dataKey="Notebooks" stroke="#16A34A" strokeWidth={2} fill="url(#nbGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Popular Templates
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Notebook distribution by paper style.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={templateData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 10,
                    fontSize: 12,
                    color: isDark ? '#e6edf3' : '#0f172a',
                  }}
                />
                <Bar dataKey="count" name="Notebooks" fill={isDark ? '#60A5FA' : '#1E3A5F'} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Users + Recent Audit Activity */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Users
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline"
            >
              Manage users
            </button>
          </div>
          {recentUsers.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No student summaries synced yet. They appear automatically as users sign in.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentUsers.map((u) => (
                <div key={u.uid} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {u.email} · {u.notebookCount} copies · {u.pageCount} pages
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-medium capitalize ${
                        u.status === 'active'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : u.status === 'suspended'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {u.status}
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-400">
                      {formatRelativeTime(u.lastActiveAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Admin Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('logs')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline"
            >
              View audit log
            </button>
          </div>
          {recentLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No administrative actions logged yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      {log.summary}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {log.adminEmail} · {log.action.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400 whitespace-nowrap shrink-0">
                    {formatRelativeTime(log.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
