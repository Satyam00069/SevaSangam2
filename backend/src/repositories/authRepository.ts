import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminRoleHistory,
  AdministratorPermissions,
  AuditLog,
  MasterAdminRegistryEntry,
  Profile,
  UserRole,
} from '../types/auth.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

export interface CreateProfileInput {
  id: string;
  fullName: string;
  email: string;
  countryCode: string;
  phoneNumber: string | null;
  preferredLanguage: string;
  locationText: string | null;
  country: string;
  role: UserRole;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  termsAcceptedAt: string | null;
}

export interface PermissionInput {
  canManageDisasters: boolean;
  canVerifyNgos: boolean;
  canManageVolunteers: boolean;
  canMonitorRequests: boolean;
  canManageResources: boolean;
  canViewAnalytics: boolean;
  canPublishAnnouncements: boolean;
  authorisedRegions: string[];
}

export interface CreateAuditLogInput {
  actorId: string | null;
  actorRole: UserRole | null;
  targetType: string;
  targetId: string;
  action: string;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface CreateRoleHistoryInput {
  actorId: string;
  targetUserId: string;
  previousRole: UserRole;
  newRole: UserRole;
  actionType: 'PROMOTE' | 'REVOKE' | 'PERMISSION_UPDATE' | 'BOOTSTRAP';
  reason: string;
  permissionsSnapshot?: Record<string, unknown> | null;
}

export interface UserSearchFilter {
  query?: string;
  role?: UserRole;
  verifiedOnly?: boolean;
}

export interface AuditLogFilter {
  action?: string;
  actorId?: string;
  limit?: number;
}

export interface PlatformOverviewStats {
  totalUsers: number;
  verifiedUsers: number;
  activeAdmins: number;
  ngoAdmins: number;
  volunteers: number;
  pendingNgos: number;
  verifiedNgos: number;
  activeDisasters: number;
  totalAuditEvents: number;
}

export interface IAuthRepository {
  findProfileById(id: string): Promise<Profile | null>;
  findProfileByEmail(email: string): Promise<Profile | null>;
  createProfile(input: CreateProfileInput): Promise<Profile>;
  updateOwnProfile(
    userId: string,
    updates: Partial<
      Pick<Profile, 'fullName' | 'countryCode' | 'phoneNumber' | 'preferredLanguage' | 'locationText'>
    >
  ): Promise<Profile>;
  touchLastLogin(userId: string): Promise<void>;
  setProfileRole(userId: string, newRole: UserRole): Promise<Profile>;
  listProfiles(filter: UserSearchFilter): Promise<Profile[]>;

  getMasterAdminRegistry(): Promise<MasterAdminRegistryEntry | null>;
  registerMasterAdmin(
    userId: string,
    email: string,
    phoneE164: string | null,
    bootstrappedBy: string
  ): Promise<MasterAdminRegistryEntry>;

  getAdminPermissions(userId: string): Promise<AdministratorPermissions | null>;
  upsertAdminPermissions(
    userId: string,
    grantedBy: string,
    permissions: PermissionInput
  ): Promise<AdministratorPermissions>;
  deleteAdminPermissions(userId: string): Promise<void>;

  createRoleHistory(input: CreateRoleHistoryInput): Promise<AdminRoleHistory>;
  listRoleHistory(limit?: number): Promise<AdminRoleHistory[]>;

  createAuditLog(input: CreateAuditLogInput): Promise<AuditLog>;
  listAuditLogs(filter: AuditLogFilter): Promise<AuditLog[]>;

