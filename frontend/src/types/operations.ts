import type { UserRole } from './auth';

export type DisasterType =
  | 'FLOOD'
  | 'EARTHQUAKE'
  | 'CYCLONE'
  | 'LANDSLIDE'
  | 'TSUNAMI'
  | 'WILDFIRE'
  | 'DROUGHT'
  | 'HEATWAVE'
  | 'SEVERE_STORM'
  | 'INDUSTRIAL_ACCIDENT'
  | 'CHEMICAL_INCIDENT'
  | 'BUILDING_COLLAPSE'
  | 'MAJOR_FIRE'
  | 'INFRASTRUCTURE_FAILURE'
  | 'OTHER';

export type AssistanceCategory =
  | 'RESCUE_EVACUATION'
  | 'MEDICAL_ASSISTANCE'
  | 'FOOD'
  | 'DRINKING_WATER'
  | 'SHELTER'
  | 'CLOTHING'
  | 'BLANKETS'
  | 'SANITATION'
  | 'MISSING_PERSONS'
  | 'CHILDREN_ELDERLY'
  | 'OTHER';

export type RequestStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type PriorityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';

export type NgoVerificationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'SUSPENDED';

export interface AssistanceRequest {
  id: string;
  referenceCode: string;
  requesterId: string | null;
  isAnonymous: boolean;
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
  createdAt: string;
  updatedAt: string;
}

export interface RequestStatusHistoryEntry {
  id: string;
  requestId: string;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus;
  changedBy: string | null;
  note: string | null;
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

export interface ImageAttachment {
  id: string;
  requestId: string;
  storageBucket: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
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

export interface RequestDetailView {
  request: AssistanceRequest;
  timeline: RequestStatusHistoryEntry[];
  assignment: RequestAssignment | null;
  attachments: ImageAttachment[];
  messages: RequestMessage[];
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

export interface NgoRequestListItem {
  request: AssistanceRequest;
  assignment: RequestAssignment | null;
  claimedByMyNgo: boolean;
  claimedByOtherNgo: boolean;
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
