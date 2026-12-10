import { createApp } from './app.js';
import { loadConfig } from './config/env.js';

async function start() {
  const config = loadConfig();
  const { app, deps } = createApp(config);

  if (
    config.NODE_ENV === 'development' &&
    !config.hasSupabaseCredentials &&
    config.MASTER_ADMIN_EMAIL &&
    config.MASTER_ADMIN_BOOTSTRAP_SECRET &&
    config.MASTER_ADMIN_BOOTSTRAP_SECRET.length >= 16
  ) {
    try {
      const ma = await deps.masterAdminService.bootstrapMasterAdmin({
        bootstrapSecret: config.MASTER_ADMIN_BOOTSTRAP_SECRET,
        fullName: config.MASTER_ADMIN_NAME,
        email: config.MASTER_ADMIN_EMAIL,
        countryCode: config.MASTER_ADMIN_COUNTRY_CODE,
        phoneNumber: config.MASTER_ADMIN_PHONE || undefined,
      });
      console.info(`[DEV BOOTSTRAP] Master Admin initialized: ${ma.fullName} (${ma.email})`);
    } catch (err) {
      console.warn('[DEV BOOTSTRAP] Skipped auto-bootstrap:', (err as Error).message);
    }
  }

  app.listen(config.PORT, () => {
    console.info(
      `Seva Sangam API listening on http://localhost:${config.PORT} (env=${config.NODE_ENV}, otp=${config.OTP_PROVIDER_MODE}, supabase=${config.hasSupabaseCredentials})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start Seva Sangam API:', err);
  process.exit(1);
});
