import type {
  AssistanceCategory,
  AssistanceRequest,
  DisasterType,
  ImageAttachment,
  RequestAssignment,
  RequestDetailView,
  RequestMessage,
} from '../types/operations';
import { apiRequest } from './apiClient';

export interface SubmitRequestPayload {
  isAnonymous: boolean;
  disasterType: DisasterType;
  categories: AssistanceCategory[];
  description: string;
  affectedPeopleCount: number;
  latitude?: number | null;
  longitude?: number | null;
  manualLocation: string;
  landmark?: string;
  contactMethod: 'IN_APP' | 'PHONE_CALL' | 'SMS' | 'WHATSAPP';
  contactPhone?: string;
  specialRequirements?: string;
  attachments?: Array<{
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    sizeBytes: number;
    contentBase64?: string;
  }>;
  clientDraftId?: string;
}

export interface SubmitRequestResponse {
  request: AssistanceRequest;
  trackingToken?: string;
  attachments: ImageAttachment[];
}

export const requestService = {
  submit(payload: SubmitRequestPayload) {
    return apiRequest<SubmitRequestResponse>('/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listMine() {
    return apiRequest<{
      requests: Array<{
        request: AssistanceRequest;
        assignment: RequestAssignment | null;
      }>;
    }>('/requests/mine');
  },

  track(referenceOrId: string, trackingToken?: string) {
    return apiRequest<RequestDetailView>(`/requests/track/${encodeURIComponent(referenceOrId)}`, {
      method: 'POST',
      body: JSON.stringify(trackingToken ? { trackingToken } : {}),
    });
  },

  getDetail(requestId: string) {
    return apiRequest<RequestDetailView>(`/requests/${encodeURIComponent(requestId)}`);
  },

  cancel(requestId: string, note?: string) {
    return apiRequest<{ request: AssistanceRequest }>(
      `/requests/${encodeURIComponent(requestId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ status: 'CANCELLED', note }),
      }
    );
  },

  postMessage(referenceOrId: string, messageText: string, trackingToken?: string) {
    return apiRequest<{ message: RequestMessage }>(
      `/requests/${encodeURIComponent(referenceOrId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          messageText,
          ...(trackingToken ? { trackingToken } : {}),
        }),
      }
    );
  },
};
