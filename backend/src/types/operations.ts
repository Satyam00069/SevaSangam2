import type { UserRole } from './auth.js';

export const DISASTER_TYPES = [
  'FLOOD',
  'EARTHQUAKE',
  'CYCLONE',
  'LANDSLIDE',
  'TSUNAMI',
  'WILDFIRE',
  'DROUGHT',
  'HEATWAVE',
  'SEVERE_STORM',
  'INDUSTRIAL_ACCIDENT',
  'CHEMICAL_INCIDENT',
  'BUILDING_COLLAPSE',
  'MAJOR_FIRE',
  'INFRASTRUCTURE_FAILURE',
  'OTHER',
] as const;
export type DisasterType = (typeof DISASTER_TYPES)[number];

export const ASSISTANCE_CATEGORIES = [
  'RESCUE_EVACUATION',
  'MEDICAL_ASSISTANCE',
  'FOOD',
  'DRINKING_WATER',
  'SHELTER',
  'CLOTHING',
  'BLANKETS',
  'SANITATION',
  'MISSING_PERSONS',
  'CHILDREN_ELDERLY',
  'OTHER',
] as const;
export type AssistanceCategory = (typeof ASSISTANCE_CATEGORIES)[number];

export const REQUEST_STATUSES = [
  'PENDING',
  'UNDER_REVIEW',
  'VERIFIED',
  'ACCEPTED',
  'IN_PROGRESS',
  'RESOLVED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const PRIORITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const NGO_VERIFICATION_STATUSES = [
  'PENDING',
  'UNDER_REVIEW',
  'VERIFIED',
  'REJECTED',
  'SUSPENDED',
] as const;
export type NgoVerificationStatus = (typeof NGO_VERIFICATION_STATUSES)[number];

export interface AssistanceRequest {
  id: string;
  referenceCode: string;
  requesterId: string | null;
  isAnonymous: boolean;
  trackingTokenHash: string | null;
  disasterId: string | null;
  disasterType: DisasterType;
  categories: AssistanceCategory[];
  description: string;
  affectedPeopleCount: number;
  latitude: number | null;
  longitude: number | null;
  manualLocation: string;
  landmark: string | null;
  contactMethod: string;
  contactPhoneMasked: string | null;
  specialRequirements: string | null;
  status: RequestStatus;
  priority: PriorityLevel;
  isSyncedOffline: boolean;
  clientDraftId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestStatusHistoryEntry {
  id: string;
  requestId: string;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus;
  changedBy: string | null;
  changedByName?: string | null;
  note: string | null;
  createdAt: string;
}

export interface ImageAttachment {
  id: string;
  requestId: string;
  uploadedBy: string | null;
  storageBucket: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Ngo {
  id: string;
  adminUserId: string;
  organisationName: string;
  registrationNumber: string;
  contactPerson: string;
  countryCode: string;
  phoneNumber: string;
  email: string;
  address: string;
  operationalRegions: string[];
  assistanceCategories: AssistanceCategory[];
  description: string | null;
  verificationStatus: NgoVerificationStatus;
  verifiedAt: string | null;
  verifiedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NgoVerificationRecord {
  id: string;
  ngoId: string;
  reviewerId: string | null;
  previousStatus: NgoVerificationStatus;
  newStatus: NgoVerificationStatus;
  documentPaths: string[];
  reviewNotes: string | null;
  createdAt: string;
}

export interface RequestAssignment {
  id: string;
  requestId: string;
  ngoId: string;
  ngoName?: string;
  ngoPhoneMasked?: string;
  assignedBy: string;
  isActive: boolean;
  acceptedAt: string;
  completedAt: string | null;
  notes: string | null;
}

export interface RequestMessage {
  id: string;
  requestId: string;
  senderId: string | null;
  senderRole: UserRole;
  senderName?: string;
  messageText: string;
  attachmentPath: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  notificationType: string;
  referenceType: string | null;
  referenceId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NgoDashboardStats {
  totalRequests: number;
  criticalRequests: number;
  pendingRequests: number;
  acceptedRequests: number;
  activeOperations: number;
  completedOperations: number;
  availableResources: number;
  resourceShortages: number;
  totalVolunteers: number;
  availableVolunteers: number;
  assignedVolunteers: number;
}
