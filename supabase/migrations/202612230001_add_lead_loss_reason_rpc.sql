-- =============================================================================
-- Migration: 202612230001_add_lead_loss_reason_rpc.sql
-- Purpose:
--   1. Seed common Lost / Not Interested reasons in public.lead_loss_reasons
--      for the active Waytone company workspace (idempotent).
--   2. Add SECURITY DEFINER RPC add_lead_loss_reason(company_id, name) so
--      Academic Counsellors / telecallers can add a custom "Other" reason
--      directly into shared Common Reasons safely under RLS.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_cid uuid;
BEGIN
  FOR v_cid IN
    SELECT DISTINCT company_id
    FROM public.company_memberships
    WHERE company_id IS NOT NULL
    UNION
    SELECT public.waytone_company_id()
  LOOP
    CONTINUE WHEN v_cid IS NULL;
    INSERT INTO public.lead_loss_reasons (company_id, name, description, is_active)
    VALUES
      (v_cid, 'Not Interested', 'Parent or student is not interested right now', true),
      (v_cid, 'Fee Issue', 'Program fee is above budget', true),
      (v_cid, 'Joined Another Institute', 'Enrolled elsewhere', true),
      (v_cid, 'Timing / Batch Issue', 'Preferred class timings not matching', true),
      (v_cid, 'Course Not Suitable', 'Looking for a different course or syllabus', true),
      (v_cid, 'Budget Constraint', 'Requested lower fee plan', true),
      (v_cid, 'Parent Not Agreeing', 'Student interested but parent declined', true),
      (v_cid, 'Wrong Lead / Wrong Number', 'Incorrect contact or irrelevant lead', true),
      (v_cid, 'Switch Off / Unreachable', 'Phone persistently unreachable', true),
      (v_cid, 'Call Not Attending', 'Repeated calls unanswered', true)
    ON CONFLICT (company_id, lower(name)) DO UPDATE
      SET is_active = true;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.add_lead_loss_reason(
  p_company_id uuid,
  p_name text
)
RETURNS TABLE (
  id uuid,
  name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := regexp_replace(trim(COALESCE(p_name, '')), '\s+', ' ', 'g');
  v_existing_id uuid;
  v_existing_name text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF char_length(v_clean) < 2 OR lower(v_clean) = 'other' THEN
    RAISE EXCEPTION 'Please enter a valid reason name' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT lr.id, lr.name INTO v_existing_id, v_existing_name
  FROM public.lead_loss_reasons lr
  WHERE lr.company_id = p_company_id
    AND lower(trim(lr.name)) = lower(v_clean)
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.lead_loss_reasons
    SET is_active = true
    WHERE public.lead_loss_reasons.id = v_existing_id;
    id := v_existing_id;
    name := v_existing_name;
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.lead_loss_reasons (company_id, name, description, is_active)
  VALUES (p_company_id, v_clean, 'Added by staff during call outcome reporting', true)
  RETURNING public.lead_loss_reasons.id, public.lead_loss_reasons.name
  INTO v_existing_id, v_existing_name;

  id := v_existing_id;
  name := v_existing_name;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.add_lead_loss_reason(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_lead_loss_reason(uuid, text) TO authenticated;

COMMIT;
