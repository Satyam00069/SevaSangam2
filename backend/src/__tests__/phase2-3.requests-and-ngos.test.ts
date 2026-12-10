import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { InMemoryAuthRepository } from '../repositories/authRepository.js';
import { InMemoryOperationsRepository } from '../repositories/operationsRepository.js';
import { DevelopmentOtpService } from '../services/otpService.js';

const TEST_BOOTSTRAP_SECRET = 'test-master-admin-bootstrap-secret-2026';

function createPhase23TestContext() {
  const config = loadConfig({
    NODE_ENV: 'test',
    OTP_PROVIDER_MODE: 'development',
    DEV_OTP_TEST_CODE: '246810',
    OTP_EXPIRY_SECONDS: '300',
    OTP_RESEND_COOLDOWN_SECONDS: '60',
    BACKEND_JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
    ANONYMOUS_TRACKING_HMAC_SECRET: 'test-tracking-hmac-secret-at-least-32',
    MASTER_ADMIN_NAME: 'Test Master Admin',
    MASTER_ADMIN_EMAIL: 'master@sevasangam.org',
    MASTER_ADMIN_BOOTSTRAP_SECRET: TEST_BOOTSTRAP_SECRET,
  });

  const repo = new InMemoryAuthRepository();
  const opsRepo = new InMemoryOperationsRepository();
  const otpService = new DevelopmentOtpService(config);
  const { app, deps } = createApp(config, { repo, opsRepo, otpService });

  return { app, deps, repo, opsRepo, otpService };
}

async function registerAndGetSession(
  app: ReturnType<typeof createApp>['app'],
  email: string,
  fullName: string
) {
  await request(app)
    .post('/api/v1/auth/send-otp')
    .send({ email, purpose: 'register' });

  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({
      email,
      otp: '246810',
      fullName,
      locationText: 'Guwahati, Assam',
      country: 'IN',
      preferredLanguage: 'en',
      termsAccepted: true,
    });

  return {
    token: reg.body.data.accessToken as string,
    userId: reg.body.data.user.id as string,
  };
}

