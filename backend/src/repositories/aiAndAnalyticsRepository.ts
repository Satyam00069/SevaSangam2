import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminAnalyticsOverview,
  AiModelLog,
  DisasterEvent,
  DisasterRegionBoundary,
  NotificationPreference,
  ReliefCentre,
  RequestAiAnalysis,
} from '../types/aiAndAnalytics.js';
import type { AssistanceCategory, DisasterType, PriorityLevel } from '../types/operations.js';
import { NotFoundError } from '../utils/errors.js';
import type { IAuthRepository } from './authRepository.js';
import type { IOperationsRepository } from './operationsRepository.js';

export interface SaveAiAnalysisInput {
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
  fallbackUsed?: boolean;
}

export interface CreateDisasterInput {
  title: string;
  disasterType: DisasterType;
  description?: string | null;
  severity: PriorityLevel;
  country: string;
  stateRegion: string;
  epicenterLat?: number | null;
  epicenterLng?: number | null;
  radiusKm?: number | null;
  boundaryPolygon?: Array<[number, number]>;
  createdBy: string;
}

export interface IAiAndAnalyticsRepository {
  saveRequestAiAnalysis(input: SaveAiAnalysisInput): Promise<RequestAiAnalysis>;
  getRequestAiAnalysis(requestId: string): Promise<RequestAiAnalysis | null>;
  markAiAnalysisReviewed(
    requestId: string,
    reviewerId: string,
    approvedPriority: PriorityLevel
  ): Promise<RequestAiAnalysis>;

  logAiModelCall(input: {
    featureName: string;
    modelVersion: string;
    requestId?: string | null;
    latencyMs: number;
    success: boolean;
    errorCode?: string | null;
    tokenUsage?: Record<string, unknown> | null;
  }): Promise<AiModelLog>;
  listAiModelLogs(limit?: number): Promise<AiModelLog[]>;

  createDisaster(input: CreateDisasterInput): Promise<DisasterEvent>;
  listDisasters(activeOnly?: boolean): Promise<DisasterEvent[]>;
  listDisasterBoundaries(): Promise<DisasterRegionBoundary[]>;
  listReliefCentres(publishedOnly?: boolean): Promise<ReliefCentre[]>;

  getNotificationPreferences(userId: string): Promise<NotificationPreference>;
  upsertNotificationPreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreference, 'userId' | 'updatedAt'>>
  ): Promise<NotificationPreference>;

  getAdminAnalyticsOverview(): Promise<AdminAnalyticsOverview>;
}

export class SupabaseAiAndAnalyticsRepository implements IAiAndAnalyticsRepository {
  constructor(private readonly admin: SupabaseClient) {}

  async saveRequestAiAnalysis(input: SaveAiAnalysisInput): Promise<RequestAiAnalysis> {
    const { data, error } = await this.admin
      .from('request_ai_analysis')
      .upsert(
        {
          request_id: input.requestId,
          model_version: input.modelVersion,
          recommended_disaster_type: input.recommendedDisasterType,
          recommended_categories: input.recommendedCategories,
          recommended_priority: input.recommendedPriority,
          priority_reasoning: input.priorityReasoning,
          urgency_indicators: input.urgencyIndicators,
          extracted_affected_count: input.extractedAffectedCount,
          detected_language: input.detectedLanguage,
          keywords: input.keywords,
          required_resources: input.requiredResources,
          potential_duplicate_ids: input.potentialDuplicateIds,
          confidence_score: input.confidenceScore,
          raw_structured_output: input.rawStructuredOutput,
          analysed_at: new Date().toISOString(),
        },
        { onConflict: 'request_id' }
      )
      .select('*')
      .single();

    if (error) throw new Error(`Supabase saveRequestAiAnalysis failed: ${error.message}`);

    return {
      id: String(data.id),
      requestId: String(data.request_id),
      modelVersion: String(data.model_version),
      recommendedDisasterType: (data.recommended_disaster_type as DisasterType) ?? null,
      recommendedCategories: (data.recommended_categories as AssistanceCategory[]) ?? [],
      recommendedPriority: data.recommended_priority as PriorityLevel,
      priorityReasoning: data.priority_reasoning ? String(data.priority_reasoning) : null,
      urgencyIndicators: Array.isArray(data.urgency_indicators)
        ? data.urgency_indicators.map(String)
        : [],
      extractedAffectedCount:
        data.extracted_affected_count !== null ? Number(data.extracted_affected_count) : null,
      detectedLanguage: data.detected_language ? String(data.detected_language) : null,
      keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
      requiredResources: Array.isArray(data.required_resources)
        ? data.required_resources.map(String)
        : [],
      potentialDuplicateIds: Array.isArray(data.potential_duplicate_ids)
        ? data.potential_duplicate_ids.map(String)
        : [],
      confidenceScore:
        data.confidence_score !== null ? Number(data.confidence_score) : null,
      rawStructuredOutput: (data.raw_structured_output as Record<string, unknown>) ?? null,
      humanReviewed: Boolean(data.human_reviewed),
      reviewedBy: data.reviewed_by ? String(data.reviewed_by) : null,
      reviewedAt: data.reviewed_at ? String(data.reviewed_at) : null,
      analysedAt: String(data.analysed_at),
      fallbackUsed: input.fallbackUsed,
    };
  }

