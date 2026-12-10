-- ============================================================================
-- Row Level Security (RLS) Policies for All 27 Seva Sangam Tables
-- Defense-in-depth: Backend uses service role only after verifying JWT + RBAC,
-- while Supabase client queries are strictly constrained by RLS.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_master_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.master_admin_registry WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_master()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('MASTER_ADMIN', 'ADMIN');
$$;

-- Enable RLS across all 27 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_admin_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administrator_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_role_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngo_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disasters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disaster_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_ai_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.image_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relief_centres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_announcements ENABLE ROW LEVEL SECURITY;

-- 1. profiles: users can read own profile; admins can read profiles; users CANNOT change their own role
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin_or_master());

DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
CREATE POLICY profiles_update_own_safe ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_phone_verified = (SELECT p.is_phone_verified FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 2. master_admin_registry, admin_role_history, audit_logs, administrator_permissions: Master Admin / Admin read only
DROP POLICY IF EXISTS master_admin_registry_read ON public.master_admin_registry;
CREATE POLICY master_admin_registry_read ON public.master_admin_registry
  FOR SELECT USING (public.is_master_admin());

DROP POLICY IF EXISTS admin_permissions_read ON public.administrator_permissions;
CREATE POLICY admin_permissions_read ON public.administrator_permissions
  FOR SELECT USING (user_id = auth.uid() OR public.is_master_admin());

DROP POLICY IF EXISTS admin_role_history_read ON public.admin_role_history;
CREATE POLICY admin_role_history_read ON public.admin_role_history
  FOR SELECT USING (public.is_master_admin());

DROP POLICY IF EXISTS audit_logs_read ON public.audit_logs;
CREATE POLICY audit_logs_read ON public.audit_logs
  FOR SELECT USING (public.is_master_admin());

-- 3. ngos & ngo_verifications
DROP POLICY IF EXISTS ngos_select_verified_or_owner_or_admin ON public.ngos;
CREATE POLICY ngos_select_verified_or_owner_or_admin ON public.ngos
  FOR SELECT USING (
    verification_status = 'VERIFIED'
    OR admin_user_id = auth.uid()
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS ngo_verifications_read ON public.ngo_verifications;
CREATE POLICY ngo_verifications_read ON public.ngo_verifications
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
    OR public.is_admin_or_master()
  );

-- 4. disasters & disaster_regions (publicly readable active disasters)
DROP POLICY IF EXISTS disasters_public_read ON public.disasters;
CREATE POLICY disasters_public_read ON public.disasters
  FOR SELECT USING (is_active = TRUE OR public.is_admin_or_master());

DROP POLICY IF EXISTS disaster_regions_public_read ON public.disaster_regions;
CREATE POLICY disaster_regions_public_read ON public.disaster_regions
  FOR SELECT USING (TRUE);

-- 5. assistance_requests & related tables
DROP POLICY IF EXISTS requests_select_owner_ngo_admin ON public.assistance_requests;
CREATE POLICY requests_select_owner_ngo_admin ON public.assistance_requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR public.is_admin_or_master()
    OR EXISTS (
      SELECT 1 FROM public.request_assignments ra
      JOIN public.ngos n ON n.id = ra.ngo_id
      WHERE ra.request_id = id AND ra.is_active = TRUE AND n.admin_user_id = auth.uid()
    )
    OR (
      status IN ('VERIFIED', 'PENDING', 'UNDER_REVIEW')
      AND EXISTS (
        SELECT 1 FROM public.ngos n WHERE n.admin_user_id = auth.uid() AND n.verification_status = 'VERIFIED'
      )
    )
  );

DROP POLICY IF EXISTS request_ai_analysis_read ON public.request_ai_analysis;
CREATE POLICY request_ai_analysis_read ON public.request_ai_analysis
  FOR SELECT USING (
    public.is_admin_or_master()
    OR EXISTS (
      SELECT 1 FROM public.ngos n WHERE n.admin_user_id = auth.uid() AND n.verification_status = 'VERIFIED'
    )
  );

DROP POLICY IF EXISTS ai_model_logs_admin_read ON public.ai_model_logs;
CREATE POLICY ai_model_logs_admin_read ON public.ai_model_logs
  FOR SELECT USING (public.is_admin_or_master());

