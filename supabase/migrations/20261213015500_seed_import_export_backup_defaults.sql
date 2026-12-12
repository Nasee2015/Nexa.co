-- =============================================================================
-- Migration: 20261213015500_seed_import_export_backup_defaults.sql
-- Purpose:   Step 15.20 — Seed Data Import/Export/Backup permissions and
--            initial Daily/Weekly schedule definitions.
-- =============================================================================

BEGIN;

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('data', 'import', 'Manage', 'Upload, map, validate, and import CSV/XLSX bulk datasets'),
  ('data', 'export', 'Create', 'Export filtered company entity datasets to CSV, XLSX, and PDF'),
  ('backups', 'company', 'Manage', 'Create, verify, and safely restore authorized company-level logical backups'),
  ('backups', 'platform', 'Manage', 'Control platform-wide database backups and cross-tenant infrastructure')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_admin_id uuid;
  v_fin_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin' LIMIT 1;
  SELECT id INTO v_fin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff' LIMIT 1;

  -- Company CEO & Company Admin get company-scoped import, export, and company-backup permissions (NEVER platform backup permission)
  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p
    WHERE (p.module_key = 'data') OR (p.module_key = 'backups' AND p.feature_key = 'company')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_admin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_id, p.id FROM public.permissions p
    WHERE (p.module_key = 'data') OR (p.module_key = 'backups' AND p.feature_key = 'company')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_fin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_fin_id, p.id FROM public.permissions p
    WHERE p.module_key = 'data' AND p.feature_key = 'export'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- Seed default Platform Daily & Weekly schedule policies (metadata only until cron deployment)
INSERT INTO public.backup_schedules (company_id, scope, frequency, retention_days, notify_on_failure, is_active)
SELECT NULL, 'Platform', v.freq, v.ret_days, true, true
FROM (VALUES ('Daily', 14), ('Weekly', 90)) AS v(freq, ret_days)
WHERE NOT EXISTS (
  SELECT 1 FROM public.backup_schedules bs
  WHERE bs.scope = 'Platform' AND bs.frequency = v.freq
);

INSERT INTO public.backup_schedules (company_id, scope, frequency, retention_days, notify_on_failure, is_active)
SELECT c.id, 'Company', 'Daily', 30, true, true
FROM public.companies c
WHERE NOT EXISTS (
  SELECT 1 FROM public.backup_schedules bs
  WHERE bs.company_id = c.id AND bs.scope = 'Company' AND bs.frequency = 'Daily'
);

COMMIT;
