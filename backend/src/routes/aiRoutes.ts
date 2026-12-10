import { Router } from 'express';
import type { AiController } from '../controllers/aiController.js';
import { requireRole, validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  analyseImageSchema,
  classifyRequestSchema,
  humanReviewAiSchema,
  resourcePlanningSchema,
  translateOrAssistSchema,
} from '../validators/aiValidators.js';

export function createAiRouter(
  controller: AiController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  optionalAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createOptionalAuthMiddleware>
): Router {
  const router = Router();

  // Multilingual assistant available to citizens and responders (including form assistance)
  router.post(
    '/assist',
    optionalAuth,
    validateBody(translateOrAssistSchema),
    asyncHandler(controller.translateOrAssist)
  );

  // Operational AI endpoints restricted to verified NGO_ADMIN, ADMIN, MASTER_ADMIN
  router.post(
    '/classify',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    validateBody(classifyRequestSchema),
    asyncHandler(controller.classify)
  );

  router.get(
    '/requests/:requestId',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.getRequestAnalysis)
  );

  router.post(
    '/requests/:requestId/review',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    validateBody(humanReviewAiSchema),
    asyncHandler(controller.humanReview)
  );

  router.get(
    '/requests/:requestId/recommend-ngos',
    requireAuth,
    requireRole('ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.recommendNgos)
  );

  router.post(
    '/resource-plan',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'),
    validateBody(resourcePlanningSchema),
    asyncHandler(controller.resourcePlan)
  );

  router.post(
    '/analyse-image',
    requireAuth,
    requireRole('NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN', 'COMMON_USER'),
    validateBody(analyseImageSchema),
    asyncHandler(controller.analyseImage)
  );

  router.get(
    '/logs',
    requireAuth,
    requireRole('ADMIN', 'MASTER_ADMIN'),
    asyncHandler(controller.listLogs)
  );

  return router;
}
