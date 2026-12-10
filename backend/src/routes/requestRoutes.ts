import { Router } from 'express';
import type { RequestController } from '../controllers/requestController.js';
import { validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  createAssistanceRequestSchema,
  sendRequestMessageSchema,
  trackRequestCredentialSchema,
  updateRequestStatusByOwnerSchema,
} from '../validators/requestValidators.js';

export function createRequestRouter(
  controller: RequestController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  optionalAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createOptionalAuthMiddleware>
): Router {
  const router = Router();

  // Allows authenticated citizens OR anonymous users
  router.post(
    '/',
    optionalAuth,
    validateBody(createAssistanceRequestSchema),
    asyncHandler(controller.submit)
  );

  router.get('/mine', requireAuth, asyncHandler(controller.myRequests));

  // Tracking supports Bearer auth OR X-Tracking-Token header OR POST body { trackingToken } (never URL query params)
  router.get('/track/:id', optionalAuth, asyncHandler(controller.getOrTrack));
  router.post(
    '/track/:id',
    optionalAuth,
    validateBody(trackRequestCredentialSchema),
    asyncHandler(controller.getOrTrack)
  );

  router.get('/:id', requireAuth, asyncHandler(controller.getOrTrack));

  router.post(
    '/:id/cancel',
    requireAuth,
    validateBody(updateRequestStatusByOwnerSchema),
    asyncHandler(controller.cancel)
  );

  router.post(
    '/:id/messages',
    optionalAuth,
    validateBody(sendRequestMessageSchema),
    asyncHandler(controller.postMessage)
  );

  return router;
}
