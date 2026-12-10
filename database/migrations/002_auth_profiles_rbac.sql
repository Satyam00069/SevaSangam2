-- ============================================================================
-- Migration 002: Profiles, Master Admin Registry, Permissions, and Audit Logs
-- Tables: profiles, master_admin_registry, administrator_permissions,
--         admin_role_history, audit_logs
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  country_code TEXT NOT NULL DEFAULT '+91' CHECK (country_code ~ '^\+[1-9][0-9]{0,3}$'),
  phone_number TEXT NOT NULL CHECK (phone_number ~ '^[0-9]{6,15}$'),
  phone_e164 TEXT GENERATED ALWAYS AS (country_code || phone_number) STORED,
  email TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  location_text TEXT,
  country TEXT NOT NULL DEFAULT 'IN',
  role public.user_role NOT NULL DEFAULT 'COMMON_USER',
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  terms_accepted_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_profiles_phone_e164 UNIQUE (phone_e164)
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_phone_e164 ON public.profiles(phone_e164);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Singleton Master Admin Registry: guarantees at most ONE Master Admin exists
CREATE TABLE IF NOT EXISTS public.master_admin_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  phone_e164 TEXT NOT NULL UNIQUE,
  singleton_guard BOOLEAN NOT NULL DEFAULT TRUE CHECK (singleton_guard = TRUE),
  bootstrapped_by TEXT NOT NULL,
  bootstrapped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_locked BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_master_admin_singleton UNIQUE (singleton_guard)
);

-- Protect Master Admin profile from deletion, role downgrade, or deactivation
CREATE OR REPLACE FUNCTION public.protect_master_admin_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'MASTER_ADMIN' THEN
      RAISE EXCEPTION 'MASTER_ADMIN account cannot be deleted through ordinary operations';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'MASTER_ADMIN' AND (NEW.role <> 'MASTER_ADMIN' OR NEW.is_active = FALSE) THEN
      RAISE EXCEPTION 'MASTER_ADMIN role cannot be demoted or deactivated through ordinary operations';
    END IF;

    -- Prevent creating a second MASTER_ADMIN outside the singleton registry
    IF NEW.role = 'MASTER_ADMIN' AND OLD.role <> 'MASTER_ADMIN' THEN
      IF EXISTS (SELECT 1 FROM public.master_admin_registry WHERE user_id <> NEW.id) THEN
        RAISE EXCEPTION 'Multiple MASTER_ADMIN accounts are prohibited';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_master_admin_profile ON public.profiles;
CREATE TRIGGER trg_protect_master_admin_profile
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_master_admin_profile();

-- Granular permissions assigned to ADMIN accounts by Master Admin
CREATE TABLE IF NOT EXISTS public.administrator_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  can_manage_disasters BOOLEAN NOT NULL DEFAULT TRUE,
  can_verify_ngos BOOLEAN NOT NULL DEFAULT TRUE,
  can_manage_volunteers BOOLEAN NOT NULL DEFAULT TRUE,
  can_monitor_requests BOOLEAN NOT NULL DEFAULT TRUE,
  can_manage_resources BOOLEAN NOT NULL DEFAULT TRUE,
  can_view_analytics BOOLEAN NOT NULL DEFAULT TRUE,
  can_publish_announcements BOOLEAN NOT NULL DEFAULT FALSE,
  authorised_regions TEXT[] NOT NULL DEFAULT ARRAY['ALL']::TEXT[],
  granted_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_admin_permissions_updated_at ON public.administrator_permissions;
CREATE TRIGGER trg_admin_permissions_updated_at
  BEFORE UPDATE ON public.administrator_permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Immutable role promotion / revocation history
CREATE TABLE IF NOT EXISTS public.admin_role_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id),
  target_user_id UUID NOT NULL REFERENCES public.profiles(id),
  previous_role public.user_role NOT NULL,
  new_role public.user_role NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('PROMOTE', 'REVOKE', 'PERMISSION_UPDATE', 'BOOTSTRAP')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  permissions_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_role_history_target ON public.admin_role_history(target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_role_history_actor ON public.admin_role_history(actor_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_admin_role_history_immutable ON public.admin_role_history;
CREATE TRIGGER trg_admin_role_history_immutable
  BEFORE UPDATE OR DELETE ON public.admin_role_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- Platform-wide immutable security & operational audit log
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id),
  actor_role public.user_role,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();
