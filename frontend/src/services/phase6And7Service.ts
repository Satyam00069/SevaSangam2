import type { PriorityLevel } from '../types/operations';
import { apiRequest } from './apiClient';
import type { ReliefCentre } from './mapAndAdminService';

export type VolunteerSkill =
  | 'FIRST_AID'
  | 'MEDICAL_ASSISTANCE'
  | 'RESCUE_SUPPORT'
  | 'DRIVING'
  | 'LOGISTICS'
  | 'FOOD_DISTRIBUTION'
  | 'COMMUNICATION'
  | 'TRANSLATION';

export type ResourceCategory =
  | 'FOOD'
  | 'WATER'
  | 'MEDICINES'
  | 'MEDICAL_EQUIPMENT'
  | 'BLANKETS'
  | 'CLOTHING'
  | 'HYGIENE_KITS'
  | 'RESCUE_EQUIPMENT'
  | 'VEHICLES'
  | 'SHELTER_SUPPLIES';

export interface VolunteerProfile {
  id: string;
  userId: string;
  fullName: string;
  phoneE164: string;
  ngoId: string | null;
  ngoName?: string | null;
  experienceYears: number;
  serviceArea: string;
  languages: string[];
  skills: VolunteerSkill[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  isVerified: boolean;
  isAvailable: boolean;
  availabilityNotes: string | null;
}

export interface VolunteerTaskAssignment {
  id: string;
  requestId: string;
  requestReferenceCode?: string;
  requestLocation?: string;
  requestDescription?: string;
  ngoName?: string;
  status: 'ASSIGNED' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED';
  progressNotes: string | null;
  completionReport: string | null;
  assignedAt: string;
}

export interface Warehouse {
  id: string;
  ngoId: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ResourceItem {
  id: string;
  warehouseId: string;
  warehouseName?: string;
  category: ResourceCategory;
  itemName: string;
  unit: string;
  availableQuantity: number;
  reservedQuantity: number;
  dispatchedQuantity: number;
  reorderThreshold: number;
  isShortage: boolean;
}

export interface ResourceTransaction {
  id: string;
  resourceId: string;
  transactionType: string;
  quantity: number;
  notes: string | null;
  createdAt: string;
}

export interface RouteEstimate {
  isEstimate: true;
  disclaimer: string;
  straightDistanceKm: number;
  estimatedRoadDistanceKm: number;
  estimatedTravelMinutes: number;
  nearbyHazards: RouteHazard[];
  polylineCoordinates: Array<[number, number]>;
}

export interface RouteHazard {
  id: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  severity: PriorityLevel;
  createdAt: string;
}

export interface EmergencyAnnouncement {
  id: string;
  title: string;
  message: string;
  targetRegions: string[];
  severity: PriorityLevel;
  createdAt: string;
}

export interface AdvancedAnalyticsData {
  disasterSummary: {
    totalEvents: number;
    activeEvents: number;
    requestsByDisasterType: Array<{ type: string; count: number }>;
  };
  requestTrends: Array<{ date: string; count: number }>;
  resourceDemandByCategory: Array<{ category: string; count: number }>;
  ngoPerformance: Array<{
    ngoId: string;
    organisationName: string;
    claimedCount: number;
    completedCount: number;
  }>;
  volunteerContribution: {
    totalRegistered: number;
    verifiedCount: number;
    availableNow: number;
  };
  externalCommunicationStatus: {
    smsConfigured: boolean;
    emailConfigured: boolean;
    whatsappConfigured: boolean;
  };
}

export const phase6And7Service = {
  registerVolunteer(payload: {
    ngoId?: string | null;
    experienceYears: number;
    serviceArea: string;
    languages: string[];
    skills: VolunteerSkill[];
    emergencyContactName: string;
    emergencyContactPhone: string;
  }) {
    return apiRequest<{ volunteer: VolunteerProfile }>('/volunteers/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getVolunteerDashboard() {
    return apiRequest<{
      profile: VolunteerProfile;
      tasks: VolunteerTaskAssignment[];
      opportunities: Array<{
        requestId: string;
        referenceCode: string;
        disasterType: string;
        location: string;
        priority: PriorityLevel;
      }>;
    }>('/volunteers/dashboard');
  },

  setVolunteerAvailability(isAvailable: boolean, notes?: string) {
    return apiRequest<{ volunteer: VolunteerProfile }>('/volunteers/availability', {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable, notes }),
    });
  },

  updateVolunteerTask(
    assignmentId: string,
    payload: {
      status: 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED';
      progressNotes?: string;
      completionReport?: string;
    }
  ) {
    return apiRequest<{ assignment: VolunteerTaskAssignment }>(
      `/volunteers/tasks/${encodeURIComponent(assignmentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  getInventory() {
    return apiRequest<{
      warehouses: Warehouse[];
      resources: ResourceItem[];
      shortages: ResourceItem[];
      transactions: ResourceTransaction[];
    }>('/inventory');
  },

  createWarehouse(payload: { name: string; address: string }) {
    return apiRequest<{ warehouse: Warehouse }>('/inventory/warehouses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  addResource(payload: {
    warehouseId: string;
    category: ResourceCategory;
    itemName: string;
    unit: string;
    initialQuantity: number;
    reorderThreshold: number;
  }) {
    return apiRequest<{ resource: ResourceItem }>('/inventory/resources', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  mutateStock(
    resourceId: string,
    payload: {
      transactionType: 'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
      quantity: number;
      notes?: string;
    }
  ) {
    return apiRequest<{ resource: ResourceItem; transaction: ResourceTransaction }>(
      `/inventory/resources/${encodeURIComponent(resourceId)}/transactions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  listReliefCentres() {
    return apiRequest<{ centres: ReliefCentre[] }>('/relief-centres');
  },

  createReliefCentre(payload: {
    name: string;
    centreType: 'SHELTER' | 'MEDICAL_CENTRE' | 'FOOD_DISTRIBUTION' | 'WATER_DISTRIBUTION' | 'TEMPORARY_CAMP';
    address: string;
    latitude: number;
    longitude: number;
    capacity: number;
    currentOccupancy: number;
    facilities: string[];
    operationalStatus: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED';
    publishImmediately: boolean;
  }) {
    return apiRequest<{ centre: ReliefCentre }>('/relief-centres', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  publishReliefCentre(
    centreId: string,
    payload: { isPublished: boolean; operationalStatus?: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED' }
  ) {
    return apiRequest<{ centre: ReliefCentre }>(
      `/relief-centres/${encodeURIComponent(centreId)}/publish`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  estimateRoute(payload: {
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
  }) {
    return apiRequest<RouteEstimate>('/map/estimate-route', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listRouteHazards() {
    return apiRequest<{ hazards: RouteHazard[] }>('/map/route-hazards');
  },

  reportRouteHazard(payload: {
    title: string;
    description: string;
    latitude: number;
    longitude: number;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  }) {
    return apiRequest<{ hazard: RouteHazard }>('/map/route-hazards', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listAnnouncements() {
    return apiRequest<{ announcements: EmergencyAnnouncement[] }>('/map/announcements');
  },

  publishAnnouncement(payload: {
    title: string;
    message: string;
    targetRegions: string[];
    severity: PriorityLevel;
  }) {
    return apiRequest<{ announcement: EmergencyAnnouncement }>('/admin/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAdvancedAnalytics() {
    return apiRequest<{ advancedAnalytics: AdvancedAnalyticsData }>('/admin/advanced-analytics');
  },
};
