-- =============================================================================
-- Migration: 202612220002_fix_scoreboard_admissions_count.sql
-- Purpose:
--   Fix Company Scoreboard (`get_crm_scoreboard`) counting historical
--   `lead_stage_history` Admission/Won transitions for leads that were
--   subsequently moved back out of Admission (e.g., to Call Not Attending or
--   New Enquiry), which caused `Admissions` to show 1 when actual Admissions = 0.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_crm_scoreboard(
  p_company_id uuid,
  p_period text DEFAULT 'live'
)
RETURNS TABLE (
  rank_position bigint,
  membership_id uuid,
  user_id uuid,
  full_name text,
  role_name text,
  demos_count bigint,
  admissions_count bigint,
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
  v_ist_now timestamp := timezone('Asia/Kolkata', now());
  v_ist_today date := v_ist_now::date;
  v_start_date date;
  v_end_date date;
  v_period_norm text := lower(trim(COALESCE(p_period, 'live')));
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_period_norm = 'yesterday' THEN
    v_start_date := v_ist_today - 1;
    v_end_date := v_ist_today - 1;
  ELSIF v_period_norm = 'week' THEN
    v_start_date := v_ist_today - 6;
    v_end_date := v_ist_today;
  ELSIF v_period_norm = 'month' THEN
    v_start_date := date_trunc('month', v_ist_now)::date;
    v_end_date := v_ist_today;
  ELSE
    -- 'live' = today in Asia/Kolkata IST
    v_start_date := v_ist_today;
    v_end_date := v_ist_today;
  END IF;

  RETURN QUERY
  WITH staff AS (
    SELECT
      cm.id AS membership_id,
      cm.user_id,
      COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Staff Member') AS full_name,
      CASE
        WHEN lower(COALESCE(r.name, '')) = 'admission counsellor' THEN 'Academic Counsellor'
        ELSE COALESCE(r.name, 'Staff')
      END AS role_name
    FROM public.company_memberships cm
    LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    LEFT JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id
      AND cm.status = 'active'
  ),
  demo_events AS (
    SELECT DISTINCT COALESCE(l.assigned_to, lsh.changed_by) AS staff_uid, lsh.lead_id
    FROM public.lead_stage_history lsh
    JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id AND ps.company_id = lsh.company_id
    JOIN public.leads l ON l.id = lsh.lead_id AND l.company_id = lsh.company_id
    LEFT JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE lsh.company_id = p_company_id
      AND lower(trim(ps.name)) IN ('demo booked', 'demo scheduled')
      AND lower(trim(COALESCE(cur_ps.name, ''))) NOT IN ('new enquiry', 'wrong lead', 'wrong data')
      AND timezone('Asia/Kolkata', lsh.changed_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT COALESCE(d.mentor_id, d.counsellor_id) AS staff_uid, d.lead_id
    FROM public.crm_demos d
    WHERE d.company_id = p_company_id
      AND d.status <> 'Cancelled'
      AND timezone('Asia/Kolkata', d.created_at)::date BETWEEN v_start_date AND v_end_date
  ),
  demo_counts AS (
    SELECT staff_uid, COUNT(DISTINCT lead_id) AS demos_count
    FROM demo_events
    WHERE staff_uid IS NOT NULL
    GROUP BY staff_uid
  ),
  admission_events AS (
    -- Only count leads that are STILL actively in an Admission/Won stage
    SELECT DISTINCT COALESCE(l.assigned_to, lsh.changed_by) AS staff_uid, lsh.lead_id
    FROM public.lead_stage_history lsh
    JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id AND ps.company_id = lsh.company_id
    JOIN public.leads l ON l.id = lsh.lead_id AND l.company_id = lsh.company_id
    JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE lsh.company_id = p_company_id
      AND ps.is_won_stage = true
      AND (cur_ps.is_won_stage = true OR l.status = 'Converted')
      AND timezone('Asia/Kolkata', lsh.changed_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT car.counsellor_id AS staff_uid, car.lead_id
    FROM public.crm_admission_records car
    JOIN public.leads l ON l.id = car.lead_id AND l.company_id = car.company_id
    JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE car.company_id = p_company_id
      AND car.counsellor_id IS NOT NULL
      AND (cur_ps.is_won_stage = true OR l.status = 'Converted')
      AND timezone('Asia/Kolkata', car.created_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT pt.mentor_id AS staff_uid, pt.lead_id
    FROM public.point_transactions pt
    JOIN public.leads l ON l.id = pt.lead_id AND l.company_id = pt.company_id
    JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE pt.company_id = p_company_id
      AND pt.point_category = 'DemoMentor'
      AND pt.status = 'Approved'
      AND pt.mentor_id IS NOT NULL
      AND pt.lead_id IS NOT NULL
      AND (cur_ps.is_won_stage = true OR l.status = 'Converted')
      AND timezone('Asia/Kolkata', pt.created_at)::date BETWEEN v_start_date AND v_end_date
  ),
  admission_counts AS (
    SELECT staff_uid, COUNT(DISTINCT lead_id) AS admissions_count
    FROM admission_events
    WHERE staff_uid IS NOT NULL
    GROUP BY staff_uid
  ),
  pts AS (
    SELECT
      pt.membership_id,
      COALESCE(SUM(CASE WHEN pt.point_category = 'Counsellor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS c_pts,
      COALESCE(SUM(CASE WHEN pt.point_category = 'DemoMentor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS m_pts,
      COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS t_pts
    FROM public.point_transactions pt
    WHERE pt.company_id = p_company_id
      AND timezone('Asia/Kolkata', pt.created_at)::date BETWEEN v_start_date AND v_end_date
    GROUP BY pt.membership_id
  ),
  combined AS (
    SELECT
      s.membership_id,
      s.user_id,
      s.full_name,
      s.role_name,
      COALESCE(dc.demos_count, 0) AS demos_count,
      COALESCE(ac.admissions_count, 0) AS admissions_count,
      COALESCE(p.c_pts, 0) AS counsellor_points,
      COALESCE(p.m_pts, 0) AS demo_mentor_points,
      COALESCE(p.t_pts, 0) AS total_points
    FROM staff s
    LEFT JOIN demo_counts dc ON dc.staff_uid = s.user_id
    LEFT JOIN admission_counts ac ON ac.staff_uid = s.user_id
    LEFT JOIN pts p ON p.membership_id = s.membership_id
  )
  SELECT
    RANK() OVER (ORDER BY c.total_points DESC, c.admissions_count DESC, c.demos_count DESC, c.full_name ASC) AS rank_position,
    c.membership_id,
    c.user_id,
    c.full_name,
    c.role_name,
    c.demos_count,
    c.admissions_count,
    c.counsellor_points,
    c.demo_mentor_points,
    c.total_points
  FROM combined c
  ORDER BY c.total_points DESC, c.admissions_count DESC, c.demos_count DESC, c.full_name ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_crm_scoreboard(uuid, text) TO authenticated;

COMMIT;
