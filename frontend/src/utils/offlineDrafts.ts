import type { SubmitRequestPayload } from '../services/requestService';

const DRAFTS_KEY = 'seva_sangam_offline_drafts';

export interface OfflineRequestDraft {
  clientDraftId: string;
  payload: SubmitRequestPayload;
  syncStatus: 'OFFLINE_DRAFT_PENDING_SYNC' | 'SYNC_FAILED' | 'SYNC_CONFLICT';
  lastError?: string;
  createdAt: string;
}

export function loadOfflineDrafts(): OfflineRequestDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineDraft(payload: SubmitRequestPayload): OfflineRequestDraft {
  const drafts = loadOfflineDrafts();
  const draft: OfflineRequestDraft = {
    clientDraftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    payload,
    syncStatus: 'OFFLINE_DRAFT_PENDING_SYNC',
    createdAt: new Date().toISOString(),
  };
  drafts.unshift(draft);
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  return draft;
}

export function removeOfflineDraft(clientDraftId: string): void {
  const next = loadOfflineDrafts().filter((d) => d.clientDraftId !== clientDraftId);
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
}

export function updateOfflineDraftStatus(
  clientDraftId: string,
  syncStatus: OfflineRequestDraft['syncStatus'],
  lastError?: string
): void {
  const next = loadOfflineDrafts().map((d) =>
    d.clientDraftId === clientDraftId ? { ...d, syncStatus, lastError } : d
  );
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
}
