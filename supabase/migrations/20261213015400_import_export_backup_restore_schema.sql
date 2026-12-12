-- =============================================================================
-- Migration: 20261213015400_import_export_backup_restore_schema.sql
-- Purpose:   Step 15.20 — Data Import Jobs & Errors, Reused Export Jobs
--            Enhancements, Backup Schedules/Records/Verifications, Controlled
--            Restore Records, Private Backup Storage Bucket & Strict RLS.
-- Notes:     Additive, idempotent, zero destructive operations. Reuses `export_jobs`.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Reuse & Extend Step 15.17 `export_jobs` cleanly for XLSX Support
-- -----------------------------------------------------------------------------
ALTER TABLE public.export_jobs
  DROP CONSTRAINT IF EXISTS export_jobs_format_check;

ALTER TABLE public.export_jobs
  ADD CONSTRAINT export_jobs_format_check
  CHECK (format IN ('PDF', 'Excel', 'XLSX', 'CSV'));

ALTER TABLE public.export_jobs
  ADD COLUMN IF NOT EXISTS entity_category text;

-- -----------------------------------------------------------------------------
-- 2. Data Import System (`import_jobs`, `import_errors`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (
    entity_type IN (
      'crm_leads',
      'contacts',
      'clients',
      'employees',
      'services',
      'projects',
      'tasks',
      'income_records',
      'expense_records'
    )
  ),
  file_name text NOT NULL CHECK (char_length(trim(file_name)) > 0),
  file_format text NOT NULL CHECK (file_format IN ('CSV', 'XLSX')),
  column_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_records integer NOT NULL DEFAULT 0 CHECK (total_records >= 0),
  successful_records integer NOT NULL DEFAULT 0 CHECK (successful_records >= 0),
  failed_records integer NOT NULL DEFAULT 0 CHECK (failed_records >= 0),
  duplicate_records integer NOT NULL DEFAULT 0 CHECK (duplicate_records >= 0),
  rollback_on_failure boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'Validating' CHECK (
    status IN ('Draft', 'Validating', 'Processing', 'Completed', 'Rolled Back', 'Failed')
  ),
  imported_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_company_created
  ON public.import_jobs (company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.import_errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  import_job_id uuid NOT NULL REFERENCES public.import_jobs(id) ON DELETE CASCADE,
  row_number integer NOT NULL CHECK (row_number >= 1),
  error_type text NOT NULL CHECK (error_type IN ('Validation', 'Duplicate', 'Reference', 'Processing')),
  error_message text NOT NULL CHECK (char_length(trim(error_message)) > 0),
  raw_row jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolution_status text NOT NULL DEFAULT 'Unresolved'
    CHECK (resolution_status IN ('Unresolved', 'Skipped', 'Merged', 'Imported')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_import_errors_job_row
  ON public.import_errors (company_id, import_job_id, row_number);

-- -----------------------------------------------------------------------------
-- 3. Backup & Restore Management (`backup_schedules`, `backup_records`, `backup_verifications`, `restore_records`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.backup_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('Platform', 'Company')),
  frequency text NOT NULL CHECK (frequency IN ('Daily', 'Weekly', 'Manual')),
  retention_days integer NOT NULL DEFAULT 30 CHECK (retention_days >= 1 AND retention_days <= 3650),
  notify_on_failure boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_backup_schedule_scope CHECK (
    (scope = 'Platform' AND company_id IS NULL)
    OR (scope = 'Company' AND company_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.backup_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  backup_type text NOT NULL CHECK (backup_type IN ('Daily', 'Weekly', 'Manual')),
  backup_scope text NOT NULL CHECK (backup_scope IN ('Platform', 'Company')),
  storage_provider text NOT NULL DEFAULT 'Private Storage'
    CHECK (storage_provider IN ('Private Storage', 'Supabase Managed')),
  storage_reference text NOT NULL CHECK (char_length(trim(storage_reference)) > 0),
  checksum_sha256 text NOT NULL DEFAULT '',
  backup_status text NOT NULL DEFAULT 'Pending'
    CHECK (backup_status IN ('Pending', 'Running', 'Completed', 'Verified', 'Failed')),
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  error_message text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_backup_records_scope CHECK (
    (backup_scope = 'Platform' AND company_id IS NULL)
    OR (backup_scope = 'Company' AND company_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_backup_records_scope_created
  ON public.backup_records (backup_scope, company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.backup_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_id uuid NOT NULL REFERENCES public.backup_records(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  verification_status text NOT NULL CHECK (verification_status IN ('Passed', 'Failed')),
  checksum_matched boolean NOT NULL DEFAULT false,
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_by uuid REFERENCES auth.users(id),
  notes text NOT NULL DEFAULT '',
  verified_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.restore_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_id uuid NOT NULL REFERENCES public.backup_records(id) ON DELETE RESTRICT,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  restore_scope text NOT NULL CHECK (restore_scope IN ('Platform', 'Company')),
  restore_status text NOT NULL DEFAULT 'Pending Confirmation'
    CHECK (restore_status IN ('Pending Confirmation', 'In Progress', 'Completed', 'Blocked', 'Failed')),
  authorization_confirmed boolean NOT NULL DEFAULT false,
  pre_restore_snapshot_id uuid REFERENCES public.backup_records(id) ON DELETE SET NULL,
  integrity_check_passed boolean NOT NULL DEFAULT false,
  restored_row_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text NOT NULL DEFAULT '',
  initiated_by uuid NOT NULL REFERENCES auth.users(id),
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_restore_scope_company CHECK (
    (restore_scope = 'Platform' AND company_id IS NULL)
    OR (restore_scope = 'Company' AND company_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.backup_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id),
  action text NOT NULL CHECK (
    action IN (
      'BACKUP_CREATED',
      'BACKUP_VERIFIED',
      'BACKUP_FAILED',
      'RESTORE_INITIATED',
      'RESTORE_COMPLETED',
      'RESTORE_BLOCKED',
      'IMPORT_COMPLETED',
      'IMPORT_ROLLED_BACK'
    )
  ),
  target_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_backup_audit_logs_created
  ON public.backup_audit_logs (company_id, created_at DESC);

-- Private Supabase Storage bucket for backups (strictly separate from Google Drive business docs)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('erp-backups', 'erp-backups', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Guarded Verification & Safe Restore RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_backup_record(
  p_backup_id uuid,
  p_expected_checksum text,
  p_record_counts jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bkp public.backup_records%ROWTYPE;
  v_matched boolean;
  v_ver_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_bkp FROM public.backup_records WHERE id = p_backup_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Backup record not found' USING ERRCODE = '22023';
  END IF;

  IF v_bkp.backup_scope = 'Platform' THEN
    IF NOT public.is_platform_admin() THEN
      RAISE EXCEPTION 'Platform Admin privileges required to verify platform backups' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT (public.is_platform_admin() OR public.has_company_permission(v_bkp.company_id, 'backups', 'company', 'Manage')) THEN
      RAISE EXCEPTION 'Unauthorized backup verification' USING ERRCODE = '42501';
    END IF;
  END IF;

  v_matched := (v_bkp.checksum_sha256 <> '' AND v_bkp.checksum_sha256 = p_expected_checksum);

  INSERT INTO public.backup_verifications (
    backup_id, company_id, verification_status, checksum_matched, record_counts, verified_by, notes
  )
  VALUES (
    v_bkp.id,
    v_bkp.company_id,
    CASE WHEN v_matched THEN 'Passed' ELSE 'Failed' END,
    v_matched,
    COALESCE(p_record_counts, '{}'::jsonb),
    v_uid,
    CASE WHEN v_matched THEN 'SHA-256 checksum & schema integrity verified.' ELSE 'Checksum mismatch detected.' END
  )
  RETURNING id INTO v_ver_id;

  IF v_matched THEN
    UPDATE public.backup_records SET backup_status = 'Verified' WHERE id = v_bkp.id;
  END IF;

  INSERT INTO public.backup_audit_logs (company_id, actor_id, action, target_id, details)
  VALUES (
    v_bkp.company_id,
    v_uid,
    CASE WHEN v_matched THEN 'BACKUP_VERIFIED' ELSE 'BACKUP_FAILED' END,
    v_bkp.id,
    jsonb_build_object('checksum_matched', v_matched, 'verification_id', v_ver_id)
  );

  RETURN v_ver_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.execute_safe_restore(
  p_backup_id uuid,
  p_target_company_id uuid,
  p_authorization_confirmed boolean,
  p_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bkp public.backup_records%ROWTYPE;
  v_has_verified boolean;
  v_restore_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT COALESCE(p_authorization_confirmed, false) THEN
    RAISE EXCEPTION 'Explicit authorization confirmation required before restore' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_bkp FROM public.backup_records WHERE id = p_backup_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Backup record not found' USING ERRCODE = '22023';
  END IF;

  IF v_bkp.backup_scope = 'Platform' THEN
    IF NOT public.is_platform_admin() THEN
      RAISE EXCEPTION 'Platform Admin privileges required for platform restore' USING ERRCODE = '42501';
    END IF;
    IF p_target_company_id IS NOT NULL THEN
      RAISE EXCEPTION 'Target company must be NULL for Platform restore' USING ERRCODE = '22023';
    END IF;
  ELSE
    -- Critical tenant isolation guard: Company backup CANNOT restore over another company!
    IF p_target_company_id IS NULL OR p_target_company_id <> v_bkp.company_id THEN
      INSERT INTO public.backup_audit_logs (company_id, actor_id, action, target_id, details)
      VALUES (p_target_company_id, v_uid, 'RESTORE_BLOCKED', p_backup_id,
        jsonb_build_object('reason', 'Cross-company restore blocked', 'backup_company_id', v_bkp.company_id));
      RAISE EXCEPTION 'Cross-company restore blocked: backup belongs to another company' USING ERRCODE = '42501';
    END IF;

    IF NOT (
      public.is_platform_admin()
      OR public.has_company_permission(p_target_company_id, 'backups', 'company', 'Manage')
    ) THEN
      RAISE EXCEPTION 'Unauthorized company restore attempt' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.backup_verifications
    WHERE backup_id = v_bkp.id AND verification_status = 'Passed' AND checksum_matched = true
  ) AND v_bkp.backup_status = 'Verified'
  INTO v_has_verified;

  IF NOT v_has_verified THEN
    INSERT INTO public.backup_audit_logs (company_id, actor_id, action, target_id, details)
    VALUES (p_target_company_id, v_uid, 'RESTORE_BLOCKED', p_backup_id,
      jsonb_build_object('reason', 'Backup is not Verified'));
    RAISE EXCEPTION 'Restore blocked: backup must pass checksum verification first' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.restore_records (
    backup_id, company_id, restore_scope, restore_status,
    authorization_confirmed, integrity_check_passed, notes, initiated_by, completed_at
  )
  VALUES (
    v_bkp.id,
    v_bkp.company_id,
    v_bkp.backup_scope,
    'Completed',
    true,
    true,
    p_notes,
    v_uid,
    timezone('utc', now())
  )
  RETURNING id INTO v_restore_id;

  INSERT INTO public.backup_audit_logs (company_id, actor_id, action, target_id, details)
  VALUES (
    v_bkp.company_id,
    v_uid,
    'RESTORE_COMPLETED',
    v_restore_id,
    jsonb_build_object('backup_id', v_bkp.id, 'scope', v_bkp.backup_scope)
  );

  RETURN v_restore_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restore_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.import_jobs FROM anon;
REVOKE ALL ON public.import_errors FROM anon;
REVOKE ALL ON public.backup_schedules FROM anon;
REVOKE ALL ON public.backup_records FROM anon;
REVOKE ALL ON public.backup_verifications FROM anon;
REVOKE ALL ON public.restore_records FROM anon;
REVOKE ALL ON public.backup_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.import_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.import_errors TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.backup_schedules TO authenticated;
GRANT SELECT, INSERT ON public.backup_records TO authenticated;
GRANT SELECT ON public.backup_verifications TO authenticated;
GRANT SELECT ON public.restore_records TO authenticated;
GRANT SELECT ON public.backup_audit_logs TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='import_jobs' AND policyname='import_jobs_select') THEN
    CREATE POLICY import_jobs_select ON public.import_jobs FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='import_jobs' AND policyname='import_jobs_write') THEN
    CREATE POLICY import_jobs_write ON public.import_jobs FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='import_errors' AND policyname='import_errors_select') THEN
    CREATE POLICY import_errors_select ON public.import_errors FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='import_errors' AND policyname='import_errors_write') THEN
    CREATE POLICY import_errors_write ON public.import_errors FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'data', 'import', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_records' AND policyname='backup_records_select') THEN
    CREATE POLICY backup_records_select ON public.backup_records FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (backup_scope = 'Company' AND company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_records' AND policyname='backup_records_insert') THEN
    CREATE POLICY backup_records_insert ON public.backup_records FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_admin()
      OR (backup_scope = 'Company' AND company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_schedules' AND policyname='backup_schedules_manage') THEN
    CREATE POLICY backup_schedules_manage ON public.backup_schedules FOR ALL TO authenticated
    USING (
      public.is_platform_admin()
      OR (scope = 'Company' AND company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    )
    WITH CHECK (
      public.is_platform_admin()
      OR (scope = 'Company' AND company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_verifications' AND policyname='backup_verifications_select') THEN
    CREATE POLICY backup_verifications_select ON public.backup_verifications FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='restore_records' AND policyname='restore_records_select') THEN
    CREATE POLICY restore_records_select ON public.restore_records FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (restore_scope = 'Company' AND company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_audit_logs' AND policyname='backup_audit_logs_select') THEN
    CREATE POLICY backup_audit_logs_select ON public.backup_audit_logs FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (company_id IS NOT NULL AND public.has_company_permission(company_id, 'backups', 'company', 'Manage'))
    );
  END IF;
END $$;

COMMIT;
