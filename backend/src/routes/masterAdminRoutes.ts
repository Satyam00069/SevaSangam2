import { Router } from 'express';
import type { MasterAdminController } from '../controllers/masterAdminController.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  promoteAdminSchema,
  revokeAdminSchema,
  updateAdminPermissionsSchema,
} from '../validators/masterAdminValidators.js';

export function createMasterAdminRouter(
  controller: MasterAdminController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();

  // Every route under /master-admin requires authenticated MASTER_ADMIN role
  router.use(requireAuth, requireRole('MASTER_ADMIN'));

  router.get('/overview', asyncHandler(controller.overview));
  router.get('/users', asyncHandler(controller.listUsers));
  router.get('/administrators', asyncHandler(controller.listAdministrators));

  router.post(
    '/administrators/promote',
    validateBody(promoteAdminSchema),
    asyncHandler(controller.promoteAdministrator)
  );

  router.post(
    '/administrators/revoke',
    validateBody(revokeAdminSchema),
    asyncHandler(controller.revokeAdministrator)
  );

  router.patch(
    '/administrators/:userId/permissions',
    validateBody(updateAdminPermissionsSchema),
    asyncHandler(controller.updateAdministratorPermissions)
  );

  router.get('/audit-logs', asyncHandler(controller.listAuditLogs));

  return router;
}
