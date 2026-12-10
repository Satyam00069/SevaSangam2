import { Router } from 'express';
import type { AuthController } from '../controllers/authController.js';
import { validateBody } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/errors.js';
import {
  registerSchema,
  sendOtpSchema,
  updateProfileSchema,
  verifyOtpLoginSchema,
} from '../validators/authValidators.js';

export function createAuthRouter(
  controller: AuthController,
  requireAuth: ReturnType<typeof import('../middleware/authMiddleware.js').createAuthMiddleware>,
  limiters: { otpSendLimiter: any; otpVerifyLimiter: any }
): Router {
  const router = Router();

  router.post(
    '/send-otp',
    limiters.otpSendLimiter,
    validateBody(sendOtpSchema),
    asyncHandler(controller.sendOtp)
  );

  router.post(
    '/verify-otp',
    limiters.otpVerifyLimiter,
    validateBody(verifyOtpLoginSchema),
    asyncHandler(controller.verifyOtpLogin)
  );

  router.post(
    '/verify-registration-otp',
    limiters.otpVerifyLimiter,
    validateBody(verifyOtpLoginSchema),
    asyncHandler(controller.verifyRegistrationOtp)
  );

  router.post(
    '/register',
    limiters.otpVerifyLimiter,
    validateBody(registerSchema),
    asyncHandler(controller.register)
  );

  router.get('/me', requireAuth, asyncHandler(controller.me));
  router.patch('/me', requireAuth, validateBody(updateProfileSchema), asyncHandler(controller.updateMe));
  router.post('/logout', requireAuth, asyncHandler(controller.logout));

  return router;
}
