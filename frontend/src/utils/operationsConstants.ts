import type {
  AssistanceCategory,
  DisasterType,
  NgoVerificationStatus,
  PriorityLevel,
  RequestStatus,
} from '../types/operations';

export const DISASTER_TYPE_OPTIONS: Array<{ value: DisasterType; label: string; group: string }> = [
  { value: 'FLOOD', label: 'Floods', group: 'Natural' },
  { value: 'EARTHQUAKE', label: 'Earthquake', group: 'Natural' },
  { value: 'CYCLONE', label: 'Cyclone', group: 'Natural' },
  { value: 'LANDSLIDE', label: 'Landslide', group: 'Natural' },
  { value: 'TSUNAMI', label: 'Tsunami', group: 'Natural' },
  { value: 'WILDFIRE', label: 'Wildfire', group: 'Natural' },
  { value: 'DROUGHT', label: 'Drought', group: 'Natural' },
  { value: 'HEATWAVE', label: 'Heatwave', group: 'Natural' },
  { value: 'SEVERE_STORM', label: 'Severe Storm', group: 'Natural' },
  { value: 'INDUSTRIAL_ACCIDENT', label: 'Industrial Accident', group: 'Human-made' },
  { value: 'CHEMICAL_INCIDENT', label: 'Chemical Incident', group: 'Human-made' },
  { value: 'BUILDING_COLLAPSE', label: 'Building Collapse', group: 'Human-made' },
  { value: 'MAJOR_FIRE', label: 'Major Fire', group: 'Human-made' },
  { value: 'INFRASTRUCTURE_FAILURE', label: 'Infrastructure Failure', group: 'Human-made' },
  { value: 'OTHER', label: 'Other Emergency', group: 'Other' },
];

export const ASSISTANCE_CATEGORY_OPTIONS: Array<{ value: AssistanceCategory; label: string }> = [
  { value: 'RESCUE_EVACUATION', label: 'Rescue & Evacuation' },
  { value: 'MEDICAL_ASSISTANCE', label: 'Medical Assistance' },
  { value: 'FOOD', label: 'Food' },
  { value: 'DRINKING_WATER', label: 'Drinking Water' },
  { value: 'SHELTER', label: 'Shelter' },
  { value: 'CLOTHING', label: 'Clothing' },
  { value: 'BLANKETS', label: 'Blankets' },
  { value: 'SANITATION', label: 'Sanitation' },
  { value: 'MISSING_PERSONS', label: 'Missing Persons' },
  { value: 'CHILDREN_ELDERLY', label: 'Children & Elderly Assistance' },
  { value: 'OTHER', label: 'Other Emergency Needs' },
];

export function formatCategoryLabel(category: AssistanceCategory): string {
  return ASSISTANCE_CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;
}

export function formatDisasterLabel(type: DisasterType): string {
  return DISASTER_TYPE_OPTIONS.find((d) => d.value === type)?.label ?? type;
}

export function getStatusBadgeVariant(
  status: RequestStatus
): 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'dark' {
  switch (status) {
    case 'COMPLETED':
    case 'RESOLVED':
      return 'success';
    case 'ACCEPTED':
    case 'IN_PROGRESS':
      return 'primary';
    case 'PENDING':
    case 'UNDER_REVIEW':
    case 'VERIFIED':
      return 'warning';
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'default';
  }
}

export function getPriorityBadgeVariant(
  priority: PriorityLevel
): 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'dark' {
  switch (priority) {
    case 'CRITICAL':
      return 'danger';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'primary';
    case 'LOW':
      return 'success';
    default:
      return 'default';
  }
}

export function getNgoStatusBadgeVariant(
  status: NgoVerificationStatus
): 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'dark' {
  switch (status) {
    case 'VERIFIED':
      return 'success';
    case 'UNDER_REVIEW':
    case 'PENDING':
      return 'warning';
    case 'REJECTED':
    case 'SUSPENDED':
      return 'danger';
    default:
      return 'default';
  }
}
