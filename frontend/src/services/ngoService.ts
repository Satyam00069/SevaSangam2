import type {
  AssistanceCategory,
  AssistanceRequest,
  Ngo,
  NgoDashboardStats,
  NgoRequestListItem,
  NgoVerificationStatus,
  PriorityLevel,
  RequestAssignment,
  RequestStatus,
} from '../types/operations';
import { apiRequest } from './apiClient';

export interface NgoVolunteerSummary {
  volunteerId: string;
  userId: string;
  fullName: string;
  phoneE164: string;
  serviceArea: string;
  isAvailable: boolean;
}

export const ngoService = {
  register(payload: {
    organisationName: string;
    registrationNumber: string;
    contactPerson: string;
    countryCode: string;
    phoneNumber: string;
    email: string;
    address: string;
    operationalRegions: string[];
    assistanceCategories: AssistanceCategory[];
    description: string;
    documentNames: string[];
  }) {
    return apiRequest<{ ngo: Ngo }>('/ngos/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMyNgo() {
    return apiRequest<{ ngo: Ngo | null }>('/ngos/mine');
  },

  listForVerification(status?: NgoVerificationStatus | '') {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ ngos: Ngo[] }>(`/ngos/verifications${qs}`);
  },

  verifyNgo(
    ngoId: string,
    payload: {
      status: 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';
      reviewNotes: string;
    }
  ) {
    return apiRequest<{ ngo: Ngo }>(`/ngos/${encodeURIComponent(ngoId)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getDashboard() {
    return apiRequest<{
      ngo: Ngo;
      stats: NgoDashboardStats;
      volunteersCount: number;
    }>('/ngos/dashboard');
  },

  listOperationalRequests(params?: {
    status?: RequestStatus | '';
    category?: AssistanceCategory | '';
    priority?: PriorityLevel | '';
    region?: string;
    q?: string;
  }) {
    const search = new URLSearchParams();
    if (params?.status) search.set('status', params.status);
    if (params?.category) search.set('category', params.category);
    if (params?.priority) search.set('priority', params.priority);
    if (params?.region) search.set('region', params.region);
    if (params?.q) search.set('q', params.q);
    const qs = search.toString();
    return apiRequest<{ ngo: Ngo; requests: NgoRequestListItem[] }>(
      `/ngos/requests${qs ? `?${qs}` : ''}`
    );
  },

  acceptRequest(requestId: string, notes?: string) {
    return apiRequest<{ assignment: RequestAssignment }>(
      `/ngos/requests/${encodeURIComponent(requestId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    );
  },

  rejectRequest(requestId: string, reason: string) {
    return apiRequest<{ request: AssistanceRequest }>(
      `/ngos/requests/${encodeURIComponent(requestId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },

  updateProgress(
    requestId: string,
    payload: { status: 'IN_PROGRESS' | 'RESOLVED' | 'COMPLETED'; note: string }
  ) {
    return apiRequest<{ request: AssistanceRequest }>(
      `/ngos/requests/${encodeURIComponent(requestId)}/progress`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  listVolunteers() {
    return apiRequest<{ volunteers: NgoVolunteerSummary[] }>('/ngos/volunteers');
  },

  assignVolunteer(requestId: string, volunteerUserId: string, notes?: string) {
    return apiRequest<{ volunteerAssignment: { id: string; status: string } }>(
      `/ngos/requests/${encodeURIComponent(requestId)}/assign-volunteer`,
      {
        method: 'POST',
        body: JSON.stringify({ volunteerUserId, notes }),
      }
    );
  },
};
