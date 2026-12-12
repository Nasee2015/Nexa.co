-- =============================================================================
-- Verification Script: supabase/tests/hr_attendance_leave_verification.sql
-- Purpose:   Transactional verification suite for Step 15.15:
--            1. Clock in / clock out & multi-session total working minutes
--            2. Overlapping session rejection & invalid checkout time rejection
--            3. Missing checkout detection before session completion
--            4. Regularization request -> Manager approval -> immutable attendance_edits
--            5. Leave day calculation excluding holidays & weekly offs + Half Day
--            6. Leave approval deducting leave_balances & preventing overlaps
--            7. Employee direct edit block, self-approval block & cross-company isolation
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_bg_admin_uid uuid := gen_random_uuid();
  v_bg_mgr_uid uuid := gen_random_uuid();
  v_bg_emp_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_cadmin_role_id uuid;
  v_mgr_role_id uuid;
  v_emp_role_id uuid;

  v_emp_mem_id uuid;
  v_casual_lt_id uuid;
  v_sess1_id uuid;
  v_sess2_id uuid;
  v_att_id uuid;
  v_reg_id uuid;
  v_leave1_id uuid;
  v_leave2_id uuid;

  v_mins integer;
  v_missing boolean;
  v_days numeric;
  v_rem numeric;
  v_count integer;
  v_failed boolean;
