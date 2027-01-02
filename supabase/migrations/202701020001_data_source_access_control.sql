-- =============================================================================
-- Waytone CRM: CEO Panel - Data Sources & Custom Access Locking System
-- Purpose:
--   1. Adds per-source access locking (`lead_sources.is_locked`) and custom
--      telecaller permissions (`public.lead_source_access`).
--   2. Enforces source-level access at PostgreSQL RLS & RPC layers across
--      lead_sources, leads (direct routes, queues, follow-ups, details),
--      get_available_unassigned_leads, grab_next_unassigned_leads, and
--      self_assign_available_lead.
--   3. Preserves all existing lead assignments and records when locking/unlocking.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extend public.lead_sources with lock state
-- -----------------------------------------------------------------------------
ALTER TABLE public.lead_sources
  ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT timezone('utc', now());

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_sources_updated_at') THEN
    CREATE TRIGGER trg_lead_sources_updated_at
      BEFORE UPDATE ON public.lead_sources
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Custom per-source telecaller access table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lead_source_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  source_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_source_access_source_company
    FOREIGN KEY (source_id, company_id) REFERENCES public.lead_sources(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_source_access_source_user UNIQUE (company_id, source_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_source_access_company_user
  ON public.lead_source_access (company_id, user_id, source_id);

CREATE INDEX IF NOT EXISTS idx_lead_source_access_company_source
  ON public.lead_source_access (company_id, source_id);

REVOKE ALL ON public.lead_source_access FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_source_access TO authenticated;
ALTER TABLE public.lead_source_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_source_access_select_member ON public.lead_source_access;
CREATE POLICY lead_source_access_select_member ON public.lead_source_access FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS lead_source_access_manage_ceo ON public.lead_source_access;
CREATE POLICY lead_source_access_manage_ceo ON public.lead_source_access FOR ALL TO authenticated
  USING (
    public.is_platform_admin()
    OR public.get_user_crm_role(company_id) = 'ceo'
    OR public.has_company_permission(company_id, 'settings', 'general', 'Manage')
  )
  WITH CHECK (
    public.is_platform_admin()
    OR public.get_user_crm_role(company_id) = 'ceo'
    OR public.has_company_permission(company_id, 'settings', 'general', 'Manage')
  );

-- -----------------------------------------------------------------------------
-- 3. Access Control Helper Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_data_source_accessible_to_user(
  p_company_id uuid,
  p_source_id uuid,
  p_user_id uuid
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text;
  v_is_locked boolean;
BEGIN
  IF public.is_platform_admin() THEN
    RETURN true;
  END IF;

  v_role := public.get_user_crm_role(p_company_id);
  IF v_role IN ('ceo', 'marketing_manager', 'demo_mentor') THEN
    RETURN true;
  END IF;

  IF p_source_id IS NULL THEN
    RETURN true;
  END IF;

  SELECT ls.is_locked INTO v_is_locked
  FROM public.lead_sources ls
  WHERE ls.id = p_source_id AND ls.company_id = p_company_id;

  IF NOT COALESCE(v_is_locked, false) THEN
    RETURN true;
  END IF;

  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.lead_source_access lsa
    WHERE lsa.company_id = p_company_id
      AND lsa.source_id = p_source_id
      AND lsa.user_id = p_user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_data_source_accessible_to_user(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_data_source_accessible_to_user(uuid, uuid, uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. Update RLS Policies on lead_sources & leads
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS lead_sources_select_member ON public.lead_sources;
CREATE POLICY lead_sources_select_member ON public.lead_sources FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR (
      public.is_active_company_member(company_id)
      AND public.is_company_module_enabled(company_id, 'crm')
      AND (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'demo_mentor')
        OR NOT is_locked
        OR EXISTS (
          SELECT 1
          FROM public.lead_source_access lsa
          WHERE lsa.company_id = lead_sources.company_id
            AND lsa.source_id = lead_sources.id
            AND lsa.user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS leads_select_scoped ON public.leads;
CREATE POLICY leads_select_scoped ON public.leads FOR SELECT TO authenticated
  USING (
    public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by)
    AND (
      public.is_platform_admin()
      OR public.get_user_crm_role(company_id) <> 'academic_counsellor'
      OR public.is_data_source_accessible_to_user(company_id, source_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS leads_update_scoped ON public.leads;
CREATE POLICY leads_update_scoped ON public.leads FOR UPDATE TO authenticated
  USING (
    public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by)
    AND (
      public.is_platform_admin()
      OR public.get_user_crm_role(company_id) <> 'academic_counsellor'
      OR public.is_data_source_accessible_to_user(company_id, source_id, auth.uid())
    )
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor')
    AND (
      public.is_platform_admin()
      OR public.get_user_crm_role(company_id) <> 'academic_counsellor'
      OR public.is_data_source_accessible_to_user(company_id, source_id, auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Enforce Source Access Locking inside Grab / Available Leads RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_available_unassigned_leads(
  p_company_id uuid,
  p_limit integer DEFAULT 5000
)
RETURNS TABLE (
  lead_id uuid,
  lead_name text,
  parent_name text,
  phone text,
  student_name text,
  grade_class text,
  course_interested text,
  source_name text,
  stage_name text,
  priority text,
  notes text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
BEGIN
  IF v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to view available leads'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    l.id AS lead_id,
    l.lead_name,
    COALESCE(c.contact_name, l.lead_name) AS parent_name,
    COALESCE(l.phone, c.phone, '') AS phone,
    COALESCE(s.student_name, l.lead_name) AS student_name,
    COALESCE(s.grade_class, '') AS grade_class,
    COALESCE(l.course_interested, '') AS course_interested,
    COALESCE(ls.name, 'Direct') AS source_name,
    COALESCE(ps.name, 'New Enquiry') AS stage_name,
    l.priority,
    COALESCE(l.notes, '') AS notes,
    l.created_at
  FROM public.leads l
  LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = l.company_id
  LEFT JOIN public.students s ON s.id = l.student_id AND s.company_id = l.company_id
  LEFT JOIN public.lead_sources ls ON ls.id = l.source_id AND ls.company_id = l.company_id
  LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
  WHERE l.company_id = p_company_id
    AND l.assigned_to IS NULL
    AND l.status NOT IN ('Converted', 'Lost', 'Archived')
    AND COALESCE(ps.is_won_stage, false) = false
    AND COALESCE(ps.is_lost_stage, false) = false
    AND (
      v_role IN ('ceo', 'marketing_manager')
      OR public.is_data_source_accessible_to_user(l.company_id, l.source_id, v_uid)
    )
  ORDER BY l.created_at ASC, l.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 5000), 1), 10000);
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_unassigned_leads(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_unassigned_leads(uuid, integer) TO authenticated;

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
        OR (
          public.is_data_source_accessible_to_user(l.company_id, l.source_id, v_uid)
          AND public.is_lead_grab_allowed_for_user(l.notes, v_uid)
        )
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

  IF v_role = 'academic_counsellor' AND NOT public.is_data_source_accessible_to_user(p_company_id, v_lead.source_id, v_uid) THEN
    RAISE EXCEPTION 'This Data Source is locked and restricted to assigned telecallers'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_role = 'academic_counsellor' AND NOT public.is_lead_grab_allowed_for_user(v_lead.notes, v_uid) THEN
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

-- -----------------------------------------------------------------------------
-- 6. CEO RPCs for Managing Single & Bulk Source Permissions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_data_source_access(
  p_company_id uuid,
  p_source_id uuid,
  p_is_locked boolean,
  p_allowed_user_ids uuid[] DEFAULT '{}'::uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.get_user_crm_role(p_company_id);
BEGIN
  IF v_uid IS NULL OR NOT (
    public.is_platform_admin()
    OR v_role = 'ceo'
    OR public.has_company_permission(p_company_id, 'settings', 'general', 'Manage')
  ) THEN
    RAISE EXCEPTION 'Only CEO or authorized administrators can manage Data Source permissions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.lead_sources
    WHERE id = p_source_id AND company_id = p_company_id
  ) THEN
    RAISE EXCEPTION 'Data Source not found' USING ERRCODE = 'no_data_found';
  END IF;

  UPDATE public.lead_sources
  SET is_locked = COALESCE(p_is_locked, false),
      updated_at = timezone('utc', now())
  WHERE id = p_source_id AND company_id = p_company_id;

  DELETE FROM public.lead_source_access
  WHERE company_id = p_company_id AND source_id = p_source_id;

  IF p_allowed_user_ids IS NOT NULL AND array_length(p_allowed_user_ids, 1) > 0 THEN
    INSERT INTO public.lead_source_access (company_id, source_id, user_id, granted_by)
    SELECT DISTINCT p_company_id, p_source_id, uid_val, v_uid
    FROM unnest(p_allowed_user_ids) AS uid_val
    WHERE uid_val IS NOT NULL
    ON CONFLICT (company_id, source_id, user_id) DO NOTHING;
  END IF;

  -- Clear stale per-batch [GRAB-ALLOW:...] tags on unassigned leads of this source
  -- so Source-level CEO access rules apply cleanly without hidden lock conflicts.
  UPDATE public.leads
  SET notes = NULLIF(trim(regexp_replace(COALESCE(notes, ''), '\s*\[GRAB-ALLOW:[^\]]+\]', '', 'gi')), '')
  WHERE company_id = p_company_id
    AND source_id = p_source_id
    AND assigned_to IS NULL
    AND COALESCE(notes, '') ~* '\[GRAB-ALLOW:[^\]]+\]';
END;
$$;

REVOKE ALL ON FUNCTION public.save_data_source_access(uuid, uuid, boolean, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_data_source_access(uuid, uuid, boolean, uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.bulk_update_data_source_access(
  p_company_id uuid,
  p_source_ids uuid[],
  p_is_locked boolean,
  p_allowed_user_ids uuid[] DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.get_user_crm_role(p_company_id);
  v_src_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT (
    public.is_platform_admin()
    OR v_role = 'ceo'
    OR public.has_company_permission(p_company_id, 'settings', 'general', 'Manage')
  ) THEN
    RAISE EXCEPTION 'Only CEO or authorized administrators can manage Data Source permissions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_source_ids IS NULL OR array_length(p_source_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  FOR v_src_id IN
    SELECT DISTINCT u_id FROM unnest(p_source_ids) AS u_id
    WHERE u_id IS NOT NULL
  LOOP
    UPDATE public.lead_sources
    SET is_locked = COALESCE(p_is_locked, false),
        updated_at = timezone('utc', now())
    WHERE id = v_src_id AND company_id = p_company_id;

    IF p_allowed_user_ids IS NOT NULL THEN
      DELETE FROM public.lead_source_access
      WHERE company_id = p_company_id AND source_id = v_src_id;

      IF array_length(p_allowed_user_ids, 1) > 0 THEN
        INSERT INTO public.lead_source_access (company_id, source_id, user_id, granted_by)
        SELECT DISTINCT p_company_id, v_src_id, uid_val, v_uid
        FROM unnest(p_allowed_user_ids) AS uid_val
        WHERE uid_val IS NOT NULL
        ON CONFLICT (company_id, source_id, user_id) DO NOTHING;
      END IF;
    END IF;

    IF NOT COALESCE(p_is_locked, false) OR p_allowed_user_ids IS NOT NULL THEN
      UPDATE public.leads
      SET notes = NULLIF(trim(regexp_replace(COALESCE(notes, ''), '\s*\[GRAB-ALLOW:[^\]]+\]', '', 'gi')), '')
      WHERE company_id = p_company_id
        AND source_id = v_src_id
        AND assigned_to IS NULL
        AND COALESCE(notes, '') ~* '\[GRAB-ALLOW:[^\]]+\]';
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.bulk_update_data_source_access(uuid, uuid[], boolean, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bulk_update_data_source_access(uuid, uuid[], boolean, uuid[]) TO authenticated;

COMMIT;
