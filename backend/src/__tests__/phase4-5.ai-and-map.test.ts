import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { InMemoryAiAndAnalyticsRepository } from '../repositories/aiAndAnalyticsRepository.js';
import { InMemoryAuthRepository } from '../repositories/authRepository.js';
import { InMemoryOperationsRepository } from '../repositories/operationsRepository.js';
import type {
  GeminiImageRequest,
  GeminiTextRequest,
  IGeminiTransport,
} from '../services/geminiService.js';
import { DevelopmentOtpService } from '../services/otpService.js';

class MockGeminiTransport implements IGeminiTransport {
  public readonly modelVersion = 'gemini-2.5-flash-test';
  public mode: 'valid' | 'invalid_json' | 'schema_mismatch' | 'api_error' = 'valid';
  public callCount = 0;

  isConfigured(): boolean {
    return this.mode !== 'api_error';
  }

  async generateText(req: GeminiTextRequest) {
    this.callCount += 1;

    if (this.mode === 'api_error') {
      throw new Error('Upstream Gemini API timeout');
    }

    if (this.mode === 'invalid_json') {
      return { text: 'not-valid-json{{{', usage: {} };
    }

    if (this.mode === 'schema_mismatch') {
      return { text: JSON.stringify({ wrongField: 123 }), usage: {} };
    }

    if (!req.jsonMode) {
      return {
        text: 'कृपया शांत रहें, राहत दल रास्ते में है।',
        usage: { totalTokens: 42 },
      };
    }

    return {
      text: JSON.stringify({
        recommendedDisasterType: 'FLOOD',
        recommendedCategories: ['RESCUE_EVACUATION', 'MEDICAL_ASSISTANCE'],
        recommendedPriority: 'CRITICAL',
        priorityReasoning: 'Pregnant woman and elderly trapped on rooftop in rising floodwaters.',
        urgencyIndicators: ['rising floodwaters', 'trapped on rooftop', 'medical emergency'],
        extractedAffectedCount: null,
        detectedLanguage: 'en',
        keywords: ['flood', 'rooftop', 'medical'],
        requiredResources: ['rescue boat', 'medical kit'],
        confidenceScore: 0.92,
      }),
      usage: { totalTokens: 120 },
    };
  }

  async generateFromImage(_req: GeminiImageRequest) {
    if (this.mode === 'api_error') {
      throw new Error('Vision API failed');
    }
    return {
      text: JSON.stringify({
        visibleDamageCategories: ['submerged road', 'flooded ground floor'],
        floodEvidenceDetected: true,
        fireEvidenceDetected: false,
        structuralCollapseDetected: false,
        suggestedAssistanceCategories: ['RESCUE_EVACUATION', 'DRINKING_WATER'],
        confidenceScore: 0.87,
        summary: 'Water level appears waist-deep around residential structures.',
      }),
      usage: { totalTokens: 90 },
    };
  }
}

const TEST_BOOTSTRAP_SECRET = 'test-master-admin-bootstrap-secret-2026';

