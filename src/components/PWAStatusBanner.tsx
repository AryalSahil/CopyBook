import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { CloudOff, RefreshCw, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface Props {
  pendingCount?: number;
}

export const PWAStatusBanner: React.FC<Props> = ({ pendingCount = 0 }) => {
  const isOnline = useOnlineStatus();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(err) {
      console.warn('Service worker registration skipped:', err);
    },
  });

  if (!needRefresh && isOnline) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 flex flex-col gap-2 pointer-events-none">
      {!isOnline && (
        <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-medium shadow-lg">
          <CloudOff className="w-4 h-4 shrink-0" />
          <span className="flex-1">
            Offline mode — edits save locally
            {pendingCount > 0 ? ` (${pendingCount} queued)` : ''}.
          </span>
        </div>
      )}

      {needRefresh && (
        <div className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-[#1E3A5F] text-white text-xs shadow-xl">
          <RefreshCw className="w-4 h-4 shrink-0" />
          <span className="flex-1 font-medium">A new version of CopyBook is ready.</span>
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="px-2.5 py-1 rounded-md bg-white text-[#1E3A5F] font-semibold hover:bg-slate-100 whitespace-nowrap"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss update notification"
            className="text-white/75 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
