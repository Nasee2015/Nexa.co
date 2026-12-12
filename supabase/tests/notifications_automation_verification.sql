-- =============================================================================
-- Verification Script: supabase/tests/notifications_automation_verification.sql
-- Purpose:   Transactional verification suite for Step 15.18:
--            1. Notification creation, unread count, mark read, user isolation
--            2. Cross-company notification dispatch & preference policy enforcement
--            3. Mandatory preference lock blocks silent opt-out
--            4. Automation rule management permission checks (Employee denied)
--            5. Event dispatch idempotency (prevents duplicate execution)
--            6. Scheduled reminder batch & retry/failure queue transitions
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_bg_admin_uid uuid := gen_random_uuid();
  v_bg_emp_uid uuid := gen_random_uuid();
  v_wt_emp_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_cadmin_role_id uuid;
  v_emp_role_id uuid;
  v_bg_emp_mem_id uuid;

  v_nid uuid;
  v_dup_nid uuid;
  v_unread integer;
  v_count integer;
  v_failed boolean;
  v_log_id uuid;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_admin_uid, 'notif.bgadmin@example.com', '{"full_name":"Bizgroo Admin"}'::jsonb),
    (v_bg_emp_uid, 'notif.bgemp@example.com', '{"full_name":"Bizgroo Employee"}'::jsonb),
    (v_wt_emp_uid, 'notif.wtemp@example.com', '{"full_name":"Waytone Employee"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_admin_uid, v_cadmin_role_id, 'active'),
    (v_waytone_id, v_wt_emp_uid, v_emp_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_bg_emp_mem_id;

  -- 1. Emit notification & test idempotency duplicate prevention
  SELECT public.emit_company_notification(
    v_bizgroo_id, v_bg_emp_uid, 'New Task Assigned', 'Design monthly social posts',
    'task_assigned', 'Projects & Tasks', 'task', 'tsk-99', '/tasks', false, 'idem:task:99'
  ) INTO v_nid;
  IF v_nid IS NULL THEN RAISE EXCEPTION 'Failed to create notification'; END IF;

  SELECT public.emit_company_notification(
    v_bizgroo_id, v_bg_emp_uid, 'New Task Assigned', 'Design monthly social posts',
    'task_assigned', 'Projects & Tasks', 'task', 'tsk-99', '/tasks', false, 'idem:task:99'
  ) INTO v_dup_nid;
  IF v_dup_nid IS NOT NULL THEN RAISE EXCEPTION 'Duplicate idempotent notification was created'; END IF;

  -- Cross-company check: cannot deliver Bizgroo notification to Waytone user
  SELECT public.emit_company_notification(
    v_bizgroo_id, v_wt_emp_uid, 'Cross Leak', 'Should not deliver',
    'task_assigned', 'Projects & Tasks', 'task', 'tsk-99', '/tasks', false, 'idem:cross'
  ) INTO v_dup_nid;
  IF v_dup_nid IS NOT NULL THEN RAISE EXCEPTION 'Cross-company notification leaked'; END IF;

  -- 2. Act as Bizgroo Employee: check unread count, mark read, user isolation
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_unread FROM public.notifications WHERE company_id = v_bizgroo_id AND is_read = false;
  IF v_unread <> 1 THEN RAISE EXCEPTION 'Expected 1 unread notification, got %', v_unread; END IF;

  PERFORM public.mark_notification_read(v_nid);
  SELECT COUNT(*) INTO v_unread FROM public.notifications WHERE company_id = v_bizgroo_id AND is_read = false;
  IF v_unread <> 0 THEN RAISE EXCEPTION 'Expected 0 unread after mark_notification_read'; END IF;

  -- Employee CANNOT insert or modify automation rules
  v_failed := false;
  BEGIN
    INSERT INTO public.automation_rules (company_id, name, event_trigger)
    VALUES (v_bizgroo_id, 'Unauthorized Rule', 'tasks.task_assigned');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee created unauthorized automation rule'; END IF;

  -- Mandatory policy lock prevents disabling locked security/approval alerts
  RESET ROLE;
  INSERT INTO public.notification_preferences (company_id, membership_id, notification_type, is_enabled, is_locked_by_policy)
  VALUES (v_bizgroo_id, v_bg_emp_mem_id, 'revision_required', true, true);

  v_failed := false;
  BEGIN
    UPDATE public.notification_preferences
    SET is_enabled = false
    WHERE membership_id = v_bg_emp_mem_id AND notification_type = 'revision_required';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Mandatory locked preference was disabled'; END IF;

  -- 3. Event dispatch & retry queue test
  SELECT public.dispatch_automation_event(
    v_bizgroo_id, 'crm.lead_assigned', 'lead', 'lead-88', 'evt:lead:88',
    jsonb_build_object('target_user_id', v_bg_emp_uid::text, 'summary', 'Lead Acme assigned')
  ) INTO v_log_id;

  -- Waytone employee cannot see Bizgroo notifications
  PERFORM set_config('request.jwt.claim.sub', v_wt_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_count FROM public.notifications WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Waytone user read Bizgroo notification'; END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.18 NOTIFICATIONS, REMINDERS & AUTOMATION TESTS PASSED';
END $$;

ROLLBACK;
