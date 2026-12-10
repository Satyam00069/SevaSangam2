import { Router } from 'express';
import type { Phase7Controller } from '../controllers/phase7Controller.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import { createAnnouncementSchema } from '../validators/adminAndMapValidators.js';
import {
  reportHazardSchema,
  routeEstimateQuerySchema,
} from '../validators/phase6Validators.js';

export function createPhase7Router(
  controller: Phase7Controller,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  optionalAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createOptionalAuthMiddleware>
): {
  aiAdditions: Router;
  mapAdditions: Router;
  adminAdditions: Router;
} {
  const aiAdditions = Router();
  aiAdditions.get(
    '/requests/:requestId/match-volunteers',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.matchVolunteers)
  );
  aiAdditions.post(
    '/demand-forecast',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.demandForecast)
  );

  const mapAdditions = Router();
  mapAdditions.post(
    '/estimate-route',
    optionalAuth,
    validateBody(routeEstimateQuerySchema),
    asyncHandler(controller.estimateRoute)
  );
  mapAdditions.get('/route-hazards', asyncHandler(controller.listHazards));
  mapAdditions.post(
    '/route-hazards',
    optionalAuth,
    validateBody(reportHazardSchema),
    asyncHandler(controller.reportHazard)
  );
  mapAdditions.get('/announcements', asyncHandler(controller.listAnnouncements));

  const adminAdditions = Router();
  adminAdditions.use(requireAuth, requireRole('ADMIN', 'MASTER_ADMIN'));
  adminAdditions.post(
    '/announcements',
    validateBody(createAnnouncementSchema),
    asyncHandler(controller.publishAnnouncement)
  );
  adminAdditions.get('/advanced-analytics', asyncHandler(controller.advancedAnalytics));

  return { aiAdditions, mapAdditions, adminAdditions };
}
