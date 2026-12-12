-- =============================================================================
-- Verification Script: supabase/tests/client_project_service_verification.sql
-- Purpose:   Transactional verification suite for Step 15.12:
--            1. Client creation, editing, and duplicate converted-lead block
--            2. Multiple projects per client & company-scoped unique project codes
--            3. Multiple services per project & agreed_price snapshot preservation
--            4. Same-company project manager validation
--            5. Controlled project status transitions & automatic history logs
--            6. Cross-company FK block & RLS isolation / unauthorized denial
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

  v_bg_pipeline_id uuid;
  v_bg_stage1_id uuid;
  v_bg_source_id uuid;
  v_won_lead_id uuid;

  v_conv_res jsonb;
  v_client_id uuid;
  v_project1_id uuid;
  v_project2_id uuid;
  v_service1_id uuid;
  v_service2_id uuid;
  v_ps1_id uuid;
  v_wt_client_id uuid;

  v_proj1_code text;
  v_proj2_code text;
  v_preserved_price numeric;
  v_count integer;
  v_failed boolean;
BEGIN
  -- 1. Provision synthetic users & memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_admin_uid, 'deliv.bgadmin@example.com', '{"full_name":"Bizgroo Admin"}'::jsonb),
    (v_bg_mgr_uid, 'deliv.bgmgr@example.com', '{"full_name":"Bizgroo PM"}'::jsonb),
    (v_bg_emp_uid, 'deliv.bgemp@example.com', '{"full_name":"Bizgroo Staff"}'::jsonb),
    (v_wt_admin_uid, 'deliv.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';

  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_admin_uid, v_cadmin_role_id, 'active'),
    (v_bizgroo_id, v_bg_mgr_uid, v_mgr_role_id, 'active'),
    (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  -- 2. Verify Bizgroo seeded editable services (10 items)
  SELECT count(*) INTO v_count FROM public.services WHERE company_id = v_bizgroo_id;
  IF v_count < 10 THEN
    RAISE EXCEPTION 'Expected >= 10 seeded Bizgroo services, got %', v_count;
  END IF;

  SELECT id INTO v_service1_id FROM public.services WHERE company_id = v_bizgroo_id AND lower(service_name) = 'social media management';
  SELECT id INTO v_service2_id FROM public.services WHERE company_id = v_bizgroo_id AND lower(service_name) = 'meta ads';

  -- Prepare Waytone client to test cross-company reference denial later
  INSERT INTO public.clients (company_id, client_name, status, created_by)
  VALUES (v_waytone_id, 'Waytone Private Academy', 'Active', v_wt_admin_uid)
  RETURNING id INTO v_wt_client_id;

  -- Prepare won Bizgroo CRM lead
  SELECT id INTO v_bg_pipeline_id FROM public.pipelines WHERE company_id = v_bizgroo_id AND is_default = true;
  SELECT id INTO v_bg_stage1_id FROM public.pipeline_stages WHERE pipeline_id = v_bg_pipeline_id AND sort_order = 1;
  SELECT id INTO v_bg_source_id FROM public.lead_sources WHERE company_id = v_bizgroo_id LIMIT 1;

  INSERT INTO public.leads (company_id, lead_name, email, phone, source_id, pipeline_id, stage_id, status, created_by)
  VALUES (v_bizgroo_id, 'Nova Retail Group', 'hello@novaretail.test', '+1-555-0199', v_bg_source_id, v_bg_pipeline_id, v_bg_stage1_id, 'Won', v_bg_admin_uid)
  RETURNING id INTO v_won_lead_id;

  -- 3. Act as Bizgroo Company Admin
  PERFORM set_config('request.jwt.claim.sub', v_bg_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- TEST 1: Convert Won Lead -> Client Created + Project 1 Created
  SELECT public.convert_won_lead_to_client_and_project(
    v_bizgroo_id, v_won_lead_id, 'Retail E-Commerce', 'Nova Social Growth Retainer', v_bg_mgr_uid, 4500.00
  ) INTO v_conv_res;

  v_client_id := (v_conv_res->>'client_id')::uuid;
  v_project1_id := (v_conv_res->>'project_id')::uuid;
  IF v_client_id IS NULL OR v_project1_id IS NULL THEN
    RAISE EXCEPTION 'Conversion did not create client and project';
  END IF;

  -- TEST 2: Duplicate conversion of same lead must block duplicate client creation
  v_failed := false;
  BEGIN
    PERFORM public.convert_won_lead_to_client_and_project(
      v_bizgroo_id, v_won_lead_id, 'Retail', 'Duplicate Attempt', v_bg_mgr_uid, 1000
    );
  EXCEPTION WHEN unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Duplicate client creation from same lead was not blocked';
  END IF;

  -- TEST 3: Edit client & create 2nd project under same client with auto-generated code
  UPDATE public.clients SET business_category = 'Omnichannel Retail' WHERE id = v_client_id;

  INSERT INTO public.projects (company_id, client_id, project_name, project_code, manager_id, budget, status)
  VALUES (v_bizgroo_id, v_client_id, 'Nova Brand Redesign Website', '', v_bg_mgr_uid, 6200.00, 'Draft')
  RETURNING id INTO v_project2_id;

  SELECT project_code INTO v_proj1_code FROM public.projects WHERE id = v_project1_id;
  SELECT project_code INTO v_proj2_code FROM public.projects WHERE id = v_project2_id;
  IF v_proj1_code = v_proj2_code THEN
    RAISE EXCEPTION 'Project codes collided: %', v_proj1_code;
  END IF;

  -- Duplicate project_code within same company must fail
  v_failed := false;
  BEGIN
    INSERT INTO public.projects (company_id, client_id, project_name, project_code, budget, status)
    VALUES (v_bizgroo_id, v_client_id, 'Code Collision Test', v_proj1_code, 500, 'Draft');
  EXCEPTION WHEN unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Duplicate project_code within same company was allowed';
  END IF;

  -- TEST 4: Add multiple services to project 1 & preserve agreed_price after catalog update
  INSERT INTO public.project_services (company_id, project_id, service_id, agreed_price, status)
  VALUES
    (v_bizgroo_id, v_project1_id, v_service1_id, 1100.00, 'Active'),
    (v_bizgroo_id, v_project1_id, v_service2_id, 950.00, 'Planned')
  RETURNING id INTO v_ps1_id;

  -- Update catalog default_price for service1 and confirm existing agreed_price stays 1100.00
  UPDATE public.services SET default_price = 1950.00 WHERE id = v_service1_id;
  SELECT agreed_price INTO v_preserved_price FROM public.project_services WHERE project_id = v_project1_id AND service_id = v_service1_id;
  IF v_preserved_price <> 1100.00 THEN
    RAISE EXCEPTION 'agreed_price mutated when service default_price changed! Expected 1100.00, got %', v_preserved_price;
  END IF;

  -- TEST 5: Reject cross-company manager & cross-company client reference
  v_failed := false;
  BEGIN
    PERFORM public.assign_project_manager(v_bizgroo_id, v_project1_id, v_wt_admin_uid, 'Invalid cross-company manager');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Cross-company manager assignment was not rejected';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.projects (company_id, client_id, project_name, project_code, budget)
    VALUES (v_bizgroo_id, v_wt_client_id, 'Cross Company Client Hack', 'HACK-001', 100);
  EXCEPTION WHEN foreign_key_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Cross-company client reference was not rejected';
  END IF;

  -- TEST 6: Controlled project status transitions & automatic project_history
  -- Draft -> Completed directly must fail
  v_failed := false;
  BEGIN
    UPDATE public.projects SET status = 'Completed' WHERE id = v_project2_id;
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Invalid transition Draft -> Completed was allowed';
  END IF;

  -- Valid flow: Planned -> Active -> Completed on project1
  UPDATE public.projects SET status = 'Active' WHERE id = v_project1_id;
  UPDATE public.projects SET status = 'Completed' WHERE id = v_project1_id;

  SELECT count(*) INTO v_count FROM public.project_history WHERE project_id = v_project1_id;
  IF v_count < 4 THEN
    RAISE EXCEPTION 'Expected >= 4 project_history events (create, services, status transitions), got %', v_count;
  END IF;

  -- TEST 7: Unauthorized access check (Bizgroo Employee cannot create clients/projects)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_failed := false;
  BEGIN
    INSERT INTO public.clients (company_id, client_name) VALUES (v_bizgroo_id, 'Unauthorized Client');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Employee without clients.accounts.Create created a client';
  END IF;

  -- TEST 8: Cross-company RLS isolation (Waytone Admin sees 0 Bizgroo clients/projects/services)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.projects WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company RLS leak: Waytone user saw % Bizgroo projects', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.services WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company RLS leak: Waytone user saw % Bizgroo services', v_count;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.12 CLIENT, SERVICE & PROJECT VERIFICATION TESTS PASSED';
END $$;

ROLLBACK;
