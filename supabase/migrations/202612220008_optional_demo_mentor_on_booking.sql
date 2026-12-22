-- =============================================================================
-- Migration: 202612220008_optional_demo_mentor_on_booking.sql
-- Purpose:
--   1. Allow NULL mentor_id on public.crm_demos so counsellors/CEO can book a
--      demo without choosing/filling a Demo Mentor right away.
--   2. Update schedule_counsellor_demo_booking to accept NULL p_mentor_id and
--      skip mentor notification when p_mentor_id IS NULL.
--   3. Update get_available_demo_booked_students, grab_demo_students, and
--      self_assign_demo_student so booked demos with mentor_id IS NULL appear
--      in the Demo Mentor pickup pool and get claimed smoothly without duplicates.
-- =============================================================================

BEGIN;

ALTER TABLE public.crm_demos
  ALTER COLUMN mentor_id DROP NOT NULL;

-- 1. Schedule Demo Booking with Optional Mentor
CREATE OR REPLACE FUNCTION public.schedule_counsellor_demo_booking(
  p_company_id uuid,
  p_lead_id uuid,
  p_student_name text,
  p_parent_name text,
  p_scheduled_date date,
  p_scheduled_time text,
  p_preferred_time_slot text,
  p_mentor_id uuid DEFAULT NULL,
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

  SELECT id INTO v_demo_id
  FROM public.crm_demos
  WHERE company_id = p_company_id
    AND lead_id = p_lead_id
    AND status NOT IN ('Cancelled', 'Completed', 'Attended')
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_demo_id IS NOT NULL THEN
    UPDATE public.crm_demos
    SET mentor_id = COALESCE(p_mentor_id, mentor_id),
        counsellor_id = COALESCE(counsellor_id, v_counsellor_id),
        scheduled_date = p_scheduled_date,
        scheduled_time = COALESCE(p_scheduled_time, scheduled_time),
        preferred_time_slot = COALESCE(NULLIF(trim(p_preferred_time_slot), ''), preferred_time_slot),
        priority = COALESCE(NULLIF(trim(p_priority), ''), priority),
        notes = CASE WHEN char_length(trim(COALESCE(p_notes, ''))) > 0 THEN trim(p_notes) ELSE notes END,
        updated_at = timezone('utc', now())
    WHERE id = v_demo_id AND company_id = p_company_id;
  ELSE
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
  END IF;

  SELECT id INTO v_demo_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id
    AND pipeline_id = v_lead.pipeline_id
    AND lower(name) IN ('demo booked', 'demo scheduled')
  LIMIT 1;

  PERFORM set_config(
    'app.stage_reason',
    CASE
      WHEN p_mentor_id IS NOT NULL THEN 'Demo booked and assigned to Demo Mentor'
      ELSE 'Demo booked (open for Demo Mentor pickup)'
    END,
    true
  );
  UPDATE public.leads
  SET assigned_to = v_counsellor_id,
      priority = COALESCE(NULLIF(trim(p_priority), ''), priority),
      stage_id = COALESCE(v_demo_stage_id, stage_id)
  WHERE id = p_lead_id AND company_id = p_company_id;
  PERFORM set_config('app.stage_reason', '', true);

  IF p_mentor_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      company_id, user_id, title, message, notification_type, category,
      reference_type, reference_id, action_route
    )
    VALUES (
      p_company_id, p_mentor_id, 'New Demo Assigned',
      'Demo scheduled for ' || COALESCE(NULLIF(trim(p_student_name), ''), v_lead.lead_name) || ' on ' || p_scheduled_date::text,
      'demo_assigned', 'CRM', 'crm_demo', v_demo_id::text, '/dashboard/mentor'
    ) ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_demo_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_counsellor_demo_booking(uuid, uuid, text, text, date, text, text, uuid, text, text) TO authenticated;

-- 2. Include Demo Booked leads whose active demo has mentor_id IS NULL in available grab pool
DROP FUNCTION IF EXISTS public.get_available_demo_booked_students(uuid, integer);

