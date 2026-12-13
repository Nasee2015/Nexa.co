-- =============================================================================
-- Migration: 20261213016500_waytone_marketing_head_teams_work_multicounsellor.sql
-- Purpose:   Marketing Head Sales Team Hierarchy (crm_team_members),
--            Multi-Counsellor Lead Assignments (lead_counsellors),
--            Counsellor Work Assignments (crm_work_assignments), and Strict
--            Team-Scoped RLS Policies for Waytone CRM.
-- Security:  Enforces team isolation, blocks Marketing Head from modifying CEO
--            accounts, own role, other teams, or point_transactions.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Sales Team Membership (Marketing Head -> Admission Counsellors)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  manager_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_crm_team_no_self CHECK (manager_user_id <> member_user_id),
  CONSTRAINT uq_crm_team_manager_member UNIQUE (company_id, manager_user_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_team_members_manager
  ON public.crm_team_members (company_id, manager_user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_crm_team_members_member
  ON public.crm_team_members (company_id, member_user_id, is_active);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_team_members_updated_at') THEN
    CREATE TRIGGER trg_crm_team_members_updated_at
      BEFORE UPDATE ON public.crm_team_members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.crm_team_members FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_team_members TO authenticated;
ALTER TABLE public.crm_team_members ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 2. Multi-Counsellor Lead Assignments (Primary + Supporting Counsellors)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lead_counsellors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  counsellor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assignment_role text NOT NULL DEFAULT 'Supporting'
    CHECK (assignment_role IN ('Primary', 'Supporting')),
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_counsellors_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_counsellors_lead_user UNIQUE (company_id, lead_id, counsellor_user_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_counsellors_user_active
  ON public.lead_counsellors (company_id, counsellor_user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_lead_counsellors_lead_active
  ON public.lead_counsellors (company_id, lead_id, is_active);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_counsellors_updated_at') THEN
    CREATE TRIGGER trg_lead_counsellors_updated_at
      BEFORE UPDATE ON public.lead_counsellors FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.lead_counsellors FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_counsellors TO authenticated;
ALTER TABLE public.lead_counsellors ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. Work Assignment Engine (Single or Multi-Counsellor Tasks)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_work_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  instructions text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  due_date timestamptz,
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Reviewed', 'Cancelled')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_work_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_crm_work_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_work_company_status_due
  ON public.crm_work_assignments (company_id, status, due_date);

CREATE TABLE IF NOT EXISTS public.crm_work_assignment_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL,
  assignee_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  progress_status text NOT NULL DEFAULT 'Pending'
    CHECK (progress_status IN ('Pending', 'In Progress', 'Completed', 'Reviewed')),
  completion_notes text NOT NULL DEFAULT '',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_work_assignees_assignment_company
    FOREIGN KEY (assignment_id, company_id) REFERENCES public.crm_work_assignments(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_work_assignment_assignee UNIQUE (company_id, assignment_id, assignee_user_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_work_assignees_user
  ON public.crm_work_assignment_assignees (company_id, assignee_user_id, progress_status);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_work_assignments_updated_at') THEN
    CREATE TRIGGER trg_crm_work_assignments_updated_at
      BEFORE UPDATE ON public.crm_work_assignments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_work_assignees_updated_at') THEN
    CREATE TRIGGER trg_crm_work_assignees_updated_at
      BEFORE UPDATE ON public.crm_work_assignment_assignees FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.crm_work_assignments, public.crm_work_assignment_assignees FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_work_assignments, public.crm_work_assignment_assignees TO authenticated;
ALTER TABLE public.crm_work_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_work_assignment_assignees ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 4. Team-Scope Security Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_marketing_team_member(
  p_company_id uuid,
  p_member_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE
    WHEN public.get_user_crm_role(p_company_id) = 'ceo' THEN true
    WHEN public.get_user_crm_role(p_company_id) = 'marketing_manager' THEN (
      p_member_user_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.crm_team_members tm
        WHERE tm.company_id = p_company_id
          AND tm.manager_user_id = auth.uid()
          AND tm.member_user_id = p_member_user_id
          AND tm.is_active = true
      )
    )
    ELSE p_member_user_id = auth.uid()
  END;
$$;

REVOKE ALL ON FUNCTION public.is_marketing_team_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_marketing_team_member(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_lead_accessible_to_caller(
  p_company_id uuid,
  p_lead_id uuid,
  p_assigned_to uuid,
  p_created_by uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE
    WHEN public.get_user_crm_role(p_company_id) = 'ceo' THEN true
    WHEN public.get_user_crm_role(p_company_id) = 'marketing_manager' THEN (
      p_created_by = auth.uid()
      OR p_assigned_to = auth.uid()
      OR (p_assigned_to IS NULL AND p_created_by = auth.uid())
      OR (p_assigned_to IS NOT NULL AND public.is_marketing_team_member(p_company_id, p_assigned_to))
      OR EXISTS (
        SELECT 1
        FROM public.lead_counsellors lc
        WHERE lc.company_id = p_company_id
          AND lc.lead_id = p_lead_id
          AND lc.is_active = true
          AND public.is_marketing_team_member(p_company_id, lc.counsellor_user_id)
      )
    )
    WHEN public.get_user_crm_role(p_company_id) = 'academic_counsellor' THEN (
      p_assigned_to = auth.uid()
      OR p_created_by = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.lead_counsellors lc
        WHERE lc.company_id = p_company_id
          AND lc.lead_id = p_lead_id
          AND lc.counsellor_user_id = auth.uid()
          AND lc.is_active = true
      )
    )
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.is_lead_accessible_to_caller(uuid, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_lead_accessible_to_caller(uuid, uuid, uuid, uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. RLS Policies for Team Members, Lead Counsellors, Leads, Work & Points
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS crm_team_members_select_scoped ON public.crm_team_members;
CREATE POLICY crm_team_members_select_scoped ON public.crm_team_members FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR manager_user_id = auth.uid()
    OR member_user_id = auth.uid()
  );

DROP POLICY IF EXISTS crm_team_members_ceo_manage ON public.crm_team_members;
CREATE POLICY crm_team_members_ceo_manage ON public.crm_team_members FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo')
  WITH CHECK (public.get_user_crm_role(company_id) = 'ceo');

DROP POLICY IF EXISTS lead_counsellors_select_scoped ON public.lead_counsellors;
CREATE POLICY lead_counsellors_select_scoped ON public.lead_counsellors FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR counsellor_user_id = auth.uid()
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, counsellor_user_id)
    )
  );

DROP POLICY IF EXISTS lead_counsellors_write_leaders ON public.lead_counsellors;
CREATE POLICY lead_counsellors_write_leaders ON public.lead_counsellors FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, counsellor_user_id)
    )
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) = 'ceo'
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, counsellor_user_id)
    )
  );

