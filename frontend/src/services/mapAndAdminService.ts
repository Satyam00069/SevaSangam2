import type {
  AssistanceCategory,
  DisasterType,
  PriorityLevel,
  RequestStatus,
} from '../types/operations';
import { apiRequest } from './apiClient';

export interface DisasterEvent {
  id: string;
  title: string;
  disasterType: DisasterType;
  description: string | null;
  severity: PriorityLevel;
  country: string;
  stateRegion: string;
  isActive: boolean;
  startedAt: string;
  epicenterLat: number | null;
  epicenterLng: number | null;
  radiusKm?: number | null;
}

export interface DisasterRegionBoundary {
  id: string;
  disasterId: string;
  regionName: string;
  alertLevel: PriorityLevel;
  coordinates: Array<[number, number]>;
}

export interface ReliefCentre {
  id: string;
  name: string;
  centreType: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  currentOccupancy: number;
  operationalStatus: string;
}

export interface PublicMapData {
  scope: 'public';
  disasters: DisasterEvent[];
  boundaries: DisasterRegionBoundary[];
  reliefCentres: ReliefCentre[];
  verifiedNgos: Array<{ id: string; organisationName: string; operationalRegions: string[] }>;
  requestClusters: Array<{
    id: string;
    disasterType: DisasterType;
    categories: AssistanceCategory[];
    priority: PriorityLevel;
    status: RequestStatus;
    approximateLat: number;
    approximateLng: number;
    areaLabel: string;
  }>;
}

export interface OperationalMapData {
  scope: 'operational';
  disasters: DisasterEvent[];
  boundaries: DisasterRegionBoundary[];
  reliefCentres: ReliefCentre[];
  verifiedNgos: Array<{ id: string; organisationName: string; operationalRegions: string[] }>;
  operationalRequests: Array<{
    id: string;
    referenceCode: string;
    disasterType: DisasterType;
    categories: AssistanceCategory[];
    priority: PriorityLevel;
    status: RequestStatus;
    exactLat: number;
    exactLng: number;
    affectedPeopleCount: number;
    description: string;
    manualLocation: string;
    createdAt: string;
  }>;
}

export interface AdminAnalyticsOverview {
  activeDisasters: number;
  totalRequests: number;
  criticalRequests: number;
  verifiedNgos: number;
  activeVolunteers: number;
  pendingVerifications: number;
  resourceShortages: number;
  responseStatistics: {
    pendingCount: number;
    acceptedOrInProgressCount: number;
    resolvedOrCompletedCount: number;
    averageAcceptanceMinutes: number | null;
  };
  geographicDistribution: Array<{ region: string; count: number }>;
  recentActivity: Array<{
    requestId: string;
    referenceCode: string;
    status: string;
    manualLocation: string;
    updatedAt: string;
  }>;
}

function buildFilterQs(filters?: {
  disasterType?: string;
  category?: string;
  priority?: string;
  q?: string;
}) {
  const s = new URLSearchParams();
  if (filters?.disasterType) s.set('disasterType', filters.disasterType);
  if (filters?.category) s.set('category', filters.category);
  if (filters?.priority) s.set('priority', filters.priority);
  if (filters?.q) s.set('q', filters.q);
  const qs = s.toString();
  return qs ? `?${qs}` : '';
}

export const mapAndAdminService = {
  getPublicMap(filters?: { disasterType?: string; category?: string; priority?: string; q?: string }) {
    return apiRequest<PublicMapData>(`/map/public${buildFilterQs(filters)}`);
  },

  getOperationalMap(filters?: { disasterType?: string; category?: string; priority?: string; q?: string }) {
    return apiRequest<OperationalMapData>(`/map/operational${buildFilterQs(filters)}`);
  },

  getAdminAnalytics() {
    return apiRequest<{ analytics: AdminAnalyticsOverview }>('/admin/analytics');
  },

  listDisasters() {
    return apiRequest<{ disasters: DisasterEvent[] }>('/admin/disasters');
  },

  createDisaster(payload: {
    title: string;
    disasterType: DisasterType;
    description?: string;
    severity: PriorityLevel;
    country: string;
    stateRegion: string;
    epicenterLat?: number | null;
    epicenterLng?: number | null;
    radiusKm?: number;
  }) {
    return apiRequest<{ disaster: DisasterEvent }>('/admin/disasters', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
