-- ============================================================================
-- Migration 003: NGOs, Verifications, Disasters, and Disaster Regions
-- Tables: ngos, ngo_verifications, disasters, disaster_regions
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ngos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  organisation_name TEXT NOT NULL CHECK (char_length(trim(organisation_name)) >= 2),
  registration_number TEXT NOT NULL UNIQUE,
  contact_person TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT '+91',
  phone_number TEXT NOT NULL,
  email TEXT NOT NULL,
  address TEXT NOT NULL,
  operational_regions TEXT[] NOT NULL DEFAULT '{}',
  assistance_categories public.assistance_category[] NOT NULL DEFAULT '{}',
  description TEXT,
  location GEOGRAPHY(Point, 4326),
  verification_status public.ngo_verification_status NOT NULL DEFAULT 'PENDING',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ngos_verification_status ON public.ngos(verification_status);
CREATE INDEX IF NOT EXISTS idx_ngos_location_gist ON public.ngos USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_ngos_regions_gin ON public.ngos USING GIN (operational_regions);

DROP TRIGGER IF EXISTS trg_ngos_updated_at ON public.ngos;
CREATE TRIGGER trg_ngos_updated_at
  BEFORE UPDATE ON public.ngos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.ngo_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  reviewer_id UUID REFERENCES public.profiles(id),
  previous_status public.ngo_verification_status NOT NULL,
  new_status public.ngo_verification_status NOT NULL,
  document_paths TEXT[] NOT NULL DEFAULT '{}',
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ngo_verifications_ngo ON public.ngo_verifications(ngo_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.disasters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  disaster_type public.disaster_type NOT NULL,
  description TEXT,
  severity public.priority_level NOT NULL DEFAULT 'HIGH',
  country TEXT NOT NULL DEFAULT 'IN',
  state_region TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  epicenter GEOGRAPHY(Point, 4326),
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disasters_active ON public.disasters(is_active, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_disasters_epicenter_gist ON public.disasters USING GIST (epicenter);

DROP TRIGGER IF EXISTS trg_disasters_updated_at ON public.disasters;
CREATE TRIGGER trg_disasters_updated_at
  BEFORE UPDATE ON public.disasters
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.disaster_regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  region_name TEXT NOT NULL,
  alert_level public.priority_level NOT NULL DEFAULT 'HIGH',
  boundary GEOGRAPHY(MultiPolygon, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disaster_regions_disaster ON public.disaster_regions(disaster_id);
CREATE INDEX IF NOT EXISTS idx_disaster_regions_boundary_gist ON public.disaster_regions USING GIST (boundary);
