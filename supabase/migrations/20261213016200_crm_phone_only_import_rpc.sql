-- =============================================================================
-- Migration: 20261213016200_crm_phone_only_import_rpc.sql
-- Purpose:   Allow phone-only CRM bulk lead imports where Parent Name, Student Name,
--            and other optional metadata may be omitted cleanly.
-- Notes:     Non-destructive idempotent function replacement.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.create_waytone_lead_atomic(
  p_company_id uuid,
  p_parent_name text DEFAULT '',
  p_primary_phone text DEFAULT '',
  p_whatsapp_number text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_place text DEFAULT NULL,
  p_student_name text DEFAULT NULL,
  p_grade_class text DEFAULT '',
  p_age integer DEFAULT NULL,
  p_gender text DEFAULT NULL,
  p_course_interested text DEFAULT '',
  p_source_id uuid DEFAULT NULL,
  p_pipeline_id uuid DEFAULT NULL,
  p_stage_id uuid DEFAULT NULL,
  p_assigned_to uuid DEFAULT NULL,
  p_priority text DEFAULT 'Medium',
  p_enquiry_date date DEFAULT CURRENT_DATE,
  p_next_followup_date date DEFAULT NULL,
  p_next_followup_time text DEFAULT NULL,
  p_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_norm_phone text := public.normalize_phone(p_primary_phone);
  v_clean_phone text := NULLIF(trim(COALESCE(p_primary_phone, '')), '');
  v_contact_label text;
  v_student_label text := NULLIF(trim(COALESCE(p_student_name, '')), '');
  v_contact_id uuid;
  v_student_id uuid;
  v_pipeline_id uuid := p_pipeline_id;
  v_stage_id uuid := p_stage_id;
  v_lead_id uuid;
  v_lead_display text;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(p_company_id, 'crm', 'leads', 'Create')
  ) THEN
    RAISE EXCEPTION 'Unauthorized to create CRM leads for this company'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_clean_phone IS NULL OR v_norm_phone IS NULL THEN
    RAISE EXCEPTION 'Phone number is required to create a CRM lead'
      USING ERRCODE = 'check_violation';
  END IF;

  v_contact_label := COALESCE(NULLIF(trim(COALESCE(p_parent_name, '')), ''), v_clean_phone);

  IF v_pipeline_id IS NULL THEN
    SELECT id INTO v_pipeline_id
    FROM public.pipelines
    WHERE company_id = p_company_id AND is_default = true AND is_active = true
    LIMIT 1;
  END IF;

  IF v_stage_id IS NULL AND v_pipeline_id IS NOT NULL THEN
    SELECT id INTO v_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_pipeline_id
    ORDER BY sort_order ASC
    LIMIT 1;
  END IF;

  IF v_pipeline_id IS NULL OR v_stage_id IS NULL THEN
    RAISE EXCEPTION 'Default CRM pipeline and stage must exist before creating a lead'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_norm_phone IS NOT NULL THEN
    SELECT id INTO v_contact_id
    FROM public.contacts
    WHERE company_id = p_company_id
      AND normalized_phone = v_norm_phone
      AND lower(trim(contact_name)) = lower(trim(v_contact_label))
    LIMIT 1;
  END IF;

  IF v_contact_id IS NULL THEN
    INSERT INTO public.contacts (
      company_id, contact_name, phone, whatsapp_number, email, contact_type, address, place
    )
    VALUES (
      p_company_id, v_contact_label, v_clean_phone,
      NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''),
      NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
      'Parent',
      NULLIF(trim(COALESCE(p_address, '')), ''),
      NULLIF(trim(COALESCE(p_place, '')), '')
    )
    RETURNING id INTO v_contact_id;
  END IF;

  IF v_student_label IS NOT NULL THEN
    INSERT INTO public.students (
      company_id, contact_id, student_name, grade_class, age, gender, status, created_by
    )
    VALUES (
      p_company_id, v_contact_id, v_student_label, COALESCE(trim(p_grade_class), ''),
      p_age, NULLIF(trim(COALESCE(p_gender, '')), ''), 'Enquiry', auth.uid()
    )
    RETURNING id INTO v_student_id;
  END IF;

  v_lead_display := CASE
    WHEN v_student_label IS NOT NULL AND NULLIF(trim(COALESCE(p_parent_name, '')), '') IS NOT NULL
      THEN v_student_label || ' (' || trim(p_parent_name) || ')'
    WHEN v_student_label IS NOT NULL
      THEN v_student_label
    ELSE v_contact_label
  END;

  INSERT INTO public.leads (
    company_id, lead_name, contact_id, student_id, email, phone, source_id,
    pipeline_id, stage_id, assigned_to, priority, status, course_interested,
    enquiry_date, next_followup_date, next_followup_time, notes, created_by
  )
  VALUES (
    p_company_id, v_lead_display, v_contact_id, v_student_id,
    NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
    v_clean_phone, p_source_id, v_pipeline_id, v_stage_id, p_assigned_to,
    p_priority, 'Open', COALESCE(trim(p_course_interested), ''),
    COALESCE(p_enquiry_date, CURRENT_DATE), p_next_followup_date,
    NULLIF(trim(COALESCE(p_next_followup_time, '')), ''),
    COALESCE(p_notes, ''), auth.uid()
  )
  RETURNING id INTO v_lead_id;

  INSERT INTO public.lead_contacts (company_id, lead_id, contact_id, relationship_type)
  VALUES (p_company_id, v_lead_id, v_contact_id, 'Parent')
  ON CONFLICT (lead_id, contact_id) DO NOTHING;

  IF p_assigned_to IS NOT NULL THEN
    INSERT INTO public.lead_assignments (company_id, lead_id, assigned_to, assigned_by, assignment_type, reason)
    VALUES (p_company_id, v_lead_id, p_assigned_to, auth.uid(), 'Manual', 'Initial enquiry intake assignment');
  END IF;

  IF p_next_followup_date IS NOT NULL THEN
    DECLARE
      v_followup_ts timestamptz;
    BEGIN
      BEGIN
        v_followup_ts := (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00'))::timestamptz;
      EXCEPTION WHEN others THEN
        v_followup_ts := (p_next_followup_date::text || ' 10:00:00')::timestamptz;
      END;
      INSERT INTO public.lead_followups (
        company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time,
        followup_type, status, notes, created_by
      )
      VALUES (
        p_company_id, v_lead_id, p_assigned_to,
        v_followup_ts,
        p_next_followup_date, NULLIF(trim(COALESCE(p_next_followup_time, '')), ''),
        'Call', 'Scheduled', COALESCE(p_notes, ''), auth.uid()
      );
    END;
  END IF;

  RETURN v_lead_id;
END;
$$;

COMMIT;
