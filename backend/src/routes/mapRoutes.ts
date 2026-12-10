import { Router } from 'express';
import type { MapAndAdminController } from '../controllers/mapAndAdminController.js';
import { requireRole } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';

export function createMapRouter(
  controller: MapAndAdminController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();

  router.get('/public', asyncHandler(controller.publicMap));
  router.get(
    '/operational',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.operationalMap)
  );
  router.get('/disasters', asyncHandler(controller.listDisasters));

  return router;
}
