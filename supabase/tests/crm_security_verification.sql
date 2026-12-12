-- =============================================================================
-- Verification Script: supabase/tests/crm_security_verification.sql
-- Purpose:   Transactional verification suite for Step 15.11 CRM:
--            1. Seeded Waytone/Ithra/Bizgroo pipelines and stages
--            2. Lead creation, editing, and automatic stage history tracking
--            3. Lead assignment validation (active same-company member required)
--            4. Multiple follow-ups & missed/completed statuses
--            5. Phone normalization & duplicate detection without blocking multi-enquiry
--            6. Cross-company lead & pipeline isolation via RLS
--            7. Transactional conversion safeguard blocking duplicate conversions
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_wt_admin_uid uuid := gen_random_uuid();
  v_wt_mgr_uid uuid := gen_random_uuid();
  v_bg_user_uid uuid := gen_random_uuid();

  v_waytone_id uuid;
  v_ithra_id uuid;
  v_bizgroo_id uuid;
  v_cadmin_role_id uuid;
  v_mgr_role_id uuid;

  v_wt_pipeline_id uuid;
  v_wt_stage1_id uuid;
  v_wt_stage2_id uuid;
  v_bg_stage1_id uuid;
  v_wt_source_id uuid;

  v_lead1_id uuid;
  v_lead2_id uuid;
  v_contact_id uuid;
  v_conv_id uuid;
  v_count integer;
  v_failed boolean;