DROP POLICY IF EXISTS leads_select_scoped ON public.leads;
CREATE POLICY leads_select_scoped ON public.leads FOR SELECT TO authenticated
  USING (public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by));

DROP POLICY IF EXISTS leads_update_scoped ON public.leads;
CREATE POLICY leads_update_scoped ON public.leads FOR UPDATE TO authenticated
  USING (public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by))
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor')
  );

-- Work Assignments RLS (Team-scoped Marketing Head & Assignee access)
DROP POLICY IF EXISTS crm_work_assignments_select_scoped ON public.crm_work_assignments;
CREATE POLICY crm_work_assignments_select_scoped ON public.crm_work_assignments FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.crm_work_assignment_assignees a
      WHERE a.assignment_id = id AND a.company_id = company_id
        AND (
          a.assignee_user_id = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND public.is_marketing_team_member(company_id, a.assignee_user_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS crm_work_assignments_manage_leaders ON public.crm_work_assignments;
CREATE POLICY crm_work_assignments_manage_leaders ON public.crm_work_assignments FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR (public.get_user_crm_role(company_id) = 'marketing_manager' AND created_by = auth.uid())
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

DROP POLICY IF EXISTS crm_work_assignees_select_scoped ON public.crm_work_assignment_assignees;
CREATE POLICY crm_work_assignees_select_scoped ON public.crm_work_assignment_assignees FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR assignee_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.crm_work_assignments w
      WHERE w.id = assignment_id AND w.company_id = company_id AND w.created_by = auth.uid()
    )
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, assignee_user_id)
    )
  );

DROP POLICY IF EXISTS crm_work_assignees_write_scoped ON public.crm_work_assignment_assignees;
CREATE POLICY crm_work_assignees_write_scoped ON public.crm_work_assignment_assignees FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR assignee_user_id = auth.uid()
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, assignee_user_id)
    )
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) = 'ceo'
    OR assignee_user_id = auth.uid()
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND public.is_marketing_team_member(company_id, assignee_user_id)
    )
  );

-- Scope point_transactions SELECT for Marketing Manager to own team only
DROP POLICY IF EXISTS point_tx_select_scoped ON public.point_transactions;
CREATE POLICY point_tx_select_scoped ON public.point_transactions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR mentor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.id = membership_id AND cm.company_id = company_id
        AND (
          cm.user_id = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND public.is_marketing_team_member(company_id, cm.user_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS lead_followups_select_crm_view ON public.lead_followups;
CREATE POLICY lead_followups_select_crm_view ON public.lead_followups FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR assigned_to = auth.uid()
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id AND l.company_id = company_id
        AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by)
    )
  );

DROP POLICY IF EXISTS lead_interactions_select_crm_view ON public.lead_interactions;
CREATE POLICY lead_interactions_select_crm_view ON public.lead_interactions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR employee_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id AND l.company_id = company_id
        AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by)
    )
  );

