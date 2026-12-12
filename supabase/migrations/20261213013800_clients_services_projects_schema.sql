-- =============================================================================
-- Migration: 20261213013800_clients_services_projects_schema.sql
-- Purpose:   Step 15.12 - Client, Service & Project Management Foundation
--            - Creates clients, services, projects, project_services,
--              project_code_sequences, project_history, delivery_audit_logs
--            - Enforces tenant-safe composite foreign keys (company_id)
--            - Prevents duplicate client creation during lead conversion
--            - Preserves project_services.agreed_price independently of catalog edits
--            - Enforces controlled project status transitions & audit history
--            - Enforces RLS with existing RBAC and scope functions
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Clients
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contact_id uuid,
  converted_from_lead_id uuid,
  client_name text NOT NULL CHECK (char_length(trim(client_name)) > 0),
  contact_person text,
  phone text,
  normalized_phone text,
  email text,
  address text,
  business_category text,
  status text NOT NULL DEFAULT 'Active' CHECK (
    status IN ('Onboarding', 'Active', 'On Hold', 'Inactive', 'Archived')
  ),
  joining_date date NOT NULL DEFAULT CURRENT_DATE,
  assigned_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_clients_contact_company
    FOREIGN KEY (contact_id, company_id) REFERENCES public.contacts(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_clients_lead_company
    FOREIGN KEY (converted_from_lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_clients_id_company UNIQUE (id, company_id)
);

-- Prevent accidental duplicate client creation from the same converted lead
CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_company_converted_lead
  ON public.clients (company_id, converted_from_lead_id)
  WHERE converted_from_lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clients_company_status
  ON public.clients (company_id, status);

CREATE INDEX IF NOT EXISTS idx_clients_company_manager
  ON public.clients (company_id, assigned_manager_id);

CREATE INDEX IF NOT EXISTS idx_clients_company_norm_phone
  ON public.clients (company_id, normalized_phone)
  WHERE normalized_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_clients_company_email
  ON public.clients (company_id, lower(email))
  WHERE email IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Services (Company-specific editable service library)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  service_name text NOT NULL CHECK (char_length(trim(service_name)) > 0),
  description text NOT NULL DEFAULT '',
  default_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (default_price >= 0),
  pricing_type text NOT NULL DEFAULT 'Monthly' CHECK (
    pricing_type IN ('One-Time', 'Monthly', 'Custom')
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_services_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_services_company_name
  ON public.services (company_id, lower(service_name));

CREATE INDEX IF NOT EXISTS idx_services_company_active
  ON public.services (company_id, is_active);

-- -----------------------------------------------------------------------------
-- 3. Company-Specific Project Code Sequences & Safe Generator
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_code_sequences (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  prefix text NOT NULL DEFAULT 'PRJ' CHECK (char_length(trim(prefix)) BETWEEN 2 AND 16),
  last_number integer NOT NULL DEFAULT 100 CHECK (last_number >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE OR REPLACE FUNCTION public.generate_company_project_code(target_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_prefix text;
  v_next integer;
  v_slug text;
BEGIN
  SELECT upper(regexp_replace(COALESCE(slug, 'PRJ'), '[^a-zA-Z0-9]', '', 'g'))
  INTO v_slug
  FROM public.companies
  WHERE id = target_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target company % does not exist', target_company_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  INSERT INTO public.project_code_sequences (company_id, prefix, last_number)
  VALUES (
    target_company_id,
    COALESCE(NULLIF(left(v_slug, 4), ''), 'PRJ') || '-PRJ',
    101
  )
  ON CONFLICT (company_id) DO UPDATE
    SET last_number = public.project_code_sequences.last_number + 1,
        updated_at = timezone('utc', now())
  RETURNING prefix, last_number INTO v_prefix, v_next;

  RETURN v_prefix || '-' || lpad(v_next::text, 3, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.generate_company_project_code(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_company_project_code(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. Projects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  project_name text NOT NULL CHECK (char_length(trim(project_name)) > 0),
  project_code text NOT NULL CHECK (char_length(trim(project_code)) > 0),
  manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  start_date date,
  end_date date,
  priority text NOT NULL DEFAULT 'Medium' CHECK (
    priority IN ('Low', 'Medium', 'High', 'Critical')
  ),
  budget numeric(14, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
  status text NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Planned', 'Active', 'On Hold', 'Completed', 'Cancelled')
  ),
  description text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_projects_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  CONSTRAINT fk_projects_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_projects_company_code UNIQUE (company_id, project_code),
  CONSTRAINT uq_projects_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_projects_company_client
  ON public.projects (company_id, client_id);

CREATE INDEX IF NOT EXISTS idx_projects_company_manager
  ON public.projects (company_id, manager_id);

CREATE INDEX IF NOT EXISTS idx_projects_company_status
  ON public.projects (company_id, status);

-- -----------------------------------------------------------------------------
-- 5. Project Services (Snapshot agreed_price independent of catalog edits)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  project_id uuid NOT NULL,
  service_id uuid NOT NULL,
  agreed_price numeric(12, 2) NOT NULL CHECK (agreed_price >= 0),
  pricing_type_snapshot text NOT NULL DEFAULT 'Monthly' CHECK (
    pricing_type_snapshot IN ('One-Time', 'Monthly', 'Custom')
  ),
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'Planned' CHECK (
    status IN ('Planned', 'Active', 'Paused', 'Completed', 'Cancelled')
  ),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_project_services_dates CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT fk_project_services_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_project_services_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_project_services_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_project_services_company_project
  ON public.project_services (company_id, project_id);

CREATE INDEX IF NOT EXISTS idx_project_services_company_service
  ON public.project_services (company_id, service_id);

-- -----------------------------------------------------------------------------
-- 6. Project Workflow History & Delivery Audit Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  project_id uuid NOT NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'project_created',
      'status_changed',
      'manager_assigned',
      'service_added',
      'service_updated',
      'budget_updated',
      'schedule_updated'
    )
  ),
  from_status text,
  to_status text,
  from_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  to_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  notes text NOT NULL DEFAULT '',
  CONSTRAINT fk_project_history_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_history_company_project
  ON public.project_history (company_id, project_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS public.delivery_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (
    entity_type IN ('client', 'service', 'project', 'project_service')
  ),
  entity_id uuid NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_delivery_audit_logs_company
  ON public.delivery_audit_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. Integrity Triggers (Same-Company Manager, Project Code, Status Graph, History, Audit)
-- -----------------------------------------------------------------------------

-- Validate assigned_manager_id (clients) & manager_id (projects) belong actively to same company
CREATE OR REPLACE FUNCTION public.validate_company_member_reference()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user_id uuid;
  v_is_valid boolean;
BEGIN
  IF TG_TABLE_NAME = 'clients' THEN
    v_user_id := NEW.assigned_manager_id;
  ELSIF TG_TABLE_NAME = 'projects' THEN
    v_user_id := NEW.manager_id;
  ELSE
    v_user_id := NULL;
  END IF;

  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.company_id = NEW.company_id
      AND cm.user_id = v_user_id
      AND cm.status = 'active'
  ) INTO v_is_valid;

  IF NOT v_is_valid THEN
    RAISE EXCEPTION 'Assigned manager % does not hold an active membership in company %',
      v_user_id, NEW.company_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Normalize & auto-generate project code if omitted
CREATE OR REPLACE FUNCTION public.prepare_project_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.project_code IS NULL OR char_length(trim(NEW.project_code)) = 0 THEN
    NEW.project_code := public.generate_company_project_code(NEW.company_id);
  ELSE
    NEW.project_code := upper(trim(NEW.project_code));
  END IF;

  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

-- Controlled project workflow transitions
CREATE OR REPLACE FUNCTION public.enforce_project_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_allowed boolean := false;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  CASE OLD.status
    WHEN 'Draft' THEN
      v_allowed := NEW.status IN ('Planned', 'Active', 'On Hold', 'Cancelled');
    WHEN 'Planned' THEN
      v_allowed := NEW.status IN ('Active', 'On Hold', 'Cancelled');
    WHEN 'Active' THEN
      v_allowed := NEW.status IN ('On Hold', 'Completed', 'Cancelled');
    WHEN 'On Hold' THEN
      v_allowed := NEW.status IN ('Active', 'Completed', 'Cancelled');
    WHEN 'Completed' THEN
      v_allowed := false;
    WHEN 'Cancelled' THEN
      v_allowed := false;
    ELSE
      v_allowed := false;
  END CASE;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid project status transition from % to %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Default agreed_price & pricing_type_snapshot from service catalog when omitted on insert
CREATE OR REPLACE FUNCTION public.snapshot_project_service_defaults()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_service public.services%ROWTYPE;
BEGIN
  SELECT * INTO v_service
  FROM public.services s
  WHERE s.id = NEW.service_id AND s.company_id = NEW.company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service % not found in company %', NEW.service_id, NEW.company_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.agreed_price IS NULL THEN
    NEW.agreed_price := v_service.default_price;
  END IF;

  IF NEW.pricing_type_snapshot IS NULL OR char_length(trim(NEW.pricing_type_snapshot)) = 0 THEN
    NEW.pricing_type_snapshot := v_service.pricing_type;
  END IF;

  RETURN NEW;
END;
$$;

-- Automatic project lifecycle history tracking
CREATE OR REPLACE FUNCTION public.record_project_lifecycle_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, to_status, to_manager_id, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.id,
      'project_created',
      NEW.status,
      NEW.manager_id,
      COALESCE(auth.uid(), NEW.created_by),
      'Project created with code ' || NEW.project_code
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, from_status, to_status, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.id,
      'status_changed',
      OLD.status,
      NEW.status,
      auth.uid(),
      'Status changed from ' || OLD.status || ' to ' || NEW.status
    );
  END IF;

  IF NEW.manager_id IS DISTINCT FROM OLD.manager_id THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, from_manager_id, to_manager_id, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.id,
      'manager_assigned',
      OLD.manager_id,
      NEW.manager_id,
      auth.uid(),
      CASE WHEN NEW.manager_id IS NULL THEN 'Project manager unassigned' ELSE 'Project manager updated' END
    );
  END IF;

  IF NEW.budget IS DISTINCT FROM OLD.budget THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.id,
      'budget_updated',
      auth.uid(),
      'Budget changed from ' || OLD.budget || ' to ' || NEW.budget
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_project_service_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.project_id,
      'service_added',
      auth.uid(),
      'Service added at agreed price ' || NEW.agreed_price
    );
  ELSIF TG_OP = 'UPDATE' AND (
    NEW.agreed_price IS DISTINCT FROM OLD.agreed_price
    OR NEW.status IS DISTINCT FROM OLD.status
  ) THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, changed_by, notes
    )
    VALUES (
      NEW.company_id,
      NEW.project_id,
      'service_updated',
      auth.uid(),
      'Service updated (status: ' || NEW.status || ', agreed price: ' || NEW.agreed_price || ')'
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Unified Delivery Audit Logger
CREATE OR REPLACE FUNCTION public.audit_delivery_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_entity_type text;
  v_action text;
  v_meta jsonb := '{}'::jsonb;
BEGIN
  v_entity_type := CASE TG_TABLE_NAME
    WHEN 'clients' THEN 'client'
    WHEN 'services' THEN 'service'
    WHEN 'projects' THEN 'project'
    WHEN 'project_services' THEN 'project_service'
    ELSE 'project'
  END;

  IF TG_OP = 'INSERT' THEN
    v_action := v_entity_type || '_created';
    v_meta := jsonb_build_object('new', to_jsonb(NEW));
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := v_entity_type || '_updated';
    v_meta := jsonb_build_object('old_status', to_jsonb(OLD)->>'status', 'new_status', to_jsonb(NEW)->>'status');
  END IF;

  INSERT INTO public.delivery_audit_logs (
    company_id, entity_type, entity_id, action, actor_id, metadata
  )
  VALUES (
    NEW.company_id,
    v_entity_type,
    NEW.id,
    v_action,
    auth.uid(),
    v_meta
  );

  RETURN NEW;
END;
$$;

-- Attach Triggers cleanly
DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_clients_norm_phone ON public.clients;
CREATE TRIGGER trg_clients_norm_phone
  BEFORE INSERT OR UPDATE OF phone ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.sync_normalized_phone();

DROP TRIGGER IF EXISTS trg_clients_validate_manager ON public.clients;
CREATE TRIGGER trg_clients_validate_manager
  BEFORE INSERT OR UPDATE OF assigned_manager_id, company_id ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.validate_company_member_reference();

DROP TRIGGER IF EXISTS trg_clients_audit ON public.clients;
CREATE TRIGGER trg_clients_audit
  AFTER INSERT OR UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.audit_delivery_changes();

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_services_audit ON public.services;
CREATE TRIGGER trg_services_audit
  AFTER INSERT OR UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.audit_delivery_changes();

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_projects_prepare_insert ON public.projects;
CREATE TRIGGER trg_projects_prepare_insert
  BEFORE INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.prepare_project_before_insert();

DROP TRIGGER IF EXISTS trg_projects_validate_manager ON public.projects;
CREATE TRIGGER trg_projects_validate_manager
  BEFORE INSERT OR UPDATE OF manager_id, company_id ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.validate_company_member_reference();

DROP TRIGGER IF EXISTS trg_projects_status_transition ON public.projects;
CREATE TRIGGER trg_projects_status_transition
  BEFORE UPDATE OF status ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.enforce_project_status_transition();

DROP TRIGGER IF EXISTS trg_projects_lifecycle_history ON public.projects;
CREATE TRIGGER trg_projects_lifecycle_history
  AFTER INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.record_project_lifecycle_history();

DROP TRIGGER IF EXISTS trg_projects_audit ON public.projects;
CREATE TRIGGER trg_projects_audit
  AFTER INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.audit_delivery_changes();

DROP TRIGGER IF EXISTS trg_project_services_updated_at ON public.project_services;
CREATE TRIGGER trg_project_services_updated_at
  BEFORE UPDATE ON public.project_services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_project_services_snapshot ON public.project_services;
CREATE TRIGGER trg_project_services_snapshot
  BEFORE INSERT ON public.project_services
  FOR EACH ROW EXECUTE FUNCTION public.snapshot_project_service_defaults();

DROP TRIGGER IF EXISTS trg_project_services_history ON public.project_services;
CREATE TRIGGER trg_project_services_history
  AFTER INSERT OR UPDATE ON public.project_services
  FOR EACH ROW EXECUTE FUNCTION public.record_project_service_history();

DROP TRIGGER IF EXISTS trg_project_services_audit ON public.project_services;
CREATE TRIGGER trg_project_services_audit
  AFTER INSERT OR UPDATE ON public.project_services
  FOR EACH ROW EXECUTE FUNCTION public.audit_delivery_changes();

-- -----------------------------------------------------------------------------
-- 8. Workflow RPCs (Lead Won -> Client Created -> Project Created + Manager Assignment)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_project_manager(
  target_company_id uuid,
  target_project_id uuid,
  target_manager_id uuid,
  assignment_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'projects', 'records', 'Assign')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to assign project manager'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.projects
  SET manager_id = target_manager_id
  WHERE id = target_project_id AND company_id = target_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found in company %', target_company_id;
  END IF;

  IF assignment_notes IS NOT NULL AND char_length(trim(assignment_notes)) > 0 THEN
    INSERT INTO public.project_history (
      company_id, project_id, event_type, to_manager_id, changed_by, notes
    )
    VALUES (
      target_company_id, target_project_id, 'manager_assigned', target_manager_id, auth.uid(), assignment_notes
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_project_manager(uuid, uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_project_manager(uuid, uuid, uuid, text) TO authenticated;

-- Transactional conversion: Won Lead -> Client (deduplicated) -> Optional Initial Project
CREATE OR REPLACE FUNCTION public.convert_won_lead_to_client_and_project(
  target_company_id uuid,
  target_lead_id uuid,
  in_business_category text DEFAULT NULL,
  in_project_name text DEFAULT NULL,
  in_manager_id uuid DEFAULT NULL,
  in_budget numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_existing_client_id uuid;
  v_contact_id uuid;
  v_client_id uuid;
  v_project_id uuid;
  v_conversion_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR (
      public.has_company_permission(target_company_id, 'clients', 'accounts', 'Create')
      AND public.has_company_permission(target_company_id, 'crm', 'leads', 'Edit')
    )
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to convert won lead to client/project'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads l
  WHERE l.id = target_lead_id AND l.company_id = target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead % not found in company %', target_lead_id, target_company_id;
  END IF;

  -- Check if lead already converted to a BusinessClient (prevent duplicate client records!)
  SELECT c.id INTO v_existing_client_id
  FROM public.clients c
  WHERE c.company_id = target_company_id
    AND c.converted_from_lead_id = target_lead_id;

  IF v_existing_client_id IS NOT NULL THEN
    RAISE EXCEPTION 'Client % already exists for converted lead %; duplicate client creation blocked',
      v_existing_client_id, target_lead_id
      USING ERRCODE = 'unique_violation';
  END IF;

  -- Reuse linked contact from lead_contacts if present
  SELECT lc.contact_id INTO v_contact_id
  FROM public.lead_contacts lc
  WHERE lc.company_id = target_company_id AND lc.lead_id = target_lead_id
  ORDER BY lc.created_at ASC
  LIMIT 1;

  INSERT INTO public.clients (
    company_id,
    contact_id,
    converted_from_lead_id,
    client_name,
    contact_person,
    phone,
    email,
    business_category,
    status,
    assigned_manager_id,
    notes,
    created_by
  )
  VALUES (
    target_company_id,
    v_contact_id,
    target_lead_id,
    v_lead.lead_name,
    v_lead.lead_name,
    v_lead.phone,
    v_lead.email,
    in_business_category,
    'Active',
    COALESCE(in_manager_id, v_lead.assigned_to),
    v_lead.notes,
    auth.uid()
  )
  RETURNING id INTO v_client_id;

  -- Record or update CRM conversion history with concrete target_record_id
  SELECT lch.id INTO v_conversion_id
  FROM public.lead_conversion_history lch
  WHERE lch.lead_id = target_lead_id AND lch.target_type = 'BusinessClient';

  IF v_conversion_id IS NULL THEN
    INSERT INTO public.lead_conversion_history (
      company_id, lead_id, target_type, target_record_id, preserved_snapshot, converted_by, notes
    )
    VALUES (
      target_company_id,
      target_lead_id,
      'BusinessClient',
      v_client_id,
      to_jsonb(v_lead),
      auth.uid(),
      'Converted won lead into client record'
    )
    RETURNING id INTO v_conversion_id;
  ELSE
    UPDATE public.lead_conversion_history
    SET target_record_id = v_client_id
    WHERE id = v_conversion_id;
  END IF;

  UPDATE public.leads
  SET status = 'Converted'
  WHERE id = target_lead_id AND company_id = target_company_id;

  IF in_project_name IS NOT NULL AND char_length(trim(in_project_name)) > 0 THEN
    IF NOT (
      public.is_platform_admin()
      OR public.has_company_permission(target_company_id, 'projects', 'records', 'Create')
    ) THEN
      RAISE EXCEPTION 'Insufficient permissions to create project during conversion'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    INSERT INTO public.projects (
      company_id,
      client_id,
      project_name,
      manager_id,
      start_date,
      priority,
      budget,
      status,
      description,
      created_by
    )
    VALUES (
      target_company_id,
      v_client_id,
      trim(in_project_name),
      COALESCE(in_manager_id, v_lead.assigned_to),
      CURRENT_DATE,
      'Medium',
      COALESCE(in_budget, 0),
      'Planned',
      'Created automatically from CRM won lead conversion',
      auth.uid()
    )
    RETURNING id INTO v_project_id;
  END IF;

  RETURN jsonb_build_object(
    'client_id', v_client_id,
    'project_id', v_project_id,
    'conversion_id', v_conversion_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.convert_won_lead_to_client_and_project(uuid, uuid, text, text, uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_won_lead_to_client_and_project(uuid, uuid, text, text, uuid, numeric) TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) on Every Delivery Table
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.clients, public.services, public.projects, public.project_services,
  public.project_code_sequences, public.project_history, public.delivery_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients, public.services, public.projects,
  public.project_services TO authenticated;
GRANT SELECT ON public.project_code_sequences, public.delivery_audit_logs TO authenticated;
GRANT SELECT, INSERT ON public.project_history TO authenticated;

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_code_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_audit_logs ENABLE ROW LEVEL SECURITY;

-- Clients RLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND policyname='clients_select_authorized') THEN
    CREATE POLICY clients_select_authorized ON public.clients FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'View')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND policyname='clients_insert_authorized') THEN
    CREATE POLICY clients_insert_authorized ON public.clients FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND policyname='clients_update_authorized') THEN
    CREATE POLICY clients_update_authorized ON public.clients FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'Edit')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND policyname='clients_delete_authorized') THEN
    CREATE POLICY clients_delete_authorized ON public.clients FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'Delete')
      );
  END IF;
