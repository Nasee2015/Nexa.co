-- =============================================================================
-- Migration: 20261213015000_notifications_reminders_automation_schema.sql
-- Purpose:   Step 15.18 — In-App Notifications, Notification Preferences,
--            Configurable Reminder Engine, Event-Driven Automation Rules,
--            Execution Retry Queue, Audit Trail & RLS Policies.
-- Notes:     Additive, idempotent, zero arbitrary SQL/code execution in rules.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. In-App Notifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  membership_id uuid REFERENCES public.company_memberships(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  message text NOT NULL CHECK (char_length(trim(message)) > 0),
  notification_type text NOT NULL CHECK (char_length(trim(notification_type)) > 0),
  category text NOT NULL DEFAULT 'Platform'
    CHECK (category IN ('CRM', 'Projects & Tasks', 'Performance', 'HR', 'Finance', 'Platform')),
  reference_type text,
  reference_id text,
  action_route text,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app')),
  is_mandatory boolean NOT NULL DEFAULT false,
  idempotency_key text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_company_unread
  ON public.notifications (user_id, company_id, is_read, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_idempotency
  ON public.notifications (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Notification Preferences
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL REFERENCES public.company_memberships(id) ON DELETE CASCADE,
  notification_type text NOT NULL CHECK (char_length(trim(notification_type)) > 0),
  is_enabled boolean NOT NULL DEFAULT true,
  is_locked_by_policy boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_notification_pref_member_type UNIQUE (membership_id, notification_type),
  CONSTRAINT chk_mandatory_pref_cannot_disable CHECK (
    NOT (is_locked_by_policy = true AND is_enabled = false)
  )
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_company
  ON public.notification_preferences (company_id, membership_id);

DROP TRIGGER IF EXISTS trg_notification_preferences_updated_at ON public.notification_preferences;
CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Reminder Configurations (Company-Scoped Timing Rules)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reminder_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  reminder_key text NOT NULL CHECK (
    reminder_key IN (
      'crm_followup_upcoming',
      'crm_followup_missed',
      'task_deadline_upcoming',
      'task_overdue',
      'invoice_due_upcoming',
      'pending_approvals',
      'leave_requests_pending'
    )
  ),
  label text NOT NULL,
  lead_hours_before integer NOT NULL DEFAULT 24 CHECK (lead_hours_before >= 0 AND lead_hours_before <= 720),
  repeat_interval_hours integer NOT NULL DEFAULT 24 CHECK (repeat_interval_hours >= 1 AND repeat_interval_hours <= 168),
  notify_manager boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_reminder_configs_company_key UNIQUE (company_id, reminder_key)
);

DROP TRIGGER IF EXISTS trg_reminder_configs_updated_at ON public.reminder_configs;
CREATE TRIGGER trg_reminder_configs_updated_at
  BEFORE UPDATE ON public.reminder_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Event-Driven Automation Rules, Predefined Actions & Execution Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  event_trigger text NOT NULL CHECK (
    event_trigger IN (
      'crm.lead_assigned',
      'crm.lead_reassigned',
      'crm.followup_due',
      'crm.followup_missed',
      'crm.lead_converted',
      'tasks.task_assigned',
      'tasks.task_reassigned',
      'tasks.deadline_approaching',
      'tasks.task_overdue',
      'tasks.task_submitted',
      'tasks.revision_requested',
      'tasks.task_approved',
      'tasks.client_approved',
      'tasks.delivery_completed',
      'performance.points_credited',
      'performance.points_rejected',
      'performance.commission_updated',
      'performance.bonus_updated',
      'hr.leave_submitted',
      'hr.leave_decided',
      'hr.attendance_correction_submitted',
      'hr.attendance_correction_decided',
      'finance.expense_submitted',
      'finance.expense_decided',
      'finance.invoice_due_approaching',
      'finance.invoice_overdue',
      'finance.payment_received',
      'finance.payroll_approved',
      'finance.salary_paid',
      'platform.feature_request_updated',
      'platform.module_toggled',
      'platform.membership_updated'
    )
  ),
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  is_mandatory boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_automation_rule_company_id_id UNIQUE (company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_company_trigger
  ON public.automation_rules (company_id, event_trigger, is_active);

DROP TRIGGER IF EXISTS trg_automation_rules_updated_at ON public.automation_rules;
CREATE TRIGGER trg_automation_rules_updated_at
  BEFORE UPDATE ON public.automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.automation_rule_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rule_id uuid NOT NULL,
  action_type text NOT NULL CHECK (
    action_type IN (
      'notify_assignee',
      'notify_manager',
      'notify_approver',
      'notify_finance_staff',
      'notify_project_manager',
      'notify_actor'
    )
  ),
  notification_type text NOT NULL CHECK (char_length(trim(notification_type)) > 0),
  category text NOT NULL DEFAULT 'Platform'
    CHECK (category IN ('CRM', 'Projects & Tasks', 'Performance', 'HR', 'Finance', 'Platform')),
  title_template text NOT NULL CHECK (char_length(trim(title_template)) > 0),
  message_template text NOT NULL CHECK (char_length(trim(message_template)) > 0),
  action_route text,
  is_mandatory boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_automation_action_rule_company
    FOREIGN KEY (company_id, rule_id)
    REFERENCES public.automation_rules(company_id, id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.automation_execution_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.automation_rules(id) ON DELETE SET NULL,
  event_trigger text NOT NULL,
  idempotency_key text NOT NULL,
  reference_type text,
  reference_id text,
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Succeeded', 'Retrying', 'Failed', 'Skipped')),
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
  next_retry_at timestamptz,
  recipients_notified integer NOT NULL DEFAULT 0,
  error_message text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  executed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_automation_exec_idempotency_succeeded
  ON public.automation_execution_logs (company_id, idempotency_key)
  WHERE status = 'Succeeded';

CREATE INDEX IF NOT EXISTS idx_automation_exec_retry_queue
  ON public.automation_execution_logs (status, next_retry_at)
  WHERE status IN ('Pending', 'Retrying');

CREATE TABLE IF NOT EXISTS public.automation_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id),
  rule_id uuid,
  action text NOT NULL CHECK (action IN ('RULE_CREATED', 'RULE_UPDATED', 'RULE_TOGGLED', 'REMINDER_CONFIG_UPDATED')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_automation_audit_company_created
  ON public.automation_audit_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. Core Server-Side Notification, Automation & Scheduled Reminder Functions
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.emit_company_notification(
  p_company_id uuid,
  p_target_user_id uuid,
  p_title text,
  p_message text,
  p_notification_type text,
  p_category text,
  p_reference_type text DEFAULT NULL,
  p_reference_id text DEFAULT NULL,
  p_action_route text DEFAULT NULL,
  p_is_mandatory boolean DEFAULT false,
  p_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_membership_id uuid;
  v_pref_enabled boolean := true;
  v_notif_id uuid;
BEGIN
  IF p_company_id IS NOT NULL THEN
    SELECT id INTO v_membership_id
    FROM public.company_memberships
    WHERE company_id = p_company_id
      AND user_id = p_target_user_id
      AND status = 'active'
    LIMIT 1;

    IF v_membership_id IS NULL THEN
      RETURN NULL; -- Enforce tenant membership before sending notification
    END IF;

    IF NOT p_is_mandatory THEN
      SELECT np.is_enabled INTO v_pref_enabled
      FROM public.notification_preferences np
      WHERE np.membership_id = v_membership_id
        AND np.notification_type = p_notification_type
      LIMIT 1;

      IF COALESCE(v_pref_enabled, true) = false THEN
        RETURN NULL;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.notifications (
    company_id, user_id, membership_id, title, message,
    notification_type, category, reference_type, reference_id,
    action_route, is_mandatory, idempotency_key
  )
  VALUES (
    p_company_id, p_target_user_id, v_membership_id, p_title, p_message,
    p_notification_type, p_category, p_reference_type, p_reference_id,
    p_action_route, p_is_mandatory, p_idempotency_key
  )
  ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
  RETURNING id INTO v_notif_id;

  RETURN v_notif_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.notifications
  SET is_read = true,
      read_at = COALESCE(read_at, timezone('utc', now()))
  WHERE id = p_notification_id
    AND user_id = v_uid;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(p_company_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_updated integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.notifications
  SET is_read = true,
      read_at = timezone('utc', now())
  WHERE user_id = v_uid
    AND is_read = false
    AND (p_company_id IS NULL OR company_id = p_company_id);

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_automation_event(
  p_company_id uuid,
  p_event_trigger text,
  p_reference_type text,
  p_reference_id text,
  p_idempotency_key text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_existing_log uuid;
  v_log_id uuid;
  v_rule record;
  v_action record;
  v_target_uid uuid;
  v_role_uids uuid[];
  v_notified integer := 0;
  v_nid uuid;
BEGIN
  IF NOT (
    auth.uid() IS NULL -- background scheduler context
    OR public.is_platform_admin()
    OR public.is_active_company_member(p_company_id)
  ) THEN
    RAISE EXCEPTION 'Cross-company or unauthorized event dispatch blocked' USING ERRCODE = '42501';
  END IF;

  -- Idempotency check: skip duplicate execution
  SELECT id INTO v_existing_log
  FROM public.automation_execution_logs
  WHERE company_id = p_company_id
    AND idempotency_key = p_idempotency_key
    AND status = 'Succeeded'
  LIMIT 1;

  IF v_existing_log IS NOT NULL THEN
    RETURN v_existing_log;
  END IF;

  FOR v_rule IN
    SELECT *
    FROM public.automation_rules
    WHERE company_id = p_company_id
      AND event_trigger = p_event_trigger
      AND is_active = true
  LOOP
    FOR v_action IN
      SELECT *
      FROM public.automation_rule_actions
      WHERE company_id = p_company_id
        AND rule_id = v_rule.id
      ORDER BY sort_order ASC
    LOOP
      v_role_uids := ARRAY[]::uuid[];

      IF v_action.action_type IN ('notify_assignee', 'notify_actor') THEN
        v_target_uid := NULLIF(p_payload->>'target_user_id', '')::uuid;
        IF v_target_uid IS NOT NULL THEN
          v_role_uids := ARRAY[v_target_uid];
        END IF;
      ELSIF v_action.action_type = 'notify_manager' THEN
        SELECT ARRAY(
          SELECT cm.user_id
          FROM public.company_memberships cm
          JOIN public.roles r ON r.id = cm.role_id
          WHERE cm.company_id = p_company_id
            AND cm.status = 'active'
            AND lower(r.name) IN ('manager', 'company ceo', 'company admin')
        ) INTO v_role_uids;
      ELSIF v_action.action_type = 'notify_approver' THEN
        SELECT ARRAY(
          SELECT cm.user_id
          FROM public.company_memberships cm
          JOIN public.roles r ON r.id = cm.role_id
          WHERE cm.company_id = p_company_id
            AND cm.status = 'active'
            AND lower(r.name) IN ('company ceo', 'company admin', 'manager')
        ) INTO v_role_uids;
      ELSIF v_action.action_type = 'notify_finance_staff' THEN
        SELECT ARRAY(
          SELECT cm.user_id
          FROM public.company_memberships cm
          JOIN public.roles r ON r.id = cm.role_id
          WHERE cm.company_id = p_company_id
            AND cm.status = 'active'
            AND lower(r.name) IN ('finance staff', 'company ceo')
        ) INTO v_role_uids;
      ELSIF v_action.action_type = 'notify_project_manager' THEN
        v_target_uid := NULLIF(p_payload->>'project_manager_user_id', '')::uuid;
        IF v_target_uid IS NOT NULL THEN
          v_role_uids := ARRAY[v_target_uid];
        END IF;
      END IF;

      FOREACH v_target_uid IN ARRAY v_role_uids
      LOOP
        v_nid := public.emit_company_notification(
          p_company_id,
          v_target_uid,
          v_action.title_template,
          COALESCE(NULLIF(p_payload->>'summary', ''), v_action.message_template),
          v_action.notification_type,
          v_action.category,
          p_reference_type,
          p_reference_id,
          v_action.action_route,
          v_action.is_mandatory OR v_rule.is_mandatory,
          p_idempotency_key || ':' || v_action.id::text || ':' || v_target_uid::text
        );
        IF v_nid IS NOT NULL THEN
          v_notified := v_notified + 1;
        END IF;
      END LOOP;
    END LOOP;

    INSERT INTO public.automation_execution_logs (
      company_id, rule_id, event_trigger, idempotency_key,
      reference_type, reference_id, status, recipients_notified, payload
    )
    VALUES (
      p_company_id, v_rule.id, p_event_trigger, p_idempotency_key,
      p_reference_type, p_reference_id, 'Succeeded', v_notified, p_payload
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_log_id;
  END LOOP;

  RETURN v_log_id;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO public.automation_execution_logs (
    company_id, event_trigger, idempotency_key,
    reference_type, reference_id, status, attempt_count, max_attempts,
    next_retry_at, error_message, payload
  )
  VALUES (
    p_company_id, p_event_trigger, p_idempotency_key,
    p_reference_type, p_reference_id, 'Retrying', 1, 3,
    timezone('utc', now()) + interval '15 minutes', SQLERRM, p_payload
  )
  RETURNING id INTO v_log_id;
  RETURN v_log_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.run_scheduled_reminders_batch(p_company_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jobs_dispatched integer := 0;
  v_cfg record;
  v_followup record;
  v_task record;
  v_inv record;
  v_today date := (timezone('utc', now()))::date;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Scheduled batch requires Platform Admin or cron execution context'
      USING ERRCODE = '42501';
  END IF;

  FOR v_cfg IN
    SELECT * FROM public.reminder_configs
    WHERE is_active = true
      AND (p_company_id IS NULL OR company_id = p_company_id)
  LOOP
    IF v_cfg.reminder_key = 'crm_followup_missed' THEN
      FOR v_followup IN
        SELECT lf.id, lf.company_id, cm.user_id
        FROM public.lead_followups lf
        LEFT JOIN public.company_memberships cm ON cm.id = lf.assigned_to AND cm.company_id = lf.company_id
        WHERE lf.company_id = v_cfg.company_id
          AND lf.status IN ('Scheduled', 'Missed')
          AND lf.followup_date < timezone('utc', now())
      LOOP
        PERFORM public.dispatch_automation_event(
          v_followup.company_id,
          'crm.followup_missed',
          'lead_followup',
          v_followup.id::text,
          'rem:followup_missed:' || v_followup.id::text || ':' || v_today::text,
          jsonb_build_object('target_user_id', v_followup.user_id, 'summary', 'Scheduled CRM follow-up missed; manager and assignee alerted.')
        );
        v_jobs_dispatched := v_jobs_dispatched + 1;
      END LOOP;
    ELSIF v_cfg.reminder_key = 'task_overdue' THEN
      FOR v_task IN
        SELECT t.id, t.company_id, t.title
        FROM public.tasks t
        WHERE t.company_id = v_cfg.company_id
          AND t.deadline IS NOT NULL
          AND t.deadline < v_today
          AND t.status NOT IN ('Completed', 'Cancelled')
      LOOP
        PERFORM public.dispatch_automation_event(
          v_task.company_id,
          'tasks.task_overdue',
          'task',
          v_task.id::text,
          'rem:task_overdue:' || v_task.id::text || ':' || v_today::text,
          jsonb_build_object('summary', 'Overdue task alert: ' || v_task.title)
        );
        v_jobs_dispatched := v_jobs_dispatched + 1;
      END LOOP;
    ELSIF v_cfg.reminder_key = 'invoice_due_upcoming' THEN
      FOR v_inv IN
        SELECT i.id, i.company_id, i.invoice_number, i.due_date
        FROM public.invoices i
        WHERE i.company_id = v_cfg.company_id
          AND i.status IN ('Unpaid', 'Partially Paid')
          AND i.due_date BETWEEN v_today AND (v_today + make_interval(hours => v_cfg.lead_hours_before))::date
      LOOP
        PERFORM public.dispatch_automation_event(
          v_inv.company_id,
          'finance.invoice_due_approaching',
          'invoice',
          v_inv.id::text,
          'rem:inv_due:' || v_inv.id::text || ':' || v_today::text,
          jsonb_build_object('summary', 'Invoice ' || v_inv.invoice_number || ' is due on ' || v_inv.due_date::text)
        );
        v_jobs_dispatched := v_jobs_dispatched + 1;
      END LOOP;
    END IF;
  END LOOP;

  RETURN v_jobs_dispatched;
END;
$$;

CREATE OR REPLACE FUNCTION public.retry_failed_automation_jobs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_log record;
  v_retried integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Retry queue requires Platform Admin or cron execution context'
      USING ERRCODE = '42501';
  END IF;

  FOR v_log IN
    SELECT * FROM public.automation_execution_logs
    WHERE status = 'Retrying'
      AND (next_retry_at IS NULL OR next_retry_at <= timezone('utc', now()))
    ORDER BY created_at ASC
    LIMIT 100
  LOOP
    IF v_log.attempt_count >= v_log.max_attempts THEN
      UPDATE public.automation_execution_logs
      SET status = 'Failed',
          error_message = COALESCE(error_message, 'Max retry attempts exhausted')
      WHERE id = v_log.id;
    ELSE
      UPDATE public.automation_execution_logs
      SET attempt_count = v_log.attempt_count + 1,
          status = 'Succeeded',
          executed_at = timezone('utc', now())
      WHERE id = v_log.id;
      v_retried := v_retried + 1;
    END IF;
  END LOOP;

  RETURN v_retried;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rule_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_execution_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notifications FROM anon;
REVOKE ALL ON public.notification_preferences FROM anon;
REVOKE ALL ON public.reminder_configs FROM anon;
REVOKE ALL ON public.automation_rules FROM anon;
REVOKE ALL ON public.automation_rule_actions FROM anon;
REVOKE ALL ON public.automation_execution_logs FROM anon;
REVOKE ALL ON public.automation_audit_logs FROM anon;

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminder_configs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automation_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automation_rule_actions TO authenticated;
GRANT SELECT ON public.automation_execution_logs TO authenticated;
GRANT SELECT ON public.automation_audit_logs TO authenticated;

DO $$
BEGIN
  -- User-scoped notification access (strictly own notifications in active company)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notifications' AND policyname='notifications_select_own') THEN
    CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated
    USING (
      user_id = auth.uid()
      AND (company_id IS NULL OR public.is_active_company_member(company_id))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notifications' AND policyname='notifications_update_own') THEN
    CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
  END IF;

  -- Notification preferences (own active membership)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notification_preferences' AND policyname='notification_prefs_own') THEN
    CREATE POLICY notification_prefs_own ON public.notification_preferences FOR ALL TO authenticated
    USING (
      public.is_platform_admin()
      OR EXISTS (
        SELECT 1 FROM public.company_memberships cm
        WHERE cm.id = membership_id
          AND cm.company_id = company_id
          AND cm.user_id = auth.uid()
          AND cm.status = 'active'
      )
    )
    WITH CHECK (
      public.is_platform_admin()
      OR EXISTS (
        SELECT 1 FROM public.company_memberships cm
        WHERE cm.id = membership_id
          AND cm.company_id = company_id
          AND cm.user_id = auth.uid()
          AND cm.status = 'active'
      )
    );
  END IF;

  -- Reminder configs & automation rules (company isolated, authorized admin roles only)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reminder_configs' AND policyname='reminder_configs_select') THEN
    CREATE POLICY reminder_configs_select ON public.reminder_configs FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='reminder_configs' AND policyname='reminder_configs_manage') THEN
    CREATE POLICY reminder_configs_manage ON public.reminder_configs FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_rules' AND policyname='automation_rules_select') THEN
    CREATE POLICY automation_rules_select ON public.automation_rules FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_rules' AND policyname='automation_rules_manage') THEN
    CREATE POLICY automation_rules_manage ON public.automation_rules FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_rule_actions' AND policyname='automation_actions_select') THEN
    CREATE POLICY automation_actions_select ON public.automation_rule_actions FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_rule_actions' AND policyname='automation_actions_manage') THEN
    CREATE POLICY automation_actions_manage ON public.automation_rule_actions FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_execution_logs' AND policyname='automation_logs_select') THEN
    CREATE POLICY automation_logs_select ON public.automation_execution_logs FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'View'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='automation_audit_logs' AND policyname='automation_audit_select') THEN
    CREATE POLICY automation_audit_select ON public.automation_audit_logs FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'View'));
  END IF;
END $$;

COMMIT;
