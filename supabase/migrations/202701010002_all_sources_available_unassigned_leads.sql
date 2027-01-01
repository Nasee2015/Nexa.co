-- =============================================================================
-- Waytone CRM: Show All Available Lead Sources in Grab Next 10 Leads
-- Purpose:
--   Increases get_available_unassigned_leads limit cap from 200 to 10,000 so
--   one high-volume Lead Source (>200 leads) never hides other Lead Sources or
--   protected/locked batches in the Grab Next 10 Leads by Lead Source modal.
-- =============================================================================

BEGIN;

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
  ORDER BY l.created_at ASC, l.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 5000), 1), 10000);
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_unassigned_leads(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_unassigned_leads(uuid, integer) TO authenticated;

COMMIT;
