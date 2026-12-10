-- ============================================================================
-- Migration 004: Assistance Requests, AI Analysis, Assignments, History, Media
-- Tables: assistance_requests, request_ai_analysis, ai_model_logs,
--         request_assignments, request_status_history, image_attachments
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.assistance_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  requester_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  tracking_token_hash TEXT UNIQUE,
  disaster_id UUID REFERENCES public.disasters(id) ON DELETE SET NULL,
  disaster_type public.disaster_type NOT NULL,
  categories public.assistance_category[] NOT NULL CHECK (cardinality(categories) >= 1),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  affected_people_count INTEGER NOT NULL DEFAULT 1 CHECK (affected_people_count >= 1),
  location_point GEOGRAPHY(Point, 4326),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  manual_location TEXT NOT NULL,
  landmark TEXT,
  contact_method TEXT NOT NULL DEFAULT 'IN_APP',
  contact_phone_masked TEXT,
  special_requirements TEXT,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  priority public.priority_level NOT NULL DEFAULT 'UNKNOWN',
  is_synced_offline BOOLEAN NOT NULL DEFAULT FALSE,
  client_draft_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_requester_or_anonymous CHECK (
    (is_anonymous = FALSE AND requester_id IS NOT NULL)
    OR (is_anonymous = TRUE AND tracking_token_hash IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_requests_requester ON public.assistance_requests(requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_status_priority ON public.assistance_requests(status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_disaster ON public.assistance_requests(disaster_id);
CREATE INDEX IF NOT EXISTS idx_requests_location_gist ON public.assistance_requests USING GIST (location_point);
CREATE INDEX IF NOT EXISTS idx_requests_reference_code ON public.assistance_requests(reference_code);

DROP TRIGGER IF EXISTS trg_assistance_requests_updated_at ON public.assistance_requests;
CREATE TRIGGER trg_assistance_requests_updated_at
  BEFORE UPDATE ON public.assistance_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.ai_model_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  request_id UUID REFERENCES public.assistance_requests(id) ON DELETE SET NULL,
  latency_ms INTEGER,
  success BOOLEAN NOT NULL,
  error_code TEXT,
  token_usage JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_model_logs_feature ON public.ai_model_logs(feature_name, created_at DESC);

CREATE TABLE IF NOT EXISTS public.request_ai_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES public.assistance_requests(id) ON DELETE CASCADE,
  model_version TEXT NOT NULL,
  recommended_disaster_type public.disaster_type,
  recommended_categories public.assistance_category[] DEFAULT '{}',
  recommended_priority public.priority_level NOT NULL DEFAULT 'UNKNOWN',
  priority_reasoning TEXT,
  urgency_indicators TEXT[] DEFAULT '{}',
  extracted_affected_count INTEGER,
  detected_language TEXT,
  keywords TEXT[] DEFAULT '{}',
  required_resources TEXT[] DEFAULT '{}',
  potential_duplicate_ids UUID[] DEFAULT '{}',
  confidence_score NUMERIC(4, 3) CHECK (confidence_score >= 0 AND confidence_score <= 1),
  raw_structured_output JSONB,
  human_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  analysed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic NGO assignment: only ONE active NGO assignment allowed per request
CREATE TABLE IF NOT EXISTS public.request_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.assistance_requests(id) ON DELETE CASCADE,
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE RESTRICT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  notes TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_request_assignment
  ON public.request_assignments(request_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_request_assignments_ngo ON public.request_assignments(ngo_id, is_active);

CREATE TABLE IF NOT EXISTS public.request_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.assistance_requests(id) ON DELETE CASCADE,
  previous_status public.request_status,
  new_status public.request_status NOT NULL,
  changed_by UUID REFERENCES public.profiles(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_status_history_req ON public.request_status_history(request_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.image_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.assistance_requests(id) ON DELETE CASCADE,
  uploaded_by UUID REFERENCES public.profiles(id),
  storage_bucket TEXT NOT NULL DEFAULT 'request-attachments',
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  ai_damage_labels JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_image_attachments_request ON public.image_attachments(request_id);
