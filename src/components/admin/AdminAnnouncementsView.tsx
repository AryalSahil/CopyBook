import React, { useEffect, useState } from 'react';
import { Edit2, Loader2, Megaphone, Plus, Trash2, X } from 'lucide-react';
import {
  canManageAnnouncements,
  deleteAnnouncement,
  fetchAllAnnouncements,
  saveAnnouncement,
} from '../../lib/adminService';
import { formatRelativeTime } from '../../lib/notebookService';
import { AdminRole, Announcement } from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; name: string; role: AdminRole };
  onToast: (msg: string) => void;
}

export const AdminAnnouncementsView: React.FC<Props> = ({ admin, onToast }) => {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<Announcement['severity']>('info');
  const [audience, setAudience] = useState<Announcement['audience']>('all');
  const [published, setPublished] = useState(true);
  const [scheduledFor, setScheduledFor] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [important, setImportant] = useState(false);
  const [saving, setSaving] = useState(false);

  const canEdit = canManageAnnouncements(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchAllAnnouncements();
        if (active) setItems(list);
      } catch (err) {
        if (active) onToast(err instanceof Error ? err.message : 'Unable to load announcements.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [onToast]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setBody('');
    setSeverity('info');
    setAudience('all');
    setPublished(true);
    setScheduledFor('');
    setExpiresAt('');
    setImportant(false);
    setFormOpen(true);
  };

  const openEdit = (a: Announcement) => {
    setEditing(a);
    setTitle(a.title);
    setBody(a.body);
    setSeverity(a.severity);
    setAudience(a.audience);
    setPublished(a.published);
    setScheduledFor(a.scheduledFor || '');
    setExpiresAt(a.expiresAt || '');
    setImportant(Boolean(a.important));
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onToast('Title and message body are required.');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAnnouncement(admin, {
        id: editing?.id,
        title,
        body,
        severity,
        published,
        audience,
        scheduledFor,
        expiresAt,
        important,
      });
      setItems((prev) =>
        editing ? prev.map((it) => (it.id === saved.id ? saved : it)) : [saved, ...prev]
      );
      setFormOpen(false);
      onToast(editing ? 'Announcement updated.' : 'Announcement created.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save announcement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (a: Announcement) => {
    try {
      await deleteAnnouncement(admin, a);
      setItems((prev) => prev.filter((it) => it.id !== a.id));
      onToast('Announcement deleted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete announcement.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Announcements
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Published announcements appear directly on the student dashboard.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            New Announcement
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading announcements...
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <Megaphone className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">No announcements yet.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {items.map((a) => (
            <div
              key={a.id}
              className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {a.title}
                  </h3>
                  <span
                    className={`text-xs font-medium ${
                      a.published
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    · {a.published ? 'Published' : 'Draft'}
                  </span>
                  <span className="text-xs text-slate-400 capitalize">· {a.severity}</span>
                  {a.important && (
                    <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                      · Pinned
                    </span>
                  )}
                  {a.scheduledFor && (
                    <span className="text-xs text-slate-400 font-mono-num">
                      · Starts {a.scheduledFor.slice(0, 10)}
                    </span>
                  )}
                  {a.expiresAt && (
                    <span className="text-xs text-slate-400 font-mono-num">
                      · Expires {a.expiresAt.slice(0, 10)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {a.body}
                </p>
                <div className="text-[11px] text-slate-400 font-mono-num">
                  By {a.authorName} · {formatRelativeTime(a.updatedAt || a.createdAt)} · Audience: {a.audience}
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(a)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(a)}
                    aria-label={`Delete ${a.title}`}
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit Announcement' : 'Create Announcement'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                type="text"
                maxLength={120}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Message
              </label>
              <textarea
                rows={4}
                maxLength={1200}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tone
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as Announcement['severity'])}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="info">Info</option>
                  <option value="success">Update / Success</option>
                  <option value="warning">Important / Warning</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Audience
                </label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as Announcement['audience'])}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="all">All users</option>
                  <option value="students">Students only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Schedule date (optional)
                </label>
                <input
                  type="date"
                  value={scheduledFor ? scheduledFor.slice(0, 10) : ''}
                  onChange={(e) => setScheduledFor(e.target.value ? `${e.target.value}T00:00:00Z` : '')}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Expiration date (optional)
                </label>
                <input
                  type="date"
                  value={expiresAt ? expiresAt.slice(0, 10) : ''}
                  onChange={(e) => setExpiresAt(e.target.value ? `${e.target.value}T23:59:59Z` : '')}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A5F]"
                />
                Publish immediately
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={important}
                  onChange={(e) => setImportant(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A5F]"
                />
                Pin as important
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium disabled:opacity-60"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
