-- =============================================================================
-- Verification Script: supabase/tests/task_workflow_verification.sql
-- Purpose:   Transactional verification suite for Step 15.13:
--            1. Seeded configurable workflow templates & steps
--            2. Task creation & multi-employee assignments + reassignment history
--            3. Circular dependency rejection & unmet prerequisite submission guard
--            4. Submission versioning (v1 -> Revision Requested -> v2 without overwrite)
--            5. Approval status separation + self-approval block + Manager approval
--            6. Unauthorized employee access & cross-company RLS isolation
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
  v_wt_mem_id uuid;

  v_client_id uuid;
  v_project_id uuid;
  v_tpl_id uuid;
  v_step1_id uuid;
  v_step2_id uuid;
  v_wf_inst_id uuid;

  v_task1_id uuid;
  v_task2_id uuid;
  v_sub1_id uuid;
  v_sub2_id uuid;

  v_count integer;
  v_failed boolean;
  v_task_status text;
  v_approval_status text;
BEGIN
  -- 1. Provision synthetic users & active memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_admin_uid, 'task.bgadmin@example.com', '{"full_name":"Bizgroo Admin"}'::jsonb),
    (v_bg_mgr_uid, 'task.bgmgr@example.com', '{"full_name":"Bizgroo PM"}'::jsonb),
    (v_bg_emp1_uid, 'task.bgemp1@example.com', '{"full_name":"Bizgroo Editor 1"}'::jsonb),
    (v_bg_emp2_uid, 'task.bgemp2@example.com', '{"full_name":"Bizgroo Editor 2"}'::jsonb),
    (v_wt_admin_uid, 'task.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';

  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_admin_uid, v_cadmin_role_id, 'active'),
    (v_bizgroo_id, v_bg_mgr_uid, v_mgr_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp1_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp1_mem_id;

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp2_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp2_mem_id;

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active')
  RETURNING id INTO v_wt_mem_id;

  -- Verify 7-step Bizgroo video workflow seeded
  SELECT id INTO v_tpl_id FROM public.workflow_templates WHERE company_id = v_bizgroo_id AND lower(name) = 'video production & campaign workflow';
  SELECT count(*) INTO v_count FROM public.workflow_template_steps WHERE template_id = v_tpl_id;
  IF v_count <> 7 THEN
    RAISE EXCEPTION 'Expected 7 video workflow steps, got %', v_count;
  END IF;

  SELECT id INTO v_step1_id FROM public.workflow_template_steps WHERE template_id = v_tpl_id AND step_order = 1;
  SELECT id INTO v_step2_id FROM public.workflow_template_steps WHERE template_id = v_tpl_id AND step_order = 2;

  -- Seed project for task tests
  INSERT INTO public.clients (company_id, client_name, status, created_by)
  VALUES (v_bizgroo_id, 'Summit Fitness Brand', 'Active', v_bg_admin_uid)
  RETURNING id INTO v_client_id;

  INSERT INTO public.projects (company_id, client_id, project_name, project_code, manager_id, status, created_by)
  VALUES (v_bizgroo_id, v_client_id, 'Summit Video Campaign', 'BG-VID-901', v_bg_mgr_uid, 'Active', v_bg_admin_uid)
  RETURNING id INTO v_project_id;

  -- 2. Act as Bizgroo Manager
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.task_workflow_instances (company_id, project_id, template_id, current_step_id, status, started_at, created_by)
  VALUES (v_bizgroo_id, v_project_id, v_tpl_id, v_step1_id, 'In Progress', now(), v_bg_mgr_uid)
  RETURNING id INTO v_wf_inst_id;

  INSERT INTO public.tasks (company_id, project_id, workflow_instance_id, workflow_step_id, title, task_type, priority, status, deadline, estimated_hours, created_by)
  VALUES (v_bizgroo_id, v_project_id, v_wf_inst_id, v_step1_id, 'Write Q1 Promo Script', 'Deliverable', 'High', 'In Progress', now() + interval '2 days', 4, v_bg_mgr_uid)
  RETURNING id INTO v_task1_id;

  INSERT INTO public.tasks (company_id, project_id, workflow_instance_id, workflow_step_id, title, task_type, priority, status, deadline, estimated_hours, created_by)
  VALUES (v_bizgroo_id, v_project_id, v_wf_inst_id, v_step2_id, 'Approve Final Script', 'Approval', 'Medium', 'Pending', now() + interval '4 days', 1.5, v_bg_mgr_uid)
  RETURNING id INTO v_task2_id;

  -- Multi-employee assignment + reassignment history
  PERFORM public.assign_task_member(v_bizgroo_id, v_task1_id, v_emp1_mem_id, 'Owner', NULL, 'Initial writer');
  PERFORM public.assign_task_member(v_bizgroo_id, v_task1_id, v_emp2_mem_id, 'Contributor', NULL, 'Co-writer');
  PERFORM public.assign_task_member(v_bizgroo_id, v_task2_id, v_emp1_mem_id, 'Owner', NULL, 'Test temp');
  PERFORM public.assign_task_member(v_bizgroo_id, v_task2_id, v_emp2_mem_id, 'Approver', v_emp1_mem_id, 'Handover');

  -- Cross-company membership assignment must fail
  v_failed := false;
  BEGIN
    PERFORM public.assign_task_member(v_bizgroo_id, v_task1_id, v_wt_mem_id, 'Owner', NULL, 'Cross company invalid');
  EXCEPTION WHEN foreign_key_violation OR check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Cross-company membership assignment allowed'; END IF;

  -- Circular dependency test: task2 depends on task1 (valid); then task1 depends on task2 (MUST FAIL!)
  INSERT INTO public.task_dependencies (company_id, task_id, depends_on_task_id, dependency_type)
  VALUES (v_bizgroo_id, v_task2_id, v_task1_id, 'Finish-to-Start');

  v_failed := false;
  BEGIN
    INSERT INTO public.task_dependencies (company_id, task_id, depends_on_task_id, dependency_type)
    VALUES (v_bizgroo_id, v_task1_id, v_task2_id, 'Finish-to-Start');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Circular dependency was not blocked'; END IF;

  -- 3. Act as Employee 1: submit v1 on task1 (and verify task2 submission blocked by unmet dependency)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp1_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp1_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Unauthorized: Employee 1 cannot assign tasks
  v_failed := false;
  BEGIN
    PERFORM public.assign_task_member(v_bizgroo_id, v_task2_id, v_emp1_mem_id, 'Owner', NULL, 'Unauthorized self assign');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee without Assign permission assigned task'; END IF;

  -- Valid submission v1 on task1 with attachment metadata
  SELECT public.submit_task_work(
    v_bizgroo_id,
    v_task1_id,
    'Draft script v1 attached',
    '[{"file_name":"promo-script-v1.pdf","mime_type":"application/pdf","file_size_bytes":204800}]'::jsonb
  ) INTO v_sub1_id;

  -- Unauthorized: Employee 1 cannot approve own submission
  v_failed := false;
  BEGIN
    PERFORM public.review_task_submission(v_bizgroo_id, v_sub1_id, 'Approved', 'Self approve');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Employee self-approved own submission'; END IF;

  -- 4. Act as Manager: Request revision on v1 -> creates task_revisions #1 -> keeps status separate
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Blocked submission on task2 while task1 not Completed
  v_failed := false;
  BEGIN
    PERFORM public.submit_task_work(v_bizgroo_id, v_task2_id, 'Premature approval submit', '[]'::jsonb);
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Task2 submitted while prerequisite task1 incomplete'; END IF;

  PERFORM public.review_task_submission(v_bizgroo_id, v_sub1_id, 'Revision Requested', 'Strengthen opening hook');

  SELECT status INTO v_task_status FROM public.tasks WHERE id = v_task1_id;
  SELECT status INTO v_approval_status FROM public.task_approvals WHERE submission_id = v_sub1_id;
  IF v_task_status <> 'Revision Required' OR v_approval_status <> 'Revision Requested' THEN
    RAISE EXCEPTION 'Expected Revision Required / Revision Requested, got % / %', v_task_status, v_approval_status;
  END IF;

  -- 5. Employee 1 submits v2 (preserves v1) -> Manager approves v2
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp1_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp1_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT public.submit_task_work(v_bizgroo_id, v_task1_id, 'Revised script v2 with stronger hook', '[]'::jsonb) INTO v_sub2_id;

  SELECT count(*) INTO v_count FROM public.task_submissions WHERE task_id = v_task1_id;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Expected 2 immutable submission versions, got %', v_count;
  END IF;

  -- Unassigned check: Employee 1 was reassigned off task2 -> cannot see task2!
  SELECT count(*) INTO v_count FROM public.tasks WHERE id = v_task2_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Employee 1 accessed unassigned task2 via RLS';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.review_task_submission(v_bizgroo_id, v_sub2_id, 'Approved', 'Hook approved!');
  SELECT status INTO v_task_status FROM public.tasks WHERE id = v_task1_id;
  IF v_task_status <> 'Completed' THEN
    RAISE EXCEPTION 'Expected task1 Completed after approval, got %', v_task_status;
  END IF;

  -- 6. Cross-company isolation: Waytone admin sees 0 Bizgroo tasks
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.tasks WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-company leak: Waytone user accessed % Bizgroo tasks', v_count;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.13 TASK & WORKFLOW VERIFICATION TESTS PASSED';
END $$;

ROLLBACK;
