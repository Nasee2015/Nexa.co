-- =============================================================================
-- Verification Script: supabase/tests/rls_security_verification.sql
-- Purpose:   Transactional verification suite for Step 15.8:
--            - Profile creation on auth.users insert
--            - Multi-company memberships & cross-company isolation
--            - Inactive membership access denial
--            - Platform Admin separation & privilege-escalation denial
--            - Foreign key integrity
--
-- Usage:     Run in Supabase SQL Editor or via psql. Always rolls back changes.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_uid uuid := gen_random_uuid();
  v_user1_uid uuid := gen_random_uuid();
  v_user2_uid uuid := gen_random_uuid();
  v_waytone_id uuid;
  v_ithra_id uuid;
  v_bizgroo_id uuid;
  v_count integer;
  v_escalated boolean := false;
  v_fk_failed boolean := false;
BEGIN
  -- 1. Provision synthetic auth.users records inside transaction
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_admin_uid, 'platform.admin.test@example.com', '{"full_name":"Platform Admin Test"}'::jsonb),
    (v_user1_uid, 'member1.test@example.com', '{"full_name":"Multi Company User"}'::jsonb),
    (v_user2_uid, 'member2.test@example.com', '{"full_name":"Isolated Member"}'::jsonb);

  -- 2. Verify automatic user_profiles creation
  SELECT count(*) INTO v_count
  FROM public.user_profiles
  WHERE id IN (v_admin_uid, v_user1_uid, v_user2_uid);
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Expected 3 auto-provisioned user_profiles, found %', v_count;
  END IF;

  -- 3. Verify seeded companies exist
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_ithra_id FROM public.companies WHERE slug = 'ithra-future';
  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  IF v_waytone_id IS NULL OR v_ithra_id IS NULL OR v_bizgroo_id IS NULL THEN
    RAISE EXCEPTION 'Initial companies (Waytone, Ithra Future, Bizgroo) missing';
  END IF;

  -- 4. Grant Platform Admin strictly through privileged administrative context
  INSERT INTO public.platform_admins (user_id, status, created_by)
  VALUES (v_admin_uid, 'active', v_admin_uid);

  -- 5. Assign memberships:
  --    user1 -> active in Waytone, inactive in Ithra Future, no membership in Bizgroo
  --    user2 -> active in Bizgroo
  INSERT INTO public.company_memberships (company_id, user_id, employee_code, designation, status)
  VALUES
    (v_waytone_id, v_user1_uid, 'WT-001', 'Operations Lead', 'active'),
    (v_ithra_id, v_user1_uid, 'IF-009', 'Former Advisor', 'inactive'),
    (v_bizgroo_id, v_user2_uid, 'BG-001', 'Finance Director', 'active');

  -- 6. Verify Foreign Key Integrity (non-existent company_id must fail)
  BEGIN
    INSERT INTO public.company_memberships (company_id, user_id, status)
    VALUES (gen_random_uuid(), v_user1_uid, 'active');
  EXCEPTION WHEN foreign_key_violation THEN
    v_fk_failed := true;
  END;
  IF NOT v_fk_failed THEN
    RAISE EXCEPTION 'Expected foreign_key_violation for invalid company_id';
  END IF;

  -- 7. Switch to authenticated role as user1 to test RLS isolation
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_user1_uid::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_user1_uid::text, 'role', 'authenticated')::text,
    true
  );
  SET LOCAL ROLE authenticated;

  -- 7a. user1 sees ONLY Waytone (active), NOT Ithra Future (inactive) and NOT Bizgroo
  SELECT count(*) INTO v_count FROM public.companies;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'user1 expected 1 accessible company, got %', v_count;
  END IF;

  -- 7b. user1 cannot view user2's profile
  SELECT count(*) INTO v_count FROM public.user_profiles WHERE id = v_user2_uid;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'user1 unexpectedly read user2 profile';
  END IF;

  -- 7c. user1 can view own profile
  SELECT count(*) INTO v_count FROM public.user_profiles WHERE id = v_user1_uid;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'user1 could not read own profile';
  END IF;

  -- 7d. user1 cannot access Bizgroo or Ithra Future memberships
  SELECT count(*) INTO v_count
  FROM public.company_memberships
  WHERE company_id IN (v_ithra_id, v_bizgroo_id);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'user1 leaked inactive or cross-company memberships (%)', v_count;
  END IF;

  -- 7e. user1 cannot self-promote to platform_admins
  BEGIN
    INSERT INTO public.platform_admins (user_id, status)
    VALUES (v_user1_uid, 'active');
    v_escalated := true;
  EXCEPTION WHEN insufficient_privilege THEN
    v_escalated := false;
  END;
  IF v_escalated THEN
    RAISE EXCEPTION 'Security failure: normal user inserted into platform_admins';
  END IF;

  -- 8. Switch to authenticated role as Platform Admin
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_admin_uid::text, 'role', 'authenticated')::text,
    true
  );
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.companies WHERE slug IN ('waytone', 'ithra-future', 'bizgroo');
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Platform Admin expected visibility of all 3 companies, got %', v_count;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.8 RLS & INTEGRITY TESTS PASSED';
END $$;

ROLLBACK;
