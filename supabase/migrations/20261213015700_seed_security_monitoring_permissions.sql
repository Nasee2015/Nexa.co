-- =============================================================================
-- Migration: 20261213015700_seed_security_monitoring_permissions.sql
-- Purpose:   Step 15.21 — Register security_audit & security_events features
--            under the settings module and seed permissions for Company CEO &
--            Company Admin (never granting platform-level audit visibility).
-- =============================================================================

BEGIN;

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('settings', 'security_audit', 'View', 'View authorized company audit logs, financial/permission history, and login events'),
  ('settings', 'security_events', 'Manage', 'Review and triage company-scoped security alerts and anomalies')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_sub_id uuid;
  v_ceo_id uuid;
  v_admin_id uuid;
BEGIN
  SELECT sm.id INTO v_sub_id
  FROM public.sub_modules sm
  JOIN public.modules m ON m.id = sm.module_id
  WHERE m.module_key = 'settings' AND sm.sub_module_key = 'company_administration'
  LIMIT 1;

  IF v_sub_id IS NOT NULL THEN
    INSERT INTO public.module_features (sub_module_id, feature_key, name, description, is_active)
    VALUES
      (v_sub_id, 'security_audit', 'Audit & Activity Monitoring', 'Authorized company audit trail, permission change history, and login logs.', true),
      (v_sub_id, 'security_events', 'Security Alert Triage', 'Review and resolve company-scoped security anomalies.', true)
    ON CONFLICT (sub_module_id, feature_key) DO NOTHING;
  END IF;

  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin' LIMIT 1;

  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p
    WHERE p.module_key = 'settings' AND p.feature_key IN ('security_audit', 'security_events')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_admin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_id, p.id FROM public.permissions p
    WHERE p.module_key = 'settings' AND p.feature_key IN ('security_audit', 'security_events')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

COMMIT;
