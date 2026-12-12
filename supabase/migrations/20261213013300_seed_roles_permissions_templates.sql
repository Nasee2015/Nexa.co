-- =============================================================================
-- Migration: 20261213013300_seed_roles_permissions_templates.sql
-- Purpose:   Seed canonical permissions catalog, initial system role templates,
--            role-permission scopes, and initial enabled company modules.
-- Notes:     Idempotent (ON CONFLICT DO NOTHING) and wrapped in a transaction.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Canonical Permissions Catalog
-- -----------------------------------------------------------------------------
INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  -- Dashboard
  ('dashboard', 'overview', 'View', 'View executive dashboard indicators'),

  -- CRM & Clients
  ('crm', 'leads', 'View', 'View CRM leads and pipeline'),
  ('crm', 'leads', 'Create', 'Create new CRM leads'),
  ('crm', 'leads', 'Edit', 'Edit CRM lead details'),
  ('crm', 'leads', 'Delete', 'Delete CRM leads'),
  ('crm', 'leads', 'Assign', 'Assign CRM leads to staff'),
  ('crm', 'leads', 'Export', 'Export CRM pipeline records'),

  ('clients', 'accounts', 'View', 'View client directory and profiles'),
  ('clients', 'accounts', 'Create', 'Create client accounts'),
  ('clients', 'accounts', 'Edit', 'Update client account details'),
  ('clients', 'accounts', 'Delete', 'Archive or delete client accounts'),

  -- Projects, Services & Tasks
  ('projects', 'records', 'View', 'View project engagements'),
  ('projects', 'records', 'Create', 'Create new projects'),
  ('projects', 'records', 'Edit', 'Update project schedules and budgets'),
  ('projects', 'records', 'Delete', 'Remove projects'),
  ('projects', 'records', 'Assign', 'Assign members to projects'),

  ('services', 'catalog', 'View', 'View service catalog and rates'),
  ('services', 'catalog', 'Manage', 'Manage service catalog definitions'),

  ('tasks', 'records', 'View', 'View tasks and assignments'),
  ('tasks', 'records', 'Create', 'Create tasks'),
  ('tasks', 'records', 'Edit', 'Update permitted task information'),
  ('tasks', 'records', 'Delete', 'Delete tasks'),
  ('tasks', 'records', 'Assign', 'Assign tasks to team members'),
  ('tasks', 'submissions', 'View', 'View task work submissions'),
  ('tasks', 'submissions', 'Create', 'Submit work for review'),
  ('tasks', 'submissions', 'Edit', 'Revise submitted task work'),
  ('tasks', 'submissions', 'Approve', 'Approve authorized task submissions'),

  -- Employees, HR & Performance
  ('employees', 'self_profile', 'View', 'View own employee profile'),
  ('employees', 'self_profile', 'Edit', 'Update own permitted profile info'),
  ('employees', 'directory', 'View', 'View employee directory'),
  ('employees', 'directory', 'Create', 'Create employee records'),
  ('employees', 'directory', 'Edit', 'Edit employee records'),
  ('employees', 'directory', 'Delete', 'Deactivate or remove employees'),
  ('employees', 'directory', 'Manage', 'Full company employee administration'),

  ('hr', 'attendance', 'View', 'View attendance and leave records'),
  ('hr', 'attendance', 'Create', 'Submit attendance or leave requests'),
  ('hr', 'attendance', 'Approve', 'Approve team leave and timesheets'),

  ('performance', 'reviews', 'View', 'View performance reviews'),
  ('performance', 'reviews', 'Manage', 'Manage appraisal cycles'),

  -- Finance, Payroll & Reports
  ('finance', 'transactions', 'View', 'View financial ledger and transactions'),
  ('finance', 'transactions', 'Create', 'Create financial entries and vouchers'),
  ('finance', 'transactions', 'Edit', 'Edit draft financial entries'),
  ('finance', 'transactions', 'Delete', 'Void or delete draft financial entries'),
  ('finance', 'transactions', 'Approve', 'Approve restricted financial transactions'),
  ('finance', 'transactions', 'Export', 'Export financial statements'),

  ('payroll', 'runs', 'View', 'View payroll runs and compensation summaries'),
  ('payroll', 'runs', 'Create', 'Prepare payroll batches'),
  ('payroll', 'runs', 'Edit', 'Adjust draft payroll items'),
  ('payroll', 'runs', 'Approve', 'Approve payroll disbursements'),
  ('payroll', 'runs', 'Export', 'Export payroll bank and tax schedules'),

  ('reports', 'financial', 'View', 'View company reports and BI analytics'),
  ('reports', 'financial', 'Export', 'Export company reports'),

  ('documents', 'vault', 'View', 'View authorized company documents'),
  ('documents', 'vault', 'Create', 'Upload company documents'),
  ('documents', 'vault', 'Delete', 'Remove company documents'),

  -- Company Settings (scoped to a single company; never platform-level)
  ('settings', 'general', 'View', 'View company settings'),
  ('settings', 'general', 'Manage', 'Manage company profile and preferences'),
  ('settings', 'modules', 'Manage', 'Enable or configure company modules'),
  ('settings', 'roles', 'View', 'View company roles'),
  ('settings', 'roles', 'Manage', 'Create and manage company custom roles'),
  ('settings', 'permissions', 'View', 'View user permission overrides'),
  ('settings', 'permissions', 'Manage', 'Assign Allow/Deny user permission overrides')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Seed Initial System Role Templates (company_id IS NULL, is_system_role = true)
