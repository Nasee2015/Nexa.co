-- =============================================================================
-- Migration: 20261213015100_seed_notifications_reminders_automation.sql
-- Purpose:   Step 15.18 — Seed notification/automation permissions, company
--            reminder schedules, and the 11 initial automation rules.
-- =============================================================================

BEGIN;

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('notifications', 'alerts', 'View', 'View own in-app notifications and unread inbox'),
  ('notifications', 'preferences', 'Manage', 'Configure eligible personal notification preferences'),
  ('notifications', 'reminders', 'Manage', 'Configure company reminder lead-time schedules'),
  ('notifications', 'automation', 'Manage', 'Create, activate, or pause company automation rules')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_admin_id uuid;
  v_mgr_id uuid;
  v_emp_id uuid;
  v_fin_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin' LIMIT 1;
  SELECT id INTO v_mgr_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager' LIMIT 1;
  SELECT id INTO v_emp_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee' LIMIT 1;
  SELECT id INTO v_fin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff' LIMIT 1;

  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p WHERE p.module_key = 'notifications'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_admin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_id, p.id FROM public.permissions p WHERE p.module_key = 'notifications'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Manager / Employee / Finance Staff: own alerts & preferences only (no global rule editing)
  FOR v_mgr_id IN
    SELECT id FROM public.roles WHERE company_id IS NULL AND lower(name) IN ('manager', 'employee', 'finance staff')
  LOOP
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_mgr_id, p.id FROM public.permissions p
    WHERE p.module_key = 'notifications' AND p.feature_key IN ('alerts', 'preferences')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END LOOP;
END $$;

-- Seed Default Reminder Schedules for every company
INSERT INTO public.reminder_configs (company_id, reminder_key, label, lead_hours_before, repeat_interval_hours, notify_manager)
SELECT c.id, r.reminder_key, r.label, r.lead_hours, r.repeat_hours, r.notify_mgr
FROM public.companies c
CROSS JOIN (
  VALUES
    ('crm_followup_upcoming', 'Upcoming CRM Follow-ups', 12, 12, false),
    ('crm_followup_missed', 'Missed CRM Follow-ups Escalation', 0, 24, true),
    ('task_deadline_upcoming', 'Upcoming Task Deadlines', 24, 24, false),
    ('task_overdue', 'Overdue Task Escalation', 0, 24, true),
    ('invoice_due_upcoming', 'Invoices Approaching Due Date', 72, 24, false),
    ('pending_approvals', 'Pending Expense & Task Approvals', 24, 24, true),
    ('leave_requests_pending', 'Leave Requests Awaiting Approval', 12, 24, true)
) AS r(reminder_key, label, lead_hours, repeat_hours, notify_mgr)
ON CONFLICT (company_id, reminder_key) DO NOTHING;

