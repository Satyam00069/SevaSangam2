export const VOLUNTEER_SKILLS = [
  'FIRST_AID',
  'MEDICAL_ASSISTANCE',
  'RESCUE_SUPPORT',
  'DRIVING',
  'LOGISTICS',
  'FOOD_DISTRIBUTION',
  'COMMUNICATION',
  'TRANSLATION',
] as const;
export type VolunteerSkill = (typeof VOLUNTEER_SKILLS)[number];

export const RESOURCE_CATEGORIES = [
  'FOOD',
  'WATER',
  'MEDICINES',
  'MEDICAL_EQUIPMENT',
  'BLANKETS',
  'CLOTHING',
  'HYGIENE_KITS',
  'RESCUE_EQUIPMENT',
  'VEHICLES',
  'SHELTER_SUPPLIES',
] as const;
export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const RELIEF_CENTRE_TYPES = [
  'SHELTER',
  'MEDICAL_CENTRE',
  'FOOD_DISTRIBUTION',
  'WATER_DISTRIBUTION',
  'TEMPORARY_CAMP',
] as const;
export type ReliefCentreType = (typeof RELIEF_CENTRE_TYPES)[number];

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
  createdAt: string;
}

export interface VolunteerTaskAssignment {
  id: string;
  requestId: string;
  requestReferenceCode?: string;
  requestLocation?: string;
  requestDescription?: string;
  volunteerId: string;
  ngoId: string;
  ngoName?: string;
  status: 'ASSIGNED' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED';
  progressNotes: string | null;
  completionReport: string | null;
  assignedAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  ngoId: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface ResourceItem {
  id: string;
  warehouseId: string;
  warehouseName?: string;
  ngoId: string;
  category: ResourceCategory;
  itemName: string;
  unit: string;
  availableQuantity: number;
  reservedQuantity: number;
  dispatchedQuantity: number;
  reorderThreshold: number;
  isShortage: boolean;
  updatedAt: string;
}

export interface ResourceTransaction {
  id: string;
  resourceId: string;
  requestId: string | null;
  actorId: string;
  transactionType: 'ADD' | 'ADJUST' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
  quantity: number;
  notes: string | null;
  createdAt: string;
}
