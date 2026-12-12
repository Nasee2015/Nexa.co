-- =============================================================================
-- Migration: 20261213014900_seed_reports_permissions_and_timezones.sql
-- Purpose:   Step 15.17 — Granular reporting & export permissions + role grants
--            + default IANA timezones for initial companies.
-- =============================================================================

BEGIN;

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('reports', 'ceo', 'View', 'View Company CEO consolidated dashboard'),
  ('reports', 'crm', 'View', 'View CRM analytics and conversion funnel reports'),
  ('reports', 'projects', 'View', 'View project profitability and service revenue reports'),
  ('reports', 'performance', 'View', 'View employee performance & incentive analytics'),
  ('reports', 'hr', 'View', 'View attendance, leave, and labor cost analytics'),
  ('reports', 'exports', 'Create', 'Create audited PDF, Excel, and CSV report exports')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_admin_id uuid;
  v_manager_id uuid;
  v_finance_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin' LIMIT 1;
  SELECT id INTO v_manager_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager' LIMIT 1;
  SELECT id INTO v_finance_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff' LIMIT 1;

  -- Company CEO & Company Admin get full company analytics & export permissions
  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p
    WHERE p.module_key = 'reports'
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    INSERT INTO public.role_permission_scopes (role_permission_id, scope)
    SELECT rp.id, 'Entire Company'
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_ceo_id AND p.module_key = 'reports'
    ON CONFLICT (role_permission_id) DO NOTHING;
  END IF;

  IF v_admin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_id, p.id FROM public.permissions p
    WHERE p.module_key = 'reports'
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    INSERT INTO public.role_permission_scopes (role_permission_id, scope)
    SELECT rp.id, 'Entire Company'
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_admin_id AND p.module_key = 'reports'
    ON CONFLICT (role_permission_id) DO NOTHING;
  END IF;

  -- Manager: operational CRM, Project, Performance, and HR analytics (Team scope, no company financial P&L exports)
  IF v_manager_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_manager_id, p.id FROM public.permissions p
    WHERE p.module_key = 'reports'
      AND p.feature_key IN ('crm', 'projects', 'performance', 'hr')
      AND p.action = 'View'
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    INSERT INTO public.role_permission_scopes (role_permission_id, scope)
    SELECT rp.id, 'Team'
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_manager_id AND p.module_key = 'reports'
    ON CONFLICT (role_permission_id) DO NOTHING;
  END IF;

  -- Finance Staff: Financial reports + export creation
  IF v_finance_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_finance_id, p.id FROM public.permissions p
    WHERE p.module_key = 'reports'
      AND p.feature_key IN ('financial', 'projects', 'exports')
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    INSERT INTO public.role_permission_scopes (role_permission_id, scope)
    SELECT rp.id, 'Entire Company'
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_finance_id AND p.module_key = 'reports'
    ON CONFLICT (role_permission_id) DO NOTHING;
  END IF;
END $$;

-- Set company timezones cleanly on seeded tenants
UPDATE public.companies
SET timezone = 'Asia/Kolkata'
WHERE slug IN ('waytone', 'ithra-future', 'bizgroo') AND timezone = 'UTC';

COMMIT;
