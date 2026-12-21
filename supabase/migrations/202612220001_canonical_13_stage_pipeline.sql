-- =============================================================================
-- Migration: 202612220001_canonical_13_stage_pipeline.sql
-- Purpose:
--   Standardize Waytone CRM to the exact 5-group, 13-stage Lead Pipeline:
--     Not Started:  New Enquiry (1)
--     Processing:   Follow-up (2), Demo Booked (3), Demo Completed (4), Interest (5)
--     Stuck:        Switch Off (6), Busy (7), Call Not Responding (8), Call Not Attending (9)
--     Won:          Admission (10)
--     Dead End:     Wrong Lead (11), Not Interested (12), Lost (13 - only after Processing stage)
--   - Removes all other pipeline stages (e.g. Contacted).
--   - Safely migrates existing leads and interaction outcomes; any ambiguous or
--     removed-stage leads are converted cleanly to unassigned New Enquiry status.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_pipe record;
  v_new_id uuid;
  v_followup_id uuid;
  v_demo_booked_id uuid;
  v_demo_done_id uuid;
  v_interest_id uuid;
  v_switch_off_id uuid;
  v_busy_id uuid;
  v_not_resp_id uuid;
  v_not_att_id uuid;
  v_adm_id uuid;
  v_wrong_id uuid;
  v_not_int_id uuid;
  v_lost_id uuid;
  v_lead record;
  v_latest_outcome text;
  v_target_stage_id uuid;