-- -----------------------------------------------------------------------------
-- 6. RPC: Multi-Counsellor Lead Assignment (Primary + Supporting)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_lead_counsellors(
  p_company_id uuid,
  p_lead_id uuid,
  p_primary_user_id uuid,
  p_supporting_user_ids uuid[] DEFAULT ARRAY[]::uuid[],
  p_reason text DEFAULT 'Lead assignment updated'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_lead public.leads%ROWTYPE;
  v_uid uuid;
BEGIN
  IF v_role NOT IN ('ceo', 'marketing_manager') THEN
    RAISE EXCEPTION 'Only CEO or Marketing Manager may assign leads'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found inside company scope' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_role = 'marketing_manager' AND NOT public.is_lead_accessible_to_caller(
    p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by
  ) THEN
    RAISE EXCEPTION 'Cannot assign a lead outside your authorized team'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_primary_user_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.company_id = p_company_id AND cm.user_id = p_primary_user_id AND cm.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Primary counsellor must be an active company member'
        USING ERRCODE = 'check_violation';
    END IF;
    IF v_role = 'marketing_manager' AND NOT public.is_marketing_team_member(p_company_id, p_primary_user_id) THEN
      RAISE EXCEPTION 'Primary counsellor is outside your authorized sales team'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  UPDATE public.leads
  SET assigned_to = p_primary_user_id
  WHERE id = p_lead_id AND company_id = p_company_id;

  -- Mark existing counsellor links inactive before activating updated assignments
  UPDATE public.lead_counsellors
  SET is_active = false
  WHERE company_id = p_company_id AND lead_id = p_lead_id;

  IF p_primary_user_id IS NOT NULL THEN
    INSERT INTO public.lead_counsellors (
      company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
    )
    VALUES (
      p_company_id, p_lead_id, p_primary_user_id, 'Primary', auth.uid(), true, timezone('utc', now())
    )
    ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
    SET assignment_role = 'Primary',
        assigned_by = auth.uid(),
        is_active = true,
        assigned_at = timezone('utc', now());

    INSERT INTO public.lead_assignments (
      company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
    )
    VALUES (
      p_company_id,
      p_lead_id,
      p_primary_user_id,
      auth.uid(),
      CASE WHEN v_lead.assigned_to IS NULL THEN 'Manual' ELSE 'Reassignment' END,
      COALESCE(NULLIF(trim(p_reason), ''), 'Primary counsellor assigned')
    );
  END IF;

  IF p_supporting_user_ids IS NOT NULL THEN
    FOREACH v_uid IN ARRAY p_supporting_user_ids LOOP
      IF v_uid IS NULL OR v_uid = p_primary_user_id THEN
        CONTINUE;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.company_memberships cm
        WHERE cm.company_id = p_company_id AND cm.user_id = v_uid AND cm.status = 'active'
      ) THEN
        RAISE EXCEPTION 'Supporting counsellor must be an active company member'
          USING ERRCODE = 'check_violation';
      END IF;
      IF v_role = 'marketing_manager' AND NOT public.is_marketing_team_member(p_company_id, v_uid) THEN
        RAISE EXCEPTION 'Supporting counsellor is outside your authorized sales team'
          USING ERRCODE = 'insufficient_privilege';
      END IF;

      INSERT INTO public.lead_counsellors (
        company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
      )
      VALUES (
        p_company_id, p_lead_id, v_uid, 'Supporting', auth.uid(), true, timezone('utc', now())
      )
      ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
      SET assignment_role = 'Supporting',
          assigned_by = auth.uid(),
          is_active = true,
          assigned_at = timezone('utc', now());
    END LOOP;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_lead_counsellors(uuid, uuid, uuid, uuid[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_lead_counsellors(uuid, uuid, uuid, uuid[], text) TO authenticated;

-- Upgrade get_crm_leaderboard to return active company team safely for team comparison
-- (Marketing Managers see their team + themselves; CEO/Counsellors/Mentors keep authorized company view)
CREATE OR REPLACE FUNCTION public.get_crm_leaderboard(p_company_id uuid)
RETURNS TABLE (
  membership_id uuid,
  user_id uuid,
  full_name text,
  role_name text,
  counsellor_points numeric,
  demo_mentor_points numeric,
  total_points numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
BEGIN
  IF NOT (public.is_platform_admin() OR public.is_active_company_member(p_company_id)) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    cm.id AS membership_id,
    cm.user_id,
    COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Staff Member') AS full_name,
    COALESCE(r.name, 'Staff') AS role_name,
    COALESCE(SUM(CASE WHEN pt.point_category = 'Counsellor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS counsellor_points,
    COALESCE(SUM(CASE WHEN pt.point_category = 'DemoMentor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS demo_mentor_points,
    COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS total_points
  FROM public.company_memberships cm
  LEFT JOIN public.user_profiles up ON up.id = cm.user_id
  LEFT JOIN public.roles r ON r.id = cm.role_id
  LEFT JOIN public.point_transactions pt
    ON pt.company_id = cm.company_id AND pt.membership_id = cm.id
  WHERE cm.company_id = p_company_id
    AND cm.status = 'active'
    AND (
      v_role <> 'marketing_manager'
      OR public.is_marketing_team_member(p_company_id, cm.user_id)
    )
  GROUP BY cm.id, cm.user_id, up.full_name, up.email, cm.designation, r.name
  ORDER BY total_points DESC, full_name ASC;
END;
$$;

COMMIT;
