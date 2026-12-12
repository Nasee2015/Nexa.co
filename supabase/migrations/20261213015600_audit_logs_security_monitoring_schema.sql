-- =============================================================================
-- Migration: 20261213015600_audit_logs_security_monitoring_schema.sql
-- Purpose:   Step 15.21 — Unified Immutable Audit Logs, Sensitive Data
--            Sanitization, Trusted DB Audit Triggers, Login/Security Event
--            Monitoring, and Session Access Verification.
-- Notes:     - Builds non-destructively on Steps 15.8–15.20.
--            - Never modifies or drops existing tables or historical data.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Sensitive Payload Sanitizer (Never store passwords, tokens, or secrets)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sanitize_audit_payload(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_result jsonb;
  v_item jsonb;
  v_key text;
  v_val jsonb;
BEGIN
  IF p_payload IS NULL THEN
    RETURN NULL;
  END IF;

  IF jsonb_typeof(p_payload) = 'object' THEN
    v_result := '{}'::jsonb;
    FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_payload)
    LOOP
      IF lower(v_key) ~ '(password|passcode|token|secret|api_key|service_role|authorization|cookie|private_key|session_key|otp|credential|refresh_token|access_token)' THEN
        v_result := v_result || jsonb_build_object(v_key, '[REDACTED]'::jsonb);
      ELSE
        v_result := v_result || jsonb_build_object(v_key, public.sanitize_audit_payload(v_val));
      END IF;
    END LOOP;
    RETURN v_result;
  ELSIF jsonb_typeof(p_payload) = 'array' THEN
    v_result := '[]'::jsonb;
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_payload)
    LOOP
      v_result := v_result || jsonb_build_array(public.sanitize_audit_payload(v_item));
    END LOOP;
    RETURN v_result;
  ELSE
    RETURN p_payload;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Unified Immutable audit_logs Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NULL REFERENCES public.companies(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created
  ON public.audit_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_module_action
  ON public.audit_logs (module, action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_record
  ON public.audit_logs (record_type, record_id);

-- Sanitize payloads automatically before inserting into audit_logs
CREATE OR REPLACE FUNCTION public.sanitize_audit_log_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.old_values := public.sanitize_audit_payload(NEW.old_values);
  NEW.new_values := public.sanitize_audit_payload(NEW.new_values);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_sanitize ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_sanitize
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.sanitize_audit_log_row();

-- Append-only guard: forbid UPDATE or DELETE on immutable audit logs
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'Audit table % is append-only; UPDATE and DELETE operations are forbidden', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Apply append-only immutability to existing domain audit & activity logs
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'module_audit_logs',
    'crm_audit_logs',
    'delivery_audit_logs',
    'task_audit_logs',
    'performance_audit_logs',
    'hr_audit_logs',
    'finance_audit_logs',
    'automation_audit_logs',
    'backup_audit_logs',
    'file_activity_logs',
    'report_activity_logs'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables
  LOOP
    IF to_regclass('public.' || v_table) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_immutable ON public.%I;', v_table, v_table);
      EXECUTE format(
        'CREATE TRIGGER trg_%I_immutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();',
        v_table,
        v_table
      );
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Trusted Database Trigger Function for Critical Business & Security Tables
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.capture_unified_audit_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_module text := COALESCE(NULLIF(TG_ARGV[0], ''), 'platform');
  v_old_json jsonb := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_new_json jsonb := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  v_company_text text;
  v_record_text text;
  v_company_id uuid := NULL;
  v_record_id uuid := NULL;
  v_user_id uuid := auth.uid();
  v_action text := TG_OP;
  v_old_status text;
  v_new_status text;
BEGIN
  v_company_text := COALESCE(v_new_json->>'company_id', v_old_json->>'company_id');
  IF v_company_text IS NOT NULL AND v_company_text <> '' THEN
    v_company_id := v_company_text::uuid;
  END IF;

  v_record_text := COALESCE(v_new_json->>'id', v_old_json->>'id');
  IF v_record_text IS NOT NULL AND v_record_text <> '' THEN
    v_record_id := v_record_text::uuid;
  END IF;

  IF v_user_id IS NULL THEN
    v_user_id := COALESCE(
      NULLIF(COALESCE(v_new_json->>'updated_by', v_new_json->>'created_by', v_new_json->>'approved_by', v_new_json->>'reviewed_by', v_new_json->>'user_id'), '')::uuid,
      NULL
    );
  END IF;

  -- Refine semantic audit action for key workflows
  v_old_status := COALESCE(v_old_json->>'status', '');
  v_new_status := COALESCE(v_new_json->>'status', '');

  IF TG_OP = 'INSERT' THEN
    v_action := CASE TG_TABLE_NAME
      WHEN 'companies' THEN 'Company Created'
      WHEN 'company_memberships' THEN 'Membership Created'
      WHEN 'user_permissions' THEN 'Permission Override Granted'
      WHEN 'role_permissions' THEN 'Role Permission Assigned'
      WHEN 'leads' THEN 'Lead Created'
      WHEN 'lead_conversion_history' THEN 'Lead Converted'
      WHEN 'projects' THEN 'Project Created'
      WHEN 'task_submissions' THEN 'Task Submitted'
      WHEN 'task_approvals' THEN 'Task Review Recorded'
      WHEN 'attendance_edits' THEN 'Attendance Correction'
      WHEN 'leave_requests' THEN 'Leave Requested'
      WHEN 'salary_structures' THEN 'Salary Structure Created'
      WHEN 'financial_transactions' THEN 'Financial Transaction Recorded'
      WHEN 'expense_records' THEN 'Expense Created'
      WHEN 'invoices' THEN 'Invoice Created'
      WHEN 'payroll_runs' THEN 'Payroll Run Prepared'
      WHEN 'company_modules' THEN 'Module Configured'
      WHEN 'backup_records' THEN 'Backup Initiated'
      WHEN 'restore_records' THEN 'Restore Initiated'
      WHEN 'export_jobs' THEN 'Export Created'
      ELSE TG_TABLE_NAME || ' Created'
    END;
  ELSIF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'company_memberships' AND (v_old_json->>'role_id') IS DISTINCT FROM (v_new_json->>'role_id') THEN
      v_action := 'Role Changed';
    ELSIF TG_TABLE_NAME = 'company_memberships' AND v_old_status IS DISTINCT FROM v_new_status THEN
      v_action := 'Membership Status ' || v_new_status;
    ELSIF TG_TABLE_NAME = 'leads' AND (v_old_json->>'stage_id') IS DISTINCT FROM (v_new_json->>'stage_id') THEN
      v_action := 'Lead Stage Changed';
    ELSIF TG_TABLE_NAME = 'leads' AND (v_old_json->>'assigned_to') IS DISTINCT FROM (v_new_json->>'assigned_to') THEN
      v_action := 'Lead Assigned';
    ELSIF TG_TABLE_NAME = 'company_modules' AND (v_old_json->>'is_enabled') IS DISTINCT FROM (v_new_json->>'is_enabled') THEN
      v_action := CASE WHEN (v_new_json->>'is_enabled')::boolean THEN 'Module Enabled' ELSE 'Module Disabled' END;
    ELSIF v_old_status IS DISTINCT FROM v_new_status AND v_new_status <> '' THEN
      v_action := initcap(replace(TG_TABLE_NAME, '_', ' ')) || ' -> ' || v_new_status;
    ELSE
      v_action := initcap(replace(TG_TABLE_NAME, '_', ' ')) || ' Updated';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_action := initcap(replace(TG_TABLE_NAME, '_', ' ')) || ' Deleted';
  END IF;

  INSERT INTO public.audit_logs (
    company_id,
    user_id,
    action,
    module,
    record_type,
    record_id,
    old_values,
    new_values,
    created_at
  )
  VALUES (
    v_company_id,
    v_user_id,
    v_action,
    v_module,
    TG_TABLE_NAME,
    v_record_id,
    public.sanitize_audit_payload(v_old_json),
    public.sanitize_audit_payload(v_new_json),
    timezone('utc', now())
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.capture_unified_audit_event() FROM PUBLIC;

-- Attach trusted audit triggers to critical ERP tables
DO $$
DECLARE
  v_pair text[];
  v_targets text[][] := ARRAY[
    ARRAY['companies', 'platform'],
    ARRAY['company_memberships', 'user_management'],
    ARRAY['role_permissions', 'user_management'],
    ARRAY['user_permissions', 'user_management'],
    ARRAY['leads', 'crm'],
    ARRAY['lead_conversion_history', 'crm'],
    ARRAY['projects', 'projects'],
    ARRAY['task_submissions', 'tasks'],
    ARRAY['task_approvals', 'tasks'],
    ARRAY['attendance_edits', 'hr'],
    ARRAY['leave_requests', 'hr'],
    ARRAY['salary_structures', 'payroll'],
    ARRAY['financial_transactions', 'finance'],
    ARRAY['expense_records', 'finance'],
    ARRAY['invoices', 'finance'],
    ARRAY['payroll_runs', 'payroll'],
    ARRAY['company_modules', 'platform'],
    ARRAY['backup_records', 'platform'],
    ARRAY['restore_records', 'platform'],
    ARRAY['export_jobs', 'reports']
  ];
BEGIN
  FOREACH v_pair SLICE 1 IN ARRAY v_targets
  LOOP
    IF to_regclass('public.' || v_pair[1]) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I;', v_pair[1], v_pair[1]);
      EXECUTE format(
        'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.capture_unified_audit_event(%L);',
        v_pair[1],
        v_pair[1],
        v_pair[2]
      );
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Authentication & Login Event History Table (Append-Only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL CHECK (char_length(trim(email)) > 0),
  event_status text NOT NULL CHECK (
    event_status IN (
      'Login Success',
      'Failed Login',
      'Logout',
      'Session Revoked',
      'Password Reset Requested',
      'Password Updated'
    )
  ),
  failure_reason text NOT NULL DEFAULT '',
  ip_address text NULL,
  user_agent text NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_user_login_events_company_created
  ON public.user_login_events (company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_events_user_created
  ON public.user_login_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_login_events_email_status
  ON public.user_login_events (lower(email), event_status, created_at DESC);

DROP TRIGGER IF EXISTS trg_user_login_events_immutable ON public.user_login_events;
CREATE TRIGGER trg_user_login_events_immutable
  BEFORE UPDATE OR DELETE ON public.user_login_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- -----------------------------------------------------------------------------
-- 5. Security Events & Anomaly Monitoring Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'Repeated Failed Login',
      'Unauthorized Access Attempt',
      'Cross-Company Access Attempt',
      'Repeated Permission Failure',
      'Unusual Export Activity',
      'Failed Backup Operation',
      'Repeated Integration Failure',
      'Session Access Revoked'
    )
  ),
  severity text NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  source_module text NOT NULL DEFAULT 'security',
  target_resource text NOT NULL DEFAULT '',
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'Open' CHECK (
    status IN ('Open', 'Investigating', 'Resolved', 'Dismissed')
  ),
  resolved_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz NULL,
  resolution_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_security_events_company_status
  ON public.security_events (company_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_events_type_severity
  ON public.security_events (event_type, severity, created_at DESC);

-- Guard immutable columns + sanitize details on security_events (no DELETE allowed)
CREATE OR REPLACE FUNCTION public.guard_security_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'security_events cannot be deleted'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.details := public.sanitize_audit_payload(NEW.details);
    RETURN NEW;
  END IF;

  IF NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.event_type IS DISTINCT FROM OLD.event_type
     OR NEW.severity IS DISTINCT FROM OLD.severity
     OR NEW.source_module IS DISTINCT FROM OLD.source_module
     OR NEW.target_resource IS DISTINCT FROM OLD.target_resource
     OR NEW.details IS DISTINCT FROM OLD.details
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Core fields on security_events are immutable; only triage status and resolution notes may change'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.status IN ('Resolved', 'Dismissed') AND NEW.resolved_at IS NULL THEN
    NEW.resolved_at := timezone('utc', now());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_security_events_guard ON public.security_events;
CREATE TRIGGER trg_security_events_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.security_events
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_security_event_integrity();

-- -----------------------------------------------------------------------------
-- 6. Trusted RPCs: Active Session Check & Security Event Recorder
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_active_session_access(
  p_company_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_platform_admin boolean := false;
  v_active_memberships integer := 0;
  v_company_status text;
  v_membership_status text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'has_access', false,
      'reason', 'UNAUTHENTICATED',
      'active_company_count', 0
    );
  END IF;

  v_is_platform_admin := public.is_platform_admin(v_uid);

  SELECT count(*) INTO v_active_memberships
  FROM public.company_memberships cm
  JOIN public.companies c ON c.id = cm.company_id
  WHERE cm.user_id = v_uid
    AND cm.status = 'active'
    AND c.status = 'active';

  IF p_company_id IS NOT NULL AND NOT v_is_platform_admin THEN
    SELECT c.status INTO v_company_status
    FROM public.companies c
    WHERE c.id = p_company_id;

    SELECT cm.status INTO v_membership_status
    FROM public.company_memberships cm
    WHERE cm.company_id = p_company_id
      AND cm.user_id = v_uid;

    IF v_membership_status IS DISTINCT FROM 'active' OR v_company_status IS DISTINCT FROM 'active' THEN
      RETURN jsonb_build_object(
        'has_access', false,
        'reason', COALESCE(v_membership_status, 'NO_ACTIVE_MEMBERSHIP'),
        'active_company_count', v_active_memberships
      );
    END IF;
  END IF;

  IF NOT v_is_platform_admin AND v_active_memberships = 0 THEN
    RETURN jsonb_build_object(
      'has_access', false,
      'reason', 'ALL_MEMBERSHIPS_INACTIVE',
      'active_company_count', 0
    );
  END IF;

  RETURN jsonb_build_object(
    'has_access', true,
    'reason', 'ACTIVE',
    'is_platform_admin', v_is_platform_admin,
    'active_company_count', v_active_memberships
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_active_session_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_active_session_access(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_security_event(
  p_company_id uuid,
  p_event_type text,
  p_severity text,
  p_source_module text,
  p_target_resource text DEFAULT '',
  p_attempt_count integer DEFAULT 1,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_event_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to emit security telemetry'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_severity NOT IN ('Low', 'Medium', 'High', 'Critical') THEN
    RAISE EXCEPTION 'Invalid security severity: %', p_severity
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.security_events (
    company_id,
    user_id,
    event_type,
    severity,
    source_module,
    target_resource,
    attempt_count,
    details,
    status
  )
  VALUES (
    p_company_id,
    v_uid,
    p_event_type,
    p_severity,
    COALESCE(NULLIF(trim(p_source_module), ''), 'security'),
    COALESCE(p_target_resource, ''),
    GREATEST(1, COALESCE(p_attempt_count, 1)),
    public.sanitize_audit_payload(COALESCE(p_details, '{}'::jsonb)),
    'Open'
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_security_event(uuid, text, text, text, text, integer, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_security_event(uuid, text, text, text, text, integer, jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security Policies (Strict Least Privilege & Isolation)
-- -----------------------------------------------------------------------------
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_login_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.audit_logs FROM anon;
REVOKE ALL ON public.user_login_events FROM anon;
REVOKE ALL ON public.security_events FROM anon;

REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_login_events FROM authenticated;
REVOKE INSERT, DELETE ON public.security_events FROM authenticated;

-- audit_logs: Platform Admins see all; Company CEO/Admin with settings.security_audit.View see ONLY own company rows
DROP POLICY IF EXISTS "audit_logs_select_authorized" ON public.audit_logs;
CREATE POLICY "audit_logs_select_authorized"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin(auth.uid())
    OR (
      company_id IS NOT NULL
      AND public.has_company_permission(company_id, 'settings', 'security_audit', 'View')
    )
  );

-- user_login_events: Platform Admins see all; Company CEO/Admin see own company; user sees own records
DROP POLICY IF EXISTS "user_login_events_select_authorized" ON public.user_login_events;
CREATE POLICY "user_login_events_select_authorized"
  ON public.user_login_events
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin(auth.uid())
    OR user_id = auth.uid()
    OR (
      company_id IS NOT NULL
      AND public.has_company_permission(company_id, 'settings', 'security_audit', 'View')
    )
  );

-- security_events: Platform Admins view/triage all; Company CEO/Admin view/triage ONLY own company events
DROP POLICY IF EXISTS "security_events_select_authorized" ON public.security_events;
CREATE POLICY "security_events_select_authorized"
  ON public.security_events
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin(auth.uid())
    OR (
      company_id IS NOT NULL
      AND (
        public.has_company_permission(company_id, 'settings', 'security_events', 'Manage')
        OR public.has_company_permission(company_id, 'settings', 'security_audit', 'View')
      )
    )
  );

DROP POLICY IF EXISTS "security_events_triage_update" ON public.security_events;
CREATE POLICY "security_events_triage_update"
  ON public.security_events
  FOR UPDATE
  TO authenticated
  USING (
    public.is_platform_admin(auth.uid())
    OR (
      company_id IS NOT NULL
      AND public.has_company_permission(company_id, 'settings', 'security_events', 'Manage')
    )
  )
  WITH CHECK (
    public.is_platform_admin(auth.uid())
    OR (
      company_id IS NOT NULL
      AND public.has_company_permission(company_id, 'settings', 'security_events', 'Manage')
    )
  );

COMMIT;
