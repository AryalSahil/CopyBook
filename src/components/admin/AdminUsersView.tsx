import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Loader2, Search, ShieldAlert, Trash2, UserCheck, UserX, X } from 'lucide-react';
import {
  canManageUsers,
  estimateNotebookStorageKb,
  fetchNotebookIndexList,
  fetchUsersList,
  formatStorageSize,
  updateUserAccountStatus,
} from '../../lib/adminService';
import { formatRelativeTime, timestampToMs } from '../../lib/notebookService';
import { AdminRole, NotebookIndexRecord, UserAccountStatus, UserSummary } from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; role: AdminRole };
  onToast: (msg: string) => void;
}

export const AdminUsersView: React.FC<Props> = ({ admin, onToast }) => {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [notebooks, setNotebooks] = useState<NotebookIndexRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserAccountStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [selectedUser, setSelectedUser] = useState<UserSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserSummary | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canAct = canManageUsers(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [list, nbList] = await Promise.all([
          fetchUsersList(200),
          fetchNotebookIndexList(300).catch(() => [] as NotebookIndexRecord[]),
        ]);
        if (active) {
          setUsers(list);
          setNotebooks(nbList);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load users.');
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

  const storageByUid = useMemo(() => {
    const map = new Map<string, number>();
    notebooks.forEach((n) => {
      const kb = estimateNotebookStorageKb(n.pageCount, n.paperSize);
      map.set(n.ownerId, (map.get(n.ownerId) || 0) + kb);
    });
    return map;
  }, [notebooks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const cutoff =
      dateFilter === 'today'
        ? now - 24 * 60 * 60 * 1000
        : dateFilter === '7d'
        ? now - 7 * 24 * 60 * 60 * 1000
        : dateFilter === '30d'
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;

    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (cutoff > 0) {
        const createdMs = timestampToMs(u.createdAt);
        if (!createdMs || createdMs < cutoff) return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter, dateFilter]);

  const handleStatusChange = async (target: UserSummary, nextStatus: UserAccountStatus) => {
    if (!canAct) return;
    if (target.uid === admin.uid && nextStatus !== 'active') {
      onToast('You cannot suspend or disable your own administrator account.');
      return;
    }
    setBusyUid(target.uid);
    try {
      await updateUserAccountStatus(admin, target, nextStatus);
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u))
      );
      if (selectedUser?.uid === target.uid) {
        setSelectedUser({ ...target, status: nextStatus });
      }
      onToast(`Account updated to ${nextStatus}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setBusyUid(null);
      setDeleteTarget(null);
    }
  };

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
      {/* Privacy & Starter Tier note */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 text-xs text-slate-700 dark:text-slate-300">
        <Info className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Private notebook content is strictly isolated per student and never accessible here. Suspending, disabling, or soft-deleting an account immediately blocks notebook writes via Firestore Security Rules. Full Firebase Auth login deletion requires upgrading to a user-owned Google Cloud project with IAM roles.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or UID..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/25"
          />
        </div>
        <select
          aria-label="Filter users by registration date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="all">Any registration date</option>
          <option value="today">Joined today</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </select>
        <select
          aria-label="Filter users by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | UserAccountStatus)}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="all">All statuses ({users.length})</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="disabled">Disabled</option>
          <option value="deleted">Soft-deleted</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading user directory...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500 dark:text-slate-400">
          No users match your current filter.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Verified</th>
                  <th className="py-3 px-4 font-medium text-right">Copies</th>
                  <th className="py-3 px-4 font-medium text-right">Pages</th>
                  <th className="py-3 px-4 font-medium text-right">Est. Storage</th>
                  <th className="py-3 px-4 font-medium">Registered</th>
                  <th className="py-3 px-4 font-medium">Last Active</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((u) => (
                  <tr
                    key={u.uid}
                    onClick={() => setSelectedUser(u)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{u.displayName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs font-medium">
                      <span
                        className={
                          u.status === 'active'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : u.status === 'suspended'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {u.emailVerified ? 'Verified' : 'Unverified'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {u.notebookCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {u.pageCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatStorageSize(
                        storageByUid.get(u.uid) ?? estimateNotebookStorageKb(u.pageCount || 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(u.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(u.lastActiveAt)}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canAct ? (
                        <div className="inline-flex items-center gap-1">
                          {u.status === 'active' ? (
                            <button
                              type="button"
                              disabled={busyUid === u.uid || u.uid === admin.uid}
                              onClick={() => void handleStatusChange(u, 'suspended')}
                              title="Suspend account"
                              className="h-8 px-2.5 rounded-md text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyUid === u.uid}
                              onClick={() => void handleStatusChange(u, 'active')}
                              title="Reactivate account"
                              className="h-8 px-2.5 rounded-md text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40"
                            >
                              Reactivate
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyUid === u.uid || u.uid === admin.uid}
                            onClick={() => setDeleteTarget(u)}
                            aria-label={`Soft-delete ${u.displayName}`}
                            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((u) => (
              <div
                key={u.uid}
                onClick={() => setSelectedUser(u)}
                className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {u.email}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize shrink-0 ${
                      u.status === 'active'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : u.status === 'suspended'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {u.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap font-mono-num">
                  <span>{u.notebookCount} copies</span>
                  <span>·</span>
                  <span>{u.pageCount} pages</span>
                  <span>·</span>
                  <span>{formatRelativeTime(u.lastActiveAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* User Detail Slide-Over */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]">
          <div className="w-full max-w-md h-full bg-white dark:bg-[#161B22] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                User Account Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <div className="text-lg font-display font-semibold text-slate-900 dark:text-white">
                  {selectedUser.displayName}
                </div>
                <div className="text-sm text-slate-500 dark:text-slate-400">{selectedUser.email}</div>
                <div className="text-[11px] font-mono text-slate-400 mt-1 break-all">
                  UID: {selectedUser.uid}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 py-4 border-y border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-[11px] text-slate-500">Notebooks</div>
                  <div className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white">
                    {selectedUser.notebookCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Pages</div>
                  <div className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white">
                    {selectedUser.pageCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">PDF Exports</div>
                  <div className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white">
                    {selectedUser.pdfExportCount}
                  </div>
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Account status</dt>
                  <dd className="font-medium capitalize text-slate-900 dark:text-white">
                    {selectedUser.status}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Email verification</dt>
                  <dd className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                    {selectedUser.emailVerified ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Verified
                      </>
                    ) : (
                      'Unverified'
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Registered</dt>
                  <dd className="font-mono-num text-slate-900 dark:text-white">
                    {formatDate(selectedUser.createdAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Last active</dt>
                  <dd className="font-mono-num text-slate-900 dark:text-white">
                    {formatRelativeTime(selectedUser.lastActiveAt)}
                  </dd>
                </div>
              </dl>

              {canAct && selectedUser.uid !== admin.uid && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Administrative Actions
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busyUid === selectedUser.uid || selectedUser.status === 'active'}
                      onClick={() => void handleStatusChange(selectedUser, 'active')}
                      className="h-10 px-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Reactivate
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === selectedUser.uid || selectedUser.status === 'suspended'}
                      onClick={() => void handleStatusChange(selectedUser, 'suspended')}
                      className="h-10 px-3 rounded-lg border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Suspend
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === selectedUser.uid || selectedUser.status === 'disabled'}
                      onClick={() => void handleStatusChange(selectedUser, 'disabled')}
                      className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      Disable
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === selectedUser.uid}
                      onClick={() => setDeleteTarget(selectedUser)}
                      className="h-10 px-3 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60">
          <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Soft-delete account?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              This marks <strong>{deleteTarget.email}</strong> as deleted and immediately blocks future notebook writes via Firestore Security Rules. This action is recorded in the audit log.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUid === deleteTarget.uid}
                onClick={() => void handleStatusChange(deleteTarget, 'deleted')}
                className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
