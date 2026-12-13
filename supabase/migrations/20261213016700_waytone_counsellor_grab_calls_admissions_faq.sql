-- =============================================================================
-- Migration: 20261213016700_waytone_counsellor_grab_calls_admissions_faq.sql
-- Purpose:   Complete Admission Counsellor CRM Operations:
--            - Priority levels (HOT/WARM/NORMAL/COLD) + last_contacted_at
--            - Concurrent-safe FIFO Grab Next 10 Unassigned Leads + Self-Assign
--            - Structured Call Reporting + Last Contacted + Follow-up Scheduling
--            - Demo Scheduling Time Slots + Auto-Return Lead to Same Counsellor
--            - Configurable Admission Packages & Partial/Full Payment Ledger
--            - Counsellor FAQ Questions Workflow (Ask -> Marketing Head Answer)
-- Preserves: CEO, Marketing Head, Demo Mentor data, leads, and RLS security.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Priority Options (HOT/WARM/NORMAL/COLD) & Last Contacted Tracking
-- -----------------------------------------------------------------------------
ALTER TABLE public.leads
  DROP CONSTRAINT IF EXISTS leads_priority_check;

ALTER TABLE public.leads
  ADD CONSTRAINT leads_priority_check
  CHECK (priority IN ('HOT', 'WARM', 'NORMAL', 'COLD', 'Low', 'Medium', 'High', 'Urgent'));

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz;

ALTER TABLE public.lead_interactions
  ADD COLUMN IF NOT EXISTS parent_response text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS student_requirement text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS course_discussed text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS followup_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_followup_date date,
  ADD COLUMN IF NOT EXISTS scheduled_followup_time text NOT NULL DEFAULT '';

-- Ensure counsellors cannot edit or delete other staff members' call activities
DROP POLICY IF EXISTS lead_interactions_update_crm_edit ON public.lead_interactions;
CREATE POLICY lead_interactions_update_crm_edit ON public.lead_interactions FOR UPDATE TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR employee_id = auth.uid()
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR employee_id = auth.uid()
  );

DROP POLICY IF EXISTS lead_interactions_delete_crm_delete ON public.lead_interactions;
CREATE POLICY lead_interactions_delete_crm_delete ON public.lead_interactions FOR DELETE TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo');

