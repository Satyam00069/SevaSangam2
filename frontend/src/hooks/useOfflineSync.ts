import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { requestService } from '../services/requestService';
import {
  loadOfflineDrafts,
  removeOfflineDraft,
  updateOfflineDraftStatus,
  type OfflineRequestDraft,
} from '../utils/offlineDrafts';

export function useOfflineDraftSync(onSynced?: () => void) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [drafts, setDrafts] = useState<OfflineRequestDraft[]>(() => loadOfflineDrafts());
  const [syncing, setSyncing] = useState(false);

  const refreshDrafts = useCallback(() => {
    setDrafts(loadOfflineDrafts());
  }, []);

  const syncNow = useCallback(async () => {
    const current = loadOfflineDrafts();
    if (current.length === 0 || !navigator.onLine) return;

    setSyncing(true);
    for (const draft of current) {
      try {
        await requestService.submit({
          ...draft.payload,
          clientDraftId: draft.clientDraftId,
        } as typeof draft.payload & { clientDraftId: string });
        removeOfflineDraft(draft.clientDraftId);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          updateOfflineDraftStatus(draft.clientDraftId, 'SYNC_CONFLICT', err.message);
        } else {
          updateOfflineDraftStatus(
            draft.clientDraftId,
            'SYNC_FAILED',
            err instanceof Error ? err.message : 'Network error during sync'
          );
        }
      }
    }
    setSyncing(false);
    refreshDrafts();
    onSynced?.();
  }, [onSynced, refreshDrafts]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  return {
    isOnline,
    drafts,
    syncing,
    syncNow,
    refreshDrafts,
  };
}
