-- =============================================================================
-- Migration: 20261213013500_seed_module_library.sql
-- Purpose:   Seed initial 15-module library, sub_modules, module_features,
--            module_releases metadata, and backfill company_modules.module_id.
-- Notes:     Release metadata describes catalog definitions only and does not
--            imply completed backend business operations for future modules.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Initial 15 Modules
-- -----------------------------------------------------------------------------
INSERT INTO public.modules (module_key, name, description, icon, is_active, sort_order)
VALUES
  ('dashboard', 'Dashboard', 'Executive metrics, activity feeds, and multi-company overview.', 'LayoutDashboard', true, 1),
  ('crm', 'CRM', 'Lead capture, prospect pipeline stages, and sales tracking.', 'Target', true, 2),
  ('clients', 'Clients', 'Corporate client registry, contacts, and SLA retainers.', 'Users', true, 3),
  ('projects', 'Projects', 'Project portfolio, budgets, milestones, and resource allocation.', 'FolderKanban', true, 4),
  ('services', 'Services', 'Standardized service catalog, hourly rates, and retainers.', 'Wrench', true, 5),
  ('tasks', 'Tasks', 'Operational task tracking, assignments, and work submissions.', 'CheckSquare', true, 6),
  ('employees', 'Employees', 'Employee directory, staff profiles, and onboarding records.', 'UserCheck', true, 7),
  ('hr', 'HR & Attendance', 'Shift schedules, attendance logs, and leave approvals.', 'CalendarCheck', true, 8),
  ('performance', 'Performance', 'Appraisal cycles, OKR scorecards, and competency reviews.', 'TrendingUp', true, 9),
  ('finance', 'Finance', 'General ledger, multi-currency vouchers, AP/AR, and journals.', 'DollarSign', true, 10),
  ('payroll', 'Payroll', 'Monthly payroll batches, deductions, and disbursement schedules.', 'Receipt', true, 11),
  ('reports', 'Reports', 'Consolidated financial statements and operational BI analytics.', 'BarChart3', true, 12),
  ('documents', 'Documents', 'Enterprise document vault, contracts, and compliance files.', 'Files', true, 13),
  ('notifications', 'Notifications', 'In-app alerts, audit notices, and workflow reminders.', 'Bell', true, 14),
  ('settings', 'Settings', 'Company preferences, custom roles, permissions, and module requests.', 'Settings', true, 15)
