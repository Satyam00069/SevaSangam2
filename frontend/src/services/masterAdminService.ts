import type {
  AdminRoleHistory,
  AdministratorPermissions,
  AuditLog,
  PlatformOverviewStats,
  Profile,
  UserRole,
} from '../types/auth';
import { apiRequest } from './apiClient';

export interface OverviewResponse {
  stats: PlatformOverviewStats;
  systemHealth: {
    apiStatus: string;
    timestamp: string;
    uptimeSeconds: number;
  };
}

export interface AdministratorItem {
  profile: Profile;
  permissions: AdministratorPermissions | null;
}

export interface AdministratorsResponse {
  administrators: AdministratorItem[];
  history: AdminRoleHistory[];
}

export interface PermissionPayload {
  canManageDisasters: boolean;
  canVerifyNgos: boolean;
  canManageVolunteers: boolean;
  canMonitorRequests: boolean;
  canManageResources: boolean;
  canViewAnalytics: boolean;
  canPublishAnnouncements: boolean;
  authorisedRegions: string[];
}

export const masterAdminService = {
  getOverview() {
    return apiRequest<OverviewResponse>('/master-admin/overview');
  },

  listUsers(params?: { q?: string; role?: UserRole | ''; verifiedOnly?: boolean }) {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.role) search.set('role', params.role);
    if (params?.verifiedOnly) search.set('verifiedOnly', 'true');
    const qs = search.toString();
    return apiRequest<{ users: Profile[] }>(`/master-admin/users${qs ? `?${qs}` : ''}`);
  },

  listAdministrators() {
    return apiRequest<AdministratorsResponse>('/master-admin/administrators');
  },

  promoteAdministrator(payload: {
    targetUserId: string;
    reason: string;
    permissions?: PermissionPayload;
  }) {
    return apiRequest<AdministratorItem>('/master-admin/administrators/promote', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revokeAdministrator(payload: {
    targetUserId: string;
    fallbackRole: 'COMMON_USER' | 'NGO_ADMIN' | 'VOLUNTEER';
    reason: string;
  }) {
    return apiRequest<{ profile: Profile }>('/master-admin/administrators/revoke', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePermissions(
    userId: string,
    payload: { reason: string; permissions: PermissionPayload }
  ) {
    return apiRequest<{ permissions: AdministratorPermissions }>(
      `/master-admin/administrators/${userId}/permissions`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  listAuditLogs(params?: { action?: string; limit?: number }) {
    const search = new URLSearchParams();
    if (params?.action) search.set('action', params.action);
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<{ logs: AuditLog[] }>(`/master-admin/audit-logs${qs ? `?${qs}` : ''}`);
  },
};
