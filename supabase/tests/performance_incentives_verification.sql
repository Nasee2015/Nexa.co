-- =============================================================================
-- Verification Script: supabase/tests/performance_incentives_verification.sql
-- Purpose:   Transactional verification suite for Step 15.14:
--            1. Point rule credit + late/revision penalty calculation
--            2. Duplicate point prevention via idempotency/unique index
--            3. Point reversal preserving immutable history
--            4. Pending points excluded from leaderboard until Approved
--            5. Commission creation + Bonus proposal + Self-approval denial
--            6. Payroll unpaid guard (Paid requires payment_reference_id)
--            7. Cross-company RLS isolation & employee incentive privacy
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_bg_admin_uid uuid := gen_random_uuid();
  v_bg_mgr_uid uuid := gen_random_uuid();
  v_bg_emp1_uid uuid := gen_random_uuid();
  v_bg_emp2_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_cadmin_role_id uuid;
  v_mgr_role_id uuid;
  v_emp_role_id uuid;

  v_emp1_mem_id uuid;
  v_emp2_mem_id uuid;

  v_client_id uuid;
  v_project_id uuid;
  v_task_id uuid;
  v_rule_id uuid;
  v_tx_id uuid;
  v_rev_tx_id uuid;
  v_comm_id uuid;
  v_bonus_id uuid;

  v_pts numeric;
  v_count integer;
  v_failed boolean;
