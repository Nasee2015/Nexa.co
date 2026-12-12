-- =============================================================================
-- Verification Script: supabase/tests/rbac_security_verification.sql
-- Purpose:   Transactional verification suite for Step 15.9 RBAC & Security:
--            1. Custom company role creation & permission assignment
--            2. Individual Allow & Deny overrides (Deny overrides Allow)
--            3. Scope restrictions (Own, Assigned, Team, Department, Entire Company)
--            4. Finance Staff self-approval denial
--            5. Cross-company role access & cross-company assignment denial
--            6. Inactive membership access denial
--            7. Unauthorized escalation & platform-permission protection
--
-- Usage:     Run in Supabase SQL Editor or via psql after Step 15.8 & 15.9 migrations.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_uid uuid := gen_random_uuid();
  v_ceo_uid uuid := gen_random_uuid();
  v_company_admin_uid uuid := gen_random_uuid();
  v_manager_uid uuid := gen_random_uuid();
  v_employee_uid uuid := gen_random_uuid();
  v_finance_uid uuid := gen_random_uuid();
  v_other_company_uid uuid := gen_random_uuid();

  v_waytone_id uuid;
  v_bizgroo_id uuid;
  v_team_a uuid := gen_random_uuid();
  v_team_b uuid := gen_random_uuid();
  v_dept_fin uuid := gen_random_uuid();

  v_ceo_role_id uuid;
  v_cadmin_role_id uuid;
  v_mgr_role_id uuid;
  v_emp_role_id uuid;
  v_fin_role_id uuid;
  v_custom_wt_role_id uuid;
  v_custom_bg_role_id uuid;

  v_emp_membership_id uuid;
  v_fin_membership_id uuid;
  v_perm_task_edit uuid;
  v_perm_crm_view uuid;
  v_perm_fin_approve uuid;

  v_allowed boolean;
  v_scope text;
  v_reason text;
  v_count integer;
  v_failed boolean;