END $$;

-- Services RLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='services' AND policyname='services_select_authorized') THEN
    CREATE POLICY services_select_authorized ON public.services FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'services', 'catalog', 'View')
        OR (
          public.is_active_company_member(company_id)
          AND public.is_company_module_enabled(company_id, 'projects')
          AND public.has_company_permission(company_id, 'projects', 'records', 'View')
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='services' AND policyname='services_manage_authorized') THEN
    CREATE POLICY services_manage_authorized ON public.services FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'services', 'catalog', 'Manage')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'services', 'catalog', 'Manage')
      );
  END IF;
END $$;

-- Projects RLS (Permission + Scope enforced: Assigned / Own / Team / Department / Entire Company)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='projects' AND policyname='projects_select_scoped') THEN
    CREATE POLICY projects_select_scoped ON public.projects FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'projects', 'records', 'View', created_by, manager_id, NULL, NULL, NULL, NULL, false
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='projects' AND policyname='projects_insert_authorized') THEN
    CREATE POLICY projects_insert_authorized ON public.projects FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'projects', 'records', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='projects' AND policyname='projects_update_scoped') THEN
    CREATE POLICY projects_update_scoped ON public.projects FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'projects', 'records', 'Edit', created_by, manager_id, NULL, NULL, NULL, NULL, false
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'projects', 'records', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='projects' AND policyname='projects_delete_scoped') THEN
    CREATE POLICY projects_delete_scoped ON public.projects FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'projects', 'records', 'Delete', created_by, manager_id, NULL, NULL, NULL, NULL, false
        )
      );
  END IF;
