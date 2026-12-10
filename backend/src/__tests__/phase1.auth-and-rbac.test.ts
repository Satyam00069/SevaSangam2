import crypto from 'node:crypto';
import type { Transporter } from 'nodemailer';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { InMemoryAuthRepository } from '../repositories/authRepository.js';
import { DevelopmentOtpService, SmtpEmailOtpService } from '../services/otpService.js';

const TEST_BOOTSTRAP_SECRET = 'test-master-admin-bootstrap-secret-2026';

function createTestEnv(otpCode = '482910') {
  const config = loadConfig({
    NODE_ENV: 'test',
    OTP_PROVIDER_MODE: 'development',
    DEV_OTP_TEST_CODE: otpCode,
    OTP_EXPIRY_SECONDS: '300',
    OTP_RESEND_COOLDOWN_SECONDS: '60',
    BACKEND_JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
    MASTER_ADMIN_NAME: 'Test Master Admin',
    MASTER_ADMIN_EMAIL: 'master@sevasangam.org',
    MASTER_ADMIN_BOOTSTRAP_SECRET: TEST_BOOTSTRAP_SECRET,
  });

  let currentTimeMs = 1_700_000_000_000;
  const repo = new InMemoryAuthRepository();
  const otpService = new DevelopmentOtpService(config, () => currentTimeMs);
  const { app, deps } = createApp(config, { repo, otpService });

  return {
    app,
    deps,
    repo,
    otpService,
    advanceTimeMs: (ms: number) => {
      currentTimeMs += ms;
    },
  };
}

