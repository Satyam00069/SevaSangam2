-- ============================================================================
-- Migration 009: Migrate Primary Authentication to Email OTP
-- ============================================================================

-- Ensure profiles supports email as primary verified identity and optional phone
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_email_verified BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
  ALTER COLUMN phone_number DROP NOT NULL;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_phone_number_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_phone_number_optional_check
  CHECK (phone_number IS NULL OR phone_number ~ '^[0-9]{6,15}$');

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_email_lower
  ON public.profiles (LOWER(email))
  WHERE email IS NOT NULL;

-- Add email identity tracking to master_admin_registry
ALTER TABLE public.master_admin_registry
  ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE public.master_admin_registry
  ALTER COLUMN phone_e164 DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_master_admin_email_lower
  ON public.master_admin_registry (LOWER(email))
  WHERE email IS NOT NULL;