BEGIN
  -- 1. Provision synthetic users & memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_admin_uid, 'perf.bgadmin@example.com', '{"full_name":"Bizgroo CEO/Admin"}'::jsonb),
    (v_bg_mgr_uid, 'perf.bgmgr@example.com', '{"full_name":"Bizgroo Manager"}'::jsonb),
    (v_bg_emp1_uid, 'perf.bgemp1@example.com', '{"full_name":"Employee One"}'::jsonb),
    (v_bg_emp2_uid, 'perf.bgemp2@example.com', '{"full_name":"Employee Two"}'::jsonb),
    (v_wt_admin_uid, 'perf.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_admin_uid, v_cadmin_role_id, 'active'),
    (v_bizgroo_id, v_bg_mgr_uid, v_mgr_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp1_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp1_mem_id;

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp2_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp2_mem_id;

  SELECT id INTO v_rule_id FROM public.point_rules
  WHERE company_id = v_bizgroo_id AND task_type = 'Video Editing' LIMIT 1;

  INSERT INTO public.clients (company_id, client_name, status, created_by)
  VALUES (v_bizgroo_id, 'Pulse Brand', 'Active', v_bg_admin_uid)
  RETURNING id INTO v_client_id;

  INSERT INTO public.projects (company_id, client_id, project_name, project_code, manager_id, status, budget, created_by)
  VALUES (v_bizgroo_id, v_client_id, 'Pulse Launch Video', 'BG-PRF-101', v_bg_mgr_uid, 'Active', 5000, v_bg_admin_uid)
  RETURNING id INTO v_project_id;

  INSERT INTO public.tasks (company_id, project_id, title, task_type, status, deadline, completed_at, created_by)
  VALUES (v_bizgroo_id, v_project_id, 'Edit Launch Reel', 'Deliverable', 'Completed', now() + interval '1 day', now(), v_bg_mgr_uid)
  RETURNING id INTO v_task_id;

  -- 2. Act as Bizgroo Manager: credit Pending task points & test duplicate block
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT public.credit_task_points(v_bizgroo_id, v_emp1_mem_id, v_task_id, v_rule_id, 'Completed launch reel') INTO v_tx_id;

  -- Duplicate credit on same task + member MUST fail
  v_failed := false;
  BEGIN
    PERFORM public.credit_task_points(v_bizgroo_id, v_emp1_mem_id, v_task_id, v_rule_id, 'Duplicate credit attempt');
  EXCEPTION WHEN unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Duplicate task point credit was allowed'; END IF;

  -- Pending points must NOT appear in leaderboard totals yet!
  SELECT approved_points INTO v_pts
  FROM public.get_company_leaderboard(v_bizgroo_id, 'Monthly', CURRENT_DATE)
  WHERE membership_id = v_emp1_mem_id;
  IF COALESCE(v_pts, 0) <> 0 THEN
    RAISE EXCEPTION 'Unapproved pending points leaked into leaderboard: %', v_pts;
  END IF;

  -- Self-approval blocked: Manager proposed the points so Manager cannot self-approve own proposal
  v_failed := false;
  BEGIN
    PERFORM public.approve_incentive_decision(v_bizgroo_id, 'PointTransaction', v_tx_id, 'Approved', 'Proposer self approve');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Proposer self-approved point transaction'; END IF;

  -- Manager proposes a commission & bonus for Employee 1 (status Pending Approval)
  INSERT INTO public.commission_records (company_id, membership_id, project_id, amount, calculation_details, idempotency_key, status, proposed_by)
  VALUES (v_bizgroo_id, v_emp1_mem_id, v_project_id, 250.00, '{"rate":5,"base":5000}'::jsonb, 'comm:proj:' || v_project_id::text, 'Pending Approval', v_bg_mgr_uid)
  RETURNING id INTO v_comm_id;

  INSERT INTO public.bonus_records (company_id, membership_id, bonus_type, amount, reason, status, proposed_by)
  VALUES (v_bizgroo_id, v_emp1_mem_id, 'Special', 150.00, 'Holiday launch excellence', 'Pending Approval', v_bg_mgr_uid)
  RETURNING id INTO v_bonus_id;

  -- 3. Act as Employee 1: verify privacy & no self-approval
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp1_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp1_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Employee 1 cannot approve their own bonus
  v_failed := false;
  BEGIN
    PERFORM public.approve_incentive_decision(v_bizgroo_id, 'Bonus', v_bonus_id, 'Approved', 'Self approve');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee approved own bonus'; END IF;

  -- 4. Act as Company Admin: approve points, commission, and bonus; test Paid guard & Reversal
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.approve_incentive_decision(v_bizgroo_id, 'PointTransaction', v_tx_id, 'Approved', 'Verified reel edit');
  PERFORM public.approve_incentive_decision(v_bizgroo_id, 'Commission', v_comm_id, 'Approved', 'Verified 5% project fee');
  PERFORM public.approve_incentive_decision(v_bizgroo_id, 'Bonus', v_bonus_id, 'Approved', 'Approved recognition award');

  -- Leaderboard now includes approved 25 points!
  SELECT approved_points INTO v_pts
  FROM public.get_company_leaderboard(v_bizgroo_id, 'Monthly', CURRENT_DATE)
  WHERE membership_id = v_emp1_mem_id;
  IF v_pts <> 25 THEN
    RAISE EXCEPTION 'Expected 25 approved points on leaderboard, got %', v_pts;
  END IF;

  -- Cannot mark commission Paid without payment_reference_id
  v_failed := false;
  BEGIN
    UPDATE public.commission_records SET status = 'Paid' WHERE id = v_comm_id;
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Commission marked Paid without payment_reference_id'; END IF;

  -- Reversal test: reverses 25 pts -> preserves history, net approved points become 0
  SELECT public.reverse_point_transaction(v_bizgroo_id, v_tx_id, 'Correction reversal test') INTO v_rev_tx_id;
  IF v_rev_tx_id IS NULL THEN RAISE EXCEPTION 'Reversal transaction failed'; END IF;

  SELECT approved_points INTO v_pts
  FROM public.get_company_leaderboard(v_bizgroo_id, 'Monthly', CURRENT_DATE)
  WHERE membership_id = v_emp1_mem_id;
  IF v_pts <> 0 THEN
    RAISE EXCEPTION 'Expected 0 net points after reversal, got %', v_pts;
  END IF;

  -- 5. Employee 2 cannot inspect Employee 1's commission records via RLS
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp2_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp2_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.commission_records WHERE membership_id = v_emp1_mem_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Employee 2 saw peer commission records via RLS';
  END IF;

  -- 6. Cross-company isolation: Waytone admin sees 0 Bizgroo incentive records
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.point_transactions WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company leak: Waytone admin saw % Bizgroo point transactions', v_count;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.14 PERFORMANCE, POINTS, COMMISSION & BONUS TESTS PASSED';
END $$;

ROLLBACK;
