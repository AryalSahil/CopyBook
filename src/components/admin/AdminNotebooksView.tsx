import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Search } from 'lucide-react';
import {
  estimateNotebookStorageKb,
  fetchNotebookIndexList,
  formatStorageSize,
} from '../../lib/adminService';
import { formatRelativeTime, timestampToMs } from '../../lib/notebookService';
import { NotebookIndexRecord, NotebookTemplate } from '../../types/notebook';

export const AdminNotebooksView: React.FC = () => {
  const [notebooks, setNotebooks] = useState<NotebookIndexRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [templateFilter, setTemplateFilter] = useState<'all' | NotebookTemplate>('all');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchNotebookIndexList(250);
        if (active) setNotebooks(list);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load notebook metadata.');
        }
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
    return notebooks.filter((n) => {
      if (templateFilter !== 'all' && n.template !== templateFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.ownerEmail.toLowerCase().includes(q) ||
        n.ownerName.toLowerCase().includes(q) ||
        n.id.toLowerCase().includes(q)
      );
    });
  }, [notebooks, search, templateFilter]);

  const totalStorageKb = useMemo(
    () =>
      filtered.reduce(
        (sum, n) => sum + estimateNotebookStorageKb(n.pageCount, n.paperSize),
        0
      ),
    [filtered]
  );

  const formatDate = (ts: unknown) => {
    const ms = timestampToMs(ts);
    if (!ms) return '—';
    return new Date(ms).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300">
        <Lock className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Metadata-only view: Notebook titles, subjects, owners, and page counts are displayed for operational oversight. Private written pages and uploaded document summaries remain strictly locked to each student owner in Firestore Security Rules.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notebook ID, title, subject, or owner..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/25"
          />
        </div>
        <select
          aria-label="Filter by template"
          value={templateFilter}
          onChange={(e) => setTemplateFilter(e.target.value as 'all' | NotebookTemplate)}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="all">All templates ({notebooks.length})</option>
          <option value="ruled">Ruled</option>
          <option value="blank">Blank</option>
          <option value="grid">Grid</option>
          <option value="dotted">Dotted</option>
          <option value="cornell">Cornell</option>
        </select>
        <div className="h-10 px-3.5 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 flex items-center text-xs font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
          Est. total: {formatStorageSize(totalStorageKb)}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading notebook index...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500 dark:text-slate-400">
          No notebook metadata matches your filter.
        </div>
      ) : (
        <>
          <div className="hidden md:block bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Notebook</th>
                  <th className="py-3 px-4 font-medium">Owner</th>
                  <th className="py-3 px-4 font-medium">Subject</th>
                  <th className="py-3 px-4 font-medium">Template</th>
                  <th className="py-3 px-4 font-medium text-right">Pages</th>
                  <th className="py-3 px-4 font-medium text-right">Est. Storage</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-4 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {n.title}
                        {n.archived && (
                          <span className="text-[11px] font-normal text-slate-400 ml-1.5">
                            (Archived)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">{n.id}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 dark:text-slate-200">{n.ownerName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{n.ownerEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{n.subject}</td>
                    <td className="py-3 px-4 capitalize text-xs text-slate-600 dark:text-slate-300">
                      {n.template} · {n.paperSize}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {n.pageCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatStorageSize(estimateNotebookStorageKb(n.pageCount, n.paperSize))}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(n.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(n.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map((n) => (
              <div
                key={n.id}
                className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5"
              >
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{n.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {n.subject} · {n.ownerName} ({n.ownerEmail})
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  {n.template} · {n.paperSize} · {n.pageCount} pages ·{' '}
                  {formatStorageSize(estimateNotebookStorageKb(n.pageCount, n.paperSize))} ·{' '}
                  {formatRelativeTime(n.updatedAt)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
