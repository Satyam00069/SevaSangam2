import { GoogleGenAI } from '@google/genai';
import type { AppConfig } from '../config/env.js';
import type { IAiAndAnalyticsRepository } from '../repositories/aiAndAnalyticsRepository.js';
import type { IOperationsRepository } from '../repositories/operationsRepository.js';
import type {
  DuplicateCandidate,
  ImageAnalysisResult,
  NgoRecommendation,
  RequestAiAnalysis,
  ResourcePlanRecommendation,
} from '../types/aiAndAnalytics.js';
import type { AuthenticatedContext } from '../types/auth.js';
import type { AssistanceRequest, PriorityLevel } from '../types/operations.js';
import { NotFoundError, ServiceUnavailableError } from '../utils/errors.js';
import {
  geminiClassificationOutputSchema,
  geminiImageAnalysisOutputSchema,
} from '../validators/aiValidators.js';

export interface GeminiTextRequest {
  prompt: string;
  systemInstruction: string;
  jsonMode?: boolean;
}

export interface GeminiImageRequest {
  prompt: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  imageBase64: string;
}

export interface IGeminiTransport {
  readonly modelVersion: string;
  isConfigured(): boolean;
  generateText(req: GeminiTextRequest): Promise<{ text: string; usage?: Record<string, unknown> }>;
  generateFromImage(
    req: GeminiImageRequest
  ): Promise<{ text: string; usage?: Record<string, unknown> }>;
}

export class GoogleGenAiTransport implements IGeminiTransport {
  public readonly modelVersion: string;
  private readonly client: GoogleGenAI | null;

