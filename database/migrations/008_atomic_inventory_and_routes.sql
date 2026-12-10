-- ============================================================================
-- Migration 008: Atomic Resource Inventory RPC, Route Hazards & Idempotency
-- ============================================================================

-- Ensure duplicate offline draft syncs do not duplicate assistance_requests
CREATE UNIQUE INDEX IF NOT EXISTS uq_assistance_requests_client_draft
  ON public.assistance_requests(client_draft_id)
  WHERE client_draft_id IS NOT NULL;

-- Blocked / unsafe route hazard reports (Phase 7 Advanced Mapping)
CREATE TABLE IF NOT EXISTS public.route_hazards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  severity public.priority_level NOT NULL DEFAULT 'HIGH',
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_route_hazards_active ON public.route_hazards(is_resolved, created_at DESC);

-- Atomic stock transaction RPC preventing negative inventory or double reservation
CREATE OR REPLACE FUNCTION public.mutate_resource_stock(
  p_resource_id UUID,
  p_ngo_id UUID,
  p_actor_id UUID,
  p_tx_type TEXT,
  p_quantity INTEGER,
  p_request_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
  resource_id UUID,
  available_quantity INTEGER,
  reserved_quantity INTEGER,
  dispatched_quantity INTEGER,
  transaction_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.resources%ROWTYPE;
  v_new_avail INTEGER;
  v_new_res INTEGER;
  v_new_disp INTEGER;
  v_tx_id UUID;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY';
  END IF;

  SELECT * INTO v_row
  FROM public.resources
  WHERE id = p_resource_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESOURCE_NOT_FOUND';
  END IF;

  IF v_row.ngo_id <> p_ngo_id THEN
    RAISE EXCEPTION 'NGO_BOUNDARY_VIOLATION';
  END IF;

  v_new_avail := v_row.available_quantity;
  v_new_res := v_row.reserved_quantity;
  v_new_disp := v_row.dispatched_quantity;

  IF p_tx_type = 'ADD' THEN
    v_new_avail := v_new_avail + p_quantity;
  ELSIF p_tx_type = 'RESERVE' THEN
    IF v_new_avail < p_quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_AVAILABLE_STOCK';
    END IF;
    v_new_avail := v_new_avail - p_quantity;
    v_new_res := v_new_res + p_quantity;
  ELSIF p_tx_type = 'RELEASE' THEN
    IF v_new_res < p_quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_RESERVED_STOCK';
    END IF;
    v_new_res := v_new_res - p_quantity;
    v_new_avail := v_new_avail + p_quantity;
  ELSIF p_tx_type = 'DISPATCH' THEN
    IF v_new_res >= p_quantity THEN
      v_new_res := v_new_res - p_quantity;
    ELSIF v_new_avail >= p_quantity THEN
      v_new_avail := v_new_avail - p_quantity;
    ELSE
      RAISE EXCEPTION 'INSUFFICIENT_STOCK_FOR_DISPATCH';
    END IF;
    v_new_disp := v_new_disp + p_quantity;
  ELSIF p_tx_type = 'DELIVER' THEN
    -- Delivery confirmation keeps dispatched ledger intact and logs confirmation
    v_new_disp := v_new_disp;
  ELSE
    RAISE EXCEPTION 'UNSUPPORTED_TRANSACTION_TYPE';
  END IF;

  UPDATE public.resources
  SET
    available_quantity = v_new_avail,
    reserved_quantity = v_new_res,
    dispatched_quantity = v_new_disp,
    updated_at = NOW()
  WHERE id = p_resource_id;

  INSERT INTO public.resource_transactions (resource_id, request_id, actor_id, transaction_type, quantity, notes)
  VALUES (p_resource_id, p_request_id, p_actor_id, p_tx_type, p_quantity, p_notes)
  RETURNING id INTO v_tx_id;

  RETURN QUERY SELECT p_resource_id, v_new_avail, v_new_res, v_new_disp, v_tx_id;
END;
$$;