-- Seed the 11 Initial Automation Rules per company cleanly
DO $$
DECLARE
  v_comp record;
  v_rule_id uuid;
  v_defs jsonb := '[
    {"name":"New Lead Assigned Alert","trigger":"crm.lead_assigned","action":"notify_assignee","ntype":"lead_assigned","cat":"CRM","title":"New Lead Assigned","msg":"A new CRM lead has been assigned to you.","route":"/crm/leads","mand":false},
    {"name":"Follow-up Due Reminder","trigger":"crm.followup_due","action":"notify_assignee","ntype":"followup_reminder","cat":"CRM","title":"Follow-up Reminder","msg":"You have an upcoming CRM follow-up scheduled.","route":"/crm/followups","mand":false},
    {"name":"Missed Follow-up Escalation","trigger":"crm.followup_missed","action":"notify_manager","ntype":"missed_followup","cat":"CRM","title":"Missed CRM Follow-up","msg":"A scheduled follow-up was missed and requires attention.","route":"/crm/followups","mand":true},
    {"name":"New Task Assigned Alert","trigger":"tasks.task_assigned","action":"notify_assignee","ntype":"task_assigned","cat":"Projects & Tasks","title":"New Task Assigned","msg":"A new project task has been assigned to you.","route":"/tasks","mand":false},
    {"name":"Task Deadline Approaching","trigger":"tasks.deadline_approaching","action":"notify_assignee","ntype":"deadline_reminder","cat":"Projects & Tasks","title":"Task Deadline Reminder","msg":"A task deadline is approaching soon.","route":"/tasks","mand":false},
    {"name":"Overdue Task Escalation","trigger":"tasks.task_overdue","action":"notify_manager","ntype":"task_overdue","cat":"Projects & Tasks","title":"Overdue Task Escalation","msg":"A project task is past its due deadline.","route":"/tasks/manager","mand":true},
    {"name":"Task Revision Requested Alert","trigger":"tasks.revision_requested","action":"notify_assignee","ntype":"revision_required","cat":"Projects & Tasks","title":"Revision Required","msg":"Reviewer requested revisions on your submitted work.","route":"/tasks/my","mand":true},
    {"name":"Leave Request Approval Alert","trigger":"hr.leave_submitted","action":"notify_approver","ntype":"leave_submitted","cat":"HR","title":"Leave Request Submitted","msg":"An employee leave request requires manager review.","route":"/hr/manager","mand":true},
    {"name":"Expense Approval Required","trigger":"finance.expense_submitted","action":"notify_approver","ntype":"expense_approval_required","cat":"Finance","title":"Expense Approval Required","msg":"A submitted expense claim is awaiting review.","route":"/finance/expense-approvals","mand":true},
    {"name":"Invoice Approaching Due Date","trigger":"finance.invoice_due_approaching","action":"notify_finance_staff","ntype":"invoice_due_reminder","cat":"Finance","title":"Invoice Due Reminder","msg":"Client invoice due date is approaching.","route":"/finance/invoices","mand":false},
    {"name":"Client Payment Received Alert","trigger":"finance.payment_received","action":"notify_finance_staff","ntype":"payment_received","cat":"Finance","title":"Client Payment Received","msg":"A client payment has been posted to the canonical ledger.","route":"/finance/payments","mand":false}
  ]'::jsonb;
  v_item jsonb;
BEGIN
  FOR v_comp IN SELECT id FROM public.companies
  LOOP
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_defs)
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.automation_rules
        WHERE company_id = v_comp.id AND name = v_item->>'name'
      ) THEN
        INSERT INTO public.automation_rules (company_id, name, description, event_trigger, is_mandatory, is_active)
        VALUES (
          v_comp.id,
          v_item->>'name',
          'Standard system automation rule seeded in Step 15.18.',
          v_item->>'trigger',
          (v_item->>'mand')::boolean,
          true
        )
        RETURNING id INTO v_rule_id;

        INSERT INTO public.automation_rule_actions (
          company_id, rule_id, action_type, notification_type, category,
          title_template, message_template, action_route, is_mandatory, sort_order
        )
        VALUES (
          v_comp.id,
          v_rule_id,
          v_item->>'action',
          v_item->>'ntype',
          v_item->>'cat',
          v_item->>'title',
          v_item->>'msg',
          v_item->>'route',
          (v_item->>'mand')::boolean,
          1
        );

        -- Rules 3, 6, 11 also notify secondary stakeholders (employee or PM)
        IF (v_item->>'trigger') IN ('crm.followup_missed', 'tasks.task_overdue') THEN
          INSERT INTO public.automation_rule_actions (
            company_id, rule_id, action_type, notification_type, category,
            title_template, message_template, action_route, is_mandatory, sort_order
          )
          VALUES (
            v_comp.id, v_rule_id, 'notify_assignee', v_item->>'ntype', v_item->>'cat',
            v_item->>'title', v_item->>'msg', v_item->>'route', (v_item->>'mand')::boolean, 2
          );
        ELSIF (v_item->>'trigger') = 'finance.payment_received' THEN
          INSERT INTO public.automation_rule_actions (
            company_id, rule_id, action_type, notification_type, category,
            title_template, message_template, action_route, is_mandatory, sort_order
          )
          VALUES (
            v_comp.id, v_rule_id, 'notify_project_manager', v_item->>'ntype', v_item->>'cat',
            v_item->>'title', v_item->>'msg', '/projects', false, 2
          );
        END IF;
      END IF;
    END LOOP;
  END LOOP;
END $$;

COMMIT;