describe('Phase 4 & 5 Acceptance Tests: Gemini AI, Duplicate Detection, Map Privacy & Analytics', () => {
  let transport: MockGeminiTransport;
  let app: ReturnType<typeof createApp>['app'];
  let deps: ReturnType<typeof createApp>['deps'];
  let aiRepo: InMemoryAiAndAnalyticsRepository;

  beforeEach(() => {
    const config = loadConfig({
      NODE_ENV: 'test',
      OTP_PROVIDER_MODE: 'development',
      DEV_OTP_TEST_CODE: '135790',
      BACKEND_JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
      MASTER_ADMIN_NAME: 'Root Admin',
      MASTER_ADMIN_EMAIL: 'master@sevasangam.org',
      MASTER_ADMIN_BOOTSTRAP_SECRET: TEST_BOOTSTRAP_SECRET,
    });

    const repo = new InMemoryAuthRepository();
    const opsRepo = new InMemoryOperationsRepository();
    aiRepo = new InMemoryAiAndAnalyticsRepository(opsRepo, repo);
    transport = new MockGeminiTransport();
    const otpService = new DevelopmentOtpService(config);

    const created = createApp(config, {
      repo,
      opsRepo,
      aiRepo,
      geminiTransport: transport,
      otpService,
    });
    app = created.app;
    deps = created.deps;
  });

  async function setupMasterAdminAndCitizen() {
    await deps.masterAdminService.bootstrapMasterAdmin({
      bootstrapSecret: TEST_BOOTSTRAP_SECRET,
      fullName: 'Root Admin',
      email: 'master@sevasangam.org',
    });

    await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'master@sevasangam.org', purpose: 'login' });
    const maLogin = await request(app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'master@sevasangam.org', otp: '135790' });

    await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'citizen1@example.org', purpose: 'register' });
    const citizenReg = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'citizen1@example.org',
        otp: '135790',
        fullName: 'Citizen One',
        locationText: 'Guwahati, Assam',
        country: 'IN',
        preferredLanguage: 'en',
        termsAccepted: true,
      });

    return {
      maToken: maLogin.body.data.accessToken as string,
      citizenToken: citizenReg.body.data.accessToken as string,
    };
  }

  it('Phase 4: performs structured Gemini classification, duplicate detection, translation, NGO/resource recommendations, image analysis, and human review', async () => {
    const { maToken, citizenToken } = await setupMasterAdminAndCitizen();

    // Register & verify an NGO for recommendation tests
    await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'ngo-assam@example.org', purpose: 'register' });
    const ngoOwner = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'ngo-assam@example.org',
        otp: '135790',
        fullName: 'Assam Relief Lead',
        locationText: 'Guwahati',
        country: 'IN',
        preferredLanguage: 'en',
        termsAccepted: true,
      });
    const ngoToken = ngoOwner.body.data.accessToken as string;

    const ngoReg = await request(app)
      .post('/api/v1/ngos/register')
      .set('Authorization', `Bearer ${ngoToken}`)
      .send({
        organisationName: 'Brahmaputra Rescue Corps',
        registrationNumber: 'AS-2026-88',
        contactPerson: 'Assam Relief Lead',
        countryCode: '+91',
        phoneNumber: '9833300002',
        email: 'ops@brahmaputra.org',
        address: 'Guwahati, Assam',
        operationalRegions: ['Assam', 'Guwahati'],
        assistanceCategories: ['RESCUE_EVACUATION', 'MEDICAL_ASSISTANCE'],
        description: 'Boat rescue and emergency medical response.',
        documentNames: ['cert.pdf'],
      });
    const ngoId = ngoReg.body.data.ngo.id as string;

    await request(app)
      .patch(`/api/v1/ngos/${ngoId}/verify`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ status: 'VERIFIED', reviewNotes: 'Verified' });

    // Create two similar nearby requests for duplicate detection
    const req1 = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['RESCUE_EVACUATION', 'MEDICAL_ASSISTANCE'],
        description: 'Trapped on rooftop due to rising floodwaters near Silchar bridge, need medical rescue.',
        affectedPeopleCount: 3,
        latitude: 24.8333,
        longitude: 92.7789,
        manualLocation: 'Silchar, Assam',
      });
    const req1Id = req1.body.data.request.id as string;

    const req2 = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['RESCUE_EVACUATION', 'MEDICAL_ASSISTANCE'],
        description: 'Family trapped on rooftop with rising floodwaters near Silchar bridge.',
        affectedPeopleCount: 3,
        latitude: 24.834,
        longitude: 92.7795,
        manualLocation: 'Silchar, Assam',
      });
    const req2Id = req2.body.data.request.id as string;

    // 1. Classify req2 with duplicate detection
    const classifyRes = await request(app)
      .post('/api/v1/ai/classify')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        requestId: req2Id,
        text: 'Family trapped on rooftop with rising floodwaters near Silchar bridge.',
      });
    expect(classifyRes.status).toBe(200);
    expect(classifyRes.body.data.analysis.recommendedPriority).toBe('CRITICAL');
    expect(classifyRes.body.data.analysis.extractedAffectedCount).toBeNull();
    expect(classifyRes.body.data.analysis.humanReviewed).toBe(false);
    expect(classifyRes.body.data.duplicates.map((d: { requestId: string }) => d.requestId)).toContain(
      req1Id
    );

    // 2. Human review updates priority
    const reviewRes = await request(app)
      .post(`/api/v1/ai/requests/${req2Id}/review`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ approvedPriority: 'CRITICAL' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.analysis.humanReviewed).toBe(true);

    // 3. NGO recommendation engine
    const ngoRec = await request(app)
      .get(`/api/v1/ai/requests/${req2Id}/recommend-ngos`)
      .set('Authorization', `Bearer ${maToken}`);
    expect(ngoRec.status).toBe(200);
    expect(ngoRec.body.data.recommendations[0].ngoId).toBe(ngoId);
    expect(ngoRec.body.data.recommendations[0].requiresHumanApproval).toBe(true);

    // 4. Multilingual assistant translation
    const translateRes = await request(app)
      .post('/api/v1/ai/assist')
      .send({
        text: 'Please stay calm, rescue team is on the way.',
        targetLanguage: 'Hindi',
        mode: 'TRANSLATE',
      });
    expect(translateRes.status).toBe(200);
    expect(translateRes.body.data.fallbackUsed).toBe(false);

    // 5. Resource planning
    const planRes = await request(app)
      .post('/api/v1/ai/resource-plan')
      .set('Authorization', `Bearer ${maToken}`)
      .send({});
    expect(planRes.status).toBe(200);
    expect(planRes.body.data.requiresHumanApproval).toBe(true);
    expect(planRes.body.data.allocations.length).toBeGreaterThan(0);

    // 6. Disaster image analysis
    const imgRes = await request(app)
      .post('/api/v1/ai/analyse-image')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        mimeType: 'image/jpeg',
        imageBase64: Buffer.from('fake-jpeg-bytes-for-test').toString('base64'),
      });
    expect(imgRes.status).toBe(200);
    expect(imgRes.body.data.floodEvidenceDetected).toBe(true);
    expect(imgRes.body.data.isUnverifiedSupportingInfo).toBe(true);
  });

  it('Phase 4: handles invalid JSON, schema mismatches, and Gemini API failures with manual fallback without blocking requests', async () => {
    const { maToken, citizenToken } = await setupMasterAdminAndCitizen();

    // 1. Invalid JSON triggers retries (max 2 retries => 3 attempts) and safe fallback
    transport.mode = 'invalid_json';
    transport.callCount = 0;
    const invalidJsonRes = await request(app)
      .post('/api/v1/ai/classify')
      .set('Authorization', `Bearer ${maToken}`)
      .send({ text: 'Need urgent medicine for flood victims.' });
    expect(invalidJsonRes.status).toBe(200);
    expect(transport.callCount).toBe(3);
    expect(invalidJsonRes.body.data.analysis.recommendedPriority).toBe('UNKNOWN');
    expect(invalidJsonRes.body.data.analysis.fallbackUsed).toBe(true);

    // 2. Schema mismatch falls back safely
    transport.mode = 'schema_mismatch';
    const mismatchRes = await request(app)
      .post('/api/v1/ai/classify')
      .set('Authorization', `Bearer ${maToken}`)
      .send({ text: 'Need drinking water in Assam camp.' });
    expect(mismatchRes.status).toBe(200);
    expect(mismatchRes.body.data.analysis.fallbackUsed).toBe(true);

    // 3. API failure still allows citizen request submission & returns fallback translation
    transport.mode = 'api_error';
    const submitRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        isAnonymous: false,
        disasterType: 'LANDSLIDE',
        categories: ['FOOD'],
        description: 'Road blocked by landslide, need food supplies.',
        affectedPeopleCount: 6,
        manualLocation: 'Gangtok, Sikkim',
      });
    expect(submitRes.status).toBe(201);

    const assistFallback = await request(app)
      .post('/api/v1/ai/assist')
      .send({
        text: 'Emergency shelter needed',
        targetLanguage: 'Hindi',
        mode: 'TRANSLATE',
      });
    expect(assistFallback.status).toBe(200);
    expect(assistFallback.body.data.fallbackUsed).toBe(true);
    expect(assistFallback.body.data.outputText).toBe('Emergency shelter needed');

    const logsRes = await request(app)
      .get('/api/v1/ai/logs')
      .set('Authorization', `Bearer ${maToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.logs.some((l: { success: boolean }) => !l.success)).toBe(true);
  });

  it('Phase 5: enforces public vs operational map privacy, disaster events, notification preferences, and live admin analytics', async () => {
    const { maToken, citizenToken } = await setupMasterAdminAndCitizen();

    // Seed published relief centre & create disaster event
    aiRepo.seedReliefCentre({
      id: 'rc-1',
      name: 'Guwahati Relief Camp',
      centreType: 'SHELTER',
      managedByNgoId: null,
      address: 'Panbazar, Guwahati',
      latitude: 26.185,
      longitude: 91.745,
      capacity: 200,
      currentOccupancy: 45,
      facilities: ['Water', 'Medical'],
      operationalStatus: 'OPEN',
      isPublished: true,
    });

    const disasterRes = await request(app)
      .post('/api/v1/admin/disasters')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        title: 'Assam Monsoon Floods',
        disasterType: 'FLOOD',
        severity: 'CRITICAL',
        country: 'IN',
        stateRegion: 'Assam',
        epicenterLat: 26.1445,
        epicenterLng: 91.7362,
        radiusKm: 40,
      });
    expect(disasterRes.status).toBe(201);

    // Submit citizen request with exact GPS coordinates & sensitive description
    await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['DRINKING_WATER'],
        description: 'House #14B submerged, elderly diabetic patient needs water.',
        affectedPeopleCount: 2,
        latitude: 26.144567,
        longitude: 91.736289,
        manualLocation: 'House #14B, Panbazar, Guwahati',
      });

    // 1. Public map coarsens coordinates and strips sensitive descriptions & reference codes
    const publicMap = await request(app).get('/api/v1/map/public');
    expect(publicMap.status).toBe(200);
    expect(publicMap.body.data.scope).toBe('public');
    expect(publicMap.body.data.disasters).toHaveLength(1);
    expect(publicMap.body.data.reliefCentres).toHaveLength(1);
    const cluster = publicMap.body.data.requestClusters[0];
    expect(cluster.approximateLat).toBe(26.14);
    expect(cluster.approximateLng).toBe(91.74);
    expect(cluster.description).toBeUndefined();
    expect(cluster.referenceCode).toBeUndefined();

    // 2. Citizen cannot access operational map
    const forbiddenOpMap = await request(app)
      .get('/api/v1/map/operational')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(forbiddenOpMap.status).toBe(403);

    // 3. Admin accesses operational map & gets exact coordinates
    const adminOpMap = await request(app)
      .get('/api/v1/map/operational')
      .set('Authorization', `Bearer ${maToken}`);
    expect(adminOpMap.status).toBe(200);
    expect(adminOpMap.body.data.operationalRequests[0].exactLat).toBe(26.144567);

    // 4. Admin analytics reflect real DB counts
    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${maToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.analytics.activeDisasters).toBe(1);
    expect(analyticsRes.body.data.analytics.totalRequests).toBe(1);

    // 5. Notification preferences update works
    const prefUpdate = await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ criticalAlertsOnly: true, smsEnabled: true });
    expect(prefUpdate.status).toBe(200);
    expect(prefUpdate.body.data.preferences.criticalAlertsOnly).toBe(true);
    expect(prefUpdate.body.data.preferences.smsEnabled).toBe(true);
  });
});
