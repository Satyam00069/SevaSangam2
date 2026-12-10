import { z } from 'zod';
import {
  ASSISTANCE_CATEGORIES,
  DISASTER_TYPES,
  PRIORITY_LEVELS,
} from '../types/operations.js';

export const classifyRequestSchema = z
  .object({
    requestId: z.string().uuid().optional(),
    text: z.string().trim().min(5, 'Request text must be at least 5 characters').max(4000),
    languageHint: z.string().trim().max(20).optional(),
  })
  .strict();

export const translateOrAssistSchema = z
  .object({
    text: z.string().trim().min(1).max(4000),
    targetLanguage: z.string().trim().min(2).max(30),
    mode: z
      .enum(['TRANSLATE', 'SUMMARISE', 'FORM_ASSISTANCE', 'PLATFORM_GUIDANCE'])
      .default('TRANSLATE'),
  })
  .strict();

export const analyseImageSchema = z
  .object({
    requestId: z.string().uuid().optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    imageBase64: z.string().min(16).max(7_500_000),
    contextNote: z.string().trim().max(500).optional(),
  })
  .strict();

export const humanReviewAiSchema = z
  .object({
    approvedPriority: z.enum(PRIORITY_LEVELS),
    notes: z.string().trim().min(3).max(1000).optional(),
  })
  .strict();

export const resourcePlanningSchema = z
  .object({
    region: z.string().trim().max(100).optional(),
    disasterId: z.string().uuid().optional(),
  })
  .strict();

// Strict Zod schema that every Gemini classification response MUST pass
export const geminiClassificationOutputSchema = z.object({
  recommendedDisasterType: z.enum(DISASTER_TYPES),
  recommendedCategories: z.array(z.enum(ASSISTANCE_CATEGORIES)).min(1),
  recommendedPriority: z.enum(PRIORITY_LEVELS),
  priorityReasoning: z.string().min(5),
  urgencyIndicators: z.array(z.string()).default([]),
  extractedAffectedCount: z.number().int().positive().nullable().default(null),
  detectedLanguage: z.string().min(2).default('en'),
  keywords: z.array(z.string()).default([]),
  requiredResources: z.array(z.string()).default([]),
  confidenceScore: z.number().min(0).max(1),
});

export const geminiImageAnalysisOutputSchema = z.object({
  visibleDamageCategories: z.array(z.string()).default([]),
  floodEvidenceDetected: z.boolean().default(false),
  fireEvidenceDetected: z.boolean().default(false),
  structuralCollapseDetected: z.boolean().default(false),
  suggestedAssistanceCategories: z.array(z.enum(ASSISTANCE_CATEGORIES)).default(['OTHER']),
  confidenceScore: z.number().min(0).max(1),
  summary: z.string().min(5),
});
