import { Router } from 'express';
import type { Phase6Controller } from '../controllers/phase6Controller.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  createReliefCentreSchema,
  createResourceSchema,
  createWarehouseSchema,
  mutateStockSchema,
  publishReliefCentreSchema,
  registerVolunteerSchema,
  updateVolunteerAvailabilitySchema,
  verifyVolunteerSchema,
  volunteerTaskUpdateSchema,
} from '../validators/phase6Validators.js';

export function createVolunteerRouter(
  controller: Phase6Controller,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();
  router.use(requireAuth);

  router.post(
    '/register',
    validateBody(registerVolunteerSchema),
    asyncHandler(controller.registerVolunteer)
  );

  router.get(
    '/',
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.listVolunteers)
  );

  router.patch(
    '/:volunteerId/verify',
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    validateBody(verifyVolunteerSchema),
    asyncHandler(controller.verifyVolunteer)
  );

  router.get('/dashboard', requireRole('VOLUNTEER'), asyncHandler(controller.volunteerDashboard));
  router.patch(
    '/availability',
    requireRole('VOLUNTEER'),
    validateBody(updateVolunteerAvailabilitySchema),
    asyncHandler(controller.updateAvailability)
  );
  router.patch(
    '/tasks/:assignmentId',
    requireRole('VOLUNTEER'),
    validateBody(volunteerTaskUpdateSchema),
    asyncHandler(controller.updateTask)
  );

  return router;
}

export function createInventoryRouter(
  controller: Phase6Controller,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();
  router.use(requireAuth, requireRole('NGO_ADMIN'));

  router.get('/', asyncHandler(controller.inventoryOverview));
  router.post('/warehouses', validateBody(createWarehouseSchema), asyncHandler(controller.createWarehouse));
  router.post('/resources', validateBody(createResourceSchema), asyncHandler(controller.addResource));
  router.post(
    '/resources/:resourceId/transactions',
    validateBody(mutateStockSchema),
    asyncHandler(controller.mutateStock)
  );

  return router;
}

export function createReliefCentreRouter(
  controller: Phase6Controller,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  optionalAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createOptionalAuthMiddleware>
): Router {
  const router = Router();

  router.get('/', optionalAuth, asyncHandler(controller.listReliefCentres));

  router.post(
    '/',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    validateBody(createReliefCentreSchema),
    asyncHandler(controller.createReliefCentre)
  );

  router.patch(
    '/:centreId/publish',
    requireAuth,
    requireRole('ADMIN', 'MASTER_ADMIN'),
    validateBody(publishReliefCentreSchema),
    asyncHandler(controller.publishReliefCentre)
  );

  return router;
}
