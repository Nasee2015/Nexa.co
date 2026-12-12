-- =============================================================================
-- Migration: 20261213015200_google_drive_documents_schema.sql
-- Purpose:   Step 15.19 — Per-Company Google Drive Connections, Server-Only
--            OAuth Token Store, Dynamic Folder Trees, File Records, Task File
--            FK Integration, Access Permissions, Audit Logs & Strict RLS.
-- Notes:     Additive, idempotent, zero OAuth secrets/refresh tokens exposed to clients.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Company Google Drive Connections (Independent per Company)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.google_drive_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  google_account_email text NOT NULL CHECK (char_length(trim(google_account_email)) > 0),
  drive_folder_id text NOT NULL CHECK (char_length(trim(drive_folder_id)) > 0),
  connection_status text NOT NULL DEFAULT 'Disconnected'
    CHECK (connection_status IN ('Connected', 'Expired', 'Revoked', 'Disconnected', 'Error')),
  oauth_scopes text[] NOT NULL DEFAULT ARRAY['https://www.googleapis.com/auth/drive.file'],
  quota_bytes_total bigint NOT NULL DEFAULT 16106127360 CHECK (quota_bytes_total >= 0),
  quota_bytes_used bigint NOT NULL DEFAULT 0 CHECK (quota_bytes_used >= 0),
  last_synced_at timestamptz,
  last_error text,
  connected_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  connected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_drive_conn_company UNIQUE (company_id)
);

