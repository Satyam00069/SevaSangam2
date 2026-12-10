import dotenv from 'dotenv';
import { z } from 'zod';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  // Email OTP modes:
  // - "supabase": Supabase Auth built-in Email OTP
  // - "smtp": Free Node crypto OTP + Nodemailer (Gmail/Brevo/Mailtrap SMTP, or Ethereal in dev)
  // - "development": Local/test deterministic OTP (strictly forbidden in NODE_ENV=production)
  OTP_PROVIDER_MODE: z.enum(['supabase', 'smtp', 'development']).default('development'),
  OTP_EXPIRY_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(15).max(300).default(60),
  DEV_OTP_TEST_CODE: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(['true', 'false', ''])
    .optional()
    .default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('Seva Sangam <noreply@sevasangam.org>'),
  BACKEND_JWT_SECRET: z
    .string()
    .min(16)
    .default('dev-only-seva-sangam-jwt-secret-change-in-prod'),
  ANONYMOUS_TRACKING_HMAC_SECRET: z
    .string()
    .min(16)
    .default('dev-only-anonymous-tracking-hmac-secret-key'),
  MASTER_ADMIN_NAME: z.string().default('Seva Sangam Master Admin'),
  MASTER_ADMIN_EMAIL: z.string().default('master-admin@sevasangam.org'),
  MASTER_ADMIN_COUNTRY_CODE: z.string().default('+91'),
  MASTER_ADMIN_PHONE: z.string().default(''),
  MASTER_ADMIN_BOOTSTRAP_SECRET: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  SMS_PROVIDER: z.string().default('none'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  MSG91_AUTH_KEY: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default(''),
  WHATSAPP_CLOUD_API_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
});

export type AppConfig = z.infer<typeof envSchema> & {
  hasSupabaseCredentials: boolean;
  hasSmtpCredentials: boolean;
};

export function loadConfig(overrides: Partial<NodeJS.ProcessEnv> = {}): AppConfig {
  const merged = { ...process.env, ...overrides };
  const parsed = envSchema.safeParse(merged);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid backend environment configuration: ${formatted}`);
  }

  const data = parsed.data;

  // Hard security gate: production MUST NEVER run development OTP bypass mode
  if (data.NODE_ENV === 'production' && data.OTP_PROVIDER_MODE === 'development') {
    throw new Error(
      'SECURITY ERROR: OTP_PROVIDER_MODE=development is strictly forbidden when NODE_ENV=production'
    );
  }

  const hasSupabaseCredentials =
    Boolean(data.SUPABASE_URL) &&
    !data.SUPABASE_URL.includes('your-project-ref') &&
    Boolean(data.SUPABASE_SERVICE_ROLE_KEY) &&
    !data.SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase');

  const hasSmtpCredentials = Boolean(data.SMTP_HOST && data.SMTP_USER && data.SMTP_PASS);

  if (data.NODE_ENV === 'production' && !hasSupabaseCredentials) {
    throw new Error(
      'SECURITY ERROR: Valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production'
    );
  }

  if (data.NODE_ENV === 'production' && data.OTP_PROVIDER_MODE === 'smtp' && !hasSmtpCredentials) {
    throw new Error(
      'SECURITY ERROR: SMTP_HOST, SMTP_USER, and SMTP_PASS are required for OTP_PROVIDER_MODE=smtp in production'
    );
  }

  return {
    ...data,
    hasSupabaseCredentials,
    hasSmtpCredentials,
  };
}