  constructor(config: AppConfig) {
    this.modelVersion = config.GEMINI_MODEL || 'gemini-2.5-flash';
    const hasKey =
      Boolean(config.GEMINI_API_KEY) &&
      !config.GEMINI_API_KEY.includes('your-google-gemini');
    this.client = hasKey ? new GoogleGenAI({ apiKey: config.GEMINI_API_KEY }) : null;
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async generateText(
    req: GeminiTextRequest
  ): Promise<{ text: string; usage?: Record<string, unknown> }> {
    if (!this.client) {
      throw new ServiceUnavailableError('GEMINI_API_KEY is not configured', 'AI_NOT_CONFIGURED');
    }

    const response = await this.client.models.generateContent({
      model: this.modelVersion,
      contents: req.prompt,
      config: {
        systemInstruction: req.systemInstruction,
        ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
        temperature: 0.2,
      },
    });

    const text = response.text ?? '';
    return {
      text,
      usage: response.usageMetadata as unknown as Record<string, unknown> | undefined,
    };
  }

  async generateFromImage(
    req: GeminiImageRequest
  ): Promise<{ text: string; usage?: Record<string, unknown> }> {
    if (!this.client) {
      throw new ServiceUnavailableError('GEMINI_API_KEY is not configured', 'AI_NOT_CONFIGURED');
    }

    const response = await this.client.models.generateContent({
      model: this.modelVersion,
      contents: [
        { text: req.prompt },
        {
          inlineData: {
            mimeType: req.mimeType,
            data: req.imageBase64,
          },
        },
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    return {
      text: response.text ?? '',
      usage: response.usageMetadata as unknown as Record<string, unknown> | undefined,
    };
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function jaccardSimilarity(a: string, b: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const MAX_RETRIES = 2;

export class GeminiAiService {
  constructor(
    private readonly transport: IGeminiTransport,
    private readonly opsRepo: IOperationsRepository,
    private readonly aiRepo: IAiAndAnalyticsRepository
  ) {}

  private async withRetries<T>(
    featureName: string,
    requestId: string | null,
    fn: () => Promise<{ parsed: T; usage?: Record<string, unknown> }>
  ): Promise<T> {
    const start = Date.now();
    let lastErr: unknown;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const result = await fn();
        await this.aiRepo.logAiModelCall({
          featureName,
          modelVersion: this.transport.modelVersion,
          requestId,
          latencyMs: Date.now() - start,
          success: true,
          tokenUsage: result.usage ?? null,
        });
        return result.parsed;
      } catch (err) {
        lastErr = err;
        // Do not retry when API key is simply unconfigured
        if (err instanceof ServiceUnavailableError) break;
      }
    }

    await this.aiRepo.logAiModelCall({
      featureName,
      modelVersion: this.transport.modelVersion,
      requestId,
      latencyMs: Date.now() - start,
      success: false,
      errorCode: lastErr instanceof Error ? lastErr.name : 'AI_FAILURE',
    });

    throw lastErr;
  }

  async classifyRequest(input: {
    requestId?: string;
    text: string;
    languageHint?: string;
  }): Promise<{ analysis: RequestAiAnalysis; duplicates: DuplicateCandidate[] }> {
    const existingReq = input.requestId
      ? await this.opsRepo.findRequestById(input.requestId)
      : null;

    if (input.requestId && !existingReq) {
      throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');
    }

    const duplicates = existingReq
      ? await this.detectPotentialDuplicates(existingReq)
      : [];

    const systemInstruction = `You are a humanitarian disaster-relief triage assistant for Seva Sangam.
Return ONLY valid JSON matching:
{
  "recommendedDisasterType": "FLOOD|EARTHQUAKE|CYCLONE|LANDSLIDE|TSUNAMI|WILDFIRE|DROUGHT|HEATWAVE|SEVERE_STORM|INDUSTRIAL_ACCIDENT|CHEMICAL_INCIDENT|BUILDING_COLLAPSE|MAJOR_FIRE|INFRASTRUCTURE_FAILURE|OTHER",
  "recommendedCategories": ["RESCUE_EVACUATION|MEDICAL_ASSISTANCE|FOOD|DRINKING_WATER|SHELTER|CLOTHING|BLANKETS|SANITATION|MISSING_PERSONS|CHILDREN_ELDERLY|OTHER"],
  "recommendedPriority": "CRITICAL|HIGH|MEDIUM|LOW|UNKNOWN",
  "priorityReasoning": "Clear explanation citing life-safety/urgency evidence",
  "urgencyIndicators": ["string"],
  "extractedAffectedCount": number or null (ONLY if explicitly stated in text, otherwise null),
  "detectedLanguage": "ISO 639-1 code e.g. en, hi",
  "keywords": ["string"],
  "requiredResources": ["string"],
  "confidenceScore": number between 0 and 1
}
Never invent counts. If information is ambiguous, use UNKNOWN.`;

    try {
      const parsed = await this.withRetries(
        'CLASSIFY_REQUEST',
        input.requestId ?? null,
        async () => {
          const raw = await this.transport.generateText({
            systemInstruction,
            prompt: `Language hint: ${input.languageHint ?? 'auto'}\nRequest description:\n${input.text}`,
            jsonMode: true,
          });
          const jsonObj = JSON.parse(raw.text);
          const validated = geminiClassificationOutputSchema.parse(jsonObj);
          return { parsed: validated, usage: raw.usage };
        }
      );

      const saved = input.requestId
        ? await this.aiRepo.saveRequestAiAnalysis({
            requestId: input.requestId,
            modelVersion: this.transport.modelVersion,
            recommendedDisasterType: parsed.recommendedDisasterType,
            recommendedCategories: parsed.recommendedCategories,
            recommendedPriority: parsed.recommendedPriority,
            priorityReasoning: parsed.priorityReasoning,
            urgencyIndicators: parsed.urgencyIndicators,
            extractedAffectedCount: parsed.extractedAffectedCount,
            detectedLanguage: parsed.detectedLanguage,
            keywords: parsed.keywords,
            requiredResources: parsed.requiredResources,
            potentialDuplicateIds: duplicates.map((d) => d.requestId),
            confidenceScore: parsed.confidenceScore,
            rawStructuredOutput: parsed as unknown as Record<string, unknown>,
            fallbackUsed: false,
          })
        : {
            id: 'preview',
            requestId: 'preview',
            modelVersion: this.transport.modelVersion,
            recommendedDisasterType: parsed.recommendedDisasterType,
            recommendedCategories: parsed.recommendedCategories,
            recommendedPriority: parsed.recommendedPriority,
            priorityReasoning: parsed.priorityReasoning,
            urgencyIndicators: parsed.urgencyIndicators,
            extractedAffectedCount: parsed.extractedAffectedCount,
            detectedLanguage: parsed.detectedLanguage,
            keywords: parsed.keywords,
            requiredResources: parsed.requiredResources,
            potentialDuplicateIds: duplicates.map((d) => d.requestId),
            confidenceScore: parsed.confidenceScore,
            rawStructuredOutput: parsed as unknown as Record<string, unknown>,
            humanReviewed: false,
            reviewedBy: null,
            reviewedAt: null,
            analysedAt: new Date().toISOString(),
            fallbackUsed: false,
          };

      return { analysis: saved, duplicates };
    } catch {
      // Safe manual fallback: NEVER block request processing when Gemini is unavailable or invalid
      const fallbackPriority: PriorityLevel = 'UNKNOWN';
      const fallbackReasoning =
        'AI analysis unavailable or returned invalid structured output. Routed to manual human triage.';

      const fallbackAnalysis: RequestAiAnalysis = input.requestId
        ? await this.aiRepo.saveRequestAiAnalysis({
            requestId: input.requestId,
            modelVersion: 'manual-fallback',
            recommendedDisasterType: existingReq?.disasterType ?? null,
            recommendedCategories: existingReq?.categories ?? [],
            recommendedPriority: fallbackPriority,
            priorityReasoning: fallbackReasoning,
            urgencyIndicators: [],
            extractedAffectedCount: null,
            detectedLanguage: input.languageHint ?? null,
            keywords: [],
            requiredResources: [],
            potentialDuplicateIds: duplicates.map((d) => d.requestId),
            confidenceScore: 0,
            rawStructuredOutput: null,
            fallbackUsed: true,
          })
        : {
            id: 'fallback',
            requestId: 'preview',
            modelVersion: 'manual-fallback',
            recommendedDisasterType: null,
            recommendedCategories: [],
            recommendedPriority: fallbackPriority,
            priorityReasoning: fallbackReasoning,
            urgencyIndicators: [],
            extractedAffectedCount: null,
            detectedLanguage: input.languageHint ?? null,
            keywords: [],
            requiredResources: [],
            potentialDuplicateIds: [],
            confidenceScore: 0,
            rawStructuredOutput: null,
            humanReviewed: false,
            reviewedBy: null,
            reviewedAt: null,
            analysedAt: new Date().toISOString(),
            fallbackUsed: true,
          };

      return { analysis: fallbackAnalysis, duplicates };
    }
  }

  async detectPotentialDuplicates(target: AssistanceRequest): Promise<DuplicateCandidate[]> {
    const allRequests = await this.opsRepo.listRequests({});
    const targetTime = new Date(target.createdAt).getTime();
    const candidates: DuplicateCandidate[] = [];

    for (const other of allRequests) {
      if (other.id === target.id) continue;
      if (['CANCELLED', 'REJECTED'].includes(other.status)) continue;

      const hoursApart =
        Math.abs(targetTime - new Date(other.createdAt).getTime()) / (1000 * 60 * 60);
      if (hoursApart > 72) continue;

      const reasons: string[] = [];
      let score = 0;

      if (other.disasterType === target.disasterType) {
        score += 0.2;
        reasons.push(`Same disaster type (${target.disasterType})`);
      }

      const sharedCats = target.categories.filter((c) => other.categories.includes(c));
      if (sharedCats.length > 0) {
        score += 0.25;
        reasons.push(`Overlapping categories: ${sharedCats.join(', ')}`);
      }

      let distanceKm: number | null = null;
      if (
        target.latitude !== null &&
        target.longitude !== null &&
        other.latitude !== null &&
        other.longitude !== null
      ) {
        distanceKm = Number(
          haversineKm(target.latitude, target.longitude, other.latitude, other.longitude).toFixed(2)
        );
        if (distanceKm <= 5) {
          score += 0.35;
          reasons.push(`Close geographic proximity (${distanceKm} km apart)`);
        }
      } else if (
        target.manualLocation.toLowerCase() === other.manualLocation.toLowerCase()
      ) {
        score += 0.25;
        reasons.push('Matching manual location');
      }

      const textSim = jaccardSimilarity(target.description, other.description);
      if (textSim >= 0.25) {
        score += Math.min(0.3, textSim * 0.5);
        reasons.push(`Similar emergency description (${Math.round(textSim * 100)}% keyword overlap)`);
      }

      if (score >= 0.45) {
        candidates.push({
          requestId: other.id,
          referenceCode: other.referenceCode,
          manualLocation: other.manualLocation,
          distanceKm,
          similarityScore: Number(Math.min(1, score).toFixed(2)),
          reasons,
          createdAt: other.createdAt,
        });
      }
    }

    return candidates.sort((a, b) => b.similarityScore - a.similarityScore);
  }

  async recommendNgosForRequest(requestId: string): Promise<{
    requestId: string;
    recommendations: NgoRecommendation[];
  }> {
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    const verifiedNgos = await this.opsRepo.listNgos('VERIFIED');
    const scored: NgoRecommendation[] = [];

    for (const ngo of verifiedNgos) {
      const matchedCategories = req.categories.filter((c) =>
        ngo.assistanceCategories.includes(c)
      );
      const locationLower = req.manualLocation.toLowerCase();
      const matchedRegions = ngo.operationalRegions.filter(
        (region) =>
          locationLower.includes(region.toLowerCase()) ||
          region.toLowerCase() === 'all'
      );

      const assignments = await this.opsRepo.listAssignmentsForNgo(ngo.id);
      const activeWorkload = assignments.filter((a) => a.isActive && !a.completedAt).length;

      let score = 0;
      const reasonParts: string[] = [];

      if (matchedCategories.length > 0) {
        score += (matchedCategories.length / req.categories.length) * 50;
        reasonParts.push(`Matches ${matchedCategories.length}/${req.categories.length} requested capabilities`);
      }
      if (matchedRegions.length > 0) {
        score += 35;
        reasonParts.push(`Covers region (${matchedRegions.join(', ')})`);
      }
      const workloadScore = Math.max(0, 15 - activeWorkload * 3);
      score += workloadScore;
      reasonParts.push(`${activeWorkload} active assignment(s)`);

      scored.push({
        ngoId: ngo.id,
        organisationName: ngo.organisationName,
        score: Math.round(score),
        matchedCategories,
        matchedRegions,
        activeWorkload,
        reasoning: reasonParts.join('; '),
        requiresHumanApproval: true,
      });
    }

    return {
      requestId,
      recommendations: scored.sort((a, b) => b.score - a.score),
    };
  }

  async translateOrAssist(input: {
    text: string;
    targetLanguage: string;
    mode: 'TRANSLATE' | 'SUMMARISE' | 'FORM_ASSISTANCE' | 'PLATFORM_GUIDANCE';
  }): Promise<{
    outputText: string;
    targetLanguage: string;
    mode: string;
    modelVersion: string;
    fallbackUsed: boolean;
  }> {
    const modePromptMap: Record<typeof input.mode, string> = {
      TRANSLATE: `Translate the following disaster-relief text accurately into ${input.targetLanguage}. Preserve numbers, places, and urgent medical details.`,
      SUMMARISE: `Summarise the following disaster relief details concisely in ${input.targetLanguage} for emergency responders.`,
      FORM_ASSISTANCE: `Help a non-technical disaster victim draft a clear emergency request in ${input.targetLanguage} based on their message.`,
      PLATFORM_GUIDANCE: `Provide clear guidance in ${input.targetLanguage} on how to submit or track a request on Seva Sangam.`,
    };

    try {
      const text = await this.withRetries('MULTILINGUAL_ASSISTANT', null, async () => {
        const res = await this.transport.generateText({
          systemInstruction: modePromptMap[input.mode],
          prompt: input.text,
          jsonMode: false,
        });
        if (!res.text.trim()) throw new Error('Empty AI translation response');
        return { parsed: res.text.trim(), usage: res.usage };
      });

      return {
        outputText: text,
        targetLanguage: input.targetLanguage,
        mode: input.mode,
        modelVersion: this.transport.modelVersion,
        fallbackUsed: false,
      };
    } catch {
      return {
        outputText: input.text,
        targetLanguage: input.targetLanguage,
        mode: input.mode,
        modelVersion: 'manual-fallback',
        fallbackUsed: true,
      };
    }
  }

  async recommendResourcePlan(regionFilter?: string): Promise<ResourcePlanRecommendation> {
    const requests = await this.opsRepo.listRequests({
      regionQuery: regionFilter,
    });
    const openRequests = requests.filter((r) =>
      ['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)
    );

    const grouped = new Map<
      string,
      { region: string; category: string; people: number; highestPriority: PriorityLevel }
    >();

    const priorityRank: Record<PriorityLevel, number> = {
      CRITICAL: 5,
      HIGH: 4,
      MEDIUM: 3,
      LOW: 2,
      UNKNOWN: 1,
    };

    for (const r of openRequests) {
      for (const cat of r.categories) {
        const key = `${r.manualLocation}::${cat}`;
        const existing = grouped.get(key);
        if (!existing) {
          grouped.set(key, {
            region: r.manualLocation,
            category: cat,
            people: r.affectedPeopleCount,
            highestPriority: r.priority,
          });
        } else {
          existing.people += r.affectedPeopleCount;
          if (priorityRank[r.priority] > priorityRank[existing.highestPriority]) {
            existing.highestPriority = r.priority;
          }
        }
      }
    }

    const allocations = Array.from(grouped.values())
      .sort((a, b) => priorityRank[b.highestPriority] - priorityRank[a.highestPriority])
      .map((item) => ({
        region: item.region,
        category: item.category,
        recommendedQuantity: Math.max(item.people * 2, 10),
        priority: item.highestPriority,
        rationale: `${item.people} affected individual(s) across active requests in ${item.region}`,
      }));

    return {
      allocations,
      summary:
        allocations.length > 0
          ? `Prepared ${allocations.length} allocation recommendation(s) across ${openRequests.length} active request(s). Human coordinator approval required before dispatch.`
          : 'No open demand currently requires resource allocation.',
      requiresHumanApproval: true,
      modelVersion: this.transport.isConfigured() ? this.transport.modelVersion : 'deterministic-planner',
      generatedAt: new Date().toISOString(),
    };
  }

  async analyseDisasterImage(input: {
    requestId?: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    imageBase64: string;
    contextNote?: string;
  }): Promise<ImageAnalysisResult> {
    const prompt = `Analyse this disaster scene image and return ONLY JSON:
{
  "visibleDamageCategories": ["string"],
  "floodEvidenceDetected": boolean,
  "fireEvidenceDetected": boolean,
  "structuralCollapseDetected": boolean,
  "suggestedAssistanceCategories": ["RESCUE_EVACUATION|MEDICAL_ASSISTANCE|FOOD|DRINKING_WATER|SHELTER|CLOTHING|BLANKETS|SANITATION|MISSING_PERSONS|CHILDREN_ELDERLY|OTHER"],
  "confidenceScore": number between 0 and 1,
  "summary": "Brief objective observation"
}
Context note: ${input.contextNote ?? 'None'}`;

    try {
      const parsed = await this.withRetries(
        'IMAGE_ANALYSIS',
        input.requestId ?? null,
        async () => {
          const res = await this.transport.generateFromImage({
            prompt,
            mimeType: input.mimeType,
            imageBase64: input.imageBase64,
          });
          const validated = geminiImageAnalysisOutputSchema.parse(JSON.parse(res.text));
          return { parsed: validated, usage: res.usage };
        }
      );

      return {
        ...parsed,
        isUnverifiedSupportingInfo: true,
        disclaimer:
          'AI image observations are unverified supporting information and must be confirmed by human responders.',
        modelVersion: this.transport.modelVersion,
        analysedAt: new Date().toISOString(),
      };
    } catch {
      return {
        visibleDamageCategories: [],
        floodEvidenceDetected: false,
        fireEvidenceDetected: false,
        structuralCollapseDetected: false,
        suggestedAssistanceCategories: ['OTHER'],
        confidenceScore: 0,
        summary: 'Automated image analysis unavailable; manual visual inspection required.',
        isUnverifiedSupportingInfo: true,
        disclaimer:
          'AI image observations are unverified supporting information and must be confirmed by human responders.',
        modelVersion: 'manual-fallback',
        analysedAt: new Date().toISOString(),
      };
    }
  }

  async submitHumanReview(
    actor: AuthenticatedContext,
    requestId: string,
    approvedPriority: PriorityLevel
  ): Promise<RequestAiAnalysis> {
    return this.aiRepo.markAiAnalysisReviewed(requestId, actor.userId, approvedPriority);
  }

  async getAnalysisForRequest(requestId: string): Promise<{
    analysis: RequestAiAnalysis | null;
    duplicates: DuplicateCandidate[];
  }> {
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Request not found', 'REQUEST_NOT_FOUND');

    const [analysis, duplicates] = await Promise.all([
      this.aiRepo.getRequestAiAnalysis(requestId),
      this.detectPotentialDuplicates(req),
    ]);
    return { analysis, duplicates };
  }

  async listModelLogs(limit = 50) {
    return this.aiRepo.listAiModelLogs(limit);
  }
}