BEGIN
  FOR v_pipe IN
    SELECT id AS pipeline_id, company_id
    FROM public.pipelines
  LOOP
    -- 1. Rename clear legacy names if canonical name doesn't exist yet on this pipeline
    IF EXISTS (
      SELECT 1 FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'interested'
    ) AND NOT EXISTS (
      SELECT 1 FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'interest'
    ) THEN
      UPDATE public.pipeline_stages
      SET name = 'Interest'
      WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'interested';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'follow up'
    ) AND NOT EXISTS (
      SELECT 1 FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'follow-up'
    ) THEN
      UPDATE public.pipeline_stages
      SET name = 'Follow-up'
      WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'follow up';
    END IF;

    -- 2. Insert/ensure all 13 canonical stages exist
    INSERT INTO public.pipeline_stages (company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage)
    VALUES
      (v_pipe.company_id, v_pipe.pipeline_id, 'New Enquiry',         '#64748B', 10,  1,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Follow-up',           '#2563EB', 35,  2,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Demo Booked',         '#D97706', 55,  3,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Demo Completed',      '#CA8A04', 70,  4,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Interest',            '#16A34A', 80,  5,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Switch Off',          '#0F172A', 15,  6,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Busy',                '#0F172A', 15,  7,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Call Not Responding', '#0F172A', 15,  8,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Call Not Attending',  '#0F172A', 15,  9,  false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Admission',           '#16A34A', 100, 10, true,  false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Wrong Lead',          '#DC2626', 0,   11, false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Not Interested',      '#DC2626', 0,   12, false, false),
      (v_pipe.company_id, v_pipe.pipeline_id, 'Lost',                '#DC2626', 0,   13, false, true)
    ON CONFLICT DO NOTHING;

    -- 3. Enforce canonical casing, order, and won/lost flags
    UPDATE public.pipeline_stages SET sort_order = 1,  color = '#64748B', probability = 10,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'new enquiry';
    UPDATE public.pipeline_stages SET sort_order = 2,  color = '#2563EB', probability = 35,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'follow-up';
    UPDATE public.pipeline_stages SET sort_order = 3,  color = '#D97706', probability = 55,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'demo booked';
    UPDATE public.pipeline_stages SET sort_order = 4,  color = '#CA8A04', probability = 70,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'demo completed';
    UPDATE public.pipeline_stages SET sort_order = 5,  color = '#16A34A', probability = 80,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'interest';
    UPDATE public.pipeline_stages SET sort_order = 6,  color = '#0F172A', probability = 15,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'switch off';
    UPDATE public.pipeline_stages SET sort_order = 7,  color = '#0F172A', probability = 15,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'busy';
    UPDATE public.pipeline_stages SET sort_order = 8,  color = '#0F172A', probability = 15,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'call not responding';
    UPDATE public.pipeline_stages SET sort_order = 9,  color = '#0F172A', probability = 15,  is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'call not attending';
    UPDATE public.pipeline_stages SET sort_order = 10, color = '#16A34A', probability = 100, is_won_stage = true,  is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'admission';
    UPDATE public.pipeline_stages SET sort_order = 11, color = '#DC2626', probability = 0,   is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'wrong lead';
    UPDATE public.pipeline_stages SET sort_order = 12, color = '#DC2626', probability = 0,   is_won_stage = false, is_lost_stage = false WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'not interested';
    UPDATE public.pipeline_stages SET sort_order = 13, color = '#DC2626', probability = 0,   is_won_stage = false, is_lost_stage = true  WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'lost';

    SELECT id INTO v_new_id         FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'new enquiry' LIMIT 1;
    SELECT id INTO v_followup_id    FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'follow-up' LIMIT 1;
    SELECT id INTO v_demo_booked_id FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'demo booked' LIMIT 1;
    SELECT id INTO v_demo_done_id   FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'demo completed' LIMIT 1;
    SELECT id INTO v_interest_id    FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'interest' LIMIT 1;
    SELECT id INTO v_switch_off_id  FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'switch off' LIMIT 1;
    SELECT id INTO v_busy_id        FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'busy' LIMIT 1;
    SELECT id INTO v_not_resp_id    FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'call not responding' LIMIT 1;
    SELECT id INTO v_not_att_id     FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'call not attending' LIMIT 1;
    SELECT id INTO v_adm_id         FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'admission' LIMIT 1;
    SELECT id INTO v_wrong_id       FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'wrong lead' LIMIT 1;
    SELECT id INTO v_not_int_id     FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'not interested' LIMIT 1;
    SELECT id INTO v_lost_id        FROM public.pipeline_stages WHERE pipeline_id = v_pipe.pipeline_id AND lower(name) = 'lost' LIMIT 1;

    -- 4. Remap existing leads cleanly; convert doubtful / removed stages (like Contacted) to Unassigned (New Enquiry)
    PERFORM set_config('app.stage_reason', 'Standardized to canonical 13-stage CRM pipeline', true);

    FOR v_lead IN
      SELECT l.id, l.stage_id, l.status, lower(COALESCE(ps.name, '')) AS cur_stage_lower
      FROM public.leads l
      LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id
      WHERE l.pipeline_id = v_pipe.pipeline_id AND l.company_id = v_pipe.company_id
    LOOP
      SELECT lower(trim(COALESCE(li.outcome, ''))) INTO v_latest_outcome
      FROM public.lead_interactions li
      WHERE li.lead_id = v_lead.id AND li.company_id = v_pipe.company_id AND li.interaction_type = 'Call'
      ORDER BY li.interaction_date DESC
      LIMIT 1;

      v_target_stage_id := NULL;

      IF v_lead.status IN ('Converted', 'Won') OR v_lead.cur_stage_lower IN ('admission', 'admission won') THEN
        v_target_stage_id := v_adm_id;
      ELSIF v_lead.status = 'Lost' OR v_lead.cur_stage_lower = 'lost' THEN
        v_target_stage_id := v_lost_id;
      ELSIF v_latest_outcome IN ('wrong data', 'wrong lead') OR v_lead.cur_stage_lower IN ('wrong data', 'wrong lead') THEN
        v_target_stage_id := v_wrong_id;
      ELSIF v_latest_outcome = 'not interested' OR v_lead.cur_stage_lower = 'not interested' THEN
        v_target_stage_id := v_not_int_id;
      ELSIF v_latest_outcome IN ('switch off', 'switched off') THEN
        v_target_stage_id := v_switch_off_id;
      ELSIF v_latest_outcome = 'busy' THEN
        v_target_stage_id := v_busy_id;
      ELSIF v_latest_outcome = 'call not responding' THEN
        v_target_stage_id := v_not_resp_id;
      ELSIF v_latest_outcome IN ('call not attending', 'call not connected', 'not connected') THEN
        v_target_stage_id := v_not_att_id;
      ELSIF v_lead.cur_stage_lower IN ('demo scheduled', 'to demo', 'demo booked') THEN
        v_target_stage_id := v_demo_booked_id;
      ELSIF v_lead.cur_stage_lower = 'demo completed' THEN
        v_target_stage_id := v_demo_done_id;
      ELSIF v_lead.cur_stage_lower IN ('interest', 'interested') THEN
        v_target_stage_id := v_interest_id;
      ELSIF v_lead.cur_stage_lower IN ('follow-up', 'follow up') THEN
        v_target_stage_id := v_followup_id;
      ELSIF v_lead.cur_stage_lower = 'new enquiry' THEN
        v_target_stage_id := v_new_id;
      ELSE
        -- Removed / ambiguous stage (such as Contacted or unknown) -> convert to Unassigned status (New Enquiry + unassigned)
        UPDATE public.leads
        SET stage_id = v_new_id,
            assigned_to = NULL,
            status = 'Open'
        WHERE id = v_lead.id AND company_id = v_pipe.company_id;
        CONTINUE;
      END IF;

      IF v_target_stage_id IS NOT NULL AND v_target_stage_id IS DISTINCT FROM v_lead.stage_id THEN
        UPDATE public.leads
        SET stage_id = v_target_stage_id,
            status = CASE
              WHEN v_target_stage_id = v_adm_id THEN 'Converted'
              WHEN v_target_stage_id IN (v_wrong_id, v_not_int_id, v_lost_id) THEN 'Lost'
              ELSE 'Open'
            END
        WHERE id = v_lead.id AND company_id = v_pipe.company_id;
      END IF;
    END LOOP;

    PERFORM set_config('app.stage_reason', '', true);

    -- 5. Remap history references away from any soon-to-be-deleted stages
    UPDATE public.lead_stage_history lsh
    SET from_stage_id = v_new_id
    WHERE lsh.company_id = v_pipe.company_id
      AND lsh.from_stage_id IN (
        SELECT id FROM public.pipeline_stages
        WHERE pipeline_id = v_pipe.pipeline_id
          AND id NOT IN (v_new_id, v_followup_id, v_demo_booked_id, v_demo_done_id, v_interest_id, v_switch_off_id, v_busy_id, v_not_resp_id, v_not_att_id, v_adm_id, v_wrong_id, v_not_int_id, v_lost_id)
      );

    UPDATE public.lead_stage_history lsh
    SET to_stage_id = v_new_id
    WHERE lsh.company_id = v_pipe.company_id
      AND lsh.to_stage_id IN (
        SELECT id FROM public.pipeline_stages
        WHERE pipeline_id = v_pipe.pipeline_id
          AND id NOT IN (v_new_id, v_followup_id, v_demo_booked_id, v_demo_done_id, v_interest_id, v_switch_off_id, v_busy_id, v_not_resp_id, v_not_att_id, v_adm_id, v_wrong_id, v_not_int_id, v_lost_id)
      );

    -- 6. Remove all non-canonical stages (e.g. Contacted)
    DELETE FROM public.pipeline_stages
    WHERE pipeline_id = v_pipe.pipeline_id
      AND id NOT IN (
        v_new_id, v_followup_id, v_demo_booked_id, v_demo_done_id, v_interest_id,
        v_switch_off_id, v_busy_id, v_not_resp_id, v_not_att_id,
        v_adm_id, v_wrong_id, v_not_int_id, v_lost_id
      );
  END LOOP;
END $$;

-- 7. Update move_lead_pipeline_stage: enforce Lost only after a Processing stage, and Dead End = Lost status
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
  v_cur_stage_name text := '';
  v_has_processing boolean := false;
  v_conversion_id uuid;
  v_demo public.crm_demos%ROWTYPE;
  v_caller_role text := public.get_user_crm_role(p_company_id);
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

  IF v_caller_role = 'academic_counsellor'
     AND NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN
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

  -- Enforce: Lost is only allowed after the lead has entered any Processing stage
  IF v_to_stage.is_lost_stage OR lower(v_to_stage.name) = 'lost' THEN
    SELECT lower(COALESCE(ps.name, '')) INTO v_cur_stage_name
    FROM public.pipeline_stages ps WHERE ps.id = v_lead.stage_id;

    v_has_processing := v_cur_stage_name IN ('follow-up', 'follow up', 'demo booked', 'demo completed', 'interest', 'interested', 'lost')
      OR EXISTS (
        SELECT 1
        FROM public.lead_stage_history lsh
        JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id
        WHERE lsh.lead_id = p_lead_id
          AND lsh.company_id = p_company_id
          AND lower(ps.name) IN ('follow-up', 'follow up', 'demo booked', 'demo completed', 'interest', 'interested')
      );

    IF NOT v_has_processing THEN
      RAISE EXCEPTION 'Lost status can only be selected after a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest). Use Wrong Lead or Not Interested instead.'
        USING ERRCODE = 'check_violation';
    END IF;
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

  IF v_lead.stage_id IS DISTINCT FROM p_to_stage_id THEN
    PERFORM set_config('app.stage_reason', COALESCE(NULLIF(trim(p_reason), ''), 'Stage updated'), true);
    UPDATE public.leads
    SET stage_id = p_to_stage_id,
        status = CASE
          WHEN v_to_stage.is_won_stage THEN 'Converted'
          WHEN v_to_stage.is_lost_stage OR lower(v_to_stage.name) IN ('wrong lead', 'not interested', 'lost') THEN 'Lost'
          ELSE 'Open'
        END
    WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  IF v_to_stage.is_won_stage THEN
    SELECT * INTO v_demo
    FROM public.crm_demos
    WHERE company_id = p_company_id
      AND lead_id = p_lead_id
      AND status IN ('Attended', 'Completed')
    ORDER BY scheduled_date DESC, updated_at DESC
    LIMIT 1;
    IF FOUND AND v_demo.mentor_id IS NOT NULL THEN
      PERFORM public.internal_award_crm_points(
        p_company_id,
        v_demo.mentor_id,
        'Demo Mentor: Admission Conversion',
        10.00,
        'DemoMentor',
        'demo_mentor_conv:' || v_demo.id::text,
        'Demo Mentor conversion bonus (10 pts)',
        p_lead_id,
        v_demo.id,
        COALESCE(v_demo.student_id, v_lead.student_id),
        v_demo.mentor_id,
        v_conversion_id
      );
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.move_lead_pipeline_stage(uuid, uuid, uuid, text) TO authenticated;

-- 8. Update submit_counsellor_call_report to use Interest & canonical stages (never Contacted)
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
  v_lead public.leads%ROWTYPE;
  v_interaction_id uuid;
  v_next_stage_id uuid;
  v_followup_ts timestamptz;
  v_clean_note text := trim(COALESCE(p_notes, ''));
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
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

  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.lead_interactions (
    company_id, lead_id, employee_id, interaction_type, outcome, notes,
    parent_response, student_requirement, course_discussed,
    followup_required, scheduled_followup_date, scheduled_followup_time
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, 'Call', trim(p_call_result), v_clean_note,
    COALESCE(p_parent_response, ''), COALESCE(p_student_requirement, ''), COALESCE(p_course_discussed, ''),
    COALESCE(p_followup_required, false), p_next_followup_date, COALESCE(p_next_followup_time, '')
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
        WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN p_next_followup_date
        ELSE next_followup_date
      END,
      next_followup_time = CASE
        WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN COALESCE(p_next_followup_time, '')
        ELSE next_followup_time
      END
  WHERE id = p_lead_id AND company_id = p_company_id;

  IF p_followup_required AND p_next_followup_date IS NOT NULL THEN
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

  IF lower(trim(p_call_result)) IN ('interest', 'interested') THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'interest'
    LIMIT 1;
  ELSIF lower(trim(p_call_result)) IN ('switch off', 'switched off') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'switch off' LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'busy' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'busy' LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'call not responding' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'call not responding' LIMIT 1;
  ELSIF lower(trim(p_call_result)) IN ('call not attending', 'call not connected', 'not connected') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'call not attending' LIMIT 1;
  ELSIF lower(trim(p_call_result)) IN ('wrong lead', 'wrong data') THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'wrong lead' LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'not interested' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'not interested' LIMIT 1;
  END IF;

  IF v_next_stage_id IS NOT NULL AND v_next_stage_id IS DISTINCT FROM v_lead.stage_id THEN
    PERFORM set_config('app.stage_reason', 'Stage updated after call report', true);
    UPDATE public.leads
    SET stage_id = v_next_stage_id,
        status = CASE
          WHEN lower(trim(p_call_result)) IN ('wrong lead', 'wrong data', 'not interested') THEN 'Lost'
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
