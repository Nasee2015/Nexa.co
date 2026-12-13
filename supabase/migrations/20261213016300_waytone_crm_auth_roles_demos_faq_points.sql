-- =============================================================================
-- Migration: 20261213016300_waytone_crm_auth_roles_demos_faq_points.sql
-- Purpose:   Waytone CRM Role-Based Auth, 4 Roles (CEO, Marketing Manager,
--            Academic Counsellor, Demo Mentor), Demo Reports, FAQ Management,
--            Demo Mentor & Counsellor Point Engine, User Management & Strict RLS.
-- Notes:     Reuses existing companies, user_profiles, company_memberships,
--            roles, permissions, role_permissions, role_permission_scopes,
--            point_rules, and point_transactions tables cleanly.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extend permissions constraint safely & seed Waytone CRM permissions
-- -----------------------------------------------------------------------------
ALTER TABLE public.permissions
  DROP CONSTRAINT IF EXISTS permissions_action_check;

ALTER TABLE public.permissions
  ADD CONSTRAINT permissions_action_check
  CHECK (action IN ('View', 'Create', 'Edit', 'Delete', 'Approve', 'Assign', 'Export', 'Manage', 'Import'));

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('crm', 'faqs', 'View', 'View Waytone CRM knowledge base FAQs'),
  ('crm', 'faqs', 'Manage', 'Create, edit, delete, and toggle CRM FAQs'),
  ('crm', 'demos', 'View', 'View scheduled demo sessions and demo reports'),
  ('crm', 'demos', 'Create', 'Schedule demo bookings and submit demo reports'),
  ('crm', 'demos', 'Edit', 'Update assigned demo status and demo feedback'),
  ('crm', 'points', 'View', 'View CRM point transactions and leaderboard'),
  ('crm', 'users', 'Manage', 'Create CRM staff, assign roles, and toggle account status')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

-- Ensure exact 4 Waytone CRM system roles exist cleanly
INSERT INTO public.roles (company_id, name, description, is_system_role)
SELECT NULL, v.name, v.description, true
FROM (
  VALUES
    ('Company CEO', 'Full CRM visibility, overall conversion & activity analytics, all points, and staff account administration'),
    ('Marketing Manager', 'Sales team leads, call counts, team comparison, conversion analytics, leaderboard, and FAQ management'),
    ('Academic Counsellor', 'Assigned leads, call notes, follow-ups, demo scheduling, own points, and leaderboard'),
    ('Demo Mentor', 'Assigned demo students only, demo schedule/feedback/reports, demo conversion points, and leaderboard')
) AS v(name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles r WHERE r.company_id IS NULL AND lower(r.name) = lower(v.name)
);