  getPlatformOverviewStats(): Promise<PlatformOverviewStats>;
}

function mapProfileRow(row: Record<string, unknown>): Profile {
  const cc = String(row.country_code ?? '+91');
  const phone = row.phone_number ? String(row.phone_number) : null;
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email ?? ''),
    countryCode: cc,
    phoneNumber: phone,
    phoneE164: row.phone_e164 ? String(row.phone_e164) : phone ? `${cc}${phone}` : null,
    preferredLanguage: String(row.preferred_language ?? 'en'),
    locationText: row.location_text ? String(row.location_text) : null,
    country: String(row.country ?? 'IN'),
    role: row.role as UserRole,
    isEmailVerified: Boolean(row.is_email_verified),
    isPhoneVerified: Boolean(row.is_phone_verified),
    isActive: Boolean(row.is_active),
    termsAcceptedAt: row.terms_accepted_at ? String(row.terms_accepted_at) : null,
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPermissionsRow(row: Record<string, unknown>): AdministratorPermissions {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    canManageDisasters: Boolean(row.can_manage_disasters),
    canVerifyNgos: Boolean(row.can_verify_ngos),
    canManageVolunteers: Boolean(row.can_manage_volunteers),
    canMonitorRequests: Boolean(row.can_monitor_requests),
    canManageResources: Boolean(row.can_manage_resources),
    canViewAnalytics: Boolean(row.can_view_analytics),
    canPublishAnnouncements: Boolean(row.can_publish_announcements),
    authorisedRegions: Array.isArray(row.authorised_regions)
      ? row.authorised_regions.map(String)
      : ['ALL'],
    grantedBy: String(row.granted_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseAuthRepository implements IAuthRepository {
  constructor(private readonly admin: SupabaseClient) {}

  async findProfileById(id: string): Promise<Profile | null> {
    const { data, error } = await this.admin
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase findProfileById failed: ${error.message}`);
    return data ? mapProfileRow(data) : null;
  }

  async findProfileByEmail(email: string): Promise<Profile | null> {
    const norm = email.trim().toLowerCase();
    const { data, error } = await this.admin
      .from('profiles')
      .select('*')
      .ilike('email', norm)
      .maybeSingle();

    if (error) throw new Error(`Supabase findProfileByEmail failed: ${error.message}`);
    return data ? mapProfileRow(data) : null;
  }

  async createProfile(input: CreateProfileInput): Promise<Profile> {
    const { data, error } = await this.admin
      .from('profiles')
      .insert({
        id: input.id,
        full_name: input.fullName,
        email: input.email.trim().toLowerCase(),
        country_code: input.countryCode,
        phone_number: input.phoneNumber,
        preferred_language: input.preferredLanguage,
        location_text: input.locationText,
        country: input.country,
        role: input.role,
        is_email_verified: input.isEmailVerified,
        is_phone_verified: input.isPhoneVerified,
        terms_accepted_at: input.termsAcceptedAt,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
      }
      throw new Error(`Supabase createProfile failed: ${error.message}`);
    }
    return mapProfileRow(data);
  }

  async updateOwnProfile(
    userId: string,
    updates: Partial<
      Pick<Profile, 'fullName' | 'countryCode' | 'phoneNumber' | 'preferredLanguage' | 'locationText'>
    >
  ): Promise<Profile> {
    const patch: Record<string, unknown> = {};
    if (updates.fullName !== undefined) patch.full_name = updates.fullName;
    if (updates.countryCode !== undefined) patch.country_code = updates.countryCode;
    if (updates.phoneNumber !== undefined) patch.phone_number = updates.phoneNumber;
    if (updates.preferredLanguage !== undefined) patch.preferred_language = updates.preferredLanguage;
    if (updates.locationText !== undefined) patch.location_text = updates.locationText;

    const { data, error } = await this.admin
      .from('profiles')
      .update(patch)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw new Error(`Supabase updateOwnProfile failed: ${error.message}`);
    return mapProfileRow(data);
  }

  async touchLastLogin(userId: string): Promise<void> {
    await this.admin
      .from('profiles')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', userId);
  }

  async setProfileRole(userId: string, newRole: UserRole): Promise<Profile> {
    const existing = await this.findProfileById(userId);
    if (!existing) throw new NotFoundError('Target user not found');
    if (existing.role === 'MASTER_ADMIN' && newRole !== 'MASTER_ADMIN') {
      throw new ForbiddenError(
        'MASTER_ADMIN account cannot be demoted through ordinary operations',
        'MASTER_ADMIN_PROTECTED'
      );
    }

    const { data, error } = await this.admin
      .from('profiles')
      .update({ role: newRole })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw new Error(`Supabase setProfileRole failed: ${error.message}`);
    return mapProfileRow(data);
  }

  async listProfiles(filter: UserSearchFilter): Promise<Profile[]> {
    let query = this.admin.from('profiles').select('*').order('created_at', { ascending: false });
    if (filter.role) query = query.eq('role', filter.role);
    if (filter.verifiedOnly) query = query.eq('is_email_verified', true);
    if (filter.query && filter.query.trim()) {
      const q = filter.query.trim();
      query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone_e164.ilike.%${q}%`);
    }

    const { data, error } = await query.limit(100);
    if (error) throw new Error(`Supabase listProfiles failed: ${error.message}`);
    return (data ?? []).map(mapProfileRow);
  }

  async getMasterAdminRegistry(): Promise<MasterAdminRegistryEntry | null> {
    const { data, error } = await this.admin
      .from('master_admin_registry')
      .select('*')
      .maybeSingle();

    if (error) throw new Error(`Supabase getMasterAdminRegistry failed: ${error.message}`);
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      email: String(data.email ?? ''),
      phoneE164: data.phone_e164 ? String(data.phone_e164) : null,
      bootstrappedBy: String(data.bootstrapped_by),
      bootstrappedAt: String(data.bootstrapped_at),
      isLocked: Boolean(data.is_locked),
    };
  }

