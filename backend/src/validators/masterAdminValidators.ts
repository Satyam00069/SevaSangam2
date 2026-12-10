import { z } from 'zod';

export const adminPermissionInputSchema = z
  .object({
    canManageDisasters: z.boolean().default(true),
    canVerifyNgos: z.boolean().default(true),
    canManageVolunteers: z.boolean().default(true),
    canMonitorRequests: z.boolean().default(true),
    canManageResources: z.boolean().default(true),
    canViewAnalytics: z.boolean().default(true),
    canPublishAnnouncements: z.boolean().default(false),
    authorisedRegions: z.array(z.string().trim().min(1)).min(1).default(['ALL']),
  })
  .strict();

export const promoteAdminSchema = z
  .object({
    targetUserId: z.string().uuid('Valid targetUserId UUID is required'),
    reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(500),
    permissions: adminPermissionInputSchema.optional(),
  })
  .strict();

export const revokeAdminSchema = z
  .object({
    targetUserId: z.string().uuid('Valid targetUserId UUID is required'),
    fallbackRole: z.enum(['COMMON_USER', 'NGO_ADMIN', 'VOLUNTEER']).default('COMMON_USER'),
    reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(500),
  })
  .strict();

export const updateAdminPermissionsSchema = z
  .object({
    reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(500),
    permissions: adminPermissionInputSchema,
  })
  .strict();
