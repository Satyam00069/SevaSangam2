import { Router } from 'express';
import type { AppConfig } from '../config/env.js';

export function createHealthRouter(config: AppConfig): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'seva-sangam-api',
        status: 'ok',
        environment: config.NODE_ENV,
        otpProviderMode: config.OTP_PROVIDER_MODE,
        supabaseConfigured: config.hasSupabaseCredentials,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
