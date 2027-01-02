import React, { useEffect, useState } from 'react';
import { Check, Loader2, Server, Sliders } from 'lucide-react';
import {
  canManageSettings,
  DEFAULT_FEATURE_FLAGS,
  fetchFeatureFlags,
  saveFeatureFlags,
} from '../../lib/adminService';
import { fetchPlatformStatus, pushServerFeatureFlags } from '../../lib/adminAuthClient';
import { AdminRole, FeatureFlagsConfig } from '../../types/notebook';

interface Props {
  admin: { uid: string; email: string; role: AdminRole } | null;
  onToast: (msg: string) => void;
  onUpdated?: () => void;
}

const FLAG_META: {
  key: keyof Omit<FeatureFlagsConfig, 'updatedAt' | 'updatedBy'>;
  label: string;
  description: string;
  serverEnforced?: boolean;
}[] = [
  {
    key: 'newUserRegistration',
    label: 'New User Registration',
    description: 'Allow new students to create accounts using email sign-up.',
  },
  {
    key: 'googleSignIn',
    label: 'Google Sign-In',
    description: 'Show and permit one-click Google authentication on login screens.',
  },
  {
    key: 'notebookCreation',
    label: 'Notebook Creation',
    description: 'Allow students to create and duplicate new digital copies.',
  },
  {
    key: 'notebookEditing',
    label: 'Notebook Editing',
    description: 'Enable editing inside notebooks (disabled switches open notes to read-only).',
    serverEnforced: true,
  },
  {
    key: 'pdfExports',
    label: 'PDF Exports',
    description: 'Authorize print-ready PDF exports from the editor.',
    serverEnforced: true,
  },
  {
    key: 'imageUploads',
    label: 'Image Uploads & AI Diagrams',
    description: 'Enable inserting images and generating study diagrams.',
    serverEnforced: true,
  },
  {
    key: 'offlineSync',
    label: 'Offline Sync Queue',
    description: 'Allow queuing offline notebook edits for automatic background sync.',
  },
  {
    key: 'pwaInstallPrompts',
    label: 'PWA Install Prompts',
    description: 'Display install buttons on the landing page, sidebar, and settings.',
  },
  {
    key: 'publicSharing',
    label: 'Public Notebook Sharing',
    description: 'Reserved flag for future public share links (kept off by default for privacy).',
  },
  {
    key: 'announcements',
    label: 'Announcements Display',
    description: 'Show published administrator announcements inside the student dashboard.',
  },
];

export const AdminFeaturesView: React.FC<Props> = ({ admin, onToast, onUpdated }) => {
  const [flags, setFlags] = useState<Omit<FeatureFlagsConfig, 'updatedAt' | 'updatedBy'>>(
    DEFAULT_FEATURE_FLAGS
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const canEdit = !admin || canManageSettings(admin.role);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [platform, fsFlags] = await Promise.all([
          fetchPlatformStatus(),
          admin ? fetchFeatureFlags().catch(() => null) : Promise.resolve(null),
        ]);
        if (!active) return;
        const source = fsFlags || platform?.features || DEFAULT_FEATURE_FLAGS;
        setFlags({
          newUserRegistration: Boolean(source.newUserRegistration),
          googleSignIn: Boolean(source.googleSignIn),
          notebookCreation: Boolean(source.notebookCreation),
          notebookEditing: Boolean(source.notebookEditing),
          pdfExports: Boolean(source.pdfExports),
          imageUploads: Boolean(source.imageUploads),
          offlineSync: Boolean(source.offlineSync),
          pwaInstallPrompts: Boolean(source.pwaInstallPrompts),
          publicSharing: Boolean(source.publicSharing),
          announcements: Boolean(source.announcements),
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [admin]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const serverOk = await pushServerFeatureFlags(flags);
      if (!serverOk) {
        onToast('Server rejected feature flag update. Verify your admin session.');
        return;
      }
      if (admin && canManageSettings(admin.role)) {
        await saveFeatureFlags(admin, flags);
      }
      setSavedNotice(true);
      onToast('Feature flags updated.');
      onUpdated?.();
      setTimeout(() => setSavedNotice(false), 2600);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save feature flags.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading feature controls...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400" />
            Feature Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Enable or pause platform capabilities instantly without redeploying. Critical actions are also blocked on the server API.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {FLAG_META.map((item) => (
          <label
            key={item.key}
            className="px-5 py-4 flex items-start justify-between gap-4 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-white">
                  {item.label}
                </span>
                {item.serverEnforced && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A5F] dark:text-blue-400">
                    <Server className="w-3 h-3" />
                    Server-enforced
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {item.description}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={flags[item.key]}
              onChange={(e) =>
                setFlags((prev) => ({
                  ...prev,
                  [item.key]: e.target.checked,
                }))
              }
              className="mt-1 h-4 w-4 accent-[#1E3A5F] shrink-0"
            />
          </label>
        ))}
      </div>

      {canEdit && (
        <div className="flex items-center justify-between gap-4">
          <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            {savedNotice && (
              <>
                <Check className="w-4 h-4" />
                Feature flags saved
              </>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Feature Flags
          </button>
        </div>
      )}
    </form>
  );
};