-- Counsellors can view Demo Reports on leads they own or were originally assigned to
DROP POLICY IF EXISTS crm_demo_reports_select_scoped ON public.crm_demo_reports;
CREATE POLICY crm_demo_reports_select_scoped ON public.crm_demo_reports FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR EXISTS (
      SELECT 1 FROM public.crm_demos d
      LEFT JOIN public.leads l ON l.id = d.lead_id AND l.company_id = d.company_id
      WHERE d.id = demo_id AND d.company_id = company_id
        AND (
          d.mentor_id = auth.uid()
          OR d.counsellor_id = auth.uid()
          OR l.assigned_to = auth.uid()
          OR (
            public.get_user_crm_role(company_id) = 'marketing_manager'
            AND d.counsellor_id IS NOT NULL
            AND public.is_marketing_team_member(company_id, d.counsellor_id)
          )
        )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. FIFO Available Unassigned Leads & Concurrent-Safe Grab Next 10 RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_available_unassigned_leads(
  p_company_id uuid,
  p_limit integer DEFAULT 100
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
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_unassigned_leads(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_unassigned_leads(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.grab_next_unassigned_leads(
  p_company_id uuid,
  p_limit integer DEFAULT 10
)
RETURNS TABLE (
  assigned_lead_id uuid,
  lead_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_row record;
  v_batch_size integer := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 10);
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to grab unassigned leads'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.company_memberships cm
    WHERE cm.company_id = p_company_id AND cm.user_id = v_uid AND cm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Caller does not hold an active company membership'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR v_row IN
    SELECT l.id, l.lead_name
    FROM public.leads l
    LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
    WHERE l.company_id = p_company_id
      AND l.assigned_to IS NULL
      AND l.status NOT IN ('Converted', 'Lost', 'Archived')
      AND COALESCE(ps.is_won_stage, false) = false
      AND COALESCE(ps.is_lost_stage, false) = false
    ORDER BY l.created_at ASC, l.id ASC
    FOR UPDATE OF l SKIP LOCKED
    LIMIT v_batch_size
  LOOP
    UPDATE public.leads
    SET assigned_to = v_uid,
        updated_at = timezone('utc', now())
    WHERE id = v_row.id AND company_id = p_company_id;

    INSERT INTO public.lead_counsellors (
      company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
    )
    VALUES (
      p_company_id, v_row.id, v_uid, 'Primary', v_uid, true, timezone('utc', now())
    )
    ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
    SET assignment_role = 'Primary',
        assigned_by = v_uid,
        is_active = true,
        assigned_at = timezone('utc', now());

    INSERT INTO public.lead_assignments (
      company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
    )
    VALUES (
      p_company_id, v_row.id, v_uid, v_uid, 'Auto Rule', 'Counsellor FIFO Grab Next 10'
    );

    assigned_lead_id := v_row.id;
    lead_name := v_row.lead_name;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.grab_next_unassigned_leads(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grab_next_unassigned_leads(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.self_assign_available_lead(
  p_company_id uuid,
  p_lead_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_uid uuid := auth.uid();
  v_lead public.leads%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to self-assign lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found in company' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lead.assigned_to IS NOT NULL THEN
    RAISE EXCEPTION 'This lead has already been assigned to another counsellor'
      USING ERRCODE = 'unique_violation';
  END IF;

  UPDATE public.leads
  SET assigned_to = v_uid,
      updated_at = timezone('utc', now())
  WHERE id = p_lead_id AND company_id = p_company_id;

  INSERT INTO public.lead_counsellors (
    company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, 'Primary', v_uid, true, timezone('utc', now())
  )
  ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE
  SET assignment_role = 'Primary',
      assigned_by = v_uid,
      is_active = true,
      assigned_at = timezone('utc', now());

  INSERT INTO public.lead_assignments (
    company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, v_uid, 'Manual', 'Counsellor self-assigned available lead'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.self_assign_available_lead(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.self_assign_available_lead(uuid, uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Structured Call Report RPC (Logs Call, Updates Last Contacted, Follow-up, +1 Pt)
-- -----------------------------------------------------------------------------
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
)
RETURNS uuid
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
    RAISE EXCEPTION 'You do not have permission to log a call on this lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.lead_interactions (
    company_id, lead_id, employee_id, interaction_type, outcome, notes,
    parent_response, student_requirement, course_discussed,
    followup_required, scheduled_followup_date, scheduled_followup_time
  )
  VALUES (
    p_company_id, p_lead_id, v_uid, 'Call', trim(p_call_result), COALESCE(p_notes, ''),
    COALESCE(p_parent_response, ''), COALESCE(p_student_requirement, ''), COALESCE(p_course_discussed, ''),
    COALESCE(p_followup_required, false), p_next_followup_date, COALESCE(p_next_followup_time, '')
  )
  RETURNING id INTO v_interaction_id;

  -- Update last contacted & course if discussed
  UPDATE public.leads
  SET last_contacted_at = timezone('utc', now()),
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

  -- Schedule follow-up when requested
  IF p_followup_required AND p_next_followup_date IS NOT NULL THEN
    v_followup_ts := (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00') || ':00')::timestamptz;
    INSERT INTO public.lead_followups (
      company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time,
      followup_type, status, notes, created_by
    )
    VALUES (
      p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid), v_followup_ts,
      p_next_followup_date, COALESCE(p_next_followup_time, ''),
      'Call', 'Scheduled', COALESCE(p_notes, 'Follow-up scheduled after call'), v_uid
    );
  END IF;

  -- Promote New Enquiry cleanly on Interested or Connected call
  IF lower(trim(p_call_result)) = 'interested' THEN
    SELECT ps.id INTO v_next_stage_id
    FROM public.pipeline_stages ps
    WHERE ps.company_id = p_company_id AND ps.pipeline_id = v_lead.pipeline_id AND lower(ps.name) = 'interested'
    LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'connected' THEN
    SELECT ps.id INTO v_next_stage_id
    FROM public.pipeline_stages ps
    JOIN public.pipeline_stages curr ON curr.id = v_lead.stage_id
    WHERE ps.company_id = p_company_id AND ps.pipeline_id = v_lead.pipeline_id
      AND lower(curr.name) = 'new enquiry'
      AND lower(ps.name) = 'contacted'
    LIMIT 1;
  END IF;

  IF v_next_stage_id IS NOT NULL AND v_next_stage_id IS DISTINCT FROM v_lead.stage_id THEN
    UPDATE public.leads SET stage_id = v_next_stage_id WHERE id = p_lead_id AND company_id = p_company_id;
  END IF;

  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (
    p_company_id, p_lead_id, 'call_report_submitted', v_uid,
    jsonb_build_object('interaction_id', v_interaction_id, 'call_result', p_call_result, 'followup_required', p_followup_required)
  );

  RETURN v_interaction_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_counsellor_call_report(uuid, uuid, text, text, text, text, text, boolean, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_counsellor_call_report(uuid, uuid, text, text, text, text, text, boolean, date, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. Demo Time Slots + Completed Demo -> Preserve Same Counsellor & Notify
-- -----------------------------------------------------------------------------
ALTER TABLE public.crm_demos
  ADD COLUMN IF NOT EXISTS preferred_time_slot text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'NORMAL';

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
)
RETURNS uuid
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
    RAISE EXCEPTION 'Unauthorized lead access' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_counsellor_id := COALESCE(v_lead.assigned_to, v_uid);

  IF char_length(trim(COALESCE(p_student_name, ''))) > 0 AND v_lead.student_id IS NOT NULL THEN
    UPDATE public.students SET student_name = trim(p_student_name)
    WHERE id = v_lead.student_id AND company_id = p_company_id;
  END IF;

  IF char_length(trim(COALESCE(p_parent_name, ''))) > 0 AND v_lead.contact_id IS NOT NULL THEN
    UPDATE public.contacts SET contact_name = trim(p_parent_name)
    WHERE id = v_lead.contact_id AND company_id = p_company_id;
  END IF;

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

  -- Transition lead cleanly to Demo Booked stage while preserving assigned_to
  SELECT id INTO v_demo_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id
    AND lower(name) IN ('demo booked', 'demo scheduled')
  LIMIT 1;

  UPDATE public.leads
  SET assigned_to = v_counsellor_id,
      priority = COALESCE(NULLIF(trim(p_priority), ''), priority),
      stage_id = COALESCE(v_demo_stage_id, stage_id)
  WHERE id = p_lead_id AND company_id = p_company_id;

  INSERT INTO public.notifications (
    company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route
  )
  VALUES (
    p_company_id,
    p_mentor_id,
    'New Demo Assigned',
    'Demo scheduled for ' || COALESCE(NULLIF(trim(p_student_name), ''), v_lead.lead_name) || ' on ' || p_scheduled_date::text,
    'demo_assigned',
    'CRM',
    'crm_demo',
    v_demo_id::text,
    '/dashboard/mentor'
  )
  ON CONFLICT DO NOTHING;

  RETURN v_demo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.schedule_counsellor_demo_booking(uuid, uuid, text, text, date, text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.schedule_counsellor_demo_booking(uuid, uuid, text, text, date, text, text, uuid, text, text) TO authenticated;

-- When Demo Mentor marks demo Completed, return lead to same Primary Counsellor & notify
CREATE OR REPLACE FUNCTION public.handle_demo_completed_counsellor_return_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_demo_done_stage_id uuid;
  v_target_counsellor uuid;
BEGIN
  IF NEW.status IN ('Completed', 'Attended') AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT * INTO v_lead
    FROM public.leads
    WHERE id = NEW.lead_id AND company_id = NEW.company_id
    FOR UPDATE;

    IF FOUND THEN
      -- Preserve original Primary Counsellor
      v_target_counsellor := COALESCE(v_lead.assigned_to, NEW.counsellor_id);

      SELECT id INTO v_demo_done_stage_id
      FROM public.pipeline_stages
      WHERE company_id = NEW.company_id AND pipeline_id = v_lead.pipeline_id
        AND lower(name) = 'demo completed'
      LIMIT 1;

      UPDATE public.leads
      SET assigned_to = v_target_counsellor,
          stage_id = CASE
            WHEN v_lead.status = 'Converted' OR v_lead.status = 'Lost' THEN v_lead.stage_id
            ELSE COALESCE(v_demo_done_stage_id, v_lead.stage_id)
          END
      WHERE id = v_lead.id AND company_id = NEW.company_id;

      IF v_target_counsellor IS NOT NULL THEN
        INSERT INTO public.notifications (
          company_id, user_id, title, message, notification_type, category,
          reference_type, reference_id, action_route, idempotency_key
        )
        VALUES (
          NEW.company_id,
          v_target_counsellor,
          'Demo Completed — Ready for Follow-up',
          'Demo completed for ' || v_lead.lead_name || '. Continue admission follow-up.',
          'demo_completed',
          'CRM',
          'lead',
          v_lead.id::text,
          '/crm/leads/' || v_lead.id::text,
          'demo_completed:' || NEW.id::text
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_demo_completed_return_to_counsellor ON public.crm_demos;
CREATE TRIGGER trg_demo_completed_return_to_counsellor
  AFTER UPDATE OF status ON public.crm_demos
  FOR EACH ROW EXECUTE FUNCTION public.handle_demo_completed_counsellor_return_fn();

-- -----------------------------------------------------------------------------
-- 5. Admission Packages & Admission Payment Ledger (Inside CRM, No Separate Finance)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  default_amount numeric(12, 2) NOT NULL CHECK (default_amount >= 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_crm_packages_company_name UNIQUE (company_id, name)
);

INSERT INTO public.crm_packages (company_id, name, default_amount, description, is_active)
SELECT c.id, v.name, v.amount, v.descr, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Foundation Skill Track', 15000.00, 'Standard foundation program package'),
    ('Comprehensive Career Track', 25000.00, 'Full-year comprehensive skill development package'),
    ('Intensive Bootcamp Track', 35000.00, 'Intensive mentoring and placement readiness package')
) AS v(name, amount, descr)
WHERE c.slug = 'waytone'
ON CONFLICT (company_id, name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.crm_admission_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  counsellor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  student_name text NOT NULL CHECK (char_length(trim(student_name)) > 0),
  parent_name text NOT NULL DEFAULT '',
  package_id uuid REFERENCES public.crm_packages(id) ON DELETE SET NULL,
  package_name text NOT NULL CHECK (char_length(trim(package_name)) > 0),
  package_amount numeric(12, 2) NOT NULL CHECK (package_amount >= 0),
  paid_amount numeric(12, 2) NOT NULL CHECK (paid_amount >= 0 AND paid_amount <= package_amount),
  balance_amount numeric(12, 2) GENERATED ALWAYS AS (package_amount - paid_amount) STORED,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_mode text NOT NULL CHECK (payment_mode IN ('Cash', 'UPI', 'Bank Transfer', 'Other')),
  transaction_reference text NOT NULL DEFAULT '',
  admission_notes text NOT NULL DEFAULT '',
  confirmed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  confirmed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_adm_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_crm_admission_lead UNIQUE (company_id, lead_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_admission_records_counsellor
  ON public.crm_admission_records (company_id, counsellor_id, payment_date DESC);

REVOKE ALL ON public.crm_packages, public.crm_admission_records FROM anon;
GRANT SELECT ON public.crm_packages, public.crm_admission_records TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.crm_packages TO authenticated;
ALTER TABLE public.crm_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_admission_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_packages_select_member ON public.crm_packages;
CREATE POLICY crm_packages_select_member ON public.crm_packages FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS crm_packages_ceo_manage ON public.crm_packages;
CREATE POLICY crm_packages_ceo_manage ON public.crm_packages FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

-- Counsellors read their own admissions; Marketing Head reads team; CEO reads/manages all.
-- Direct client UPDATE/DELETE on confirmed admissions is blocked for counsellors.
DROP POLICY IF EXISTS crm_admission_records_select_scoped ON public.crm_admission_records;
CREATE POLICY crm_admission_records_select_scoped ON public.crm_admission_records FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR counsellor_id = auth.uid()
    OR confirmed_by = auth.uid()
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND counsellor_id IS NOT NULL
      AND public.is_marketing_team_member(company_id, counsellor_id)
    )
  );

CREATE OR REPLACE FUNCTION public.confirm_counsellor_admission(
  p_company_id uuid,
  p_lead_id uuid,
  p_student_name text,
  p_parent_name text,
  p_package_id uuid,
  p_package_name text,
  p_package_amount numeric,
  p_paid_amount numeric,
  p_payment_date date,
  p_payment_mode text,
  p_transaction_reference text DEFAULT '',
  p_admission_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.get_user_crm_role(p_company_id);
  v_lead public.leads%ROWTYPE;
  v_won_stage_id uuid;
  v_admission_id uuid;
  v_leader record;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to confirm admission' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_package_amount < 0 OR p_paid_amount < 0 OR p_paid_amount > p_package_amount THEN
    RAISE EXCEPTION 'Paid amount must be between 0 and Package Amount'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lead.status = 'Converted' THEN
    RAISE EXCEPTION 'Admission has already been confirmed for this lead'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN
    RAISE EXCEPTION 'Unauthorized access to confirm admission on this lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT id INTO v_won_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND is_won_stage = true
  LIMIT 1;

  IF v_won_stage_id IS NULL THEN
    RAISE EXCEPTION 'Won admission stage is not configured in pipeline'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.crm_admission_records (
    company_id, lead_id, counsellor_id, student_name, parent_name,
    package_id, package_name, package_amount, paid_amount, payment_date,
    payment_mode, transaction_reference, admission_notes, confirmed_by
  )
  VALUES (
    p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid),
    trim(p_student_name), COALESCE(trim(p_parent_name), ''),
    p_package_id, trim(p_package_name), p_package_amount, p_paid_amount,
    COALESCE(p_payment_date, CURRENT_DATE), p_payment_mode,
    COALESCE(trim(p_transaction_reference), ''), COALESCE(trim(p_admission_notes), ''), v_uid
  )
  RETURNING id INTO v_admission_id;

  -- Transitions lead to Admission Won & awards Counsellor (+5) and Demo Mentor (+10) cleanly
  PERFORM public.move_lead_pipeline_stage(
    p_company_id,
    p_lead_id,
    v_won_stage_id,
    'Admission confirmed · Package: ' || trim(p_package_name) || ' · Paid: ' || p_paid_amount::text
  );

  -- Notify CEO and Marketing Managers
  FOR v_leader IN
    SELECT DISTINCT cm.user_id
    FROM public.company_memberships cm
    JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id
      AND cm.status = 'active'
      AND lower(r.name) IN ('company ceo', 'company admin', 'marketing manager', 'crm manager')
  LOOP
    INSERT INTO public.notifications (
      company_id, user_id, title, message, notification_type, category,
      reference_type, reference_id, action_route, idempotency_key
    )
    VALUES (
      p_company_id,
      v_leader.user_id,
      'New Admission Confirmed',
      trim(p_student_name) || ' confirmed ' || trim(p_package_name) || ' (Paid: ' || p_paid_amount::text || ' / ' || p_package_amount::text || ')',
      'admission_confirmed',
      'CRM',
      'crm_admission',
      v_admission_id::text,
      '/crm/converted-leads',
      'adm_won:' || v_admission_id::text || ':' || v_leader.user_id::text
    )
    ON CONFLICT DO NOTHING;
  END LOOP;

  RETURN v_admission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_counsellor_admission(uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_counsellor_admission(uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. FAQ Questions (Ask Marketing Head -> Answer Workflow)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_faq_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  asked_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  question text NOT NULL CHECK (char_length(trim(question)) > 0),
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Submitted'
    CHECK (status IN ('Submitted', 'Under Review', 'Answered', 'Closed')),
  answer_text text NOT NULL DEFAULT '',
  answered_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_faq_questions_company_status
  ON public.crm_faq_questions (company_id, status, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_faq_questions_updated_at') THEN
    CREATE TRIGGER trg_crm_faq_questions_updated_at
      BEFORE UPDATE ON public.crm_faq_questions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.crm_faq_questions FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.crm_faq_questions TO authenticated;
ALTER TABLE public.crm_faq_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_faq_questions_select_scoped ON public.crm_faq_questions;
CREATE POLICY crm_faq_questions_select_scoped ON public.crm_faq_questions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR asked_by = auth.uid()
    OR (public.is_active_company_member(company_id) AND status IN ('Answered', 'Closed'))
  );

DROP POLICY IF EXISTS crm_faq_questions_insert_member ON public.crm_faq_questions;
CREATE POLICY crm_faq_questions_insert_member ON public.crm_faq_questions FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_company_member(company_id)
    AND asked_by = auth.uid()
  );

DROP POLICY IF EXISTS crm_faq_questions_answer_leaders ON public.crm_faq_questions;
CREATE POLICY crm_faq_questions_answer_leaders ON public.crm_faq_questions FOR UPDATE TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

COMMIT;
