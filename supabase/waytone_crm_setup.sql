-- =============================================================================
-- Waytone Skill Development Centre CRM — Complete Single-Company SQL Migration
-- =============================================================================
-- Target: Supabase PostgreSQL (Dashboard -> SQL Editor)
-- Architecture:
--   * Exclusively for Waytone Skill Development Centre (NOT multi-company SaaS).
--   * No `public.companies` or `public.platform_admins` tables.
--   * Uses fixed single-workspace UUID '11111111-1111-4111-8111-111111111111'
--     for `company_id` columns across CRM tables cleanly.
--   * Non-destructive & idempotent (safe on empty or partially seeded DBs).
--   * Strict Row Level Security (RLS) on all tables; never stores passwords.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Core Single-Workspace Helper Functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.waytone_company_id()
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT '11111111-1111-4111-8111-111111111111'::uuid;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_phone(raw_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_catalog
AS $$
  SELECT NULLIF(regexp_replace(COALESCE(raw_phone, ''), '[^0-9]', '', 'g'), '');
$$;

CREATE OR REPLACE FUNCTION public.sync_normalized_phone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.normalized_phone := public.normalize_phone(NEW.phone);
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Roles, User Profiles & Staff Memberships (Auth Mapping & RBAC Base)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_system_role boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_system_name
  ON public.roles (lower(name))
  WHERE company_id IS NULL;

DROP TRIGGER IF EXISTS trg_roles_updated_at ON public.roles;
CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.roles (company_id, name, description, is_system_role)
SELECT NULL, v.name, v.description, true
FROM (
  VALUES
    ('Company CEO', 'Full Waytone CRM visibility, staff account administration, reports, points, FAQs, and settings'),
    ('Marketing Manager', 'Sales team leads, call analytics, team comparison, conversions, leaderboard, and FAQ management'),
    ('Academic Counsellor', 'Assigned leads, call notes, follow-ups, demo scheduling, admissions, and own points'),
    ('Demo Mentor', 'Assigned demo sessions, demo schedule, 10-field demo reports, demo conversion points, and leaderboard')
) AS v(name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles r WHERE r.company_id IS NULL AND lower(r.name) = lower(v.name)
);

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone text,
  alternate_phone text,
  profile_photo text,
  address text,
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'inactive', 'suspended')),
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.protect_user_profile_security_fields_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND current_setting('role', true) <> 'service_role' THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Only authorized CEO server actions may modify account_status.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_profile_security_fields ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profile_security_fields
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_profile_security_fields_fn();

CREATE TABLE IF NOT EXISTS public.company_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_code text,
  designation text,
  role_id uuid REFERENCES public.roles(id) ON DELETE SET NULL,
  team_name text NOT NULL DEFAULT '',
  reporting_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  joined_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_memberships_company_user UNIQUE (company_id, user_id),
  CONSTRAINT uq_company_memberships_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_company_memberships_user
  ON public.company_memberships (user_id, status);

CREATE INDEX IF NOT EXISTS idx_company_memberships_reporting_manager
  ON public.company_memberships (company_id, reporting_manager_id);

