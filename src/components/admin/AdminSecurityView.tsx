import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Laptop,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  fetchActiveAdminSessions,
  fetchSecurityEvents,
  revokeOtherAdminSession,
} from '../../lib/adminAuthClient';
import { formatRelativeTime } from '../../lib/notebookService';
import { ActiveAdminSessionInfo, SecurityLogEvent } from '../../types/notebook';
import { AdminPasswordChangeCard } from './AdminPasswordChangeCard';

interface Props {
  onToast: (msg: string) => void;
  onSessionUpdated?: () => void;
}

export const AdminSecurityView: React.FC<Props> = ({ onToast, onSessionUpdated }) => {
  const [sessions, setSessions] = useState<ActiveAdminSessionInfo[]>([]);
  const [events, setEvents] = useState<SecurityLogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sessList, evtList] = await Promise.all([
        fetchActiveAdminSessions(),
        fetchSecurityEvents(),
      ]);
      setSessions(sessList);
      setEvents(evtList as SecurityLogEvent[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRevoke = async (idPrefix: string) => {
    setRevokingId(idPrefix);
    try {
      const res = await revokeOtherAdminSession(idPrefix);
      if (!res.ok) {
        onToast(res.error || 'Could not revoke session.');
        return;
      }
      setSessions(res.sessions);
      onToast('Admin session revoked.');
      void loadData();
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Password Rotation */}
      <AdminPasswordChangeCard
        onChanged={() => {
          onToast('Administrator password updated.');
          onSessionUpdated?.();
          void loadData();
        }}
      />

      {/* Active Admin Sessions */}
      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Active Administrator Sessions
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading active sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No active administrator sessions found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <div
                key={s.idPrefix}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="font-mono text-xs">{s.idPrefix}</span>
                    {s.current && (
                      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        · Current session
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {s.ip || 'Unknown IP'} · {s.userAgent || 'Browser session'}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400">
                    Active {formatRelativeTime(s.lastActivityAt)} · Expires{' '}
                    {new Date(s.expiresAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    disabled={revokingId === s.idPrefix}
                    onClick={() => void handleRevoke(s.idPrefix)}
                    className="h-8 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 self-start sm:self-center disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Server Security Events */}
      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Recent Security Events
          </h3>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading security events...
          </div>
        ) : events.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No security events recorded in this server session.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {events.slice(0, 25).map((ev) => (
              <div
                key={ev.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {ev.summary}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px]">{ev.action}</span>
                    {ev.ip && (
                      <>
                        <span>·</span>
                        <span className="font-mono text-[11px]">{ev.ip}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-xs font-mono-num text-slate-400 shrink-0">
                  {formatRelativeTime(ev.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Security Posture Summary */}
      <section className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Active Security Controls
        </div>
        <ul className="grid sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <li>• Password hashing with per-user salt (scrypt)</li>
          <li>• HTTP-only, Secure, SameSite=None, Partitioned session cookies</li>
          <li>• CSRF protection header &amp; Origin validation on admin routes</li>
          <li>• IP + global rate limiting with 15-minute lockout on brute force</li>
          <li>• Firestore RBAC rules isolate private student notebook content</li>
          <li>• Server-side enforcement on maintenance &amp; feature flags</li>
        </ul>
      </section>
    </div>
  );
};
