-- =============================================================================
-- Migration: 20261213014800_reports_analytics_export_schema.sql
-- Purpose:   Step 15.17 — Reports, Business Analytics, Timezone Support,
--            Export Jobs, Audit Logs, Analytics Indexes & Guarded RPCs.
-- Notes:     Additive, idempotent, zero destructive operations.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Company Timezone Support (for accurate Daily/Monthly/Quarterly boundaries)
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';

-- -----------------------------------------------------------------------------
-- 2. Export Jobs & Report Activity Logging Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  scope text NOT NULL DEFAULT 'Company' CHECK (scope IN ('Company', 'Platform')),
  report_key text NOT NULL CHECK (char_length(trim(report_key)) > 0),
  format text NOT NULL CHECK (format IN ('PDF', 'Excel', 'CSV')),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  row_count integer NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  status text NOT NULL DEFAULT 'Completed'
    CHECK (status IN ('Pending', 'Processing', 'Completed', 'Failed')),
  file_name text NOT NULL CHECK (char_length(trim(file_name)) > 0),
  requested_by uuid NOT NULL REFERENCES auth.users(id),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  CONSTRAINT chk_export_jobs_scope_company CHECK (
    (scope = 'Platform' AND company_id IS NULL)
    OR (scope = 'Company' AND company_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_export_jobs_company_created
  ON public.export_jobs (company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_export_jobs_requested_by
  ON public.export_jobs (requested_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.report_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL CHECK (action IN ('VIEW', 'EXPORT', 'DRILLDOWN')),
  report_key text NOT NULL,
  format text CHECK (format IN ('PDF', 'Excel', 'CSV')),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  export_job_id uuid REFERENCES public.export_jobs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_report_activity_logs_company_created
  ON public.report_activity_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Composite Analytics Indexes on Existing Module Tables (Query Performance)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_analytics_fin_tx_company_date_type_status
  ON public.financial_transactions (company_id, transaction_date, transaction_type, direction, status);

CREATE INDEX IF NOT EXISTS idx_analytics_invoices_company_status_due
  ON public.invoices (company_id, status, due_date);

CREATE INDEX IF NOT EXISTS idx_analytics_expenses_company_status_date
  ON public.expense_records (company_id, status, expense_date);

CREATE INDEX IF NOT EXISTS idx_analytics_leads_company_created_status
  ON public.leads (company_id, created_at, status);

CREATE INDEX IF NOT EXISTS idx_analytics_followups_company_status_date
  ON public.lead_followups (company_id, status, followup_date);

CREATE INDEX IF NOT EXISTS idx_analytics_tasks_company_status_deadline
  ON public.tasks (company_id, status, deadline);

CREATE INDEX IF NOT EXISTS idx_analytics_attendance_company_date_status
  ON public.attendance_records (company_id, attendance_date, status);

-- -----------------------------------------------------------------------------
-- 4. Guarded Analytics & Export RPC Functions
-- -----------------------------------------------------------------------------

-- A. Super Admin Platform Overview RPC (strictly Platform Admin only)
CREATE OR REPLACE FUNCTION public.get_super_admin_platform_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_total_companies integer;
  v_active_companies integer;
  v_total_users integer;
  v_active_employees integer;
  v_company_rows jsonb;
  v_recent_registrations jsonb;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform Admin privileges required to inspect platform analytics'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status = 'active')::integer
  INTO v_total_companies, v_active_companies
  FROM public.companies;

  SELECT COUNT(DISTINCT user_id)::integer
  INTO v_total_users
  FROM public.company_memberships;

  SELECT COUNT(*)::integer
  INTO v_active_employees
  FROM public.company_memberships
  WHERE status = 'active';

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'company_id', c.id,
        'name', c.name,
        'slug', c.slug,
        'status', c.status,
        'timezone', c.timezone,
        'active_employees', (
          SELECT COUNT(*)::integer FROM public.company_memberships cm
          WHERE cm.company_id = c.id AND cm.status = 'active'
        ),
        'active_projects', (
          SELECT COUNT(*)::integer FROM public.projects p
          WHERE p.company_id = c.id AND p.status = 'Active'
        ),
        'enabled_modules_count', (
          SELECT COUNT(*)::integer FROM public.company_modules mod
          WHERE mod.company_id = c.id AND mod.is_enabled = true
        ),
        'created_at', c.created_at
      )
      ORDER BY c.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_company_rows
  FROM public.companies c;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'slug', c.slug,
        'status', c.status,
        'created_at', c.created_at
      )
      ORDER BY c.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_recent_registrations
  FROM (
    SELECT id, name, slug, status, created_at
    FROM public.companies
    ORDER BY created_at DESC
    LIMIT 10
  ) c;

  RETURN jsonb_build_object(
    'total_companies', v_total_companies,
    'active_companies', v_active_companies,
    'total_users', v_total_users,
    'active_employees', v_active_employees,
    'companies', v_company_rows,
    'recent_registrations', v_recent_registrations
  );
END;
$$;

-- B. Company CEO Dashboard Aggregation RPC (Cash Basis & TZ-aware)
CREATE OR REPLACE FUNCTION public.get_company_ceo_dashboard_metrics(
  p_company_id uuid,
  p_start_date date DEFAULT NULL,
  p_end_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_tz text;
  v_today date;
  v_start date;
  v_end date;

  v_total_revenue numeric(14,2) := 0;
  v_total_expenses numeric(14,2) := 0;
  v_salary_expenses numeric(14,2) := 0;
  v_outstanding_payments numeric(14,2) := 0;
  v_active_clients integer := 0;
  v_active_projects integer := 0;
  v_completed_projects integer := 0;
  v_delayed_projects integer := 0;
  v_total_employees integer := 0;
  v_total_leads integer := 0;
  v_converted_leads integer := 0;
  v_lost_leads integer := 0;
  v_pending_tasks integer := 0;
  v_overdue_tasks integer := 0;
  v_completed_tasks integer := 0;
  v_pending_approvals integer := 0;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR (
      public.is_active_company_member(p_company_id)
      AND (
        public.has_company_permission(p_company_id, 'reports', 'financial', 'View')
        OR public.has_company_permission(p_company_id, 'reports', 'ceo', 'View')
        OR public.has_company_permission(p_company_id, 'dashboard', 'overview', 'View')
      )
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized access to company CEO metrics'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(timezone, 'UTC')
  INTO v_tz
  FROM public.companies
  WHERE id = p_company_id;

  v_today := (now() AT TIME ZONE COALESCE(v_tz, 'UTC'))::date;
  v_start := COALESCE(p_start_date, date_trunc('month', v_today)::date);
  v_end := COALESCE(p_end_date, v_today);

  -- Canonical Cash Ledger aggregation (excluding Reversed originals and Reversal rows)
  SELECT
    COALESCE(SUM(amount) FILTER (
      WHERE direction = 'Credit' AND status = 'Posted' AND transaction_type <> 'Reversal'
    ), 0),
    COALESCE(SUM(amount) FILTER (
      WHERE direction = 'Debit' AND status = 'Posted' AND transaction_type <> 'Reversal'
    ), 0),
    COALESCE(SUM(amount) FILTER (
      WHERE source_type = 'SalaryPayment' AND direction = 'Debit' AND status = 'Posted'
    ), 0)
  INTO v_total_revenue, v_total_expenses, v_salary_expenses
  FROM public.financial_transactions
  WHERE company_id = p_company_id
    AND transaction_date BETWEEN v_start AND v_end;

  SELECT COALESCE(SUM(balance_due), 0)
  INTO v_outstanding_payments
  FROM public.invoices
  WHERE company_id = p_company_id
    AND status IN ('Unpaid', 'Partially Paid', 'Overdue');

  SELECT COUNT(*)::integer
  INTO v_active_clients
  FROM public.clients
  WHERE company_id = p_company_id
    AND status = 'Active';

  SELECT
    COUNT(*) FILTER (WHERE status IN ('Active', 'Planned', 'Onboarding'))::integer,
    COUNT(*) FILTER (WHERE status = 'Completed')::integer,
    COUNT(*) FILTER (WHERE end_date < v_today AND status NOT IN ('Completed', 'Cancelled'))::integer
  INTO v_active_projects, v_completed_projects, v_delayed_projects
  FROM public.projects
  WHERE company_id = p_company_id;

  SELECT COUNT(*)::integer
  INTO v_total_employees
  FROM public.company_memberships
  WHERE company_id = p_company_id
    AND status = 'active';

  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status IN ('Won', 'Converted'))::integer,
    COUNT(*) FILTER (WHERE status = 'Lost')::integer
  INTO v_total_leads, v_converted_leads, v_lost_leads
  FROM public.leads
  WHERE company_id = p_company_id
    AND (created_at AT TIME ZONE COALESCE(v_tz, 'UTC'))::date BETWEEN v_start AND v_end;

  SELECT
    COUNT(*) FILTER (WHERE status IN ('Pending', 'In Progress', 'Submitted', 'Revision Required'))::integer,
    COUNT(*) FILTER (WHERE deadline IS NOT NULL AND deadline < v_today AND status NOT IN ('Completed', 'Cancelled'))::integer,
    COUNT(*) FILTER (WHERE status = 'Completed')::integer
  INTO v_pending_tasks, v_overdue_tasks, v_completed_tasks
  FROM public.tasks
  WHERE company_id = p_company_id;

  SELECT (
    (SELECT COUNT(*) FROM public.expense_records WHERE company_id = p_company_id AND status = 'Pending Approval')
    + (SELECT COUNT(*) FROM public.task_approvals WHERE company_id = p_company_id AND status = 'Pending Review')
    + (SELECT COUNT(*) FROM public.leave_requests WHERE company_id = p_company_id AND status = 'Pending')
    + (SELECT COUNT(*) FROM public.incentive_approvals WHERE company_id = p_company_id AND decision = 'Pending')
  )::integer
  INTO v_pending_approvals;

  RETURN jsonb_build_object(
    'company_id', p_company_id,
    'timezone', COALESCE(v_tz, 'UTC'),
    'period_start', v_start,
    'period_end', v_end,
    'total_revenue', v_total_revenue,
    'total_expenses', v_total_expenses,
    'net_profit', v_total_revenue - v_total_expenses,
    'salary_expenses', v_salary_expenses,
    'outstanding_payments', v_outstanding_payments,
    'active_clients', v_active_clients,
    'active_projects', v_active_projects,
    'completed_projects', v_completed_projects,
    'delayed_projects', v_delayed_projects,
    'total_employees', v_total_employees,
    'total_leads', v_total_leads,
    'converted_leads', v_converted_leads,
    'lost_leads', v_lost_leads,
    'pending_tasks', v_pending_tasks,
    'overdue_tasks', v_overdue_tasks,
    'completed_tasks', v_completed_tasks,
    'pending_approvals', v_pending_approvals
  );
END;
$$;

-- C. Audited Export Job Creation RPC
CREATE OR REPLACE FUNCTION public.create_export_job(
  p_company_id uuid,
  p_report_key text,
  p_format text,
  p_filters jsonb DEFAULT '{}'::jsonb,
  p_row_count integer DEFAULT 0,
  p_file_name text DEFAULT 'erp-report'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_scope text;
  v_job_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_company_id IS NULL THEN
    IF NOT public.is_platform_admin() THEN
      RAISE EXCEPTION 'Platform Admin role required for platform exports'
        USING ERRCODE = '42501';
    END IF;
    v_scope := 'Platform';
  ELSE
    IF NOT (
      public.is_platform_admin()
      OR (
        public.is_company_module_enabled(p_company_id, 'reports')
        AND (
          public.has_company_permission(p_company_id, 'reports', 'financial', 'Export')
          OR public.has_company_permission(p_company_id, 'reports', 'exports', 'Create')
        )
      )
    ) THEN
      RAISE EXCEPTION 'Missing report export permission for company %', p_company_id
        USING ERRCODE = '42501';
    END IF;
    v_scope := 'Company';
  END IF;

  INSERT INTO public.export_jobs (
    company_id, scope, report_key, format, filters, row_count, status, file_name, requested_by, completed_at
  )
  VALUES (
    p_company_id,
    v_scope,
    p_report_key,
    p_format,
    COALESCE(p_filters, '{}'::jsonb),
    GREATEST(0, COALESCE(p_row_count, 0)),
    'Completed',
    p_file_name,
    v_uid,
    timezone('utc', now())
  )
  RETURNING id INTO v_job_id;

  INSERT INTO public.report_activity_logs (
    company_id, user_id, action, report_key, format, filters, export_job_id
  )
  VALUES (
    p_company_id,
    v_uid,
    'EXPORT',
    p_report_key,
    p_format,
    COALESCE(p_filters, '{}'::jsonb),
    v_job_id
  );

  RETURN v_job_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security on Export Jobs & Activity Logs
-- -----------------------------------------------------------------------------
ALTER TABLE public.export_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_activity_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.export_jobs FROM anon;
REVOKE ALL ON public.report_activity_logs FROM anon;
GRANT SELECT, INSERT ON public.export_jobs TO authenticated;
GRANT SELECT, INSERT ON public.report_activity_logs TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='export_jobs' AND policyname='export_jobs_select') THEN
    CREATE POLICY export_jobs_select ON public.export_jobs FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (
        company_id IS NOT NULL
        AND public.is_active_company_member(company_id)
        AND (
          requested_by = auth.uid()
          OR public.has_company_permission(company_id, 'reports', 'financial', 'Export')
          OR public.has_company_permission(company_id, 'reports', 'exports', 'Create')
        )
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='export_jobs' AND policyname='export_jobs_insert') THEN
    CREATE POLICY export_jobs_insert ON public.export_jobs FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_admin()
      OR (
        company_id IS NOT NULL
        AND requested_by = auth.uid()
        AND (
          public.has_company_permission(company_id, 'reports', 'financial', 'Export')
          OR public.has_company_permission(company_id, 'reports', 'exports', 'Create')
        )
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='report_activity_logs' AND policyname='report_activity_logs_select') THEN
    CREATE POLICY report_activity_logs_select ON public.report_activity_logs FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (
        company_id IS NOT NULL
        AND (
          public.has_company_permission(company_id, 'reports', 'financial', 'View')
          OR public.has_company_permission(company_id, 'reports', 'ceo', 'View')
        )
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='report_activity_logs' AND policyname='report_activity_logs_insert') THEN
    CREATE POLICY report_activity_logs_insert ON public.report_activity_logs FOR INSERT TO authenticated
    WITH CHECK (
      user_id = auth.uid()
      AND (
        public.is_platform_admin()
        OR (company_id IS NOT NULL AND public.is_active_company_member(company_id))
      )
    );
  END IF;
END $$;

COMMIT;
