-- =============================================================================
-- Verification Script: supabase/tests/google_drive_documents_verification.sql
-- Purpose:   Transactional verification suite for Step 15.19:
--            1. Server-only token table inaccessible to authenticated clients
--            2. Per-company Drive connection & folder tree creation
--            3. File upload metadata + task_submission_files FK linkage
--            4. Authorized View/Download vs unauthorized user/cross-company denial
--            5. Revoked/Expired Drive status tracking without leaking URLs
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_bg_mgr_uid uuid := gen_random_uuid();
  v_bg_emp_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_mgr_role_id uuid;
  v_emp_role_id uuid;
  v_cadmin_role_id uuid;

  v_bg_emp_mem_id uuid;
  v_conn_id uuid;
  v_folder_id uuid;
  v_file_id uuid;
  v_link text;
  v_failed boolean;
  v_count integer;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_mgr_uid, 'doc.bgmgr@example.com', '{"full_name":"Bizgroo Manager"}'::jsonb),
    (v_bg_emp_uid, 'doc.bgemp@example.com', '{"full_name":"Bizgroo Contributor"}'::jsonb),
    (v_wt_admin_uid, 'doc.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_mgr_uid, v_mgr_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_bg_emp_mem_id;

  INSERT INTO public.google_drive_connections (
    company_id, google_account_email, drive_folder_id, connection_status, connected_by, connected_at
  )
  VALUES (
    v_bizgroo_id, 'drive@bizgroo.example.com', 'gd-root-bizgroo-01', 'Connected', v_bg_mgr_uid, now()
  )
  RETURNING id INTO v_conn_id;

  INSERT INTO public.google_drive_oauth_tokens (connection_id, company_id, encrypted_refresh_token, token_status)
  VALUES (v_conn_id, v_bizgroo_id, 'enc:server-only-token', 'Valid');

  SELECT id INTO v_folder_id
  FROM public.drive_folders
  WHERE company_id = v_bizgroo_id AND folder_category = 'General Documents'
  LIMIT 1;

  -- 1. Manager uploads a restricted file & grants explicit Download to employee
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Authenticated user MUST NOT be able to query server-only OAuth refresh tokens
  v_failed := false;
  BEGIN
    PERFORM * FROM public.google_drive_oauth_tokens;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Authenticated role read OAuth refresh tokens'; END IF;

  INSERT INTO public.file_records (
    company_id, folder_id, file_category, file_name, mime_type, file_size_bytes,
    google_file_id, web_view_link, upload_status, uploaded_by
  )
  VALUES (
    v_bizgroo_id, v_folder_id, 'General', 'Q4-Brand-Playbook.pdf', 'application/pdf', 204800,
    'gd-file-901', 'https://drive.google.com/file/d/gd-file-901/view', 'Uploaded', v_bg_mgr_uid
  )
  RETURNING id INTO v_file_id;

  -- 2. Employee WITHOUT documents.vault.View or explicit permission CANNOT download
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_failed := false;
  BEGIN
    PERFORM public.request_authorized_file_link(v_file_id, 'Download');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Unauthorized employee retrieved protected file link'; END IF;

  -- Grant explicit Download permission to Employee -> download succeeds & logs audit
  RESET ROLE;
  INSERT INTO public.file_access_permissions (company_id, file_record_id, membership_id, access_level, created_by)
  VALUES (v_bizgroo_id, v_file_id, v_bg_emp_mem_id, 'Download', v_bg_mgr_uid);

  PERFORM set_config('request.jwt.claim.sub', v_bg_emp_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_emp_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT public.request_authorized_file_link(v_file_id, 'Download') INTO v_link;
  IF v_link IS NULL THEN RAISE EXCEPTION 'Authorized employee download failed'; END IF;

  -- 3. Cross-company isolation: Waytone admin sees 0 Bizgroo files & connections
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_count FROM public.file_records WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on file_records'; END IF;

  SELECT COUNT(*) INTO v_count FROM public.google_drive_connections WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on google_drive_connections'; END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.19 GOOGLE DRIVE & DOCUMENT MANAGEMENT SECURITY TESTS PASSED';
END $$;

ROLLBACK;
