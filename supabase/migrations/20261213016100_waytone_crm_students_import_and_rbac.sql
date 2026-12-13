-- =============================================================================
-- Migration: 20261213016100_waytone_crm_students_import_and_rbac.sql
-- Purpose:   Step 15.6 Waytone CRM & Lead Management extensions
-- Notes:     - Preserves existing company_id multi-tenant architecture and RLS.
--            - Non-destructive extensions over 20261213013600_crm_schema_and_security.sql.
--            - Adds students table, contact/lead Waytone fields, lead_import_jobs,
--              lead_import_rows, explicit CRM Import permission & CRM roles, and
--              atomic lead creation + stage transition/conversion RPCs.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extend contacts & create students (Parent -> Multi-Child Support)
-- -----------------------------------------------------------------------------
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS whatsapp_number text,
  ADD COLUMN IF NOT EXISTS place text;

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contact_id uuid,
  student_name text NOT NULL CHECK (char_length(trim(student_name)) > 0),
  grade_class text NOT NULL DEFAULT '',
  age integer CHECK (age IS NULL OR (age >= 1 AND age <= 100)),
  gender text CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other', 'Prefer not to say')),
  status text NOT NULL DEFAULT 'Enquiry' CHECK (status IN ('Enquiry', 'Active', 'Admitted', 'Inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_students_contact_company
    FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_students_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_students_company_status
  ON public.students (company_id, status);

CREATE INDEX IF NOT EXISTS idx_students_company_contact
  ON public.students (company_id, contact_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_students_updated_at') THEN
    CREATE TRIGGER trg_students_updated_at
      BEFORE UPDATE ON public.students
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Extend leads & lead_followups for Waytone Admissions CRM
-- -----------------------------------------------------------------------------
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS contact_id uuid,
  ADD COLUMN IF NOT EXISTS student_id uuid,
  ADD COLUMN IF NOT EXISTS course_interested text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS enquiry_date date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS next_followup_date date,
  ADD COLUMN IF NOT EXISTS next_followup_time text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_leads_contact_company') THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT fk_leads_contact_company
      FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_leads_student_company') THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT fk_leads_student_company
      FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_leads_company_enquiry_date
  ON public.leads (company_id, enquiry_date DESC);

CREATE INDEX IF NOT EXISTS idx_leads_company_course
  ON public.leads (company_id, course_interested);

CREATE INDEX IF NOT EXISTS idx_leads_company_student
  ON public.leads (company_id, student_id);

ALTER TABLE public.lead_followups
  ADD COLUMN IF NOT EXISTS scheduled_date date,
  ADD COLUMN IF NOT EXISTS scheduled_time text;

-- -----------------------------------------------------------------------------
-- 3. CRM Bulk Lead Import Audit & Retry-Safe Idempotency Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lead_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  file_name text NOT NULL CHECK (char_length(trim(file_name)) > 0),
  file_type text NOT NULL CHECK (file_type IN ('csv', 'xlsx')),
  idempotency_key text NOT NULL CHECK (char_length(trim(idempotency_key)) > 0),
  column_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  imported_count integer NOT NULL DEFAULT 0 CHECK (imported_count >= 0),
  skipped_count integer NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  duplicate_count integer NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Validated', 'Processing', 'Completed', 'Failed')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  CONSTRAINT uq_lead_import_jobs_id_company UNIQUE (id, company_id),
  CONSTRAINT uq_lead_import_jobs_idempotency UNIQUE (company_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_lead_import_jobs_company_created
  ON public.lead_import_jobs (company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.lead_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  import_job_id uuid NOT NULL,
  row_number integer NOT NULL CHECK (row_number >= 1),
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  mapped_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  row_status text NOT NULL CHECK (row_status IN ('New', 'Duplicate', 'Invalid', 'Imported', 'Skipped', 'Failed')),
  duplicate_lead_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  error_messages text[] NOT NULL DEFAULT '{}'::text[],
  created_lead_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_import_rows_job_company
    FOREIGN KEY (import_job_id, company_id) REFERENCES public.lead_import_jobs(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_import_rows_lead_company
    FOREIGN KEY (created_lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_lead_import_rows_job
  ON public.lead_import_rows (company_id, import_job_id, row_number);

-- -----------------------------------------------------------------------------
-- 4. Permissions, CRM Roles & Waytone Configurable Sources
-- -----------------------------------------------------------------------------
INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('crm', 'leads', 'Import', 'Bulk import CRM leads via CSV or Excel'),
  ('crm', 'reports', 'View', 'View CRM reports and pipeline analytics'),
  ('crm', 'sources', 'Manage', 'Create, edit, and toggle CRM lead sources')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

-- Create CRM Manager and CRM Employee system roles if absent
INSERT INTO public.roles (company_id, name, description, is_system_role)
SELECT NULL, v.name, v.description, true
FROM (
  VALUES
    ('CRM Manager', 'Manage Waytone CRM team leads, assignments, follow-ups, imports, and reports'),
    ('CRM Employee', 'Manage assigned leads and own follow-up activities')
) AS v(name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles r WHERE r.company_id IS NULL AND r.name = v.name
);

-- Assign explicit role_permissions + scopes
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.module_key = 'crm'
WHERE r.company_id IS NULL
  AND (
    (r.name IN ('Company CEO', 'Company Admin') AND p.feature_key IN ('leads', 'reports', 'sources'))
    OR (r.name = 'CRM Manager' AND (
      (p.feature_key = 'leads' AND p.action IN ('View', 'Create', 'Edit', 'Assign', 'Import', 'Export'))
      OR (p.feature_key = 'reports' AND p.action = 'View')
      OR (p.feature_key = 'sources' AND p.action = 'Manage')
    ))
    OR (r.name = 'CRM Employee' AND p.feature_key = 'leads' AND p.action IN ('View', 'Create', 'Edit'))
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Seed recommended Waytone configurable lead sources (non-restrictive, editable)
INSERT INTO public.lead_sources (company_id, name, is_active)
SELECT c.id, s.name, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Instagram'),
    ('Facebook'),
    ('WhatsApp'),
    ('Website'),
    ('Referral'),
    ('Walk-in'),
    ('School Campaign'),
    ('Other')
) AS s(name)
WHERE c.slug = 'waytone'
ON CONFLICT (company_id, lower(name)) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. RLS on students, lead_import_jobs & lead_import_rows
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.students, public.lead_import_jobs, public.lead_import_rows FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.lead_import_jobs, public.lead_import_rows TO authenticated;

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_import_rows ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='students' AND policyname='students_select_authorized') THEN
    CREATE POLICY students_select_authorized ON public.students FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'View')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='students' AND policyname='students_insert_authorized') THEN
    CREATE POLICY students_insert_authorized ON public.students FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='students' AND policyname='students_update_authorized') THEN
    CREATE POLICY students_update_authorized ON public.students FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Edit')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_import_jobs' AND policyname='lead_import_jobs_select_authorized') THEN
    CREATE POLICY lead_import_jobs_select_authorized ON public.lead_import_jobs FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'View')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_import_jobs' AND policyname='lead_import_jobs_write_import') THEN
    CREATE POLICY lead_import_jobs_write_import ON public.lead_import_jobs FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Import')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Import')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_import_rows' AND policyname='lead_import_rows_select_authorized') THEN
    CREATE POLICY lead_import_rows_select_authorized ON public.lead_import_rows FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'View')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_import_rows' AND policyname='lead_import_rows_write_import') THEN
    CREATE POLICY lead_import_rows_write_import ON public.lead_import_rows FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Import')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Import')
      );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Transactional RPCs: Atomic Lead Creation & Safe Stage Conversion
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_waytone_lead_atomic(
  p_company_id uuid,
  p_parent_name text,
  p_primary_phone text,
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

  -- Reuse existing parent contact within the same company by normalized phone & name if present, else create
  IF v_norm_phone IS NOT NULL THEN
    SELECT id INTO v_contact_id
    FROM public.contacts
    WHERE company_id = p_company_id
      AND normalized_phone = v_norm_phone
      AND lower(trim(contact_name)) = lower(trim(p_parent_name))
    LIMIT 1;
  END IF;

  IF v_contact_id IS NULL THEN
    INSERT INTO public.contacts (
      company_id, contact_name, phone, whatsapp_number, email, contact_type, address, place
    )
    VALUES (
      p_company_id, trim(p_parent_name), trim(p_primary_phone),
      NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''),
      NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
      'Parent',
      NULLIF(trim(COALESCE(p_address, '')), ''),
      NULLIF(trim(COALESCE(p_place, '')), '')
    )
    RETURNING id INTO v_contact_id;
  END IF;

  IF p_student_name IS NOT NULL AND char_length(trim(p_student_name)) > 0 THEN
    INSERT INTO public.students (
      company_id, contact_id, student_name, grade_class, age, gender, status, created_by
    )
    VALUES (
      p_company_id, v_contact_id, trim(p_student_name), COALESCE(trim(p_grade_class), ''),
      p_age, NULLIF(trim(COALESCE(p_gender, '')), ''), 'Enquiry', auth.uid()
    )
    RETURNING id INTO v_student_id;
  END IF;

  v_lead_display := CASE
    WHEN p_student_name IS NOT NULL AND char_length(trim(p_student_name)) > 0
      THEN trim(p_student_name) || ' (' || trim(p_parent_name) || ')'
    ELSE trim(p_parent_name)
  END;

  INSERT INTO public.leads (
    company_id, lead_name, contact_id, student_id, email, phone, source_id,
    pipeline_id, stage_id, assigned_to, priority, status, course_interested,
    enquiry_date, next_followup_date, next_followup_time, notes, created_by
  )
  VALUES (
    p_company_id, v_lead_display, v_contact_id, v_student_id,
    NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
    trim(p_primary_phone), p_source_id, v_pipeline_id, v_stage_id, p_assigned_to,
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
    INSERT INTO public.lead_followups (
      company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time,
      followup_type, status, notes, created_by
    )
    VALUES (
      p_company_id, v_lead_id, p_assigned_to,
      (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00') || ':00')::timestamptz,
      p_next_followup_date, NULLIF(trim(COALESCE(p_next_followup_time, '')), ''),
      'Call', 'Scheduled', COALESCE(p_notes, ''), auth.uid()
    );
  END IF;

  RETURN v_lead_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_waytone_lead_atomic(
  uuid, text, text, text, text, text, text, text, text, integer, text, text, uuid, uuid, uuid, uuid, text, date, date, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_waytone_lead_atomic(
  uuid, text, text, text, text, text, text, text, text, integer, text, text, uuid, uuid, uuid, uuid, text, date, date, text, text
) TO authenticated;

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
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(p_company_id, 'crm', 'leads', 'Edit')
  ) THEN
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

  SELECT * INTO v_to_stage
  FROM public.pipeline_stages
  WHERE id = p_to_stage_id AND company_id = p_company_id AND pipeline_id = v_lead.pipeline_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target pipeline stage is invalid for this lead pipeline'
      USING ERRCODE = 'check_violation';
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

  -- Idempotent Admission conversion (no duplicate student records)
  IF v_to_stage.is_won_stage THEN
    IF v_lead.student_id IS NOT NULL THEN
      UPDATE public.students
      SET status = 'Admitted'
      WHERE id = v_lead.student_id AND company_id = p_company_id;
    END IF;

    PERFORM public.convert_lead_safely(p_company_id, p_lead_id, 'StudentAdmission', p_reason);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.move_lead_pipeline_stage(uuid, uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.move_lead_pipeline_stage(uuid, uuid, uuid, text) TO authenticated;

COMMIT;
