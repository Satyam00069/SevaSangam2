import type { AssistanceCategory, DisasterType, PriorityLevel } from '../types/operations';
import { apiRequest } from './apiClient';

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
  humanReviewed: boolean;
  analysedAt: string;
  fallbackUsed?: boolean;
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

export const aiService = {
  classifyRequest(payload: { requestId?: string; text: string; languageHint?: string }) {
    return apiRequest<{ analysis: RequestAiAnalysis; duplicates: DuplicateCandidate[] }>(
      '/ai/classify',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getRequestAnalysis(requestId: string) {
    return apiRequest<{ analysis: RequestAiAnalysis | null; duplicates: DuplicateCandidate[] }>(
      `/ai/requests/${encodeURIComponent(requestId)}`
    );
  },

  submitHumanReview(requestId: string, approvedPriority: PriorityLevel, notes?: string) {
    return apiRequest<{ analysis: RequestAiAnalysis }>(
      `/ai/requests/${encodeURIComponent(requestId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ approvedPriority, notes }),
      }
    );
  },

  recommendNgos(requestId: string) {
    return apiRequest<{
      requestId: string;
      recommendations: Array<{
        ngoId: string;
        organisationName: string;
        score: number;
        matchedCategories: AssistanceCategory[];
        matchedRegions: string[];
        activeWorkload: number;
        reasoning: string;
        requiresHumanApproval: true;
      }>;
    }>(`/ai/requests/${encodeURIComponent(requestId)}/recommend-ngos`);
  },

  assist(payload: {
    text: string;
    targetLanguage: string;
    mode: 'TRANSLATE' | 'SUMMARISE' | 'FORM_ASSISTANCE' | 'PLATFORM_GUIDANCE';
  }) {
    return apiRequest<{
      outputText: string;
      targetLanguage: string;
      mode: string;
      modelVersion: string;
      fallbackUsed: boolean;
    }>('/ai/assist', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getResourcePlan(region?: string) {
    return apiRequest<ResourcePlanRecommendation>('/ai/resource-plan', {
      method: 'POST',
      body: JSON.stringify(region ? { region } : {}),
    });
  },
};
