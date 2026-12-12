-- =============================================================================
-- Migration: 20261213014000_tasks_and_workflow_engine_schema.sql
-- Purpose:   Step 15.13 - Task Management & Configurable Workflow Engine
--            - Creates tasks, task_assignments, task_dependencies, task_comments,
--              task_assignment_history, task_submissions, task_submission_files,
--              task_approvals, task_revisions, workflow_templates,
--              workflow_template_steps, task_workflow_instances,
--              task_workflow_history, task_audit_logs
--            - Prevents circular dependencies & enforces multi-employee checks
--            - Separates task_status from approval_status; preserves submission versions
--            - Enforces RLS with existing RBAC and scope functions
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Configurable Workflow Templates & Steps (Referenced by tasks & instances)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  service_id uuid,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  auto_advance_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_workflow_templates_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_workflow_templates_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workflow_templates_company_name
  ON public.workflow_templates (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.workflow_template_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  template_id uuid NOT NULL,
  step_order integer NOT NULL CHECK (step_order > 0),
  step_name text NOT NULL CHECK (char_length(trim(step_name)) > 0),
  task_type text NOT NULL DEFAULT 'Deliverable' CHECK (
    task_type IN ('Deliverable', 'Milestone', 'Review', 'Approval', 'Revision', 'Admin', 'Custom')
  ),
  requires_approval boolean NOT NULL DEFAULT false,
  auto_advance_on_complete boolean NOT NULL DEFAULT false,
  depends_on_previous_step boolean NOT NULL DEFAULT true,
  default_responsibility_type text NOT NULL DEFAULT 'Owner' CHECK (
    default_responsibility_type IN ('Owner', 'Contributor', 'Reviewer', 'Approver')
  ),
  estimated_hours numeric(8, 2) CHECK (estimated_hours IS NULL OR estimated_hours >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_wf_steps_template_company
    FOREIGN KEY (template_id, company_id) REFERENCES public.workflow_templates(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_wf_steps_id_company UNIQUE (id, company_id),
  CONSTRAINT uq_wf_steps_template_order UNIQUE (template_id, step_order)
);

CREATE TABLE IF NOT EXISTS public.task_workflow_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  project_id uuid NOT NULL,
  project_service_id uuid,
  template_id uuid NOT NULL,
  current_step_id uuid,
  status text NOT NULL DEFAULT 'Not Started' CHECK (
    status IN ('Not Started', 'In Progress', 'Awaiting Approval', 'Completed', 'Paused', 'Cancelled')
  ),
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_wf_inst_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_wf_inst_proj_service_company
    FOREIGN KEY (project_service_id, company_id) REFERENCES public.project_services(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_wf_inst_template_company
    FOREIGN KEY (template_id, company_id) REFERENCES public.workflow_templates(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_wf_inst_current_step_company
    FOREIGN KEY (current_step_id, company_id) REFERENCES public.workflow_template_steps(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_wf_instances_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_wf_instances_company_project
  ON public.task_workflow_instances (company_id, project_id);

-- -----------------------------------------------------------------------------
-- 2. Tasks & Collaboration Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  project_service_id uuid,
  parent_task_id uuid,
  workflow_instance_id uuid,
  workflow_step_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  description text NOT NULL DEFAULT '',
  task_type text NOT NULL DEFAULT 'Deliverable' CHECK (
    task_type IN ('Deliverable', 'Milestone', 'Review', 'Approval', 'Revision', 'Admin', 'Custom')
  ),
  priority text NOT NULL DEFAULT 'Medium' CHECK (
    priority IN ('Low', 'Medium', 'High', 'Urgent')
  ),
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'In Progress', 'Submitted', 'Revision Required', 'Completed', 'Cancelled')
  ),
  start_date date,
  deadline timestamptz,
  estimated_hours numeric(8, 2) CHECK (estimated_hours IS NULL OR estimated_hours >= 0),
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_tasks_no_self_parent CHECK (parent_task_id IS NULL OR parent_task_id <> id),
  CONSTRAINT fk_tasks_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_proj_service_company
    FOREIGN KEY (project_service_id, company_id) REFERENCES public.project_services(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_parent_company
    FOREIGN KEY (parent_task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_wf_instance_company
    FOREIGN KEY (workflow_instance_id, company_id) REFERENCES public.task_workflow_instances(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_wf_step_company
    FOREIGN KEY (workflow_step_id, company_id) REFERENCES public.workflow_template_steps(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_tasks_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_tasks_company_project
  ON public.tasks (company_id, project_id, status);

CREATE INDEX IF NOT EXISTS idx_tasks_company_deadline
  ON public.tasks (company_id, deadline)
  WHERE status NOT IN ('Completed', 'Cancelled');

CREATE TABLE IF NOT EXISTS public.task_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  responsibility_type text NOT NULL DEFAULT 'Owner' CHECK (
    responsibility_type IN ('Owner', 'Contributor', 'Reviewer', 'Approver')
  ),
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  status text NOT NULL DEFAULT 'Active' CHECK (
    status IN ('Active', 'Removed', 'Completed')
  ),
  CONSTRAINT fk_task_assign_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_task_assign_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_task_assignments_task_member UNIQUE (task_id, membership_id)
);

CREATE INDEX IF NOT EXISTS idx_task_assignments_company_member
  ON public.task_assignments (company_id, membership_id, status);

CREATE TABLE IF NOT EXISTS public.task_dependencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  depends_on_task_id uuid NOT NULL,
  dependency_type text NOT NULL DEFAULT 'Finish-to-Start' CHECK (
    dependency_type IN ('Finish-to-Start', 'Start-to-Start', 'Approval-Required')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_task_dep_no_self CHECK (task_id <> depends_on_task_id),
  CONSTRAINT fk_task_dep_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_task_dep_parent_company
    FOREIGN KEY (depends_on_task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_task_dependencies_pair UNIQUE (task_id, depends_on_task_id)
);

CREATE TABLE IF NOT EXISTS public.task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  comment text NOT NULL CHECK (char_length(trim(comment)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_task_comments_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_comments_company_task
  ON public.task_comments (company_id, task_id, created_at);

CREATE TABLE IF NOT EXISTS public.task_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  from_membership_id uuid,
  to_membership_id uuid,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_task_assign_hist_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_task_assign_hist_from_company
    FOREIGN KEY (from_membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_task_assign_hist_to_company
    FOREIGN KEY (to_membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE SET NULL
);

-- -----------------------------------------------------------------------------
-- 3. Task Submissions, Files, Approvals & Revisions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.task_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submission_version integer NOT NULL CHECK (submission_version > 0),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Submitted' CHECK (
    status IN ('Submitted', 'Under Review', 'Superseded', 'Approved', 'Revision Requested', 'Rejected')
  ),
  submitted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_task_submissions_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_task_submissions_task_version UNIQUE (task_id, submission_version),
  CONSTRAINT uq_task_submissions_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_task_submissions_company_task
  ON public.task_submissions (company_id, task_id, submission_version DESC);

CREATE TABLE IF NOT EXISTS public.task_submission_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  submission_id uuid NOT NULL,
  file_record_id uuid, -- Reserved FK reference for future Documents module
  file_name text NOT NULL DEFAULT '',
  mime_type text NOT NULL DEFAULT '',
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_task_sub_files_submission_company
    FOREIGN KEY (submission_id, company_id) REFERENCES public.task_submissions(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.task_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  submission_id uuid NOT NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Pending Review' CHECK (
    status IN ('Pending Review', 'Approved', 'Revision Requested', 'Rejected')
  ),
  comments text NOT NULL DEFAULT '',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_task_approvals_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_task_approvals_sub_company
    FOREIGN KEY (submission_id, company_id) REFERENCES public.task_submissions(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_task_approvals_submission UNIQUE (submission_id)
);

CREATE INDEX IF NOT EXISTS idx_task_approvals_company_status
  ON public.task_approvals (company_id, status);

CREATE TABLE IF NOT EXISTS public.task_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  task_id uuid NOT NULL,
  submission_id uuid NOT NULL,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revision_reason text NOT NULL CHECK (char_length(trim(revision_reason)) > 0),
  revision_number integer NOT NULL CHECK (revision_number > 0),
  status text NOT NULL DEFAULT 'Open' CHECK (
    status IN ('Open', 'In Progress', 'Resubmitted', 'Resolved')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  CONSTRAINT fk_task_revisions_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_task_revisions_sub_company
    FOREIGN KEY (submission_id, company_id) REFERENCES public.task_submissions(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_task_revisions_task_num UNIQUE (task_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.task_workflow_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  workflow_instance_id uuid NOT NULL,
  task_id uuid,
  from_step_id uuid,
  to_step_id uuid,
  event_type text NOT NULL CHECK (
    event_type IN ('workflow_started', 'step_activated', 'step_completed', 'approval_gate_passed', 'workflow_completed', 'workflow_paused')
  ),
  transition_mode text NOT NULL DEFAULT 'Manual' CHECK (
    transition_mode IN ('Manual', 'Automatic')
  ),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_wf_hist_inst_company
    FOREIGN KEY (workflow_instance_id, company_id) REFERENCES public.task_workflow_instances(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_wf_hist_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.task_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (
    entity_type IN ('task', 'task_assignment', 'task_submission', 'task_approval', 'task_revision', 'workflow_instance')
  ),
  entity_id uuid NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_task_audit_logs_company
  ON public.task_audit_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Validation Triggers (Membership, Project-Service Alignment, Cycles, Versions)
-- -----------------------------------------------------------------------------

-- Ensure task.project_service_id belongs to task.project_id if supplied
CREATE OR REPLACE FUNCTION public.validate_task_project_service_match()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_ps_project_id uuid;
BEGIN
  IF NEW.project_service_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT ps.project_id INTO v_ps_project_id
  FROM public.project_services ps
  WHERE ps.id = NEW.project_service_id AND ps.company_id = NEW.company_id;

  IF v_ps_project_id IS DISTINCT FROM NEW.project_id THEN
    RAISE EXCEPTION 'Project service % does not belong to project %',
      NEW.project_service_id, NEW.project_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure assigned membership is active in the same company
CREATE OR REPLACE FUNCTION public.validate_task_assignment_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_active boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.id = NEW.membership_id
      AND cm.company_id = NEW.company_id
      AND cm.status = 'active'
  ) INTO v_active;

  IF NOT v_active THEN
    RAISE EXCEPTION 'Membership % is not active in company %',
      NEW.membership_id, NEW.company_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Prevent circular dependencies via recursive graph walk
CREATE OR REPLACE FUNCTION public.prevent_circular_task_dependency()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_has_cycle boolean;
BEGIN
  IF NEW.task_id = NEW.depends_on_task_id THEN
    RAISE EXCEPTION 'A task cannot depend on itself'
      USING ERRCODE = 'check_violation';
  END IF;

  WITH RECURSIVE upstream AS (
    SELECT td.depends_on_task_id AS ancestor_id
    FROM public.task_dependencies td
    WHERE td.task_id = NEW.depends_on_task_id
      AND td.company_id = NEW.company_id
    UNION
    SELECT td.depends_on_task_id
    FROM public.task_dependencies td
    JOIN upstream u ON td.task_id = u.ancestor_id
    WHERE td.company_id = NEW.company_id
  )
  SELECT EXISTS (
    SELECT 1 FROM upstream WHERE ancestor_id = NEW.task_id
  ) INTO v_has_cycle;

  IF v_has_cycle THEN
    RAISE EXCEPTION 'Circular task dependency detected involving task % and %',
      NEW.task_id, NEW.depends_on_task_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Auto-set completed_at on Completed status transitions
CREATE OR REPLACE FUNCTION public.sync_task_completed_timestamp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'Completed' AND OLD.status IS DISTINCT FROM 'Completed' THEN
    NEW.completed_at := COALESCE(NEW.completed_at, timezone('utc', now()));
  ELSIF NEW.status <> 'Completed' AND OLD.status = 'Completed' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- Audit Trigger for Tasks & Approvals
CREATE OR REPLACE FUNCTION public.audit_task_workflow_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_entity text := CASE TG_TABLE_NAME
    WHEN 'tasks' THEN 'task'
    WHEN 'task_assignments' THEN 'task_assignment'
    WHEN 'task_submissions' THEN 'task_submission'
    WHEN 'task_approvals' THEN 'task_approval'
    WHEN 'task_revisions' THEN 'task_revision'
    WHEN 'task_workflow_instances' THEN 'workflow_instance'
    ELSE 'task'
  END;
  v_action text;
BEGIN
  v_action := v_entity || CASE TG_OP WHEN 'INSERT' THEN '_created' ELSE '_updated' END;

  INSERT INTO public.task_audit_logs (
    company_id, entity_type, entity_id, action, actor_id, metadata
  )
  VALUES (
    NEW.company_id,
    v_entity,
    NEW.id,
    v_action,
    auth.uid(),
    jsonb_build_object('status', to_jsonb(NEW)->>'status')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workflow_templates_updated_at ON public.workflow_templates;
CREATE TRIGGER trg_workflow_templates_updated_at
  BEFORE UPDATE ON public.workflow_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_wf_instances_updated_at ON public.task_workflow_instances;
CREATE TRIGGER trg_wf_instances_updated_at
  BEFORE UPDATE ON public.task_workflow_instances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_validate_project_service ON public.tasks;
CREATE TRIGGER trg_tasks_validate_project_service
  BEFORE INSERT OR UPDATE OF project_id, project_service_id ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.validate_task_project_service_match();

DROP TRIGGER IF EXISTS trg_tasks_completed_ts ON public.tasks;
CREATE TRIGGER trg_tasks_completed_ts
  BEFORE UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.sync_task_completed_timestamp();

DROP TRIGGER IF EXISTS trg_tasks_audit ON public.tasks;
CREATE TRIGGER trg_tasks_audit
  AFTER INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.audit_task_workflow_changes();

DROP TRIGGER IF EXISTS trg_task_assignments_validate ON public.task_assignments;
CREATE TRIGGER trg_task_assignments_validate
  BEFORE INSERT OR UPDATE OF membership_id, company_id ON public.task_assignments
  FOR EACH ROW EXECUTE FUNCTION public.validate_task_assignment_membership();

DROP TRIGGER IF EXISTS trg_task_dependencies_no_cycle ON public.task_dependencies;
CREATE TRIGGER trg_task_dependencies_no_cycle
  BEFORE INSERT OR UPDATE ON public.task_dependencies
  FOR EACH ROW EXECUTE FUNCTION public.prevent_circular_task_dependency();

DROP TRIGGER IF EXISTS trg_task_submissions_audit ON public.task_submissions;
CREATE TRIGGER trg_task_submissions_audit
  AFTER INSERT OR UPDATE ON public.task_submissions
  FOR EACH ROW EXECUTE FUNCTION public.audit_task_workflow_changes();

DROP TRIGGER IF EXISTS trg_task_approvals_audit ON public.task_approvals;
CREATE TRIGGER trg_task_approvals_audit
  AFTER INSERT OR UPDATE ON public.task_approvals
  FOR EACH ROW EXECUTE FUNCTION public.audit_task_workflow_changes();

-- -----------------------------------------------------------------------------
-- 5. Security Helper & Transactional Task/Workflow RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_user_assigned_to_task(
  target_company_id uuid,
  target_task_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.task_assignments ta
    JOIN public.company_memberships cm
      ON cm.id = ta.membership_id
     AND cm.company_id = ta.company_id
    WHERE ta.company_id = target_company_id
      AND ta.task_id = target_task_id
      AND ta.status IN ('Active', 'Completed')
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_user_assigned_to_task(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_user_assigned_to_task(uuid, uuid) TO authenticated;

-- Assign or reassign a task safely
CREATE OR REPLACE FUNCTION public.assign_task_member(
  target_company_id uuid,
  target_task_id uuid,
  target_membership_id uuid,
  in_responsibility_type text DEFAULT 'Owner',
  replace_from_membership_id uuid DEFAULT NULL,
  assignment_reason text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_assign_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'tasks', 'records', 'Assign')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to assign tasks'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = target_task_id AND t.company_id = target_company_id
  ) THEN
    RAISE EXCEPTION 'Task not found in company %', target_company_id;
  END IF;

  IF replace_from_membership_id IS NOT NULL THEN
    UPDATE public.task_assignments
    SET status = 'Removed'
    WHERE company_id = target_company_id
      AND task_id = target_task_id
      AND membership_id = replace_from_membership_id;
  END IF;

  INSERT INTO public.task_assignments (
    company_id, task_id, membership_id, assigned_by, responsibility_type, status
  )
  VALUES (
    target_company_id, target_task_id, target_membership_id, auth.uid(),
    COALESCE(in_responsibility_type, 'Owner'), 'Active'
  )
  ON CONFLICT (task_id, membership_id) DO UPDATE
    SET responsibility_type = EXCLUDED.responsibility_type,
        status = 'Active',
        assigned_by = auth.uid(),
        assigned_at = timezone('utc', now())
  RETURNING id INTO v_assign_id;

  INSERT INTO public.task_assignment_history (
    company_id, task_id, from_membership_id, to_membership_id, changed_by, reason
  )
  VALUES (
    target_company_id,
    target_task_id,
    replace_from_membership_id,
    target_membership_id,
    auth.uid(),
    COALESCE(assignment_reason, '')
  );

  RETURN v_assign_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_task_member(uuid, uuid, uuid, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_task_member(uuid, uuid, uuid, text, uuid, text) TO authenticated;

-- Immutable versioned task submission + dependency check + Pending Review approval row
CREATE OR REPLACE FUNCTION public.submit_task_work(
  target_company_id uuid,
  target_task_id uuid,
  submission_description text,
  attachment_files jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_is_assigned boolean;
  v_can_submit boolean;
  v_next_version integer;
  v_submission_id uuid;
  v_unmet_dep text;
  v_file jsonb;
BEGIN
  v_is_assigned := public.is_user_assigned_to_task(target_company_id, target_task_id);
  v_can_submit := public.is_platform_admin()
    OR (
      v_is_assigned
      AND public.has_company_permission(target_company_id, 'tasks', 'submissions', 'Create')
    )
    OR public.has_company_permission(target_company_id, 'tasks', 'records', 'Assign');

  IF NOT v_can_submit THEN
    RAISE EXCEPTION 'Only authorized assignees or managers can submit task work'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_task
  FROM public.tasks t
  WHERE t.id = target_task_id AND t.company_id = target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found in company';
  END IF;

  IF v_task.status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot submit work for a cancelled task';
  END IF;

  -- Check Finish-to-Start / Approval-Required dependencies
  SELECT parent_t.title INTO v_unmet_dep
  FROM public.task_dependencies td
  JOIN public.tasks parent_t
    ON parent_t.id = td.depends_on_task_id
   AND parent_t.company_id = td.company_id
  WHERE td.company_id = target_company_id
    AND td.task_id = target_task_id
    AND td.dependency_type IN ('Finish-to-Start', 'Approval-Required')
    AND parent_t.status <> 'Completed'
  LIMIT 1;

  IF v_unmet_dep IS NOT NULL THEN
    RAISE EXCEPTION 'Blocked by unfinished prerequisite task: %', v_unmet_dep
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT COALESCE(MAX(ts.submission_version), 0) + 1
  INTO v_next_version
  FROM public.task_submissions ts
  WHERE ts.task_id = target_task_id AND ts.company_id = target_company_id;

  -- Mark prior Submitted rows as Superseded (never overwrite history!)
  UPDATE public.task_submissions
  SET status = 'Superseded'
  WHERE company_id = target_company_id
    AND task_id = target_task_id
    AND status IN ('Submitted', 'Under Review');

  INSERT INTO public.task_submissions (
    company_id, task_id, submitted_by, submission_version, description, status
  )
  VALUES (
    target_company_id, target_task_id, auth.uid(), v_next_version,
    COALESCE(submission_description, ''), 'Submitted'
  )
  RETURNING id INTO v_submission_id;

  FOR v_file IN SELECT * FROM jsonb_array_elements(COALESCE(attachment_files, '[]'::jsonb))
  LOOP
    INSERT INTO public.task_submission_files (
      company_id, submission_id, file_record_id, file_name, mime_type, file_size_bytes
    )
    VALUES (
      target_company_id,
      v_submission_id,
      NULLIF(v_file->>'file_record_id', '')::uuid,
      COALESCE(v_file->>'file_name', ''),
      COALESCE(v_file->>'mime_type', ''),
      NULLIF(v_file->>'file_size_bytes', '')::bigint
    );
  END LOOP;

  INSERT INTO public.task_approvals (
    company_id, task_id, submission_id, status
  )
  VALUES (
    target_company_id, target_task_id, v_submission_id, 'Pending Review'
  );

  -- Close out open revision requests as Resubmitted
  UPDATE public.task_revisions
  SET status = 'Resubmitted',
      completed_at = timezone('utc', now())
  WHERE company_id = target_company_id
    AND task_id = target_task_id
    AND status IN ('Open', 'In Progress');

  UPDATE public.tasks
  SET status = 'Submitted'
  WHERE id = target_task_id AND company_id = target_company_id;

  RETURN v_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_task_work(uuid, uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_task_work(uuid, uuid, text, jsonb) TO authenticated;

-- Review submission (Approval status independent of task status + revision history + auto-advance support)
CREATE OR REPLACE FUNCTION public.review_task_submission(
  target_company_id uuid,
  target_submission_id uuid,
  decision_status text,
  review_comments text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_sub public.task_submissions%ROWTYPE;
  v_next_rev integer;
  v_task public.tasks%ROWTYPE;
  v_step public.workflow_template_steps%ROWTYPE;
  v_next_step public.workflow_template_steps%ROWTYPE;
BEGIN
  IF decision_status NOT IN ('Approved', 'Revision Requested', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid approval status: %', decision_status;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'tasks', 'submissions', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to approve or request revisions on submissions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_sub
  FROM public.task_submissions ts
  WHERE ts.id = target_submission_id AND ts.company_id = target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found in company';
  END IF;

  -- Prevent self-approval of own work submission (except Platform Admin)
  IF NOT public.is_platform_admin() AND v_sub.submitted_by = auth.uid() THEN
    RAISE EXCEPTION 'Employees or submitters cannot approve their own task submission'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.task_approvals
  SET status = decision_status,
      reviewed_by = auth.uid(),
      comments = COALESCE(review_comments, ''),
      reviewed_at = timezone('utc', now())
  WHERE submission_id = target_submission_id AND company_id = target_company_id;

  UPDATE public.task_submissions
  SET status = decision_status
  WHERE id = target_submission_id AND company_id = target_company_id;

  SELECT * INTO v_task
  FROM public.tasks t
  WHERE t.id = v_sub.task_id AND t.company_id = target_company_id;

  IF decision_status = 'Approved' THEN
    UPDATE public.tasks
    SET status = 'Completed'
    WHERE id = v_sub.task_id AND company_id = target_company_id;

    UPDATE public.task_revisions
    SET status = 'Resolved',
        completed_at = COALESCE(completed_at, timezone('utc', now()))
    WHERE company_id = target_company_id AND task_id = v_sub.task_id AND status <> 'Resolved';

    -- Authorized automatic workflow progression only if configured on workflow step
    IF v_task.workflow_instance_id IS NOT NULL AND v_task.workflow_step_id IS NOT NULL THEN
      SELECT * INTO v_step
      FROM public.workflow_template_steps
      WHERE id = v_task.workflow_step_id AND company_id = target_company_id;

      IF FOUND AND v_step.auto_advance_on_complete THEN
        SELECT * INTO v_next_step
        FROM public.workflow_template_steps
        WHERE template_id = v_step.template_id
          AND company_id = target_company_id
          AND step_order > v_step.step_order
        ORDER BY step_order ASC
        LIMIT 1;

        IF FOUND THEN
          UPDATE public.task_workflow_instances
          SET current_step_id = v_next_step.id,
              status = 'In Progress'
          WHERE id = v_task.workflow_instance_id AND company_id = target_company_id;

          INSERT INTO public.task_workflow_history (
            company_id, workflow_instance_id, task_id, from_step_id, to_step_id,
            event_type, transition_mode, actor_id, notes
          )
          VALUES (
            target_company_id, v_task.workflow_instance_id, v_task.id,
            v_step.id, v_next_step.id, 'step_completed', 'Automatic', auth.uid(),
            'Auto-advanced workflow after submission approval'
          );
        ELSE
          UPDATE public.task_workflow_instances
          SET status = 'Completed',
              completed_at = timezone('utc', now())
          WHERE id = v_task.workflow_instance_id AND company_id = target_company_id;
        END IF;
      END IF;
    END IF;
  ELSIF decision_status = 'Revision Requested' THEN
    SELECT COALESCE(MAX(tr.revision_number), 0) + 1
    INTO v_next_rev
    FROM public.task_revisions tr
    WHERE tr.task_id = v_sub.task_id AND tr.company_id = target_company_id;

    INSERT INTO public.task_revisions (
      company_id, task_id, submission_id, requested_by, revision_reason, revision_number, status
    )
    VALUES (
      target_company_id,
      v_sub.task_id,
      target_submission_id,
      auth.uid(),
      COALESCE(NULLIF(trim(review_comments), ''), 'Revision requested during review'),
      v_next_rev,
      'Open'
    );

    UPDATE public.tasks
    SET status = 'Revision Required'
    WHERE id = v_sub.task_id AND company_id = target_company_id;
  ELSE
    UPDATE public.tasks
    SET status = 'Pending'
    WHERE id = v_sub.task_id AND company_id = target_company_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_task_submission(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_task_submission(uuid, uuid, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) on Every Task & Workflow Table
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.tasks, public.task_assignments, public.task_dependencies,
  public.task_comments, public.task_assignment_history, public.task_submissions,
  public.task_submission_files, public.task_approvals, public.task_revisions,
  public.workflow_templates, public.workflow_template_steps,
  public.task_workflow_instances, public.task_workflow_history,
  public.task_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks, public.task_assignments,
  public.task_dependencies, public.task_comments, public.workflow_templates,
  public.workflow_template_steps, public.task_workflow_instances TO authenticated;
GRANT SELECT, INSERT ON public.task_assignment_history, public.task_submissions,
  public.task_submission_files, public.task_workflow_history TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.task_approvals, public.task_revisions TO authenticated;
GRANT SELECT ON public.task_audit_logs TO authenticated;

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_template_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_workflow_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_workflow_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_audit_logs ENABLE ROW LEVEL SECURITY;

-- Tasks RLS (permission + scope + multi-employee task_assignments check)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tasks' AND policyname='tasks_select_scoped') THEN
    CREATE POLICY tasks_select_scoped ON public.tasks FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'tasks', 'records', 'View', created_by, NULL, NULL, NULL, NULL, NULL, false
        )
        OR (
          public.has_company_permission(company_id, 'tasks', 'records', 'View')
          AND public.is_user_assigned_to_task(company_id, id)
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tasks' AND policyname='tasks_insert_authorized') THEN
    CREATE POLICY tasks_insert_authorized ON public.tasks FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tasks' AND policyname='tasks_update_scoped') THEN
    CREATE POLICY tasks_update_scoped ON public.tasks FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.can_access_scoped_record(
          company_id, 'tasks', 'records', 'Edit', created_by, NULL, NULL, NULL, NULL, NULL, false
        )
        OR (
          public.has_company_permission(company_id, 'tasks', 'records', 'Edit')
          AND public.is_user_assigned_to_task(company_id, id)
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Edit')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tasks' AND policyname='tasks_delete_authorized') THEN
    CREATE POLICY tasks_delete_authorized ON public.tasks FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Delete')
      );
  END IF;
END $$;

-- Assignments, Dependencies, Assignment History (Manager/Assign writes; task-scoped reads)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_assignments' AND policyname='task_assignments_select') THEN
    CREATE POLICY task_assignments_select ON public.task_assignments FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign')
        OR public.is_user_assigned_to_task(company_id, task_id)
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_assignments' AND policyname='task_assignments_write') THEN
    CREATE POLICY task_assignments_write ON public.task_assignments FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_dependencies' AND policyname='task_dependencies_select') THEN
    CREATE POLICY task_dependencies_select ON public.task_dependencies FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'View'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_dependencies' AND policyname='task_dependencies_write') THEN
    CREATE POLICY task_dependencies_write ON public.task_dependencies FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_assignment_history' AND policyname='task_assignment_history_select') THEN
    CREATE POLICY task_assignment_history_select ON public.task_assignment_history FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'View'));
  END IF;
END $$;

-- Comments, Submissions, Files, Approvals & Revisions
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_comments' AND policyname='task_comments_select') THEN
    CREATE POLICY task_comments_select ON public.task_comments FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign')
        OR (public.has_company_permission(company_id, 'tasks', 'records', 'View') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_comments' AND policyname='task_comments_insert') THEN
    CREATE POLICY task_comments_insert ON public.task_comments FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign')
        OR (public.has_company_permission(company_id, 'tasks', 'records', 'Edit') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_submissions' AND policyname='task_submissions_select') THEN
    CREATE POLICY task_submissions_select ON public.task_submissions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve')
        OR (public.has_company_permission(company_id, 'tasks', 'submissions', 'View') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_submissions' AND policyname='task_submissions_insert') THEN
    CREATE POLICY task_submissions_insert ON public.task_submissions FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR (public.has_company_permission(company_id, 'tasks', 'submissions', 'Create') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_submission_files' AND policyname='task_submission_files_select') THEN
    CREATE POLICY task_submission_files_select ON public.task_submission_files FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.task_submissions ts
          WHERE ts.id = task_submission_files.submission_id
            AND ts.company_id = task_submission_files.company_id
            AND (
              public.has_company_permission(ts.company_id, 'tasks', 'submissions', 'Approve')
              OR (public.has_company_permission(ts.company_id, 'tasks', 'submissions', 'View') AND public.is_user_assigned_to_task(ts.company_id, ts.task_id))
            )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_approvals' AND policyname='task_approvals_select') THEN
    CREATE POLICY task_approvals_select ON public.task_approvals FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve')
        OR (public.has_company_permission(company_id, 'tasks', 'submissions', 'View') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_approvals' AND policyname='task_approvals_write') THEN
    CREATE POLICY task_approvals_write ON public.task_approvals FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_revisions' AND policyname='task_revisions_select') THEN
    CREATE POLICY task_revisions_select ON public.task_revisions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve')
        OR (public.has_company_permission(company_id, 'tasks', 'submissions', 'View') AND public.is_user_assigned_to_task(company_id, task_id))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_revisions' AND policyname='task_revisions_write') THEN
    CREATE POLICY task_revisions_write ON public.task_revisions FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Approve'));
  END IF;
END $$;

-- Workflow Configuration, Instances, History & Audit Logs
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workflow_templates' AND policyname='wf_templates_select') THEN
    CREATE POLICY wf_templates_select ON public.workflow_templates FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, 'tasks')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workflow_templates' AND policyname='wf_templates_write') THEN
    CREATE POLICY wf_templates_write ON public.workflow_templates FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workflow_template_steps' AND policyname='wf_steps_select') THEN
    CREATE POLICY wf_steps_select ON public.workflow_template_steps FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, 'tasks')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workflow_template_steps' AND policyname='wf_steps_write') THEN
    CREATE POLICY wf_steps_write ON public.workflow_template_steps FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Create'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_workflow_instances' AND policyname='wf_instances_select') THEN
    CREATE POLICY wf_instances_select ON public.task_workflow_instances FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_workflow_instances' AND policyname='wf_instances_write') THEN
    CREATE POLICY wf_instances_write ON public.task_workflow_instances FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Edit'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_workflow_history' AND policyname='wf_history_select') THEN
    CREATE POLICY wf_history_select ON public.task_workflow_history FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'View'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_audit_logs' AND policyname='task_audit_logs_select') THEN
    CREATE POLICY task_audit_logs_select ON public.task_audit_logs FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'tasks', 'records', 'Assign'));
  END IF;
END $$;

COMMIT;
