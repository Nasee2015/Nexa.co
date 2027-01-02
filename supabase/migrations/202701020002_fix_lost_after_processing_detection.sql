-- =============================================================================
-- Waytone CRM: Fix "Lost status can only be selected after a Processing stage"
-- Purpose:
--   1. Aligns PostgreSQL v_has_processing check in move_lead_pipeline_stage and
--      submit_counsellor_call_report with the UI (hasLeadEnteredProcessingStage /
--      resolveLeadCanonicalStage) by also checking lead_interactions.outcome,
--      lead_followups, and crm_demos in addition to pipeline stage & history.
--   2. Maps 'Follow-up', 'Demo Booked', and 'Demo Completed' call outcomes to
--      their pipeline stages inside submit_counsellor_call_report so leads.stage_id
--      always stays in sync.
--   3. Preserves Data Source access locking checks (`is_data_source_accessible_to_user`).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.has_lead_entered_processing_stage(
  p_company_id uuid,
  p_lead_id uuid
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_cur_stage_name text := '';
BEGIN
  SELECT lower(trim(COALESCE(ps.name, '')))
  INTO v_cur_stage_name
  FROM public.leads l
  LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
  WHERE l.id = p_lead_id AND l.company_id = p_company_id;

  IF v_cur_stage_name IN (
    'follow-up', 'follow up', 'followup',
    'demo booked', 'demo scheduled', 'to demo',
    'demo completed',
    'interest', 'interested',
    'lost', 'admission', 'admission won'
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.lead_stage_history lsh
    LEFT JOIN public.pipeline_stages ps_to ON ps_to.id = lsh.to_stage_id
    LEFT JOIN public.pipeline_stages ps_from ON ps_from.id = lsh.from_stage_id
    WHERE lsh.lead_id = p_lead_id
      AND lsh.company_id = p_company_id
      AND (
        lower(trim(COALESCE(ps_to.name, ''))) IN (
          'follow-up', 'follow up', 'followup',
          'demo booked', 'demo scheduled', 'to demo',
          'demo completed',
          'interest', 'interested'
        )
        OR lower(trim(COALESCE(ps_from.name, ''))) IN (
          'follow-up', 'follow up', 'followup',
          'demo booked', 'demo scheduled', 'to demo',
          'demo completed',
          'interest', 'interested'
        )
      )
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.lead_interactions li
    WHERE li.lead_id = p_lead_id
      AND li.company_id = p_company_id
      AND lower(trim(COALESCE(li.outcome, ''))) IN (
        'follow-up', 'follow up', 'followup',
        'demo booked', 'demo scheduled', 'to demo',
        'demo completed',
        'interest', 'interested'
      )
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.lead_followups lf
    WHERE lf.lead_id = p_lead_id
      AND lf.company_id = p_company_id
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.crm_demos cd
    WHERE cd.lead_id = p_lead_id
      AND cd.company_id = p_company_id
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.has_lead_entered_processing_stage(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_lead_entered_processing_stage(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.move_lead_pipeline_stage(
  p_company_id uuid,
  p_lead_id uuid,
  p_to_stage_id uuid,
  p_reason text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_to_stage public.pipeline_stages%ROWTYPE;
  v_has_processing boolean := false;
  v_conversion_id uuid;
  v_demo public.crm_demos%ROWTYPE;
  v_caller_role text := public.get_user_crm_role(p_company_id);
  v_is_vacation boolean := false;
  v_is_dead_end boolean := false;
  v_to_stage_lower text := '';
BEGIN
  IF v_caller_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_caller_role = 'academic_counsellor' AND (
    NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by)
    OR NOT public.is_data_source_accessible_to_user(p_company_id, v_lead.source_id, auth.uid())
  ) THEN
    RAISE EXCEPTION 'Unauthorized lead stage edit' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_to_stage
  FROM public.pipeline_stages
  WHERE id = p_to_stage_id
    AND company_id = p_company_id
    AND pipeline_id = v_lead.pipeline_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid target stage' USING ERRCODE = 'check_violation';
  END IF;

  v_to_stage_lower := lower(trim(v_to_stage.name));

  v_is_vacation := v_to_stage_lower IN (
    'call in vacation',
    'call in vacation / 3 month later',
    'call in vacation / 3m later',
    'vacation',
    'vacation data',
    '3 month later',
    '3 months later'
  );

  v_is_dead_end := v_to_stage.is_lost_stage OR v_to_stage_lower IN ('wrong lead', 'not interested', 'lost');
  v_has_processing := public.has_lead_entered_processing_stage(p_company_id, p_lead_id);

  IF (v_to_stage.is_lost_stage OR v_to_stage_lower = 'lost') AND v_to_stage_lower NOT IN ('wrong lead', 'not interested', 'wrong data') THEN
    IF NOT v_has_processing THEN
      RAISE EXCEPTION 'Lost status can only be selected after a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest). Use Wrong Lead or Not Interested instead.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF v_to_stage_lower = 'not interested' AND v_has_processing THEN
    RAISE EXCEPTION 'Not Interested cannot be selected after entering a Processing stage. Please select Lost instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_to_stage.is_won_stage THEN
    IF v_lead.student_id IS NOT NULL THEN
      UPDATE public.students
      SET status = 'Admitted'
      WHERE id = v_lead.student_id AND company_id = p_company_id;
    END IF;
    INSERT INTO public.lead_conversion_history (company_id, lead_id, target_type, preserved_snapshot, converted_by, notes)
    VALUES (p_company_id, p_lead_id, 'StudentAdmission', to_jsonb(v_lead), auth.uid(), COALESCE(p_reason, ''))
    ON CONFLICT (lead_id, target_type) DO NOTHING
    RETURNING id INTO v_conversion_id;
    IF v_conversion_id IS NULL THEN
      SELECT id INTO v_conversion_id
      FROM public.lead_conversion_history
      WHERE lead_id = p_lead_id AND target_type = 'StudentAdmission'
      LIMIT 1;
    END IF;
  END IF;

  IF v_lead.stage_id IS DISTINCT FROM p_to_stage_id OR v_is_vacation THEN
    PERFORM set_config('app.stage_reason', COALESCE(NULLIF(trim(p_reason), ''), 'Stage updated'), true);
    UPDATE public.leads
    SET stage_id = p_to_stage_id,
        next_followup_date = CASE WHEN v_is_vacation OR v_is_dead_end OR v_to_stage.is_won_stage THEN NULL ELSE next_followup_date END,
        next_followup_time = CASE WHEN v_is_vacation OR v_is_dead_end OR v_to_stage.is_won_stage THEN '' ELSE next_followup_time END,
        status = CASE
          WHEN v_to_stage.is_won_stage THEN 'Converted'
          WHEN v_is_dead_end THEN 'Lost'
          WHEN v_lead.status IN ('Lost', 'Converted') AND NOT v_to_stage.is_won_stage AND NOT v_is_dead_end THEN 'Open'
          ELSE status
        END
    WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  IF v_is_vacation OR v_is_dead_end OR v_to_stage.is_won_stage THEN
    UPDATE public.lead_followups
    SET status = CASE WHEN v_to_stage.is_won_stage THEN 'Completed' ELSE 'Cancelled' END
    WHERE company_id = p_company_id
      AND lead_id = p_lead_id
      AND status = 'Scheduled';
  END IF;

  IF lower(v_to_stage.name) IN ('demo booked', 'to demo') THEN
    SELECT * INTO v_demo
    FROM public.crm_demos
    WHERE lead_id = p_lead_id AND status IN ('Scheduled', 'Rescheduled')
    LIMIT 1;

    IF NOT FOUND AND v_lead.assigned_to IS NOT NULL THEN
      INSERT INTO public.crm_demos (
        company_id, lead_id, counsellor_id, demo_mentor_id,
        student_name, parent_name, primary_phone,
        scheduled_date, scheduled_time, status, notes, created_by
      )
      VALUES (
        p_company_id, p_lead_id, v_lead.assigned_to, NULL,
        COALESCE(NULLIF(v_lead.student_name, ''), v_lead.lead_name),
        COALESCE(NULLIF(v_lead.parent_name, ''), v_lead.lead_name),
        v_lead.primary_phone,
        (timezone('Asia/Kolkata', now())::date + 1),
        '16:00',
        'Scheduled',
        'Moved to Demo Booked',
        auth.uid()
      );
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.move_lead_pipeline_stage(uuid, uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_counsellor_call_report(
  p_company_id uuid,
  p_lead_id uuid,
  p_call_result text,
  p_parent_response text DEFAULT '',
  p_student_requirement text DEFAULT '',
  p_course_discussed text DEFAULT '',
  p_notes text DEFAULT '',
  p_followup_required boolean DEFAULT false,
  p_next_followup_date date DEFAULT NULL,
  p_next_followup_time text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_caller_role text := public.get_user_crm_role(p_company_id);
  v_lead public.leads%ROWTYPE;
  v_interaction_id uuid;
  v_next_stage_id uuid;
  v_followup_ts timestamptz;
  v_clean_note text := trim(COALESCE(p_notes, ''));
  v_result_lower text := lower(trim(COALESCE(p_call_result, '')));
  v_is_vacation boolean := false;
  v_has_processing boolean := false;
BEGIN
  IF v_uid IS NULL OR v_caller_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF char_length(v_clean_note) = 0 THEN
    RAISE EXCEPTION 'Call note is required before finishing this call.' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_caller_role = 'academic_counsellor' AND (
    NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by)
    OR NOT public.is_data_source_accessible_to_user(p_company_id, v_lead.source_id, v_uid)
  ) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_has_processing := public.has_lead_entered_processing_stage(p_company_id, p_lead_id);

  IF v_result_lower = 'not interested' AND v_has_processing THEN
    RAISE EXCEPTION 'Not Interested cannot be selected after entering a Processing stage. Please select Lost instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_is_vacation := v_result_lower IN (
    'call in vacation',
    'call in vacation / 3 month later',
    'call in vacation / 3m later',
    'vacation',
    'vacation data',
    '3 month later',
    '3 months later'
  );

  INSERT INTO public.lead_interactions (
    company_id, lead_id, employee_id, interaction_type, outcome, notes,
    parent_response, student_requirement, course_discussed,
    followup_required, scheduled_followup_date, scheduled_followup_time
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, 'Call', trim(p_call_result), v_clean_note,
    COALESCE(p_parent_response, ''), COALESCE(p_student_requirement, ''), COALESCE(p_course_discussed, ''),
    CASE WHEN v_is_vacation THEN false ELSE COALESCE(p_followup_required, false) END,
    CASE WHEN v_is_vacation THEN NULL ELSE p_next_followup_date END,
    CASE WHEN v_is_vacation THEN '' ELSE COALESCE(p_next_followup_time, '') END
  )
  RETURNING id INTO v_interaction_id;

  UPDATE public.leads
  SET last_contacted_at = timezone('utc', now()),
      notes = v_clean_note,
      course_interested = CASE
        WHEN char_length(trim(COALESCE(p_course_discussed, ''))) > 0 THEN trim(p_course_discussed)
        ELSE course_interested
      END,
      next_followup_date = CASE
        WHEN v_is_vacation THEN NULL
        WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN p_next_followup_date
        ELSE next_followup_date
      END,
      next_followup_time = CASE
        WHEN v_is_vacation THEN ''
        WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN COALESCE(p_next_followup_time, '')
        ELSE next_followup_time
      END
  WHERE id = p_lead_id AND company_id = p_company_id;

  IF v_is_vacation THEN
    UPDATE public.lead_followups
    SET status = 'Cancelled'
    WHERE company_id = p_company_id
      AND lead_id = p_lead_id
      AND status = 'Scheduled';
  ELSIF p_followup_required AND p_next_followup_date IS NOT NULL THEN
    BEGIN
      v_followup_ts := (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00') || '+05:30')::timestamptz;
    EXCEPTION WHEN others THEN
      v_followup_ts := (p_next_followup_date::text || ' 10:00:00+05:30')::timestamptz;
    END;

    INSERT INTO public.lead_followups (
      company_id, lead_id, assigned_to, followup_date, scheduled_date,
      scheduled_time, followup_type, status, notes, created_by
    )
    VALUES (
      p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid), v_followup_ts,
      p_next_followup_date, COALESCE(p_next_followup_time, ''), 'Call', 'Scheduled',
      v_clean_note, v_uid
    );
  END IF;

  IF v_is_vacation THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'call in vacation'
    LIMIT 1;
  ELSIF v_result_lower IN ('follow-up', 'follow up', 'followup') THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('follow-up', 'follow up', 'followup')
    LIMIT 1;
  ELSIF v_result_lower IN ('demo booked', 'demo scheduled', 'to demo') THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('demo booked', 'to demo')
    LIMIT 1;
  ELSIF v_result_lower = 'demo completed' THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'demo completed'
    LIMIT 1;
  ELSIF v_result_lower IN ('interest', 'interested') THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('interest', 'interested')
    LIMIT 1;
  ELSIF v_result_lower IN ('switch off', 'switched off') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('switch off', 'switched off') LIMIT 1;
  ELSIF v_result_lower = 'busy' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'busy' LIMIT 1;
  ELSIF v_result_lower = 'call not responding' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'call not responding' LIMIT 1;
  ELSIF v_result_lower IN ('call not attending', 'call not connected', 'not connected') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'call not attending' LIMIT 1;
  ELSIF v_result_lower IN ('wrong lead', 'wrong data') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('wrong lead', 'wrong data') LIMIT 1;
  ELSIF v_result_lower = 'not interested' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'not interested' LIMIT 1;
  ELSIF v_result_lower = 'lost' AND (v_has_processing OR p_followup_required) THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'lost' LIMIT 1;
  END IF;

  IF v_next_stage_id IS NOT NULL AND v_next_stage_id IS DISTINCT FROM v_lead.stage_id THEN
    PERFORM set_config('app.stage_reason', 'Stage updated after call report', true);
    UPDATE public.leads
    SET stage_id = v_next_stage_id,
        status = CASE
          WHEN v_result_lower IN ('wrong lead', 'wrong data', 'not interested', 'lost') THEN 'Lost'
          WHEN v_is_vacation THEN 'Open'
          ELSE status
        END
    WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  RETURN v_interaction_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_counsellor_call_report(uuid, uuid, text, text, text, text, text, boolean, date, text) TO authenticated;

COMMIT;
