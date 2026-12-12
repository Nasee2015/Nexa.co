-- =============================================================================
-- Verification Suite: Step 15.21 Audit Logs, Immutability, Sanitization & Security
-- Usage: Run inside a single transaction (ROLLBACK at end) against a Supabase /
--        PostgreSQL instance where migrations 20261213013000 through
--        20261213015700 have been applied.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_ceo_user uuid := gen_random_uuid();
  v_emp_user uuid := gen_random_uuid();
  v_outsider_user uuid := gen_random_uuid();
  v_company_a uuid;
  v_company_b uuid;
  v_ceo_role_id uuid;
  v_emp_role_id uuid;
  v_emp_membership_a uuid;
  v_perm_audit_id uuid;
  v_perm_approve_id uuid;
  v_audit_id uuid;
  v_sec_id uuid;
  v_count integer;
  v_allowed boolean;
  v_reason text;
  v_session_json jsonb;
  v_sanitized jsonb;
BEGIN
  -- 0. Create test auth users
  INSERT INTO auth.users (id, email)
  VALUES
    (v_ceo_user, 'sec_ceo_a@test.local'),
    (v_emp_user, 'sec_emp_a@test.local'),
    (v_outsider_user, 'sec_outsider_b@test.local');

  SELECT id INTO v_company_a FROM public.companies WHERE slug = 'bizgroo' LIMIT 1;
  SELECT id INTO v_company_b FROM public.companies WHERE slug = 'waytone' LIMIT 1;
  SELECT id INTO v_ceo_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee' LIMIT 1;
  SELECT id INTO v_perm_audit_id FROM public.permissions WHERE module_key = 'settings' AND feature_key = 'security_audit' AND action = 'View' LIMIT 1;
  SELECT id INTO v_perm_approve_id FROM public.permissions WHERE module_key = 'finance' AND feature_key = 'expenses' AND action = 'Approve' LIMIT 1;

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_company_a, v_ceo_user, v_ceo_role_id, 'active'),
    (v_company_b, v_outsider_user, v_ceo_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_company_a, v_emp_user, v_emp_role_id, 'active')
  RETURNING id INTO v_emp_membership_a;

  -- Test 1: Trusted DB trigger creates audit_logs row and strips sensitive keys
  INSERT INTO public.audit_logs (company_id, user_id, action, module, record_type, new_values)
  VALUES (
    v_company_a,
    v_ceo_user,
    'Token Sanity Check',
    'user_management',
    'test_record',
    jsonb_build_object(
      'email', 'sec_ceo_a@test.local',
      'password', 'SuperSecretPassword!',
      'refresh_token', 'rt_12345',
      'nested', jsonb_build_object('api_key', 'sk_test_abc')
    )
  )
  RETURNING id, new_values INTO v_audit_id, v_sanitized;

  IF v_sanitized->>'password' <> '[REDACTED]'
     OR v_sanitized->>'refresh_token' <> '[REDACTED]'
     OR v_sanitized#>>'{nested,api_key}' <> '[REDACTED]'
     OR v_sanitized->>'email' <> 'sec_ceo_a@test.local' THEN
    RAISE EXCEPTION 'TEST 1 FAILED: Sensitive fields were not redacted: %', v_sanitized;
  END IF;

  -- Test 2: Audit log immutability (UPDATE & DELETE must fail)
  BEGIN
    UPDATE public.audit_logs SET action = 'Tampered' WHERE id = v_audit_id;
    RAISE EXCEPTION 'TEST 2a FAILED: UPDATE succeeded on append-only audit_logs';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    DELETE FROM public.audit_logs WHERE id = v_audit_id;
    RAISE EXCEPTION 'TEST 2b FAILED: DELETE succeeded on append-only audit_logs';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  -- Test 3: security_events DELETE & core-field tampering blocked
  INSERT INTO public.security_events (company_id, user_id, event_type, severity, source_module, details)
  VALUES (
    v_company_a,
    v_emp_user,
    'Unauthorized Access Attempt',
    'High',
    'finance',
    jsonb_build_object('token', 'secret_jwt_abc', 'endpoint', '/finance')
  )
  RETURNING id INTO v_sec_id;

  BEGIN
    DELETE FROM public.security_events WHERE id = v_sec_id;
    RAISE EXCEPTION 'TEST 3a FAILED: DELETE succeeded on security_events';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.security_events SET severity = 'Low' WHERE id = v_sec_id;
    RAISE EXCEPTION 'TEST 3b FAILED: Core field tamper succeeded on security_events';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;

  -- Test 4: Explicit Deny overrides Role Allow in evaluate_permission
  INSERT INTO public.user_permissions (membership_id, permission_id, effect, created_by)
  SELECT cm.id, v_perm_audit_id, 'Deny', v_ceo_user
  FROM public.company_memberships cm
  WHERE cm.company_id = v_company_a AND cm.user_id = v_ceo_user;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_ceo_user::text, true);

  SELECT allowed, denied_reason INTO v_allowed, v_reason
  FROM public.evaluate_permission(v_company_a, 'settings', 'security_audit', 'View');

  IF v_allowed IS TRUE THEN
    RAISE EXCEPTION 'TEST 4 FAILED: Explicit Deny did not override Role Allow for CEO (%)', v_reason;
  END IF;

  RESET ROLE;

  -- Remove test Deny override so CEO can read Company A audit logs next
  DELETE FROM public.user_permissions
  WHERE membership_id = (
    SELECT id FROM public.company_memberships WHERE company_id = v_company_a AND user_id = v_ceo_user
  )
  AND permission_id = v_perm_audit_id;

  -- Test 5: Unauthorized employee cannot read audit_logs or security_events
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_emp_user::text, true);

  SELECT count(*) INTO v_count FROM public.audit_logs WHERE company_id = v_company_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST 5a FAILED: Normal employee read % rows from audit_logs', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.security_events WHERE company_id = v_company_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST 5b FAILED: Normal employee read % rows from security_events', v_count;
  END IF;

  -- Test 6: Cross-company isolation — Company B CEO cannot read Company A audit_logs
  PERFORM set_config('request.jwt.claim.sub', v_outsider_user::text, true);

  SELECT count(*) INTO v_count FROM public.audit_logs WHERE company_id = v_company_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST 6 FAILED: Company B CEO read % Company A audit_logs rows', v_count;
  END IF;

  -- Test 7: Inactive membership fails verify_active_session_access immediately
  RESET ROLE;
  UPDATE public.company_memberships SET status = 'inactive' WHERE id = v_emp_membership_a;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_emp_user::text, true);

  v_session_json := public.verify_active_session_access(v_company_a);
  IF (v_session_json->>'has_access')::boolean IS TRUE THEN
    RAISE EXCEPTION 'TEST 7 FAILED: Inactive employee still granted active session access: %', v_session_json;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'Step 15.21 Audit & Security SQL Verification Suite PASSED all 7 assertions.';
END $$;

ROLLBACK;