DROP POLICY IF EXISTS request_assignments_read ON public.request_assignments;
CREATE POLICY request_assignments_read ON public.request_assignments
  FOR SELECT USING (
    public.is_admin_or_master()
    OR EXISTS (SELECT 1 FROM public.assistance_requests ar WHERE ar.id = request_id AND ar.requester_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
  );

DROP POLICY IF EXISTS request_status_history_read ON public.request_status_history;
CREATE POLICY request_status_history_read ON public.request_status_history
  FOR SELECT USING (
    public.is_admin_or_master()
    OR EXISTS (SELECT 1 FROM public.assistance_requests ar WHERE ar.id = request_id AND ar.requester_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.request_assignments ra
      JOIN public.ngos n ON n.id = ra.ngo_id
      WHERE ra.request_id = request_id AND n.admin_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS image_attachments_read ON public.image_attachments;
CREATE POLICY image_attachments_read ON public.image_attachments
  FOR SELECT USING (
    uploaded_by = auth.uid()
    OR public.is_admin_or_master()
    OR EXISTS (SELECT 1 FROM public.assistance_requests ar WHERE ar.id = request_id AND ar.requester_id = auth.uid())
  );

-- 6. volunteers, skills, availability, assignments
DROP POLICY IF EXISTS volunteers_read ON public.volunteers;
CREATE POLICY volunteers_read ON public.volunteers
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin_or_master()
    OR EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
  );

DROP POLICY IF EXISTS volunteer_skills_read ON public.volunteer_skills;
CREATE POLICY volunteer_skills_read ON public.volunteer_skills
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.volunteers v WHERE v.id = volunteer_id AND v.user_id = auth.uid())
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS volunteer_availability_read ON public.volunteer_availability;
CREATE POLICY volunteer_availability_read ON public.volunteer_availability
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.volunteers v WHERE v.id = volunteer_id AND v.user_id = auth.uid())
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS volunteer_assignments_read ON public.volunteer_assignments;
CREATE POLICY volunteer_assignments_read ON public.volunteer_assignments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.volunteers v WHERE v.id = volunteer_id AND v.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
    OR public.is_admin_or_master()
  );

-- 7. warehouses, resources, resource_transactions, relief_centres
DROP POLICY IF EXISTS warehouses_ngo_read ON public.warehouses;
CREATE POLICY warehouses_ngo_read ON public.warehouses
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS resources_ngo_read ON public.resources;
CREATE POLICY resources_ngo_read ON public.resources
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.ngos n WHERE n.id = ngo_id AND n.admin_user_id = auth.uid())
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS resource_transactions_ngo_read ON public.resource_transactions;
CREATE POLICY resource_transactions_ngo_read ON public.resource_transactions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.resources r
      JOIN public.ngos n ON n.id = r.ngo_id
      WHERE r.id = resource_id AND n.admin_user_id = auth.uid()
    )
    OR public.is_admin_or_master()
  );

DROP POLICY IF EXISTS relief_centres_read ON public.relief_centres;
CREATE POLICY relief_centres_read ON public.relief_centres
  FOR SELECT USING (is_published = TRUE OR public.is_admin_or_master());

-- 8. messages, notifications, preferences, announcements
DROP POLICY IF EXISTS request_messages_read ON public.request_messages;
CREATE POLICY request_messages_read ON public.request_messages
  FOR SELECT USING (
    public.is_admin_or_master()
    OR EXISTS (SELECT 1 FROM public.assistance_requests ar WHERE ar.id = request_id AND ar.requester_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.request_assignments ra
      JOIN public.ngos n ON n.id = ra.ngo_id
      WHERE ra.request_id = request_id AND ra.is_active = TRUE AND n.admin_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS notification_preferences_own ON public.notification_preferences;
CREATE POLICY notification_preferences_own ON public.notification_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS emergency_announcements_read ON public.emergency_announcements;
CREATE POLICY emergency_announcements_read ON public.emergency_announcements
  FOR SELECT USING (is_active = TRUE OR public.is_admin_or_master());
