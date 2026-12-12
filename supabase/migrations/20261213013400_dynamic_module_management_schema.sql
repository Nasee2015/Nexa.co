-- =============================================================================
-- Migration: 20261213013400_dynamic_module_management_schema.sql
-- Purpose:   Step 15.10 Dynamic Module Management System
-- Notes:     - Non-destructively extends Step 15.9 `company_modules` table.
--            - Adds modules, sub_modules, module_features, company_module_features,
--              feature_requests, module_releases, and module_audit_logs.
--            - Enforces strict Super Admin vs Company Admin isolation via RLS.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Global Module Library Tables (Super Admin managed)
-- -----------------------------------------------------------------------------

-- A. modules
CREATE TABLE IF NOT EXISTS public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key text NOT NULL UNIQUE CHECK (module_key ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'Box',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_modules_active_sort
  ON public.modules (is_active, sort_order);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_modules_updated_at') THEN
    CREATE TRIGGER trg_modules_updated_at
      BEFORE UPDATE ON public.modules
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- B. sub_modules
CREATE TABLE IF NOT EXISTS public.sub_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  sub_module_key text NOT NULL CHECK (sub_module_key ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_sub_modules_module_key UNIQUE (module_id, sub_module_key)
);

CREATE INDEX IF NOT EXISTS idx_sub_modules_module_id
  ON public.sub_modules (module_id, sort_order);

-- C. module_features
CREATE TABLE IF NOT EXISTS public.module_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_module_id uuid NOT NULL REFERENCES public.sub_modules(id) ON DELETE CASCADE,
  feature_key text NOT NULL CHECK (feature_key ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_module_features_sub_module_key UNIQUE (sub_module_id, feature_key)
);

CREATE INDEX IF NOT EXISTS idx_module_features_sub_module_id
  ON public.module_features (sub_module_id);

-- -----------------------------------------------------------------------------
-- 2. Non-Destructively Upgrade company_modules (from Step 15.9)
-- -----------------------------------------------------------------------------
ALTER TABLE public.company_modules
  ADD COLUMN IF NOT EXISTS module_id uuid REFERENCES public.modules(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS enabled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS enabled_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_company_modules_company_module_id'
  ) THEN
    ALTER TABLE public.company_modules
      ADD CONSTRAINT uq_company_modules_company_module_id UNIQUE (company_id, module_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_company_modules_module_id
  ON public.company_modules (module_id);

-- Keep module_id and module_key synchronized on company_modules inserts/updates
CREATE OR REPLACE FUNCTION public.sync_company_modules_refs()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_mod_id uuid;
  v_mod_key text;
BEGIN
  IF NEW.module_id IS NOT NULL AND (NEW.module_key IS NULL OR char_length(trim(NEW.module_key)) = 0) THEN
    SELECT m.module_key INTO v_mod_key FROM public.modules m WHERE m.id = NEW.module_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced module_id does not exist' USING ERRCODE = 'foreign_key_violation';
    END IF;
    NEW.module_key := v_mod_key;
  ELSIF NEW.module_id IS NULL AND NEW.module_key IS NOT NULL THEN
    SELECT m.id INTO v_mod_id FROM public.modules m WHERE m.module_key = NEW.module_key;
    IF FOUND THEN
      NEW.module_id := v_mod_id;
    END IF;
  END IF;

  IF NEW.is_enabled = true AND NEW.enabled_at IS NULL THEN
    NEW.enabled_at := timezone('utc', now());
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_modules_sync_refs') THEN
    CREATE TRIGGER trg_company_modules_sync_refs
      BEFORE INSERT OR UPDATE ON public.company_modules
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_company_modules_refs();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Company Module Features (Per-Company Feature-Level Controls)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_module_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  feature_id uuid NOT NULL REFERENCES public.module_features(id) ON DELETE CASCADE,
  is_enabled boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_module_features_company_feature UNIQUE (company_id, feature_id)
);

CREATE INDEX IF NOT EXISTS idx_company_module_features_company
  ON public.company_module_features (company_id, is_enabled);

CREATE INDEX IF NOT EXISTS idx_company_module_features_feature
  ON public.company_module_features (feature_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_module_features_updated_at') THEN
    CREATE TRIGGER trg_company_module_features_updated_at
      BEFORE UPDATE ON public.company_module_features
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Feature Requests (Company Admin Requests -> Super Admin Review Workflow)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feature_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  request_type text NOT NULL CHECK (
    request_type IN ('New Module', 'New Feature', 'Modification')
  ),
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  reason text NOT NULL DEFAULT '',
  expected_workflow text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Submitted' CHECK (
    status IN (
      'Submitted',
      'Under Review',
      'More Information Required',
      'Approved',
      'In Development',
      'Testing',
      'Released',
      'Rejected'
    )
  ),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_feature_requests_company_status
  ON public.feature_requests (company_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feature_requests_requested_by
  ON public.feature_requests (requested_by);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_feature_requests_updated_at') THEN
    CREATE TRIGGER trg_feature_requests_updated_at
      BEFORE UPDATE ON public.feature_requests
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Module Releases Metadata
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.module_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  version text NOT NULL CHECK (char_length(trim(version)) > 0),
  release_notes text NOT NULL DEFAULT '',
  release_status text NOT NULL DEFAULT 'Planned' CHECK (
    release_status IN ('Planned', 'Beta', 'Released', 'Deprecated')
  ),
  released_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  release_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_module_releases_module_version UNIQUE (module_id, version)
);

CREATE INDEX IF NOT EXISTS idx_module_releases_module_id
  ON public.module_releases (module_id, release_status);

-- -----------------------------------------------------------------------------
-- 6. Module Audit Logs (Immutable Audit Trail for Module & Request Changes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.module_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  module_id uuid REFERENCES public.modules(id) ON DELETE SET NULL,
  feature_id uuid REFERENCES public.module_features(id) ON DELETE SET NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_module_audit_logs_company_created
  ON public.module_audit_logs (company_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_module_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF TG_TABLE_NAME = 'company_modules' THEN
    INSERT INTO public.module_audit_logs (company_id, module_id, action, actor_id, metadata)
    VALUES (
      NEW.company_id,
      NEW.module_id,
      CASE WHEN NEW.is_enabled THEN 'module_enabled' ELSE 'module_disabled' END,
      COALESCE(v_actor, NEW.enabled_by),
      jsonb_build_object('module_key', NEW.module_key, 'is_enabled', NEW.is_enabled)
    );
  ELSIF TG_TABLE_NAME = 'company_module_features' THEN
    INSERT INTO public.module_audit_logs (company_id, feature_id, action, actor_id, metadata)
    VALUES (
      NEW.company_id,
      NEW.feature_id,
      CASE WHEN NEW.is_enabled THEN 'feature_enabled' ELSE 'feature_disabled' END,
      COALESCE(v_actor, NEW.updated_by),
      jsonb_build_object('is_enabled', NEW.is_enabled)
    );
  ELSIF TG_TABLE_NAME = 'feature_requests' THEN
    INSERT INTO public.module_audit_logs (company_id, action, actor_id, metadata)
    VALUES (
      NEW.company_id,
      CASE WHEN TG_OP = 'INSERT' THEN 'feature_request_submitted' ELSE 'feature_request_reviewed' END,
      COALESCE(v_actor, NEW.reviewed_by, NEW.requested_by),
      jsonb_build_object('request_id', NEW.id, 'title', NEW.title, 'status', NEW.status)
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_module_changes() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_company_modules') THEN
    CREATE TRIGGER trg_audit_company_modules
      AFTER INSERT OR UPDATE OF is_enabled ON public.company_modules
      FOR EACH ROW
      EXECUTE FUNCTION public.audit_module_changes();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_company_module_features') THEN
    CREATE TRIGGER trg_audit_company_module_features
      AFTER INSERT OR UPDATE OF is_enabled ON public.company_module_features
      FOR EACH ROW
      EXECUTE FUNCTION public.audit_module_changes();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_feature_requests') THEN
    CREATE TRIGGER trg_audit_feature_requests
      AFTER INSERT OR UPDATE OF status ON public.feature_requests
      FOR EACH ROW
      EXECUTE FUNCTION public.audit_module_changes();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 7. Module & Feature Access Check Helpers + Updated evaluate_permission
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_company_module_enabled(
  target_company_id uuid,
  target_module_key text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT COALESCE(
    (
      SELECT (COALESCE(m.is_active, true) AND cm_mod.is_enabled)
      FROM public.company_modules cm_mod
      LEFT JOIN public.modules m ON m.id = cm_mod.module_id
      WHERE cm_mod.company_id = target_company_id
        AND (m.module_key = target_module_key OR cm_mod.module_key = target_module_key)
      LIMIT 1
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_company_module_enabled(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_company_module_enabled(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_company_feature_enabled(
  target_company_id uuid,
  target_module_key text,
  target_feature_key text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT
    public.is_company_module_enabled(target_company_id, target_module_key)
    AND NOT EXISTS (
      SELECT 1
      FROM public.module_features mf
      JOIN public.sub_modules sm ON sm.id = mf.sub_module_id
      JOIN public.modules m ON m.id = sm.module_id
      LEFT JOIN public.company_module_features cmf
        ON cmf.feature_id = mf.id AND cmf.company_id = target_company_id
      WHERE m.module_key = target_module_key
        AND mf.feature_key = target_feature_key
        AND (
          m.is_active = false
          OR sm.is_active = false
          OR mf.is_active = false
          OR COALESCE(cmf.is_enabled, true) = false
        )
    );
$$;

REVOKE ALL ON FUNCTION public.is_company_feature_enabled(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_company_feature_enabled(uuid, text, text) TO authenticated;

-- Upgrade evaluate_permission (Step 4 now checks global module active + company_modules + feature flags)
CREATE OR REPLACE FUNCTION public.evaluate_permission(
  target_company_id uuid,
  target_module_key text,
  target_feature_key text,
  target_action text
)
RETURNS TABLE (
  allowed boolean,
  effective_scope text,
  denied_reason text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_company_status text;
  v_membership_id uuid;
  v_membership_status text;
  v_role_id uuid;
  v_role_company_id uuid;
  v_permission_id uuid;
  v_role_perm_id uuid;
  v_role_scope text;
  v_user_perm_id uuid;
  v_user_effect text;
  v_user_scope text;
BEGIN
  -- 1. Authentication
  IF v_uid IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, 'unauthenticated';
    RETURN;
  END IF;

  IF target_company_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, 'missing_company';
    RETURN;
  END IF;

  -- Platform Admin: platform-level access when company exists
  IF public.is_platform_admin() THEN
    SELECT c.status INTO v_company_status
    FROM public.companies c
    WHERE c.id = target_company_id;

    IF NOT FOUND THEN
      RETURN QUERY SELECT false, NULL::text, 'company_not_found';
      RETURN;
    END IF;

    RETURN QUERY SELECT true, 'Entire Company'::text, NULL::text;
    RETURN;
  END IF;

  -- 2. Active company membership
  SELECT cm.id, cm.status, cm.role_id
  INTO v_membership_id, v_membership_status, v_role_id
  FROM public.company_memberships cm
  WHERE cm.company_id = target_company_id
    AND cm.user_id = v_uid;

  IF NOT FOUND OR v_membership_status <> 'active' THEN
    RETURN QUERY SELECT false, NULL::text, 'inactive_or_missing_membership';
    RETURN;
  END IF;

  -- 3. Company status
  SELECT c.status INTO v_company_status
  FROM public.companies c
  WHERE c.id = target_company_id;

  IF NOT FOUND OR v_company_status <> 'active' THEN
    RETURN QUERY SELECT false, NULL::text, 'company_inactive';
    RETURN;
  END IF;

  -- 4. Module & Feature enabled checks
  IF NOT public.is_company_module_enabled(target_company_id, target_module_key) THEN
    RETURN QUERY SELECT false, NULL::text, 'module_disabled';
    RETURN;
  END IF;

  IF NOT public.is_company_feature_enabled(target_company_id, target_module_key, target_feature_key) THEN
    RETURN QUERY SELECT false, NULL::text, 'feature_disabled';
    RETURN;
  END IF;

  -- Resolve canonical permission
  SELECT p.id INTO v_permission_id
  FROM public.permissions p
  WHERE p.module_key = target_module_key
    AND p.feature_key = target_feature_key
    AND p.action = target_action;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text, 'unknown_permission';
    RETURN;
  END IF;

  -- 5. Role permission
  IF v_role_id IS NOT NULL THEN
    SELECT r.company_id INTO v_role_company_id
    FROM public.roles r
    WHERE r.id = v_role_id;

    IF FOUND AND (v_role_company_id IS NULL OR v_role_company_id = target_company_id) THEN
      SELECT rp.id, rps.scope
      INTO v_role_perm_id, v_role_scope
      FROM public.role_permissions rp
      LEFT JOIN public.role_permission_scopes rps
        ON rps.role_permission_id = rp.id
      WHERE rp.role_id = v_role_id
        AND rp.permission_id = v_permission_id;
    END IF;
  END IF;

  -- 6. Individual permission override
  SELECT up.id, up.effect, ups.scope
  INTO v_user_perm_id, v_user_effect, v_user_scope
  FROM public.user_permissions up
  LEFT JOIN public.user_permission_scopes ups
    ON ups.user_permission_id = up.id
  WHERE up.membership_id = v_membership_id
    AND up.permission_id = v_permission_id;

  IF v_user_effect = 'Deny' THEN
    RETURN QUERY SELECT false, NULL::text, 'explicit_deny';
    RETURN;
  END IF;

  -- 7. Data scope resolution
  IF v_user_effect = 'Allow' THEN
    RETURN QUERY SELECT true, COALESCE(v_user_scope, v_role_scope, 'Own'), NULL::text;
    RETURN;
  END IF;

  IF v_role_perm_id IS NOT NULL THEN
    RETURN QUERY SELECT true, COALESCE(v_role_scope, 'Own'), NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT false, NULL::text, 'permission_not_granted';
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security (RLS) on Dynamic Module Management Tables
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.modules FROM anon;
REVOKE ALL ON public.sub_modules FROM anon;
REVOKE ALL ON public.module_features FROM anon;
REVOKE ALL ON public.company_module_features FROM anon;
REVOKE ALL ON public.feature_requests FROM anon;
REVOKE ALL ON public.module_releases FROM anon;
REVOKE ALL ON public.module_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.modules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sub_modules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.module_features TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_module_features TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feature_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.module_releases TO authenticated;
GRANT SELECT ON public.module_audit_logs TO authenticated;

ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_module_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_audit_logs ENABLE ROW LEVEL SECURITY;

-- Global library tables: readable by authenticated, writable ONLY by Platform Admin
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='modules' AND policyname='modules_select_authenticated') THEN
    CREATE POLICY modules_select_authenticated ON public.modules FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='modules' AND policyname='modules_write_platform_admin_only') THEN
    CREATE POLICY modules_write_platform_admin_only ON public.modules FOR ALL TO authenticated
      USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='sub_modules' AND policyname='sub_modules_select_authenticated') THEN
    CREATE POLICY sub_modules_select_authenticated ON public.sub_modules FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='sub_modules' AND policyname='sub_modules_write_platform_admin_only') THEN
    CREATE POLICY sub_modules_write_platform_admin_only ON public.sub_modules FOR ALL TO authenticated
      USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='module_features' AND policyname='module_features_select_authenticated') THEN
    CREATE POLICY module_features_select_authenticated ON public.module_features FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='module_features' AND policyname='module_features_write_platform_admin_only') THEN
    CREATE POLICY module_features_write_platform_admin_only ON public.module_features FOR ALL TO authenticated
      USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='module_releases' AND policyname='module_releases_select_authenticated') THEN
    CREATE POLICY module_releases_select_authenticated ON public.module_releases FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='module_releases' AND policyname='module_releases_write_platform_admin_only') THEN
    CREATE POLICY module_releases_write_platform_admin_only ON public.module_releases FOR ALL TO authenticated
      USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
  END IF;
END $$;

-- Tighten company_modules: Company Admin CANNOT enable/disable unauthorized modules (Platform Admin writes only)
DROP POLICY IF EXISTS company_modules_write_authorized ON public.company_modules;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='company_modules' AND policyname='company_modules_write_platform_admin_only') THEN
    CREATE POLICY company_modules_write_platform_admin_only
      ON public.company_modules FOR ALL TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;
END $$;

-- Policies: company_module_features
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='company_module_features' AND policyname='company_module_features_select_member_or_admin') THEN
    CREATE POLICY company_module_features_select_member_or_admin
      ON public.company_module_features FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='company_module_features' AND policyname='company_module_features_write_platform_admin_only') THEN
    CREATE POLICY company_module_features_write_platform_admin_only
      ON public.company_module_features FOR ALL TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;
END $$;

-- Policies: feature_requests (Company Admin submits for own company; Platform Admin reviews/updates)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feature_requests' AND policyname='feature_requests_select_company_or_admin') THEN
    CREATE POLICY feature_requests_select_company_or_admin
      ON public.feature_requests FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.is_active_company_member(company_id));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feature_requests' AND policyname='feature_requests_insert_company_admin_or_platform_admin') THEN
    CREATE POLICY feature_requests_insert_company_admin_or_platform_admin
      ON public.feature_requests FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR (
          public.is_active_company_member(company_id)
          AND requested_by = auth.uid()
          AND status = 'Submitted'
          AND reviewed_by IS NULL
          AND public.has_company_permission(company_id, 'settings', 'general', 'Manage')
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feature_requests' AND policyname='feature_requests_update_platform_admin_only') THEN
    CREATE POLICY feature_requests_update_platform_admin_only
      ON public.feature_requests FOR UPDATE TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='feature_requests' AND policyname='feature_requests_delete_platform_admin_only') THEN
    CREATE POLICY feature_requests_delete_platform_admin_only
      ON public.feature_requests FOR DELETE TO authenticated
      USING (public.is_platform_admin());
  END IF;
END $$;

-- Policies: module_audit_logs (read-only for authorized viewers)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='module_audit_logs' AND policyname='module_audit_logs_select_authorized') THEN
    CREATE POLICY module_audit_logs_select_authorized
      ON public.module_audit_logs FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR (
          company_id IS NOT NULL
          AND public.is_active_company_member(company_id)
          AND public.has_company_permission(company_id, 'settings', 'general', 'View')
        )
      );
  END IF;
END $$;

COMMIT;