--    Note: Super Admin remains separated in public.platform_admins.
-- -----------------------------------------------------------------------------
INSERT INTO public.roles (company_id, name, description, is_system_role)
SELECT NULL, v.name, v.description, true
FROM (
  VALUES
    ('Company CEO', 'Full authorized company-level leadership access across all enabled company modules.'),
    ('Company Admin', 'Manages employees, enabled modules, custom roles, and company settings within authorized limits.'),
    ('Manager', 'Views own team and assigned projects; manages assigned tasks and approves authorized submissions.'),
    ('Employee', 'Views own profile and assigned tasks; updates permitted task details and submits work for review.'),
    ('Finance Staff', 'Accesses authorized finance and payroll functions without self-approval authority on restricted transactions.')
) AS v(name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles r
  WHERE r.company_id IS NULL AND lower(r.name) = lower(v.name)
);

-- -----------------------------------------------------------------------------
-- 3. Seed Role Permissions & Scopes for Initial Templates
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_ceo_id uuid;
  v_admin_id uuid;
  v_manager_id uuid;
  v_employee_id uuid;
  v_finance_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_manager_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_employee_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';
  SELECT id INTO v_finance_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff';

  -- A. Company CEO: Full authorized company-level access (Entire Company)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_ceo_id, p.id
  FROM public.permissions p
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  INSERT INTO public.role_permission_scopes (role_permission_id, scope)
  SELECT rp.id, 'Entire Company'
  FROM public.role_permissions rp
  WHERE rp.role_id = v_ceo_id
  ON CONFLICT (role_permission_id) DO NOTHING;

  -- B. Company Admin: Employees, modules, settings, and operational management (Entire Company)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_admin_id, p.id
  FROM public.permissions p
  WHERE p.module_key IN (
    'dashboard', 'crm', 'clients', 'projects', 'services', 'tasks',
    'employees', 'hr', 'performance', 'documents', 'reports', 'settings'
  )
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  INSERT INTO public.role_permission_scopes (role_permission_id, scope)
  SELECT rp.id, 'Entire Company'
  FROM public.role_permissions rp
  WHERE rp.role_id = v_admin_id
  ON CONFLICT (role_permission_id) DO NOTHING;

  -- C. Manager: Team & Assigned scope
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_manager_id, p.id
  FROM public.permissions p
  WHERE (p.module_key = 'dashboard' AND p.feature_key = 'overview' AND p.action = 'View')
     OR (p.module_key = 'employees' AND p.feature_key = 'directory' AND p.action = 'View')
     OR (p.module_key = 'employees' AND p.feature_key = 'self_profile' AND p.action IN ('View', 'Edit'))
     OR (p.module_key = 'projects' AND p.feature_key = 'records' AND p.action = 'View')
     OR (p.module_key = 'tasks' AND p.feature_key = 'records' AND p.action IN ('View', 'Create', 'Edit', 'Assign'))
     OR (p.module_key = 'tasks' AND p.feature_key = 'submissions' AND p.action IN ('View', 'Approve'))
     OR (p.module_key = 'hr' AND p.feature_key = 'attendance' AND p.action IN ('View', 'Approve'))
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  INSERT INTO public.role_permission_scopes (role_permission_id, scope)
  SELECT rp.id,
    CASE
      WHEN p.module_key = 'employees' AND p.feature_key = 'self_profile' THEN 'Own'
      WHEN p.module_key IN ('projects', 'tasks') AND p.feature_key = 'records' THEN 'Assigned'
      ELSE 'Team'
    END
  FROM public.role_permissions rp
  JOIN public.permissions p ON p.id = rp.permission_id
  WHERE rp.role_id = v_manager_id
  ON CONFLICT (role_permission_id) DO NOTHING;

  -- D. Employee: Own & Assigned scope
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_employee_id, p.id
  FROM public.permissions p
  WHERE (p.module_key = 'dashboard' AND p.feature_key = 'overview' AND p.action = 'View')
     OR (p.module_key = 'employees' AND p.feature_key = 'self_profile' AND p.action IN ('View', 'Edit'))
     OR (p.module_key = 'tasks' AND p.feature_key = 'records' AND p.action IN ('View', 'Edit'))
     OR (p.module_key = 'tasks' AND p.feature_key = 'submissions' AND p.action IN ('View', 'Create', 'Edit'))
     OR (p.module_key = 'hr' AND p.feature_key = 'attendance' AND p.action IN ('View', 'Create'))
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  INSERT INTO public.role_permission_scopes (role_permission_id, scope)
  SELECT rp.id,
    CASE
      WHEN p.module_key = 'tasks' AND p.feature_key = 'records' THEN 'Assigned'
      ELSE 'Own'
    END
  FROM public.role_permissions rp
  JOIN public.permissions p ON p.id = rp.permission_id
  WHERE rp.role_id = v_employee_id
  ON CONFLICT (role_permission_id) DO NOTHING;

  -- E. Finance Staff: Authorized finance & payroll functions (no Approve on restricted transactions)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_finance_id, p.id
  FROM public.permissions p
  WHERE (p.module_key = 'dashboard' AND p.feature_key = 'overview' AND p.action = 'View')
     OR (p.module_key = 'employees' AND p.feature_key = 'self_profile' AND p.action IN ('View', 'Edit'))
     OR (p.module_key = 'finance' AND p.feature_key = 'transactions' AND p.action IN ('View', 'Create', 'Edit', 'Export'))
     OR (p.module_key = 'payroll' AND p.feature_key = 'runs' AND p.action IN ('View', 'Create', 'Edit', 'Export'))
     OR (p.module_key = 'reports' AND p.feature_key = 'financial' AND p.action IN ('View', 'Export'))
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  INSERT INTO public.role_permission_scopes (role_permission_id, scope)
  SELECT rp.id,
    CASE
      WHEN p.module_key = 'employees' AND p.feature_key = 'self_profile' THEN 'Own'
      WHEN p.module_key = 'dashboard' THEN 'Department'
      ELSE 'Entire Company'
    END
  FROM public.role_permissions rp
  JOIN public.permissions p ON p.id = rp.permission_id
  WHERE rp.role_id = v_finance_id
  ON CONFLICT (role_permission_id) DO NOTHING;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Enable Initial Modules for Existing Companies
-- -----------------------------------------------------------------------------
INSERT INTO public.company_modules (company_id, module_key, is_enabled)
SELECT c.id, m.module_key, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('dashboard'),
    ('crm'),
    ('clients'),
    ('projects'),
    ('services'),
    ('tasks'),
    ('employees'),
    ('hr'),
    ('performance'),
    ('finance'),
    ('payroll'),
    ('reports'),
    ('documents'),
    ('settings')
) AS m(module_key)
ON CONFLICT (company_id, module_key) DO NOTHING;

COMMIT;
