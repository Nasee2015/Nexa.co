-- =============================================================================
-- Migration: 20261213014500_seed_hr_policies_and_calendars.sql
-- Purpose:   Seed HR edit/settings permissions, default working calendars,
--            company holidays, leave policies, and standard leave types
--            (Casual, Sick, Emergency, Unpaid) across initial companies.
-- =============================================================================

BEGIN;

-- 1. Granular HR Permissions
INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('hr', 'attendance', 'Edit', 'Edit authorized attendance adjustments'),
  ('hr', 'settings', 'Manage', 'Configure company working calendars, holidays, and leave policies')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_cadmin_id uuid;
  v_mgr_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';

  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p WHERE p.module_key = 'hr'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_cadmin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_cadmin_id, p.id FROM public.permissions p WHERE p.module_key = 'hr'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_mgr_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_mgr_id, p.id FROM public.permissions p
    WHERE p.module_key = 'hr' AND p.feature_key = 'attendance' AND p.action = 'Edit'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- 2. Default Mon-Fri Working Calendar (Sunday=0, Saturday=6 as Weekly Off)
INSERT INTO public.company_working_days (
  company_id, day_of_week, is_working_day, is_half_day,
  default_start_time, default_end_time, expected_minutes, grace_minutes,
  overtime_enabled, overtime_threshold_minutes
)
SELECT
  c.id,
  d.dow,
  CASE WHEN d.dow BETWEEN 1 AND 5 THEN true ELSE false END,
  false,
  '09:00:00'::time,
  '18:00:00'::time,
  CASE WHEN d.dow BETWEEN 1 AND 5 THEN 480 ELSE 0 END,
  15,
  true,
  480
FROM public.companies c
CROSS JOIN (SELECT generate_series(0, 6) AS dow) d
ON CONFLICT (company_id, day_of_week) DO NOTHING;

-- 3. Sample Company Holidays
INSERT INTO public.company_holidays (company_id, holiday_date, name, is_optional)
SELECT c.id, v.hdate::date, v.hname, false
FROM public.companies c
CROSS JOIN (
  VALUES
    ('2026-12-25', 'Christmas Day Holiday'),
    ('2027-01-01', 'New Year Day')
) AS v(hdate, hname)
ON CONFLICT (company_id, holiday_date) DO NOTHING;

-- 4. Default Leave Policy & Leave Types per Company
INSERT INTO public.leave_policies (company_id, name, annual_leave_limit, monthly_leave_limit, is_active)
SELECT id, 'Standard Annual Leave Policy', 24, 3, true
FROM public.companies
ON CONFLICT (company_id, lower(name)) DO NOTHING;

INSERT INTO public.leave_types (company_id, name, is_paid, annual_limit, is_active)
SELECT c.id, lt.name, lt.is_paid, lt.annual_limit, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Casual Leave', true, 12),
    ('Sick Leave', true, 8),
    ('Emergency Leave', true, 4),
    ('Unpaid Leave', false, 60)
) AS lt(name, is_paid, annual_limit)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

COMMIT;
