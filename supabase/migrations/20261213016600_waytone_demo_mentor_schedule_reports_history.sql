-- =============================================================================
-- Migration: 20261213016600_waytone_demo_mentor_schedule_reports_history.sql
-- Purpose:   Dedicated Demo Mentor CRM Operations, Status History, 10-Field
--            Demo Reports + Report History, Strict Mentor Isolation, and
--            Demo Mentor Leaderboard (+10 pts per confirmed admission).
-- Preserves: Existing leads, students, CEO & Marketing Head dashboards/RLS.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Expand Demo Statuses & Protect Mentor/Lead Integrity on Update
-- -----------------------------------------------------------------------------
ALTER TABLE public.crm_demos
  DROP CONSTRAINT IF EXISTS crm_demos_status_check;

ALTER TABLE public.crm_demos
  ADD CONSTRAINT crm_demos_status_check
  CHECK (status IN (
    'Scheduled',
    'In Progress',
    'Attended',
    'Completed',
    'Rescheduled',
    'Cancelled',
    'Student Absent',
    'No Show'
  ));

-- Ensure Demo Mentors can only update demo status & notes on their own demos
-- and cannot reassign mentor_id or tamper with lead_id/student_id.
CREATE OR REPLACE FUNCTION public.guard_crm_demo_update_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(NEW.company_id);
BEGIN
  IF v_role = 'demo_mentor' THEN
    IF NEW.mentor_id IS DISTINCT FROM OLD.mentor_id
       OR NEW.lead_id IS DISTINCT FROM OLD.lead_id
       OR NEW.student_id IS DISTINCT FROM OLD.student_id
       OR NEW.company_id IS DISTINCT FROM OLD.company_id THEN
      RAISE EXCEPTION 'Demo Mentors cannot reassign mentors or modify linked lead/student references'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_crm_demo_update ON public.crm_demos;
CREATE TRIGGER trg_guard_crm_demo_update
  BEFORE UPDATE ON public.crm_demos
  FOR EACH ROW EXECUTE FUNCTION public.guard_crm_demo_update_fn();

-- -----------------------------------------------------------------------------
-- 2. Demo Status Audit History (Date, Time, User ID)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_demo_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  demo_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  notes text NOT NULL DEFAULT '',
  CONSTRAINT fk_crm_demo_status_hist_demo_company
    FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_crm_demo_status_history_demo
  ON public.crm_demo_status_history (company_id, demo_id, changed_at DESC);

REVOKE ALL ON public.crm_demo_status_history FROM anon;
GRANT SELECT ON public.crm_demo_status_history TO authenticated;
ALTER TABLE public.crm_demo_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_demo_status_history_select_scoped ON public.crm_demo_status_history;
CREATE POLICY crm_demo_status_history_select_scoped ON public.crm_demo_status_history FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR EXISTS (
      SELECT 1 FROM public.crm_demos d
      WHERE d.id = demo_id AND d.company_id = company_id
        AND (
          d.mentor_id = auth.uid()
          OR d.counsellor_id = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND d.counsellor_id IS NOT NULL
            AND public.is_marketing_team_member(company_id, d.counsellor_id)
          )
        )
    )
  );

CREATE OR REPLACE FUNCTION public.log_crm_demo_status_change_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.crm_demo_status_history (
      company_id, demo_id, from_status, to_status, changed_by, changed_at, notes
    )
    VALUES (
      NEW.company_id,
      NEW.id,
      CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
      NEW.status,
      auth.uid(),
      timezone('utc', now()),
      COALESCE(NEW.notes, '')
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crm_demo_status_history ON public.crm_demos;
CREATE TRIGGER trg_crm_demo_status_history
  AFTER INSERT OR UPDATE OF status ON public.crm_demos
  FOR EACH ROW EXECUTE FUNCTION public.log_crm_demo_status_change_fn();

-- -----------------------------------------------------------------------------
-- 3. Expand Demo Reports (10 Fields) + Immutable Report History
-- -----------------------------------------------------------------------------
ALTER TABLE public.crm_demo_reports
  DROP CONSTRAINT IF EXISTS crm_demo_reports_demo_status_check;

ALTER TABLE public.crm_demo_reports
  ADD CONSTRAINT crm_demo_reports_demo_status_check
  CHECK (demo_status IN (
    'Scheduled',
    'In Progress',
    'Attended',
    'Completed',
    'Rescheduled',
    'Cancelled',
    'Student Absent',
    'No Show'
  ));

ALTER TABLE public.crm_demo_reports
  ADD COLUMN IF NOT EXISTS speaking_confidence text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS student_response text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.crm_demo_report_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  report_id uuid NOT NULL REFERENCES public.crm_demo_reports(id) ON DELETE CASCADE,
  demo_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number >= 1),
  snapshot jsonb NOT NULL,
  edited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_demo_report_history_demo
  ON public.crm_demo_report_history (company_id, demo_id, version_number DESC);