describe('Phase 2 & 3 Acceptance Tests: Victim Requests, Tracking, NGO Verification & Coordination', () => {
  let ctx: ReturnType<typeof createPhase23TestContext>;

  beforeEach(() => {
    ctx = createPhase23TestContext();
  });

  it('Phase 2: supports authenticated & anonymous requests, attachments, status timeline, and blocks unauthorized access', async () => {
    const victimA = await registerAndGetSession(ctx.app, 'victima@example.org', 'Victim A');
    const victimB = await registerAndGetSession(ctx.app, 'victimb@example.org', 'Victim B');

    // 1. Authenticated request submission with image attachment metadata
    const submitRes = await request(ctx.app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${victimA.token}`)
      .send({
        isAnonymous: false,
        disasterType: 'FLOOD',
        categories: ['FOOD', 'DRINKING_WATER', 'MEDICAL_ASSISTANCE'],
        description: 'Water entered ground floor, 4 family members need drinking water and medicine.',
        affectedPeopleCount: 4,
        latitude: 26.1445,
        longitude: 91.7362,
        manualLocation: 'Ward 7, Guwahati, Assam',
        landmark: 'Near Railway Crossing',
        contactMethod: 'IN_APP',
        attachments: [
          {
            fileName: 'flood-photo.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 120400,
          },
        ],
      });

    expect(submitRes.status).toBe(201);
    const reqId = submitRes.body.data.request.id as string;
    const refCode = submitRes.body.data.request.referenceCode as string;
    expect(refCode).toMatch(/^SS-\d{8}-[A-F0-9]{6}$/);
    expect(submitRes.body.data.attachments).toHaveLength(1);

    // 2. Owner can track request and see timeline
    const ownerTrack = await request(ctx.app)
      .get(`/api/v1/requests/${reqId}`)
      .set('Authorization', `Bearer ${victimA.token}`);
    expect(ownerTrack.status).toBe(200);
    expect(ownerTrack.body.data.timeline).toHaveLength(1);
    expect(ownerTrack.body.data.timeline[0].newStatus).toBe('PENDING');

    // 3. Unauthorized User B cannot access Victim A's private request
    const intruderTrack = await request(ctx.app)
      .get(`/api/v1/requests/${reqId}`)
      .set('Authorization', `Bearer ${victimB.token}`);
    expect(intruderTrack.status).toBe(403);

    // 4. Anonymous request submission & secure token tracking
    const anonRes = await request(ctx.app)
      .post('/api/v1/requests')
      .send({
        isAnonymous: true,
        disasterType: 'EARTHQUAKE',
        categories: ['RESCUE_EVACUATION'],
        description: 'Building crack and blocked stairwell, 2 elderly trapped on 2nd floor.',
        affectedPeopleCount: 2,
        manualLocation: 'Silchar Town',
        contactMethod: 'IN_APP',
      });
    expect(anonRes.status).toBe(201);
    const anonRef = anonRes.body.data.request.referenceCode as string;
    const trackingToken = anonRes.body.data.trackingToken as string;
    expect(trackingToken).toBeTruthy();

    // Token in URL query param must be rejected
    const urlLeakAttempt = await request(ctx.app).get(
      `/api/v1/requests/track/${anonRef}?trackingToken=${trackingToken}`
    );
    expect(urlLeakAttempt.status).toBe(400);
    expect(urlLeakAttempt.body.error.code).toBe('TRACKING_TOKEN_IN_URL_FORBIDDEN');

    // Invalid token must be rejected
    const wrongToken = await request(ctx.app)
      .post(`/api/v1/requests/track/${anonRef}`)
      .send({ trackingToken: 'invalid-token-1234567890' });
    expect(wrongToken.status).toBe(403);

    // Valid token via POST body succeeds
    const validAnonTrack = await request(ctx.app)
      .post(`/api/v1/requests/track/${anonRef}`)
      .send({ trackingToken });
    expect(validAnonTrack.status).toBe(200);
    expect(validAnonTrack.body.data.request.referenceCode).toBe(anonRef);
  });

  it('Phase 3: enforces NGO verification before claiming, atomic claim exclusivity, volunteer assignment, status updates, and messaging', async () => {
    const masterAdmin = await ctx.deps.masterAdminService.bootstrapMasterAdmin({
      bootstrapSecret: TEST_BOOTSTRAP_SECRET,
      fullName: 'Root Master Admin',
      email: 'master@sevasangam.org',
    });

    await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'master@sevasangam.org', purpose: 'login' });
    const maLogin = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'master@sevasangam.org', otp: '246810' });
    const maToken = maLogin.body.data.accessToken as string;

    const victim = await registerAndGetSession(ctx.app, 'victim3@example.org', 'Flood Victim');
    const ngo1Owner = await registerAndGetSession(ctx.app, 'ngo1@example.org', 'Seva Aid Lead');
    const ngo2Owner = await registerAndGetSession(ctx.app, 'ngo2@example.org', 'Care India Lead');

    // Victim creates emergency request
    const reqRes = await request(ctx.app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${victim.token}`)
      .send({
        isAnonymous: false,
        disasterType: 'CYCLONE',
        categories: ['SHELTER', 'FOOD'],
        description: 'Roof damaged by cyclone winds, family of 5 needs emergency shelter and food.',
        affectedPeopleCount: 5,
        manualLocation: 'Puri, Odisha',
        contactMethod: 'IN_APP',
      });
    const requestId = reqRes.body.data.request.id as string;

    // 1. Register NGO 1 & NGO 2 -> both start PENDING and do NOT receive NGO_ADMIN role yet
    const ngo1Reg = await request(ctx.app)
      .post('/api/v1/ngos/register')
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({
        organisationName: 'Seva Aid Odisha',
        registrationNumber: 'OD-NGO-2026-01',
        contactPerson: 'Seva Aid Lead',
        countryCode: '+91',
        phoneNumber: '9822200002',
        email: 'contact@sevaaid.org',
        address: 'Bhubaneswar, Odisha',
        operationalRegions: ['Odisha'],
        assistanceCategories: ['SHELTER', 'FOOD'],
        description: 'Rapid cyclone response and temporary shelter logistics.',
        documentNames: ['trust-deed.pdf'],
      });
    expect(ngo1Reg.status).toBe(201);
    expect(ngo1Reg.body.data.ngo.verificationStatus).toBe('PENDING');
    const ngo1Id = ngo1Reg.body.data.ngo.id as string;

    const ngo2Reg = await request(ctx.app)
      .post('/api/v1/ngos/register')
      .set('Authorization', `Bearer ${ngo2Owner.token}`)
      .send({
        organisationName: 'Care Coastal Relief',
        registrationNumber: 'OD-NGO-2026-02',
        contactPerson: 'Care India Lead',
        countryCode: '+91',
        phoneNumber: '9822200003',
        email: 'ops@carecoastal.org',
        address: 'Cuttack, Odisha',
        operationalRegions: ['Odisha'],
        assistanceCategories: ['FOOD'],
        description: 'Coastal food and medical distribution.',
        documentNames: ['registration.pdf'],
      });
    const ngo2Id = ngo2Reg.body.data.ngo.id as string;

    // Unverified NGO 1 cannot accept requests
    const unverifiedAccept = await request(ctx.app)
      .post(`/api/v1/ngos/requests/${requestId}/accept`)
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({});
    expect(unverifiedAccept.status).toBe(403);

    // 2. Master Admin verifies NGO 1 and NGO 2 -> grants NGO_ADMIN role
    const verify1 = await request(ctx.app)
      .patch(`/api/v1/ngos/${ngo1Id}/verify`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ status: 'VERIFIED', reviewNotes: 'All documents validated' });
    expect(verify1.status).toBe(200);
    expect(verify1.body.data.ngo.verificationStatus).toBe('VERIFIED');

    const verify2 = await request(ctx.app)
      .patch(`/api/v1/ngos/${ngo2Id}/verify`)
      .set('Authorization', `Bearer ${maToken}`)
      .send({ status: 'VERIFIED', reviewNotes: 'Documents validated' });
    expect(verify2.status).toBe(200);

    // Seed a volunteer under NGO 1
    ctx.opsRepo.seedVolunteer(ngo1Id, {
      volunteerId: '33333333-3333-4333-8333-333333333333',
      userId: '44444444-4444-4444-8444-444444444444',
      fullName: 'Arjun Volunteer',
      phoneE164: '+919822200099',
      serviceArea: 'Puri',
      isAvailable: true,
    });

    // 3. Verified NGO 1 claims the request atomically
    const claim1 = await request(ctx.app)
      .post(`/api/v1/ngos/requests/${requestId}/accept`)
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({ notes: 'Dispatching shelter team' });
    expect(claim1.status).toBe(200);
    expect(claim1.body.data.assignment.ngoId).toBe(ngo1Id);

    // 4. Verified NGO 2 attempts to claim the same request -> atomic conflict 409
    const claim2 = await request(ctx.app)
      .post(`/api/v1/ngos/requests/${requestId}/accept`)
      .set('Authorization', `Bearer ${ngo2Owner.token}`)
      .send({});
    expect(claim2.status).toBe(409);
    expect(claim2.body.error.code).toBe('REQUEST_ALREADY_CLAIMED');

    // NGO 2 sees request marked claimedByOtherNgo=true
    const ngo2List = await request(ctx.app)
      .get('/api/v1/ngos/requests')
      .set('Authorization', `Bearer ${ngo2Owner.token}`);
    expect(ngo2List.status).toBe(200);
    expect(ngo2List.body.data.requests[0].claimedByOtherNgo).toBe(true);

    // 5. NGO 1 assigns volunteer, updates progress to COMPLETED, and sends message
    const volAssign = await request(ctx.app)
      .post(`/api/v1/ngos/requests/${requestId}/assign-volunteer`)
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({ volunteerUserId: '44444444-4444-4444-8444-444444444444' });
    expect(volAssign.status).toBe(201);

    const progressRes = await request(ctx.app)
      .patch(`/api/v1/ngos/requests/${requestId}/progress`)
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({ status: 'IN_PROGRESS', note: 'Team arrived with tarpaulin and food rations' });
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.data.request.status).toBe('IN_PROGRESS');

    const msgRes = await request(ctx.app)
      .post(`/api/v1/requests/${requestId}/messages`)
      .set('Authorization', `Bearer ${ngo1Owner.token}`)
      .send({ messageText: 'We are outside the Railway Crossing landmark now.' });
    expect(msgRes.status).toBe(201);

    // 6. Victim sees timeline, message, and notifications
    const victimDetail = await request(ctx.app)
      .get(`/api/v1/requests/${requestId}`)
      .set('Authorization', `Bearer ${victim.token}`);
    expect(victimDetail.status).toBe(200);
    expect(victimDetail.body.data.timeline.map((t: { newStatus: string }) => t.newStatus)).toEqual([
      'PENDING',
      'ACCEPTED',
      'IN_PROGRESS',
    ]);
    expect(victimDetail.body.data.messages).toHaveLength(1);

    const notifs = await request(ctx.app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${victim.token}`);
    expect(notifs.status).toBe(200);
    expect(notifs.body.data.notifications.length).toBeGreaterThanOrEqual(3);
    expect(masterAdmin.role).toBe('MASTER_ADMIN');
  });
});
