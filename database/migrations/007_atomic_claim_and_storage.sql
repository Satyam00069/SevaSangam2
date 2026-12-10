-- ============================================================================
-- Migration 007: Atomic NGO Request Claiming RPC & Storage Bucket Setup
-- ============================================================================

CREATE OR REPLACE FUNCTION public.claim_assistance_request(
  p_request_id UUID,
  p_ngo_id UUID,
  p_actor_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
  assignment_id UUID,
  request_id UUID,
  ngo_id UUID,
  accepted_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ngo_status public.ngo_verification_status;
  v_req_status public.request_status;
  v_assignment_id UUID;
  v_accepted_at TIMESTAMPTZ := NOW();
BEGIN
  -- 1. Ensure NGO exists and is VERIFIED
  SELECT verification_status INTO v_ngo_status
  FROM public.ngos
  WHERE id = p_ngo_id;

  IF v_ngo_status IS NULL THEN
    RAISE EXCEPTION 'NGO_NOT_FOUND';
  END IF;

  IF v_ngo_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'NGO_NOT_VERIFIED';
  END IF;

  -- 2. Lock request row for update
  SELECT status INTO v_req_status
  FROM public.assistance_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req_status IS NULL THEN
    RAISE EXCEPTION 'REQUEST_NOT_FOUND';
  END IF;

  IF v_req_status IN ('CANCELLED', 'REJECTED', 'COMPLETED', 'RESOLVED') THEN
    RAISE EXCEPTION 'REQUEST_NOT_CLAIMABLE';
  END IF;

  -- 3. Attempt atomic insert guarded by uq_active_request_assignment
  INSERT INTO public.request_assignments (request_id, ngo_id, assigned_by, is_active, accepted_at, notes)
  VALUES (p_request_id, p_ngo_id, p_actor_id, TRUE, v_accepted_at, p_notes)
  RETURNING id INTO v_assignment_id;

  -- 4. Update request status & record chronological status history
  UPDATE public.assistance_requests
  SET status = 'ACCEPTED', updated_at = NOW()
  WHERE id = p_request_id;

  INSERT INTO public.request_status_history (request_id, previous_status, new_status, changed_by, note)
  VALUES (p_request_id, v_req_status, 'ACCEPTED', p_actor_id, COALESCE(p_notes, 'Request accepted by verified NGO'));

  RETURN QUERY SELECT v_assignment_id, p_request_id, p_ngo_id, v_accepted_at;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'REQUEST_ALREADY_CLAIMED';
END;
$$;

-- Storage buckets for request images & NGO verification documents (if Supabase Storage schema exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('request-attachments', 'request-attachments', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
      ('ngo-documents', 'ngo-documents', FALSE, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