DROP TRIGGER IF EXISTS trg_google_drive_connections_updated_at ON public.google_drive_connections;
CREATE TRIGGER trg_google_drive_connections_updated_at
  BEFORE UPDATE ON public.google_drive_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Server-Only OAuth Token Store (NEVER exposed to anon or authenticated)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.google_drive_oauth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.google_drive_connections(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  encrypted_refresh_token text NOT NULL,
  access_token_expires_at timestamptz,
  token_status text NOT NULL DEFAULT 'Valid' CHECK (token_status IN ('Valid', 'Expired', 'Revoked')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_drive_oauth_token_conn UNIQUE (connection_id)
);

-- -----------------------------------------------------------------------------
-- 3. Stored Google Drive Folder Hierarchy (No Hardcoded Folder IDs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.drive_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  connection_id uuid REFERENCES public.google_drive_connections(id) ON DELETE SET NULL,
  parent_folder_id uuid REFERENCES public.drive_folders(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  membership_id uuid REFERENCES public.company_memberships(id) ON DELETE SET NULL,
  folder_name text NOT NULL CHECK (char_length(trim(folder_name)) > 0),
  folder_category text NOT NULL CHECK (
    folder_category IN (
      'Company Root',
      'General Documents',
      'Employees',
      'Clients',
      'Client Folder',
      'Projects',
      'Project Folder',
      'Documents',
      'Scripts',
      'Posters',
      'Videos',
      'Deliverables',
      'Reports',
      'Finance',
      'Invoices',
      'Quotations',
      'Receipts',
      'HR',
      'Employee Documents'
    )
  ),
  google_folder_id text NOT NULL CHECK (char_length(trim(google_folder_id)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_drive_folders_id_company UNIQUE (id, company_id),
  CONSTRAINT uq_drive_folders_company_google_id UNIQUE (company_id, google_folder_id)
);

CREATE INDEX IF NOT EXISTS idx_drive_folders_company_parent
  ON public.drive_folders (company_id, parent_folder_id, folder_category);

-- -----------------------------------------------------------------------------
-- 4. File Records (Canonical Metadata Store for Drive Assets)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.file_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  folder_id uuid REFERENCES public.drive_folders(id) ON DELETE SET NULL,
  client_id uuid,
  project_id uuid,
  task_id uuid,
  membership_id uuid,
  submission_id uuid,
  submission_version integer NOT NULL DEFAULT 1 CHECK (submission_version >= 1),
  file_category text NOT NULL DEFAULT 'General' CHECK (
    file_category IN (
      'General',
      'Client',
      'Project',
      'Task Reference',
      'Task Submission',
      'Employee HR',
      'Finance'
    )
  ),
  file_name text NOT NULL CHECK (char_length(trim(file_name)) > 0),
  mime_type text NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
      'video/mp4',
      'audio/mpeg'
    )
  ),
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  google_file_id text NOT NULL CHECK (char_length(trim(google_file_id)) > 0),
  web_view_link text NOT NULL DEFAULT '',
  upload_status text NOT NULL DEFAULT 'Uploaded'
    CHECK (upload_status IN ('Pending', 'Uploaded', 'Failed', 'Deleted')),
  error_message text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_file_records_id_company UNIQUE (id, company_id),
  CONSTRAINT fk_file_records_folder_company
    FOREIGN KEY (folder_id, company_id) REFERENCES public.drive_folders(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_file_records_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_file_records_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_file_records_company_category
  ON public.file_records (company_id, file_category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_file_records_project_task
  ON public.file_records (company_id, project_id, task_id);

DROP TRIGGER IF EXISTS trg_file_records_updated_at ON public.file_records;
CREATE TRIGGER trg_file_records_updated_at
  BEFORE UPDATE ON public.file_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Attach reserved FK on Step 15.13 task_submission_files -> file_records cleanly
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_schema = 'public'
      AND table_name = 'task_submission_files'
      AND constraint_name = 'fk_task_sub_files_file_record_company'
  ) THEN
    ALTER TABLE public.task_submission_files
      ADD CONSTRAINT fk_task_sub_files_file_record_company
      FOREIGN KEY (file_record_id, company_id)
      REFERENCES public.file_records(id, company_id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Granular File Access Permissions & Activity Audit Log
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.file_access_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  file_record_id uuid NOT NULL,
  membership_id uuid,
  role_id uuid REFERENCES public.roles(id) ON DELETE CASCADE,
  access_level text NOT NULL CHECK (access_level IN ('View', 'Download', 'Edit', 'Manage')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_file_perm_record_company
    FOREIGN KEY (file_record_id, company_id) REFERENCES public.file_records(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_file_perm_member_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT chk_file_perm_target CHECK (membership_id IS NOT NULL OR role_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_file_access_permissions_file
  ON public.file_access_permissions (company_id, file_record_id);

CREATE TABLE IF NOT EXISTS public.file_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  file_record_id uuid REFERENCES public.file_records(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (
    action IN (
      'UPLOAD',
      'DOWNLOAD',
      'PREVIEW',
      'RENAME',
      'MOVE',
      'PERMISSION_GRANTED',
      'UPLOAD_FAILED',
      'OAUTH_CONNECTED',
      'OAUTH_REVOKED'
    )
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_file_activity_logs_company_created
  ON public.file_activity_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Access Verification & Folder Provisioning RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_access_file(
  p_file_record_id uuid,
  p_required_level text DEFAULT 'View'
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_file public.file_records%ROWTYPE;
  v_membership_id uuid;
  v_role_id uuid;
  v_req_rank integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;
  IF public.is_platform_admin() THEN
    RETURN true;
  END IF;

  SELECT * INTO v_file FROM public.file_records WHERE id = p_file_record_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF NOT public.is_active_company_member(v_file.company_id)
     OR NOT public.is_company_module_enabled(v_file.company_id, 'documents') THEN
    RETURN false;
  END IF;

  -- Uploader always retains View/Download access to own uploaded artifacts
  IF v_file.uploaded_by = v_uid AND p_required_level IN ('View', 'Download') THEN
    RETURN true;
  END IF;

  -- Document vault company-wide permission
  IF p_required_level = 'Manage' AND public.has_company_permission(v_file.company_id, 'documents', 'vault', 'Manage') THEN
    RETURN true;
  ELSIF p_required_level IN ('View', 'Download') AND public.has_company_permission(v_file.company_id, 'documents', 'vault', 'View') THEN
    RETURN true;
  END IF;

  SELECT cm.id, cm.role_id
  INTO v_membership_id, v_role_id
  FROM public.company_memberships cm
  WHERE cm.company_id = v_file.company_id
    AND cm.user_id = v_uid
    AND cm.status = 'active'
  LIMIT 1;

  v_req_rank := CASE p_required_level
    WHEN 'View' THEN 1
    WHEN 'Download' THEN 2
    WHEN 'Edit' THEN 3
    ELSE 4
  END;

  RETURN EXISTS (
    SELECT 1
    FROM public.file_access_permissions fap
    WHERE fap.company_id = v_file.company_id
      AND fap.file_record_id = v_file.id
      AND (fap.membership_id = v_membership_id OR fap.role_id = v_role_id)
      AND (
        CASE fap.access_level
          WHEN 'View' THEN 1
          WHEN 'Download' THEN 2
          WHEN 'Edit' THEN 3
          ELSE 4
        END
      ) >= v_req_rank
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_authorized_file_link(
  p_file_record_id uuid,
  p_action text DEFAULT 'Download'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_file public.file_records%ROWTYPE;
BEGIN
  IF NOT public.can_access_file(p_file_record_id, CASE WHEN p_action = 'PREVIEW' THEN 'View' ELSE 'Download' END) THEN
    RAISE EXCEPTION 'Access denied for file operation' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_file FROM public.file_records WHERE id = p_file_record_id;
  IF NOT FOUND OR v_file.upload_status <> 'Uploaded' THEN
    RAISE EXCEPTION 'Requested file is unavailable' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.file_activity_logs (company_id, file_record_id, actor_id, action, details)
  VALUES (
    v_file.company_id,
    v_file.id,
    auth.uid(),
    CASE WHEN p_action = 'PREVIEW' THEN 'PREVIEW' ELSE 'DOWNLOAD' END,
    jsonb_build_object('file_name', v_file.file_name, 'google_file_id', v_file.google_file_id)
  );

  RETURN v_file.web_view_link;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security (Strict Tenant Isolation + Token Vault Lockdown)
-- -----------------------------------------------------------------------------
ALTER TABLE public.google_drive_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_drive_oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_access_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_activity_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.google_drive_connections FROM anon;
REVOKE ALL ON public.google_drive_oauth_tokens FROM anon, authenticated;
REVOKE ALL ON public.drive_folders FROM anon;
REVOKE ALL ON public.file_records FROM anon;
REVOKE ALL ON public.file_access_permissions FROM anon;
REVOKE ALL ON public.file_activity_logs FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.google_drive_connections TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.drive_folders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.file_records TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.file_access_permissions TO authenticated;
GRANT SELECT ON public.file_activity_logs TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='google_drive_connections' AND policyname='drive_conn_select') THEN
    CREATE POLICY drive_conn_select ON public.google_drive_connections FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='google_drive_connections' AND policyname='drive_conn_manage') THEN
    CREATE POLICY drive_conn_manage ON public.google_drive_connections FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'settings', 'general', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='drive_folders' AND policyname='drive_folders_select') THEN
    CREATE POLICY drive_folders_select ON public.drive_folders FOR SELECT TO authenticated
    USING (
      public.is_platform_admin()
      OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, 'documents'))
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='drive_folders' AND policyname='drive_folders_write') THEN
    CREATE POLICY drive_folders_write ON public.drive_folders FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'Create'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'Create'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_records' AND policyname='file_records_select') THEN
    CREATE POLICY file_records_select ON public.file_records FOR SELECT TO authenticated
    USING (public.can_access_file(id, 'View'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_records' AND policyname='file_records_insert') THEN
    CREATE POLICY file_records_insert ON public.file_records FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_admin()
      OR (
        public.is_active_company_member(company_id)
        AND public.is_company_module_enabled(company_id, 'documents')
        AND (
          public.has_company_permission(company_id, 'documents', 'vault', 'Create')
          OR public.has_company_permission(company_id, 'tasks', 'submissions', 'Create')
        )
      )
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_records' AND policyname='file_records_update') THEN
    CREATE POLICY file_records_update ON public.file_records FOR UPDATE TO authenticated
    USING (public.can_access_file(id, 'Edit'))
    WITH CHECK (public.can_access_file(id, 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_records' AND policyname='file_records_delete') THEN
    CREATE POLICY file_records_delete ON public.file_records FOR DELETE TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'Delete'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_access_permissions' AND policyname='file_perms_select') THEN
    CREATE POLICY file_perms_select ON public.file_access_permissions FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_access_permissions' AND policyname='file_perms_manage') THEN
    CREATE POLICY file_perms_manage ON public.file_access_permissions FOR ALL TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'Manage'))
    WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'Manage'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='file_activity_logs' AND policyname='file_logs_select') THEN
    CREATE POLICY file_logs_select ON public.file_activity_logs FOR SELECT TO authenticated
    USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'documents', 'vault', 'View'));
  END IF;
END $$;

COMMIT;
