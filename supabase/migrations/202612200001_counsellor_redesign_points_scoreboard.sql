-- =============================================================================
-- Waytone CRM: Academic Counsellor Redesign, IST Timezone, Single Stage History,
-- Milestone Points (+5 Demo Booked, +5 After Demo / +10 Direct), & Scoreboard
-- =============================================================================

-- 0. Expand leads.priority check constraint cleanly to support DEAD alongside existing levels
DO $$
DECLARE
  v_cname text;
BEGIN
  FOR v_cname IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.leads'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%priority%'
  LOOP
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS %I', v_cname);
  END LOOP;
  ALTER TABLE public.leads
    ADD CONSTRAINT leads_priority_check
    CHECK (priority IN ('HOT', 'WARM', 'NORMAL', 'COLD', 'DEAD', 'Low', 'Medium', 'High', 'Urgent'));
END $$;

-- 1. Ensure point rules exist for milestone-based rewards
INSERT INTO public.point_rules (company_id, task_type, base_points, approval_required, is_active)
SELECT public.waytone_company_id(), v.task_type, v.base_points, false, true
FROM (
  VALUES
    ('Counsellor: Demo Booked', 5.00),
    ('Counsellor: Closing After Demo', 5.00),
    ('Counsellor: Direct Admission', 10.00)
) AS v(task_type, base_points)
ON CONFLICT DO NOTHING;

-- 2. Sync latest non-empty interaction/call note to leads.notes for compact cards
CREATE OR REPLACE FUNCTION public.trg_sync_latest_lead_note_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF char_length(trim(COALESCE(NEW.notes, ''))) > 0 THEN
    UPDATE public.leads
    SET notes = trim(NEW.notes),
        updated_at = timezone('utc', now())
    WHERE id = NEW.lead_id
      AND company_id = NEW.company_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_latest_lead_note ON public.lead_interactions;
CREATE TRIGGER trg_sync_latest_lead_note
  AFTER INSERT ON public.lead_interactions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_latest_lead_note_fn();

-- 3. Prevent duplicate lead_stage_history entries (single source of truth trigger)
CREATE OR REPLACE FUNCTION public.record_lead_stage_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_reason text := COALESCE(NULLIF(trim(current_setting('app.stage_reason', true)), ''), 'Stage updated');
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.lead_stage_history (company_id, lead_id, from_stage_id, to_stage_id, changed_by, reason)
    VALUES (NEW.company_id, NEW.id, NULL, NEW.stage_id, COALESCE(auth.uid(), NEW.created_by), 'Lead created');
  ELSIF TG_OP = 'UPDATE' AND OLD.stage_id IS DISTINCT FROM NEW.stage_id THEN
    INSERT INTO public.lead_stage_history (company_id, lead_id, from_stage_id, to_stage_id, changed_by, reason)
    VALUES (NEW.company_id, NEW.id, OLD.stage_id, NEW.stage_id, COALESCE(auth.uid(), NEW.assigned_to, NEW.created_by), v_reason);
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Milestone Points Trigger on Stage Transition (strictly once per lead per milestone)
CREATE OR REPLACE FUNCTION public.trg_award_counsellor_milestone_points_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_stage public.pipeline_stages%ROWTYPE;
  v_recipient uuid;
  v_has_demo boolean := false;
  v_already_admitted boolean := false;
