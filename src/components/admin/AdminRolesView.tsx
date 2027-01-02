import React, { useEffect, useState } from 'react';
import { Loader2, Shield, Trash2 } from 'lucide-react';
import {
  assignAdminRole,
  canManageAdmins,
  fetchAdminRoles,
  revokeAdminRole,
} from '../../lib/adminService';
import { AdminRole, AdminUserRecord } from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; role: AdminRole };
  onToast: (msg: string) => void;
}

const ROLE_MATRIX: { role: AdminRole; perms: string }[] = [
  {
    role: 'SUPER_ADMIN',
    perms: 'Full access: manage admins, global settings, users, announcements, analytics, audit logs.',
  },
  {
    role: 'ADMIN',
    perms: 'View analytics, manage user account statuses, manage announcements, view notebook metadata & logs.',
  },
  {
    role: 'SUPPORT',
    perms: 'Read-only access to user directory summaries, notebook metadata, analytics & audit logs.',
  },
];

export const AdminRolesView: React.FC<Props> = ({ admin, onToast }) => {
  const [roles, setRoles] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRole>('SUPPORT');
  const [saving, setSaving] = useState(false);

  const isSuper = canManageAdmins(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchAdminRoles();
        if (active) setRoles(list);
      } catch (err) {
        if (active) onToast(err instanceof Error ? err.message : 'Unable to load admin roles.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [onToast]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    setSaving(true);
    try {
      const saved = await assignAdminRole(admin, { uid, email, displayName, role });
      setRoles((prev) => {
        const exists = prev.some((r) => r.uid === saved.uid);
        return exists
          ? prev.map((r) => (r.uid === saved.uid ? saved : r))
          : [...prev, saved];
      });
      setUid('');
      setEmail('');
      setDisplayName('');
      onToast(`Assigned ${role} role.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to assign role.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (target: AdminUserRecord) => {
    try {
      await revokeAdminRole(admin, target);
      setRoles((prev) => prev.filter((r) => r.uid !== target.uid));
      onToast(`Revoked access for ${target.email}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to revoke access.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-3 gap-4">
        {ROLE_MATRIX.map((r) => (
          <div
            key={r.role}
            className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1.5"
          >
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#1E3A5F] dark:text-blue-400">
              <Shield className="w-3.5 h-3.5" />
              {r.role}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{r.perms}</p>
          </div>
        ))}
      </div>

      {isSuper && (
        <form
          onSubmit={handleAssign}
          className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Assign Administrator Role
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Only SUPER_ADMIN accounts can write to the trusted `/admins` registry. Users can never promote themselves.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="Firebase Auth UID"
              className="h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Verified email"
              className="h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name (optional)"
              className="h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex gap-2">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
                className="flex-1 h-10 px-2.5 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              >
                <option value="SUPPORT">SUPPORT</option>
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Assign'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 font-display text-sm font-semibold text-slate-900 dark:text-white">
          Authorized Administrators ({roles.length})
        </div>
        {loading ? (
          <div className="py-12 flex items-center justify-center text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading roles...
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {roles.map((r) => (
              <div key={r.uid} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {r.displayName || r.email}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {r.email} · <span className="font-mono text-[11px]">{r.uid}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs font-semibold text-[#1E3A5F] dark:text-blue-400">
                    {r.role}
                  </span>
                  {isSuper && r.uid !== admin.uid && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(r)}
                      aria-label={`Revoke ${r.email}`}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
