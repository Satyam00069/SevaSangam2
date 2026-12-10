import { Router } from 'express';
import type { NgoController } from '../controllers/ngoController.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  ngoAcceptRequestSchema,
  ngoAssignVolunteerSchema,
  ngoRegisterSchema,
  ngoRejectRequestSchema,
  ngoUpdateProgressSchema,
  verifyNgoSchema,
} from '../validators/ngoValidators.js';

export function createNgoRouter(
  controller: NgoController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>
): Router {
  const router = Router();

  // Onboarding (authenticated user applies; stays COMMON_USER until verified)
  router.post(
    '/register',
    requireAuth,
    validateBody(ngoRegisterSchema),
    asyncHandler(controller.register)
  );
  router.get('/mine', requireAuth, asyncHandler(controller.myNgo));

  // Admin / Master Admin NGO verification endpoints
  router.get(
    '/verifications',
    requireAuth,
    requireRole('ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.listAll)
  );
  router.patch(
    '/:ngoId/verify',
    requireAuth,
    requireRole('ADMIN', 'MASTER_ADMIN'),
    validateBody(verifyNgoSchema),
    asyncHandler(controller.verify)
  );

  // NGO Operational endpoints (verified NGO_ADMIN only)
  router.get(
    '/dashboard',
    requireAuth,
    requireRole('NGO_ADMIN'),
    asyncHandler(controller.dashboard)
  );
  router.get(
    '/requests',
    requireAuth,
    requireRole('NGO_ADMIN'),
    asyncHandler(controller.listRequests)
  );
  router.post(
    '/requests/:requestId/accept',
    requireAuth,
    requireRole('NGO_ADMIN'),
    validateBody(ngoAcceptRequestSchema),
    asyncHandler(controller.acceptRequest)
  );
  router.post(
    '/requests/:requestId/reject',
    requireAuth,
    requireRole('NGO_ADMIN'),
    validateBody(ngoRejectRequestSchema),
    asyncHandler(controller.rejectRequest)
  );
  router.patch(
    '/requests/:requestId/progress',
    requireAuth,
    requireRole('NGO_ADMIN'),
    validateBody(ngoUpdateProgressSchema),
    asyncHandler(controller.updateProgress)
  );
  router.get(
    '/volunteers',
    requireAuth,
    requireRole('NGO_ADMIN'),
    asyncHandler(controller.listVolunteers)
  );
  router.post(
    '/requests/:requestId/assign-volunteer',
    requireAuth,
    requireRole('NGO_ADMIN'),
    validateBody(ngoAssignVolunteerSchema),
    asyncHandler(controller.assignVolunteer)
  );

  return router;
}