CREATE OR REPLACE FUNCTION public.get_available_demo_booked_students(
  p_company_id uuid,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  lead_id uuid,
  student_id uuid,
  counsellor_id uuid,
  counsellor_name text,
  student_name text,
  parent_name text,
  primary_phone text,
  course_interested text,
  priority text,
  enquiry_date date,
  created_at timestamptz,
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
  IF v_role IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    l.id AS lead_id,
    l.student_id,
    l.assigned_to AS counsellor_id,
    COALESCE(up.full_name, 'Unassigned') AS counsellor_name,
    COALESCE(NULLIF(trim(s.student_name), ''), l.lead_name) AS student_name,
    COALESCE(c.contact_name, '') AS parent_name,
    COALESCE(c.phone, l.phone, '') AS primary_phone,
    COALESCE(l.course_interested, '') AS course_interested,
    l.priority,
    l.enquiry_date,
    l.created_at,
    COALESCE(
      (
        SELECT NULLIF(trim(cd_note.notes), '')
        FROM public.crm_demos cd_note
        WHERE cd_note.company_id = l.company_id
          AND cd_note.lead_id = l.id
          AND cd_note.status NOT IN ('Cancelled')
        ORDER BY cd_note.created_at DESC
        LIMIT 1
      ),
      l.notes,
      ''
    ) AS notes
  FROM public.leads l
  JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
  LEFT JOIN public.students s ON s.id = l.student_id AND s.company_id = l.company_id
  LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = l.company_id
  LEFT JOIN public.user_profiles up ON up.id = l.assigned_to
  WHERE l.company_id = p_company_id
    AND lower(ps.name) IN ('demo booked', 'demo scheduled', 'to demo')
    AND l.status NOT IN ('Converted', 'Won', 'Lost', 'Archived')
    AND NOT EXISTS (
      SELECT 1
      FROM public.crm_demos cd
      WHERE cd.company_id = l.company_id
        AND cd.lead_id = l.id
        AND cd.status NOT IN ('Cancelled')
        AND cd.mentor_id IS NOT NULL
    )
  ORDER BY l.updated_at ASC, l.created_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_demo_booked_students(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_demo_booked_students(uuid, integer) TO authenticated;

-- 3. Batch FIFO Grab Demo Students (claims unassigned crm_demos row if present)
CREATE OR REPLACE FUNCTION public.grab_demo_students(
  p_company_id uuid,
  p_limit integer DEFAULT 5
)
RETURNS TABLE (
  demo_id uuid,
  lead_id uuid,
  student_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_row record;
  v_demo_id uuid;
  v_demo_stage_id uuid;
  v_ist_today date := (timezone('Asia/Kolkata', now()))::date;
  v_batch integer := LEAST(GREATEST(COALESCE(p_limit, 5), 1), 10);
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'demo_mentor') OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized to grab demo students' USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR v_row IN
    SELECT l.id, l.lead_name, l.student_id, l.assigned_to, l.pipeline_id, l.priority, l.notes,
           COALESCE(NULLIF(trim(s.student_name), ''), l.lead_name) AS sname
    FROM public.leads l
    JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
    LEFT JOIN public.students s ON s.id = l.student_id AND s.company_id = l.company_id
    WHERE l.company_id = p_company_id
      AND lower(ps.name) IN ('demo booked', 'demo scheduled', 'to demo')
      AND l.status NOT IN ('Converted', 'Won', 'Lost', 'Archived')
      AND NOT EXISTS (
        SELECT 1
        FROM public.crm_demos cd
        WHERE cd.company_id = l.company_id
          AND cd.lead_id = l.id
          AND cd.status NOT IN ('Cancelled')
          AND cd.mentor_id IS NOT NULL
      )
    ORDER BY l.updated_at ASC, l.created_at ASC
    FOR UPDATE OF l SKIP LOCKED
    LIMIT v_batch
  LOOP
    SELECT cd.id INTO v_demo_id
    FROM public.crm_demos cd
    WHERE cd.company_id = p_company_id
      AND cd.lead_id = v_row.id
      AND cd.status NOT IN ('Cancelled', 'Completed', 'Attended')
      AND cd.mentor_id IS NULL
    ORDER BY cd.created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF v_demo_id IS NOT NULL THEN
      UPDATE public.crm_demos
      SET mentor_id = v_uid,
          counsellor_id = COALESCE(counsellor_id, v_row.assigned_to),
          updated_at = timezone('utc', now())
      WHERE id = v_demo_id AND company_id = p_company_id;
    ELSE
      INSERT INTO public.crm_demos (
        company_id, lead_id, student_id, mentor_id, counsellor_id,
        scheduled_date, scheduled_time, preferred_time_slot, priority, status, notes, created_by
      )
      VALUES (
        p_company_id, v_row.id, v_row.student_id, v_uid, v_row.assigned_to,
        v_ist_today, '10:30 AM', 'Morning (9 AM - 12 PM)',
        COALESCE(NULLIF(trim(v_row.priority), ''), 'NORMAL'),
        'Scheduled',
        COALESCE(v_row.notes, ''),
        v_uid
      )
      RETURNING id INTO v_demo_id;
    END IF;

    SELECT id INTO v_demo_stage_id
    FROM public.pipeline_stages
    WHERE company_id = p_company_id
      AND pipeline_id = v_row.pipeline_id
      AND lower(name) IN ('demo booked', 'demo scheduled')
    LIMIT 1;

    IF v_demo_stage_id IS NOT NULL THEN
      PERFORM set_config('app.stage_reason', 'Demo student grabbed by Demo Mentor', true);
      UPDATE public.leads
      SET stage_id = v_demo_stage_id
      WHERE id = v_row.id AND company_id = p_company_id AND stage_id IS DISTINCT FROM v_demo_stage_id;
      PERFORM set_config('app.stage_reason', '', true);
    END IF;

    INSERT INTO public.crm_audit_logs (company_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_company_id, v_uid, 'demo_grabbed', 'crm_demo', v_demo_id,
      jsonb_build_object('lead_id', v_row.id, 'student_name', v_row.sname)
    );

    demo_id := v_demo_id;
    lead_id := v_row.id;
    student_name := v_row.sname;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.grab_demo_students(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grab_demo_students(uuid, integer) TO authenticated;

-- 4. Single Self-Assign ("Grab Demo Student") by Demo Mentor
CREATE OR REPLACE FUNCTION public.self_assign_demo_student(
  p_company_id uuid,
  p_lead_id uuid,
  p_scheduled_date date DEFAULT NULL,
  p_scheduled_time text DEFAULT '10:30 AM'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_lead public.leads%ROWTYPE;
  v_demo_id uuid;
  v_demo_stage_id uuid;
  v_ist_today date := (timezone('Asia/Kolkata', now()))::date;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'demo_mentor') OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized to grab demo student' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.crm_demos cd
    WHERE cd.company_id = p_company_id
      AND cd.lead_id = p_lead_id
      AND cd.status NOT IN ('Cancelled')
      AND cd.mentor_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'This Demo Booked student has already been assigned to a Demo Mentor.'
      USING ERRCODE = 'unique_violation';
  END IF;

  SELECT cd.id INTO v_demo_id
  FROM public.crm_demos cd
  WHERE cd.company_id = p_company_id
    AND cd.lead_id = p_lead_id
    AND cd.status NOT IN ('Cancelled', 'Completed', 'Attended')
    AND cd.mentor_id IS NULL
  ORDER BY cd.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_demo_id IS NOT NULL THEN
    UPDATE public.crm_demos
    SET mentor_id = v_uid,
        counsellor_id = COALESCE(counsellor_id, v_lead.assigned_to),
        scheduled_date = COALESCE(scheduled_date, p_scheduled_date, v_ist_today),
        scheduled_time = COALESCE(NULLIF(trim(scheduled_time), ''), NULLIF(trim(p_scheduled_time), ''), '10:30 AM'),
        updated_at = timezone('utc', now())
    WHERE id = v_demo_id AND company_id = p_company_id;
  ELSE
    INSERT INTO public.crm_demos (
      company_id, lead_id, student_id, mentor_id, counsellor_id,
      scheduled_date, scheduled_time, preferred_time_slot, priority, status, notes, created_by
    )
    VALUES (
      p_company_id, p_lead_id, v_lead.student_id, v_uid, v_lead.assigned_to,
      COALESCE(p_scheduled_date, v_ist_today), COALESCE(NULLIF(trim(p_scheduled_time), ''), '10:30 AM'),
      'Morning (9 AM - 12 PM)',
      COALESCE(NULLIF(trim(v_lead.priority), ''), 'NORMAL'),
      'Scheduled',
      COALESCE(v_lead.notes, ''),
      v_uid
    )
    RETURNING id INTO v_demo_id;
  END IF;

  SELECT id INTO v_demo_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id
    AND pipeline_id = v_lead.pipeline_id
    AND lower(name) IN ('demo booked', 'demo scheduled')
  LIMIT 1;

  IF v_demo_stage_id IS NOT NULL THEN
    PERFORM set_config('app.stage_reason', 'Demo student grabbed by Demo Mentor', true);
    UPDATE public.leads
    SET stage_id = v_demo_stage_id
    WHERE id = p_lead_id AND company_id = p_company_id AND stage_id IS DISTINCT FROM v_demo_stage_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  INSERT INTO public.crm_audit_logs (company_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_company_id, v_uid, 'demo_grabbed', 'crm_demo', v_demo_id,
    jsonb_build_object('lead_id', p_lead_id)
  );

  RETURN v_demo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.self_assign_demo_student(uuid, uuid, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.self_assign_demo_student(uuid, uuid, date, text) TO authenticated;

COMMIT;