  async registerMasterAdmin(
    userId: string,
    email: string,
    phoneE164: string | null,
    bootstrappedBy: string
  ): Promise<MasterAdminRegistryEntry> {
    const { data, error } = await this.admin
      .from('master_admin_registry')
      .insert({
        user_id: userId,
        email: email.trim().toLowerCase(),
        phone_e164: phoneE164,
        singleton_guard: true,
        bootstrapped_by: bootstrappedBy,
        is_locked: true,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictError('A Master Admin is already registered', 'MASTER_ADMIN_EXISTS');
      }
      throw new Error(`Supabase registerMasterAdmin failed: ${error.message}`);
    }

    return {
      id: String(data.id),
      userId: String(data.user_id),
      email: String(data.email ?? email),
      phoneE164: data.phone_e164 ? String(data.phone_e164) : null,
      bootstrappedBy: String(data.bootstrapped_by),
      bootstrappedAt: String(data.bootstrapped_at),
      isLocked: Boolean(data.is_locked),
    };
  }

  async getAdminPermissions(userId: string): Promise<AdministratorPermissions | null> {
    const { data, error } = await this.admin
      .from('administrator_permissions')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(`Supabase getAdminPermissions failed: ${error.message}`);
    return data ? mapPermissionsRow(data) : null;
  }

  async upsertAdminPermissions(
    userId: string,
    grantedBy: string,
    permissions: PermissionInput
  ): Promise<AdministratorPermissions> {
    const { data, error } = await this.admin
      .from('administrator_permissions')
      .upsert(
        {
          user_id: userId,
          granted_by: grantedBy,
          can_manage_disasters: permissions.canManageDisasters,
          can_verify_ngos: permissions.canVerifyNgos,
          can_manage_volunteers: permissions.canManageVolunteers,
          can_monitor_requests: permissions.canMonitorRequests,
          can_manage_resources: permissions.canManageResources,
          can_view_analytics: permissions.canViewAnalytics,
          can_publish_announcements: permissions.canPublishAnnouncements,
          authorised_regions: permissions.authorisedRegions,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (error) throw new Error(`Supabase upsertAdminPermissions failed: ${error.message}`);
    return mapPermissionsRow(data);
  }

  async deleteAdminPermissions(userId: string): Promise<void> {
    const { error } = await this.admin
      .from('administrator_permissions')
      .delete()
      .eq('user_id', userId);
    if (error) throw new Error(`Supabase deleteAdminPermissions failed: ${error.message}`);
  }

  async createRoleHistory(input: CreateRoleHistoryInput): Promise<AdminRoleHistory> {
    const { data, error } = await this.admin
      .from('admin_role_history')
      .insert({
        actor_id: input.actorId,
        target_user_id: input.targetUserId,
        previous_role: input.previousRole,
        new_role: input.newRole,
        action_type: input.actionType,
        reason: input.reason,
        permissions_snapshot: input.permissionsSnapshot ?? null,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createRoleHistory failed: ${error.message}`);
    return {
      id: String(data.id),
      actorId: String(data.actor_id),
      targetUserId: String(data.target_user_id),
      previousRole: data.previous_role as UserRole,
      newRole: data.new_role as UserRole,
      actionType: data.action_type,
      reason: String(data.reason),
      permissionsSnapshot: (data.permissions_snapshot as Record<string, unknown>) ?? null,
      createdAt: String(data.created_at),
    };
  }

  async listRoleHistory(limit = 50): Promise<AdminRoleHistory[]> {
    const { data, error } = await this.admin
      .from('admin_role_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(`Supabase listRoleHistory failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      actorId: String(row.actor_id),
      targetUserId: String(row.target_user_id),
      previousRole: row.previous_role as UserRole,
      newRole: row.new_role as UserRole,
      actionType: row.action_type,
      reason: String(row.reason),
      permissionsSnapshot: (row.permissions_snapshot as Record<string, unknown>) ?? null,
      createdAt: String(row.created_at),
    }));
  }

  async createAuditLog(input: CreateAuditLogInput): Promise<AuditLog> {
    const { data, error } = await this.admin
      .from('audit_logs')
      .insert({
        actor_id: input.actorId,
        actor_role: input.actorRole,
        target_type: input.targetType,
        target_id: input.targetId,
        action: input.action,
        previous_state: input.previousState ?? null,
        new_state: input.newState ?? null,
        reason: input.reason ?? null,
        ip_address: input.ipAddress ?? null,
        user_agent: input.userAgent ?? null,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createAuditLog failed: ${error.message}`);
    return {
      id: String(data.id),
      actorId: data.actor_id ? String(data.actor_id) : null,
      actorRole: (data.actor_role as UserRole) ?? null,
      targetType: String(data.target_type),
      targetId: String(data.target_id),
      action: String(data.action),
      previousState: (data.previous_state as Record<string, unknown>) ?? null,
      newState: (data.new_state as Record<string, unknown>) ?? null,
      reason: data.reason ? String(data.reason) : null,
      ipAddress: data.ip_address ? String(data.ip_address) : null,
      userAgent: data.user_agent ? String(data.user_agent) : null,
      createdAt: String(data.created_at),
    };
  }

  async listAuditLogs(filter: AuditLogFilter): Promise<AuditLog[]> {
    let query = this.admin
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(filter.limit ?? 100);

    if (filter.action) query = query.eq('action', filter.action);
    if (filter.actorId) query = query.eq('actor_id', filter.actorId);

    const { data, error } = await query;
    if (error) throw new Error(`Supabase listAuditLogs failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      actorId: row.actor_id ? String(row.actor_id) : null,
      actorRole: (row.actor_role as UserRole) ?? null,
      targetType: String(row.target_type),
      targetId: String(row.target_id),
      action: String(row.action),
      previousState: (row.previous_state as Record<string, unknown>) ?? null,
      newState: (row.new_state as Record<string, unknown>) ?? null,
      reason: row.reason ? String(row.reason) : null,
      ipAddress: row.ip_address ? String(row.ip_address) : null,
      userAgent: row.user_agent ? String(row.user_agent) : null,
      createdAt: String(row.created_at),
    }));
  }

