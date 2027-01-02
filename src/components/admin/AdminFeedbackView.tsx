import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquare, Search, X } from 'lucide-react';
import {
  canManageUsers,
  fetchFeedbackTickets,
  updateFeedbackTicket,
} from '../../lib/adminService';
import { formatRelativeTime } from '../../lib/notebookService';
import {
  AdminRole,
  FeedbackCategory,
  FeedbackPriority,
  FeedbackStatus,
  FeedbackTicket,
} from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; role: AdminRole };
  onToast: (msg: string) => void;
}

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: 'New',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

const PRIORITY_COLORS: Record<FeedbackPriority, string> = {
  low: 'text-slate-500 dark:text-slate-400',
  medium: 'text-[#1E3A5F] dark:text-blue-400',
  high: 'text-amber-600 dark:text-amber-400',
  urgent: 'text-red-600 dark:text-red-400',
};

export const AdminFeedbackView: React.FC<Props> = ({ admin, onToast }) => {
  const [tickets, setTickets] = useState<FeedbackTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [selected, setSelected] = useState<FeedbackTicket | null>(null);
  const [draftCategory, setDraftCategory] = useState<FeedbackCategory>('bug');
  const [draftPriority, setDraftPriority] = useState<FeedbackPriority>('medium');
  const [draftStatus, setDraftStatus] = useState<FeedbackStatus>('new');
  const [draftNotes, setDraftNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const canAct = canManageUsers(admin.role) || admin.role === 'SUPPORT';

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchFeedbackTickets(200);
        if (active) setTickets(list);
      } catch (err) {
        if (active) onToast(err instanceof Error ? err.message : 'Unable to load support tickets.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [onToast]);

  const openTicket = (t: FeedbackTicket) => {
    setSelected(t);
    setDraftCategory(t.category);
    setDraftPriority(t.priority);
    setDraftStatus(t.status);
    setDraftNotes(t.internalNotes || '');
  };

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canAct) return;
    setSaving(true);
    try {
      await updateFeedbackTicket(admin, selected, {
        category: draftCategory,
        priority: draftPriority,
        status: draftStatus,
        internalNotes: draftNotes,
      });
      const updated: FeedbackTicket = {
        ...selected,
        category: draftCategory,
        priority: draftPriority,
        status: draftStatus,
        internalNotes: draftNotes.trim(),
        updatedAt: new Date(),
      };
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelected(updated);
      onToast('Support ticket updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        t.userEmail.toLowerCase().includes(q) ||
        t.userName.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, message, or student email..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter tickets by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | FeedbackStatus)}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200"
        >
          <option value="all">All statuses ({tickets.length})</option>
          <option value="new">New</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {loading ? (
        <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading support inbox...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <MessageSquare className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No feedback or support tickets match your filter.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => openTicket(t)}
              className="w-full text-left px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.subject}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    · {t.category}
                  </span>
                  <span className={`text-xs font-medium capitalize ${PRIORITY_COLORS[t.priority]}`}>
                    · {t.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-2xl">
                  {t.message}
                </p>
                <div className="text-[11px] text-slate-400">
                  {t.userName} ({t.userEmail})
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {STATUS_LABELS[t.status]}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  {formatRelativeTime(t.createdAt)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveTicket}
            className="w-full max-w-md h-full bg-white dark:bg-[#161B22] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Support Ticket
              </h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="space-y-1">
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {selected.subject}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  From {selected.userName} · {selected.userEmail}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {selected.message}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    disabled={!canAct}
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value as FeedbackCategory)}
                    className="w-full h-9 px-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="bug">Bug</option>
                    <option value="feature">Feature</option>
                    <option value="account">Account</option>
                    <option value="pdf">PDF Export</option>
                    <option value="sync">Offline Sync</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    disabled={!canAct}
                    value={draftPriority}
                    onChange={(e) => setDraftPriority(e.target.value as FeedbackPriority)}
                    className="w-full h-9 px-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    disabled={!canAct}
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as FeedbackStatus)}
                    className="w-full h-9 px-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Internal staff notes
                </label>
                <textarea
                  rows={4}
                  maxLength={1500}
                  disabled={!canAct}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Only visible to administrators and support..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {canAct && (
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Ticket'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
