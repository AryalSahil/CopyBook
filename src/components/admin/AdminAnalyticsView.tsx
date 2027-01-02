import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { fetchAnalyticsSeries } from '../../lib/adminService';
import { AnalyticsDailyRecord } from '../../types/notebook';
import { useTheme } from '../../hooks/useTheme';

const PIE_COLORS = ['#1E3A5F', '#2563EB', '#16A34A', '#D97706', '#7C3AED'];

export const AdminAnalyticsView: React.FC = () => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [series, setSeries] = useState<AnalyticsDailyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const data = await fetchAnalyticsSeries(days);
      if (active) {
        setSeries(data);
        setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [days]);

  const totalRegs = series.reduce((s, d) => s + d.registrations, 0);
  const weeklyRegs = series.slice(-7).reduce((s, d) => s + d.registrations, 0);
  const dailyRegs = series[series.length - 1]?.registrations || 0;
  const totalNb = series.reduce((s, d) => s + d.notebooksCreated, 0);
  const totalPdf = series.reduce((s, d) => s + d.pdfExports, 0);
  const totalActive = series.reduce((s, d) => s + d.activeUsers, 0);

  const templatePie = [
    { name: 'Standard Ruled', value: series.reduce((s, d) => s + d.templateRuled, 0) },
    { name: 'Blank', value: series.reduce((s, d) => s + d.templateBlank, 0) },
    { name: 'Grid', value: series.reduce((s, d) => s + d.templateGrid, 0) },
    { name: 'Dotted', value: series.reduce((s, d) => s + d.templateDotted, 0) },
    { name: 'Cornell', value: series.reduce((s, d) => s + d.templateCornell, 0) },
  ].filter((item) => item.value > 0);

  const chartData = series.map((d) => ({
    date: d.date.slice(5),
    Registrations: d.registrations,
    Active: d.activeUsers,
    Notebooks: d.notebooksCreated,
    Pages: d.pagesAdded,
    PDFs: d.pdfExports,
  }));

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';
  const tooltipStyle = {
    backgroundColor: isDark ? '#161B22' : '#FFFFFF',
    borderColor: isDark ? '#30363D' : '#E2E8F0',
    borderRadius: 10,
    fontSize: 12,
    color: isDark ? '#e6edf3' : '#0f172a',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Platform Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Powered by pre-aggregated daily counters (`analyticsDaily`) to avoid full-collection scans.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 self-start">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                days === d
                  ? 'bg-white dark:bg-[#161B22] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Last {d}d
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading analytics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              { label: 'Daily Regs', val: dailyRegs },
              { label: 'Weekly Regs', val: weeklyRegs },
              { label: `${days}d Regs`, val: totalRegs },
              { label: 'Notebooks', val: totalNb },
              { label: 'PDF Exports', val: totalPdf },
              { label: 'Active Pings', val: totalActive },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
                <div className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white mt-1">
                  {item.val.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Registrations &amp; Active Users
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="Registrations" stroke="#2563EB" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="Active" stroke="#16A34A" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Template Usage ({days}d)
              </h3>
              <div className="h-64 w-full">
                {templatePie.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                    No template creation events recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={templatePie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                        {templatePie.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Notebooks Created, Pages Added &amp; PDF Exports
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Notebooks" fill="#1E3A5F" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Pages" fill="#60A5FA" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="PDFs" fill="#D97706" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
