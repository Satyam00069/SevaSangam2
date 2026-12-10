import crypto from 'node:crypto';
import type { AppConfig } from '../config/env.js';
import type { SupabaseClients } from '../config/supabase.js';
import type {
  AuditLogFilter,
  IAuthRepository,
  PermissionInput,
  PlatformOverviewStats,
  UserSearchFilter,
} from '../repositories/authRepository.js';
import type {
  AdminRoleHistory,
  AdministratorPermissions,
  AuditLog,
  Profile,
  UserRole,
} from '../types/auth.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import type { DevelopmentOtpService, IOtpService, SmtpEmailOtpService } from './otpService.js';

export interface AdministratorWithDetails {
  profile: Profile;
  permissions: AdministratorPermissions | null;
}

export interface BootstrapMasterAdminInput {
  bootstrapSecret: string;
  fullName: string;
  email: string;
  countryCode?: string;
  phoneNumber?: string;
}

const DEFAULT_ADMIN_PERMISSIONS: PermissionInput = {
  canManageDisasters: true,
  canVerifyNgos: true,
  canManageVolunteers: true,
  canMonitorRequests: true,
  canManageResources: true,
  canViewAnalytics: true,
  canPublishAnnouncements: false,
  authorisedRegions: ['ALL'],
};

export class MasterAdminService {
  constructor(
    private readonly config: AppConfig,
    private readonly repo: IAuthRepository,
    private readonly supabase: SupabaseClients | null,
    private readonly otpService?: IOtpService
  ) {}

  private bindOtpIdentity(email: string, userId: string): void {
    if (!this.otpService) return;
    if ('bindDevUserId' in this.otpService) {
      (this.otpService as DevelopmentOtpService).bindDevUserId(email, userId);
    } else if ('bindUserId' in this.otpService) {
      (this.otpService as SmtpEmailOtpService).bindUserId(email, userId);
    }
  }

  async bootstrapMasterAdmin(input: BootstrapMasterAdminInput): Promise<Profile> {
    const expectedSecret = this.config.MASTER_ADMIN_BOOTSTRAP_SECRET;
    if (!expectedSecret || expectedSecret.length < 16) {
      throw new ForbiddenError(
        'MASTER_ADMIN_BOOTSTRAP_SECRET must be configured (min 16 characters)',
        'BOOTSTRAP_SECRET_UNCONFIGURED'
      );
    }

    const secretMatches =
      input.bootstrapSecret.length === expectedSecret.length &&
      crypto.timingSafeEqual(
        Buffer.from(input.bootstrapSecret, 'utf8'),
        Buffer.from(expectedSecret, 'utf8')
      );

    if (!secretMatches) {
      throw new ForbiddenError('Invalid Master Admin bootstrap secret', 'INVALID_BOOTSTRAP_SECRET');
    }

    const normEmail = input.email.trim().toLowerCase();
    if (!normEmail || !normEmail.includes('@')) {
      throw new BadRequestError('Valid MASTER_ADMIN_EMAIL is required for bootstrap');
    }

    const cc = input.countryCode ?? '+91';
    const phoneNum = input.phoneNumber?.trim() || null;
    const phoneE164 = phoneNum ? `${cc}${phoneNum}` : null;

    const existingRegistry = await this.repo.getMasterAdminRegistry();

    if (existingRegistry) {
      if (existingRegistry.email.toLowerCase() === normEmail) {
        const existingProfile = await this.repo.findProfileById(existingRegistry.userId);
        if (existingProfile) {
          this.bindOtpIdentity(normEmail, existingProfile.id);
          return existingProfile;
        }
      }
      throw new ConflictError(
        'A Master Admin account is already locked in master_admin_registry. Multiple Master Admins are forbidden.',
        'MASTER_ADMIN_ALREADY_EXISTS'
      );
    }

    let userId: string;
    const existingProfile = await this.repo.findProfileByEmail(normEmail);

    if (existingProfile) {
      userId = existingProfile.id;
      await this.repo.setProfileRole(userId, 'MASTER_ADMIN');
    } else {
      if (this.supabase) {
        const { data: createdAuth, error } = await this.supabase.admin.auth.admin.createUser({
          email: normEmail,
          email_confirm: true,
          phone: phoneE164 ?? undefined,
          phone_confirm: Boolean(phoneE164),
          user_metadata: {
            full_name: input.fullName,
            bootstrapped_master_admin: true,
          },
        });
        if (error || !createdAuth.user) {
          throw new Error(
            `Failed to create Supabase Auth Master Admin identity: ${error?.message ?? 'unknown'}`
          );
        }
        userId = createdAuth.user.id;
      } else {
        userId = crypto.randomUUID();
      }

      await this.repo.createProfile({
        id: userId,
        fullName: input.fullName,
        email: normEmail,
        countryCode: cc,
        phoneNumber: phoneNum,
        preferredLanguage: 'en',
        locationText: 'National Headquarters',
        country: 'IN',
        role: 'MASTER_ADMIN',
        isEmailVerified: true,
        isPhoneVerified: Boolean(phoneNum),
        termsAcceptedAt: new Date().toISOString(),
      });
    }

    this.bindOtpIdentity(normEmail, userId);

    await this.repo.registerMasterAdmin(
      userId,
      normEmail,
      phoneE164,
      'protected-bootstrap-script'
    );

    await this.repo.createRoleHistory({
      actorId: userId,
      targetUserId: userId,
      previousRole: existingProfile?.role ?? 'COMMON_USER',
      newRole: 'MASTER_ADMIN',
      actionType: 'BOOTSTRAP',
      reason: 'One-time protected Master Admin initialization',
    });

    await this.repo.createAuditLog({
      actorId: userId,
      actorRole: 'MASTER_ADMIN',
      targetType: 'MASTER_ADMIN_REGISTRY',
      targetId: userId,
      action: 'MASTER_ADMIN_BOOTSTRAPPED',
      newState: { email: normEmail, role: 'MASTER_ADMIN' },
      reason: 'Initial protected bootstrap',
    });

    const profile = await this.repo.findProfileById(userId);
    if (!profile) throw new Error('Master Admin profile missing after bootstrap');
    return profile;
  }

