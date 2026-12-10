import { Router } from 'express';
import type { MapAndAdminController } from '../controllers/mapAndAdminController.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import { createDisasterSchema } from '../validators/adminAndMapValidators.js';

export function createAdminRouter(
  controller: MapAndAdminController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();

  router.use(requireAuth, requireRole('ADMIN', 'MASTER_ADMIN'));

  router.get('/analytics', asyncHandler(controller.adminAnalytics));
  router.get('/disasters', asyncHandler(controller.listDisasters));
  router.post(
    '/disasters',
    validateBody(createDisasterSchema),
    asyncHandler(controller.createDisaster)
  );

  return router;
}