  async getPlatformOverviewStats(): Promise<PlatformOverviewStats> {
    const [
      usersRes,
      verifiedRes,
      adminsRes,
      ngoAdminsRes,
      volunteersRes,
      pendingNgosRes,
      verifiedNgosRes,
      disastersRes,
      auditsRes,
    ] = await Promise.all([
      this.admin.from('profiles').select('id', { count: 'exact', head: true }),
      this.admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('is_email_verified', true),
      this.admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'ADMIN'),
      this.admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'NGO_ADMIN'),
      this.admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'VOLUNTEER'),
      this.admin
        .from('ngos')
        .select('id', { count: 'exact', head: true })
        .eq('verification_status', 'PENDING'),
      this.admin
        .from('ngos')
        .select('id', { count: 'exact', head: true })
        .eq('verification_status', 'VERIFIED'),
      this.admin.from('disasters').select('id', { count: 'exact', head: true }).eq('is_active', true),
      this.admin.from('audit_logs').select('id', { count: 'exact', head: true }),
    ]);

    return {
      totalUsers: usersRes.count ?? 0,
      verifiedUsers: verifiedRes.count ?? 0,
      activeAdmins: adminsRes.count ?? 0,
      ngoAdmins: ngoAdminsRes.count ?? 0,
      volunteers: volunteersRes.count ?? 0,
      pendingNgos: pendingNgosRes.count ?? 0,
      verifiedNgos: verifiedNgosRes.count ?? 0,
      activeDisasters: disastersRes.count ?? 0,
      totalAuditEvents: auditsRes.count ?? 0,
    };
  }
}

export class InMemoryAuthRepository implements IAuthRepository {
  private profiles = new Map<string, Profile>();
  private emailIndex = new Map<string, string>();
  private masterAdminRegistry: MasterAdminRegistryEntry | null = null;
  private adminPermissions = new Map<string, AdministratorPermissions>();
  private roleHistory: AdminRoleHistory[] = [];
  private auditLogs: AuditLog[] = [];