  async getOverviewStats(): Promise<PlatformOverviewStats> {
    return this.repo.getPlatformOverviewStats();
  }

  async listUsers(filter: UserSearchFilter): Promise<Profile[]> {
    return this.repo.listProfiles(filter);
  }

  async listAdministrators(): Promise<{
    administrators: AdministratorWithDetails[];
    history: AdminRoleHistory[];
  }> {
    const [masterAdmins, admins, history] = await Promise.all([
      this.repo.listProfiles({ role: 'MASTER_ADMIN' }),
      this.repo.listProfiles({ role: 'ADMIN' }),
      this.repo.listRoleHistory(50),
    ]);

    const combined = [...masterAdmins, ...admins];
    const administrators = await Promise.all(
      combined.map(async (profile) => ({
        profile,
        permissions:
          profile.role === 'ADMIN' ? await this.repo.getAdminPermissions(profile.id) : null,
      }))
    );

    return { administrators, history };
  }

  async promoteToAdmin(
    actor: Profile,
    targetUserId: string,
    reason: string,
    permissions: PermissionInput = DEFAULT_ADMIN_PERMISSIONS,
    meta?: { ipAddress?: string | null; userAgent?: string | null }
  ): Promise<AdministratorWithDetails> {
    if (actor.role !== 'MASTER_ADMIN') {
      throw new ForbiddenError('Only the Master Admin can promote administrators', 'MASTER_ADMIN_REQUIRED');
    }

    if (actor.id === targetUserId) {
      throw new ForbiddenError('Users cannot modify their own role', 'SELF_ROLE_MODIFICATION_FORBIDDEN');
    }

    const target = await this.repo.findProfileById(targetUserId);
    if (!target) {
      throw new NotFoundError('Target user not found', 'USER_NOT_FOUND');
    }

    if (!target.isEmailVerified || !target.isActive) {
      throw new BadRequestError(
        'Only active, email-verified users are eligible for administrator promotion',
        'USER_NOT_ELIGIBLE'
      );
    }

    if (target.role === 'MASTER_ADMIN') {
      throw new ForbiddenError('Master Admin role cannot be modified', 'MASTER_ADMIN_PROTECTED');
    }

    if (target.role === 'ADMIN') {
      throw new ConflictError('User is already an ADMIN', 'ALREADY_ADMIN');
    }

    const previousRole = target.role;
    const updatedProfile = await this.repo.setProfileRole(target.id, 'ADMIN');
    const savedPermissions = await this.repo.upsertAdminPermissions(
      target.id,
      actor.id,
      permissions
    );

    await this.repo.createRoleHistory({
      actorId: actor.id,
      targetUserId: target.id,
      previousRole,
      newRole: 'ADMIN',
      actionType: 'PROMOTE',
      reason,
      permissionsSnapshot: savedPermissions as unknown as Record<string, unknown>,
    });

    await this.repo.createAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      targetType: 'PROFILE',
      targetId: target.id,
      action: 'ADMIN_PROMOTED',
      previousState: { role: previousRole },
      newState: { role: 'ADMIN', permissions: savedPermissions },
      reason,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      profile: updatedProfile,
      permissions: savedPermissions,
    };
  }

  async revokeAdmin(
    actor: Profile,
    targetUserId: string,
    fallbackRole: Extract<UserRole, 'COMMON_USER' | 'NGO_ADMIN' | 'VOLUNTEER'>,
    reason: string,
    meta?: { ipAddress?: string | null; userAgent?: string | null }
  ): Promise<Profile> {
    if (actor.role !== 'MASTER_ADMIN') {
      throw new ForbiddenError('Only the Master Admin can revoke administrator privileges', 'MASTER_ADMIN_REQUIRED');
    }

    if (actor.id === targetUserId) {
      throw new ForbiddenError('Master Admin cannot demote themselves through ordinary operations', 'MASTER_ADMIN_PROTECTED');
    }

    const target = await this.repo.findProfileById(targetUserId);
    if (!target) {
      throw new NotFoundError('Target user not found', 'USER_NOT_FOUND');
    }

    if (target.role === 'MASTER_ADMIN') {
      throw new ForbiddenError(
        'MASTER_ADMIN account is protected from demotion or removal',
        'MASTER_ADMIN_PROTECTED'
      );
    }

    if (target.role !== 'ADMIN') {
      throw new BadRequestError('Target user is not currently an ADMIN', 'NOT_AN_ADMIN');
    }

    const updatedProfile = await this.repo.setProfileRole(target.id, fallbackRole);
    await this.repo.deleteAdminPermissions(target.id);

    await this.repo.createRoleHistory({
      actorId: actor.id,
      targetUserId: target.id,
      previousRole: 'ADMIN',
      newRole: fallbackRole,
      actionType: 'REVOKE',
      reason,
    });

    await this.repo.createAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      targetType: 'PROFILE',
      targetId: target.id,
      action: 'ADMIN_REVOKED',
      previousState: { role: 'ADMIN' },
      newState: { role: fallbackRole },
      reason,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return updatedProfile;
  }

  async updatePermissions(
    actor: Profile,
    targetUserId: string,
    permissions: PermissionInput,
    reason: string,
    meta?: { ipAddress?: string | null; userAgent?: string | null }
  ): Promise<AdministratorPermissions> {
    if (actor.role !== 'MASTER_ADMIN') {
      throw new ForbiddenError('Only the Master Admin can modify administrator permissions', 'MASTER_ADMIN_REQUIRED');
    }

    const target = await this.repo.findProfileById(targetUserId);
    if (!target) {
      throw new NotFoundError('Target administrator not found', 'USER_NOT_FOUND');
    }

    if (target.role !== 'ADMIN') {
      throw new BadRequestError('Permissions can only be assigned to ADMIN accounts', 'NOT_AN_ADMIN');
    }

    const previousPermissions = await this.repo.getAdminPermissions(target.id);
    const updated = await this.repo.upsertAdminPermissions(target.id, actor.id, permissions);

    await this.repo.createRoleHistory({
      actorId: actor.id,
      targetUserId: target.id,
      previousRole: 'ADMIN',
      newRole: 'ADMIN',
      actionType: 'PERMISSION_UPDATE',
      reason,
      permissionsSnapshot: updated as unknown as Record<string, unknown>,
    });

    await this.repo.createAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      targetType: 'ADMINISTRATOR_PERMISSIONS',
      targetId: target.id,
      action: 'ADMIN_PERMISSIONS_UPDATED',
      previousState: previousPermissions as unknown as Record<string, unknown> | null,
      newState: updated as unknown as Record<string, unknown>,
      reason,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return updated;
  }

  async listAuditLogs(filter: AuditLogFilter): Promise<AuditLog[]> {
    return this.repo.listAuditLogs(filter);
  }
}