-- Map exact role permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.module_key = 'crm'
WHERE r.company_id IS NULL
  AND (
    (r.name IN ('Company CEO', 'Company Admin') AND p.feature_key IN ('leads', 'reports', 'sources', 'faqs', 'demos', 'points', 'users'))
    OR (r.name = 'Marketing Manager' AND (
      (p.feature_key = 'leads' AND p.action IN ('View', 'Create', 'Edit', 'Assign', 'Import', 'Export'))
      OR (p.feature_key = 'reports' AND p.action = 'View')
      OR (p.feature_key = 'sources' AND p.action = 'Manage')
      OR (p.feature_key = 'faqs' AND p.action IN ('View', 'Manage'))
      OR (p.feature_key = 'demos' AND p.action = 'View')
      OR (p.feature_key = 'points' AND p.action = 'View')
    ))
    OR (r.name IN ('Academic Counsellor', 'CRM Employee') AND (
      (p.feature_key = 'leads' AND p.action IN ('View', 'Create', 'Edit'))
      OR (p.feature_key = 'demos' AND p.action IN ('View', 'Create', 'Edit'))
      OR (p.feature_key = 'faqs' AND p.action = 'View')
      OR (p.feature_key = 'points' AND p.action = 'View')
    ))
    OR (r.name = 'Demo Mentor' AND (
      (p.feature_key = 'demos' AND p.action IN ('View', 'Edit'))
      OR (p.feature_key = 'faqs' AND p.action = 'View')
      OR (p.feature_key = 'points' AND p.action = 'View')
    ))
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Configure row visibility scopes per role_permission
INSERT INTO public.role_permission_scopes (role_permission_id, scope)
SELECT rp.id,
  CASE
    WHEN r.name IN ('Company CEO', 'Company Admin') THEN 'Entire Company'
    WHEN r.name = 'Marketing Manager' THEN 'Team'
    WHEN r.name IN ('Academic Counsellor', 'CRM Employee') THEN 'Assigned'
    ELSE 'Own'
  END
FROM public.role_permissions rp
JOIN public.roles r ON r.id = rp.role_id
WHERE r.company_id IS NULL
  AND r.name IN ('Company CEO', 'Company Admin', 'Marketing Manager', 'Academic Counsellor', 'CRM Employee', 'Demo Mentor')
ON CONFLICT (role_permission_id) DO UPDATE SET scope = EXCLUDED.scope;

-- Helper: resolve authenticated user's canonical CRM role inside a company
CREATE OR REPLACE FUNCTION public.get_user_crm_role(target_company_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE
    WHEN public.is_platform_admin() THEN 'ceo'
    ELSE (
      SELECT CASE lower(COALESCE(r.name, ''))
        WHEN 'company ceo' THEN 'ceo'
        WHEN 'company admin' THEN 'ceo'
        WHEN 'marketing manager' THEN 'marketing_manager'
        WHEN 'crm manager' THEN 'marketing_manager'
        WHEN 'manager' THEN 'marketing_manager'
        WHEN 'academic counsellor' THEN 'academic_counsellor'
        WHEN 'crm employee' THEN 'academic_counsellor'
        WHEN 'demo mentor' THEN 'demo_mentor'
        ELSE 'academic_counsellor'
      END
      FROM public.company_memberships cm
      JOIN public.roles r ON r.id = cm.role_id
      WHERE cm.company_id = target_company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
      LIMIT 1
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.get_user_crm_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_crm_role(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. User Profiles Extensions for Staff Directory & Last Login Auditing
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'inactive', 'suspended')),
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

CREATE OR REPLACE FUNCTION public.sync_user_last_login()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_user auth.users%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_user FROM auth.users WHERE id = auth.uid();
  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.user_profiles (id, full_name, email, alternate_phone, last_login_at)
  VALUES (
    v_user.id,
    COALESCE(v_user.raw_user_meta_data->>'full_name', split_part(COALESCE(v_user.email, ''), '@', 1)),
    v_user.email,
    v_user.phone,
    timezone('utc', now())
  )
  ON CONFLICT (id) DO UPDATE
  SET email = COALESCE(public.user_profiles.email, EXCLUDED.email),
      last_login_at = timezone('utc', now()),
      updated_at = timezone('utc', now());
END;
$$;

REVOKE ALL ON FUNCTION public.sync_user_last_login() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_user_last_login() TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Demo Bookings & Demo Performance Reports (Mentor Isolation Enforced)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_demos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  student_id uuid,
  mentor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  counsellor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  scheduled_date date NOT NULL,
  scheduled_time text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Scheduled' CHECK (
    status IN ('Scheduled', 'Attended', 'Completed', 'No Show', 'Cancelled', 'Rescheduled')
  ),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_demos_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_demos_student_company
    FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_crm_demos_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_demos_company_mentor_date
  ON public.crm_demos (company_id, mentor_id, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_crm_demos_lead
  ON public.crm_demos (company_id, lead_id);

CREATE TABLE IF NOT EXISTS public.crm_demo_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  demo_id uuid NOT NULL,
  student_name text NOT NULL CHECK (char_length(trim(student_name)) > 0),
  parent_name text NOT NULL DEFAULT '',
  demo_date date NOT NULL,
  demo_status text NOT NULL CHECK (
    demo_status IN ('Scheduled', 'Attended', 'Completed', 'No Show', 'Cancelled', 'Rescheduled')
  ),
  student_participation text NOT NULL DEFAULT '',
  learning_level text NOT NULL DEFAULT '',
  parent_feedback text NOT NULL DEFAULT '',
  mentor_remarks text NOT NULL DEFAULT '',
  admission_recommendation text NOT NULL DEFAULT '',
  next_followup_requirement text NOT NULL DEFAULT '',
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_demo_reports_demo_company
    FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_crm_demo_reports_demo UNIQUE (demo_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_demos_updated_at') THEN
    CREATE TRIGGER trg_crm_demos_updated_at
      BEFORE UPDATE ON public.crm_demos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_demo_reports_updated_at') THEN
    CREATE TRIGGER trg_crm_demo_reports_updated_at
      BEFORE UPDATE ON public.crm_demo_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.crm_demos, public.crm_demo_reports FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.crm_demos, public.crm_demo_reports TO authenticated;
ALTER TABLE public.crm_demos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_demo_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_demos' AND policyname='crm_demos_select_scoped') THEN
    CREATE POLICY crm_demos_select_scoped ON public.crm_demos FOR SELECT TO authenticated
      USING (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR (public.get_user_crm_role(company_id) = 'academic_counsellor' AND (counsellor_id = auth.uid() OR created_by = auth.uid()))
        OR (public.get_user_crm_role(company_id) = 'demo_mentor' AND mentor_id = auth.uid())
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_demos' AND policyname='crm_demos_insert_authorized') THEN
    CREATE POLICY crm_demos_insert_authorized ON public.crm_demos FOR INSERT TO authenticated
      WITH CHECK (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_demos' AND policyname='crm_demos_update_scoped') THEN
    CREATE POLICY crm_demos_update_scoped ON public.crm_demos FOR UPDATE TO authenticated
      USING (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR (public.get_user_crm_role(company_id) = 'academic_counsellor' AND counsellor_id = auth.uid())
        OR (public.get_user_crm_role(company_id) = 'demo_mentor' AND mentor_id = auth.uid())
      )
      WITH CHECK (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor', 'demo_mentor')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_demo_reports' AND policyname='crm_demo_reports_select_scoped') THEN
    CREATE POLICY crm_demo_reports_select_scoped ON public.crm_demo_reports FOR SELECT TO authenticated
      USING (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR EXISTS (
          SELECT 1 FROM public.crm_demos d
          WHERE d.id = demo_id AND d.company_id = company_id
            AND (d.mentor_id = auth.uid() OR d.counsellor_id = auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_demo_reports' AND policyname='crm_demo_reports_write_mentor') THEN
    CREATE POLICY crm_demo_reports_write_mentor ON public.crm_demo_reports FOR ALL TO authenticated
      USING (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR EXISTS (
          SELECT 1 FROM public.crm_demos d
          WHERE d.id = demo_id AND d.company_id = company_id AND d.mentor_id = auth.uid()
        )
      )
      WITH CHECK (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR EXISTS (
          SELECT 1 FROM public.crm_demos d
          WHERE d.id = demo_id AND d.company_id = company_id AND d.mentor_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Secure RPC exposing strictly needed demo & contact details ONLY for assigned Demo Mentor rows
CREATE OR REPLACE FUNCTION public.get_demo_mentor_assigned_demos(p_company_id uuid)
RETURNS TABLE (
  demo_id uuid,
  lead_id uuid,
  student_id uuid,
  student_name text,
  parent_name text,
  primary_phone text,
  course_interested text,
  scheduled_date date,
  scheduled_time text,
  status text,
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
    COALESCE(s.student_name, l.lead_name) AS student_name,
    COALESCE(c.contact_name, '') AS parent_name,
    COALESCE(c.phone, l.phone, '') AS primary_phone,
    l.course_interested,
    d.scheduled_date,
    d.scheduled_time,
    d.status,
    d.notes
  FROM public.crm_demos d
  JOIN public.leads l ON l.id = d.lead_id AND l.company_id = d.company_id
  LEFT JOIN public.students s ON s.id = COALESCE(d.student_id, l.student_id) AND s.company_id = d.company_id
  LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = d.company_id
  WHERE d.company_id = p_company_id
    AND (
      v_role IN ('ceo', 'marketing_manager')
      OR (v_role = 'academic_counsellor' AND d.counsellor_id = auth.uid())
      OR (v_role = 'demo_mentor' AND d.mentor_id = auth.uid())
    )
  ORDER BY d.scheduled_date ASC, d.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_demo_mentor_assigned_demos(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_demo_mentor_assigned_demos(uuid) TO authenticated;

-- Tighten leads SELECT policy so Demo Mentors have zero direct leads table access
DROP POLICY IF EXISTS leads_select_scoped ON public.leads;
CREATE POLICY leads_select_scoped ON public.leads FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR (
      public.get_user_crm_role(company_id) = 'academic_counsellor'
      AND (assigned_to = auth.uid() OR created_by = auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 4. FAQ Management (CEO & Marketing Manager Write; Active Members Read)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  question text NOT NULL CHECK (char_length(trim(question)) > 0),
  answer text NOT NULL CHECK (char_length(trim(answer)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_faqs_company_category
  ON public.crm_faqs (company_id, is_active, category);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_crm_faqs_updated_at') THEN
    CREATE TRIGGER trg_crm_faqs_updated_at
      BEFORE UPDATE ON public.crm_faqs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

REVOKE ALL ON public.crm_faqs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_faqs TO authenticated;
ALTER TABLE public.crm_faqs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_faqs' AND policyname='crm_faqs_select_member') THEN
    CREATE POLICY crm_faqs_select_member ON public.crm_faqs FOR SELECT TO authenticated
      USING (
        public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
        OR (public.is_active_company_member(company_id) AND is_active = true)
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_faqs' AND policyname='crm_faqs_manage_leaders') THEN
    CREATE POLICY crm_faqs_manage_leaders ON public.crm_faqs FOR ALL TO authenticated
      USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
      WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Demo Mentor & Counsellor Point System (Separated, Auditable, Anti-Tamper)
-- -----------------------------------------------------------------------------
ALTER TABLE public.point_transactions
  ADD COLUMN IF NOT EXISTS demo_id uuid,
  ADD COLUMN IF NOT EXISTS student_id uuid,
  ADD COLUMN IF NOT EXISTS mentor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admission_id uuid,
  ADD COLUMN IF NOT EXISTS lead_id uuid,
  ADD COLUMN IF NOT EXISTS point_category text NOT NULL DEFAULT 'Task'
    CHECK (point_category IN ('Task', 'Counsellor', 'DemoMentor'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_point_tx_demo_company') THEN
    ALTER TABLE public.point_transactions
      ADD CONSTRAINT fk_point_tx_demo_company
      FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_point_tx_student_company') THEN
    ALTER TABLE public.point_transactions
      ADD CONSTRAINT fk_point_tx_student_company
      FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_point_tx_lead_company') THEN
    ALTER TABLE public.point_transactions
      ADD CONSTRAINT fk_point_tx_lead_company
      FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE SET NULL;
  END IF;
END $$;

-- Guarantee one Demo Mentor award per demo-to-admission conversion
CREATE UNIQUE INDEX IF NOT EXISTS uq_point_tx_demo_mentor_conversion
  ON public.point_transactions (company_id, demo_id, point_category)
  WHERE demo_id IS NOT NULL AND point_category = 'DemoMentor' AND transaction_type = 'Earned' AND status IN ('Pending', 'Approved');

-- Seed separated Waytone CRM rules cleanly into point_rules
INSERT INTO public.point_rules (company_id, task_type, base_points, approval_required, is_active)
SELECT c.id, v.task_type, v.base_points, false, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Counsellor: Connected Call', 1.00),
    ('Counsellor: Follow-up Completed', 2.00),
    ('Counsellor: Demo Conversion', 5.00),
    ('Demo Mentor: Admission Conversion', 10.00)
) AS v(task_type, base_points)
WHERE c.slug = 'waytone'
ON CONFLICT (company_id, lower(task_type), COALESCE(service_id, '00000000-0000-0000-0000-000000000000'::uuid)) DO NOTHING;

-- Prevent ANY direct user writes to point_transactions (award/reversal ONLY via SECURITY DEFINER triggers/RPCs)
REVOKE INSERT, UPDATE, DELETE ON public.point_transactions FROM anon, authenticated;

DROP POLICY IF EXISTS point_tx_select_scoped ON public.point_transactions;
CREATE POLICY point_tx_select_scoped ON public.point_transactions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR mentor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.id = membership_id AND cm.company_id = company_id AND cm.user_id = auth.uid()
    )
  );

-- Internal helper to safely award CRM points without duplicate credits
CREATE OR REPLACE FUNCTION public.internal_award_crm_points(
  p_company_id uuid,
  p_user_id uuid,
  p_rule_name text,
  p_points numeric,
  p_point_category text,
  p_idempotency_key text,
  p_reason text,
  p_lead_id uuid DEFAULT NULL,
  p_demo_id uuid DEFAULT NULL,
  p_student_id uuid DEFAULT NULL,
  p_mentor_id uuid DEFAULT NULL,
  p_admission_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_membership_id uuid;
  v_rule_id uuid;
  v_tx_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_membership_id
  FROM public.company_memberships
  WHERE company_id = p_company_id AND user_id = p_user_id AND status = 'active'
  LIMIT 1;

  IF v_membership_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_rule_id
  FROM public.point_rules
  WHERE company_id = p_company_id AND lower(task_type) = lower(p_rule_name) AND is_active = true
  LIMIT 1;

  INSERT INTO public.point_transactions (
    company_id, membership_id, point_rule_id, idempotency_key,
    transaction_type, points, status, reason, created_by, approved_by, approved_at,
    demo_id, student_id, mentor_id, admission_id, lead_id, point_category
  )
  VALUES (
    p_company_id, v_membership_id, v_rule_id, p_idempotency_key,
    'Earned', p_points, 'Approved', p_reason, auth.uid(), auth.uid(), timezone('utc', now()),
    p_demo_id, p_student_id, p_mentor_id, p_admission_id, p_lead_id, p_point_category
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.internal_award_crm_points(uuid, uuid, text, numeric, text, text, text, uuid, uuid, uuid, uuid, uuid) FROM PUBLIC;

-- Trigger: Connected Call = 1 Point for Counsellor
CREATE OR REPLACE FUNCTION public.trg_award_counsellor_call_points_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.interaction_type = 'Call' AND lower(trim(COALESCE(NEW.outcome, ''))) = 'connected' THEN
    PERFORM public.internal_award_crm_points(
      NEW.company_id,
      COALESCE(NEW.employee_id, auth.uid()),
      'Counsellor: Connected Call',
      1.00,
      'Counsellor',
      'call:' || NEW.id::text,
      'Connected call logged',
      NEW.lead_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_award_counsellor_call_points') THEN
    CREATE TRIGGER trg_award_counsellor_call_points
      AFTER INSERT OR UPDATE OF outcome ON public.lead_interactions
      FOR EACH ROW EXECUTE FUNCTION public.trg_award_counsellor_call_points_fn();
  END IF;
END $$;

-- Trigger: Follow-up Completed = 2 Points for Counsellor
CREATE OR REPLACE FUNCTION public.trg_award_counsellor_followup_points_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.status = 'Completed' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'Completed') THEN
    PERFORM public.internal_award_crm_points(
      NEW.company_id,
      COALESCE(NEW.assigned_to, auth.uid()),
      'Counsellor: Follow-up Completed',
      2.00,
      'Counsellor',
      'followup:' || NEW.id::text,
      'Follow-up completed',
      NEW.lead_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_award_counsellor_followup_points') THEN
    CREATE TRIGGER trg_award_counsellor_followup_points
      AFTER INSERT OR UPDATE OF status ON public.lead_followups
      FOR EACH ROW EXECUTE FUNCTION public.trg_award_counsellor_followup_points_fn();
  END IF;
END $$;

-- Auditable Reversal Helper when an Admission is cancelled or reverted
CREATE OR REPLACE FUNCTION public.reverse_waytone_admission_points(
  p_company_id uuid,
  p_lead_id uuid,
  p_reason text DEFAULT 'Admission cancelled or reverted'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_tx public.point_transactions%ROWTYPE;
BEGIN
  IF public.get_user_crm_role(p_company_id) <> 'ceo' THEN
    RAISE EXCEPTION 'Only Company CEO or Super Admin may reverse confirmed admission points'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR v_tx IN
    SELECT *
    FROM public.point_transactions
    WHERE company_id = p_company_id
      AND lead_id = p_lead_id
      AND transaction_type = 'Earned'
      AND status = 'Approved'
      AND point_category IN ('Counsellor', 'DemoMentor')
  LOOP
    INSERT INTO public.point_transactions (
      company_id, membership_id, point_rule_id, reversed_transaction_id, idempotency_key,
      transaction_type, points, status, reason, created_by, approved_by, approved_at,
      demo_id, student_id, mentor_id, admission_id, lead_id, point_category
    )
    VALUES (
      v_tx.company_id, v_tx.membership_id, v_tx.point_rule_id, v_tx.id,
      'rev:' || v_tx.id::text,
      'Reversal', -ABS(v_tx.points), 'Approved', p_reason, auth.uid(), auth.uid(), timezone('utc', now()),
      v_tx.demo_id, v_tx.student_id, v_tx.mentor_id, v_tx.admission_id, v_tx.lead_id, v_tx.point_category
    )
    ON CONFLICT DO NOTHING;

    UPDATE public.point_transactions
    SET status = 'Reversed'
    WHERE id = v_tx.id AND company_id = p_company_id;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_waytone_admission_points(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_waytone_admission_points(uuid, uuid, text) TO authenticated;

-- Upgrade move_lead_pipeline_stage so Admission awards BOTH Counsellor (+5) and actual Demo Mentor (+10) once
CREATE OR REPLACE FUNCTION public.move_lead_pipeline_stage(
  p_company_id uuid,
  p_lead_id uuid,
  p_to_stage_id uuid,
  p_reason text DEFAULT ''
)
RETURNS void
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
    RAISE EXCEPTION 'Unauthorized to change CRM pipeline stage'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead record not found inside company scope'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_caller_role = 'academic_counsellor' AND v_lead.assigned_to IS DISTINCT FROM auth.uid() AND v_lead.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Academic Counsellors may update only leads assigned to them'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_to_stage
  FROM public.pipeline_stages
  WHERE id = p_to_stage_id AND company_id = p_company_id AND pipeline_id = v_lead.pipeline_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target pipeline stage is invalid for this lead pipeline'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_to_stage.is_won_stage THEN
    IF v_lead.student_id IS NOT NULL THEN
      UPDATE public.students
      SET status = 'Admitted'
      WHERE id = v_lead.student_id AND company_id = p_company_id;
    END IF;

    -- Call convert_lead_safely BEFORE setting leads.status = 'Converted'
    -- (convert_lead_safely checks v_lead.status <> 'Converted' and updates status itself)
    IF v_lead.status IS DISTINCT FROM 'Converted' THEN
      v_conversion_id := public.convert_lead_safely(p_company_id, p_lead_id, 'StudentAdmission', p_reason);
    ELSE
      SELECT lch.id INTO v_conversion_id
      FROM public.lead_conversion_history lch
      WHERE lch.company_id = p_company_id AND lch.lead_id = p_lead_id
      ORDER BY lch.converted_at DESC
      LIMIT 1;
    END IF;
  END IF;

  IF v_lead.stage_id IS DISTINCT FROM p_to_stage_id THEN
    UPDATE public.leads
    SET stage_id = p_to_stage_id,
        status = CASE
          WHEN v_to_stage.is_won_stage THEN 'Converted'
          WHEN v_to_stage.is_lost_stage THEN 'Lost'
          ELSE 'Open'
        END
    WHERE id = p_lead_id AND company_id = p_company_id;

    INSERT INTO public.lead_stage_history (
      company_id, lead_id, from_stage_id, to_stage_id, changed_by, reason
    )
    VALUES (
      p_company_id, p_lead_id, v_lead.stage_id, p_to_stage_id, auth.uid(), COALESCE(p_reason, '')
    );
  END IF;

  IF v_to_stage.is_won_stage THEN
    -- Award 5 Counsellor points cleanly (never mixed with Demo Mentor rule)
    IF v_lead.assigned_to IS NOT NULL THEN
      PERFORM public.internal_award_crm_points(
        p_company_id,
        v_lead.assigned_to,
        'Counsellor: Demo Conversion',
        5.00,
        'Counsellor',
        'counsellor_conv:' || p_lead_id::text,
        'Counsellor lead admission conversion',
        p_lead_id,
        NULL,
        v_lead.student_id,
        NULL,
        v_conversion_id
      );
    END IF;

    -- Award 10 Demo Mentor points strictly to the mentor who conducted Attended/Completed demo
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

-- Safe Read-Only Leaderboard RPC for all active CRM staff
CREATE OR REPLACE FUNCTION public.get_crm_leaderboard(p_company_id uuid)
RETURNS TABLE (
  membership_id uuid,
  user_id uuid,
  full_name text,
  role_name text,
  counsellor_points numeric,
  demo_mentor_points numeric,
  total_points numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NOT (public.is_platform_admin() OR public.is_active_company_member(p_company_id)) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    cm.id AS membership_id,
    cm.user_id,
    COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Staff Member') AS full_name,
    COALESCE(r.name, 'Staff') AS role_name,
    COALESCE(SUM(CASE WHEN pt.point_category = 'Counsellor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS counsellor_points,
    COALESCE(SUM(CASE WHEN pt.point_category = 'DemoMentor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS demo_mentor_points,
    COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS total_points
  FROM public.company_memberships cm
  LEFT JOIN public.user_profiles up ON up.id = cm.user_id
  LEFT JOIN public.roles r ON r.id = cm.role_id
  LEFT JOIN public.point_transactions pt
    ON pt.company_id = cm.company_id AND pt.membership_id = cm.id
  WHERE cm.company_id = p_company_id
    AND cm.status = 'active'
  GROUP BY cm.id, cm.user_id, up.full_name, up.email, cm.designation, r.name
  ORDER BY total_points DESC, full_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_crm_leaderboard(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_crm_leaderboard(uuid) TO authenticated;

COMMIT;