  async getRequestAiAnalysis(requestId: string): Promise<RequestAiAnalysis | null> {
    const { data, error } = await this.admin
      .from('request_ai_analysis')
      .select('*')
      .eq('request_id', requestId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getRequestAiAnalysis failed: ${error.message}`);
    if (!data) return null;

    return {
      id: String(data.id),
      requestId: String(data.request_id),
      modelVersion: String(data.model_version),
      recommendedDisasterType: (data.recommended_disaster_type as DisasterType) ?? null,
      recommendedCategories: (data.recommended_categories as AssistanceCategory[]) ?? [],
      recommendedPriority: data.recommended_priority as PriorityLevel,
      priorityReasoning: data.priority_reasoning ? String(data.priority_reasoning) : null,
      urgencyIndicators: Array.isArray(data.urgency_indicators)
        ? data.urgency_indicators.map(String)
        : [],
      extractedAffectedCount:
        data.extracted_affected_count !== null ? Number(data.extracted_affected_count) : null,
      detectedLanguage: data.detected_language ? String(data.detected_language) : null,
      keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
      requiredResources: Array.isArray(data.required_resources)
        ? data.required_resources.map(String)
        : [],
      potentialDuplicateIds: Array.isArray(data.potential_duplicate_ids)
        ? data.potential_duplicate_ids.map(String)
        : [],
      confidenceScore:
        data.confidence_score !== null ? Number(data.confidence_score) : null,
      rawStructuredOutput: (data.raw_structured_output as Record<string, unknown>) ?? null,
      humanReviewed: Boolean(data.human_reviewed),
      reviewedBy: data.reviewed_by ? String(data.reviewed_by) : null,
      reviewedAt: data.reviewed_at ? String(data.reviewed_at) : null,
      analysedAt: String(data.analysed_at),
    };
  }

  async markAiAnalysisReviewed(
    requestId: string,
    reviewerId: string,
    approvedPriority: PriorityLevel
  ): Promise<RequestAiAnalysis> {
    await this.admin
      .from('assistance_requests')
      .update({ priority: approvedPriority })
      .eq('id', requestId);

    const { data, error } = await this.admin
      .from('request_ai_analysis')
      .update({
        recommended_priority: approvedPriority,
        human_reviewed: true,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('request_id', requestId)
      .select('*')
      .maybeSingle();

    if (error) throw new Error(`Supabase markAiAnalysisReviewed failed: ${error.message}`);
    if (!data) {
      return this.saveRequestAiAnalysis({
        requestId,
        modelVersion: 'human-review',
        recommendedDisasterType: null,
        recommendedCategories: [],
        recommendedPriority: approvedPriority,
        priorityReasoning: 'Manually reviewed and assigned priority by human coordinator',
        urgencyIndicators: [],
        extractedAffectedCount: null,
        detectedLanguage: null,
        keywords: [],
        requiredResources: [],
        potentialDuplicateIds: [],
        confidenceScore: 1,
        rawStructuredOutput: null,
      });
    }

    return (await this.getRequestAiAnalysis(requestId))!;
  }

  async logAiModelCall(input: {
    featureName: string;
    modelVersion: string;
    requestId?: string | null;
    latencyMs: number;
    success: boolean;
    errorCode?: string | null;
    tokenUsage?: Record<string, unknown> | null;
  }): Promise<AiModelLog> {
    const { data, error } = await this.admin
      .from('ai_model_logs')
      .insert({
        feature_name: input.featureName,
        model_version: input.modelVersion,
        request_id: input.requestId ?? null,
        latency_ms: input.latencyMs,
        success: input.success,
        error_code: input.errorCode ?? null,
        token_usage: input.tokenUsage ?? null,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase logAiModelCall failed: ${error.message}`);
    return {
      id: String(data.id),
      featureName: String(data.feature_name),
      modelVersion: String(data.model_version),
      requestId: data.request_id ? String(data.request_id) : null,
      latencyMs: Number(data.latency_ms ?? 0),
      success: Boolean(data.success),
      errorCode: data.error_code ? String(data.error_code) : null,
      tokenUsage: (data.token_usage as Record<string, unknown>) ?? null,
      createdAt: String(data.created_at),
    };
  }

