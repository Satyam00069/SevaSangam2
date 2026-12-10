import { Router } from 'express';
import type { MapAndAdminController } from '../controllers/mapAndAdminController.js';
import type { NotificationController } from '../controllers/notificationController.js';
import { validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import { updateNotificationPreferencesSchema } from '../validators/adminAndMapValidators.js';

export function createNotificationRouter(
  controller: NotificationController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  preferencesController?: MapAndAdminController
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', asyncHandler(controller.list));
  router.patch('/:id/read', asyncHandler(controller.markRead));

  if (preferencesController) {
    router.get('/preferences', asyncHandler(preferencesController.getNotificationPreferences));
    router.patch(
      '/preferences',
      validateBody(updateNotificationPreferencesSchema),
      asyncHandler(preferencesController.updateNotificationPreferences)
    );
  }

  return router;
}