  async findProfileById(id: string): Promise<Profile | null> {
    const p = this.profiles.get(id);
    return p ? { ...p } : null;
  }

  async findProfileByEmail(email: string): Promise<Profile | null> {
    const id = this.emailIndex.get(email.trim().toLowerCase());
    if (!id) return null;
    return this.findProfileById(id);
  }

  async createProfile(input: CreateProfileInput): Promise<Profile> {
    const normEmail = input.email.trim().toLowerCase();
    if (this.emailIndex.has(normEmail)) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
    }
    if (input.role === 'MASTER_ADMIN' && this.masterAdminRegistry) {
      throw new ConflictError('Multiple MASTER_ADMIN accounts are prohibited', 'MASTER_ADMIN_EXISTS');
    }

    const now = new Date().toISOString();
    const phoneE164 = input.phoneNumber ? `${input.countryCode}${input.phoneNumber}` : null;
    const profile: Profile = {
      id: input.id,
      fullName: input.fullName,
      email: normEmail,
      countryCode: input.countryCode,
      phoneNumber: input.phoneNumber,
      phoneE164,
      preferredLanguage: input.preferredLanguage,
      locationText: input.locationText,
      country: input.country,
      role: input.role,
      isEmailVerified: input.isEmailVerified,
      isPhoneVerified: input.isPhoneVerified,
      isActive: true,
      termsAcceptedAt: input.termsAcceptedAt,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.profiles.set(profile.id, profile);
    this.emailIndex.set(normEmail, profile.id);
    return { ...profile };
  }

  async updateOwnProfile(
    userId: string,
    updates: Partial<
      Pick<Profile, 'fullName' | 'countryCode' | 'phoneNumber' | 'preferredLanguage' | 'locationText'>
    >
  ): Promise<Profile> {
    const existing = this.profiles.get(userId);
    if (!existing) throw new NotFoundError('Profile not found');

    const cc = updates.countryCode ?? existing.countryCode;
    const phone = updates.phoneNumber !== undefined ? updates.phoneNumber : existing.phoneNumber;

    const updated: Profile = {
      ...existing,
      fullName: updates.fullName ?? existing.fullName,
      countryCode: cc,
      phoneNumber: phone,
      phoneE164: phone ? `${cc}${phone}` : null,
      preferredLanguage: updates.preferredLanguage ?? existing.preferredLanguage,
      locationText: updates.locationText !== undefined ? updates.locationText : existing.locationText,
      updatedAt: new Date().toISOString(),
    };
    this.profiles.set(userId, updated);
    return { ...updated };
  }

  async touchLastLogin(userId: string): Promise<void> {
    const existing = this.profiles.get(userId);
    if (existing) {
      this.profiles.set(userId, { ...existing, lastLoginAt: new Date().toISOString() });
    }
  }

  async setProfileRole(userId: string, newRole: UserRole): Promise<Profile> {
    const existing = this.profiles.get(userId);
    if (!existing) throw new NotFoundError('Target user not found');

    if (existing.role === 'MASTER_ADMIN' && newRole !== 'MASTER_ADMIN') {
      throw new ForbiddenError(
        'MASTER_ADMIN account cannot be demoted through ordinary operations',
        'MASTER_ADMIN_PROTECTED'
      );
    }

    if (
      newRole === 'MASTER_ADMIN' &&
      this.masterAdminRegistry &&
      this.masterAdminRegistry.userId !== userId
    ) {
      throw new ConflictError('Multiple MASTER_ADMIN accounts are prohibited', 'MASTER_ADMIN_EXISTS');
    }

    const updated: Profile = {
      ...existing,
      role: newRole,
      updatedAt: new Date().toISOString(),
    };
    this.profiles.set(userId, updated);
    return { ...updated };
  }

