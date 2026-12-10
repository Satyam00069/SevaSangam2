import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { InMemoryAiAndAnalyticsRepository } from '../repositories/aiAndAnalyticsRepository.js';
import { InMemoryAuthRepository } from '../repositories/authRepository.js';
import { InMemoryOperationsRepository } from '../repositories/operationsRepository.js';
import { InMemoryPhase6Repository } from '../repositories/phase6Repository.js';
import { DevelopmentOtpService } from '../services/otpService.js';

const TEST_BOOTSTRAP_SECRET = 'test-master-admin-bootstrap-secret-2026';

describe('Phase 6, 7 & 8 Acceptance Tests: Volunteers, Atomic Inventory, Relief Centres, Offline Idempotency, Routing & Adapters', () => {
  let app: ReturnType<typeof createApp>['app'];
  let deps: ReturnType<typeof createApp>['deps'];

  beforeEach(() => {
    const config = loadConfig({
      NODE_ENV: 'test',
      OTP_PROVIDER_MODE: 'development',
      DEV_OTP_TEST_CODE: '975310',
      BACKEND_JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
      MASTER_ADMIN_NAME: 'Root Admin',
      MASTER_ADMIN_EMAIL: 'master@sevasangam.org',
      MASTER_ADMIN_BOOTSTRAP_SECRET: TEST_BOOTSTRAP_SECRET,
    });

    const repo = new InMemoryAuthRepository();
    const opsRepo = new InMemoryOperationsRepository();
    const aiRepo = new InMemoryAiAndAnalyticsRepository(opsRepo, repo);
    const phase6Repo = new InMemoryPhase6Repository(repo, opsRepo);
    const otpService = new DevelopmentOtpService(config);

    const created = createApp(config, { repo, opsRepo, aiRepo, phase6Repo, otpService });
    app = created.app;
    deps = created.deps;
  });

  async function registerUser(email: string, name: string) {
    await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ email, purpose: 'register' });
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email,
        otp: '975310',
        fullName: name,
        locationText: 'Guwahati, Assam',
        country: 'IN',
        preferredLanguage: 'en',
        termsAccepted: true,
      });
    return {
      token: res.body.data.accessToken as string,
      userId: res.body.data.user.id as string,
    };
  }

  async function setupMasterAndVerifiedNgo(email: string, regNo: string, orgName: string) {
    const ma = await deps.masterAdminService.bootstrapMasterAdmin({
      bootstrapSecret: TEST_BOOTSTRAP_SECRET,
      fullName: 'Root Admin',
      email: 'master@sevasangam.org',
    });

    await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'master@sevasangam.org', purpose: 'login' });
    const maLogin = await request(app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'master@sevasangam.org', otp: '975310' });
    const maToken = maLogin.body.data.accessToken as string;

    const owner = await registerUser(email, `${orgName} Lead`);
    const ngoReg = await request(app)
      .post('/api/v1/ngos/register')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        organisationName: orgName,
        registrationNumber: regNo,
        contactPerson: `${orgName} Lead`,
        countryCode: '+91',
        phoneNumber: '9844400001',
        email,
        address: 'Guwahati',
        operationalRegions: ['Assam'],
        assistanceCategories: ['FOOD', 'MEDICAL_ASSISTANCE'],
        description: 'Humanitarian relief and medical supply operations.',
        documentNames: ['reg.pdf'],
      });
    const ngoId = ngoReg.body.data.ngo.id as string;

    await request(app)
      .patch(`/api/v1/ngos/${ngoId}/verify`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ status: 'VERIFIED', reviewNotes: 'Verified' });

    return { ma, maToken, owner, ngoId };
  }

  it('Phase 6: runs full volunteer lifecycle (register -> verify -> assign -> progress -> completion)', async () => {
    const { owner, ngoId } = await setupMasterAndVerifiedNgo('ngo-vol@example.org', 'REG-VOL-1', 'Assam Care');
    const citizen = await registerUser('citizen-vol@example.org', 'Victim Citizen');
    const volUser = await registerUser('kiran-vol@example.org', 'Kiran Volunteer');

    // 1. Volunteer registers profile
    const volReg = await request(app)
      .post('/api/v1/volunteers/register')
      .set('Authorization', `Bearer ${volUser.token}`)
      .send({
        ngoId,
        experienceYears: 4,
        serviceArea: 'Guwahati',
        languages: ['en', 'hi'],
        skills: ['FIRST_AID', 'FOOD_DISTRIBUTION'],
        emergencyContactName: 'Meera',
        emergencyContactPhone: '+919844400099',
      });
    expect(volReg.status).toBe(201);
    const volunteerId = volReg.body.data.volunteer.id as string;

    // 2. NGO verifies volunteer -> promotes to VOLUNTEER role
    const verifyVol = await request(app)
      .patch(`/api/v1/volunteers/${volunteerId}/verify`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ isVerified: true, ngoId });
    expect(verifyVol.status).toBe(200);
    expect(verifyVol.body.data.volunteer.isVerified).toBe(true);

    // 3. Citizen submits request -> NGO claims -> assigns volunteer
    const reqRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizen.token}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['FOOD'],
        description: 'Need food packets for 12 people in Guwahati Ward 3.',
        affectedPeopleCount: 12,
        manualLocation: 'Guwahati',
      });
    const reqId = reqRes.body.data.request.id as string;

    await request(app)
      .post(`/api/v1/ngos/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({});

    const assignRes = await request(app)
      .post(`/api/v1/ngos/requests/${reqId}/assign-volunteer`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ volunteerUserId: volUser.userId });
    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.data.volunteerAssignment.id as string;

    // 4. Volunteer views dashboard, toggles availability, accepts and completes task
    const dash = await request(app)
      .get('/api/v1/volunteers/dashboard')
      .set('Authorization', `Bearer ${volUser.token}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.tasks).toHaveLength(1);

    const completeTask = await request(app)
      .patch(`/api/v1/volunteers/tasks/${assignmentId}`)
      .set('Authorization', `Bearer ${volUser.token}`)
      .send({
        status: 'COMPLETED',
        progressNotes: 'Delivered all 12 food kits',
        completionReport: 'Families confirmed receipt in Ward 3.',
      });
    expect(completeTask.status).toBe(200);
    expect(completeTask.body.data.assignment.status).toBe('COMPLETED');
  });

  it('Phase 6: enforces atomic warehouse inventory reservations, concurrency/double-reservation protection, NGO boundaries, and admin-only relief centre publishing', async () => {
    const { maToken, owner: ngo1, ngoId: ngo1Id } = await setupMasterAndVerifiedNgo(
      'ngo-inv1@example.org',
      'REG-INV-1',
      'Warehouse NGO 1'
    );

    // Create second verified NGO for boundary tests
    const ngo2 = await registerUser('ngo-inv2@example.org', 'Warehouse NGO 2 Lead');
    const ngo2Reg = await request(app)
      .post('/api/v1/ngos/register')
      .set('Authorization', `Bearer ${ngo2.token}`)
      .send({
        organisationName: 'Warehouse NGO 2',
        registrationNumber: 'REG-INV-2',
        contactPerson: 'Lead 2',
        countryCode: '+91',
        phoneNumber: '9855500002',
        email: 'ngo2@org.in',
        address: 'Silchar',
        operationalRegions: ['Assam'],
        assistanceCategories: ['DRINKING_WATER'],
        description: 'Water distribution NGO.',
        documentNames: ['doc.pdf'],
      });
    await request(app)
      .patch(`/api/v1/ngos/${ngo2Reg.body.data.ngo.id}/verify`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ status: 'VERIFIED', reviewNotes: 'Verified' });

    // 1. NGO 1 creates warehouse & adds 50 units
    const whRes = await request(app)
      .post('/api/v1/inventory/warehouses')
      .set('Authorization', `Bearer ${ngo1.token}`)
      .send({ name: 'Central Hub', address: 'Guwahati Main Road' });
    expect(whRes.status).toBe(201);
    const warehouseId = whRes.body.data.warehouse.id as string;

    const resCreate = await request(app)
      .post('/api/v1/inventory/resources')
      .set('Authorization', `Bearer ${ngo1.token}`)
      .send({
        warehouseId,
        category: 'WATER',
        itemName: 'Bottled Water Packs',
        unit: 'cases',
        initialQuantity: 50,
        reorderThreshold: 15,
      });
    expect(resCreate.status).toBe(201);
    const resourceId = resCreate.body.data.resource.id as string;

    // 2. Concurrent reservations: 30 + 30 against 50 -> one succeeds, one fails with 409 (never negative!)
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/inventory/resources/${resourceId}/transactions`)
        .set('Authorization', `Bearer ${ngo1.token}`)
        .send({ transactionType: 'RESERVE', quantity: 30 }),
      request(app)
        .post(`/api/v1/inventory/resources/${resourceId}/transactions`)
        .set('Authorization', `Bearer ${ngo1.token}`)
        .send({ transactionType: 'RESERVE', quantity: 30 }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const invAfter = await request(app)
      .get('/api/v1/inventory')
      .set('Authorization', `Bearer ${ngo1.token}`);
    expect(invAfter.body.data.resources[0].availableQuantity).toBe(20);
    expect(invAfter.body.data.resources[0].reservedQuantity).toBe(30);

    // 3. NGO 2 cannot mutate NGO 1's resource
    const crossNgoAttempt = await request(app)
      .post(`/api/v1/inventory/resources/${resourceId}/transactions`)
      .set('Authorization', `Bearer ${ngo2.token}`)
      .send({ transactionType: 'ADD', quantity: 10 });
    expect(crossNgoAttempt.status).toBe(403);
    expect(crossNgoAttempt.body.error.code).toBe('NGO_BOUNDARY_VIOLATION');

    // 4. Relief centre publishing: NGO cannot publish directly, Admin can publish onto map
    const ngoPublishAttempt = await request(app)
      .post('/api/v1/relief-centres')
      .set('Authorization', `Bearer ${ngo1.token}`)
      .send({
        name: 'Ward 5 Shelter',
        centreType: 'SHELTER',
        address: 'Ward 5 School',
        latitude: 26.15,
        longitude: 91.74,
        capacity: 150,
        publishImmediately: true,
      });
    expect(ngoPublishAttempt.status).toBe(403);

    const ngoDraftCentre = await request(app)
      .post('/api/v1/relief-centres')
      .set('Authorization', `Bearer ${ngo1.token}`)
      .send({
        name: 'Ward 5 Shelter',
        centreType: 'SHELTER',
        address: 'Ward 5 School',
        latitude: 26.15,
        longitude: 91.74,
        capacity: 150,
        publishImmediately: false,
      });
    expect(ngoDraftCentre.status).toBe(201);
    const centreId = ngoDraftCentre.body.data.centre.id as string;

    // Admin publishes relief centre -> appears on public map
    const publishRes = await request(app)
      .patch(`/api/v1/relief-centres/${centreId}/publish`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ isPublished: true });
    expect(publishRes.status).toBe(200);

    const publicMap = await request(app).get('/api/v1/map/public');
    expect(publicMap.body.data.reliefCentres.some((c: { id: string }) => c.id === centreId)).toBe(
      true
    );
    expect(ngo1Id).toBeTruthy();
  });

  it('Phase 7: enforces offline sync idempotency, route estimates + hazards, broadcasts, advanced analytics & honest external adapter status', async () => {
    const { maToken } = await setupMasterAndVerifiedNgo('ngo-p7@example.org', 'REG-P7-1', 'Alpha Relief');
    const citizen = await registerUser('offline-citizen@example.org', 'Offline Citizen');

    // 1. Offline draft sync idempotency via clientDraftId
    const draftId = 'offline-draft-abc-123';
    const sync1 = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizen.token}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['FOOD'],
        description: 'Offline queued request for food assistance.',
        affectedPeopleCount: 4,
        manualLocation: 'Jorhat, Assam',
        clientDraftId: draftId,
      });
    expect(sync1.status).toBe(201);

    const sync2 = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${citizen.token}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['FOOD'],
        description: 'Offline queued request for food assistance.',
        affectedPeopleCount: 4,
        manualLocation: 'Jorhat, Assam',
        clientDraftId: draftId,
      });
    expect(sync2.body.data.request.id).toBe(sync1.body.data.request.id);

    // 2. Route hazard reporting & route estimate disclaimer
    const hzRes = await request(app)
      .post('/api/v1/map/route-hazards')
      .send({
        title: 'Flooded Culvert',
        description: 'Road closed near bridge',
        latitude: 26.16,
        longitude: 91.74,
        severity: 'HIGH',
      });
    expect(hzRes.status).toBe(201);

    const routeRes = await request(app)
      .post('/api/v1/map/estimate-route')
      .send({
        originLat: 26.185,
        originLng: 91.745,
        destLat: 26.144,
        destLng: 91.736,
      });
    expect(routeRes.status).toBe(200);
    expect(routeRes.body.data.isEstimate).toBe(true);
    expect(routeRes.body.data.disclaimer).toMatch(/Estimated route/i);
    expect(routeRes.body.data.nearbyHazards.length).toBeGreaterThanOrEqual(1);

    // 3. Emergency broadcast & external adapter honesty (never claims delivered when unconfigured)
    const annRes = await request(app)
      .post('/api/v1/admin/announcements')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        title: 'River Level Alert',
        message: 'Move to higher ground in Jorhat.',
        targetRegions: ['Assam'],
        severity: 'CRITICAL',
      });
    expect(annRes.status).toBe(201);
    expect(annRes.body.data.externalAdapters.smsConfigured).toBe(false);

    const smsResult = await deps.notificationAdapters.sendSms('+919866600002', 'Test');
    expect(smsResult.delivered).toBe(false);
    expect(smsResult.status).toBe('PROVIDER_NOT_CONFIGURED');

    // 4. Demand forecast & advanced analytics
    const forecastRes = await request(app)
      .post('/api/v1/ai/demand-forecast')
      .set('Authorization', `Bearer ${maToken}`)
      .send({});
    expect(forecastRes.status).toBe(200);
    expect(forecastRes.body.data.horizonHours).toBe(72);

    const advRes = await request(app)
      .get('/api/v1/admin/advanced-analytics')
      .set('Authorization', `Bearer ${maToken}`);
    expect(advRes.status).toBe(200);
    expect(advRes.body.data.advancedAnalytics.ngoPerformance).toHaveLength(1);
  });
});
