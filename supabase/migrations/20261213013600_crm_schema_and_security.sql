-- =============================================================================
-- Migration: 20261213013600_crm_schema_and_security.sql
-- Purpose:   Step 15.11 CRM Database & Lead Management Foundation
-- Notes:     - Builds on Step 15.8-15.10 (companies, memberships, RBAC, modules).
--            - Enforces tenant isolation via company_id + composite FKs + RLS.
--            - Never enforces UNIQUE on phone numbers (supports multi-enquiry contacts).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Phone Normalization Helper (Non-unique comparison for duplicate detection)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_phone(raw_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_catalog
AS $$
  SELECT NULLIF(regexp_replace(COALESCE(raw_phone, ''), '[^0-9]', '', 'g'), '');
$$;

-- -----------------------------------------------------------------------------
-- 2. CRM Configuration Tables (Sources, Pipelines, Stages, Loss Reasons, Rules)
-- -----------------------------------------------------------------------------

-- D. lead_sources
CREATE TABLE IF NOT EXISTS public.lead_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_lead_sources_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_sources_company_name
  ON public.lead_sources (company_id, lower(name));

CREATE INDEX IF NOT EXISTS idx_lead_sources_company_active
  ON public.lead_sources (company_id, is_active);

-- E. pipelines
CREATE TABLE IF NOT EXISTS public.pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_pipelines_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipelines_company_name
  ON public.pipelines (company_id, lower(name));

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipelines_company_default
  ON public.pipelines (company_id)
  WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_pipelines_company_active
  ON public.pipelines (company_id, is_active);

-- F. pipeline_stages
CREATE TABLE IF NOT EXISTS public.pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  pipeline_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  color text NOT NULL DEFAULT '#3b82f6',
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

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_pipeline_order
  ON public.pipeline_stages (company_id, pipeline_id, sort_order);

-- K2. lead_loss_reasons
CREATE TABLE IF NOT EXISTS public.lead_loss_reasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_lead_loss_reasons_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_loss_reasons_company_name
  ON public.lead_loss_reasons (company_id, lower(name));

-- K1. lead_assignment_rules
CREATE TABLE IF NOT EXISTS public.lead_assignment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  strategy text NOT NULL CHECK (strategy IN ('Manual', 'Round Robin', 'Workload')),
  source_id uuid,
  pipeline_id uuid,
  round_robin_cursor integer NOT NULL DEFAULT 0,
  max_active_leads_per_user integer CHECK (max_active_leads_per_user IS NULL OR max_active_leads_per_user > 0),
  respect_availability boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_assignment_rules_source_company
    FOREIGN KEY (source_id, company_id) REFERENCES public.lead_sources(id, company_id),
  CONSTRAINT fk_assignment_rules_pipeline_company
    FOREIGN KEY (pipeline_id, company_id) REFERENCES public.pipelines(id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_assignment_rules_company
  ON public.lead_assignment_rules (company_id, is_active);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_assignment_rules_updated_at') THEN
    CREATE TRIGGER trg_lead_assignment_rules_updated_at
      BEFORE UPDATE ON public.lead_assignment_rules
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Contacts, Leads & Junction Tables
-- -----------------------------------------------------------------------------

-- A. contacts (shared contacts across multiple leads within the same company)
CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contact_name text NOT NULL CHECK (char_length(trim(contact_name)) > 0),
  phone text,
  normalized_phone text,
  email text,
  contact_type text NOT NULL DEFAULT 'Individual' CHECK (
    contact_type IN ('Individual', 'Parent', 'Guardian', 'Corporate', 'Partner', 'Decision Maker', 'Other')
  ),
  address text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_contacts_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_contacts_company_id
  ON public.contacts (company_id);

CREATE INDEX IF NOT EXISTS idx_contacts_company_norm_phone
  ON public.contacts (company_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contacts_company_email
  ON public.contacts (company_id, lower(email))
  WHERE email IS NOT NULL;

-- B. leads
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_name text NOT NULL CHECK (char_length(trim(lead_name)) > 0),
  email text,
  phone text,
  normalized_phone text,
  source_id uuid,
  pipeline_id uuid NOT NULL,
  stage_id uuid NOT NULL,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  loss_reason_id uuid,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Won', 'Lost', 'Converted', 'Archived')),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_leads_source_company
    FOREIGN KEY (source_id, company_id) REFERENCES public.lead_sources(id, company_id),
  CONSTRAINT fk_leads_pipeline_company
    FOREIGN KEY (pipeline_id, company_id) REFERENCES public.pipelines(id, company_id),
  CONSTRAINT fk_leads_stage_pipeline_company
    FOREIGN KEY (stage_id, pipeline_id, company_id) REFERENCES public.pipeline_stages(id, pipeline_id, company_id),
  CONSTRAINT fk_leads_loss_reason_company
    FOREIGN KEY (loss_reason_id, company_id) REFERENCES public.lead_loss_reasons(id, company_id),
  CONSTRAINT uq_leads_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_leads_company_status
  ON public.leads (company_id, status);

CREATE INDEX IF NOT EXISTS idx_leads_company_pipeline_stage
  ON public.leads (company_id, pipeline_id, stage_id);

CREATE INDEX IF NOT EXISTS idx_leads_company_assigned
  ON public.leads (company_id, assigned_to);

CREATE INDEX IF NOT EXISTS idx_leads_company_norm_phone
  ON public.leads (company_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_company_email
  ON public.leads (company_id, lower(email))
  WHERE email IS NOT NULL;

-- Maintain normalized_phone automatically (non-unique)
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

-- Validate lead assignee belongs as an ACTIVE member of the same company
CREATE OR REPLACE FUNCTION public.validate_lead_assignee_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.assigned_to IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.company_id = NEW.company_id
      AND cm.user_id = NEW.assigned_to
      AND cm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Assignee must be an active member of the same company'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_lead_assignee_membership() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_contacts_updated_at') THEN
    CREATE TRIGGER trg_contacts_updated_at
      BEFORE UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_contacts_norm_phone') THEN
    CREATE TRIGGER trg_contacts_norm_phone
      BEFORE INSERT OR UPDATE OF phone ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.sync_normalized_phone();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_leads_updated_at') THEN
    CREATE TRIGGER trg_leads_updated_at
      BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_leads_norm_phone') THEN
    CREATE TRIGGER trg_leads_norm_phone
      BEFORE INSERT OR UPDATE OF phone ON public.leads FOR EACH ROW EXECUTE FUNCTION public.sync_normalized_phone();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_leads_validate_assignee') THEN
    CREATE TRIGGER trg_leads_validate_assignee
      BEFORE INSERT OR UPDATE OF assigned_to, company_id ON public.leads
      FOR EACH ROW EXECUTE FUNCTION public.validate_lead_assignee_membership();
  END IF;
END $$;

-- C. lead_contacts (many-to-many between leads and contacts inside same company)
CREATE TABLE IF NOT EXISTS public.lead_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  relationship_type text NOT NULL DEFAULT 'Primary' CHECK (
    relationship_type IN ('Primary', 'Parent', 'Guardian', 'Decision Maker', 'Billing', 'Technical', 'Other')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_contacts_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_contacts_contact_company
    FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_contacts_lead_contact UNIQUE (lead_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_contacts_contact
  ON public.lead_contacts (company_id, contact_id);

-- -----------------------------------------------------------------------------
-- 4. Lead Activity, Assignment, Follow-up, Custom Fields & Conversion Tables
-- -----------------------------------------------------------------------------

-- G. lead_assignments
CREATE TABLE IF NOT EXISTS public.lead_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  assigned_to uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assignment_type text NOT NULL CHECK (
    assignment_type IN ('Manual', 'Round Robin', 'Workload', 'Reassignment', 'Auto Rule')
  ),
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  reason text NOT NULL DEFAULT '',
  CONSTRAINT fk_lead_assignments_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lead_assignments_lead
  ON public.lead_assignments (company_id, lead_id, assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_lead_assignments_assignee
  ON public.lead_assignments (company_id, assigned_to);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_assignments_validate_assignee') THEN
    CREATE TRIGGER trg_lead_assignments_validate_assignee
      BEFORE INSERT ON public.lead_assignments
      FOR EACH ROW EXECUTE FUNCTION public.validate_lead_assignee_membership();
  END IF;
END $$;

-- H. lead_followups
CREATE TABLE IF NOT EXISTS public.lead_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  followup_date timestamptz NOT NULL,
  followup_type text NOT NULL CHECK (
    followup_type IN ('Call', 'Email', 'Meeting', 'Demo', 'Counselling', 'WhatsApp', 'Site Visit', 'Other')
  ),
  status text NOT NULL DEFAULT 'Scheduled' CHECK (
    status IN ('Scheduled', 'Completed', 'Missed', 'Rescheduled', 'Cancelled')
  ),
  outcome text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  escalated_to_manager boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_followups_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lead_followups_company_date_status
  ON public.lead_followups (company_id, status, followup_date);

CREATE INDEX IF NOT EXISTS idx_lead_followups_lead
  ON public.lead_followups (company_id, lead_id);

-- I. lead_interactions
CREATE TABLE IF NOT EXISTS public.lead_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  employee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  interaction_type text NOT NULL CHECK (
    interaction_type IN ('Call', 'Email', 'Meeting', 'Demo', 'Counselling', 'Note', 'WhatsApp', 'Other')
  ),
  interaction_date timestamptz NOT NULL DEFAULT timezone('utc', now()),
  outcome text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_interactions_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lead_interactions_lead_date
  ON public.lead_interactions (company_id, lead_id, interaction_date DESC);

-- J. lead_stage_history
CREATE TABLE IF NOT EXISTS public.lead_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  from_stage_id uuid,
  to_stage_id uuid NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  reason text NOT NULL DEFAULT '',
  CONSTRAINT fk_stage_history_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_stage_history_from_stage
    FOREIGN KEY (from_stage_id, company_id) REFERENCES public.pipeline_stages(id, company_id),
  CONSTRAINT fk_stage_history_to_stage
    FOREIGN KEY (to_stage_id, company_id) REFERENCES public.pipeline_stages(id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_stage_history_lead
  ON public.lead_stage_history (company_id, lead_id, changed_at DESC);

-- Automatically record stage transitions on leads
CREATE OR REPLACE FUNCTION public.record_lead_stage_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.lead_stage_history (
      company_id, lead_id, from_stage_id, to_stage_id, changed_by, reason
    )
    VALUES (
      NEW.company_id, NEW.id, NULL, NEW.stage_id, COALESCE(auth.uid(), NEW.created_by), 'Lead created'
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.stage_id IS DISTINCT FROM NEW.stage_id THEN
    INSERT INTO public.lead_stage_history (
      company_id, lead_id, from_stage_id, to_stage_id, changed_by, reason
    )
    VALUES (
      NEW.company_id, NEW.id, OLD.stage_id, NEW.stage_id, auth.uid(), 'Stage updated'
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_lead_stage_transition() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_leads_stage_history') THEN
    CREATE TRIGGER trg_leads_stage_history
      AFTER INSERT OR UPDATE OF stage_id ON public.leads
      FOR EACH ROW EXECUTE FUNCTION public.record_lead_stage_transition();
  END IF;
END $$;

-- K3. lead_custom_fields
CREATE TABLE IF NOT EXISTS public.lead_custom_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  field_key text NOT NULL CHECK (field_key ~ '^[a-z0-9_]+$'),
  label text NOT NULL CHECK (char_length(trim(label)) > 0),
  field_type text NOT NULL CHECK (field_type IN ('text', 'number', 'date', 'select', 'boolean')),
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_required boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_lead_custom_fields_id_company UNIQUE (id, company_id),
  CONSTRAINT uq_lead_custom_fields_company_key UNIQUE (company_id, field_key)
);

-- K4. lead_custom_field_values
CREATE TABLE IF NOT EXISTS public.lead_custom_field_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  field_id uuid NOT NULL,
  field_value text,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_custom_field_values_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_custom_field_values_field_company
    FOREIGN KEY (field_id, company_id) REFERENCES public.lead_custom_fields(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_custom_field_values UNIQUE (lead_id, field_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_custom_field_values_updated_at') THEN
    CREATE TRIGGER trg_lead_custom_field_values_updated_at
      BEFORE UPDATE ON public.lead_custom_field_values
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- K5. lead_conversion_history (prevents duplicate primary conversions)
CREATE TABLE IF NOT EXISTS public.lead_conversion_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('StudentAdmission', 'BusinessClient', 'Project')),
  target_record_id uuid,
  preserved_snapshot jsonb NOT NULL,
  converted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  converted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  notes text NOT NULL DEFAULT '',
  CONSTRAINT fk_conversion_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_lead_conversion_lead_target UNIQUE (lead_id, target_type)
);

CREATE INDEX IF NOT EXISTS idx_lead_conversion_history_company
  ON public.lead_conversion_history (company_id, converted_at DESC);

-- CRM Audit Logs
CREATE TABLE IF NOT EXISTS public.crm_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_audit_logs_company
  ON public.crm_audit_logs (company_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_crm_lead_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
    VALUES (
      NEW.company_id, NEW.id, 'lead_created', COALESCE(auth.uid(), NEW.created_by),
      jsonb_build_object('lead_name', NEW.lead_name, 'stage_id', NEW.stage_id, 'assigned_to', NEW.assigned_to)
    );
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.stage_id IS DISTINCT FROM NEW.stage_id THEN
      INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
      VALUES (
        NEW.company_id, NEW.id, 'lead_stage_changed', auth.uid(),
        jsonb_build_object('from_stage_id', OLD.stage_id, 'to_stage_id', NEW.stage_id)
      );
    END IF;
    IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to THEN
      INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
      VALUES (
        NEW.company_id, NEW.id, 'lead_assigned', auth.uid(),
        jsonb_build_object('from_user', OLD.assigned_to, 'to_user', NEW.assigned_to)
      );
    END IF;
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
      VALUES (
        NEW.company_id, NEW.id, 'lead_status_changed', auth.uid(),
        jsonb_build_object('from_status', OLD.status, 'to_status', NEW.status)
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_crm_lead_changes() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_crm_leads') THEN
    CREATE TRIGGER trg_audit_crm_leads
      AFTER INSERT OR UPDATE ON public.leads
      FOR EACH ROW EXECUTE FUNCTION public.audit_crm_lead_changes();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Transactional CRM Functions: Duplicate Detection, Assignment & Conversion
-- -----------------------------------------------------------------------------

-- Non-blocking duplicate detection (returns warnings without prohibiting multi-enquiry contacts)
CREATE OR REPLACE FUNCTION public.detect_duplicate_leads(
  target_company_id uuid,
  candidate_phone text DEFAULT NULL,
  candidate_email text DEFAULT NULL,
  exclude_lead_id uuid DEFAULT NULL
)
RETURNS TABLE (
  lead_id uuid,
  lead_name text,
  phone text,
  email text,
  status text,
  match_reason text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_norm_phone text := public.normalize_phone(candidate_phone);
  v_norm_email text := NULLIF(lower(trim(COALESCE(candidate_email, ''))), '');
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'crm', 'leads', 'View')
  ) THEN
    RAISE EXCEPTION 'Unauthorized to inspect leads for this company'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.lead_name,
    l.phone,
    l.email,
    l.status,
    CASE
      WHEN v_norm_phone IS NOT NULL AND l.normalized_phone = v_norm_phone
           AND v_norm_email IS NOT NULL AND lower(l.email) = v_norm_email THEN 'phone_and_email'
      WHEN v_norm_phone IS NOT NULL AND l.normalized_phone = v_norm_phone THEN 'phone'
      ELSE 'email'
    END AS match_reason
  FROM public.leads l
  WHERE l.company_id = target_company_id
    AND l.status <> 'Archived'
    AND (exclude_lead_id IS NULL OR l.id <> exclude_lead_id)
    AND (
      (v_norm_phone IS NOT NULL AND l.normalized_phone = v_norm_phone)
      OR (v_norm_email IS NOT NULL AND lower(l.email) = v_norm_email)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.detect_duplicate_leads(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.detect_duplicate_leads(uuid, text, text, uuid) TO authenticated;

-- Safe assignment helper validating permission + active membership
CREATE OR REPLACE FUNCTION public.assign_lead_safely(
  target_company_id uuid,
  target_lead_id uuid,
  assignee_user_id uuid,
  assignment_strategy text DEFAULT 'Manual',
  assignment_reason text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_assignment_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'crm', 'leads', 'Assign')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to assign leads'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = target_lead_id AND l.company_id = target_company_id
  ) THEN
    RAISE EXCEPTION 'Lead not found in target company'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.company_memberships cm
    WHERE cm.company_id = target_company_id
      AND cm.user_id = assignee_user_id
      AND cm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Assignee must have an active membership in this company'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.leads
  SET assigned_to = assignee_user_id
  WHERE id = target_lead_id AND company_id = target_company_id;

  INSERT INTO public.lead_assignments (
    company_id, lead_id, assigned_to, assigned_by, assignment_type, reason
  )
  VALUES (
    target_company_id, target_lead_id, assignee_user_id, auth.uid(), assignment_strategy, assignment_reason
  )
  RETURNING id INTO v_assignment_id;

  RETURN v_assignment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_lead_safely(uuid, uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_lead_safely(uuid, uuid, uuid, text, text) TO authenticated;

-- Transactional conversion helper preventing duplicate conversions
CREATE OR REPLACE FUNCTION public.convert_lead_safely(
  target_company_id uuid,
  target_lead_id uuid,
  conversion_target_type text,
  conversion_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_conversion_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'crm', 'leads', 'Edit')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to convert lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Lock lead row to prevent concurrent duplicate conversions
  SELECT * INTO v_lead
  FROM public.leads l
  WHERE l.id = target_lead_id AND l.company_id = target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found in target company';
  END IF;

  IF v_lead.status = 'Converted' THEN
    RAISE EXCEPTION 'Lead has already been converted; duplicate conversion blocked'
      USING ERRCODE = 'unique_violation';
  END IF;

  INSERT INTO public.lead_conversion_history (
    company_id, lead_id, target_type, target_record_id, preserved_snapshot, converted_by, notes
  )
  VALUES (
    target_company_id,
    target_lead_id,
    conversion_target_type,
    NULL, -- Future module target FK populated once admission/client records exist
    to_jsonb(v_lead),
    auth.uid(),
    COALESCE(conversion_notes, '')
  )
  RETURNING id INTO v_conversion_id;

  UPDATE public.leads
  SET status = 'Converted'
  WHERE id = target_lead_id AND company_id = target_company_id;

  INSERT INTO public.crm_audit_logs (company_id, lead_id, action, actor_id, metadata)
  VALUES (
    target_company_id,
    target_lead_id,
    'lead_converted',
    auth.uid(),
    jsonb_build_object('conversion_id', v_conversion_id, 'target_type', conversion_target_type)
  );

  RETURN v_conversion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.convert_lead_safely(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_lead_safely(uuid, uuid, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) on Every CRM Table
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.contacts, public.leads, public.lead_contacts, public.lead_sources,
  public.pipelines, public.pipeline_stages, public.lead_assignments, public.lead_followups,
  public.lead_interactions, public.lead_stage_history, public.lead_assignment_rules,
  public.lead_loss_reasons, public.lead_custom_fields, public.lead_custom_field_values,
  public.lead_conversion_history, public.crm_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contacts, public.leads, public.lead_contacts,
  public.lead_sources, public.pipelines, public.pipeline_stages, public.lead_assignments,
  public.lead_followups, public.lead_interactions, public.lead_assignment_rules,
  public.lead_loss_reasons, public.lead_custom_fields, public.lead_custom_field_values
  TO authenticated;
GRANT SELECT, INSERT ON public.lead_stage_history, public.lead_conversion_history TO authenticated;
GRANT SELECT ON public.crm_audit_logs TO authenticated;

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignment_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_loss_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_custom_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_custom_field_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_conversion_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_audit_logs ENABLE ROW LEVEL SECURITY;

-- Leads RLS (permission + data scope enforced)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='leads_select_scoped') THEN
    CREATE POLICY leads_select_scoped ON public.leads FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'crm', 'leads', 'View', created_by, assigned_to, NULL, NULL, NULL, NULL, false
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='leads_insert_authorized') THEN
    CREATE POLICY leads_insert_authorized ON public.leads FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='leads_update_scoped') THEN
    CREATE POLICY leads_update_scoped ON public.leads FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'crm', 'leads', 'Edit', created_by, assigned_to, NULL, NULL, NULL, NULL, false
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'crm', 'leads', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='leads_delete_scoped') THEN
    CREATE POLICY leads_delete_scoped ON public.leads FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'crm', 'leads', 'Delete', created_by, assigned_to, NULL, NULL, NULL, NULL, false
        )
      );
  END IF;
END $$;

-- Contacts & Lead-related operational tables (company isolated + CRM permission enforced)
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'contacts', 'lead_contacts', 'lead_followups', 'lead_interactions', 'lead_custom_field_values'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_tbl AND policyname=v_tbl || '_select_crm_view') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''crm'', ''leads'', ''View''))',
        v_tbl || '_select_crm_view', v_tbl
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_tbl AND policyname=v_tbl || '_insert_crm_create') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''crm'', ''leads'', ''Create''))',
        v_tbl || '_insert_crm_create', v_tbl
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_tbl AND policyname=v_tbl || '_update_crm_edit') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''crm'', ''leads'', ''Edit'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''crm'', ''leads'', ''Edit''))',
        v_tbl || '_update_crm_edit', v_tbl
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_tbl AND policyname=v_tbl || '_delete_crm_delete') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''crm'', ''leads'', ''Delete''))',
        v_tbl || '_delete_crm_delete', v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Lead assignments (requires crm.leads.Assign for writes)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_assignments' AND policyname='lead_assignments_select') THEN
    CREATE POLICY lead_assignments_select ON public.lead_assignments FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_assignments' AND policyname='lead_assignments_write') THEN
    CREATE POLICY lead_assignments_write ON public.lead_assignments FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'Assign'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'Assign'));
  END IF;