REVOKE ALL ON public.crm_demo_report_history FROM anon;
GRANT SELECT ON public.crm_demo_report_history TO authenticated;
ALTER TABLE public.crm_demo_report_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_demo_report_history_select_scoped ON public.crm_demo_report_history;
CREATE POLICY crm_demo_report_history_select_scoped ON public.crm_demo_report_history FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR EXISTS (
      SELECT 1 FROM public.crm_demos d
      WHERE d.id = demo_id AND d.company_id = company_id
        AND (
          d.mentor_id = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND d.counsellor_id IS NOT NULL
            AND public.is_marketing_team_member(company_id, d.counsellor_id)
          )
        )
    )
  );

CREATE OR REPLACE FUNCTION public.log_crm_demo_report_history_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_next_ver integer;
BEGIN
  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_ver
  FROM public.crm_demo_report_history
  WHERE report_id = NEW.id;

  INSERT INTO public.crm_demo_report_history (
    company_id, report_id, demo_id, version_number, snapshot, edited_by, recorded_at
  )
  VALUES (
    NEW.company_id, NEW.id, NEW.demo_id, v_next_ver, to_jsonb(NEW), auth.uid(), timezone('utc', now())
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crm_demo_report_history ON public.crm_demo_reports;
CREATE TRIGGER trg_crm_demo_report_history
  AFTER INSERT OR UPDATE ON public.crm_demo_reports
  FOR EACH ROW EXECUTE FUNCTION public.log_crm_demo_report_history_fn();

-- Scope crm_demos & crm_demo_reports for Marketing Head to team scope cleanly
DROP POLICY IF EXISTS crm_demos_select_scoped ON public.crm_demos;
CREATE POLICY crm_demos_select_scoped ON public.crm_demos FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND (
        created_by = auth.uid()
        OR (counsellor_id IS NOT NULL AND public.is_marketing_team_member(company_id, counsellor_id))
      )
    )
    OR (public.get_user_crm_role(company_id) = 'academic_counsellor' AND (counsellor_id = auth.uid() OR created_by = auth.uid()))
    OR (public.get_user_crm_role(company_id) = 'demo_mentor' AND mentor_id = auth.uid())
  );

DROP POLICY IF EXISTS crm_demo_reports_select_scoped ON public.crm_demo_reports;
CREATE POLICY crm_demo_reports_select_scoped ON public.crm_demo_reports FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR EXISTS (
      SELECT 1 FROM public.crm_demos d
      WHERE d.id = demo_id AND d.company_id = company_id
        AND (
          d.mentor_id = auth.uid()
          OR d.counsellor_id = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND d.counsellor_id IS NOT NULL
            AND public.is_marketing_team_member(company_id, d.counsellor_id)
          )
        )
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Upgrade Scoped Demo Fetch RPC (Includes Assigned Date & Admission Status)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_demo_mentor_assigned_demos(uuid);

