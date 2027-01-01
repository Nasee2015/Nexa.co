-- =============================================================================
-- Waytone CRM: Protected Grab Data Access Control ([GRAB-ALLOW:uid1,uid2])
-- Purpose:
--   When bulk-imported or protected leads restrict grab access via
--   [GRAB-ALLOW:<uuid>,<uuid>], enforce at the PostgreSQL RPC layer that only
--   selected Academic Counsellors (or CEO / Marketing Head) can claim them via
--   grab_next_unassigned_leads and self_assign_available_lead.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.is_lead_grab_allowed_for_user(
  p_notes text,
  p_user_id uuid
) RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_match text[];
BEGIN
  IF p_notes IS NULL OR p_notes !~* '\[GRAB-ALLOW:[^\]]+\]' THEN
    RETURN true;
  END IF;
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;
  v_match := regexp_match(p_notes, '\[GRAB-ALLOW:([^\]]+)\]', 'i');
  IF v_match IS NULL OR v_match[1] IS NULL THEN
    RETURN true;
  END IF;
  RETURN position(lower(p_user_id::text) IN lower(v_match[1])) > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.grab_next_unassigned_leads(
  p_company_id uuid,
  p_limit integer DEFAULT 10
)
RETURNS TABLE (
  assigned_lead_id uuid,
  lead_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_row record;
  v_batch_size integer := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 10);
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to grab unassigned leads'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.company_memberships cm
    WHERE cm.company_id = p_company_id AND cm.user_id = v_uid AND cm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Caller does not hold an active company membership'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR v_row IN
    SELECT l.id, l.lead_name
    FROM public.leads l
    LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
    WHERE l.company_id = p_company_id
      AND l.assigned_to IS NULL
      AND l.status NOT IN ('Converted', 'Lost', 'Archived')
      AND COALESCE(ps.is_won_stage, false) = false
      AND COALESCE(ps.is_lost_stage, false) = false
      AND (
        v_role IN ('ceo', 'marketing_manager')
        OR public.is_lead_grab_allowed_for_user(l.notes, v_uid)
      )
    ORDER BY l.created_at ASC, l.id ASC
    FOR UPDATE OF l SKIP LOCKED
    LIMIT v_batch_size
  LOOP
    UPDATE public.leads
    SET assigned_to = v_uid,
        updated_at = timezone('utc', now())
    WHERE id = v_row.id AND company_id = p_company_id;

    INSERT INTO public.lead_counsellors (
      company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
    )
    VALUES (
      p_company_id, v_row.id, v_uid, 'Primary', v_uid, true, timezone('utc', now())
    )
    ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
    SET assignment_role = 'Primary',
        assigned_by = v_uid,
        is_active = true,
        assigned_at = timezone('utc', now());

    INSERT INTO public.lead_assignments (
      company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
    )
    VALUES (
      p_company_id, v_row.id, v_uid, v_uid, 'Auto Rule', 'Counsellor FIFO Grab Next 10'
    );

    assigned_lead_id := v_row.id;
    lead_name := v_row.lead_name;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.grab_next_unassigned_leads(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grab_next_unassigned_leads(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.self_assign_available_lead(
  p_company_id uuid,
  p_lead_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_lead public.leads%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to self-assign lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found in company' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lead.assigned_to IS NOT NULL THEN
    RAISE EXCEPTION 'This lead has already been assigned to another counsellor'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF v_role = 'academic_counsellor'
     AND NOT public.is_lead_grab_allowed_for_user(v_lead.notes, v_uid) THEN
    RAISE EXCEPTION 'This protected lead is restricted to selected Academic Counsellors'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.leads
  SET assigned_to = v_uid,
      updated_at = timezone('utc', now())
  WHERE id = p_lead_id AND company_id = p_company_id;

  INSERT INTO public.lead_counsellors (
    company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, 'Primary', v_uid, true, timezone('utc', now())
  )
  ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
  SET assignment_role = 'Primary',
      assigned_by = v_uid,
      is_active = true,
      assigned_at = timezone('utc', now());

  INSERT INTO public.lead_assignments (
    company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, v_uid, 'Manual', 'Counsellor self-assigned available lead'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.self_assign_available_lead(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.self_assign_available_lead(uuid, uuid) TO authenticated;

COMMIT;