DROP TRIGGER IF EXISTS trg_company_memberships_updated_at ON public.company_memberships;
CREATE TRIGGER trg_company_memberships_updated_at
  BEFORE UPDATE ON public.company_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create basic user_profiles row on Auth signup without granting any role
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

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

  INSERT INTO public.user_profiles (id, full_name, email, phone, last_login_at)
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
-- 3. Single-Company Security & Role Resolution Helpers (No `companies` table)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_company_member(target_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    WHERE cm.company_id = target_company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
      AND COALESCE(up.account_status, 'active') = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_crm_role(target_company_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE lower(COALESCE(r.name, ''))
    WHEN 'company ceo' THEN 'ceo'
    WHEN 'company admin' THEN 'ceo'
    WHEN 'ceo' THEN 'ceo'
    WHEN 'marketing manager' THEN 'marketing_manager'
    WHEN 'marketing head' THEN 'marketing_manager'
    WHEN 'crm manager' THEN 'marketing_manager'
    WHEN 'manager' THEN 'marketing_manager'
    WHEN 'academic counsellor' THEN 'academic_counsellor'
    WHEN 'admission counsellor' THEN 'academic_counsellor'
    WHEN 'crm employee' THEN 'academic_counsellor'
    WHEN 'demo mentor' THEN 'demo_mentor'
    ELSE NULL
  END
  FROM public.company_memberships cm
  JOIN public.roles r ON r.id = cm.role_id
  LEFT JOIN public.user_profiles up ON up.id = cm.user_id
  WHERE cm.company_id = target_company_id
    AND cm.user_id = auth.uid()
    AND cm.status = 'active'
    AND COALESCE(up.account_status, 'active') = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_company_permission(
  target_company_id uuid,
  target_module_key text,
  target_feature_key text,
  target_action text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE public.get_user_crm_role(target_company_id)
    WHEN 'ceo' THEN true
    WHEN 'marketing_manager' THEN (
      (target_module_key = 'crm' AND target_feature_key = 'leads' AND target_action IN ('View', 'Create', 'Edit', 'Assign', 'Import', 'Export'))
      OR (target_module_key = 'crm' AND target_feature_key = 'reports' AND target_action = 'View')
      OR (target_module_key = 'crm' AND target_feature_key IN ('sources', 'faqs') AND target_action IN ('View', 'Manage'))
      OR (target_module_key = 'crm' AND target_feature_key IN ('demos', 'points') AND target_action = 'View')
    )
    WHEN 'academic_counsellor' THEN (
      (target_module_key = 'crm' AND target_feature_key = 'leads' AND target_action IN ('View', 'Create', 'Edit'))
      OR (target_module_key = 'crm' AND target_feature_key = 'demos' AND target_action IN ('View', 'Create', 'Edit'))
      OR (target_module_key = 'crm' AND target_feature_key IN ('faqs', 'points') AND target_action = 'View')
    )
    WHEN 'demo_mentor' THEN (
      (target_module_key = 'crm' AND target_feature_key = 'demos' AND target_action IN ('View', 'Edit'))
      OR (target_module_key = 'crm' AND target_feature_key IN ('faqs', 'points') AND target_action = 'View')
    )
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.is_active_company_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_company_member(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_user_crm_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_crm_role(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.has_company_permission(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_company_permission(uuid, text, text, text) TO authenticated;

-- RLS on Auth Identity & Role Tables
REVOKE ALL ON public.roles, public.user_profiles, public.company_memberships FROM anon;
GRANT SELECT ON public.roles, public.user_profiles, public.company_memberships TO authenticated;
GRANT UPDATE ON public.user_profiles TO authenticated;

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roles_select_authenticated ON public.roles;
CREATE POLICY roles_select_authenticated ON public.roles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS user_profiles_select_self_or_staff ON public.user_profiles;
CREATE POLICY user_profiles_select_self_or_staff ON public.user_profiles FOR SELECT TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = user_profiles.id
        AND public.is_active_company_member(cm.company_id)
    )
  );

DROP POLICY IF EXISTS user_profiles_update_own ON public.user_profiles;
CREATE POLICY user_profiles_update_own ON public.user_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS company_memberships_select_active_staff ON public.company_memberships;
CREATE POLICY company_memberships_select_active_staff ON public.company_memberships FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_active_company_member(company_id));

-- -----------------------------------------------------------------------------
-- 4. Immutable Audit Tables (`audit_logs` & `crm_audit_logs`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (char_length(trim(action)) > 0),
  module text NOT NULL CHECK (char_length(trim(module)) > 0),
  record_type text NOT NULL CHECK (char_length(trim(record_type)) > 0),
  record_id uuid NULL,
  old_values jsonb NULL,
  new_values jsonb NULL,
  ip_address text NULL,
  user_agent text NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created
  ON public.audit_logs (company_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sanitize_audit_log_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.old_values IS NOT NULL THEN
    NEW.old_values := NEW.old_values - 'password' - 'access_token' - 'refresh_token' - 'secret_key';
  END IF;
  IF NEW.new_values IS NOT NULL THEN
    NEW.new_values := NEW.new_values - 'password' - 'access_token' - 'refresh_token' - 'secret_key';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_sanitize ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_sanitize
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.sanitize_audit_log_row();

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation_fn()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are append-only and immutable.' USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation_fn();

REVOKE ALL ON public.audit_logs FROM anon;
GRANT SELECT ON public.audit_logs TO authenticated;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_select_ceo ON public.audit_logs;
CREATE POLICY audit_logs_select_ceo ON public.audit_logs FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo');

CREATE TABLE IF NOT EXISTS public.crm_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_audit_logs_company
  ON public.crm_audit_logs (company_id, created_at DESC);

REVOKE ALL ON public.crm_audit_logs FROM anon;
GRANT SELECT ON public.crm_audit_logs TO authenticated;
ALTER TABLE public.crm_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_audit_logs_select_ceo ON public.crm_audit_logs;
CREATE POLICY crm_audit_logs_select_ceo ON public.crm_audit_logs FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

-- -----------------------------------------------------------------------------
-- 5. CRM Pipeline, Sources, Contacts, Students, Leads & Activities
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lead_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_lead_sources_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_sources_company_normalized_name
  ON public.lead_sources (company_id, lower(regexp_replace(trim(name), '\s+', ' ', 'g')));

INSERT INTO public.lead_sources (company_id, name, is_active)
SELECT public.waytone_company_id(), src.name, true
FROM (
  VALUES
    ('Facebook Ads'), ('Instagram Ads'), ('Google Ads'), ('Website'), ('Referral'),
    ('Walk-in'), ('WhatsApp'), ('Personal Data Collection'), ('Friend Reference'), ('Direct Contact')
) AS src(name)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_pipelines_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipelines_company_name
  ON public.pipelines (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  pipeline_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  color text NOT NULL DEFAULT '#2563eb',
  probability integer NOT NULL DEFAULT 0 CHECK (probability >= 0 AND probability <= 100),
  sort_order integer NOT NULL DEFAULT 0,
  is_won_stage boolean NOT NULL DEFAULT false,
  is_lost_stage boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_pipeline_stages_won_lost CHECK (NOT (is_won_stage AND is_lost_stage)),
  CONSTRAINT fk_pipeline_stages_pipeline_company
    FOREIGN KEY (pipeline_id, company_id) REFERENCES public.pipelines(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_pipeline_stages_id_company UNIQUE (id, company_id),
  CONSTRAINT uq_pipeline_stages_id_pipeline_company UNIQUE (id, pipeline_id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipeline_stages_pipeline_name
  ON public.pipeline_stages (pipeline_id, lower(name));

-- Seed Waytone 8-stage pipeline idempotently
DO $$
DECLARE
  v_cid uuid := public.waytone_company_id();
  v_pid uuid;
BEGIN
  INSERT INTO public.pipelines (company_id, name, description, is_default, is_active)
  VALUES (v_cid, 'Waytone Admissions Pipeline', 'Configurable 8-stage admission workflow', true, true)
  ON CONFLICT (company_id, lower(name)) DO UPDATE SET is_default = true, is_active = true
  RETURNING id INTO v_pid;

  INSERT INTO public.pipeline_stages (company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage)
  VALUES
    (v_cid, v_pid, 'New Enquiry',    '#2563eb', 10, 1, false, false),
    (v_cid, v_pid, 'Contacted',      '#3b82f6', 25, 2, false, false),
    (v_cid, v_pid, 'Interested',     '#0ea5e9', 40, 3, false, false),
    (v_cid, v_pid, 'Demo Booked',    '#6366f1', 55, 4, false, false),
    (v_cid, v_pid, 'Demo Completed', '#8b5cf6', 70, 5, false, false),
    (v_cid, v_pid, 'Follow-up',      '#d97706', 85, 6, false, false),
    (v_cid, v_pid, 'Admission',      '#16a34a', 100, 7, true, false),
    (v_cid, v_pid, 'Lost',           '#dc2626', 0, 8, false, true)
  ON CONFLICT (pipeline_id, lower(name)) DO NOTHING;
END $$;

CREATE TABLE IF NOT EXISTS public.lead_loss_reasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_lead_loss_reasons_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_loss_reasons_company_name
  ON public.lead_loss_reasons (company_id, lower(name));

INSERT INTO public.lead_loss_reasons (company_id, name)
SELECT public.waytone_company_id(), v.name
FROM (VALUES ('Fee Concern'), ('Schedule Conflict'), ('Joined Elsewhere'), ('Not Interested'), ('Unreachable')) AS v(name)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  contact_name text NOT NULL CHECK (char_length(trim(contact_name)) > 0),
  phone text,
  normalized_phone text,
  whatsapp_number text,
  email text,
  contact_type text NOT NULL DEFAULT 'Parent' CHECK (
    contact_type IN ('Individual', 'Parent', 'Guardian', 'Corporate', 'Partner', 'Decision Maker', 'Other')
  ),
  address text,
  place text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_contacts_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_contacts_company_norm_phone
  ON public.contacts (company_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL;

DROP TRIGGER IF EXISTS trg_contacts_updated_at ON public.contacts;
CREATE TRIGGER trg_contacts_updated_at BEFORE UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_contacts_norm_phone ON public.contacts;
CREATE TRIGGER trg_contacts_norm_phone BEFORE INSERT OR UPDATE OF phone ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.sync_normalized_phone();

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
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

DROP TRIGGER IF EXISTS trg_students_updated_at ON public.students;
CREATE TRIGGER trg_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_name text NOT NULL CHECK (char_length(trim(lead_name)) > 0),
  contact_id uuid,
  student_id uuid,
  email text,
  phone text,
  normalized_phone text,
  source_id uuid,
  pipeline_id uuid NOT NULL,
  stage_id uuid NOT NULL,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  loss_reason_id uuid,
  priority text NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('HOT', 'WARM', 'NORMAL', 'COLD', 'DEAD', 'Low', 'Medium', 'High', 'Urgent')),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Won', 'Lost', 'Converted', 'Archived')),
  course_interested text NOT NULL DEFAULT '',
  enquiry_date date NOT NULL DEFAULT CURRENT_DATE,
  next_followup_date date,
  next_followup_time text,
  last_contacted_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_leads_contact_company FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_student_company FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_source_company FOREIGN KEY (source_id, company_id) REFERENCES public.lead_sources(id, company_id),
  CONSTRAINT fk_leads_pipeline_company FOREIGN KEY (pipeline_id, company_id) REFERENCES public.pipelines(id, company_id),
  CONSTRAINT fk_leads_stage_pipeline_company FOREIGN KEY (stage_id, pipeline_id, company_id) REFERENCES public.pipeline_stages(id, pipeline_id, company_id),
  CONSTRAINT fk_leads_loss_reason_company FOREIGN KEY (loss_reason_id, company_id) REFERENCES public.lead_loss_reasons(id, company_id),
  CONSTRAINT uq_leads_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_leads_company_status ON public.leads (company_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_company_assigned ON public.leads (company_id, assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_company_norm_phone ON public.leads (company_id, normalized_phone) WHERE normalized_phone IS NOT NULL;

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_leads_norm_phone ON public.leads;
CREATE TRIGGER trg_leads_norm_phone BEFORE INSERT OR UPDATE OF phone ON public.leads FOR EACH ROW EXECUTE FUNCTION public.sync_normalized_phone();

CREATE OR REPLACE FUNCTION public.preserve_lead_source_attribution_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF OLD.source_id IS NOT NULL AND NEW.source_id IS NULL THEN
    NEW.source_id := OLD.source_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preserve_lead_source_attribution ON public.leads;
CREATE TRIGGER trg_preserve_lead_source_attribution
  BEFORE UPDATE OF source_id, assigned_to ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.preserve_lead_source_attribution_fn();

CREATE TABLE IF NOT EXISTS public.lead_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  relationship_type text NOT NULL DEFAULT 'Parent'
    CHECK (relationship_type IN ('Primary', 'Parent', 'Guardian', 'Decision Maker', 'Billing', 'Technical', 'Other')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_contacts_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_contacts_contact_company FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_contacts_lead_contact UNIQUE (lead_id, contact_id)
);

CREATE TABLE IF NOT EXISTS public.lead_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  assigned_to uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assignment_type text NOT NULL CHECK (assignment_type IN ('Manual', 'Round Robin', 'Workload', 'Reassignment', 'Auto Rule')),
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  reason text NOT NULL DEFAULT '',
  CONSTRAINT fk_lead_assignments_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.lead_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  followup_date timestamptz NOT NULL,
  scheduled_date date,
  scheduled_time text,
  followup_type text NOT NULL CHECK (followup_type IN ('Call', 'Email', 'Meeting', 'Demo', 'Counselling', 'WhatsApp', 'Site Visit', 'Other')),
  status text NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Completed', 'Missed', 'Rescheduled', 'Cancelled')),
  outcome text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  escalated_to_manager boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_followups_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.lead_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  employee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  interaction_type text NOT NULL CHECK (interaction_type IN ('Call', 'Email', 'Meeting', 'Demo', 'Counselling', 'Note', 'WhatsApp', 'Other')),
  interaction_date timestamptz NOT NULL DEFAULT timezone('utc', now()),
  outcome text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  parent_response text NOT NULL DEFAULT '',
  student_requirement text NOT NULL DEFAULT '',
  course_discussed text NOT NULL DEFAULT '',
  followup_required boolean NOT NULL DEFAULT false,
  scheduled_followup_date date,
  scheduled_followup_time text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_interactions_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.lead_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  from_stage_id uuid,
  to_stage_id uuid NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  reason text NOT NULL DEFAULT '',
  CONSTRAINT fk_stage_history_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_stage_history_from_stage FOREIGN KEY (from_stage_id, company_id) REFERENCES public.pipeline_stages(id, company_id),
  CONSTRAINT fk_stage_history_to_stage FOREIGN KEY (to_stage_id, company_id) REFERENCES public.pipeline_stages(id, company_id)
);

CREATE TABLE IF NOT EXISTS public.lead_conversion_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('StudentAdmission', 'BusinessClient', 'Project')),
  target_record_id uuid,
  preserved_snapshot jsonb NOT NULL,
  converted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  converted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  notes text NOT NULL DEFAULT '',
  CONSTRAINT fk_conversion_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_lead_conversion_lead_target UNIQUE (lead_id, target_type)
);

CREATE TABLE IF NOT EXISTS public.lead_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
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

CREATE TABLE IF NOT EXISTS public.lead_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  import_job_id uuid NOT NULL,
  row_number integer NOT NULL CHECK (row_number >= 1),
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  mapped_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  row_status text NOT NULL CHECK (row_status IN ('New', 'Duplicate', 'Invalid', 'Imported', 'Skipped', 'Failed')),
  duplicate_lead_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  error_messages text[] NOT NULL DEFAULT '{}'::text[],
  created_lead_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_import_rows_job_company FOREIGN KEY (import_job_id, company_id) REFERENCES public.lead_import_jobs(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_import_rows_lead_company FOREIGN KEY (created_lead_id) REFERENCES public.leads(id) ON DELETE SET NULL
);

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

DROP TRIGGER IF EXISTS trg_leads_stage_history ON public.leads;
CREATE TRIGGER trg_leads_stage_history AFTER INSERT OR UPDATE OF stage_id ON public.leads FOR EACH ROW EXECUTE FUNCTION public.record_lead_stage_transition();

-- -----------------------------------------------------------------------------
-- 6. Marketing Teams, Multi-Counsellor Leads, Work Assignments, Demos, Points,
--    FAQs, Packages, Admissions, Cost Tracking & Notifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  manager_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_crm_team_no_self CHECK (manager_user_id <> member_user_id),
  CONSTRAINT uq_crm_team_manager_member UNIQUE (company_id, manager_user_id, member_user_id)
);

DROP TRIGGER IF EXISTS trg_crm_team_members_updated_at ON public.crm_team_members;
CREATE TRIGGER trg_crm_team_members_updated_at BEFORE UPDATE ON public.crm_team_members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.lead_counsellors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  counsellor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assignment_role text NOT NULL DEFAULT 'Supporting' CHECK (assignment_role IN ('Primary', 'Supporting')),
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_counsellors_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_counsellors_lead_user UNIQUE (company_id, lead_id, counsellor_user_id)
);

CREATE TABLE IF NOT EXISTS public.crm_work_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  instructions text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  due_date timestamptz,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Reviewed', 'Cancelled')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_work_lead_company FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL,
  CONSTRAINT uq_crm_work_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.crm_work_assignment_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  assignment_id uuid NOT NULL,
  assignee_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  progress_status text NOT NULL DEFAULT 'Pending' CHECK (progress_status IN ('Pending', 'In Progress', 'Completed', 'Reviewed')),
  completion_notes text NOT NULL DEFAULT '',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_work_assignee_work_company FOREIGN KEY (assignment_id, company_id) REFERENCES public.crm_work_assignments(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_crm_work_assignee UNIQUE (company_id, assignment_id, assignee_user_id)
);

CREATE TABLE IF NOT EXISTS public.crm_demos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  student_id uuid,
  mentor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  counsellor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  scheduled_date date NOT NULL,
  scheduled_time text NOT NULL DEFAULT '',
  preferred_time_slot text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'NORMAL',
  status text NOT NULL DEFAULT 'Scheduled' CHECK (
    status IN ('Scheduled', 'In Progress', 'Attended', 'Completed', 'Rescheduled', 'Cancelled', 'Student Absent', 'No Show')
  ),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_demos_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_demos_student_company FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_crm_demos_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.crm_demo_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  demo_id uuid NOT NULL,
  student_name text NOT NULL CHECK (char_length(trim(student_name)) > 0),
  parent_name text NOT NULL DEFAULT '',
  demo_date date NOT NULL,
  demo_status text NOT NULL CHECK (
    demo_status IN ('Scheduled', 'In Progress', 'Attended', 'Completed', 'Rescheduled', 'Cancelled', 'Student Absent', 'No Show')
  ),
  student_participation text NOT NULL DEFAULT '',
  learning_level text NOT NULL DEFAULT '',
  speaking_confidence text NOT NULL DEFAULT '',
  student_response text NOT NULL DEFAULT '',
  parent_feedback text NOT NULL DEFAULT '',
  mentor_remarks text NOT NULL DEFAULT '',
  admission_recommendation text NOT NULL DEFAULT '',
  next_followup_requirement text NOT NULL DEFAULT '',
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_crm_demo_reports_demo_company FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_crm_demo_reports_demo UNIQUE (demo_id)
);

CREATE TABLE IF NOT EXISTS public.crm_demo_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  demo_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  notes text NOT NULL DEFAULT '',
  CONSTRAINT fk_crm_demo_status_hist_demo_company FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.crm_demo_report_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  report_id uuid NOT NULL REFERENCES public.crm_demo_reports(id) ON DELETE CASCADE,
  demo_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number >= 1),
  snapshot jsonb NOT NULL,
  edited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_crm_demos_updated_at ON public.crm_demos;
CREATE TRIGGER trg_crm_demos_updated_at BEFORE UPDATE ON public.crm_demos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_crm_demo_reports_updated_at ON public.crm_demo_reports;
CREATE TRIGGER trg_crm_demo_reports_updated_at BEFORE UPDATE ON public.crm_demo_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.point_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  task_type text NOT NULL CHECK (char_length(trim(task_type)) > 0),
  base_points numeric(10, 2) NOT NULL CHECK (base_points >= 0),
  approval_required boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_point_rules_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_rules_company_type
  ON public.point_rules (company_id, lower(task_type));

INSERT INTO public.point_rules (company_id, task_type, base_points, approval_required, is_active)
SELECT public.waytone_company_id(), v.task_type, v.base_points, false, true
FROM (
  VALUES
    ('Counsellor: Connected Call', 1.00),
    ('Counsellor: Follow-up Completed', 2.00),
    ('Counsellor: Demo Booked', 5.00),
    ('Counsellor: Closing After Demo', 5.00),
    ('Counsellor: Direct Admission', 10.00),
    ('Counsellor: Demo Conversion', 5.00),
    ('Demo Mentor: Admission Conversion', 10.00)
) AS v(task_type, base_points)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.point_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  membership_id uuid NOT NULL,
  point_rule_id uuid,
  reversed_transaction_id uuid,
  idempotency_key text,
  transaction_type text NOT NULL CHECK (transaction_type IN ('Earned', 'Deduction', 'Adjustment', 'Bonus Points', 'Reversal')),
  points numeric(10, 2) NOT NULL,
  status text NOT NULL DEFAULT 'Approved' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Reversed')),
  reason text NOT NULL DEFAULT '',
  demo_id uuid,
  student_id uuid,
  mentor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admission_id uuid,
  lead_id uuid,
  point_category text NOT NULL DEFAULT 'Counsellor' CHECK (point_category IN ('Task', 'Counsellor', 'DemoMentor')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  approved_at timestamptz,
  CONSTRAINT fk_point_tx_membership_company FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_point_tx_rule_company FOREIGN KEY (point_rule_id, company_id) REFERENCES public.point_rules(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_point_tx_demo_company FOREIGN KEY (demo_id, company_id) REFERENCES public.crm_demos(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_point_tx_student_company FOREIGN KEY (student_id, company_id) REFERENCES public.students(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_point_tx_lead_company FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_tx_company_idempotency
  ON public.point_transactions (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_tx_demo_mentor_conversion
  ON public.point_transactions (company_id, demo_id, point_category)
  WHERE demo_id IS NOT NULL AND point_category = 'DemoMentor' AND transaction_type = 'Earned' AND status IN ('Pending', 'Approved');

CREATE TABLE IF NOT EXISTS public.crm_faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  question text NOT NULL CHECK (char_length(trim(question)) > 0),
  answer text NOT NULL CHECK (char_length(trim(answer)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.crm_faq_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  asked_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  question text NOT NULL CHECK (char_length(trim(question)) > 0),
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Under Review', 'Answered', 'Closed')),
  answer_text text NOT NULL DEFAULT '',
  answered_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.crm_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  default_amount numeric(12, 2) NOT NULL CHECK (default_amount >= 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_crm_packages_company_name UNIQUE (company_id, name)
);

INSERT INTO public.crm_packages (company_id, name, default_amount, description, is_active)
SELECT public.waytone_company_id(), v.name, v.amount, v.descr, true
FROM (
  VALUES
    ('Foundation Skill Track', 15000.00, 'Standard foundation program package'),
    ('Comprehensive Career Track', 25000.00, 'Full-year comprehensive skill development package'),
    ('Intensive Bootcamp Track', 35000.00, 'Intensive mentoring and placement readiness package')
) AS v(name, amount, descr)
ON CONFLICT (company_id, name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.crm_admission_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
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
  CONSTRAINT fk_crm_adm_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_crm_admission_lead UNIQUE (company_id, lead_id)
);

CREATE TABLE IF NOT EXISTS public.crm_lead_acquisition_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid NOT NULL,
  cost_amount numeric(12, 2) NOT NULL CHECK (cost_amount >= 0),
  cost_category text NOT NULL DEFAULT '',
  cost_description text NOT NULL DEFAULT '',
  recorded_date date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_acq_cost_lead_company FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_acq_cost_lead UNIQUE (company_id, lead_id)
);

CREATE TABLE IF NOT EXISTS public.crm_lead_cost_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  cost_id uuid NOT NULL REFERENCES public.crm_lead_acquisition_costs(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('Created', 'Updated')),
  old_values jsonb,
  new_values jsonb NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid DEFAULT public.waytone_company_id(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  message text NOT NULL CHECK (char_length(trim(message)) > 0),
  notification_type text NOT NULL CHECK (char_length(trim(notification_type)) > 0),
  category text NOT NULL DEFAULT 'CRM',
  reference_type text,
  reference_id text,
  action_route text,
  idempotency_key text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_idempotency
  ON public.notifications (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Team & Lead Access Scope Functions + RLS Policies Across All CRM Tables
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_marketing_team_member(p_company_id uuid, p_member_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE public.get_user_crm_role(p_company_id)
    WHEN 'ceo' THEN true
    WHEN 'marketing_manager' THEN (
      p_member_user_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.crm_team_members tm
        WHERE tm.company_id = p_company_id
          AND tm.manager_user_id = auth.uid()
          AND tm.member_user_id = p_member_user_id
          AND tm.is_active = true
      )
    )
    ELSE p_member_user_id = auth.uid()
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_lead_accessible_to_caller(
  p_company_id uuid, p_lead_id uuid, p_assigned_to uuid, p_created_by uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE public.get_user_crm_role(p_company_id)
    WHEN 'ceo' THEN true
    WHEN 'marketing_manager' THEN (
      p_created_by = auth.uid()
      OR p_assigned_to = auth.uid()
      OR (p_assigned_to IS NOT NULL AND public.is_marketing_team_member(p_company_id, p_assigned_to))
      OR EXISTS (
        SELECT 1 FROM public.lead_counsellors lc
        WHERE lc.company_id = p_company_id AND lc.lead_id = p_lead_id AND lc.is_active = true
          AND public.is_marketing_team_member(p_company_id, lc.counsellor_user_id)
      )
    )
    WHEN 'academic_counsellor' THEN (
      p_assigned_to = auth.uid()
      OR p_created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.lead_counsellors lc
        WHERE lc.company_id = p_company_id AND lc.lead_id = p_lead_id
          AND lc.counsellor_user_id = auth.uid() AND lc.is_active = true
      )
    )
    ELSE false
  END;
$$;

-- Enable RLS & revoke anon on all operational tables
REVOKE ALL ON public.lead_sources, public.pipelines, public.pipeline_stages, public.lead_loss_reasons,
  public.contacts, public.students, public.leads, public.lead_contacts, public.lead_assignments,
  public.lead_followups, public.lead_interactions, public.lead_stage_history, public.lead_conversion_history,
  public.lead_import_jobs, public.lead_import_rows, public.crm_team_members, public.lead_counsellors,
  public.crm_work_assignments, public.crm_work_assignment_assignees, public.crm_demos, public.crm_demo_reports,
  public.crm_demo_status_history, public.crm_demo_report_history, public.point_rules, public.point_transactions,
  public.crm_faqs, public.crm_faq_questions, public.crm_packages, public.crm_admission_records,
  public.crm_lead_acquisition_costs, public.crm_lead_cost_audit_logs, public.notifications FROM anon;

GRANT SELECT ON public.lead_sources, public.pipelines, public.pipeline_stages, public.lead_loss_reasons,
  public.point_rules, public.point_transactions, public.lead_stage_history, public.lead_conversion_history,
  public.crm_demo_status_history, public.crm_demo_report_history, public.crm_admission_records,
  public.crm_lead_acquisition_costs, public.crm_lead_cost_audit_logs TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_sources, public.contacts, public.students, public.leads,
  public.lead_contacts, public.lead_followups, public.lead_interactions, public.lead_import_jobs,
  public.lead_import_rows, public.crm_team_members, public.lead_counsellors, public.crm_work_assignments,
  public.crm_work_assignment_assignees, public.crm_demos, public.crm_demo_reports, public.crm_faqs,
  public.crm_faq_questions, public.crm_packages, public.notifications TO authenticated;

GRANT SELECT, INSERT ON public.lead_assignments TO authenticated;

ALTER TABLE public.lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_loss_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_conversion_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_counsellors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_work_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_work_assignment_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_demos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_demo_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_demo_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_demo_report_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_faq_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_admission_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_lead_acquisition_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_lead_cost_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Config read policies
DROP POLICY IF EXISTS cfg_select_lead_sources ON public.lead_sources;
CREATE POLICY cfg_select_lead_sources ON public.lead_sources FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS cfg_manage_lead_sources ON public.lead_sources;
CREATE POLICY cfg_manage_lead_sources ON public.lead_sources FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS cfg_select_pipelines ON public.pipelines;
CREATE POLICY cfg_select_pipelines ON public.pipelines FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS cfg_select_stages ON public.pipeline_stages;
CREATE POLICY cfg_select_stages ON public.pipeline_stages FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS cfg_select_loss_reasons ON public.lead_loss_reasons;
CREATE POLICY cfg_select_loss_reasons ON public.lead_loss_reasons FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS cfg_select_point_rules ON public.point_rules;
CREATE POLICY cfg_select_point_rules ON public.point_rules FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));

-- Leads & supporting tables
DROP POLICY IF EXISTS leads_select_scoped ON public.leads;
CREATE POLICY leads_select_scoped ON public.leads FOR SELECT TO authenticated
  USING (public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by));
DROP POLICY IF EXISTS leads_insert_scoped ON public.leads;
CREATE POLICY leads_insert_scoped ON public.leads FOR INSERT TO authenticated
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));
DROP POLICY IF EXISTS leads_update_scoped ON public.leads;
CREATE POLICY leads_update_scoped ON public.leads FOR UPDATE TO authenticated
  USING (public.is_lead_accessible_to_caller(company_id, id, assigned_to, created_by))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));
DROP POLICY IF EXISTS leads_delete_ceo ON public.leads;
CREATE POLICY leads_delete_ceo ON public.leads FOR DELETE TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo');

DROP POLICY IF EXISTS contacts_member_rw ON public.contacts;
CREATE POLICY contacts_member_rw ON public.contacts FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));

DROP POLICY IF EXISTS students_member_rw ON public.students;
CREATE POLICY students_member_rw ON public.students FOR ALL TO authenticated
  USING (public.is_active_company_member(company_id))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));