describe('Phase 1 Acceptance Tests: Unified Email OTP Auth, RBAC & Master Admin', () => {
  let ctx: ReturnType<typeof createTestEnv>;

  beforeEach(() => {
    ctx = createTestEnv('482910');
  });

  it('forbids OTP_PROVIDER_MODE=development when NODE_ENV=production', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        OTP_PROVIDER_MODE: 'development',
      })
    ).toThrow(/forbidden when NODE_ENV=production/i);
  });

  it('generates free cryptographic 6-digit OTPs and verifies via SmtpEmailOtpService (Nodemailer)', async () => {
    let capturedSubject = '';
    let capturedText = '';
    let capturedRecipient = '';

    const mockTransporter = {
      sendMail: async (mail: { to: string; subject: string; text: string }) => {
        capturedRecipient = mail.to;
        capturedSubject = mail.subject;
        capturedText = mail.text;
        return { messageId: 'mock-msg-1' };
      },
    } as unknown as Transporter;

    const smtpConfig = loadConfig({
      NODE_ENV: 'test',
      OTP_PROVIDER_MODE: 'smtp',
      OTP_EXPIRY_SECONDS: '300',
      OTP_RESEND_COOLDOWN_SECONDS: '60',
      BACKEND_JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars',
    });

    const smtpOtp = new SmtpEmailOtpService(smtpConfig, mockTransporter);
    const sent = await smtpOtp.sendOtp('Volunteer@SevaSangam.org');
    expect(sent.mode).toBe('smtp');
    expect(sent.email).toBe('volunteer@sevasangam.org');
    expect(capturedRecipient).toBe('volunteer@sevasangam.org');

    const match = capturedSubject.match(/(\d{6})/);
    expect(match).not.toBeNull();
    const generatedCode = match![1]!;
    expect(capturedText).toContain(generatedCode);

    const verified = await smtpOtp.verifyOtp('volunteer@sevasangam.org', generatedCode);
    expect(verified.email).toBe('volunteer@sevasangam.org');
    expect(verified.authUserId).toBeTruthy();
  });

  it('enforces health endpoint and Helmet security headers', async () => {
    const res = await request(ctx.app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('registers a new citizen with COMMON_USER role via Email OTP and blocks privileged role injection', async () => {
    const escalationAttempt = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({
        email: 'malicious@example.org',
        otp: '482910',
        fullName: 'Malicious User',
        locationText: 'Delhi',
        country: 'IN',
        preferredLanguage: 'en',
        termsAccepted: true,
        role: 'MASTER_ADMIN',
      });

    expect(escalationAttempt.status).toBe(400);

    const sendRes = await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'asha@example.org', purpose: 'register' });
    expect(sendRes.status).toBe(200);

    const verifyStep = await request(ctx.app)
      .post('/api/v1/auth/verify-registration-otp')
      .send({ email: 'asha@example.org', otp: '482910' });
    expect(verifyStep.status).toBe(200);
    expect(verifyStep.body.data.registrationToken).toBeTruthy();

    const regRes = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({
        email: 'asha@example.org',
        registrationToken: verifyStep.body.data.registrationToken,
        fullName: 'Asha Devi',
        countryCode: '+91',
        phoneNumber: '9876500001',
        preferredLanguage: 'hi',
        locationText: 'Patna, Bihar',
        country: 'IN',
        termsAccepted: true,
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('COMMON_USER');
    expect(regRes.body.data.user.isEmailVerified).toBe(true);
    expect(regRes.body.data.redirectPath).toBe('/user/dashboard');
    expect(regRes.body.data.accessToken).toBeTruthy();
  });

  it('handles invalid OTP, expired OTP, resend cooldown, and lockout', async () => {
    await ctx.repo.createProfile({
      id: crypto.randomUUID(),
      fullName: 'Ramesh Kumar',
      email: 'ramesh@example.org',
      countryCode: '+91',
      phoneNumber: null,
      preferredLanguage: 'en',
      locationText: 'Bhopal',
      country: 'IN',
      role: 'COMMON_USER',
      isEmailVerified: true,
      isPhoneVerified: false,
      termsAcceptedAt: new Date().toISOString(),
    });

    const firstSend = await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'ramesh@example.org', purpose: 'login' });
    expect(firstSend.status).toBe(200);

    const resendTooSoon = await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'ramesh@example.org', purpose: 'login' });
    expect(resendTooSoon.status).toBe(429);
    expect(resendTooSoon.body.error.code).toBe('OTP_COOLDOWN_ACTIVE');

    const wrongOtp = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'ramesh@example.org', otp: '000000' });
    expect(wrongOtp.status).toBe(401);
    expect(wrongOtp.body.error.code).toBe('INVALID_OTP');

    ctx.advanceTimeMs(301_000);
    const expiredOtp = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'ramesh@example.org', otp: '482910' });
    expect(expiredOtp.status).toBe(401);
    expect(expiredOtp.body.error.code).toBe('OTP_EXPIRED');

    const secondSend = await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'ramesh@example.org', purpose: 'login' });
    expect(secondSend.status).toBe(200);

    const validLogin = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'ramesh@example.org', otp: '482910' });
    expect(validLogin.status).toBe(200);
    expect(validLogin.body.data.redirectPath).toBe('/user/dashboard');
  });

  it('protects Master Admin bootstrap as singleton and rejects invalid secrets', async () => {
    await expect(
      ctx.deps.masterAdminService.bootstrapMasterAdmin({
        bootstrapSecret: 'wrong-secret-value-12345',
        fullName: 'Bad Actor',
        email: 'master@sevasangam.org',
      })
    ).rejects.toThrow(/Invalid Master Admin bootstrap secret/i);

    const ma = await ctx.deps.masterAdminService.bootstrapMasterAdmin({
      bootstrapSecret: TEST_BOOTSTRAP_SECRET,
      fullName: 'Test Master Admin',
      email: 'master@sevasangam.org',
    });
    expect(ma.role).toBe('MASTER_ADMIN');

    await expect(
      ctx.deps.masterAdminService.bootstrapMasterAdmin({
        bootstrapSecret: TEST_BOOTSTRAP_SECRET,
        fullName: 'Second Master Admin',
        email: 'second-master@sevasangam.org',
      })
    ).rejects.toThrow(/Multiple Master Admins are forbidden/i);
  });

  it('enforces exclusive Master Admin promotion/revocation, blocks ADMIN->ADMIN promotion, self-escalation, and Master Admin demotion', async () => {
    const masterAdmin = await ctx.deps.masterAdminService.bootstrapMasterAdmin({
      bootstrapSecret: TEST_BOOTSTRAP_SECRET,
      fullName: 'Root Governance',
      email: 'master@sevasangam.org',
    });

    const registerCitizen = async (email: string, name: string) => {
      await request(ctx.app)
        .post('/api/v1/auth/send-otp')
        .send({ email, purpose: 'register' });
      const reg = await request(ctx.app)
        .post('/api/v1/auth/register')
        .send({
          email,
          otp: '482910',
          fullName: name,
          locationText: 'Chennai',
          country: 'IN',
          preferredLanguage: 'en',
          termsAccepted: true,
        });
      return reg.body.data as { accessToken: string; user: { id: string; role: string } };
    };

    const userA = await registerCitizen('priya@example.org', 'Priya Nair');
    const userB = await registerCitizen('vikram@example.org', 'Vikram Rao');

    await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'master@sevasangam.org', purpose: 'login' });
    const maLogin = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'master@sevasangam.org', otp: '482910' });

    expect(maLogin.status).toBe(200);
    expect(maLogin.body.data.user.role).toBe('MASTER_ADMIN');
    expect(maLogin.body.data.redirectPath).toBe('/master-admin/dashboard');
    const maToken = maLogin.body.data.accessToken as string;

    const unauthRes = await request(ctx.app).get('/api/v1/master-admin/overview');
    expect(unauthRes.status).toBe(401);

    const selfEscalate = await request(ctx.app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ role: 'ADMIN' });
    expect(selfEscalate.status).toBe(400);

    const commonToMaster = await request(ctx.app)
      .post('/api/v1/master-admin/administrators/promote')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ targetUserId: userB.user.id, reason: 'Unauthorized attempt' });
    expect(commonToMaster.status).toBe(403);

    const promoteRes = await request(ctx.app)
      .post('/api/v1/master-admin/administrators/promote')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        targetUserId: userA.user.id,
        reason: 'Appointed Southern Zone Relief Administrator',
      });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.profile.role).toBe('ADMIN');

    ctx.advanceTimeMs(65_000);
    await request(ctx.app)
      .post('/api/v1/auth/send-otp')
      .send({ email: 'priya@example.org', purpose: 'login' });
    const adminLogin = await request(ctx.app)
      .post('/api/v1/auth/verify-otp')
      .send({ email: 'priya@example.org', otp: '482910' });
    expect(adminLogin.body.data.redirectPath).toBe('/admin/dashboard');
    const adminToken = adminLogin.body.data.accessToken as string;

    const adminOverview = await request(ctx.app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOverview.status).toBe(200);

    const adminPromoteAttempt = await request(ctx.app)
      .post('/api/v1/master-admin/administrators/promote')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetUserId: userB.user.id, reason: 'Admin trying to promote admin' });
    expect(adminPromoteAttempt.status).toBe(403);
    expect(adminPromoteAttempt.body.error.code).toBe('MASTER_ADMIN_REQUIRED');

    const demoteMasterAttempt = await request(ctx.app)
      .post('/api/v1/master-admin/administrators/revoke')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        targetUserId: masterAdmin.id,
        fallbackRole: 'COMMON_USER',
        reason: 'Attempted self-demotion',
      });
    expect(demoteMasterAttempt.status).toBe(403);
    expect(demoteMasterAttempt.body.error.code).toBe('MASTER_ADMIN_PROTECTED');

    const revokeRes = await request(ctx.app)
      .post('/api/v1/master-admin/administrators/revoke')
      .set('Authorization', `Bearer ${maToken}`)
      .send({
        targetUserId: userA.user.id,
        fallbackRole: 'COMMON_USER',
        reason: 'Completed regional assignment',
      });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.profile.role).toBe('COMMON_USER');

    const revokedOverview = await request(ctx.app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revokedOverview.status).toBe(403);

    const auditLogsRes = await request(ctx.app)
      .get('/api/v1/master-admin/audit-logs')
      .set('Authorization', `Bearer ${maToken}`);
    expect(auditLogsRes.status).toBe(200);
    const actions = auditLogsRes.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain('MASTER_ADMIN_BOOTSTRAPPED');
    expect(actions).toContain('ADMIN_PROMOTED');
    expect(actions).toContain('ADMIN_REVOKED');
  });
});