  async listAiModelLogs(limit = 50): Promise<AiModelLog[]> {
    const { data, error } = await this.admin
      .from('ai_model_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase listAiModelLogs failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      featureName: String(row.feature_name),
      modelVersion: String(row.model_version),
      requestId: row.request_id ? String(row.request_id) : null,
      latencyMs: Number(row.latency_ms ?? 0),
      success: Boolean(row.success),
      errorCode: row.error_code ? String(row.error_code) : null,
      tokenUsage: (row.token_usage as Record<string, unknown>) ?? null,
      createdAt: String(row.created_at),
    }));
  }

  async createDisaster(input: CreateDisasterInput): Promise<DisasterEvent> {
    const epicenter =
      input.epicenterLat !== null &&
      input.epicenterLat !== undefined &&
      input.epicenterLng !== null &&
      input.epicenterLng !== undefined
        ? `POINT(${input.epicenterLng} ${input.epicenterLat})`
        : null;

    const { data, error } = await this.admin
      .from('disasters')
      .insert({
        title: input.title,
        disaster_type: input.disasterType,
        description: input.description ?? null,
        severity: input.severity,
        country: input.country,
        state_region: input.stateRegion,
        epicenter,
        created_by: input.createdBy,
        is_active: true,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createDisaster failed: ${error.message}`);

    return {
      id: String(data.id),
      title: String(data.title),
      disasterType: data.disaster_type as DisasterType,
      description: data.description ? String(data.description) : null,
      severity: data.severity as PriorityLevel,
      country: String(data.country),
      stateRegion: String(data.state_region),
      isActive: Boolean(data.is_active),
      startedAt: String(data.started_at),
      endedAt: data.ended_at ? String(data.ended_at) : null,
      epicenterLat: input.epicenterLat ?? null,
      epicenterLng: input.epicenterLng ?? null,
      radiusKm: input.radiusKm ?? null,
      createdBy: data.created_by ? String(data.created_by) : null,
      createdAt: String(data.created_at),
    };
  }

  async listDisasters(activeOnly = true): Promise<DisasterEvent[]> {
    let query = this.admin.from('disasters').select('*').order('started_at', { ascending: false });
    if (activeOnly) query = query.eq('is_active', true);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listDisasters failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      disasterType: row.disaster_type as DisasterType,
      description: row.description ? String(row.description) : null,
      severity: row.severity as PriorityLevel,
      country: String(row.country),
      stateRegion: String(row.state_region),
      isActive: Boolean(row.is_active),
      startedAt: String(row.started_at),
      endedAt: row.ended_at ? String(row.ended_at) : null,
      epicenterLat: null,
      epicenterLng: null,
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: String(row.created_at),
    }));
  }

  async listDisasterBoundaries(): Promise<DisasterRegionBoundary[]> {
    return [];
  }

  async listReliefCentres(publishedOnly = true): Promise<ReliefCentre[]> {
    let query = this.admin.from('relief_centres').select('*');
    if (publishedOnly) query = query.eq('is_published', true);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listReliefCentres failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      centreType: row.centre_type,
      managedByNgoId: row.managed_by_ngo_id ? String(row.managed_by_ngo_id) : null,
      address: String(row.address),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      capacity: Number(row.capacity),
      currentOccupancy: Number(row.current_occupancy),
      facilities: Array.isArray(row.facilities) ? row.facilities.map(String) : [],
      operationalStatus: row.operational_status,
      isPublished: Boolean(row.is_published),
    }));
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreference> {
    const { data } = await this.admin
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!data) {
      return {
        userId,
        inAppEnabled: true,
        smsEnabled: false,
        emailEnabled: false,
        whatsappEnabled: false,
        criticalAlertsOnly: false,
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      userId: String(data.user_id),
      inAppEnabled: Boolean(data.in_app_enabled),
      smsEnabled: Boolean(data.sms_enabled),
      emailEnabled: Boolean(data.email_enabled),
      whatsappEnabled: Boolean(data.whatsapp_enabled),
      criticalAlertsOnly: Boolean(data.critical_alerts_only),
      updatedAt: String(data.updated_at),
    };
  }

  async upsertNotificationPreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreference, 'userId' | 'updatedAt'>>
  ): Promise<NotificationPreference> {
    const current = await this.getNotificationPreferences(userId);
    const next = {
      user_id: userId,
      in_app_enabled: patch.inAppEnabled ?? current.inAppEnabled,
      sms_enabled: patch.smsEnabled ?? current.smsEnabled,
      email_enabled: patch.emailEnabled ?? current.emailEnabled,
      whatsapp_enabled: patch.whatsappEnabled ?? current.whatsappEnabled,
      critical_alerts_only: patch.criticalAlertsOnly ?? current.criticalAlertsOnly,
    };

    const { data, error } = await this.admin
      .from('notification_preferences')
      .upsert(next, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase upsertNotificationPreferences failed: ${error.message}`);

    return {
      userId: String(data.user_id),
      inAppEnabled: Boolean(data.in_app_enabled),
      smsEnabled: Boolean(data.sms_enabled),
      emailEnabled: Boolean(data.email_enabled),
      whatsappEnabled: Boolean(data.whatsapp_enabled),
      criticalAlertsOnly: Boolean(data.critical_alerts_only),
      updatedAt: String(data.updated_at),
    };
  }

  async getAdminAnalyticsOverview(): Promise<AdminAnalyticsOverview> {
    const [disastersRes, reqsRes, ngosRes, volsRes, resRes] = await Promise.all([
      this.admin.from('disasters').select('id', { count: 'exact', head: true }).eq('is_active', true),
      this.admin
        .from('assistance_requests')
        .select('id, reference_code, status, priority, manual_location, updated_at')
        .order('updated_at', { ascending: false }),
      this.admin.from('ngos').select('id, verification_status'),
      this.admin.from('volunteers').select('id', { count: 'exact', head: true }),
      this.admin.from('resources').select('available_quantity, reorder_threshold'),
    ]);

    const reqRows = reqsRes.data ?? [];
    const ngoRows = ngosRes.data ?? [];
    const resourceRows = resRes.data ?? [];

    const regionCounts = new Map<string, number>();
    for (const r of reqRows) {
      const region = String(r.manual_location || 'Unknown');
      regionCounts.set(region, (regionCounts.get(region) ?? 0) + 1);
    }

    return {
      activeDisasters: disastersRes.count ?? 0,
      totalRequests: reqRows.length,
      criticalRequests: reqRows.filter((r) => r.priority === 'CRITICAL').length,
      verifiedNgos: ngoRows.filter((n) => n.verification_status === 'VERIFIED').length,
      activeVolunteers: volsRes.count ?? 0,
      pendingVerifications: ngoRows.filter((n) =>
        ['PENDING', 'UNDER_REVIEW'].includes(String(n.verification_status))
      ).length,
      resourceShortages: resourceRows.filter(
        (res) => Number(res.available_quantity ?? 0) <= Number(res.reorder_threshold ?? 0)
      ).length,
      responseStatistics: {
        pendingCount: reqRows.filter((r) =>
          ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(String(r.status))
        ).length,
        acceptedOrInProgressCount: reqRows.filter((r) =>
          ['ACCEPTED', 'IN_PROGRESS'].includes(String(r.status))
        ).length,
        resolvedOrCompletedCount: reqRows.filter((r) =>
          ['RESOLVED', 'COMPLETED'].includes(String(r.status))
        ).length,
        averageAcceptanceMinutes: null,
      },
      geographicDistribution: Array.from(regionCounts.entries()).map(([region, count]) => ({
        region,
        count,
      })),
      recentActivity: reqRows.slice(0, 8).map((r) => ({
        requestId: String(r.id),
        referenceCode: String(r.reference_code),
        status: String(r.status),
        manualLocation: String(r.manual_location),
        updatedAt: String(r.updated_at),
      })),
    };
  }
}