BEGIN
  IF NEW.stage_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.stage_id IS NOT DISTINCT FROM NEW.stage_id THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_stage
  FROM public.pipeline_stages
  WHERE id = NEW.stage_id AND company_id = NEW.company_id
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_recipient := COALESCE(NEW.assigned_to, auth.uid(), NEW.created_by);
  IF v_recipient IS NULL THEN
    RETURN NEW;
  END IF;

  -- Milestone A: Convert lead to Demo Booked (+5 points once per lead)
  IF lower(trim(v_stage.name)) IN ('demo booked', 'demo scheduled') THEN
    PERFORM public.internal_award_crm_points(
      NEW.company_id,
      v_recipient,
      'Counsellor: Demo Booked',
      5.00,
      'Counsellor',
      'lead_demo_booked:' || NEW.id::text,
      'Lead converted to Demo Booked (+5 pts)',
      NEW.id,
      NULL,
      NEW.student_id,
      NULL,
      NULL
    );
  END IF;

  -- Milestone B: Admission conversion (+5 after demo OR +10 direct admission, once per lead)
  IF v_stage.is_won_stage THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.point_transactions pt
      WHERE pt.company_id = NEW.company_id
        AND pt.idempotency_key IN (
          'lead_adm_after_demo:' || NEW.id::text,
          'lead_adm_direct:' || NEW.id::text,
          'counsellor_conv:' || NEW.id::text
        )
    ) INTO v_already_admitted;

    IF NOT v_already_admitted THEN
      SELECT (
        EXISTS (
          SELECT 1
          FROM public.point_transactions pt
          WHERE pt.company_id = NEW.company_id
            AND pt.idempotency_key = 'lead_demo_booked:' || NEW.id::text
        )
        OR EXISTS (
          SELECT 1
          FROM public.lead_stage_history lsh
          JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id
          WHERE lsh.company_id = NEW.company_id
            AND lsh.lead_id = NEW.id
            AND lower(trim(ps.name)) IN ('demo booked', 'demo scheduled', 'demo completed')
        )
        OR EXISTS (
          SELECT 1
          FROM public.crm_demos d
          WHERE d.company_id = NEW.company_id
            AND d.lead_id = NEW.id
            AND d.status <> 'Cancelled'
        )
      ) INTO v_has_demo;

      IF v_has_demo THEN
        PERFORM public.internal_award_crm_points(
          NEW.company_id,
          v_recipient,
          'Counsellor: Closing After Demo',
          5.00,
          'Counsellor',
          'lead_adm_after_demo:' || NEW.id::text,
          'Closing after demo (+5 pts)',
          NEW.id,
          NULL,
          NEW.student_id,
          NULL,
          NULL
        );
      ELSE
        PERFORM public.internal_award_crm_points(
          NEW.company_id,
          v_recipient,
          'Counsellor: Direct Admission',
          10.00,
          'Counsellor',
          'lead_adm_direct:' || NEW.id::text,
          'Direct admission without demo (+10 pts)',
          NEW.id,
          NULL,
          NEW.student_id,
          NULL,
          NULL
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_counsellor_milestone_points ON public.leads;
CREATE TRIGGER trg_award_counsellor_milestone_points
  AFTER INSERT OR UPDATE OF stage_id ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_award_counsellor_milestone_points_fn();

-- 5. Update move_lead_pipeline_stage: single stage history write + Demo Mentor bonus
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
          WHEN v_to_stage.is_lost_stage THEN 'Lost'
          ELSE 'Open'
        END
    WHERE id = p_lead_id AND company_id = p_company_id;
    -- Reset session setting immediately after trigger executes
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

-- 6. Enforce compulsory call note, sync leads.notes, and store IST follow-up timestamp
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

  IF lower(trim(p_call_result)) = 'interested' THEN
    SELECT id INTO v_next_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'interested'
    LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'connected' THEN
    SELECT ps.id INTO v_next_stage_id
    FROM public.pipeline_stages ps
    JOIN public.pipeline_stages curr ON curr.id = v_lead.stage_id
    WHERE ps.company_id = p_company_id
      AND ps.pipeline_id = v_lead.pipeline_id
      AND lower(curr.name) = 'new enquiry'
      AND lower(ps.name) = 'contacted'
    LIMIT 1;
  END IF;

  IF v_next_stage_id IS NOT NULL AND v_next_stage_id IS DISTINCT FROM v_lead.stage_id THEN
    PERFORM set_config('app.stage_reason', 'Stage advanced after call report', true);
    UPDATE public.leads
    SET stage_id = v_next_stage_id
    WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  RETURN v_interaction_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.submit_counsellor_call_report(uuid, uuid, text, text, text, text, text, boolean, date, text) TO authenticated;

-- 7. Keep stage reason clean in schedule_counsellor_demo_booking
CREATE OR REPLACE FUNCTION public.schedule_counsellor_demo_booking(
  p_company_id uuid,
  p_lead_id uuid,
  p_student_name text,
  p_parent_name text,
  p_scheduled_date date,
  p_scheduled_time text,
  p_preferred_time_slot text,
  p_mentor_id uuid,
  p_priority text DEFAULT 'NORMAL',
  p_notes text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_lead public.leads%ROWTYPE;
  v_demo_id uuid;
  v_demo_stage_id uuid;
  v_counsellor_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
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

  v_counsellor_id := COALESCE(v_lead.assigned_to, v_uid);

  INSERT INTO public.crm_demos (
    company_id, lead_id, student_id, mentor_id, counsellor_id,
    scheduled_date, scheduled_time, preferred_time_slot, priority, status, notes, created_by
  )
  VALUES (
    p_company_id, p_lead_id, v_lead.student_id, p_mentor_id, v_counsellor_id,
    p_scheduled_date, COALESCE(p_scheduled_time, ''), COALESCE(p_preferred_time_slot, ''),
    COALESCE(NULLIF(trim(p_priority), ''), 'NORMAL'), 'Scheduled', COALESCE(p_notes, ''), v_uid
  )
  RETURNING id INTO v_demo_id;

  SELECT id INTO v_demo_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id
    AND pipeline_id = v_lead.pipeline_id
    AND lower(name) IN ('demo booked', 'demo scheduled')
  LIMIT 1;

  PERFORM set_config('app.stage_reason', 'Demo scheduled for lead', true);
  UPDATE public.leads
  SET assigned_to = v_counsellor_id,
      priority = COALESCE(NULLIF(trim(p_priority), ''), priority),
      stage_id = COALESCE(v_demo_stage_id, stage_id)
  WHERE id = p_lead_id AND company_id = p_company_id;
  PERFORM set_config('app.stage_reason', '', true);

  INSERT INTO public.notifications (
    company_id, user_id, title, message, notification_type, category,
    reference_type, reference_id, action_route
  )
  VALUES (
    p_company_id, p_mentor_id, 'New Demo Assigned',
    'Demo scheduled for ' || COALESCE(NULLIF(trim(p_student_name), ''), v_lead.lead_name) || ' on ' || p_scheduled_date::text,
    'demo_assigned', 'CRM', 'crm_demo', v_demo_id::text, '/dashboard/mentor'
  ) ON CONFLICT DO NOTHING;

  RETURN v_demo_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.schedule_counsellor_demo_booking(uuid, uuid, text, text, date, text, text, uuid, text, text) TO authenticated;

-- 8. Company-wide Staff Scoreboard RPC with IST periods: live | yesterday | week | month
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
    WHERE lsh.company_id = p_company_id
      AND lower(trim(ps.name)) IN ('demo booked', 'demo scheduled')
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
    SELECT DISTINCT COALESCE(l.assigned_to, lsh.changed_by) AS staff_uid, lsh.lead_id
    FROM public.lead_stage_history lsh
    JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id AND ps.company_id = lsh.company_id
    JOIN public.leads l ON l.id = lsh.lead_id AND l.company_id = lsh.company_id
    WHERE lsh.company_id = p_company_id
      AND ps.is_won_stage = true
      AND timezone('Asia/Kolkata', lsh.changed_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT car.counsellor_id AS staff_uid, car.lead_id
    FROM public.crm_admission_records car
    WHERE car.company_id = p_company_id
      AND car.counsellor_id IS NOT NULL
      AND timezone('Asia/Kolkata', car.created_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT pt.mentor_id AS staff_uid, pt.lead_id
    FROM public.point_transactions pt
    WHERE pt.company_id = p_company_id
      AND pt.point_category = 'DemoMentor'
      AND pt.status = 'Approved'
      AND pt.mentor_id IS NOT NULL
      AND pt.lead_id IS NOT NULL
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