DROP POLICY IF EXISTS lead_contacts_member_rw ON public.lead_contacts;
CREATE POLICY lead_contacts_member_rw ON public.lead_contacts FOR ALL TO authenticated
  USING (public.is_active_company_member(company_id))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));

DROP POLICY IF EXISTS lead_assignments_select ON public.lead_assignments;
CREATE POLICY lead_assignments_select ON public.lead_assignments FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));
DROP POLICY IF EXISTS lead_assignments_insert ON public.lead_assignments;
CREATE POLICY lead_assignments_insert ON public.lead_assignments FOR INSERT TO authenticated
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS lead_followups_scoped ON public.lead_followups;
CREATE POLICY lead_followups_scoped ON public.lead_followups FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR assigned_to = auth.uid()
    OR created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND l.company_id = company_id AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by))
  )
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));

DROP POLICY IF EXISTS lead_interactions_select ON public.lead_interactions;
CREATE POLICY lead_interactions_select ON public.lead_interactions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR employee_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND l.company_id = company_id AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by))
  );
DROP POLICY IF EXISTS lead_interactions_insert ON public.lead_interactions;
CREATE POLICY lead_interactions_insert ON public.lead_interactions FOR INSERT TO authenticated
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor'));
DROP POLICY IF EXISTS lead_interactions_update ON public.lead_interactions;
CREATE POLICY lead_interactions_update ON public.lead_interactions FOR UPDATE TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR employee_id = auth.uid());

DROP POLICY IF EXISTS lead_stage_history_select ON public.lead_stage_history;
CREATE POLICY lead_stage_history_select ON public.lead_stage_history FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS lead_conversion_history_select ON public.lead_conversion_history;
CREATE POLICY lead_conversion_history_select ON public.lead_conversion_history FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS lead_import_jobs_rw ON public.lead_import_jobs;
CREATE POLICY lead_import_jobs_rw ON public.lead_import_jobs FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS lead_import_rows_rw ON public.lead_import_rows;
CREATE POLICY lead_import_rows_rw ON public.lead_import_rows FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

-- Teams, counsellors, work, demos, points, FAQs, admissions, costs, notifications
DROP POLICY IF EXISTS crm_team_members_select ON public.crm_team_members;
CREATE POLICY crm_team_members_select ON public.crm_team_members FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo' OR manager_user_id = auth.uid() OR member_user_id = auth.uid());
DROP POLICY IF EXISTS crm_team_members_ceo ON public.crm_team_members;
CREATE POLICY crm_team_members_ceo ON public.crm_team_members FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) = 'ceo') WITH CHECK (public.get_user_crm_role(company_id) = 'ceo');

DROP POLICY IF EXISTS lead_counsellors_scoped ON public.lead_counsellors;
CREATE POLICY lead_counsellors_scoped ON public.lead_counsellors FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR counsellor_user_id = auth.uid())
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS crm_work_assignments_scoped ON public.crm_work_assignments;
CREATE POLICY crm_work_assignments_scoped ON public.crm_work_assignments FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR EXISTS (SELECT 1 FROM public.crm_work_assignment_assignees a WHERE a.assignment_id = id AND a.assignee_user_id = auth.uid()))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS crm_work_assignees_scoped ON public.crm_work_assignment_assignees;
CREATE POLICY crm_work_assignees_scoped ON public.crm_work_assignment_assignees FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR assignee_user_id = auth.uid())
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR assignee_user_id = auth.uid());

DROP POLICY IF EXISTS crm_demos_scoped ON public.crm_demos;
CREATE POLICY crm_demos_scoped ON public.crm_demos FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR mentor_id = auth.uid() OR counsellor_id = auth.uid() OR created_by = auth.uid()
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager', 'academic_counsellor', 'demo_mentor')
  );

DROP POLICY IF EXISTS crm_demo_reports_scoped ON public.crm_demo_reports;
CREATE POLICY crm_demo_reports_scoped ON public.crm_demo_reports FOR ALL TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
    OR EXISTS (SELECT 1 FROM public.crm_demos d WHERE d.id = demo_id AND (d.mentor_id = auth.uid() OR d.counsellor_id = auth.uid()))
  )
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'demo_mentor'));

DROP POLICY IF EXISTS crm_demo_status_history_select ON public.crm_demo_status_history;
CREATE POLICY crm_demo_status_history_select ON public.crm_demo_status_history FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS crm_demo_report_history_select ON public.crm_demo_report_history;
CREATE POLICY crm_demo_report_history_select ON public.crm_demo_report_history FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS point_tx_select_scoped ON public.point_transactions;
CREATE POLICY point_tx_select_scoped ON public.point_transactions FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR mentor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.id = membership_id AND cm.company_id = company_id
        AND (cm.user_id = auth.uid() OR (public.get_user_crm_role(company_id) = 'marketing_manager' AND public.is_marketing_team_member(company_id, cm.user_id)))
    )
  );

DROP POLICY IF EXISTS crm_faqs_select_member ON public.crm_faqs;
CREATE POLICY crm_faqs_select_member ON public.crm_faqs FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR (public.is_active_company_member(company_id) AND is_active = true));
DROP POLICY IF EXISTS crm_faqs_manage ON public.crm_faqs;
CREATE POLICY crm_faqs_manage ON public.crm_faqs FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS crm_faq_questions_scoped ON public.crm_faq_questions;
CREATE POLICY crm_faq_questions_scoped ON public.crm_faq_questions FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR asked_by = auth.uid() OR (public.is_active_company_member(company_id) AND status IN ('Answered', 'Closed')))
  WITH CHECK (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS crm_packages_select ON public.crm_packages;
CREATE POLICY crm_packages_select ON public.crm_packages FOR SELECT TO authenticated USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS crm_packages_manage ON public.crm_packages;
CREATE POLICY crm_packages_manage ON public.crm_packages FOR ALL TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'))
  WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS crm_admission_records_select ON public.crm_admission_records;
CREATE POLICY crm_admission_records_select ON public.crm_admission_records FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR counsellor_id = auth.uid() OR confirmed_by = auth.uid());