export class InMemoryAiAndAnalyticsRepository implements IAiAndAnalyticsRepository {
  private analyses = new Map<string, RequestAiAnalysis>();
  private modelLogs: AiModelLog[] = [];
  private disasters: DisasterEvent[] = [];
  private boundaries: DisasterRegionBoundary[] = [];
  private reliefCentres: ReliefCentre[] = [];
  private preferences = new Map<string, NotificationPreference>();

  constructor(
    private readonly opsRepo: IOperationsRepository,
    private readonly authRepo: IAuthRepository
  ) {}

  public seedReliefCentre(centre: ReliefCentre): void {
    this.reliefCentres.push(centre);
  }

  async saveRequestAiAnalysis(input: SaveAiAnalysisInput): Promise<RequestAiAnalysis> {
    const existing = this.analyses.get(input.requestId);
    const entry: RequestAiAnalysis = {
      id: existing?.id ?? crypto.randomUUID(),
      requestId: input.requestId,
      modelVersion: input.modelVersion,
      recommendedDisasterType: input.recommendedDisasterType,
      recommendedCategories: [...input.recommendedCategories],
      recommendedPriority: input.recommendedPriority,
      priorityReasoning: input.priorityReasoning,
      urgencyIndicators: [...input.urgencyIndicators],
      extractedAffectedCount: input.extractedAffectedCount,
      detectedLanguage: input.detectedLanguage,
      keywords: [...input.keywords],
      requiredResources: [...input.requiredResources],
      potentialDuplicateIds: [...input.potentialDuplicateIds],
      confidenceScore: input.confidenceScore,
      rawStructuredOutput: input.rawStructuredOutput,
      humanReviewed: existing?.humanReviewed ?? false,
      reviewedBy: existing?.reviewedBy ?? null,
      reviewedAt: existing?.reviewedAt ?? null,
      analysedAt: new Date().toISOString(),
      fallbackUsed: input.fallbackUsed,
    };
    this.analyses.set(input.requestId, entry);
    return { ...entry };
  }

