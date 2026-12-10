-- ============================================================================
-- Migration 001: Extensions, Custom Enums, and Shared Trigger Functions
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. User Roles (strictly server-controlled)
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM (
    'MASTER_ADMIN',
    'ADMIN',
    'NGO_ADMIN',
    'VOLUNTEER',
    'COMMON_USER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Disaster Types (Natural & Human-Made)
DO $$ BEGIN
  CREATE TYPE public.disaster_type AS ENUM (
    'FLOOD',
    'EARTHQUAKE',
    'CYCLONE',
    'LANDSLIDE',
    'TSUNAMI',
    'WILDFIRE',
    'DROUGHT',
    'HEATWAVE',
    'SEVERE_STORM',
    'INDUSTRIAL_ACCIDENT',
    'CHEMICAL_INCIDENT',
    'BUILDING_COLLAPSE',
    'MAJOR_FIRE',
    'INFRASTRUCTURE_FAILURE',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Assistance Categories
DO $$ BEGIN
  CREATE TYPE public.assistance_category AS ENUM (
    'RESCUE_EVACUATION',
    'MEDICAL_ASSISTANCE',
    'FOOD',
    'DRINKING_WATER',
    'SHELTER',
    'CLOTHING',
    'BLANKETS',
    'SANITATION',
    'MISSING_PERSONS',
    'CHILDREN_ELDERLY',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4. Assistance Request Statuses
DO $$ BEGIN
  CREATE TYPE public.request_status AS ENUM (
    'PENDING',
    'UNDER_REVIEW',
    'VERIFIED',
    'ACCEPTED',
    'IN_PROGRESS',
    'RESOLVED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. Priority Levels
DO $$ BEGIN
  CREATE TYPE public.priority_level AS ENUM (
    'CRITICAL',
    'HIGH',
    'MEDIUM',
    'LOW',
    'UNKNOWN'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. NGO Verification Statuses
DO $$ BEGIN
  CREATE TYPE public.ngo_verification_status AS ENUM (
    'PENDING',
    'UNDER_REVIEW',
    'VERIFIED',
    'REJECTED',
    'SUSPENDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 7. Resource Categories
DO $$ BEGIN
  CREATE TYPE public.resource_category AS ENUM (
    'FOOD',
    'WATER',
    'MEDICINES',
    'MEDICAL_EQUIPMENT',
    'BLANKETS',
    'CLOTHING',
    'HYGIENE_KITS',
    'RESCUE_EQUIPMENT',
    'VEHICLES',
    'SHELTER_SUPPLIES'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 8. Relief Centre Types
DO $$ BEGIN
  CREATE TYPE public.relief_centre_type AS ENUM (
    'SHELTER',
    'MEDICAL_CENTRE',
    'FOOD_DISTRIBUTION',
    'WATER_DISTRIBUTION',
    'TEMPORARY_CAMP'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Shared immutability guard for audit tables
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit records are immutable and cannot be modified or deleted';
END;
$$;