DROP POLICY IF EXISTS crm_lead_cost_select ON public.crm_lead_acquisition_costs;
CREATE POLICY crm_lead_cost_select ON public.crm_lead_acquisition_costs FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));
DROP POLICY IF EXISTS crm_lead_cost_audit_select ON public.crm_lead_cost_audit_logs;
CREATE POLICY crm_lead_cost_audit_select ON public.crm_lead_cost_audit_logs FOR SELECT TO authenticated
  USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 8. Application RPCs & Automated Triggers (18 RPCs + Point/Demo Triggers)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_award_crm_points(
  p_company_id uuid, p_user_id uuid, p_rule_name text, p_points numeric, p_point_category text,
  p_idempotency_key text, p_reason text, p_lead_id uuid DEFAULT NULL, p_demo_id uuid DEFAULT NULL,
  p_student_id uuid DEFAULT NULL, p_mentor_id uuid DEFAULT NULL, p_admission_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_membership_id uuid; v_rule_id uuid; v_tx_id uuid;
BEGIN
  IF p_user_id IS NULL THEN RETURN NULL; END IF;
  SELECT id INTO v_membership_id FROM public.company_memberships WHERE company_id = p_company_id AND user_id = p_user_id AND status = 'active' LIMIT 1;
  IF v_membership_id IS NULL THEN RETURN NULL; END IF;
  SELECT id INTO v_rule_id FROM public.point_rules WHERE company_id = p_company_id AND lower(task_type) = lower(p_rule_name) AND is_active = true LIMIT 1;
  INSERT INTO public.point_transactions (
    company_id, membership_id, point_rule_id, idempotency_key, transaction_type, points, status, reason,
    created_by, approved_by, approved_at, demo_id, student_id, mentor_id, admission_id, lead_id, point_category
  ) VALUES (
    p_company_id, v_membership_id, v_rule_id, p_idempotency_key, 'Earned', p_points, 'Approved', p_reason,
    auth.uid(), auth.uid(), timezone('utc', now()), p_demo_id, p_student_id, p_mentor_id, p_admission_id, p_lead_id, p_point_category
  ) ON CONFLICT DO NOTHING RETURNING id INTO v_tx_id;
  RETURN v_tx_id;
END; $$;

CREATE OR REPLACE FUNCTION public.trg_award_counsellor_call_points_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NEW.interaction_type = 'Call' AND lower(trim(COALESCE(NEW.outcome, ''))) = 'connected' THEN
    PERFORM public.internal_award_crm_points(NEW.company_id, COALESCE(NEW.employee_id, auth.uid()), 'Counsellor: Connected Call', 1.00, 'Counsellor', 'call:' || NEW.id::text, 'Connected call logged', NEW.lead_id);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_award_counsellor_call_points ON public.lead_interactions;
CREATE TRIGGER trg_award_counsellor_call_points AFTER INSERT ON public.lead_interactions FOR EACH ROW EXECUTE FUNCTION public.trg_award_counsellor_call_points_fn();

CREATE OR REPLACE FUNCTION public.trg_award_counsellor_followup_points_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NEW.status = 'Completed' AND OLD.status IS DISTINCT FROM 'Completed' THEN
    PERFORM public.internal_award_crm_points(NEW.company_id, COALESCE(NEW.assigned_to, auth.uid()), 'Counsellor: Follow-up Completed', 2.00, 'Counsellor', 'followup:' || NEW.id::text, 'Completed lead follow-up', NEW.lead_id);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_award_counsellor_followup_points ON public.lead_followups;
CREATE TRIGGER trg_award_counsellor_followup_points AFTER UPDATE OF status ON public.lead_followups FOR EACH ROW EXECUTE FUNCTION public.trg_award_counsellor_followup_points_fn();

CREATE OR REPLACE FUNCTION public.log_crm_demo_status_change_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.crm_demo_status_history (company_id, demo_id, from_status, to_status, changed_by, changed_at, notes)
    VALUES (NEW.company_id, NEW.id, CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END, NEW.status, auth.uid(), timezone('utc', now()), COALESCE(NEW.notes, ''));
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_crm_demo_status_history ON public.crm_demos;
CREATE TRIGGER trg_crm_demo_status_history AFTER INSERT OR UPDATE OF status ON public.crm_demos FOR EACH ROW EXECUTE FUNCTION public.log_crm_demo_status_change_fn();

CREATE OR REPLACE FUNCTION public.log_crm_demo_report_history_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_next_ver integer;
BEGIN
  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_ver FROM public.crm_demo_report_history WHERE report_id = NEW.id;
  INSERT INTO public.crm_demo_report_history (company_id, report_id, demo_id, version_number, snapshot, edited_by, recorded_at)
  VALUES (NEW.company_id, NEW.id, NEW.demo_id, v_next_ver, to_jsonb(NEW), auth.uid(), timezone('utc', now()));
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_crm_demo_report_history ON public.crm_demo_reports;
CREATE TRIGGER trg_crm_demo_report_history AFTER INSERT OR UPDATE ON public.crm_demo_reports FOR EACH ROW EXECUTE FUNCTION public.log_crm_demo_report_history_fn();

CREATE OR REPLACE FUNCTION public.handle_demo_completed_counsellor_return_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_lead public.leads%ROWTYPE; v_demo_done_stage_id uuid; v_target_counsellor uuid;
BEGIN
  IF NEW.status IN ('Completed', 'Attended') AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT * INTO v_lead FROM public.leads WHERE id = NEW.lead_id AND company_id = NEW.company_id FOR UPDATE;
    IF FOUND THEN
      v_target_counsellor := COALESCE(v_lead.assigned_to, NEW.counsellor_id);
      SELECT id INTO v_demo_done_stage_id FROM public.pipeline_stages WHERE company_id = NEW.company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'demo completed' LIMIT 1;
      UPDATE public.leads SET assigned_to = v_target_counsellor, stage_id = CASE WHEN v_lead.status IN ('Converted', 'Lost') THEN v_lead.stage_id ELSE COALESCE(v_demo_done_stage_id, v_lead.stage_id) END WHERE id = v_lead.id AND company_id = NEW.company_id;
      IF v_target_counsellor IS NOT NULL THEN
        INSERT INTO public.notifications (company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route, idempotency_key)
        VALUES (NEW.company_id, v_target_counsellor, 'Demo Completed — Ready for Follow-up', 'Demo completed for ' || v_lead.lead_name || '. Continue admission follow-up.', 'demo_completed', 'CRM', 'lead', v_lead.id::text, '/crm/leads/' || v_lead.id::text, 'demo_completed:' || NEW.id::text) ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_demo_completed_return_to_counsellor ON public.crm_demos;
CREATE TRIGGER trg_demo_completed_return_to_counsellor AFTER UPDATE OF status ON public.crm_demos FOR EACH ROW EXECUTE FUNCTION public.handle_demo_completed_counsellor_return_fn();

CREATE OR REPLACE FUNCTION public.audit_crm_lead_cost_fn() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  INSERT INTO public.crm_lead_cost_audit_logs (company_id, cost_id, lead_id, action, old_values, new_values, changed_by, changed_at)
  VALUES (
    NEW.company_id, NEW.id, NEW.lead_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'Created' ELSE 'Updated' END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE jsonb_build_object('cost_amount', OLD.cost_amount, 'cost_category', OLD.cost_category, 'cost_description', OLD.cost_description, 'recorded_date', OLD.recorded_date) END,
    jsonb_build_object('cost_amount', NEW.cost_amount, 'cost_category', NEW.cost_category, 'cost_description', NEW.cost_description, 'recorded_date', NEW.recorded_date),
    COALESCE(auth.uid(), NEW.updated_by, NEW.recorded_by), timezone('utc', now())
  );
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_audit_crm_lead_cost ON public.crm_lead_acquisition_costs;
CREATE TRIGGER trg_audit_crm_lead_cost AFTER INSERT OR UPDATE ON public.crm_lead_acquisition_costs FOR EACH ROW EXECUTE FUNCTION public.audit_crm_lead_cost_fn();

-- Atomic lead source resolver
CREATE OR REPLACE FUNCTION public.resolve_or_create_lead_source(p_company_id uuid, p_source_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_clean text := regexp_replace(trim(COALESCE(p_source_name, '')), '\s+', ' ', 'g'); v_id uuid;
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF char_length(v_clean) = 0 THEN RAISE EXCEPTION 'Lead source name cannot be empty' USING ERRCODE = 'check_violation'; END IF;
  SELECT id INTO v_id FROM public.lead_sources WHERE company_id = p_company_id AND lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower(v_clean) LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.lead_sources (company_id, name, is_active) VALUES (p_company_id, v_clean, true) ON CONFLICT DO NOTHING RETURNING id INTO v_id;
    IF v_id IS NULL THEN SELECT id INTO v_id FROM public.lead_sources WHERE company_id = p_company_id AND lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower(v_clean) LIMIT 1; END IF;
  END IF;
  RETURN v_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.resolve_or_create_lead_source(uuid, text) TO authenticated;

-- Atomic lead creator
CREATE OR REPLACE FUNCTION public.create_waytone_lead_atomic(
  p_company_id uuid, p_parent_name text DEFAULT '', p_primary_phone text DEFAULT '', p_whatsapp_number text DEFAULT NULL,
  p_email text DEFAULT NULL, p_address text DEFAULT NULL, p_place text DEFAULT NULL, p_student_name text DEFAULT NULL,
  p_grade_class text DEFAULT '', p_age integer DEFAULT NULL, p_gender text DEFAULT NULL, p_course_interested text DEFAULT '',
  p_source_id uuid DEFAULT NULL, p_pipeline_id uuid DEFAULT NULL, p_stage_id uuid DEFAULT NULL, p_assigned_to uuid DEFAULT NULL,
  p_priority text DEFAULT 'Medium', p_enquiry_date date DEFAULT CURRENT_DATE, p_next_followup_date date DEFAULT NULL,
  p_next_followup_time text DEFAULT NULL, p_notes text DEFAULT ''
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE
  v_norm_phone text := public.normalize_phone(p_primary_phone);
  v_clean_phone text := NULLIF(trim(COALESCE(p_primary_phone, '')), '');
  v_contact_label text; v_student_label text := NULLIF(trim(COALESCE(p_student_name, '')), '');
  v_contact_id uuid; v_student_id uuid; v_pipeline_id uuid := p_pipeline_id; v_stage_id uuid := p_stage_id; v_lead_id uuid; v_lead_display text;
BEGIN
  IF NOT public.has_company_permission(p_company_id, 'crm', 'leads', 'Create') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF v_clean_phone IS NULL OR v_norm_phone IS NULL THEN RAISE EXCEPTION 'Phone number is required' USING ERRCODE = 'check_violation'; END IF;
  v_contact_label := COALESCE(NULLIF(trim(COALESCE(p_parent_name, '')), ''), v_clean_phone);
  IF v_stage_id IS NOT NULL AND v_pipeline_id IS NULL THEN SELECT pipeline_id INTO v_pipeline_id FROM public.pipeline_stages WHERE id = v_stage_id AND company_id = p_company_id LIMIT 1; END IF;
  IF v_pipeline_id IS NULL THEN SELECT id INTO v_pipeline_id FROM public.pipelines WHERE company_id = p_company_id AND is_default = true AND is_active = true LIMIT 1; END IF;
  IF v_stage_id IS NULL AND v_pipeline_id IS NOT NULL THEN SELECT id INTO v_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_pipeline_id ORDER BY sort_order ASC LIMIT 1; END IF;
  SELECT id INTO v_contact_id FROM public.contacts WHERE company_id = p_company_id AND normalized_phone = v_norm_phone AND lower(trim(contact_name)) = lower(trim(v_contact_label)) LIMIT 1;
  IF v_contact_id IS NULL THEN
    INSERT INTO public.contacts (company_id, contact_name, phone, whatsapp_number, email, contact_type, address, place)
    VALUES (p_company_id, v_contact_label, v_clean_phone, NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''), NULLIF(lower(trim(COALESCE(p_email, ''))), ''), 'Parent', NULLIF(trim(COALESCE(p_address, '')), ''), NULLIF(trim(COALESCE(p_place, '')), ''))
    RETURNING id INTO v_contact_id;
  END IF;
  IF v_student_label IS NOT NULL THEN
    INSERT INTO public.students (company_id, contact_id, student_name, grade_class, age, gender, status, created_by)
    VALUES (p_company_id, v_contact_id, v_student_label, COALESCE(trim(p_grade_class), ''), p_age, NULLIF(trim(COALESCE(p_gender, '')), ''), 'Enquiry', auth.uid())
    RETURNING id INTO v_student_id;
  END IF;
  v_lead_display := CASE WHEN v_student_label IS NOT NULL AND NULLIF(trim(COALESCE(p_parent_name, '')), '') IS NOT NULL THEN v_student_label || ' (' || trim(p_parent_name) || ')' WHEN v_student_label IS NOT NULL THEN v_student_label ELSE v_contact_label END;
  INSERT INTO public.leads (company_id, lead_name, contact_id, student_id, email, phone, source_id, pipeline_id, stage_id, assigned_to, priority, status, course_interested, enquiry_date, next_followup_date, next_followup_time, notes, created_by)
  VALUES (p_company_id, v_lead_display, v_contact_id, v_student_id, NULLIF(lower(trim(COALESCE(p_email, ''))), ''), v_clean_phone, p_source_id, v_pipeline_id, v_stage_id, p_assigned_to, p_priority, 'Open', COALESCE(trim(p_course_interested), ''), COALESCE(p_enquiry_date, CURRENT_DATE), p_next_followup_date, NULLIF(trim(COALESCE(p_next_followup_time, '')), ''), COALESCE(p_notes, ''), auth.uid())
  RETURNING id INTO v_lead_id;
  INSERT INTO public.lead_contacts (company_id, lead_id, contact_id, relationship_type) VALUES (p_company_id, v_lead_id, v_contact_id, 'Parent') ON CONFLICT DO NOTHING;
  IF p_assigned_to IS NOT NULL THEN
    INSERT INTO public.lead_assignments (company_id, lead_id, assigned_to, assigned_by, assignment_type, reason) VALUES (p_company_id, v_lead_id, p_assigned_to, auth.uid(), 'Manual', 'Initial enquiry intake assignment');
  END IF;
  IF p_next_followup_date IS NOT NULL THEN
    DECLARE
      v_followup_ts timestamptz;
    BEGIN
      BEGIN
        v_followup_ts := (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00') || '+05:30')::timestamptz;
      EXCEPTION WHEN others THEN
        v_followup_ts := (p_next_followup_date::text || ' 10:00:00+05:30')::timestamptz;
      END;
      INSERT INTO public.lead_followups (company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time, followup_type, status, notes, created_by)
      VALUES (p_company_id, v_lead_id, p_assigned_to, v_followup_ts, p_next_followup_date, NULLIF(trim(COALESCE(p_next_followup_time, '')), ''), 'Call', 'Scheduled', COALESCE(p_notes, ''), auth.uid());
    END;
  END IF;
  RETURN v_lead_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.create_waytone_lead_atomic(uuid, text, text, text, text, text, text, text, text, integer, text, text, uuid, uuid, uuid, uuid, text, date, date, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.move_lead_pipeline_stage(p_company_id uuid, p_lead_id uuid, p_to_stage_id uuid, p_reason text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_lead public.leads%ROWTYPE; v_to_stage public.pipeline_stages%ROWTYPE; v_conversion_id uuid; v_demo public.crm_demos%ROWTYPE; v_caller_role text := public.get_user_crm_role(p_company_id);
BEGIN
  IF v_caller_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  IF v_caller_role = 'academic_counsellor' AND NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN RAISE EXCEPTION 'Unauthorized lead stage edit' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_to_stage FROM public.pipeline_stages WHERE id = p_to_stage_id AND company_id = p_company_id AND pipeline_id = v_lead.pipeline_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid target stage' USING ERRCODE = 'check_violation'; END IF;

  IF v_to_stage.is_won_stage THEN
    IF v_lead.student_id IS NOT NULL THEN UPDATE public.students SET status = 'Admitted' WHERE id = v_lead.student_id AND company_id = p_company_id; END IF;
    INSERT INTO public.lead_conversion_history (company_id, lead_id, target_type, preserved_snapshot, converted_by, notes)
    VALUES (p_company_id, p_lead_id, 'StudentAdmission', to_jsonb(v_lead), auth.uid(), COALESCE(p_reason, ''))
    ON CONFLICT (lead_id, target_type) DO NOTHING RETURNING id INTO v_conversion_id;
    IF v_conversion_id IS NULL THEN SELECT id INTO v_conversion_id FROM public.lead_conversion_history WHERE lead_id = p_lead_id AND target_type = 'StudentAdmission' LIMIT 1; END IF;
  END IF;

  IF v_lead.stage_id IS DISTINCT FROM p_to_stage_id THEN
    PERFORM set_config('app.stage_reason', COALESCE(NULLIF(trim(p_reason), ''), 'Stage updated'), true);
    UPDATE public.leads SET stage_id = p_to_stage_id, status = CASE WHEN v_to_stage.is_won_stage THEN 'Converted' WHEN v_to_stage.is_lost_stage THEN 'Lost' ELSE 'Open' END WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;

  IF v_to_stage.is_won_stage THEN
    SELECT * INTO v_demo FROM public.crm_demos WHERE company_id = p_company_id AND lead_id = p_lead_id AND status IN ('Attended', 'Completed') ORDER BY scheduled_date DESC, updated_at DESC LIMIT 1;
    IF FOUND AND v_demo.mentor_id IS NOT NULL THEN
      PERFORM public.internal_award_crm_points(p_company_id, v_demo.mentor_id, 'Demo Mentor: Admission Conversion', 10.00, 'DemoMentor', 'demo_mentor_conv:' || v_demo.id::text, 'Demo Mentor conversion bonus (10 pts)', p_lead_id, v_demo.id, COALESCE(v_demo.student_id, v_lead.student_id), v_demo.mentor_id, v_conversion_id);
    END IF;
  END IF;
END; $$;
GRANT EXECUTE ON FUNCTION public.move_lead_pipeline_stage(uuid, uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.assign_lead_counsellors(p_company_id uuid, p_lead_id uuid, p_primary_user_id uuid, p_supporting_user_ids uuid[] DEFAULT ARRAY[]::uuid[], p_reason text DEFAULT 'Lead assignment updated')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role text := public.get_user_crm_role(p_company_id); v_lead public.leads%ROWTYPE; v_uid uuid;
BEGIN
  IF v_role NOT IN ('ceo', 'marketing_manager') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  UPDATE public.leads SET assigned_to = p_primary_user_id WHERE id = p_lead_id AND company_id = p_company_id;
  UPDATE public.lead_counsellors SET is_active = false WHERE company_id = p_company_id AND lead_id = p_lead_id;
  IF p_primary_user_id IS NOT NULL THEN
    INSERT INTO public.lead_counsellors (company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at)
    VALUES (p_company_id, p_lead_id, p_primary_user_id, 'Primary', auth.uid(), true, timezone('utc', now()))
    ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE SET assignment_role = 'Primary', assigned_by = auth.uid(), is_active = true, assigned_at = timezone('utc', now());
    INSERT INTO public.lead_assignments (company_id, lead_id, assigned_to, assigned_by, assignment_type, reason)
    VALUES (p_company_id, p_lead_id, p_primary_user_id, auth.uid(), CASE WHEN v_lead.assigned_to IS NULL THEN 'Manual' ELSE 'Reassignment' END, COALESCE(NULLIF(trim(p_reason), ''), 'Primary counsellor assigned'));
  END IF;
  IF p_supporting_user_ids IS NOT NULL THEN
    FOREACH v_uid IN ARRAY p_supporting_user_ids LOOP
      IF v_uid IS NULL OR v_uid = p_primary_user_id THEN CONTINUE; END IF;
      INSERT INTO public.lead_counsellors (company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at)
      VALUES (p_company_id, p_lead_id, v_uid, 'Supporting', auth.uid(), true, timezone('utc', now()))
      ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE SET assignment_role = 'Supporting', assigned_by = auth.uid(), is_active = true, assigned_at = timezone('utc', now());
    END LOOP;
  END IF;
END; $$;
GRANT EXECUTE ON FUNCTION public.assign_lead_counsellors(uuid, uuid, uuid, uuid[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_crm_leaderboard(p_company_id uuid)
RETURNS TABLE (membership_id uuid, user_id uuid, full_name text, role_name text, counsellor_points numeric, demo_mentor_points numeric, total_points numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  SELECT cm.id, cm.user_id, COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Staff Member'), COALESCE(r.name, 'Staff'),
    COALESCE(SUM(CASE WHEN pt.point_category = 'Counsellor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN pt.point_category = 'DemoMentor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0)
  FROM public.company_memberships cm
  LEFT JOIN public.user_profiles up ON up.id = cm.user_id
  LEFT JOIN public.roles r ON r.id = cm.role_id
  LEFT JOIN public.point_transactions pt ON pt.company_id = cm.company_id AND pt.membership_id = cm.id
  WHERE cm.company_id = p_company_id AND cm.status = 'active'
  GROUP BY cm.id, cm.user_id, up.full_name, up.email, cm.designation, r.name ORDER BY total_points DESC;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_crm_leaderboard(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_demo_mentor_assigned_demos(p_company_id uuid)
RETURNS TABLE (demo_id uuid, lead_id uuid, student_id uuid, mentor_id uuid, counsellor_id uuid, student_name text, parent_name text, primary_phone text, course_interested text, assigned_date date, scheduled_date date, scheduled_time text, status text, admission_status text, notes text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role text := public.get_user_crm_role(p_company_id);
BEGIN
  IF v_role IS NULL THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  SELECT d.id, d.lead_id, d.student_id, d.mentor_id, d.counsellor_id, COALESCE(s.student_name, l.lead_name), COALESCE(c.contact_name, ''), COALESCE(c.phone, l.phone, ''), l.course_interested, d.created_at::date, d.scheduled_date, d.scheduled_time, d.status,
    CASE WHEN l.status = 'Converted' THEN 'Confirmed' WHEN l.status = 'Lost' THEN 'Lost' ELSE 'Pending' END, d.notes
  FROM public.crm_demos d JOIN public.leads l ON l.id = d.lead_id AND l.company_id = d.company_id
  LEFT JOIN public.students s ON s.id = COALESCE(d.student_id, l.student_id) AND s.company_id = d.company_id
  LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = d.company_id
  WHERE d.company_id = p_company_id AND (v_role = 'ceo' OR (v_role = 'marketing_manager' AND (d.created_by = auth.uid() OR (d.counsellor_id IS NOT NULL AND public.is_marketing_team_member(p_company_id, d.counsellor_id)))) OR (v_role = 'academic_counsellor' AND d.counsellor_id = auth.uid()) OR (v_role = 'demo_mentor' AND d.mentor_id = auth.uid()))
  ORDER BY d.scheduled_date ASC, d.created_at DESC;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_demo_mentor_assigned_demos(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_demo_mentor_leaderboard(p_company_id uuid, p_period text DEFAULT 'all_time')
RETURNS TABLE (rank_position bigint, user_id uuid, mentor_name text, completed_demos bigint, admissions_won bigint, total_points numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_since timestamptz := NULL;
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_period = 'weekly' THEN v_since := timezone('utc', now()) - interval '7 days';
  ELSIF p_period = 'monthly' THEN v_since := timezone('utc', now()) - interval '30 days'; END IF;
  RETURN QUERY
  WITH mentor_users AS (
    SELECT cm.user_id, COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Demo Mentor') AS m_name
    FROM public.company_memberships cm JOIN public.roles r ON r.id = cm.role_id LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    WHERE cm.company_id = p_company_id AND cm.status = 'active' AND lower(r.name) = 'demo mentor'
  ),
  demo_counts AS (
    SELECT d.mentor_id, COUNT(*) FILTER (WHERE d.status IN ('Completed', 'Attended')) AS completed_cnt
    FROM public.crm_demos d WHERE d.company_id = p_company_id AND (v_since IS NULL OR d.scheduled_date >= v_since::date) GROUP BY d.mentor_id
  ),
  point_stats AS (
    SELECT pt.mentor_id, COUNT(*) FILTER (WHERE pt.transaction_type = 'Earned' AND pt.status = 'Approved') AS won_cnt, COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS net_pts
    FROM public.point_transactions pt WHERE pt.company_id = p_company_id AND pt.point_category = 'DemoMentor' AND pt.mentor_id IS NOT NULL AND (v_since IS NULL OR pt.created_at >= v_since) GROUP BY pt.mentor_id
  ),
  ranked AS (
    SELECT mu.user_id, mu.m_name AS mentor_name, COALESCE(dc.completed_cnt, 0) AS completed_demos, COALESCE(ps.won_cnt, 0) AS admissions_won, COALESCE(ps.net_pts, 0) AS total_points
    FROM mentor_users mu LEFT JOIN demo_counts dc ON dc.mentor_id = mu.user_id LEFT JOIN point_stats ps ON ps.mentor_id = mu.user_id
  )
  SELECT RANK() OVER (ORDER BY ranked.total_points DESC, ranked.admissions_won DESC, ranked.completed_demos DESC), ranked.user_id, ranked.mentor_name, ranked.completed_demos, ranked.admissions_won, ranked.total_points FROM ranked;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_demo_mentor_leaderboard(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_available_unassigned_leads(p_company_id uuid, p_limit integer DEFAULT 100)
RETURNS TABLE (lead_id uuid, lead_name text, parent_name text, phone text, student_name text, grade_class text, course_interested text, source_name text, stage_name text, priority text, notes text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF public.get_user_crm_role(p_company_id) NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  SELECT l.id, l.lead_name, COALESCE(c.contact_name, l.lead_name), COALESCE(l.phone, c.phone, ''), COALESCE(s.student_name, l.lead_name), COALESCE(s.grade_class, ''), COALESCE(l.course_interested, ''), COALESCE(ls.name, 'Direct'), COALESCE(ps.name, 'New Enquiry'), l.priority, COALESCE(l.notes, ''), l.created_at
  FROM public.leads l LEFT JOIN public.contacts c ON c.id = l.contact_id AND c.company_id = l.company_id LEFT JOIN public.students s ON s.id = l.student_id AND s.company_id = l.company_id LEFT JOIN public.lead_sources ls ON ls.id = l.source_id AND ls.company_id = l.company_id LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
  WHERE l.company_id = p_company_id AND l.assigned_to IS NULL AND l.status NOT IN ('Converted', 'Lost', 'Archived') AND COALESCE(ps.is_won_stage, false) = false AND COALESCE(ps.is_lost_stage, false) = false
  ORDER BY l.created_at ASC, l.id ASC LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
END; $$;
GRANT EXECUTE ON FUNCTION public.get_available_unassigned_leads(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.grab_next_unassigned_leads(p_company_id uuid, p_limit integer DEFAULT 10)
RETURNS TABLE (assigned_lead_id uuid, lead_name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role text := public.get_user_crm_role(p_company_id); v_uid uuid := auth.uid(); v_row record; v_batch_size integer := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 10);
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  FOR v_row IN
    SELECT l.id, l.lead_name FROM public.leads l LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id
    WHERE l.company_id = p_company_id AND l.assigned_to IS NULL AND l.status NOT IN ('Converted', 'Lost', 'Archived') AND COALESCE(ps.is_won_stage, false) = false AND COALESCE(ps.is_lost_stage, false) = false
    ORDER BY l.created_at ASC, l.id ASC FOR UPDATE OF l SKIP LOCKED LIMIT v_batch_size
  LOOP
    UPDATE public.leads SET assigned_to = v_uid, updated_at = timezone('utc', now()) WHERE id = v_row.id AND company_id = p_company_id;
    INSERT INTO public.lead_counsellors (company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at) VALUES (p_company_id, v_row.id, v_uid, 'Primary', v_uid, true, timezone('utc', now()))
    ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE SET assignment_role = 'Primary', assigned_by = v_uid, is_active = true, assigned_at = timezone('utc', now());
    INSERT INTO public.lead_assignments (company_id, lead_id, assigned_to, assigned_by, assignment_type, reason) VALUES (p_company_id, v_row.id, v_uid, v_uid, 'Auto Rule', 'Counsellor FIFO Grab Next 10');
    assigned_lead_id := v_row.id; lead_name := v_row.lead_name; RETURN NEXT;
  END LOOP;
END; $$;
GRANT EXECUTE ON FUNCTION public.grab_next_unassigned_leads(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.self_assign_available_lead(p_company_id uuid, p_lead_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role text := public.get_user_crm_role(p_company_id); v_uid uuid := auth.uid(); v_lead public.leads%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  IF v_lead.assigned_to IS NOT NULL THEN RAISE EXCEPTION 'Lead already assigned' USING ERRCODE = 'unique_violation'; END IF;
  UPDATE public.leads SET assigned_to = v_uid, updated_at = timezone('utc', now()) WHERE id = p_lead_id AND company_id = p_company_id;
  INSERT INTO public.lead_counsellors (company_id, lead_id, counsellor_user_id, assignment_role, assigned_by, is_active, assigned_at) VALUES (p_company_id, p_lead_id, v_uid, 'Primary', v_uid, true, timezone('utc', now())) ON CONFLICT (company_id, lead_id, counsellor_user_id) DO UPDATE SET is_active = true, assigned_at = timezone('utc', now());
  INSERT INTO public.lead_assignments (company_id, lead_id, assigned_to, assigned_by, assignment_type, reason) VALUES (p_company_id, p_lead_id, v_uid, v_uid, 'Manual', 'Counsellor self-assigned available lead');
END; $$;
GRANT EXECUTE ON FUNCTION public.self_assign_available_lead(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_counsellor_call_report(
  p_company_id uuid, p_lead_id uuid, p_call_result text, p_parent_response text DEFAULT '', p_student_requirement text DEFAULT '',
  p_course_discussed text DEFAULT '', p_notes text DEFAULT '', p_followup_required boolean DEFAULT false, p_next_followup_date date DEFAULT NULL, p_next_followup_time text DEFAULT ''
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_lead public.leads%ROWTYPE; v_interaction_id uuid; v_next_stage_id uuid; v_followup_ts timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF char_length(trim(COALESCE(p_notes, ''))) = 0 THEN RAISE EXCEPTION 'Call note is required before finishing this call.' USING ERRCODE = 'check_violation'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  INSERT INTO public.lead_interactions (company_id, lead_id, employee_id, interaction_type, outcome, notes, parent_response, student_requirement, course_discussed, followup_required, scheduled_followup_date, scheduled_followup_time)
  VALUES (p_company_id, p_lead_id, v_uid, 'Call', trim(p_call_result), trim(p_notes), COALESCE(p_parent_response, ''), COALESCE(p_student_requirement, ''), COALESCE(p_course_discussed, ''), COALESCE(p_followup_required, false), p_next_followup_date, COALESCE(p_next_followup_time, ''))
  RETURNING id INTO v_interaction_id;
  UPDATE public.leads SET last_contacted_at = timezone('utc', now()), notes = trim(p_notes), course_interested = CASE WHEN char_length(trim(COALESCE(p_course_discussed, ''))) > 0 THEN trim(p_course_discussed) ELSE course_interested END, next_followup_date = CASE WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN p_next_followup_date ELSE next_followup_date END, next_followup_time = CASE WHEN p_followup_required AND p_next_followup_date IS NOT NULL THEN COALESCE(p_next_followup_time, '') ELSE next_followup_time END WHERE id = p_lead_id AND company_id = p_company_id;
  IF p_followup_required AND p_next_followup_date IS NOT NULL THEN
    BEGIN
      v_followup_ts := (p_next_followup_date::text || ' ' || COALESCE(NULLIF(trim(p_next_followup_time), ''), '10:00') || '+05:30')::timestamptz;
    EXCEPTION WHEN others THEN
      v_followup_ts := (p_next_followup_date::text || ' 10:00:00+05:30')::timestamptz;
    END;
    INSERT INTO public.lead_followups (company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time, followup_type, status, notes, created_by)
    VALUES (p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid), v_followup_ts, p_next_followup_date, COALESCE(p_next_followup_time, ''), 'Call', 'Scheduled', trim(p_notes), v_uid);
  END IF;
  IF lower(trim(p_call_result)) = 'interested' THEN
    SELECT id INTO v_next_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) = 'interested' LIMIT 1;
  ELSIF lower(trim(p_call_result)) = 'connected' THEN
    SELECT ps.id INTO v_next_stage_id FROM public.pipeline_stages ps JOIN public.pipeline_stages curr ON curr.id = v_lead.stage_id WHERE ps.company_id = p_company_id AND ps.pipeline_id = v_lead.pipeline_id AND lower(curr.name) = 'new enquiry' AND lower(ps.name) = 'contacted' LIMIT 1;
  END IF;
  IF v_next_stage_id IS NOT NULL AND v_next_stage_id IS DISTINCT FROM v_lead.stage_id THEN
    PERFORM set_config('app.stage_reason', 'Stage advanced after call report', true);
    UPDATE public.leads SET stage_id = v_next_stage_id WHERE id = p_lead_id AND company_id = p_company_id;
    PERFORM set_config('app.stage_reason', '', true);
  END IF;
  RETURN v_interaction_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.submit_counsellor_call_report(uuid, uuid, text, text, text, text, text, boolean, date, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.schedule_counsellor_demo_booking(
  p_company_id uuid, p_lead_id uuid, p_student_name text, p_parent_name text, p_scheduled_date date, p_scheduled_time text,
  p_preferred_time_slot text, p_mentor_id uuid, p_priority text DEFAULT 'NORMAL', p_notes text DEFAULT ''
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_lead public.leads%ROWTYPE; v_demo_id uuid; v_demo_stage_id uuid; v_counsellor_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  v_counsellor_id := COALESCE(v_lead.assigned_to, v_uid);
  INSERT INTO public.crm_demos (company_id, lead_id, student_id, mentor_id, counsellor_id, scheduled_date, scheduled_time, preferred_time_slot, priority, status, notes, created_by)
  VALUES (p_company_id, p_lead_id, v_lead.student_id, p_mentor_id, v_counsellor_id, p_scheduled_date, COALESCE(p_scheduled_time, ''), COALESCE(p_preferred_time_slot, ''), COALESCE(NULLIF(trim(p_priority), ''), 'NORMAL'), 'Scheduled', COALESCE(p_notes, ''), v_uid) RETURNING id INTO v_demo_id;
  SELECT id INTO v_demo_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND lower(name) IN ('demo booked', 'demo scheduled') LIMIT 1;
  PERFORM set_config('app.stage_reason', 'Demo scheduled for lead', true);
  UPDATE public.leads SET assigned_to = v_counsellor_id, priority = COALESCE(NULLIF(trim(p_priority), ''), priority), stage_id = COALESCE(v_demo_stage_id, stage_id) WHERE id = p_lead_id AND company_id = p_company_id;
  PERFORM set_config('app.stage_reason', '', true);
  INSERT INTO public.notifications (company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route)
  VALUES (p_company_id, p_mentor_id, 'New Demo Assigned', 'Demo scheduled for ' || COALESCE(NULLIF(trim(p_student_name), ''), v_lead.lead_name) || ' on ' || p_scheduled_date::text, 'demo_assigned', 'CRM', 'crm_demo', v_demo_id::text, '/dashboard/mentor') ON CONFLICT DO NOTHING;
  RETURN v_demo_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.schedule_counsellor_demo_booking(uuid, uuid, text, text, date, text, text, uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_counsellor_admission(
  p_company_id uuid, p_lead_id uuid, p_student_name text, p_parent_name text, p_package_id uuid, p_package_name text,
  p_package_amount numeric, p_paid_amount numeric, p_payment_date date, p_payment_mode text,
  p_transaction_reference text DEFAULT '', p_admission_notes text DEFAULT '',
  p_cost_amount numeric DEFAULT NULL, p_cost_category text DEFAULT '', p_cost_description text DEFAULT '', p_cost_recorded_date date DEFAULT CURRENT_DATE
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_lead public.leads%ROWTYPE; v_won_stage_id uuid; v_admission_id uuid;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found'; END IF;
  IF v_lead.status = 'Converted' THEN RAISE EXCEPTION 'Already converted' USING ERRCODE = 'unique_violation'; END IF;
  SELECT id INTO v_won_stage_id FROM public.pipeline_stages WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND is_won_stage = true LIMIT 1;
  INSERT INTO public.crm_admission_records (company_id, lead_id, counsellor_id, student_name, parent_name, package_id, package_name, package_amount, paid_amount, payment_date, payment_mode, transaction_reference, admission_notes, confirmed_by)
  VALUES (p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid), trim(p_student_name), COALESCE(trim(p_parent_name), ''), p_package_id, trim(p_package_name), p_package_amount, p_paid_amount, COALESCE(p_payment_date, CURRENT_DATE), p_payment_mode, COALESCE(trim(p_transaction_reference), ''), COALESCE(trim(p_admission_notes), ''), v_uid) RETURNING id INTO v_admission_id;
  PERFORM public.move_lead_pipeline_stage(p_company_id, p_lead_id, v_won_stage_id, 'Admission confirmed');
  IF p_cost_amount IS NOT NULL THEN
    INSERT INTO public.crm_lead_acquisition_costs (company_id, lead_id, cost_amount, cost_category, cost_description, recorded_date, recorded_by, updated_by)
    VALUES (p_company_id, p_lead_id, p_cost_amount, COALESCE(trim(p_cost_category), ''), COALESCE(trim(p_cost_description), ''), COALESCE(p_cost_recorded_date, CURRENT_DATE), v_uid, v_uid) ON CONFLICT DO NOTHING;
  END IF;
  RETURN v_admission_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.confirm_counsellor_admission(uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text, numeric, text, text, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_admission_lead_cost(
  p_company_id uuid, p_lead_id uuid, p_cost_amount numeric, p_cost_category text DEFAULT '', p_cost_description text DEFAULT '', p_recorded_date date DEFAULT CURRENT_DATE
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_lead public.leads%ROWTYPE; v_existing uuid; v_cost_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id;
  IF NOT FOUND OR v_lead.status <> 'Converted' THEN RAISE EXCEPTION 'Cost can only be recorded after Admission Won' USING ERRCODE = 'check_violation'; END IF;
  SELECT id INTO v_existing FROM public.crm_lead_acquisition_costs WHERE company_id = p_company_id AND lead_id = p_lead_id;
  IF v_existing IS NULL THEN
    INSERT INTO public.crm_lead_acquisition_costs (company_id, lead_id, cost_amount, cost_category, cost_description, recorded_date, recorded_by, updated_by)
    VALUES (p_company_id, p_lead_id, p_cost_amount, COALESCE(trim(p_cost_category), ''), COALESCE(trim(p_cost_description), ''), COALESCE(p_recorded_date, CURRENT_DATE), v_uid, v_uid) RETURNING id INTO v_cost_id;
  ELSE
    IF v_role NOT IN ('ceo', 'marketing_manager') THEN RAISE EXCEPTION 'Only CEO or Marketing Head can edit cost records' USING ERRCODE = 'insufficient_privilege'; END IF;
    UPDATE public.crm_lead_acquisition_costs SET cost_amount = p_cost_amount, cost_category = COALESCE(trim(p_cost_category), ''), cost_description = COALESCE(trim(p_cost_description), ''), recorded_date = COALESCE(p_recorded_date, recorded_date), updated_by = v_uid WHERE id = v_existing RETURNING id INTO v_cost_id;
  END IF;
  RETURN v_cost_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.upsert_admission_lead_cost(uuid, uuid, numeric, text, text, date) TO authenticated;

-- Admin staff provisioning & audit RPCs (called securely by crm-admin-users Edge Function)
CREATE OR REPLACE FUNCTION public.admin_provision_waytone_staff_profile(
  p_company_id uuid, p_user_id uuid, p_actor_id uuid, p_full_name text, p_email text, p_phone text,
  p_role_name text, p_team_name text DEFAULT '', p_reporting_manager_id uuid DEFAULT NULL, p_status text DEFAULT 'active'
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role_id uuid; v_membership_id uuid; v_clean_status text; v_manager_id uuid; v_clean_team text;
BEGIN
  v_clean_status := CASE WHEN lower(trim(COALESCE(p_status, 'active'))) = 'inactive' THEN 'inactive' ELSE 'active' END;
  v_clean_team := trim(COALESCE(p_team_name, ''));
  v_manager_id := CASE WHEN p_reporting_manager_id = p_user_id THEN NULL ELSE p_reporting_manager_id END;
  SELECT id INTO v_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = lower(trim(p_role_name)) LIMIT 1;
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Role "%" does not exist.', p_role_name; END IF;
  INSERT INTO public.user_profiles (id, full_name, email, phone, alternate_phone, account_status)
  VALUES (p_user_id, trim(p_full_name), lower(trim(p_email)), NULLIF(trim(COALESCE(p_phone, '')), ''), NULLIF(trim(COALESCE(p_phone, '')), ''), v_clean_status)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email, phone = EXCLUDED.phone, alternate_phone = EXCLUDED.alternate_phone, account_status = EXCLUDED.account_status, updated_at = timezone('utc', now());
  INSERT INTO public.company_memberships (company_id, user_id, role_id, designation, team_name, reporting_manager_id, status)
  VALUES (p_company_id, p_user_id, v_role_id, trim(p_role_name), v_clean_team, v_manager_id, v_clean_status)
  ON CONFLICT (company_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id, designation = EXCLUDED.designation, team_name = EXCLUDED.team_name, reporting_manager_id = EXCLUDED.reporting_manager_id, status = EXCLUDED.status, updated_at = timezone('utc', now())
  RETURNING id INTO v_membership_id;
  UPDATE public.crm_team_members SET is_active = false WHERE company_id = p_company_id AND member_user_id = p_user_id;
  IF v_manager_id IS NOT NULL AND v_clean_status = 'active' THEN
    INSERT INTO public.crm_team_members (company_id, manager_user_id, member_user_id, is_active, assigned_by) VALUES (p_company_id, v_manager_id, p_user_id, true, p_actor_id)
    ON CONFLICT (company_id, manager_user_id, member_user_id) DO UPDATE SET is_active = true, assigned_by = EXCLUDED.assigned_by;
  END IF;
  INSERT INTO public.audit_logs (company_id, user_id, action, module, record_type, record_id, new_values)
  VALUES (p_company_id, p_actor_id, 'staff_created', 'auth_users', 'staff_account', p_user_id, jsonb_build_object('full_name', trim(p_full_name), 'email', lower(trim(p_email)), 'role_name', trim(p_role_name), 'team_name', v_clean_team, 'status', v_clean_status));
  RETURN v_membership_id;
END; $$;
REVOKE ALL ON FUNCTION public.admin_provision_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_provision_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, text, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_update_waytone_staff_profile(
  p_company_id uuid, p_user_id uuid, p_actor_id uuid, p_full_name text DEFAULT NULL, p_phone text DEFAULT NULL,
  p_role_name text DEFAULT NULL, p_team_name text DEFAULT NULL, p_reporting_manager_id uuid DEFAULT NULL, p_clear_manager boolean DEFAULT false, p_status text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_role_id uuid; v_prev_status text; v_next_status text; v_next_manager uuid; v_prev_manager uuid; v_prev_team text; v_prev_role text;
BEGIN
  SELECT cm.status, cm.reporting_manager_id, cm.team_name, r.name INTO v_prev_status, v_prev_manager, v_prev_team, v_prev_role
  FROM public.company_memberships cm LEFT JOIN public.roles r ON r.id = cm.role_id WHERE cm.company_id = p_company_id AND cm.user_id = p_user_id LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Staff membership record not found.'; END IF;
  v_next_status := CASE WHEN p_status IS NULL THEN v_prev_status WHEN lower(trim(p_status)) = 'inactive' THEN 'inactive' ELSE 'active' END;
  IF p_role_name IS NOT NULL THEN SELECT id INTO v_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = lower(trim(p_role_name)) LIMIT 1; END IF;
  v_next_manager := CASE WHEN p_clear_manager THEN NULL WHEN p_reporting_manager_id IS NOT NULL THEN CASE WHEN p_reporting_manager_id = p_user_id THEN NULL ELSE p_reporting_manager_id END ELSE v_prev_manager END;
  UPDATE public.user_profiles SET full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name), phone = CASE WHEN p_phone IS NOT NULL THEN NULLIF(trim(p_phone), '') ELSE phone END, alternate_phone = CASE WHEN p_phone IS NOT NULL THEN NULLIF(trim(p_phone), '') ELSE alternate_phone END, account_status = v_next_status WHERE id = p_user_id;
  UPDATE public.company_memberships SET role_id = COALESCE(v_role_id, role_id), designation = COALESCE(NULLIF(trim(p_role_name), ''), designation), team_name = CASE WHEN p_team_name IS NOT NULL THEN trim(p_team_name) ELSE team_name END, reporting_manager_id = v_next_manager, status = v_next_status WHERE company_id = p_company_id AND user_id = p_user_id;
  IF p_clear_manager OR p_reporting_manager_id IS NOT NULL OR p_status IS NOT NULL THEN
    UPDATE public.crm_team_members SET is_active = false WHERE company_id = p_company_id AND member_user_id = p_user_id;
    IF v_next_manager IS NOT NULL AND v_next_status = 'active' THEN
      INSERT INTO public.crm_team_members (company_id, manager_user_id, member_user_id, is_active, assigned_by) VALUES (p_company_id, v_next_manager, p_user_id, true, p_actor_id)
      ON CONFLICT (company_id, manager_user_id, member_user_id) DO UPDATE SET is_active = true, assigned_by = EXCLUDED.assigned_by;
    END IF;
  END IF;
  INSERT INTO public.audit_logs (company_id, user_id, action, module, record_type, record_id, old_values, new_values)
  VALUES (p_company_id, p_actor_id, 'staff_updated', 'auth_users', 'staff_account', p_user_id, jsonb_build_object('role', v_prev_role, 'team_name', v_prev_team, 'status', v_prev_status), jsonb_build_object('role', COALESCE(p_role_name, v_prev_role), 'team_name', COALESCE(p_team_name, v_prev_team), 'status', v_next_status));
END; $$;
REVOKE ALL ON FUNCTION public.admin_update_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, uuid, boolean, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_staff_account_audit_logs(p_company_id uuid)
RETURNS TABLE (id uuid, action text, actor_id uuid, actor_name text, target_user_id uuid, details jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF public.get_user_crm_role(p_company_id) <> 'ceo' THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  SELECT al.id, al.action, al.user_id, COALESCE(NULLIF(up.full_name, ''), up.email, 'Administrator'), al.record_id, COALESCE(al.new_values, '{}'::jsonb), al.created_at
  FROM public.audit_logs al LEFT JOIN public.user_profiles up ON up.id = al.user_id
  WHERE al.company_id = p_company_id AND al.module = 'auth_users' ORDER BY al.created_at DESC LIMIT 50;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_staff_account_audit_logs(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_sync_latest_lead_note_fn()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF char_length(trim(COALESCE(NEW.notes, ''))) > 0 THEN
    UPDATE public.leads SET notes = trim(NEW.notes), updated_at = timezone('utc', now()) WHERE id = NEW.lead_id AND company_id = NEW.company_id;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_sync_latest_lead_note ON public.lead_interactions;
CREATE TRIGGER trg_sync_latest_lead_note AFTER INSERT ON public.lead_interactions FOR EACH ROW EXECUTE FUNCTION public.trg_sync_latest_lead_note_fn();

CREATE OR REPLACE FUNCTION public.trg_award_counsellor_milestone_points_fn()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_stage public.pipeline_stages%ROWTYPE; v_recipient uuid; v_has_demo boolean := false; v_already_admitted boolean := false;
BEGIN
  IF NEW.stage_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.stage_id IS NOT DISTINCT FROM NEW.stage_id THEN RETURN NEW; END IF;
  SELECT * INTO v_stage FROM public.pipeline_stages WHERE id = NEW.stage_id AND company_id = NEW.company_id LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_recipient := COALESCE(NEW.assigned_to, auth.uid(), NEW.created_by);
  IF v_recipient IS NULL THEN RETURN NEW; END IF;

  IF lower(trim(v_stage.name)) IN ('demo booked', 'demo scheduled') THEN
    PERFORM public.internal_award_crm_points(NEW.company_id, v_recipient, 'Counsellor: Demo Booked', 5.00, 'Counsellor', 'lead_demo_booked:' || NEW.id::text, 'Lead converted to Demo Booked (+5 pts)', NEW.id, NULL, NEW.student_id, NULL, NULL);
  END IF;

  IF v_stage.is_won_stage THEN
    SELECT EXISTS (SELECT 1 FROM public.point_transactions pt WHERE pt.company_id = NEW.company_id AND pt.idempotency_key IN ('lead_adm_after_demo:' || NEW.id::text, 'lead_adm_direct:' || NEW.id::text, 'counsellor_conv:' || NEW.id::text)) INTO v_already_admitted;
    IF NOT v_already_admitted THEN
      SELECT (
        EXISTS (SELECT 1 FROM public.point_transactions pt WHERE pt.company_id = NEW.company_id AND pt.idempotency_key = 'lead_demo_booked:' || NEW.id::text)
        OR EXISTS (SELECT 1 FROM public.lead_stage_history lsh JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id WHERE lsh.company_id = NEW.company_id AND lsh.lead_id = NEW.id AND lower(trim(ps.name)) IN ('demo booked', 'demo scheduled', 'demo completed'))
        OR EXISTS (SELECT 1 FROM public.crm_demos d WHERE d.company_id = NEW.company_id AND d.lead_id = NEW.id AND d.status <> 'Cancelled')
      ) INTO v_has_demo;
      IF v_has_demo THEN
        PERFORM public.internal_award_crm_points(NEW.company_id, v_recipient, 'Counsellor: Closing After Demo', 5.00, 'Counsellor', 'lead_adm_after_demo:' || NEW.id::text, 'Closing after demo (+5 pts)', NEW.id, NULL, NEW.student_id, NULL, NULL);
      ELSE
        PERFORM public.internal_award_crm_points(NEW.company_id, v_recipient, 'Counsellor: Direct Admission', 10.00, 'Counsellor', 'lead_adm_direct:' || NEW.id::text, 'Direct admission without demo (+10 pts)', NEW.id, NULL, NEW.student_id, NULL, NULL);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_award_counsellor_milestone_points ON public.leads;
CREATE TRIGGER trg_award_counsellor_milestone_points AFTER INSERT OR UPDATE OF stage_id ON public.leads FOR EACH ROW EXECUTE FUNCTION public.trg_award_counsellor_milestone_points_fn();

CREATE OR REPLACE FUNCTION public.get_crm_scoreboard(p_company_id uuid, p_period text DEFAULT 'live')
RETURNS TABLE (rank_position bigint, membership_id uuid, user_id uuid, full_name text, role_name text, demos_count bigint, admissions_count bigint, counsellor_points numeric, demo_mentor_points numeric, total_points numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE
  v_ist_now timestamp := timezone('Asia/Kolkata', now()); v_ist_today date := v_ist_now::date;
  v_start_date date; v_end_date date; v_period_norm text := lower(trim(COALESCE(p_period, 'live')));
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF v_period_norm = 'yesterday' THEN v_start_date := v_ist_today - 1; v_end_date := v_ist_today - 1;
  ELSIF v_period_norm = 'week' THEN v_start_date := v_ist_today - 6; v_end_date := v_ist_today;
  ELSIF v_period_norm = 'month' THEN v_start_date := date_trunc('month', v_ist_now)::date; v_end_date := v_ist_today;
  ELSE v_start_date := v_ist_today; v_end_date := v_ist_today; END IF;

  RETURN QUERY
  WITH staff AS (
    SELECT cm.id AS membership_id, cm.user_id, COALESCE(NULLIF(up.full_name, ''), up.email, cm.designation, 'Staff Member') AS full_name,
      CASE WHEN lower(COALESCE(r.name, '')) = 'admission counsellor' THEN 'Academic Counsellor' ELSE COALESCE(r.name, 'Staff') END AS role_name
    FROM public.company_memberships cm LEFT JOIN public.user_profiles up ON up.id = cm.user_id LEFT JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id AND cm.status = 'active'
  ),
  demo_events AS (
    SELECT DISTINCT COALESCE(l.assigned_to, lsh.changed_by) AS staff_uid, lsh.lead_id
    FROM public.lead_stage_history lsh JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id AND ps.company_id = lsh.company_id JOIN public.leads l ON l.id = lsh.lead_id AND l.company_id = lsh.company_id LEFT JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE lsh.company_id = p_company_id AND lower(trim(ps.name)) IN ('demo booked', 'demo scheduled') AND lower(trim(COALESCE(cur_ps.name, ''))) NOT IN ('new enquiry', 'wrong lead', 'wrong data') AND timezone('Asia/Kolkata', lsh.changed_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT COALESCE(d.mentor_id, d.counsellor_id) AS staff_uid, d.lead_id
    FROM public.crm_demos d WHERE d.company_id = p_company_id AND d.status <> 'Cancelled' AND timezone('Asia/Kolkata', d.created_at)::date BETWEEN v_start_date AND v_end_date
  ),
  demo_counts AS (SELECT staff_uid, COUNT(DISTINCT lead_id) AS demos_count FROM demo_events WHERE staff_uid IS NOT NULL GROUP BY staff_uid),
  admission_events AS (
    SELECT DISTINCT COALESCE(l.assigned_to, lsh.changed_by) AS staff_uid, lsh.lead_id
    FROM public.lead_stage_history lsh JOIN public.pipeline_stages ps ON ps.id = lsh.to_stage_id AND ps.company_id = lsh.company_id JOIN public.leads l ON l.id = lsh.lead_id AND l.company_id = lsh.company_id JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id
    WHERE lsh.company_id = p_company_id AND ps.is_won_stage = true AND (cur_ps.is_won_stage = true OR l.status = 'Converted') AND timezone('Asia/Kolkata', lsh.changed_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT car.counsellor_id AS staff_uid, car.lead_id FROM public.crm_admission_records car JOIN public.leads l ON l.id = car.lead_id AND l.company_id = car.company_id JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id WHERE car.company_id = p_company_id AND car.counsellor_id IS NOT NULL AND (cur_ps.is_won_stage = true OR l.status = 'Converted') AND timezone('Asia/Kolkata', car.created_at)::date BETWEEN v_start_date AND v_end_date
    UNION
    SELECT DISTINCT pt.mentor_id AS staff_uid, pt.lead_id FROM public.point_transactions pt JOIN public.leads l ON l.id = pt.lead_id AND l.company_id = pt.company_id JOIN public.pipeline_stages cur_ps ON cur_ps.id = l.stage_id AND cur_ps.company_id = l.company_id WHERE pt.company_id = p_company_id AND pt.point_category = 'DemoMentor' AND pt.status = 'Approved' AND pt.mentor_id IS NOT NULL AND pt.lead_id IS NOT NULL AND (cur_ps.is_won_stage = true OR l.status = 'Converted') AND timezone('Asia/Kolkata', pt.created_at)::date BETWEEN v_start_date AND v_end_date
  ),
  admission_counts AS (SELECT staff_uid, COUNT(DISTINCT lead_id) AS admissions_count FROM admission_events WHERE staff_uid IS NOT NULL GROUP BY staff_uid),
  pts AS (
    SELECT pt.membership_id,
      COALESCE(SUM(CASE WHEN pt.point_category = 'Counsellor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS c_pts,
      COALESCE(SUM(CASE WHEN pt.point_category = 'DemoMentor' AND pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS m_pts,
      COALESCE(SUM(CASE WHEN pt.status IN ('Approved', 'Reversed') THEN pt.points ELSE 0 END), 0) AS t_pts
    FROM public.point_transactions pt WHERE pt.company_id = p_company_id AND timezone('Asia/Kolkata', pt.created_at)::date BETWEEN v_start_date AND v_end_date GROUP BY pt.membership_id
  ),
  combined AS (
    SELECT s.membership_id, s.user_id, s.full_name, s.role_name, COALESCE(dc.demos_count, 0) AS demos_count, COALESCE(ac.admissions_count, 0) AS admissions_count, COALESCE(p.c_pts, 0) AS counsellor_points, COALESCE(p.m_pts, 0) AS demo_mentor_points, COALESCE(p.t_pts, 0) AS total_points
    FROM staff s LEFT JOIN demo_counts dc ON dc.staff_uid = s.user_id LEFT JOIN admission_counts ac ON ac.staff_uid = s.user_id LEFT JOIN pts p ON p.membership_id = s.membership_id
  )
  SELECT RANK() OVER (ORDER BY c.total_points DESC, c.admissions_count DESC, c.demos_count DESC, c.full_name ASC), c.membership_id, c.user_id, c.full_name, c.role_name, c.demos_count, c.admissions_count, c.counsellor_points, c.demo_mentor_points, c.total_points
  FROM combined c ORDER BY c.total_points DESC, c.admissions_count DESC, c.demos_count DESC, c.full_name ASC;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_crm_scoreboard(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_crm_activity_months(p_company_id uuid)
RETURNS TABLE (month_key text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  SELECT DISTINCT m_key FROM (
    SELECT to_char(timezone('Asia/Kolkata', l.created_at)::date, 'YYYY-MM') AS m_key FROM public.leads l WHERE l.company_id = p_company_id AND l.created_at IS NOT NULL
    UNION SELECT to_char(timezone('Asia/Kolkata', l.updated_at)::date, 'YYYY-MM') AS m_key FROM public.leads l WHERE l.company_id = p_company_id AND l.updated_at IS NOT NULL
    UNION SELECT to_char(timezone('Asia/Kolkata', li.interaction_date)::date, 'YYYY-MM') AS m_key FROM public.lead_interactions li WHERE li.company_id = p_company_id AND li.interaction_date IS NOT NULL
    UNION SELECT to_char(COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date), 'YYYY-MM') AS m_key FROM public.crm_demos d WHERE d.company_id = p_company_id AND (d.created_at IS NOT NULL OR d.scheduled_date IS NOT NULL)
    UNION SELECT to_char(COALESCE(timezone('Asia/Kolkata', car.confirmed_at)::date, car.payment_date), 'YYYY-MM') AS m_key FROM public.crm_admission_records car WHERE car.company_id = p_company_id AND (car.confirmed_at IS NOT NULL OR car.payment_date IS NOT NULL)
  ) months WHERE m_key ~ '^\d{4}-\d{2}$' ORDER BY m_key DESC;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_crm_activity_months(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_counsellor_leading_points_scoreboard(p_company_id uuid, p_start_date date, p_end_date date, p_criterion text DEFAULT 'call_connected')
RETURNS TABLE (rank_position bigint, user_id uuid, full_name text, call_connected bigint, processing_stage_count bigint, demo_converted bigint, stuck_stage_count bigint, dead_stage_count bigint, admissions bigint, score bigint, criterion_value bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE
  v_start date := LEAST(p_start_date, p_end_date);
  v_end date := GREATEST(p_start_date, p_end_date);
  v_crit text := lower(trim(COALESCE(p_criterion, 'call_connected')));
BEGIN
  IF NOT public.is_active_company_member(p_company_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  RETURN QUERY
  WITH counsellors AS (
    SELECT cm.user_id, COALESCE(NULLIF(trim(up.full_name), ''), up.email, cm.designation, 'Counsellor') AS full_name
    FROM public.company_memberships cm LEFT JOIN public.user_profiles up ON up.id = cm.user_id LEFT JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id AND cm.status = 'active' AND lower(trim(COALESCE(r.name, ''))) IN ('admission counsellor', 'academic counsellor', 'academic_counsellor', 'admission_counsellor')
  ),
  lead_meta AS (
    SELECT l.id, l.assigned_to, l.status, l.enquiry_date, l.last_contacted_at, l.created_at, l.updated_at,
      CASE
        WHEN COALESCE(ps.is_won_stage, false) OR l.status = 'Converted' OR lower(trim(COALESCE(ps.name, ''))) IN ('admission', 'admission won') THEN 'won'
        WHEN COALESCE(ps.is_lost_stage, false) OR l.status = 'Lost' OR lower(trim(COALESCE(ps.name, ''))) IN ('wrong lead', 'wrong data', 'not interested', 'lost') THEN 'dead'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('switch off', 'switched off', 'busy', 'call not responding', 'call not attending', 'call not connected', 'not connected') THEN 'stuck'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('demo booked', 'demo scheduled', 'to demo', 'demo completed') THEN 'demo'
        WHEN lower(trim(COALESCE(ps.name, ''))) IN ('follow-up', 'follow up', 'followup', 'interest', 'interested', 'contacted') THEN 'processing'
        ELSE 'new'
      END AS stage_bucket
    FROM public.leads l LEFT JOIN public.pipeline_stages ps ON ps.id = l.stage_id AND ps.company_id = l.company_id WHERE l.company_id = p_company_id
  ),
  calls_by_counsellor AS (
    SELECT c.user_id, ev.lead_id FROM counsellors c JOIN public.lead_interactions li ON li.company_id = p_company_id AND li.employee_id = c.user_id AND li.interaction_type = 'Call' JOIN (SELECT id AS lead_id, stage_bucket FROM lead_meta) ev ON ev.lead_id = li.lead_id WHERE timezone('Asia/Kolkata', li.interaction_date)::date BETWEEN v_start AND v_end
  ),
  connected_calls AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt FROM counsellors c LEFT JOIN (
      SELECT li.employee_id AS uid, li.lead_id FROM public.lead_interactions li JOIN lead_meta lm ON lm.id = li.lead_id WHERE li.company_id = p_company_id AND li.interaction_type = 'Call' AND timezone('Asia/Kolkata', li.interaction_date)::date BETWEEN v_start AND v_end AND lm.stage_bucket NOT IN ('new', 'stuck')
      UNION SELECT lm.assigned_to AS uid, lm.id AS lead_id FROM lead_meta lm WHERE lm.assigned_to IS NOT NULL AND lm.last_contacted_at IS NOT NULL AND timezone('Asia/Kolkata', lm.last_contacted_at)::date BETWEEN v_start AND v_end AND lm.stage_bucket NOT IN ('new', 'stuck')
    ) u ON u.uid = c.user_id GROUP BY c.user_id
  ),
  demo_counts AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt FROM counsellors c LEFT JOIN (
      SELECT d.counsellor_id AS uid, d.lead_id FROM public.crm_demos d WHERE d.company_id = p_company_id AND d.counsellor_id IS NOT NULL AND d.status <> 'Cancelled' AND COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date) BETWEEN v_start AND v_end
      UNION SELECT d.mentor_id AS uid, d.lead_id FROM public.crm_demos d WHERE d.company_id = p_company_id AND d.mentor_id IS NOT NULL AND d.status <> 'Cancelled' AND COALESCE(timezone('Asia/Kolkata', d.created_at)::date, d.scheduled_date) BETWEEN v_start AND v_end
      UNION SELECT lm.assigned_to AS uid, lm.id AS lead_id FROM lead_meta lm WHERE lm.assigned_to IS NOT NULL AND lm.stage_bucket = 'demo' AND COALESCE(timezone('Asia/Kolkata', lm.updated_at)::date, lm.enquiry_date, timezone('Asia/Kolkata', lm.created_at)::date) BETWEEN v_start AND v_end
    ) u ON u.uid = c.user_id GROUP BY c.user_id
  ),
  stage_touched AS (
    SELECT lm.assigned_to AS uid, lm.id AS lead_id, lm.stage_bucket FROM lead_meta lm
    WHERE lm.assigned_to IS NOT NULL AND (COALESCE(timezone('Asia/Kolkata', lm.updated_at)::date, timezone('Asia/Kolkata', lm.last_contacted_at)::date, lm.enquiry_date, timezone('Asia/Kolkata', lm.created_at)::date) BETWEEN v_start AND v_end OR EXISTS (SELECT 1 FROM calls_by_counsellor cb WHERE cb.user_id = lm.assigned_to AND cb.lead_id = lm.id))
  ),
  stage_counts AS (
    SELECT c.user_id, COUNT(DISTINCT CASE WHEN st.stage_bucket IN ('processing', 'demo') THEN st.lead_id END) AS processing_cnt, COUNT(DISTINCT CASE WHEN st.stage_bucket = 'stuck' THEN st.lead_id END) AS stuck_cnt, COUNT(DISTINCT CASE WHEN st.stage_bucket = 'dead' THEN st.lead_id END) AS dead_cnt
    FROM counsellors c LEFT JOIN stage_touched st ON st.uid = c.user_id GROUP BY c.user_id
  ),
  admission_counts AS (
    SELECT c.user_id, COUNT(DISTINCT u.lead_id) AS cnt FROM counsellors c LEFT JOIN (
      SELECT car.counsellor_id AS uid, car.lead_id FROM public.crm_admission_records car JOIN lead_meta lm ON lm.id = car.lead_id WHERE car.company_id = p_company_id AND car.counsellor_id IS NOT NULL AND lm.stage_bucket = 'won' AND COALESCE(timezone('Asia/Kolkata', car.confirmed_at)::date, car.payment_date) BETWEEN v_start AND v_end
      UNION SELECT lm.assigned_to AS uid, lm.id AS lead_id FROM lead_meta lm WHERE lm.assigned_to IS NOT NULL AND lm.stage_bucket = 'won' AND COALESCE(timezone('Asia/Kolkata', lm.updated_at)::date, lm.enquiry_date, timezone('Asia/Kolkata', lm.created_at)::date) BETWEEN v_start AND v_end
    ) u ON u.uid = c.user_id GROUP BY c.user_id
  ),
  assembled AS (
    SELECT c.user_id, c.full_name, COALESCE(cc.cnt, 0) AS call_connected, COALESCE(sc.processing_cnt, 0) AS processing_stage_count, COALESCE(dc.cnt, 0) AS demo_converted, COALESCE(sc.stuck_cnt, 0) AS stuck_stage_count, COALESCE(sc.dead_cnt, 0) AS dead_stage_count, COALESCE(ac.cnt, 0) AS admissions,
      GREATEST(0, COALESCE(cc.cnt, 0) * 1 + COALESCE(sc.processing_cnt, 0) * 2 + COALESCE(dc.cnt, 0) * 5 + COALESCE(ac.cnt, 0) * 10 - COALESCE(sc.stuck_cnt, 0) * 1 - COALESCE(sc.dead_cnt, 0) * 1)::bigint AS score
    FROM counsellors c LEFT JOIN connected_calls cc ON cc.user_id = c.user_id LEFT JOIN demo_counts dc ON dc.user_id = c.user_id LEFT JOIN stage_counts sc ON sc.user_id = c.user_id LEFT JOIN admission_counts ac ON ac.user_id = c.user_id
  ),
  with_criterion AS (
    SELECT a.*, CASE WHEN v_crit = 'processing' THEN a.processing_stage_count WHEN v_crit = 'demo' THEN a.demo_converted WHEN v_crit = 'admission' THEN a.admissions WHEN v_crit = 'low_dead' THEN a.dead_stage_count WHEN v_crit = 'low_stuck' THEN a.stuck_stage_count ELSE a.call_connected END AS criterion_value FROM assembled a
  )
  SELECT ROW_NUMBER() OVER (ORDER BY CASE WHEN v_crit IN ('low_dead', 'low_stuck') THEN wc.criterion_value ELSE -wc.criterion_value END ASC, wc.score DESC, wc.admissions DESC, wc.demo_converted DESC, wc.processing_stage_count DESC, wc.call_connected DESC, wc.full_name ASC) AS rank_position,
    wc.user_id, wc.full_name, wc.call_connected, wc.processing_stage_count, wc.demo_converted, wc.stuck_stage_count, wc.dead_stage_count, wc.admissions, wc.score, wc.criterion_value
  FROM with_criterion wc ORDER BY rank_position ASC;
END; $$;
GRANT EXECUTE ON FUNCTION public.get_counsellor_leading_points_scoreboard(uuid, date, date, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.lead_delete_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  lead_id uuid,
  lead_name text NOT NULL DEFAULT '',
  lead_phone text NOT NULL DEFAULT '',
  lead_stage text NOT NULL DEFAULT '',
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requester_role text NOT NULL DEFAULT '',
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  review_notes text NOT NULL DEFAULT '',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_del_req_lead FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_delete_req_pending ON public.lead_delete_requests (company_id, lead_id) WHERE status = 'Pending' AND lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_delete_req_company_status ON public.lead_delete_requests (company_id, status, created_at DESC);
DROP TRIGGER IF EXISTS trg_lead_delete_requests_updated_at ON public.lead_delete_requests;
CREATE TRIGGER trg_lead_delete_requests_updated_at BEFORE UPDATE ON public.lead_delete_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.lead_delete_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lead_delete_requests_select ON public.lead_delete_requests;
CREATE POLICY lead_delete_requests_select ON public.lead_delete_requests FOR SELECT TO authenticated USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager') OR requested_by = auth.uid());

CREATE OR REPLACE FUNCTION public.request_lead_deletion(p_company_id uuid, p_lead_id uuid, p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_lead public.leads%ROWTYPE; v_stage_name text := 'New Enquiry'; v_clean_reason text := trim(COALESCE(p_reason, '')); v_req_id uuid; v_ceo record;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN RAISE EXCEPTION 'Unauthorized to request lead deletion.' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF char_length(v_clean_reason) = 0 THEN RAISE EXCEPTION 'Deletion reason is required.' USING ERRCODE = 'check_violation'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found.' USING ERRCODE = 'no_data_found'; END IF;
  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT name INTO v_stage_name FROM public.pipeline_stages WHERE id = v_lead.stage_id AND company_id = p_company_id LIMIT 1;
  IF EXISTS (SELECT 1 FROM public.lead_delete_requests WHERE company_id = p_company_id AND lead_id = p_lead_id AND status = 'Pending') THEN RAISE EXCEPTION 'A delete request for this lead is already pending CEO approval.' USING ERRCODE = 'unique_violation'; END IF;
  INSERT INTO public.lead_delete_requests (company_id, lead_id, lead_name, lead_phone, lead_stage, requested_by, requester_role, reason, status)
  VALUES (p_company_id, p_lead_id, v_lead.lead_name, COALESCE(v_lead.phone, ''), COALESCE(v_stage_name, 'New Enquiry'), v_uid, v_role, v_clean_reason, 'Pending') RETURNING id INTO v_req_id;
  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (p_company_id, p_lead_id, 'lead_delete_requested', v_uid, jsonb_build_object('request_id', v_req_id, 'lead_name', v_lead.lead_name, 'reason', v_clean_reason));
  FOR v_ceo IN SELECT cm.user_id FROM public.company_memberships cm JOIN public.roles r ON r.id = cm.role_id WHERE cm.company_id = p_company_id AND cm.status = 'active' AND lower(r.name) IN ('company ceo', 'ceo') AND cm.user_id <> v_uid LOOP
    INSERT INTO public.notifications (company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route)
    VALUES (p_company_id, v_ceo.user_id, 'Lead Delete Approval Needed', 'Delete requested for "' || v_lead.lead_name || '": ' || v_clean_reason, 'lead_delete_request', 'CRM', 'lead_delete_request', v_req_id::text, '/dashboard/ceo') ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN v_req_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.request_lead_deletion(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_lead_deletion_request(p_company_id uuid, p_request_id uuid, p_review_notes text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_req public.lead_delete_requests%ROWTYPE; v_notes text := trim(COALESCE(p_review_notes, ''));
BEGIN
  IF v_uid IS NULL OR v_role <> 'ceo' THEN RAISE EXCEPTION 'Only CEO can approve permanent lead deletion.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_req FROM public.lead_delete_requests WHERE id = p_request_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delete request not found.' USING ERRCODE = 'no_data_found'; END IF;
  IF v_req.status <> 'Pending' THEN RAISE EXCEPTION 'This delete request has already been reviewed.' USING ERRCODE = 'check_violation'; END IF;
  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (p_company_id, v_req.lead_id, 'lead_permanently_deleted', v_uid, jsonb_build_object('request_id', v_req.id, 'lead_name', v_req.lead_name, 'lead_phone', v_req.lead_phone, 'requested_by', v_req.requested_by, 'reason', v_req.reason, 'review_notes', v_notes));
  UPDATE public.lead_delete_requests SET status = 'Approved', reviewed_by = v_uid, review_notes = v_notes, reviewed_at = timezone('utc', now()), lead_id = NULL WHERE id = p_request_id AND company_id = p_company_id;
  IF v_req.lead_id IS NOT NULL THEN
    UPDATE public.point_transactions SET lead_id = NULL WHERE company_id = p_company_id AND lead_id = v_req.lead_id;
    UPDATE public.crm_work_assignments SET lead_id = NULL WHERE company_id = p_company_id AND lead_id = v_req.lead_id;
    UPDATE public.lead_import_rows SET created_lead_id = NULL WHERE company_id = p_company_id AND created_lead_id = v_req.lead_id;
    DELETE FROM public.crm_admission_records WHERE company_id = p_company_id AND lead_id = v_req.lead_id;
    DELETE FROM public.lead_conversion_history WHERE company_id = p_company_id AND lead_id = v_req.lead_id;
    DELETE FROM public.leads WHERE id = v_req.lead_id AND company_id = p_company_id;
  END IF;
  IF v_req.requested_by IS NOT NULL AND v_req.requested_by <> v_uid THEN
    INSERT INTO public.notifications (company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route)
    VALUES (p_company_id, v_req.requested_by, 'Lead Delete Approved', 'CEO permanently deleted "' || v_req.lead_name || '".', 'lead_delete_approved', 'CRM', 'lead_delete_request', v_req.id::text, '/crm/leads') ON CONFLICT DO NOTHING;
  END IF;
END; $$;
GRANT EXECUTE ON FUNCTION public.approve_lead_deletion_request(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_lead_deletion_request(p_company_id uuid, p_request_id uuid, p_review_notes text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_req public.lead_delete_requests%ROWTYPE; v_notes text := trim(COALESCE(p_review_notes, ''));
BEGIN
  IF v_uid IS NULL OR v_role <> 'ceo' THEN RAISE EXCEPTION 'Only CEO can reject lead deletion requests.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_req FROM public.lead_delete_requests WHERE id = p_request_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delete request not found.' USING ERRCODE = 'no_data_found'; END IF;
  IF v_req.status <> 'Pending' THEN RAISE EXCEPTION 'This delete request has already been reviewed.' USING ERRCODE = 'check_violation'; END IF;
  UPDATE public.lead_delete_requests SET status = 'Rejected', reviewed_by = v_uid, review_notes = v_notes, reviewed_at = timezone('utc', now()) WHERE id = p_request_id AND company_id = p_company_id;
  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (p_company_id, v_req.lead_id, 'lead_delete_rejected', v_uid, jsonb_build_object('request_id', v_req.id, 'lead_name', v_req.lead_name, 'review_notes', v_notes));
  IF v_req.requested_by IS NOT NULL AND v_req.requested_by <> v_uid THEN
    INSERT INTO public.notifications (company_id, user_id, title, message, notification_type, category, reference_type, reference_id, action_route)
    VALUES (p_company_id, v_req.requested_by, 'Lead Delete Rejected', 'CEO rejected deletion request for "' || v_req.lead_name || '".', 'lead_delete_rejected', 'CRM', 'lead_delete_request', v_req.id::text, '/crm/leads') ON CONFLICT DO NOTHING;
  END IF;
END; $$;
GRANT EXECUTE ON FUNCTION public.reject_lead_deletion_request(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.ceo_permanently_delete_lead(p_company_id uuid, p_lead_id uuid, p_reason text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE v_uid uuid := auth.uid(); v_role text := public.get_user_crm_role(p_company_id); v_lead public.leads%ROWTYPE; v_stage_name text := ''; v_clean_reason text := COALESCE(NULLIF(trim(p_reason), ''), 'Permanently deleted directly by CEO');
BEGIN
  IF v_uid IS NULL OR v_role <> 'ceo' THEN RAISE EXCEPTION 'Only CEO can permanently delete leads.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found.' USING ERRCODE = 'no_data_found'; END IF;
  SELECT name INTO v_stage_name FROM public.pipeline_stages WHERE id = v_lead.stage_id AND company_id = p_company_id LIMIT 1;
  UPDATE public.lead_delete_requests SET status = 'Approved', reviewed_by = v_uid, review_notes = v_clean_reason, reviewed_at = timezone('utc', now()), lead_id = NULL WHERE company_id = p_company_id AND lead_id = p_lead_id AND status = 'Pending';
  INSERT INTO public.lead_delete_requests (company_id, lead_id, lead_name, lead_phone, lead_stage, requested_by, requester_role, reason, status, reviewed_by, review_notes, reviewed_at)
  VALUES (p_company_id, NULL, v_lead.lead_name, COALESCE(v_lead.phone, ''), COALESCE(v_stage_name, ''), v_uid, 'ceo', v_clean_reason, 'Approved', v_uid, v_clean_reason, timezone('utc', now()));
  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (p_company_id, p_lead_id, 'lead_permanently_deleted', v_uid, jsonb_build_object('lead_name', v_lead.lead_name, 'lead_phone', v_lead.phone, 'reason', v_clean_reason));
  UPDATE public.point_transactions SET lead_id = NULL WHERE company_id = p_company_id AND lead_id = p_lead_id;
  UPDATE public.crm_work_assignments SET lead_id = NULL WHERE company_id = p_company_id AND lead_id = p_lead_id;
  UPDATE public.lead_import_rows SET created_lead_id = NULL WHERE company_id = p_company_id AND created_lead_id = p_lead_id;
  DELETE FROM public.crm_admission_records WHERE company_id = p_company_id AND lead_id = p_lead_id;
  DELETE FROM public.lead_conversion_history WHERE company_id = p_company_id AND lead_id = p_lead_id;
  DELETE FROM public.leads WHERE id = p_lead_id AND company_id = p_company_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.ceo_permanently_delete_lead(uuid, uuid, text) TO authenticated;

-- 8b. Marketing Campaigns & Campaign Report Tracking
CREATE TABLE IF NOT EXISTS public.crm_marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  campaign_name text NOT NULL CHECK (char_length(trim(campaign_name)) > 0),
  campaign_type text NOT NULL DEFAULT 'Lead / Admission',
  source_id uuid REFERENCES public.lead_sources(id) ON DELETE SET NULL,
  source_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  starting_date date NOT NULL,
  ending_date date,
  budget numeric(12, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
  spending_limit numeric(12, 2) CHECK (spending_limit IS NULL OR spending_limit >= 0),
  numerical_goal integer CHECK (numerical_goal IS NULL OR numerical_goal >= 0),
  target_roi numeric(10, 2) NOT NULL DEFAULT 0,
  objective text NOT NULL DEFAULT '',
  aim text NOT NULL DEFAULT '',
  aim_type text NOT NULL DEFAULT 'Admissions',
  additional_aims jsonb NOT NULL DEFAULT '[]'::jsonb,
  responsible_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  responsible_name text NOT NULL DEFAULT '',
  amount_spent numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  data_collected_manual integer NOT NULL DEFAULT 0 CHECK (data_collected_manual >= 0),
  revenue_generated numeric(12, 2) NOT NULL DEFAULT 0 CHECK (revenue_generated >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_crm_marketing_campaigns_company_status ON public.crm_marketing_campaigns (company_id, status, starting_date DESC);
DROP TRIGGER IF EXISTS trg_crm_marketing_campaigns_updated_at ON public.crm_marketing_campaigns;
CREATE TRIGGER trg_crm_marketing_campaigns_updated_at BEFORE UPDATE ON public.crm_marketing_campaigns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.crm_marketing_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_marketing_campaigns_select ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_select ON public.crm_marketing_campaigns FOR SELECT TO authenticated USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));
DROP POLICY IF EXISTS crm_marketing_campaigns_insert ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_insert ON public.crm_marketing_campaigns FOR INSERT TO authenticated WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));
DROP POLICY IF EXISTS crm_marketing_campaigns_update ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_update ON public.crm_marketing_campaigns FOR UPDATE TO authenticated USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')) WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));

CREATE TABLE IF NOT EXISTS public.crm_marketing_campaign_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  campaign_id uuid NOT NULL REFERENCES public.crm_marketing_campaigns(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  data_collected integer NOT NULL DEFAULT 0 CHECK (data_collected >= 0),
  amount_spent numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  revenue_generated numeric(12, 2) NOT NULL DEFAULT 0 CHECK (revenue_generated >= 0),
  roi numeric(10, 2) NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  aim_updates jsonb NOT NULL DEFAULT '[]'::jsonb,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_crm_campaign_reports_campaign_date ON public.crm_marketing_campaign_reports (company_id, campaign_id, report_date ASC);
ALTER TABLE public.crm_marketing_campaign_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_campaign_reports_select ON public.crm_marketing_campaign_reports;
CREATE POLICY crm_campaign_reports_select ON public.crm_marketing_campaign_reports FOR SELECT TO authenticated USING (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));
DROP POLICY IF EXISTS crm_campaign_reports_insert ON public.crm_marketing_campaign_reports;
CREATE POLICY crm_campaign_reports_insert ON public.crm_marketing_campaign_reports FOR INSERT TO authenticated WITH CHECK (public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager'));
REVOKE ALL ON public.crm_marketing_campaigns, public.crm_marketing_campaign_reports FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.crm_marketing_campaigns TO authenticated;
GRANT SELECT, INSERT ON public.crm_marketing_campaign_reports TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Link Primary CEO Account (nasim19v@gmail.com) from auth.users Safely
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_ceo_uid uuid;
  v_ceo_role_id uuid;
  v_cid uuid := public.waytone_company_id();
BEGIN
  SELECT id INTO v_ceo_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_ceo_uid FROM auth.users WHERE lower(email) = 'nasim19v@gmail.com' LIMIT 1;

  IF v_ceo_uid IS NULL THEN
    RAISE NOTICE 'User nasim19v@gmail.com not found in auth.users yet. Create it in Authentication -> Users and re-run this block.';
    RETURN;
  END IF;

  INSERT INTO public.user_profiles (id, full_name, email, account_status)
  VALUES (v_ceo_uid, 'Nasim', 'nasim19v@gmail.com', 'active')
  ON CONFLICT (id) DO UPDATE SET full_name = 'Nasim', email = 'nasim19v@gmail.com', account_status = 'active';

  INSERT INTO public.company_memberships (company_id, user_id, employee_code, designation, role_id, status)
  VALUES (v_cid, v_ceo_uid, 'WT-CEO-001', 'CEO', v_ceo_role_id, 'active')
  ON CONFLICT (company_id, user_id) DO UPDATE SET role_id = v_ceo_role_id, designation = 'CEO', status = 'active';
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