  async getRequestAiAnalysis(requestId: string): Promise<RequestAiAnalysis | null> {
    const found = this.analyses.get(requestId);
    return found ? { ...found } : null;
  }

  async markAiAnalysisReviewed(
    requestId: string,
    reviewerId: string,
    approvedPriority: PriorityLevel
  ): Promise<RequestAiAnalysis> {
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Request not found', 'REQUEST_NOT_FOUND');

    // Update priority on request through human review
    (req as { priority: PriorityLevel }).priority = approvedPriority;
    const existing = this.analyses.get(requestId);
    const now = new Date().toISOString();

    if (!existing) {
      const created = await this.saveRequestAiAnalysis({
        requestId,
        modelVersion: 'human-review',
        recommendedDisasterType: req.disasterType,
        recommendedCategories: req.categories,
        recommendedPriority: approvedPriority,
        priorityReasoning: 'Manually prioritized by authorized human reviewer',
        urgencyIndicators: [],
        extractedAffectedCount: req.affectedPeopleCount,
        detectedLanguage: null,
        keywords: [],
        requiredResources: [],
        potentialDuplicateIds: [],
        confidenceScore: 1,
        rawStructuredOutput: null,
      });
      created.humanReviewed = true;
      created.reviewedBy = reviewerId;
      created.reviewedAt = now;
      this.analyses.set(requestId, created);
      return { ...created };
    }

    const updated: RequestAiAnalysis = {
      ...existing,
      recommendedPriority: approvedPriority,
      humanReviewed: true,
      reviewedBy: reviewerId,
      reviewedAt: now,
    };
    this.analyses.set(requestId, updated);
    return { ...updated };
  }

  async logAiModelCall(input: {
    featureName: string;
    modelVersion: string;
    requestId?: string | null;
    latencyMs: number;
    success: boolean;
    errorCode?: string | null;
    tokenUsage?: Record<string, unknown> | null;
  }): Promise<AiModelLog> {
    const entry: AiModelLog = {
      id: crypto.randomUUID(),
      featureName: input.featureName,
      modelVersion: input.modelVersion,
      requestId: input.requestId ?? null,
      latencyMs: input.latencyMs,
      success: input.success,
      errorCode: input.errorCode ?? null,
      tokenUsage: input.tokenUsage ?? null,
      createdAt: new Date().toISOString(),
    };
    this.modelLogs.unshift(entry);
    return { ...entry };
  }

