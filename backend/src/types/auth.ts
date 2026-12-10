export const USER_ROLES = [
  'MASTER_ADMIN',
  'ADMIN',
  'NGO_ADMIN',
  'VOLUNTEER',
  'COMMON_USER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  countryCode: string;
  phoneNumber: string | null;
  phoneE164: string | null;
  preferredLanguage: string;
  locationText: string | null;
  country: string;
  role: UserRole;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  isActive: boolean;
  termsAcceptedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdministratorPermissions {
  id: string;
  userId: string;
  canManageDisasters: boolean;
  canVerifyNgos: boolean;
  canManageVolunteers: boolean;
  canMonitorRequests: boolean;
  canManageResources: boolean;
  canViewAnalytics: boolean;
  canPublishAnnouncements: boolean;
  authorisedRegions: string[];
  grantedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRoleHistory {
  id: string;
  actorId: string;
  actorName?: string;
  targetUserId: string;
  targetUserName?: string;
  previousRole: UserRole;
  newRole: UserRole;
  actionType: 'PROMOTE' | 'REVOKE' | 'PERMISSION_UPDATE' | 'BOOTSTRAP';
  reason: string;
  permissionsSnapshot: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  actorRole: UserRole | null;
  targetType: string;
  targetId: string;
  action: string;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface MasterAdminRegistryEntry {
  id: string;
  userId: string;
  email: string;
  phoneE164: string | null;
  bootstrappedBy: string;
  bootstrappedAt: string;
  isLocked: boolean;
}

export interface AuthenticatedContext {
  userId: string;
  email: string;
  phoneE164: string | null;
  role: UserRole;
  profile: Profile;
  permissions: AdministratorPermissions | null;
}
