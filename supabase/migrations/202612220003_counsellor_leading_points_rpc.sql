-- =============================================================================
-- Migration: 202612220003_counsellor_leading_points_rpc.sql
-- Purpose:
--   Provide SECURITY DEFINER RPCs so Academic Counsellors can view the exact
--   "Academic Counsellor Leading Points" ranking across all active counsellors
--   without exposing other counsellors' lead PII through RLS:
--     1. get_counsellor_leading_points_scoreboard(company_id, start_date, end_date, criterion)
--     2. get_crm_activity_months(company_id)
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_crm_activity_months(
  p_company_id uuid
)
RETURNS TABLE (month_key text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT DISTINCT m_key
  FROM (
    SELECT to_char(timezone('Asia/Kolkata', l.created_at)::date, 'YYYY-MM') AS m_key
    FROM public.leads l
    WHERE l.company_id = p_company_id AND l.created_at IS NOT NULL
    UNION
    SELECT to_char(timezone('Asia/Kolkata', l.updated_at)::date, 'YYYY-MM') AS m_key
    FROM public.leads l
    WHERE l.company_id = p_company_id AND l.updated_at IS NOT NULL
    UNION
    SELECT to_char(timezone('Asia/Kolkata', li.interaction_date)::date, 'YYYY-MM') AS m_key
    FROM public.lead_interactions li
    WHERE li.company_id = p_company_id AND li.interaction_date IS NOT NULL
    UNION
    SELECT to_char(COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date), 'YYYY-MM') AS m_key
    FROM public.crm_demos d
    WHERE d.company_id = p_company_id AND (d.created_at IS NOT NULL OR d.scheduled_date IS NOT NULL)
    UNION
    SELECT to_char(COALESCE(timezone('Asia/Kolkata', car.confirmed_at)::date, car.payment_date), 'YYYY-MM') AS m_key
    FROM public.crm_admission_records car
    WHERE car.company_id = p_company_id AND (car.confirmed_at IS NOT NULL OR car.payment_date IS NOT NULL)
  ) months
  WHERE m_key ~ '^\d{4}-\d{2}$'
  ORDER BY m_key DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_crm_activity_months(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_counsellor_leading_points_scoreboard(
  p_company_id uuid,
  p_start_date date,
  p_end_date date,
  p_criterion text DEFAULT 'call_connected'
)
RETURNS TABLE (
  rank_position bigint,
  user_id uuid,
  full_name text,
  call_connected bigint,
  processing_stage_count bigint,
  demo_converted bigint,
  stuck_stage_count bigint,
  dead_stage_count bigint,
  admissions bigint,
  score bigint,
  criterion_value bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_start date := LEAST(p_start_date, p_end_date);
  v_end date := GREATEST(p_start_date, p_end_date);
  v_crit text := lower(trim(COALESCE(p_criterion, 'call_connected')));
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  WITH counsellors AS (
    SELECT
      cm.user_id,
      COALESCE(NULLIF(trim(up.full_name), ''), up.email, cm.designation, 'Counsellor') AS full_name
    FROM public.company_memberships cm
    LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    LEFT JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id
      AND cm.status = 'active'
      AND lower(trim(COALESCE(r.name, ''))) IN ('admission counsellor', 'academic counsellor', 'academic_counsellor', 'admission_counsellor')
  ),
  lead_meta AS (
    SELECT
      l.id,
      l.assigned_to,
      l.status,
      l.enquiry_date,
      l.last_contacted_at,
      l.created_at,
      l.updated_at,
      CASE
        WHEN COALESCE(ps.is_won_stage, false) OR l.status = 'Converted' OR lower(trim(COALESCE(ps.name, ''))) IN ('admission', 'admission won')
          THEN 'won'
        WHEN COALESCE(ps.is_lost_stage, false) OR l.status = 'Lost' OR lower(trim(COALESCE(ps.name, ''))) IN ('wrong lead', 'wrong data', 'not interested', 'lost')
          THEN 'dead'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('switch off', 'switched off', 'busy', 'call not responding', 'call not attending', 'call not connected', 'not connected')
          THEN 'stuck'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('demo booked', 'demo scheduled', 'to demo', 'demo completed')
          THEN 'demo'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('follow-up', 'follow up', 'followup', 'interest', 'interested', 'contacted')
          THEN 'processing'
        ELSE 'new'
      END AS stage_bucket
    FROM public.leads l
    LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
    WHERE l.company_id = p_company_id
  ),
  calls_by_counsellor AS (
    SELECT c.user_id, ev.lead_id
    FROM counsellors c
    JOIN public.lead_interactions li ON li.company_id = p_company_id AND li.employee_id = c.user_id AND li.interaction_type = 'Call'
    JOIN (SELECT id AS lead_id, stage_bucket FROM lead_meta) ev ON ev.lead_id = li.lead_id
    WHERE timezone('Asia/Kolkata', li.interaction_date)::date BETWEEN v_start AND v_end
  ),
  connected_calls AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt
    FROM counsellors c
    LEFT JOIN (
      SELECT li.employee_id AS uid, li.lead_id
      FROM public.lead_interactions li
      JOIN lead_meta lm ON lm.id = li.lead_id
      WHERE li.company_id = p_company_id
        AND li.interaction_type = 'Call'
        AND timezone('Asia/Kolkata', li.interaction_date)::date BETWEEN v_start AND v_end
        AND lm.stage_bucket NOT IN ('new', 'stuck')
      UNION
      SELECT lm.assigned_to AS uid, lm.id AS lead_id
      FROM lead_meta lm
      WHERE lm.assigned_to IS NOT NULL
        AND lm.last_contacted_at IS NOT NULL
        AND timezone('Asia/Kolkata', lm.last_contacted_at)::date BETWEEN v_start AND v_end
        AND lm.stage_bucket NOT IN ('new', 'stuck')
    ) u ON u.uid = c.user_id
    GROUP BY c.user_id
  ),
  demo_counts AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt
    FROM counsellors c
    LEFT JOIN (
      SELECT d.counsellor_id AS uid, d.lead_id
      FROM public.crm_demos d
      WHERE d.company_id = p_company_id
        AND d.counsellor_id IS NOT NULL
        AND d.status <> 'Cancelled'
        AND COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date) BETWEEN v_start AND v_end
      UNION
      SELECT d.mentor_id AS uid, d.lead_id
      FROM public.crm_demos d
      WHERE d.company_id = p_company_id
        AND d.mentor_id IS NOT NULL
        AND d.status <> 'Cancelled'
        AND COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date) BETWEEN v_start AND v_end
      UNION
      SELECT lm.assigned_to AS uid, lm.id AS lead_id
      FROM lead_meta lm
      WHERE lm.assigned_to IS NOT NULL
        AND lm.stage_bucket = 'demo'
        AND COALESCE(
          timezone('Asia/Kolkata', lm.updated_at)::date,
          lm.enquiry_date,
          timezone('Asia/Kolkata', lm.created_at)::date
        ) BETWEEN v_start AND v_end
    ) u ON u.uid = c.user_id
    GROUP BY c.user_id
  ),
  stage_touched AS (
    SELECT
      lm.assigned_to AS uid,
      lm.id AS lead_id,
      lm.stage_bucket
    FROM lead_meta lm
    WHERE lm.assigned_to IS NOT NULL
      AND (
        COALESCE(
          timezone('Asia/Kolkata', lm.updated_at)::date,
          timezone('Asia/Kolkata', lm.last_contacted_at)::date,
          lm.enquiry_date,
          timezone('Asia/Kolkata', lm.created_at)::date
        ) BETWEEN v_start AND v_end
        OR EXISTS (
          SELECT 1 FROM calls_by_counsellor cb
          WHERE cb.user_id = lm.assigned_to AND cb.lead_id = lm.id
        )
      )
  ),
  stage_counts AS (
    SELECT
      c.user_id,
      COUNT(DISTINCT CASE WHEN st.stage_bucket IN ('processing', 'demo') THEN st.lead_id END) AS processing_cnt,
      COUNT(DISTINCT CASE WHEN st.stage_bucket = 'stuck' THEN st.lead_id END) AS stuck_cnt,
      COUNT(DISTINCT CASE WHEN st.stage_bucket = 'dead' THEN st.lead_id END) AS dead_cnt
    FROM counsellors c
    LEFT JOIN stage_touched st ON st.uid = c.user_id
    GROUP BY c.user_id
  ),
  admission_counts AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt
    FROM counsellors c
    LEFT JOIN (
      SELECT car.counsellor_id AS uid, car.lead_id
      FROM public.crm_admission_records car
      JOIN lead_meta lm ON lm.id = car.lead_id
      WHERE car.company_id = p_company_id
        AND car.counsellor_id IS NOT NULL
        AND lm.stage_bucket = 'won'
        AND COALESCE(timezone('Asia/Kolkata', car.confirmed_at)::date, car.payment_date) BETWEEN v_start AND v_end
      UNION
      SELECT lm.assigned_to AS uid, lm.id AS lead_id
      FROM lead_meta lm
      WHERE lm.assigned_to IS NOT NULL
        AND lm.stage_bucket = 'won'
        AND COALESCE(
          timezone('Asia/Kolkata', lm.updated_at)::date,
          lm.enquiry_date,
          timezone('Asia/Kolkata', lm.created_at)::date
        ) BETWEEN v_start AND v_end
    ) u ON u.uid = c.user_id
    GROUP BY c.user_id
  ),
  assembled AS (
    SELECT
      c.user_id,
      c.full_name,
      COALESCE(cc.cnt, 0) AS call_connected,
      COALESCE(sc.processing_cnt, 0) AS processing_stage_count,
      COALESCE(dc.cnt, 0) AS demo_converted,
      COALESCE(sc.stuck_cnt, 0) AS stuck_stage_count,
      COALESCE(sc.dead_cnt, 0) AS dead_stage_count,
      COALESCE(ac.cnt, 0) AS admissions,
      GREATEST(
        0,
        COALESCE(cc.cnt, 0) * 1
        + COALESCE(sc.processing_cnt, 0) * 2
        + COALESCE(dc.cnt, 0) * 5
        + COALESCE(ac.cnt, 0) * 10
        - COALESCE(sc.stuck_cnt, 0) * 1
        - COALESCE(sc.dead_cnt, 0) * 1
      )::bigint AS score
    FROM counsellors c
    LEFT JOIN connected_calls cc ON cc.user_id = c.user_id
    LEFT JOIN demo_counts dc ON dc.user_id = c.user_id
    LEFT JOIN stage_counts sc ON sc.user_id = c.user_id
    LEFT JOIN admission_counts ac ON ac.user_id = c.user_id
  ),
  with_criterion AS (
    SELECT
      a.*,
      CASE
        WHEN v_crit = 'processing' THEN a.processing_stage_count
        WHEN v_crit = 'demo' THEN a.demo_converted
        WHEN v_crit = 'admission' THEN a.admissions
        WHEN v_crit = 'low_dead' THEN a.dead_stage_count
        WHEN v_crit = 'low_stuck' THEN a.stuck_stage_count
        ELSE a.call_connected
      END AS criterion_value
    FROM assembled a
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY
        CASE WHEN v_crit IN ('low_dead', 'low_stuck') THEN wc.criterion_value ELSE -wc.criterion_value END ASC,
        wc.score DESC,
        wc.admissions DESC,
        wc.demo_converted DESC,
        wc.processing_stage_count DESC,
        wc.call_connected DESC,
        wc.full_name ASC
    ) AS rank_position,
    wc.user_id,
    wc.full_name,
    wc.call_connected,
    wc.processing_stage_count,
    wc.demo_converted,
    wc.stuck_stage_count,
    wc.dead_stage_count,
    wc.admissions,
    wc.score,
    wc.criterion_value
  FROM with_criterion wc
  ORDER BY rank_position ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_counsellor_leading_points_scoreboard(uuid, date, date, text) TO authenticated;

COMMIT;