  async listAiModelLogs(limit = 50): Promise<AiModelLog[]> {
    return this.modelLogs.slice(0, limit).map((l) => ({ ...l }));
  }

  async createDisaster(input: CreateDisasterInput): Promise<DisasterEvent> {
    const now = new Date().toISOString();
    const event: DisasterEvent = {
      id: crypto.randomUUID(),
      title: input.title,
      disasterType: input.disasterType,
      description: input.description ?? null,
      severity: input.severity,
      country: input.country,
      stateRegion: input.stateRegion,
      isActive: true,
      startedAt: now,
      endedAt: null,
      epicenterLat: input.epicenterLat ?? null,
      epicenterLng: input.epicenterLng ?? null,
      radiusKm: input.radiusKm ?? 25,
      createdBy: input.createdBy,
      createdAt: now,
    };
    this.disasters.unshift(event);

    if (input.boundaryPolygon && input.boundaryPolygon.length >= 3) {
      this.boundaries.push({
        id: crypto.randomUUID(),
        disasterId: event.id,
        regionName: input.stateRegion,
        alertLevel: input.severity,
        coordinates: input.boundaryPolygon,
      });
    }

    return { ...event };
  }

  async listDisasters(activeOnly = true): Promise<DisasterEvent[]> {
    const list = activeOnly ? this.disasters.filter((d) => d.isActive) : this.disasters;
    return list.map((d) => ({ ...d }));
  }

  async listDisasterBoundaries(): Promise<DisasterRegionBoundary[]> {
    return this.boundaries.map((b) => ({ ...b }));
  }

  async listReliefCentres(publishedOnly = true): Promise<ReliefCentre[]> {
    const list = publishedOnly
      ? this.reliefCentres.filter((c) => c.isPublished)
      : this.reliefCentres;
    return list.map((c) => ({ ...c }));
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreference> {
    const found = this.preferences.get(userId);
    if (found) return { ...found };
    return {
      userId,
      inAppEnabled: true,
      smsEnabled: false,
      emailEnabled: false,
      whatsappEnabled: false,
      criticalAlertsOnly: false,
      updatedAt: new Date().toISOString(),
    };
  }

  async upsertNotificationPreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreference, 'userId' | 'updatedAt'>>
  ): Promise<NotificationPreference> {
    const current = await this.getNotificationPreferences(userId);
    const updated: NotificationPreference = {
      ...current,
      ...patch,
      userId,
      updatedAt: new Date().toISOString(),
    };
    this.preferences.set(userId, updated);
    return { ...updated };
  }

  async getAdminAnalyticsOverview(): Promise<AdminAnalyticsOverview> {
    const [requests, ngos, volunteers, disasters] = await Promise.all([
      this.opsRepo.listRequests({}),
      this.opsRepo.listNgos(),
      this.authRepo.listProfiles({ role: 'VOLUNTEER' }),
      this.listDisasters(true),
    ]);

    const regionCounts = new Map<string, number>();
    for (const r of requests) {
      regionCounts.set(r.manualLocation, (regionCounts.get(r.manualLocation) ?? 0) + 1);
    }

    return {
      activeDisasters: disasters.length,
      totalRequests: requests.length,
      criticalRequests: requests.filter((r) => r.priority === 'CRITICAL').length,
      verifiedNgos: ngos.filter((n) => n.verificationStatus === 'VERIFIED').length,
      activeVolunteers: volunteers.filter((v) => v.isActive).length,
      pendingVerifications: ngos.filter((n) =>
        ['PENDING', 'UNDER_REVIEW'].includes(n.verificationStatus)
      ).length,
      resourceShortages: 0,
      responseStatistics: {
        pendingCount: requests.filter((r) =>
          ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(r.status)
        ).length,
        acceptedOrInProgressCount: requests.filter((r) =>
          ['ACCEPTED', 'IN_PROGRESS'].includes(r.status)
        ).length,
        resolvedOrCompletedCount: requests.filter((r) =>
          ['RESOLVED', 'COMPLETED'].includes(r.status)
        ).length,
        averageAcceptanceMinutes: null,
      },
      geographicDistribution: Array.from(regionCounts.entries()).map(([region, count]) => ({
        region,
        count,
      })),
      recentActivity: requests.slice(0, 8).map((r) => ({
        requestId: r.id,
        referenceCode: r.referenceCode,
        status: r.status,
        manualLocation: r.manualLocation,
        updatedAt: r.updatedAt,
      })),
    };
  }
}