  async listProfiles(filter: UserSearchFilter): Promise<Profile[]> {
    let items = Array.from(this.profiles.values());
    if (filter.role) items = items.filter((p) => p.role === filter.role);
    if (filter.verifiedOnly) items = items.filter((p) => p.isEmailVerified);
    if (filter.query && filter.query.trim()) {
      const q = filter.query.trim().toLowerCase();
      items = items.filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          (p.phoneE164 && p.phoneE164.toLowerCase().includes(q))
      );
    }
    return items
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ ...p }));
  }

  async getMasterAdminRegistry(): Promise<MasterAdminRegistryEntry | null> {
    return this.masterAdminRegistry ? { ...this.masterAdminRegistry } : null;
  }

  async registerMasterAdmin(
    userId: string,
    email: string,
    phoneE164: string | null,
    bootstrappedBy: string
  ): Promise<MasterAdminRegistryEntry> {
    if (this.masterAdminRegistry) {
      throw new ConflictError('A Master Admin is already registered', 'MASTER_ADMIN_EXISTS');
    }
    this.masterAdminRegistry = {
      id: crypto.randomUUID(),
      userId,
      email: email.trim().toLowerCase(),
      phoneE164,
      bootstrappedBy,
      bootstrappedAt: new Date().toISOString(),
      isLocked: true,
    };
    return { ...this.masterAdminRegistry };
  }

  async getAdminPermissions(userId: string): Promise<AdministratorPermissions | null> {
    const perms = this.adminPermissions.get(userId);
    return perms ? { ...perms } : null;
  }

  async upsertAdminPermissions(
    userId: string,
    grantedBy: string,
    permissions: PermissionInput
  ): Promise<AdministratorPermissions> {
    const now = new Date().toISOString();
    const existing = this.adminPermissions.get(userId);
    const entry: AdministratorPermissions = {
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      canManageDisasters: permissions.canManageDisasters,
      canVerifyNgos: permissions.canVerifyNgos,
      canManageVolunteers: permissions.canManageVolunteers,
      canMonitorRequests: permissions.canMonitorRequests,
      canManageResources: permissions.canManageResources,
      canViewAnalytics: permissions.canViewAnalytics,
      canPublishAnnouncements: permissions.canPublishAnnouncements,
      authorisedRegions: [...permissions.authorisedRegions],
      grantedBy,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.adminPermissions.set(userId, entry);
    return { ...entry };
  }

  async deleteAdminPermissions(userId: string): Promise<void> {
    this.adminPermissions.delete(userId);
  }

  async createRoleHistory(input: CreateRoleHistoryInput): Promise<AdminRoleHistory> {
    const actor = this.profiles.get(input.actorId);
    const target = this.profiles.get(input.targetUserId);
    const entry: AdminRoleHistory = {
      id: crypto.randomUUID(),
      actorId: input.actorId,
      actorName: actor?.fullName,
      targetUserId: input.targetUserId,
      targetUserName: target?.fullName,
      previousRole: input.previousRole,
      newRole: input.newRole,
      actionType: input.actionType,
      reason: input.reason,
      permissionsSnapshot: input.permissionsSnapshot ?? null,
      createdAt: new Date().toISOString(),
    };
    this.roleHistory.unshift(entry);
    return { ...entry };
  }

  async listRoleHistory(limit = 50): Promise<AdminRoleHistory[]> {
    return this.roleHistory.slice(0, limit).map((item) => ({ ...item }));
  }

  async createAuditLog(input: CreateAuditLogInput): Promise<AuditLog> {
    const actor = input.actorId ? this.profiles.get(input.actorId) : null;
    const entry: AuditLog = {
      id: crypto.randomUUID(),
      actorId: input.actorId,
      actorName: actor?.fullName ?? null,
      actorRole: input.actorRole,
      targetType: input.targetType,
      targetId: input.targetId,
      action: input.action,
      previousState: input.previousState ?? null,
      newState: input.newState ?? null,
      reason: input.reason ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs.unshift(entry);
    return { ...entry };
  }

  async listAuditLogs(filter: AuditLogFilter): Promise<AuditLog[]> {
    let items = [...this.auditLogs];
    if (filter.action) items = items.filter((l) => l.action === filter.action);
    if (filter.actorId) items = items.filter((l) => l.actorId === filter.actorId);
    return items.slice(0, filter.limit ?? 100).map((l) => ({ ...l }));
  }

  async getPlatformOverviewStats(): Promise<PlatformOverviewStats> {
    const all = Array.from(this.profiles.values());
    return {
      totalUsers: all.length,
      verifiedUsers: all.filter((p) => p.isEmailVerified).length,
      activeAdmins: all.filter((p) => p.role === 'ADMIN' && p.isActive).length,
      ngoAdmins: all.filter((p) => p.role === 'NGO_ADMIN').length,
      volunteers: all.filter((p) => p.role === 'VOLUNTEER').length,
      pendingNgos: 0,
      verifiedNgos: 0,
      activeDisasters: 0,
      totalAuditEvents: this.auditLogs.length,
    };
  }
}