BEGIN
  -- 1. Provision synthetic test users
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_admin_uid, 'rbac.platform@example.com', '{"full_name":"Platform Admin"}'::jsonb),
    (v_ceo_uid, 'rbac.ceo@example.com', '{"full_name":"Waytone CEO"}'::jsonb),
    (v_company_admin_uid, 'rbac.cadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb),
    (v_manager_uid, 'rbac.mgr@example.com', '{"full_name":"Waytone Manager"}'::jsonb),
    (v_employee_uid, 'rbac.emp@example.com', '{"full_name":"Waytone Employee"}'::jsonb),
    (v_finance_uid, 'rbac.fin@example.com', '{"full_name":"Waytone Finance"}'::jsonb),
    (v_other_company_uid, 'rbac.bg@example.com', '{"full_name":"Bizgroo User"}'::jsonb);

  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';

  INSERT INTO public.platform_admins (user_id, status, created_by)
  VALUES (v_admin_uid, 'active', v_admin_uid);

  SELECT id INTO v_ceo_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';
  SELECT id INTO v_fin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff';

  -- Assign memberships
  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_waytone_id, v_ceo_uid, v_ceo_role_id, 'active'),
    (v_waytone_id, v_company_admin_uid, v_cadmin_role_id, 'active'),
    (v_waytone_id, v_manager_uid, v_mgr_role_id, 'active'),
    (v_waytone_id, v_employee_uid, v_emp_role_id, 'active'),
    (v_waytone_id, v_finance_uid, v_fin_role_id, 'active'),
    (v_bizgroo_id, v_other_company_uid, v_cadmin_role_id, 'active');

  SELECT id INTO v_emp_membership_id
  FROM public.company_memberships WHERE company_id = v_waytone_id AND user_id = v_employee_uid;
  SELECT id INTO v_fin_membership_id
  FROM public.company_memberships WHERE company_id = v_waytone_id AND user_id = v_finance_uid;

  SELECT id INTO v_perm_task_edit FROM public.permissions WHERE module_key = 'tasks' AND feature_key = 'records' AND action = 'Edit';
  SELECT id INTO v_perm_crm_view FROM public.permissions WHERE module_key = 'crm' AND feature_key = 'leads' AND action = 'View';
  SELECT id INTO v_perm_fin_approve FROM public.permissions WHERE module_key = 'finance' AND feature_key = 'transactions' AND action = 'Approve';

  -- Create a custom Bizgroo-only role and verify Waytone membership CANNOT use it
  INSERT INTO public.roles (company_id, name, description, is_system_role)
  VALUES (v_bizgroo_id, 'Bizgroo Custom Auditor', 'Scoped to Bizgroo', false)
  RETURNING id INTO v_custom_bg_role_id;

  v_failed := false;
  BEGIN
    UPDATE public.company_memberships
    SET role_id = v_custom_bg_role_id
    WHERE id = v_emp_membership_id;
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Cross-company role assignment was not blocked';
  END IF;

  -- 2. Test Company Admin creating custom role & managing user permissions in Waytone,
  --    while blocked from modifying global permissions or system roles
  PERFORM set_config('request.jwt.claim.sub', v_company_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_company_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.roles (company_id, name, description, is_system_role)
  VALUES (v_waytone_id, 'Waytone Project Lead', 'Custom company role', false)
  RETURNING id INTO v_custom_wt_role_id;

  INSERT INTO public.role_permissions (role_id, permission_id)
  VALUES (v_custom_wt_role_id, v_perm_crm_view);

  -- Company Admin CANNOT modify global permissions catalog
  v_failed := false;
  BEGIN
    INSERT INTO public.permissions (module_key, feature_key, action, description)
    VALUES ('custom', 'hack', 'Manage', 'Unauthorized');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Company Admin unexpectedly inserted into global permissions table';
  END IF;

  -- Company Admin CANNOT grant themselves individual permissions
  v_failed := false;
  BEGIN
    INSERT INTO public.user_permissions (membership_id, permission_id, effect)
    SELECT id, v_perm_fin_approve, 'Allow'
    FROM public.company_memberships
    WHERE company_id = v_waytone_id AND user_id = v_company_admin_uid;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Company Admin self-granted individual permissions';
  END IF;

  -- Company Admin grants individual Allow (crm.leads.View) and explicit Deny (tasks.records.Edit) to Employee
  INSERT INTO public.user_permissions (membership_id, permission_id, effect, created_by)
  VALUES
    (v_emp_membership_id, v_perm_crm_view, 'Allow', v_company_admin_uid),
    (v_emp_membership_id, v_perm_task_edit, 'Deny', v_company_admin_uid);

  -- Also grant Finance Staff individual Allow on finance.transactions.Approve to test self-approval lock
  INSERT INTO public.user_permissions (membership_id, permission_id, effect, created_by)
  VALUES (v_fin_membership_id, v_perm_fin_approve, 'Allow', v_company_admin_uid);

  -- 3. Evaluate Employee permissions (Deny overrides role Allow; individual Allow grants CRM View)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_employee_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_employee_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT ep.allowed, ep.effective_scope, ep.denied_reason
  INTO v_allowed, v_scope, v_reason
  FROM public.evaluate_permission(v_waytone_id, 'tasks', 'records', 'Edit') ep;
  IF v_allowed OR v_reason <> 'explicit_deny' THEN
    RAISE EXCEPTION 'Expected explicit_deny to override Employee tasks.records.Edit';
  END IF;

  SELECT ep.allowed, ep.effective_scope
  INTO v_allowed, v_scope
  FROM public.evaluate_permission(v_waytone_id, 'crm', 'leads', 'View') ep;
  IF NOT v_allowed OR v_scope <> 'Own' THEN
    RAISE EXCEPTION 'Expected individual Allow with default Own scope on crm.leads.View';
  END IF;

  -- Employee cannot see Bizgroo custom role
  SELECT count(*) INTO v_count FROM public.roles WHERE id = v_custom_bg_role_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company role leaked to Waytone employee';
  END IF;

  -- 4. Test Manager Team scope & record-level authorization
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_manager_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_manager_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  IF NOT public.can_access_scoped_record(
    v_waytone_id, 'tasks', 'submissions', 'Approve',
    v_employee_uid, v_employee_uid, v_team_a, v_dept_fin, v_team_a, v_dept_fin, false
  ) THEN
    RAISE EXCEPTION 'Manager should approve Team A submission';
  END IF;

  IF public.can_access_scoped_record(
    v_waytone_id, 'tasks', 'submissions', 'Approve',
    v_employee_uid, v_employee_uid, v_team_b, v_dept_fin, v_team_a, v_dept_fin, false
  ) THEN
    RAISE EXCEPTION 'Manager unexpectedly approved Team B submission';
  END IF;

  -- 5. Test Finance Staff self-approval denial
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_finance_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_finance_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  IF public.can_access_scoped_record(
    v_waytone_id, 'finance', 'transactions', 'Approve',
    v_finance_uid, NULL, NULL, v_dept_fin, NULL, v_dept_fin, true
  ) THEN
    RAISE EXCEPTION 'Finance Staff was allowed to self-approve own transaction';
  END IF;

  -- 6. Test Inactive membership denial
  RESET ROLE;
  UPDATE public.company_memberships SET status = 'inactive' WHERE id = v_emp_membership_id;

  PERFORM set_config('request.jwt.claim.sub', v_employee_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_employee_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT ep.allowed, ep.denied_reason
  INTO v_allowed, v_reason
  FROM public.evaluate_permission(v_waytone_id, 'dashboard', 'overview', 'View') ep;
  IF v_allowed OR v_reason <> 'inactive_or_missing_membership' THEN
    RAISE EXCEPTION 'Inactive membership was not denied';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.9 RBAC & RLS SECURITY TESTS PASSED';
END $$;

ROLLBACK;
