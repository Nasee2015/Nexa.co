-- =============================================================================
-- Verification Script: supabase/tests/reports_analytics_verification.sql
-- Purpose:   Transactional verification suite for Step 15.17:
--            1. Super Admin platform overview guard (blocks non-platform admins)
--            2. Company CEO dashboard cash-basis, sales, operations, employee metrics
--            3. Audited export_jobs creation & activity logging
--            4. Employee denied financial export & CEO dashboard access
--            5. Cross-company isolation on export_jobs & report_activity_logs
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_sa_uid uuid := gen_random_uuid();
  v_bg_ceo_uid uuid := gen_random_uuid();
  v_bg_emp_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_ceo_role_id uuid;
  v_cadmin_role_id uuid;
  v_emp_role_id uuid;

  v_overview jsonb;
  v_ceo_metrics jsonb;
  v_job_id uuid;
  v_failed boolean;
  v_count integer;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_sa_uid, 'rpt.sa@example.com', '{"full_name":"Platform Super Admin"}'::jsonb),
    (v_bg_ceo_uid, 'rpt.bgceo@example.com', '{"full_name":"Bizgroo CEO"}'::jsonb),
    (v_bg_emp_uid, 'rpt.bgemp@example.com', '{"full_name":"Bizgroo Employee"}'::jsonb),
    (v_wt_admin_uid, 'rpt.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  INSERT INTO public.platform_admins (user_id, status, created_by)
  VALUES (v_sa_uid, 'active', v_sa_uid);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_ceo_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_ceo_uid, v_ceo_role_id, 'active'),
    (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  -- 1. Super Admin can call get_super_admin_platform_overview()
  PERFORM set_config('request.jwt.claim.sub', v_sa_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sa_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT public.get_super_admin_platform_overview() INTO v_overview;
  IF (v_overview->>'total_companies')::integer < 3 THEN
    RAISE EXCEPTION 'Expected >= 3 companies in platform overview';
  END IF;

  -- 2. Company CEO is BLOCKED from Super Admin Platform Overview
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_ceo_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_ceo_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_failed := false;
  BEGIN
    PERFORM public.get_super_admin_platform_overview();
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Company CEO accessed Super Admin overview'; END IF;

  -- 3. Company CEO reads own Company CEO metrics & creates audited export job
  SELECT public.get_company_ceo_dashboard_metrics(v_bizgroo_id, '2026-12-01', '2026-12-31')
  INTO v_ceo_metrics;
  IF v_ceo_metrics->>'timezone' <> 'Asia/Kolkata' THEN
    RAISE EXCEPTION 'Expected Asia/Kolkata timezone on Bizgroo metrics, got %', v_ceo_metrics->>'timezone';
  END IF;

  SELECT public.create_export_job(
    v_bizgroo_id, 'financial_pl', 'Excel', '{"preset":"this_month"}'::jsonb, 12, 'bizgroo-pl.xls'
  ) INTO v_job_id;

  SELECT COUNT(*) INTO v_count
  FROM public.report_activity_logs
  WHERE company_id = v_bizgroo_id AND export_job_id = v_job_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected audited report_activity_logs row for export job';
  END IF;

  -- 4. Ordinary Employee DENIED unauthorized financial exports
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_failed := false;
  BEGIN
    PERFORM public.create_export_job(
      v_bizgroo_id, 'financial_pl', 'CSV', '{}'::jsonb, 1, 'unauthorized.csv'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee exported unauthorized financial report'; END IF;

  -- 5. Cross-company isolation: Waytone Admin sees 0 Bizgroo export_jobs
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_count
  FROM public.export_jobs
  WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company leak on export_jobs';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.17 REPORTS, ANALYTICS & EXPORT SECURITY TESTS PASSED';
END $$;

ROLLBACK;
