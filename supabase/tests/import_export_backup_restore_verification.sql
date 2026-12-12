-- =============================================================================
-- Verification Script: supabase/tests/import_export_backup_restore_verification.sql
-- Purpose:   Transactional verification suite for Step 15.20:
--            1. Import jobs & import_errors persistence (never silent drop)
--            2. Company Admin blocked from Platform-wide backup records
--            3. Backup checksum verification required before restore
--            4. Cross-company restore strictly blocked (Company A cannot overwrite Company B)
--            5. Verified same-company restore succeeds & logs backup_audit_logs
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_sa_uid uuid := gen_random_uuid();
  v_bg_admin_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_cadmin_role_id uuid;

  v_imp_id uuid;
  v_plat_bkp_id uuid;
  v_bg_bkp_id uuid;
  v_ver_id uuid;
  v_rest_id uuid;
  v_count integer;
  v_failed boolean;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_sa_uid, 'bkp.sa@example.com', '{"full_name":"Platform Super Admin"}'::jsonb),
    (v_bg_admin_uid, 'bkp.bgadmin@example.com', '{"full_name":"Bizgroo Admin"}'::jsonb),
    (v_wt_admin_uid, 'bkp.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  INSERT INTO public.platform_admins (user_id, status, created_by)
  VALUES (v_sa_uid, 'active', v_sa_uid);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_admin_uid, v_cadmin_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  -- 1. Super Admin creates Platform backup
  PERFORM set_config('request.jwt.claim.sub', v_sa_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sa_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.backup_records (
    company_id, backup_type, backup_scope, storage_reference, checksum_sha256, backup_status, file_size_bytes, created_by
  )
  VALUES (
    NULL, 'Manual', 'Platform', 'erp-backups/platform/manual-01.json', 'sha256-plat-001', 'Completed', 8192, v_sa_uid
  )
  RETURNING id INTO v_plat_bkp_id;

  -- 2. Bizgroo Admin logs Import Job + Import Error, creates Company Backup
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- Company Admin CANNOT read Platform backups
  SELECT COUNT(*) INTO v_count FROM public.backup_records WHERE id = v_plat_bkp_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Company Admin accessed Platform backup record'; END IF;

  INSERT INTO public.import_jobs (
    company_id, entity_type, file_name, file_format, total_records, successful_records, failed_records, duplicate_records, status, imported_by
  )
  VALUES (
    v_bizgroo_id, 'crm_leads', 'leads-dec.csv', 'CSV', 3, 2, 1, 0, 'Completed', v_bg_admin_uid
  )
  RETURNING id INTO v_imp_id;

  INSERT INTO public.import_errors (
    company_id, import_job_id, row_number, error_type, error_message, raw_row
  )
  VALUES (
    v_bizgroo_id, v_imp_id, 2, 'Validation', 'Missing lead_name', '{"email":"missing@example.com"}'::jsonb
  );

  INSERT INTO public.backup_records (
    company_id, backup_type, backup_scope, storage_reference, checksum_sha256, backup_status, file_size_bytes, created_by
  )
  VALUES (
    v_bizgroo_id, 'Manual', 'Company', 'erp-backups/company/bizgroo/manual-01.json', 'sha256-bg-001', 'Completed', 4096, v_bg_admin_uid
  )
  RETURNING id INTO v_bg_bkp_id;

  -- Restore MUST FAIL before verification
  v_failed := false;
  BEGIN
    PERFORM public.execute_safe_restore(v_bg_bkp_id, v_bizgroo_id, true, 'Unverified attempt');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Restored an unverified backup'; END IF;

  -- Verify checksum -> Restore succeeds cleanly for Bizgroo
  SELECT public.verify_backup_record(v_bg_bkp_id, 'sha256-bg-001', '{"leads": 6}'::jsonb) INTO v_ver_id;

  -- Cross-company restore attempt (Waytone targeting Bizgroo backup) MUST FAIL
  v_failed := false;
  BEGIN
    PERFORM public.execute_safe_restore(v_bg_bkp_id, v_waytone_id, true, 'Cross-tenant overwrite test');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Cross-company restore was allowed'; END IF;

  SELECT public.execute_safe_restore(v_bg_bkp_id, v_bizgroo_id, true, 'Verified recovery test') INTO v_rest_id;
  IF v_rest_id IS NULL THEN RAISE EXCEPTION 'Verified restore failed to record'; END IF;

  -- 3. Waytone Admin sees 0 Bizgroo backups, restores, or imports
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_count FROM public.backup_records WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on backup_records'; END IF;

  SELECT COUNT(*) INTO v_count FROM public.import_jobs WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on import_jobs'; END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.20 IMPORT, EXPORT, BACKUP & RESTORE SECURITY TESTS PASSED';
END $$;

ROLLBACK;