END $$;

-- History & audit tables (append/read only within company)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_stage_history' AND policyname='lead_stage_history_select') THEN
    CREATE POLICY lead_stage_history_select ON public.lead_stage_history FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_stage_history' AND policyname='lead_stage_history_insert') THEN
    CREATE POLICY lead_stage_history_insert ON public.lead_stage_history FOR INSERT TO authenticated
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_conversion_history' AND policyname='lead_conversion_history_select') THEN
    CREATE POLICY lead_conversion_history_select ON public.lead_conversion_history FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='lead_conversion_history' AND policyname='lead_conversion_history_insert') THEN
    CREATE POLICY lead_conversion_history_insert ON public.lead_conversion_history FOR INSERT TO authenticated
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='crm_audit_logs' AND policyname='crm_audit_logs_select') THEN
    CREATE POLICY crm_audit_logs_select ON public.crm_audit_logs FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'crm', 'leads', 'View'));
  END IF;
END $$;

-- CRM Configuration tables (Sources, Pipelines, Stages, Rules, Loss Reasons, Custom Fields)
DO $$
DECLARE
  v_cfg_tbl text;
BEGIN
  FOREACH v_cfg_tbl IN ARRAY ARRAY[
    'lead_sources', 'pipelines', 'pipeline_stages',
    'lead_assignment_rules', 'lead_loss_reasons', 'lead_custom_fields'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg_tbl AND policyname=v_cfg_tbl || '_select_member') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, ''crm'')))',
        v_cfg_tbl || '_select_member', v_cfg_tbl
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg_tbl AND policyname=v_cfg_tbl || '_write_admin') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''settings'', ''general'', ''Manage'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''settings'', ''general'', ''Manage''))',
        v_cfg_tbl || '_write_admin', v_cfg_tbl
      );
    END IF;
  END LOOP;
END $$;

COMMIT;
