import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { fetchAdminLogs } from '../../lib/adminService';
import { formatRelativeTime } from '../../lib/notebookService';
import { AdminLogEntry } from '../../types/notebook';

export const AdminLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [targetFilter, setTargetFilter] = useState<'all' | AdminLogEntry['targetType']>('all');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchAdminLogs(150);
        if (active) setLogs(list);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (targetFilter !== 'all' && l.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        l.summary.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.adminEmail.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q)
      );
    });
  }, [logs, search, targetFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, admin email, target, or summary..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter log target"
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value as 'all' | AdminLogEntry['targetType'])}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200"
        >
          <option value="all">All categories</option>
          <option value="user">Users</option>
          <option value="admin">Roles</option>
          <option value="settings">Settings</option>
          <option value="announcement">Announcements</option>
          <option value="system">System / Login</option>
        </select>
      </div>

      {loading ? (
        <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading audit trail...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500 dark:text-slate-400">
          No audit log entries match your filter.
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm font-medium text-slate-900 dark:text-white">{log.summary}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px]">{log.action}</span>
                  <span>·</span>
                  <span>{log.adminEmail}</span>
                  <span>·</span>
                  <span className="font-mono text-[11px]">{log.adminRole}</span>
                  <span>·</span>
                  <span className="font-mono text-[11px]">{log.targetType}:{log.targetId}</span>
                </div>
              </div>
              <div className="text-xs font-mono-num text-slate-400 shrink-0">
                {formatRelativeTime(log.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