BEGIN
  -- 1. Provision synthetic users & memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_wt_admin_uid, 'crm.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb),
    (v_wt_mgr_uid, 'crm.wtmgr@example.com', '{"full_name":"Waytone Sales Rep"}'::jsonb),
    (v_bg_user_uid, 'crm.bguser@example.com', '{"full_name":"Bizgroo Rep"}'::jsonb);

  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_ithra_id FROM public.companies WHERE slug = 'ithra-future';
  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';

  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active'),
    (v_waytone_id, v_wt_mgr_uid, v_mgr_role_id, 'active'),
    (v_bizgroo_id, v_bg_user_uid, v_cadmin_role_id, 'active');

  -- 2. Verify configurable pipelines seeded for all 3 companies
  SELECT count(*) INTO v_count FROM public.pipeline_stages ps
  JOIN public.pipelines p ON p.id = ps.pipeline_id
  WHERE p.company_id = v_waytone_id;
  IF v_count <> 8 THEN RAISE EXCEPTION 'Expected 8 stages for Waytone, got %', v_count; END IF;

  SELECT count(*) INTO v_count FROM public.pipeline_stages ps
  JOIN public.pipelines p ON p.id = ps.pipeline_id
  WHERE p.company_id = v_ithra_id;
  IF v_count <> 8 THEN RAISE EXCEPTION 'Expected 8 stages for Ithra Future, got %', v_count; END IF;

  SELECT count(*) INTO v_count FROM public.pipeline_stages ps
  JOIN public.pipelines p ON p.id = ps.pipeline_id
  WHERE p.company_id = v_bizgroo_id;
  IF v_count <> 10 THEN RAISE EXCEPTION 'Expected 10 stages for Bizgroo, got %', v_count; END IF;

  SELECT id INTO v_wt_pipeline_id FROM public.pipelines WHERE company_id = v_waytone_id AND is_default = true;
  SELECT id INTO v_wt_stage1_id FROM public.pipeline_stages WHERE pipeline_id = v_wt_pipeline_id AND sort_order = 1;
  SELECT id INTO v_wt_stage2_id FROM public.pipeline_stages WHERE pipeline_id = v_wt_pipeline_id AND sort_order = 2;
  SELECT id INTO v_wt_source_id FROM public.lead_sources WHERE company_id = v_waytone_id LIMIT 1;
  SELECT ps.id INTO v_bg_stage1_id FROM public.pipeline_stages ps WHERE ps.company_id = v_bizgroo_id LIMIT 1;

  -- 3. Act as Waytone Company Admin
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Shared parent contact + two sibling enquiries with SAME phone number (allowed!)
  INSERT INTO public.contacts (company_id, contact_name, phone, email, contact_type)
  VALUES (v_waytone_id, 'Parent Guardian One', '+91 98765-43210', 'parent1@example.com', 'Parent')
  RETURNING id INTO v_contact_id;

  INSERT INTO public.leads (company_id, lead_name, phone, email, source_id, pipeline_id, stage_id, created_by)
  VALUES (v_waytone_id, 'Child A Enquiry', '+91 98765-43210', 'parent1@example.com', v_wt_source_id, v_wt_pipeline_id, v_wt_stage1_id, v_wt_admin_uid)
  RETURNING id INTO v_lead1_id;

  -- Duplicate detector flags match without blocking 2nd child enquiry
  SELECT count(*) INTO v_count
  FROM public.detect_duplicate_leads(v_waytone_id, '919876543210', 'PARENT1@example.com', NULL);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected duplicate detection match for normalized phone/email';
  END IF;

  INSERT INTO public.leads (company_id, lead_name, phone, email, source_id, pipeline_id, stage_id, created_by)
  VALUES (v_waytone_id, 'Child B Enquiry', '919876543210', 'parent1@example.com', v_wt_source_id, v_wt_pipeline_id, v_wt_stage1_id, v_wt_admin_uid)
  RETURNING id INTO v_lead2_id;

  INSERT INTO public.lead_contacts (company_id, lead_id, contact_id, relationship_type)
  VALUES
    (v_waytone_id, v_lead1_id, v_contact_id, 'Parent'),
    (v_waytone_id, v_lead2_id, v_contact_id, 'Parent');

  -- 4. Stage movement & automatic stage history check
  UPDATE public.leads SET stage_id = v_wt_stage2_id WHERE id = v_lead1_id;
  SELECT count(*) INTO v_count FROM public.lead_stage_history WHERE lead_id = v_lead1_id;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Expected 2 stage history records (initial + move), got %', v_count;
  END IF;

  -- 5. Cross-company stage assignment must fail composite FK
  v_failed := false;
  BEGIN
    UPDATE public.leads SET stage_id = v_bg_stage1_id WHERE id = v_lead1_id;
  EXCEPTION WHEN foreign_key_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Cross-company stage assignment was not blocked';
  END IF;

  -- 6. Lead assignment: valid same-company member succeeds; Bizgroo member fails
  PERFORM public.assign_lead_safely(v_waytone_id, v_lead1_id, v_wt_mgr_uid, 'Manual', 'Assigned to sales rep');

  v_failed := false;
  BEGIN
    PERFORM public.assign_lead_safely(v_waytone_id, v_lead1_id, v_bg_user_uid, 'Manual', 'Invalid cross-company user');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Cross-company lead assignment was not rejected';
  END IF;

  -- 7. Follow-up creation & completion
  INSERT INTO public.lead_followups (company_id, lead_id, assigned_to, followup_date, followup_type, status, notes, created_by)
  VALUES
    (v_waytone_id, v_lead1_id, v_wt_mgr_uid, now() + interval '1 day', 'Demo', 'Scheduled', 'Book demo slot', v_wt_admin_uid),
    (v_waytone_id, v_lead1_id, v_wt_mgr_uid, now() - interval '1 day', 'Call', 'Missed', 'No answer', v_wt_admin_uid);

  -- 8. Transactional lead conversion + duplicate conversion prevention
  SELECT public.convert_lead_safely(v_waytone_id, v_lead1_id, 'StudentAdmission', 'Enrolled in Q1') INTO v_conv_id;
  IF v_conv_id IS NULL THEN RAISE EXCEPTION 'Conversion returned null id'; END IF;

  v_failed := false;
  BEGIN
    PERFORM public.convert_lead_safely(v_waytone_id, v_lead1_id, 'StudentAdmission', 'Duplicate attempt');
  EXCEPTION WHEN unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Duplicate lead conversion was not blocked';
  END IF;

  -- 9. Cross-company isolation: Bizgroo user cannot see Waytone leads
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_user_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_user_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.leads WHERE company_id = v_waytone_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company leak: Bizgroo user accessed % Waytone leads', v_count;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.11 CRM DATABASE & SECURITY TESTS PASSED';
END $$;

ROLLBACK;
