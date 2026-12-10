import jwt from 'jsonwebtoken';
import type { AppConfig } from '../config/env.js';
import type { IAuthRepository } from '../repositories/authRepository.js';
import type { AuthenticatedContext, Profile, UserRole } from '../types/auth.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import { signLocalSessionToken } from '../utils/jwt.js';
import type { IOtpService, SendOtpResult } from './otpService.js';

export interface LoginResponse {
  accessToken: string;
  refreshToken?: string;
  user: Profile;
  redirectPath: string;
}

export interface RegistrationOtpVerifiedResponse {
  email: string;
  registrationToken: string;
  expiresInSeconds: number;
}

export interface RegisterProfileInput {
  email: string;
  otp?: string;
  registrationToken?: string;
  fullName: string;
  countryCode?: string;
  phoneNumber?: string;
  preferredLanguage: string;
  locationText: string;
  country: string;
  termsAccepted: true;
}

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'MASTER_ADMIN':
      return '/master-admin/dashboard';
    case 'ADMIN':
      return '/admin/dashboard';
    case 'NGO_ADMIN':
      return '/ngo/dashboard';
    case 'VOLUNTEER':
      return '/volunteer/dashboard';
    case 'COMMON_USER':
    default:
      return '/user/dashboard';
  }
}

export class AuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly repo: IAuthRepository,
    private readonly otpService: IOtpService
  ) {}

  async sendOtp(
    email: string,
    purpose: 'login' | 'register'
  ): Promise<SendOtpResult> {
    const normEmail = email.trim().toLowerCase();
    const existing = await this.repo.findProfileByEmail(normEmail);

    if (purpose === 'register' && existing) {
      throw new ConflictError(
        'An account with this email address already exists. Please sign in instead.',
        'ACCOUNT_ALREADY_EXISTS'
      );
    }

    if (purpose === 'login' && !existing) {
      throw new NotFoundError(
        'No account found for this email address. Please register first.',
        'ACCOUNT_NOT_FOUND'
      );
    }

    return this.otpService.sendOtp(normEmail);
  }

  async verifyOtpAndLogin(
    email: string,
    otp: string,
    meta?: { ipAddress?: string | null; userAgent?: string | null }
  ): Promise<LoginResponse> {
    const normEmail = email.trim().toLowerCase();
    const otpResult = await this.otpService.verifyOtp(normEmail, otp);

    let profile = await this.repo.findProfileByEmail(normEmail);
    if (!profile) {
      profile = await this.repo.findProfileById(otpResult.authUserId);
    }

    if (!profile) {
      throw new NotFoundError(
        'Account profile not found. Please complete registration.',
        'PROFILE_NOT_FOUND'
      );
    }

    if (!profile.isActive) {
      throw new ForbiddenError('This account has been suspended.', 'ACCOUNT_SUSPENDED');
    }

    if (profile.role === 'MASTER_ADMIN') {
      const registry = await this.repo.getMasterAdminRegistry();
      if (!registry || registry.userId !== profile.id) {
        throw new ForbiddenError(
          'Master Admin identity failed registry integrity verification',
          'MASTER_ADMIN_REGISTRY_MISMATCH'
        );
      }
    }

    await this.repo.touchLastLogin(profile.id);
    await this.repo.createAuditLog({
      actorId: profile.id,
      actorRole: profile.role,
      targetType: 'AUTH_SESSION',
      targetId: profile.id,
      action: 'USER_LOGIN',
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    const accessToken =
      otpResult.accessToken ??
      signLocalSessionToken(profile.id, profile.email, this.config);

    return {
      accessToken,
      refreshToken: otpResult.refreshToken,
      user: profile,
      redirectPath: getDashboardPathForRole(profile.role),
    };
  }

  async verifyRegistrationOtp(
    email: string,
    otp: string
  ): Promise<RegistrationOtpVerifiedResponse> {
    const normEmail = email.trim().toLowerCase();
    const existing = await this.repo.findProfileByEmail(normEmail);
    if (existing) {
      throw new ConflictError('An account with this email address already exists.', 'EMAIL_EXISTS');
    }

    const otpResult = await this.otpService.verifyOtp(normEmail, otp);
    const registrationToken = jwt.sign(
      {
        purpose: 'registration',
        email: normEmail,
        authUserId: otpResult.authUserId,
        accessToken: otpResult.accessToken,
        refreshToken: otpResult.refreshToken,
      },
      this.config.BACKEND_JWT_SECRET,
      { expiresIn: '15m' }
    );

    return {
      email: normEmail,
      registrationToken,
      expiresInSeconds: 900,
    };
  }

  async completeRegistration(
    input: RegisterProfileInput,
    meta?: { ipAddress?: string | null; userAgent?: string | null }
  ): Promise<LoginResponse> {
    const normEmail = input.email.trim().toLowerCase();

    const existing = await this.repo.findProfileByEmail(normEmail);
    if (existing) {
      throw new ConflictError('An account with this email address already exists.', 'EMAIL_EXISTS');
    }

    let authUserId: string;
    let accessToken: string | undefined;
    let refreshToken: string | undefined;

    if (input.registrationToken) {
      try {
        const decoded = jwt.verify(
          input.registrationToken,
          this.config.BACKEND_JWT_SECRET
        ) as jwt.JwtPayload;
        if (decoded.purpose !== 'registration' || decoded.email !== normEmail) {
          throw new UnauthorizedError('Invalid registration verification token', 'INVALID_REG_TOKEN');
        }
        authUserId = String(decoded.authUserId);
        accessToken = typeof decoded.accessToken === 'string' ? decoded.accessToken : undefined;
        refreshToken = typeof decoded.refreshToken === 'string' ? decoded.refreshToken : undefined;
      } catch {
        throw new UnauthorizedError(
          'Email verification expired. Please verify your OTP again.',
          'EXPIRED_REG_TOKEN'
        );
      }
    } else if (input.otp) {
      const otpResult = await this.otpService.verifyOtp(normEmail, input.otp);
      authUserId = otpResult.authUserId;
      accessToken = otpResult.accessToken;
      refreshToken = otpResult.refreshToken;
    } else {
      throw new UnauthorizedError('Email OTP verification is required before registration', 'OTP_REQUIRED');
    }

    const cleanPhone = input.phoneNumber ? input.phoneNumber.trim() : null;

    // Security rule: public registration ALWAYS assigns COMMON_USER unconditionally
    const profile = await this.repo.createProfile({
      id: authUserId,
      fullName: input.fullName,
      email: normEmail,
      countryCode: input.countryCode ?? '+91',
      phoneNumber: cleanPhone || null,
      preferredLanguage: input.preferredLanguage,
      locationText: input.locationText,
      country: input.country,
      role: 'COMMON_USER',
      isEmailVerified: true,
      isPhoneVerified: false,
      termsAcceptedAt: new Date().toISOString(),
    });

    await this.repo.createAuditLog({
      actorId: profile.id,
      actorRole: 'COMMON_USER',
      targetType: 'PROFILE',
      targetId: profile.id,
      action: 'USER_REGISTERED',
      newState: { role: 'COMMON_USER', email: profile.email },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    const finalAccessToken =
      accessToken ?? signLocalSessionToken(profile.id, profile.email, this.config);

    return {
      accessToken: finalAccessToken,
      refreshToken,
      user: profile,
      redirectPath: getDashboardPathForRole(profile.role),
    };
  }

  async resolveAuthenticatedContext(userId: string): Promise<AuthenticatedContext> {
    const profile = await this.repo.findProfileById(userId);
    if (!profile) {
      throw new UnauthorizedError('Authenticated user profile not found', 'PROFILE_NOT_FOUND');
    }
    if (!profile.isActive) {
      throw new ForbiddenError('Account is suspended', 'ACCOUNT_SUSPENDED');
    }

    if (profile.role === 'MASTER_ADMIN') {
      const registry = await this.repo.getMasterAdminRegistry();
      if (!registry || registry.userId !== profile.id) {
        throw new ForbiddenError('Master Admin registry mismatch', 'MASTER_ADMIN_REGISTRY_MISMATCH');
      }
    }

    const permissions =
      profile.role === 'ADMIN' ? await this.repo.getAdminPermissions(profile.id) : null;

    return {
      userId: profile.id,
      email: profile.email,
      phoneE164: profile.phoneE164,
      role: profile.role,
      profile,
      permissions,
    };
  }

  async updateOwnProfile(
    userId: string,
    updates: {
      fullName?: string;
      countryCode?: string;
      phoneNumber?: string;
      preferredLanguage?: string;
      locationText?: string;
    }
  ): Promise<Profile> {
    return this.repo.updateOwnProfile(userId, {
      fullName: updates.fullName,
      countryCode: updates.countryCode,
      phoneNumber: updates.phoneNumber === '' ? null : updates.phoneNumber,
      preferredLanguage: updates.preferredLanguage,
      locationText: updates.locationText,
    });
  }
}