CREATE OR REPLACE FUNCTION public.get_demo_mentor_assigned_demos(p_company_id uuid)
RETURNS TABLE (
  demo_id uuid,
  lead_id uuid,
  student_id uuid,
  mentor_id uuid,
  counsellor_id uuid,
  student_name text,
  parent_name text,
  primary_phone text,
  course_interested text,
  assigned_date date,
  scheduled_date date,
  scheduled_time text,
  status text,
  admission_status text,
  notes text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
BEGIN
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    d.id AS demo_id,
    d.lead_id,
    d.student_id,
    d.mentor_id,
    d.counsellor_id,
    COALESCE(s.student_name, l.lead_name) AS student_name,
    COALESCE(c.contact_name, '') AS parent_name,
    COALESCE(c.phone, l.phone, '') AS primary_phone,
    l.course_interested,
    d.created_at::date AS assigned_date,
    d.scheduled_date,
    d.scheduled_time,
    d.status,
    CASE
      WHEN l.status = 'Converted' THEN 'Confirmed'
      WHEN l.status = 'Lost' THEN 'Lost'
      ELSE 'Pending'
    END AS admission_status,
    d.notes
  FROM public.crm_demos d
  JOIN public.leads l ON l.id = d.lead_id AND l.company_id = d.company_id
  LEFT JOIN public.students s ON s.id = COALESCE(d.student_id, l.student_id) AND s.company_id = d.company_id
  LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = d.company_id
  WHERE d.company_id = p_company_id
    AND (
      v_role = 'ceo'
      OR (
        v_role = 'marketing_manager'
        AND (d.created_by = auth.uid() OR (d.counsellor_id IS NOT NULL AND public.is_marketing_team_member(p_company_id, d.counsellor_id)))
      )
      OR (v_role = 'academic_counsellor' AND d.counsellor_id = auth.uid())
      OR (v_role = 'demo_mentor' AND d.mentor_id = auth.uid())
    )
  ORDER BY d.scheduled_date ASC, d.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_demo_mentor_assigned_demos(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_demo_mentor_assigned_demos(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. Demo Mentor Leaderboard RPC (Weekly / Monthly / All Time)
--    Strictly counts DemoMentor points & completed demos separately from Counsellors.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_demo_mentor_leaderboard(
  p_company_id uuid,
  p_period text DEFAULT 'all_time'
)
RETURNS TABLE (
  rank_position bigint,
  user_id uuid,
  mentor_name text,
  completed_demos bigint,
  admissions_won bigint,
  total_points numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_since timestamptz := NULL;
BEGIN
  IF NOT (public.is_platform_admin() OR public.is_active_company_member(p_company_id)) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_period = 'weekly' THEN
    v_since := timezone('utc', now()) - interval '7 days';
  ELSIF p_period = 'monthly' THEN
    v_since := timezone('utc', now()) - interval '30 days';
  END IF;

  RETURN QUERY
  WITH mentor_users AS (
    SELECT cm.user_id,
           COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Demo Mentor') AS m_name
    FROM public.company_memberships cm
    JOIN public.roles r ON r.id = cm.role_id
    LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    WHERE cm.company_id = p_company_id
      AND cm.status = 'active'
      AND lower(r.name) = 'demo mentor'
  ),
  demo_counts AS (
    SELECT d.mentor_id,
           COUNT(*) FILTER (WHERE d.status IN ('Completed', 'Attended')) AS completed_cnt
    FROM public.crm_demos d
    WHERE d.company_id = p_company_id
      AND (v_since IS NULL OR d.scheduled_date >= v_since::date)
    GROUP BY d.mentor_id
  ),
  point_stats AS (
    SELECT pt.mentor_id,
           COUNT(*) FILTER (WHERE pt.transaction_type = 'Earned' AND pt.status = 'Approved') AS won_cnt,
           COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS net_pts
    FROM public.point_transactions pt
    WHERE pt.company_id = p_company_id
      AND pt.point_category = 'DemoMentor'
      AND pt.mentor_id IS NOT NULL
      AND (v_since IS NULL OR pt.created_at >= v_since)
    GROUP BY pt.mentor_id
  ),
  ranked AS (
    SELECT
      mu.user_id,
      mu.m_name AS mentor_name,
      COALESCE(dc.completed_cnt, 0) AS completed_demos,
      COALESCE(ps.won_cnt, 0) AS admissions_won,
      COALESCE(ps.net_pts, 0) AS total_points
    FROM mentor_users mu
    LEFT JOIN demo_counts dc ON dc.mentor_id = mu.user_id
    LEFT JOIN point_stats ps ON ps.mentor_id = mu.user_id
  )
  SELECT
    RANK() OVER (ORDER BY ranked.total_points DESC, ranked.admissions_won DESC, ranked.completed_demos DESC) AS rank_position,
    ranked.user_id,
    ranked.mentor_name,
    ranked.completed_demos,
    ranked.admissions_won,
    ranked.total_points
  FROM ranked
  ORDER BY rank_position ASC, ranked.mentor_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_demo_mentor_leaderboard(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_demo_mentor_leaderboard(uuid, text) TO authenticated;

COMMIT;
