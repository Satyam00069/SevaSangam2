import type { AssistanceCategory, DisasterType, PriorityLevel } from './operations.js';

export interface RequestAiAnalysis {
  id: string;
  requestId: string;
  modelVersion: string;
  recommendedDisasterType: DisasterType | null;
  recommendedCategories: AssistanceCategory[];
  recommendedPriority: PriorityLevel;
  priorityReasoning: string | null;
  urgencyIndicators: string[];
  extractedAffectedCount: number | null;
  detectedLanguage: string | null;
  keywords: string[];
  requiredResources: string[];
  potentialDuplicateIds: string[];
  confidenceScore: number | null;
  rawStructuredOutput: Record<string, unknown> | null;
  humanReviewed: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
  analysedAt: string;
  fallbackUsed?: boolean;
}

export interface AiModelLog {
  id: string;
  featureName: string;
  modelVersion: string;
  requestId: string | null;
  latencyMs: number;
  success: boolean;
  errorCode: string | null;
  tokenUsage: Record<string, unknown> | null;
  createdAt: string;
}

export interface DuplicateCandidate {
  requestId: string;
  referenceCode: string;
  manualLocation: string;
  distanceKm: number | null;
  similarityScore: number;
  reasons: string[];
  createdAt: string;
}

export interface NgoRecommendation {
  ngoId: string;
  organisationName: string;
  score: number;
  matchedCategories: AssistanceCategory[];
  matchedRegions: string[];
  activeWorkload: number;
  reasoning: string;
  requiresHumanApproval: true;
}

export interface ResourcePlanRecommendation {
  allocations: Array<{
    region: string;
    category: string;
    recommendedQuantity: number;
    priority: PriorityLevel;
    rationale: string;
  }>;
  summary: string;
  requiresHumanApproval: true;
  modelVersion: string;
  generatedAt: string;
}

export interface ImageAnalysisResult {
  visibleDamageCategories: string[];
  floodEvidenceDetected: boolean;
  fireEvidenceDetected: boolean;
  structuralCollapseDetected: boolean;
  suggestedAssistanceCategories: AssistanceCategory[];
  confidenceScore: number;
  summary: string;
  isUnverifiedSupportingInfo: true;
  disclaimer: string;
  modelVersion: string;
  analysedAt: string;
}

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
  endedAt: string | null;
  epicenterLat: number | null;
  epicenterLng: number | null;
  radiusKm?: number | null;
  createdBy: string | null;
  createdAt: string;
}

export interface DisasterRegionBoundary {
  id: string;
  disasterId: string;
  regionName: string;
  alertLevel: PriorityLevel;
  coordinates: Array<[number, number]>; // [lat, lng] polygon ring
}

export interface ReliefCentre {
  id: string;
  name: string;
  centreType: 'SHELTER' | 'MEDICAL_CENTRE' | 'FOOD_DISTRIBUTION' | 'WATER_DISTRIBUTION' | 'TEMPORARY_CAMP';
  managedByNgoId: string | null;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  currentOccupancy: number;
  facilities: string[];
  operationalStatus: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED';
  isPublished: boolean;
}

export interface NotificationPreference {
  userId: string;
  inAppEnabled: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  whatsappEnabled: boolean;
  criticalAlertsOnly: boolean;
  updatedAt: string;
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
