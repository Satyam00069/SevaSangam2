import crypto from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import type { AppConfig } from '../config/env.js';
import type { SupabaseClients } from '../config/supabase.js';
import {
  BadRequestError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../utils/errors.js';

export interface SendOtpResult {
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
  mode: 'supabase' | 'smtp' | 'development';
  devNotice?: string;
  previewUrl?: string;
}

export interface VerifyOtpResult {
  email: string;
  authUserId: string;
  accessToken?: string;
  refreshToken?: string;
}

export interface IOtpService {
  sendOtp(email: string): Promise<SendOtpResult>;
  verifyOtp(email: string, otp: string): Promise<VerifyOtpResult>;
}

interface OtpRecord {
  codeHash: string;
  expiresAtMs: number;
  lastSentAtMs: number;
  attempts: number;
  userId: string;
}

const MAX_VERIFY_ATTEMPTS = 5;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashOtp(email: string, code: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${normalizeEmail(email)}:${code}`)
    .digest('hex');
}

/**
 * Free cryptographic OTP generator + Nodemailer Email OTP delivery.
 * Works with any free SMTP (Gmail App Password, Brevo, Mailtrap) or Ethereal test inbox in dev.
 */
export class SmtpEmailOtpService implements IOtpService {
  private readonly records = new Map<string, OtpRecord>();
  private readonly userIds = new Map<string, string>();
  private transporterPromise: Promise<{ transporter: Transporter; isEthereal: boolean }> | null =
    null;
  private nowFn: () => number;

  constructor(
    private readonly config: AppConfig,
    private readonly customTransporter?: Transporter,
    nowFn: () => number = () => Date.now()
  ) {
    this.nowFn = nowFn;
  }

  public setClock(nowFn: () => number): void {
    this.nowFn = nowFn;
  }

  public bindUserId(email: string, userId: string): void {
    this.userIds.set(normalizeEmail(email), userId);
  }

  private getOrCreateUserId(email: string): string {
    const norm = normalizeEmail(email);
    let id = this.userIds.get(norm);
    if (!id) {
      id = crypto.randomUUID();
      this.userIds.set(norm, id);
    }
    return id;
  }

  private async getTransporter(): Promise<{ transporter: Transporter; isEthereal: boolean }> {
    if (this.customTransporter) {
      return { transporter: this.customTransporter, isEthereal: false };
    }
    if (!this.transporterPromise) {
      this.transporterPromise = (async () => {
        if (this.config.hasSmtpCredentials) {
          const transporter = nodemailer.createTransport({
            host: this.config.SMTP_HOST,
            port: this.config.SMTP_PORT,
            secure: this.config.SMTP_SECURE === 'true',
            auth: {
              user: this.config.SMTP_USER,
              pass: this.config.SMTP_PASS,
            },
          });
          return { transporter, isEthereal: false };
        }

        if (this.config.NODE_ENV === 'production') {
          throw new Error('SMTP credentials are required in production');
        }

        // Zero-cost Ethereal test SMTP inbox in non-production when SMTP_* is not set
        const testAccount = await nodemailer.createTestAccount();
        const transporter = nodemailer.createTransport({
          host: testAccount.smtp.host,
          port: testAccount.smtp.port,
          secure: testAccount.smtp.secure,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass,
          },
        });
        return { transporter, isEthereal: true };
      })();
    }
    return this.transporterPromise;
  }

  async sendOtp(email: string): Promise<SendOtpResult> {
    const norm = normalizeEmail(email);
    const now = this.nowFn();
    const existing = this.records.get(norm);
    const cooldownMs = this.config.OTP_RESEND_COOLDOWN_SECONDS * 1000;

    if (existing && now - existing.lastSentAtMs < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (now - existing.lastSentAtMs)) / 1000);
      throw new TooManyRequestsError(
        `Please wait ${remaining} seconds before requesting another OTP`,
        'OTP_COOLDOWN_ACTIVE'
      );
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const expiresMinutes = Math.round(this.config.OTP_EXPIRY_SECONDS / 60);
    const userId = existing?.userId ?? this.getOrCreateUserId(norm);

    const { transporter, isEthereal } = await this.getTransporter();
    const info = await transporter.sendMail({
      from: this.config.SMTP_FROM || 'Seva Sangam <noreply@sevasangam.org>',
      to: norm,
      subject: `Your Seva Sangam Verification Code: ${otpCode}`,
      text: `Your Seva Sangam 6-digit verification code is ${otpCode}. It expires in ${expiresMinutes} minutes. Never share this code with anyone.`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0F766E;margin:0 0 12px;">Seva Sangam Verification</h2>
          <p style="color:#334155;font-size:14px;">Use the 6-digit code below to verify your email address:</p>
          <div style="margin:20px 0;padding:16px;background:#F8FAFC;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#134E4A;">
            ${otpCode}
          </div>
          <p style="color:#64748b;font-size:12px;">This code expires in ${expiresMinutes} minutes. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });

    this.records.set(norm, {
      codeHash: hashOtp(norm, otpCode, this.config.BACKEND_JWT_SECRET),
      expiresAtMs: now + this.config.OTP_EXPIRY_SECONDS * 1000,
      lastSentAtMs: now,
      attempts: 0,
      userId,
    });

    const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
    if (previewUrl && this.config.NODE_ENV !== 'test') {
      console.info(`[ETHEREAL EMAIL OTP] Preview URL for ${norm}: ${previewUrl}`);
    }

    return {
      email: norm,
      expiresInSeconds: this.config.OTP_EXPIRY_SECONDS,
      resendAvailableInSeconds: this.config.OTP_RESEND_COOLDOWN_SECONDS,
      mode: 'smtp',
      ...(previewUrl ? { previewUrl } : {}),
    };
  }

  async verifyOtp(email: string, otp: string): Promise<VerifyOtpResult> {
    const norm = normalizeEmail(email);
    const now = this.nowFn();
    const record = this.records.get(norm);

    if (!record) {
      throw new UnauthorizedError('No active OTP request found. Please request a new OTP.', 'OTP_NOT_FOUND');
    }

    if (now > record.expiresAtMs) {
      this.records.delete(norm);
      throw new UnauthorizedError('OTP has expired. Please request a new code.', 'OTP_EXPIRED');
    }

    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      this.records.delete(norm);
      throw new TooManyRequestsError(
        'Maximum OTP verification attempts exceeded. Please request a new OTP.',
        'OTP_ATTEMPTS_EXCEEDED'
      );
    }

    const candidateHash = hashOtp(norm, otp, this.config.BACKEND_JWT_SECRET);
    const valid = crypto.timingSafeEqual(
      Buffer.from(candidateHash, 'hex'),
      Buffer.from(record.codeHash, 'hex')
    );

    if (!valid) {
      record.attempts += 1;
      throw new UnauthorizedError('Invalid 6-digit OTP code.', 'INVALID_OTP');
    }

    this.records.delete(norm);

    return {
      email: norm,
      authUserId: record.userId,
    };
  }
}

export class DevelopmentOtpService implements IOtpService {
  private readonly records = new Map<string, OtpRecord>();
  private readonly devUserIds = new Map<string, string>();
  private nowFn: () => number;

  constructor(
    private readonly config: AppConfig,
    nowFn: () => number = () => Date.now()
  ) {
    if (config.NODE_ENV === 'production') {
      throw new Error('DevelopmentOtpService cannot be instantiated in production');
    }
    this.nowFn = nowFn;
  }

  public setClock(nowFn: () => number): void {
    this.nowFn = nowFn;
  }

  public getOrCreateDevUserId(email: string): string {
    const norm = normalizeEmail(email);
    let id = this.devUserIds.get(norm);
    if (!id) {
      id = crypto.randomUUID();
      this.devUserIds.set(norm, id);
    }
    return id;
  }

  public bindDevUserId(email: string, userId: string): void {
    this.devUserIds.set(normalizeEmail(email), userId);
  }

  async sendOtp(email: string): Promise<SendOtpResult> {
    const norm = normalizeEmail(email);
    const now = this.nowFn();
    const existing = this.records.get(norm);
    const cooldownMs = this.config.OTP_RESEND_COOLDOWN_SECONDS * 1000;

    if (existing && now - existing.lastSentAtMs < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (now - existing.lastSentAtMs)) / 1000);
      throw new TooManyRequestsError(
        `Please wait ${remaining} seconds before requesting another OTP`,
        'OTP_COOLDOWN_ACTIVE'
      );
    }

    const otpCode =
      this.config.DEV_OTP_TEST_CODE && /^[0-9]{6}$/.test(this.config.DEV_OTP_TEST_CODE)
        ? this.config.DEV_OTP_TEST_CODE
        : String(crypto.randomInt(100000, 1000000));

    const userId = existing?.userId ?? this.getOrCreateDevUserId(norm);

    this.records.set(norm, {
      codeHash: hashOtp(norm, otpCode, this.config.BACKEND_JWT_SECRET),
      expiresAtMs: now + this.config.OTP_EXPIRY_SECONDS * 1000,
      lastSentAtMs: now,
      attempts: 0,
      userId,
    });

    if (this.config.NODE_ENV !== 'test') {
      console.info(`[DEV EMAIL OTP MODE] Generated OTP for ${norm}: ${otpCode}`);
    }

    return {
      email: norm,
      expiresInSeconds: this.config.OTP_EXPIRY_SECONDS,
      resendAvailableInSeconds: this.config.OTP_RESEND_COOLDOWN_SECONDS,
      mode: 'development',
      devNotice: `Development OTP issued (${otpCode}) — disabled in production`,
    };
  }

  async verifyOtp(email: string, otp: string): Promise<VerifyOtpResult> {
    const norm = normalizeEmail(email);
    const now = this.nowFn();
    const record = this.records.get(norm);

    if (!record) {
      throw new UnauthorizedError('No active OTP request found. Please request a new OTP.', 'OTP_NOT_FOUND');
    }

    if (now > record.expiresAtMs) {
      this.records.delete(norm);
      throw new UnauthorizedError('OTP has expired. Please request a new code.', 'OTP_EXPIRED');
    }

    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      this.records.delete(norm);
      throw new TooManyRequestsError(
        'Maximum OTP verification attempts exceeded. Please request a new OTP.',
        'OTP_ATTEMPTS_EXCEEDED'
      );
    }

    const candidateHash = hashOtp(norm, otp, this.config.BACKEND_JWT_SECRET);
    const valid = crypto.timingSafeEqual(
      Buffer.from(candidateHash, 'hex'),
      Buffer.from(record.codeHash, 'hex')
    );

    if (!valid) {
      record.attempts += 1;
      throw new UnauthorizedError('Invalid 6-digit OTP code.', 'INVALID_OTP');
    }

    this.records.delete(norm);

    return {
      email: norm,
      authUserId: record.userId,
    };
  }
}

export class SupabaseEmailOtpService implements IOtpService {
  private readonly cooldownTracker = new Map<string, number>();

  constructor(
    private readonly config: AppConfig,
    private readonly supabase: SupabaseClients
  ) {}

  async sendOtp(email: string): Promise<SendOtpResult> {
    const norm = normalizeEmail(email);
    const now = Date.now();
    const lastSent = this.cooldownTracker.get(norm);
    const cooldownMs = this.config.OTP_RESEND_COOLDOWN_SECONDS * 1000;

    if (lastSent && now - lastSent < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (now - lastSent)) / 1000);
      throw new TooManyRequestsError(
        `Please wait ${remaining} seconds before requesting another OTP`,
        'OTP_COOLDOWN_ACTIVE'
      );
    }

    const { error } = await this.supabase.publicClient.auth.signInWithOtp({
      email: norm,
      options: {
        shouldCreateUser: true,
      },
    });

    if (error) {
      if (error.status === 429) {
        throw new TooManyRequestsError(error.message, 'OTP_PROVIDER_RATE_LIMIT');
      }
      throw new BadRequestError(
        `Failed to dispatch Email OTP: ${error.message}`,
        'OTP_DELIVERY_FAILED'
      );
    }

    this.cooldownTracker.set(norm, now);

    return {
      email: norm,
      expiresInSeconds: this.config.OTP_EXPIRY_SECONDS,
      resendAvailableInSeconds: this.config.OTP_RESEND_COOLDOWN_SECONDS,
      mode: 'supabase',
    };
  }

  async verifyOtp(email: string, otp: string): Promise<VerifyOtpResult> {
    const norm = normalizeEmail(email);
    const { data, error } = await this.supabase.publicClient.auth.verifyOtp({
      email: norm,
      token: otp,
      type: 'email',
    });

    if (error || !data.user || !data.session) {
      const message = error?.message ?? 'Invalid or expired Email OTP';
      const code = message.toLowerCase().includes('expired') ? 'OTP_EXPIRED' : 'INVALID_OTP';
      throw new UnauthorizedError(message, code);
    }

    return {
      email: norm,
      authUserId: data.user.id,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    };
  }
}