END $$;

-- Project Services RLS (Scoped via parent project access + permission checks)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_services' AND policyname='project_services_select_scoped') THEN
    CREATE POLICY project_services_select_scoped ON public.project_services FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.projects p
          WHERE p.id = project_services.project_id
            AND p.company_id = project_services.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'View', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_services' AND policyname='project_services_insert_authorized') THEN
    CREATE POLICY project_services_insert_authorized ON public.project_services FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.projects p
          WHERE p.id = project_services.project_id
            AND p.company_id = project_services.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'Edit', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_services' AND policyname='project_services_update_authorized') THEN
    CREATE POLICY project_services_update_authorized ON public.project_services FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.projects p
          WHERE p.id = project_services.project_id
            AND p.company_id = project_services.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'Edit', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.projects p
          WHERE p.id = project_services.project_id
            AND p.company_id = project_services.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'Edit', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_services' AND policyname='project_services_delete_authorized') THEN
    CREATE POLICY project_services_delete_authorized ON public.project_services FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.projects p
          WHERE p.id = project_services.project_id
            AND p.company_id = project_services.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'Edit', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      );
  END IF;
END $$;

-- Sequences, Project History & Delivery Audit Logs RLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_code_sequences' AND policyname='project_code_sequences_select_member') THEN
    CREATE POLICY project_code_sequences_select_member ON public.project_code_sequences FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_history' AND policyname='project_history_select_scoped') THEN
    CREATE POLICY project_history_select_scoped ON public.project_history FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.projects p
          WHERE p.id = project_history.project_id
            AND p.company_id = project_history.company_id
            AND public.can_access_scoped_record(
              p.company_id, 'projects', 'records', 'View', p.created_by, p.manager_id, NULL, NULL, NULL, NULL, false
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='project_history' AND policyname='project_history_insert_authorized') THEN
    CREATE POLICY project_history_insert_authorized ON public.project_history FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'projects', 'records', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='delivery_audit_logs' AND policyname='delivery_audit_logs_select_authorized') THEN
    CREATE POLICY delivery_audit_logs_select_authorized ON public.delivery_audit_logs FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'projects', 'records', 'View')
        OR public.has_company_permission(company_id, 'clients', 'accounts', 'View')
      );
  END IF;
END $$;

COMMIT;
