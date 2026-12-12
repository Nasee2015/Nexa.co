-- =============================================================================
-- Migration: 20261213014300_seed_performance_points_and_rules.sql
-- Purpose:   Seed granular performance/points/incentive permissions, initial
--            configurable point rules, leaderboard weights, commission rules,
--            and bonus rules for initial companies (idempotent).
-- =============================================================================

BEGIN;

-- 1. Seed Granular Performance Permissions & Role Assignments
INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('performance', 'points', 'View', 'View own or authorized point transactions'),
  ('performance', 'points', 'Create', 'Propose or credit point transactions'),
  ('performance', 'points', 'Approve', 'Approve, reject, or reverse point transactions'),
  ('performance', 'incentives', 'View', 'View own or authorized commissions and bonuses'),
  ('performance', 'incentives', 'Create', 'Propose commissions and bonus awards'),
  ('performance', 'incentives', 'Approve', 'Approve or reject commission and bonus incentives'),
  ('performance', 'leaderboard', 'View', 'View company performance leaderboard rankings')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_cadmin_id uuid;
  v_mgr_id uuid;
  v_emp_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  -- Company CEO & Company Admin get full company performance & incentive permissions
  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p WHERE p.module_key = 'performance'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_cadmin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_cadmin_id, p.id FROM public.permissions p WHERE p.module_key = 'performance'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Manager: View/Manage team reviews, credit & approve points, propose incentives, view leaderboard
  IF v_mgr_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_mgr_id, p.id FROM public.permissions p
    WHERE p.module_key = 'performance'
      AND (
        (p.feature_key = 'points' AND p.action IN ('View', 'Create', 'Approve'))
        OR (p.feature_key = 'incentives' AND p.action IN ('View', 'Create'))
        OR (p.feature_key IN ('reviews', 'leaderboard') AND p.action = 'View')
      )
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Employee: View own performance, points, incentives, and leaderboard only
  IF v_emp_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_emp_id, p.id FROM public.permissions p
    WHERE p.module_key = 'performance' AND p.action = 'View'
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    INSERT INTO public.role_permission_scopes (role_permission_id, scope)
    SELECT rp.id, 'Own'
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_emp_id AND p.module_key = 'performance'
    ON CONFLICT (role_permission_id) DO NOTHING;
  END IF;
END $$;

-- 2. Default Leaderboard Configs per Initial Company
INSERT INTO public.leaderboard_configs (company_id, points_weight, completion_weight, on_time_weight, quality_weight)
SELECT id, 1.0, 0.5, 0.5, 10.0 FROM public.companies
ON CONFLICT (company_id) DO NOTHING;

-- 3. Seed Editable Point Rules (Including Bizgroo sample rules)
INSERT INTO public.point_rules (
  company_id, task_type, base_points, late_penalty_enabled, late_penalty_percentage,
  revision_penalty_enabled, revision_penalty_points, approval_required, is_active
)
SELECT c.id, v.task_type, v.base_points, true, 15, true, 2, true, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Script Writing', 10),
    ('Video Shooting', 20),
    ('Video Editing', 25),
    ('Poster Design', 8),
    ('Meta Ads Setup', 15),
    ('Website Development', 50)
) AS v(task_type, base_points)
WHERE c.slug = 'bizgroo'
ON CONFLICT DO NOTHING;

INSERT INTO public.point_rules (
  company_id, task_type, base_points, late_penalty_enabled, late_penalty_percentage,
  revision_penalty_enabled, revision_penalty_points, approval_required, is_active
)
SELECT c.id, v.task_type, v.base_points, true, 10, false, 0, true, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Deliverable', 15),
    ('Review', 8),
    ('Approval', 5)
) AS v(task_type, base_points)
WHERE c.slug IN ('waytone', 'ithra-future')
ON CONFLICT DO NOTHING;

-- 4. Seed Sample Commission & Bonus Rules
INSERT INTO public.commission_rules (company_id, name, rule_type, rate_value, base_amount_source, is_active)
SELECT c.id, v.name, v.rule_type, v.rate_value, v.source, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Project Delivery Percentage (5%)', 'Percentage', 5.0, 'AgreedPrice'),
    ('Website Launch Fixed Commission', 'Project-Based', 250.0, 'ProjectBudget'),
    ('Ad Campaign Setup Bonus Commission', 'Task-Based', 75.0, 'TaskFlat')
) AS v(name, rule_type, rate_value, source)
WHERE c.slug = 'bizgroo'
ON CONFLICT (company_id, lower(name)) DO NOTHING;

INSERT INTO public.bonus_rules (company_id, name, bonus_type, default_amount, target_threshold, is_active)
SELECT c.id, v.name, v.bonus_type, v.default_amount, v.threshold, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Monthly High Performer Bonus', 'Monthly', 300.00, 100.00),
    ('Quarterly KPI Target Bonus', 'Target Achievement', 500.00, 250.00),
    ('Special Client Recognition Award', 'Special', 150.00, NULL)
) AS v(name, bonus_type, default_amount, threshold)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

COMMIT;