BEGIN
  -- 1. Provision synthetic users & memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_admin_uid, 'hr.bgadmin@example.com', '{"full_name":"Bizgroo Admin"}'::jsonb),
    (v_bg_mgr_uid, 'hr.bgmgr@example.com', '{"full_name":"Bizgroo Manager"}'::jsonb),
    (v_bg_emp_uid, 'hr.bgemp@example.com', '{"full_name":"Bizgroo Employee"}'::jsonb),
    (v_wt_admin_uid, 'hr.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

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
  VALUES (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp_mem_id;

  SELECT id INTO v_casual_lt_id FROM public.leave_types
  WHERE company_id = v_bizgroo_id AND lower(name) = 'casual leave';

  INSERT INTO public.leave_balances (company_id, membership_id, leave_type_id, year, allocated_days, used_days, remaining_days)
  VALUES (v_bizgroo_id, v_emp_mem_id, v_casual_lt_id, 2026, 12, 0, 12);

  -- 2. Act as Employee: Multiple attendance sessions + invalid overlap / checkout tests
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Clock in session 1 (09:00 UTC)
  SELECT public.clock_in_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T09:00:00Z'::timestamptz, 'Web Clock') INTO v_sess1_id;

  -- Confirm missing checkout is flagged while open
  SELECT id, has_missing_checkout INTO v_att_id, v_missing
  FROM public.attendance_records WHERE membership_id = v_emp_mem_id AND attendance_date = '2026-12-14';
  IF NOT v_missing THEN RAISE EXCEPTION 'Expected missing checkout flag while session open'; END IF;

  -- Attempting 2nd check-in while session 1 is still open MUST FAIL (overlapping session)
  v_failed := false;
  BEGIN
    PERFORM public.clock_in_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T10:00:00Z'::timestamptz, 'Web Clock');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Overlapping open check-in session was allowed'; END IF;

  -- Checkout earlier than check-in MUST FAIL
  v_failed := false;
  BEGIN
    PERFORM public.clock_out_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T08:00:00Z'::timestamptz);
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Invalid checkout earlier than check-in was allowed'; END IF;

  -- Valid checkout session 1 (13:00 -> 240 mins) + session 2 (14:00 -> 18:00 -> 240 mins)
  PERFORM public.clock_out_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T13:00:00Z'::timestamptz);
  SELECT public.clock_in_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T14:00:00Z'::timestamptz, 'Web Clock') INTO v_sess2_id;
  PERFORM public.clock_out_attendance(v_bizgroo_id, v_emp_mem_id, '2026-12-14T18:00:00Z'::timestamptz);

  SELECT total_working_minutes, has_missing_checkout INTO v_mins, v_missing
  FROM public.attendance_records WHERE id = v_att_id;
  IF v_mins <> 480 OR v_missing THEN
    RAISE EXCEPTION 'Expected 480 working minutes and false missing checkout, got % / %', v_mins, v_missing;
  END IF;

  -- Employee cannot directly overwrite historical attendance_records
  v_failed := false;
  BEGIN
    UPDATE public.attendance_records SET total_working_minutes = 600 WHERE id = v_att_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    -- Also verify RLS filtered out 0 updated rows if no policy matches
    SELECT total_working_minutes INTO v_mins FROM public.attendance_records WHERE id = v_att_id;
    IF v_mins <> 480 THEN RAISE EXCEPTION 'Employee silently mutated attendance record'; END IF;
  END IF;

  -- Submit regularization request for 2026-12-15
  INSERT INTO public.attendance_regularization_requests (
    company_id, membership_id, attendance_date, requested_check_in, requested_check_out, reason
  )
  VALUES (
    v_bizgroo_id, v_emp_mem_id, '2026-12-15',
    '2026-12-15T09:00:00Z'::timestamptz, '2026-12-15T17:30:00Z'::timestamptz,
    'Client field visit check-in missing'
  )
  RETURNING id INTO v_reg_id;

  -- Leave days check: 2026-12-24 (Thu) to 2026-12-28 (Mon) includes Christmas (12-25) + Sat/Sun -> ONLY 2 working days!
  SELECT public.calculate_leave_working_days(v_bizgroo_id, v_emp_mem_id, '2026-12-24', '2026-12-28', false) INTO v_days;
  IF v_days <> 2 THEN
    RAISE EXCEPTION 'Expected 2 working leave days across Christmas & weekend, got %', v_days;
  END IF;

  -- Half-day leave check (0.5 days)
  SELECT public.calculate_leave_working_days(v_bizgroo_id, v_emp_mem_id, '2026-12-22', '2026-12-22', true) INTO v_days;
  IF v_days <> 0.5 THEN RAISE EXCEPTION 'Expected 0.5 day for half-day leave, got %', v_days; END IF;

  INSERT INTO public.leave_requests (
    company_id, membership_id, leave_type_id, start_date, end_date,
    is_half_day, half_day_period, total_days, reason
  )
  VALUES (
    v_bizgroo_id, v_emp_mem_id, v_casual_lt_id, '2026-12-22', '2026-12-22',
    true, 'First Half', 0.5, 'Morning clinic appointment'
  )
  RETURNING id INTO v_leave1_id;

  -- Self-approval blocked
  v_failed := false;
  BEGIN
    PERFORM public.review_leave_request(v_bizgroo_id, v_leave1_id, 'Approved', 'Self approve');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee approved own leave request'; END IF;

  -- 3. Act as Manager: Approve regularization & leave request -> verify audit edits & balance deduction
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.review_attendance_regularization(v_bizgroo_id, v_reg_id, 'Approved', 'Verified client site logs');
  SELECT count(*) INTO v_count FROM public.attendance_edits WHERE company_id = v_bizgroo_id;
  IF v_count < 1 THEN RAISE EXCEPTION 'Expected attendance_edits audit record on regularization approval'; END IF;

  PERFORM public.review_leave_request(v_bizgroo_id, v_leave1_id, 'Approved', 'Approved half day');
  SELECT remaining_days INTO v_rem FROM public.leave_balances
  WHERE company_id = v_bizgroo_id AND membership_id = v_emp_mem_id AND leave_type_id = v_casual_lt_id AND year = 2026;
  IF v_rem <> 11.5 THEN
    RAISE EXCEPTION 'Expected remaining balance 11.5 after 0.5 leave approval, got %', v_rem;
  END IF;

  -- Overlapping approved leave MUST FAIL
  v_failed := false;
  BEGIN
    INSERT INTO public.leave_requests (
      company_id, membership_id, leave_type_id, start_date, end_date, is_half_day, total_days, reason
    )
    VALUES (
      v_bizgroo_id, v_emp_mem_id, v_casual_lt_id, '2026-12-22', '2026-12-23', false, 1.5, 'Overlap test'
    )
    RETURNING id INTO v_leave2_id;
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Overlapping leave request was allowed'; END IF;

  -- 4. Cross-company isolation: Waytone admin sees 0 Bizgroo attendance/leave rows
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.attendance_records WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on attendance_records'; END IF;

  SELECT count(*) INTO v_count FROM public.leave_requests WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on leave_requests'; END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.15 HR, ATTENDANCE & LEAVE VERIFICATION TESTS PASSED';
END $$;

ROLLBACK;