ON CONFLICT (module_key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Seed Submodules
-- -----------------------------------------------------------------------------
INSERT INTO public.sub_modules (module_id, sub_module_key, name, description, sort_order, is_active)
SELECT m.id, v.sub_module_key, v.name, v.description, v.sort_order, true
FROM (
  VALUES
    ('dashboard', 'executive_summary', 'Executive Summary', 'KPIs and multi-company consolidated indicators', 1),
    ('crm', 'pipeline_management', 'Pipeline Management', 'Leads, stages, and conversion funnels', 1),
    ('clients', 'account_directory', 'Account Directory', 'Client organizations and SLA profiles', 1),
    ('projects', 'portfolio_tracking', 'Portfolio Tracking', 'Commercial engagements and milestones', 1),
    ('services', 'service_catalog', 'Service Catalog', 'Billable service SKUs and rate cards', 1),
    ('tasks', 'task_operations', 'Task Operations', 'Operational tasks and submission reviews', 1),
    ('employees', 'staff_management', 'Staff Management', 'Directory and personal profile management', 1),
    ('hr', 'time_and_leave', 'Time & Leave', 'Attendance records and leave approvals', 1),
    ('performance', 'appraisal_cycles', 'Appraisal Cycles', 'Quarterly and annual employee evaluations', 1),
    ('finance', 'ledger_operations', 'Ledger Operations', 'Financial transactions and vouchers', 1),
    ('payroll', 'payroll_processing', 'Payroll Processing', 'Pay runs and statutory deductions', 1),
    ('reports', 'analytics_and_filings', 'Analytics & Filings', 'Financial and executive reports', 1),
    ('documents', 'document_vault', 'Document Vault', 'Contracts, NDAs, and compliance records', 1),
    ('notifications', 'alert_center', 'Alert Center', 'System notifications and activity digests', 1),
    ('settings', 'company_administration', 'Company Administration', 'General settings, roles, permissions, and modules', 1)
) AS v(module_key, sub_module_key, name, description, sort_order)
JOIN public.modules m ON m.module_key = v.module_key
ON CONFLICT (module_id, sub_module_key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Seed Module Features (aligned with permissions.feature_key)
-- -----------------------------------------------------------------------------
INSERT INTO public.module_features (sub_module_id, feature_key, name, description, is_active)
SELECT sm.id, v.feature_key, v.name, v.description, true
FROM (
  VALUES
    ('dashboard', 'executive_summary', 'overview', 'Executive Overview', 'Company KPI cards, recent activities, and task summary'),
    ('crm', 'pipeline_management', 'leads', 'Lead Pipeline', 'Lead intake, qualification, and deal assignment'),
    ('clients', 'account_directory', 'accounts', 'Client Accounts', 'Corporate client registry and billing metadata'),
    ('projects', 'portfolio_tracking', 'records', 'Project Records', 'Project tracking, budgets, and team assignments'),
    ('services', 'service_catalog', 'catalog', 'Service Offerings', 'Hourly rate cards and fixed-fee packages'),
    ('tasks', 'task_operations', 'records', 'Task Board', 'Task creation, editing, and priority assignment'),
    ('tasks', 'task_operations', 'submissions', 'Work Submissions', 'Task deliverable submissions and manager approval'),
    ('employees', 'staff_management', 'self_profile', 'Self-Service Profile', 'View and update own employee profile'),
    ('employees', 'staff_management', 'directory', 'Employee Directory', 'Company-wide roster, search, and lifecycle management'),
    ('hr', 'time_and_leave', 'attendance', 'Attendance & Leave', 'Daily shift logs and leave approval workflow'),
    ('performance', 'appraisal_cycles', 'reviews', 'Performance Reviews', 'OKRs and manager appraisal cycles'),
    ('finance', 'ledger_operations', 'transactions', 'Financial Transactions', 'Journal vouchers and transaction approvals'),
    ('payroll', 'payroll_processing', 'runs', 'Payroll Runs', 'Monthly compensation batches and exports'),
    ('reports', 'analytics_and_filings', 'financial', 'Financial Reports', 'P&L, tax schedules, and BI exports'),
    ('documents', 'document_vault', 'vault', 'Document Repository', 'Upload and store corporate documents'),
    ('notifications', 'alert_center', 'alerts', 'In-App Alerts', 'Real-time header notifications and preference rules'),
    ('settings', 'company_administration', 'general', 'General Settings', 'Company profile, fiscal calendar, and preferences'),
    ('settings', 'company_administration', 'modules', 'Module Visibility', 'View authorized modules and submit feature requests'),
    ('settings', 'company_administration', 'roles', 'Company Roles', 'Custom company-scoped role management'),
    ('settings', 'company_administration', 'permissions', 'Permission Overrides', 'Assign Allow/Deny individual permissions')
) AS v(module_key, sub_module_key, feature_key, name, description)
JOIN public.modules m ON m.module_key = v.module_key
JOIN public.sub_modules sm ON sm.module_id = m.id AND sm.sub_module_key = v.sub_module_key
ON CONFLICT (sub_module_id, feature_key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Backfill company_modules.module_id & Seed notifications module state
-- -----------------------------------------------------------------------------
UPDATE public.company_modules cm_mod
SET
  module_id = m.id,
  enabled_at = COALESCE(cm_mod.enabled_at, cm_mod.created_at)
FROM public.modules m
WHERE cm_mod.module_key = m.module_key
  AND cm_mod.module_id IS NULL;

INSERT INTO public.company_modules (company_id, module_id, module_key, is_enabled, enabled_at)
SELECT c.id, m.id, m.module_key, true, timezone('utc', now())
FROM public.companies c
CROSS JOIN public.modules m
WHERE NOT EXISTS (
  SELECT 1 FROM public.company_modules cm_mod
  WHERE cm_mod.company_id = c.id
    AND (cm_mod.module_id = m.id OR cm_mod.module_key = m.module_key)
);

-- Seed default enabled state in company_module_features
INSERT INTO public.company_module_features (company_id, feature_id, is_enabled)
SELECT c.id, mf.id, true
FROM public.companies c
CROSS JOIN public.module_features mf
ON CONFLICT (company_id, feature_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Seed Initial Module Release Metadata
--    NOTE: Tracks release catalog metadata only (not live module completion).
-- -----------------------------------------------------------------------------
INSERT INTO public.module_releases (module_id, version, release_notes, release_status, release_date)
SELECT
  m.id,
  '0.1.0-foundation',
  CASE
    WHEN m.module_key IN ('dashboard', 'employees', 'settings', 'notifications')
      THEN 'Catalog & UI foundation metadata registered; awaiting full business backend phase.'
    ELSE 'Catalog placeholder & permission definitions registered; business module scheduled for upcoming phases.'
  END,
  CASE
    WHEN m.module_key IN ('dashboard', 'employees', 'settings', 'notifications') THEN 'Beta'
    ELSE 'Planned'
  END,
  timezone('utc', now())
FROM public.modules m
ON CONFLICT (module_id, version) DO NOTHING;

COMMIT;
