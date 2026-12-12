-- =============================================================================
-- Migration: 20261213013200_roles_permissions_rbac_schema.sql
-- Purpose:   Step 15.9 Roles, Permissions, Overrides, Scopes & RBAC Evaluation
-- Notes:     - Builds non-destructively on Step 15.8 core tables.
--            - Never modifies or drops existing tables or historical migrations.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_system_role boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_roles_system_vs_company CHECK (
    (is_system_role = true AND company_id IS NULL)
    OR (is_system_role = false AND company_id IS NOT NULL)
  ),
  CONSTRAINT uq_roles_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_system_name
  ON public.roles (lower(name))
  WHERE company_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_company_name
  ON public.roles (company_id, lower(name))
  WHERE company_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roles_company_id
  ON public.roles (company_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_roles_updated_at') THEN
    CREATE TRIGGER trg_roles_updated_at
      BEFORE UPDATE ON public.roles
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- Link company_memberships.role_id -> roles.id and enforce same-company rule
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_company_memberships_role_id'
  ) THEN
    ALTER TABLE public.company_memberships
      ADD CONSTRAINT fk_company_memberships_role_id
      FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_membership_role_company()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role_company_id uuid;
BEGIN
  IF NEW.role_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT r.company_id INTO v_role_company_id
  FROM public.roles r
  WHERE r.id = NEW.role_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced role does not exist' USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- Global system role templates (company_id IS NULL) are allowed; custom roles must match company_id
  IF v_role_company_id IS NOT NULL AND v_role_company_id <> NEW.company_id THEN
    RAISE EXCEPTION 'Membership and role must belong to the same company'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_memberships_validate_role') THEN
    CREATE TRIGGER trg_company_memberships_validate_role
      BEFORE INSERT OR UPDATE OF role_id, company_id ON public.company_memberships
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_membership_role_company();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. permissions (Global canonical catalog; Platform Admin managed only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key text NOT NULL CHECK (module_key ~ '^[a-z0-9_]+$'),
  feature_key text NOT NULL CHECK (feature_key ~ '^[a-z0-9_]+$'),
  action text NOT NULL CHECK (
    action IN ('View', 'Create', 'Edit', 'Delete', 'Approve', 'Assign', 'Export', 'Manage')
  ),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_permissions_module_feature_action UNIQUE (module_key, feature_key, action)
);

CREATE INDEX IF NOT EXISTS idx_permissions_module_feature
  ON public.permissions (module_key, feature_key);

-- -----------------------------------------------------------------------------
-- 3. role_permissions & role_permission_scopes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_role_permissions_role_permission UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id
  ON public.role_permissions (role_id);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
  ON public.role_permissions (permission_id);

CREATE TABLE IF NOT EXISTS public.role_permission_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_permission_id uuid NOT NULL UNIQUE REFERENCES public.role_permissions(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (
    scope IN ('Own', 'Assigned', 'Team', 'Department', 'Entire Company')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_role_permission_scopes_updated_at') THEN
    CREATE TRIGGER trg_role_permission_scopes_updated_at
      BEFORE UPDATE ON public.role_permission_scopes
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. user_permissions & user_permission_scopes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL REFERENCES public.company_memberships(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  effect text NOT NULL CHECK (effect IN ('Allow', 'Deny')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT uq_user_permissions_membership_permission UNIQUE (membership_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_permissions_membership_id
  ON public.user_permissions (membership_id);

CREATE INDEX IF NOT EXISTS idx_user_permissions_permission_id
  ON public.user_permissions (permission_id);

CREATE TABLE IF NOT EXISTS public.user_permission_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_permission_id uuid NOT NULL UNIQUE REFERENCES public.user_permissions(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (
    scope IN ('Own', 'Assigned', 'Team', 'Department', 'Entire Company')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_user_permission_scopes_updated_at') THEN
    CREATE TRIGGER trg_user_permission_scopes_updated_at
      BEFORE UPDATE ON public.user_permission_scopes
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- Prevent self-granting / self-modifying user_permissions by non-platform admins
CREATE OR REPLACE FUNCTION public.prevent_self_permission_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_target_user_id uuid;
BEGIN
  IF public.is_platform_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT cm.user_id INTO v_target_user_id
  FROM public.company_memberships cm
  WHERE cm.id = NEW.membership_id;

  IF v_target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Users cannot modify their own individual permissions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_self_permission_escalation() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_user_permissions_no_self_escalation') THEN
    CREATE TRIGGER trg_user_permissions_no_self_escalation
      BEFORE INSERT OR UPDATE ON public.user_permissions
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_self_permission_escalation();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. company_modules (Supports Step 4: Module Enabled check)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  module_key text NOT NULL CHECK (module_key ~ '^[a-z0-9_]+$'),
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_modules_company_module UNIQUE (company_id, module_key)
);

CREATE INDEX IF NOT EXISTS idx_company_modules_lookup
  ON public.company_modules (company_id, module_key, is_enabled);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_modules_updated_at') THEN
    CREATE TRIGGER trg_company_modules_updated_at
      BEFORE UPDATE ON public.company_modules
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Centralized Permission Evaluation Engine (Database Enforcement)
--    Order:
--      1. Authentication
--      2. Active company membership
--      3. Company status
--      4. Module enabled
--      5. Role permission
--      6. Individual permission override (Explicit Deny overrides Allow)
--      7. Data scope
--      8. Record-level authorization (via can_access_scoped_record)
-- -----------------------------------------------------------------------------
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
  v_module_enabled boolean;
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

  -- Platform Admin: platform-level access when company exists & module is valid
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

  -- 4. Module enabled
  SELECT cm_mod.is_enabled INTO v_module_enabled
  FROM public.company_modules cm_mod
  WHERE cm_mod.company_id = target_company_id
    AND cm_mod.module_key = target_module_key;

  IF COALESCE(v_module_enabled, false) = false THEN
    RETURN QUERY SELECT false, NULL::text, 'module_disabled';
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

  -- 5. Role permission (validate role belongs to same company or is global system role)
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

  -- 6. Individual permission override (Explicit Deny ALWAYS overrides Role Allow)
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
    RETURN QUERY SELECT
      true,
      COALESCE(v_user_scope, v_role_scope, 'Own'),
      NULL::text;
    RETURN;
  END IF;

  IF v_role_perm_id IS NOT NULL THEN
    RETURN QUERY SELECT
      true,
      COALESCE(v_role_scope, 'Own'),
      NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT false, NULL::text, 'permission_not_granted';
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_permission(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_permission(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_company_permission(
  target_company_id uuid,
  target_module_key text,
  target_feature_key text,
  target_action text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT COALESCE(
    (SELECT ep.allowed
     FROM public.evaluate_permission(
       target_company_id,
       target_module_key,
       target_feature_key,
       target_action
     ) ep),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.has_company_permission(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_company_permission(uuid, text, text, text) TO authenticated;

-- Step 8: Record-level authorization with scope + self-approval enforcement
CREATE OR REPLACE FUNCTION public.can_access_scoped_record(
  target_company_id uuid,
  target_module_key text,
  target_feature_key text,
  target_action text,
  record_owner_id uuid DEFAULT NULL,
  record_assignee_id uuid DEFAULT NULL,
  record_team_id uuid DEFAULT NULL,
  record_department_id uuid DEFAULT NULL,
  actor_team_id uuid DEFAULT NULL,
  actor_department_id uuid DEFAULT NULL,
  forbid_self_approval boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_scope text;
BEGIN
  SELECT ep.allowed, ep.effective_scope
  INTO v_allowed, v_scope
  FROM public.evaluate_permission(
    target_company_id,
    target_module_key,
    target_feature_key,
    target_action
  ) ep;

  IF NOT COALESCE(v_allowed, false) THEN
    RETURN false;
  END IF;

  -- Prevent self-approval on restricted transactions (unless Platform Admin)
  IF forbid_self_approval
     AND target_action = 'Approve'
     AND NOT public.is_platform_admin()
     AND record_owner_id IS NOT NULL
     AND record_owner_id = v_uid THEN
    RETURN false;
  END IF;

  CASE v_scope
    WHEN 'Entire Company' THEN
      RETURN true;
    WHEN 'Department' THEN
      RETURN actor_department_id IS NOT NULL AND record_department_id = actor_department_id;
    WHEN 'Team' THEN
      RETURN actor_team_id IS NOT NULL AND record_team_id = actor_team_id;
    WHEN 'Assigned' THEN
      RETURN record_assignee_id = v_uid OR record_owner_id = v_uid;
    WHEN 'Own' THEN
      RETURN record_owner_id = v_uid;
    ELSE
      RETURN false;
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_scoped_record(uuid, text, text, text, uuid, uuid, uuid, uuid, uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_scoped_record(uuid, text, text, text, uuid, uuid, uuid, uuid, uuid, uuid, boolean) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) on RBAC Tables
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.roles FROM anon;
REVOKE ALL ON public.permissions FROM anon;
REVOKE ALL ON public.role_permissions FROM anon;
REVOKE ALL ON public.role_permission_scopes FROM anon;
REVOKE ALL ON public.user_permissions FROM anon;
REVOKE ALL ON public.user_permission_scopes FROM anon;
REVOKE ALL ON public.company_modules FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permission_scopes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_permission_scopes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_modules TO authenticated;

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permission_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permission_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_modules ENABLE ROW LEVEL SECURITY;

-- Policies: permissions (read-only for authenticated users; mutations by Platform Admin only)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'permissions' AND policyname = 'permissions_select_authenticated'
  ) THEN
    CREATE POLICY permissions_select_authenticated
      ON public.permissions FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'permissions' AND policyname = 'permissions_write_platform_admin_only'
  ) THEN
    CREATE POLICY permissions_write_platform_admin_only
      ON public.permissions FOR ALL TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;
END $$;

-- Policies: roles (system templates readable by authenticated; custom roles strictly company-isolated)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'roles' AND policyname = 'roles_select_system_or_company_member'
  ) THEN
    CREATE POLICY roles_select_system_or_company_member
      ON public.roles FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR (is_system_role = true AND company_id IS NULL)
        OR (company_id IS NOT NULL AND public.is_active_company_member(company_id))
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'roles' AND policyname = 'roles_insert_authorized'
  ) THEN
    CREATE POLICY roles_insert_authorized
      ON public.roles FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR (
          is_system_role = false
          AND company_id IS NOT NULL
          AND public.has_company_permission(company_id, 'settings', 'roles', 'Manage')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'roles' AND policyname = 'roles_update_authorized'
  ) THEN
    CREATE POLICY roles_update_authorized
      ON public.roles FOR UPDATE TO authenticated
      USING (
        public.is_platform_admin()
        OR (
          is_system_role = false
          AND company_id IS NOT NULL
          AND public.has_company_permission(company_id, 'settings', 'roles', 'Manage')
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR (
          is_system_role = false
          AND company_id IS NOT NULL
          AND public.has_company_permission(company_id, 'settings', 'roles', 'Manage')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'roles' AND policyname = 'roles_delete_authorized'
  ) THEN
    CREATE POLICY roles_delete_authorized
      ON public.roles FOR DELETE TO authenticated
      USING (
        public.is_platform_admin()
        OR (
          is_system_role = false
          AND company_id IS NOT NULL
          AND public.has_company_permission(company_id, 'settings', 'roles', 'Manage')
        )
      );
  END IF;
END $$;

-- Policies: role_permissions & role_permission_scopes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'role_permissions' AND policyname = 'role_permissions_select_authorized'
  ) THEN
    CREATE POLICY role_permissions_select_authorized
      ON public.role_permissions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.roles r
          WHERE r.id = role_permissions.role_id
            AND (
              (r.is_system_role = true AND r.company_id IS NULL)
              OR (r.company_id IS NOT NULL AND public.is_active_company_member(r.company_id))
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'role_permissions' AND policyname = 'role_permissions_write_authorized'
  ) THEN
    CREATE POLICY role_permissions_write_authorized
      ON public.role_permissions FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.roles r
          WHERE r.id = role_permissions.role_id
            AND r.is_system_role = false
            AND r.company_id IS NOT NULL
            AND public.has_company_permission(r.company_id, 'settings', 'roles', 'Manage')
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.roles r
          WHERE r.id = role_permissions.role_id
            AND r.is_system_role = false
            AND r.company_id IS NOT NULL
            AND public.has_company_permission(r.company_id, 'settings', 'roles', 'Manage')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'role_permission_scopes' AND policyname = 'role_permission_scopes_select_authorized'
  ) THEN
    CREATE POLICY role_permission_scopes_select_authorized
      ON public.role_permission_scopes FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.role_permissions rp
          JOIN public.roles r ON r.id = rp.role_id
          WHERE rp.id = role_permission_scopes.role_permission_id
            AND (
              (r.is_system_role = true AND r.company_id IS NULL)
              OR (r.company_id IS NOT NULL AND public.is_active_company_member(r.company_id))
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'role_permission_scopes' AND policyname = 'role_permission_scopes_write_authorized'
  ) THEN
    CREATE POLICY role_permission_scopes_write_authorized
      ON public.role_permission_scopes FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.role_permissions rp
          JOIN public.roles r ON r.id = rp.role_id
          WHERE rp.id = role_permission_scopes.role_permission_id
            AND r.is_system_role = false
            AND r.company_id IS NOT NULL
            AND public.has_company_permission(r.company_id, 'settings', 'roles', 'Manage')
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.role_permissions rp
          JOIN public.roles r ON r.id = rp.role_id
          WHERE rp.id = role_permission_scopes.role_permission_id
            AND r.is_system_role = false
            AND r.company_id IS NOT NULL
            AND public.has_company_permission(r.company_id, 'settings', 'roles', 'Manage')
        )
      );
  END IF;
END $$;

-- Policies: user_permissions & user_permission_scopes (cannot modify own permissions; cross-company denied)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_permissions' AND policyname = 'user_permissions_select_authorized'
  ) THEN
    CREATE POLICY user_permissions_select_authorized
      ON public.user_permissions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = user_permissions.membership_id
            AND (
              (cm.user_id = auth.uid() AND cm.status = 'active')
              OR public.has_company_permission(cm.company_id, 'settings', 'permissions', 'View')
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_permissions' AND policyname = 'user_permissions_write_authorized'
  ) THEN
    CREATE POLICY user_permissions_write_authorized
      ON public.user_permissions FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = user_permissions.membership_id
            AND cm.user_id <> auth.uid()
            AND public.has_company_permission(cm.company_id, 'settings', 'permissions', 'Manage')
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = user_permissions.membership_id
            AND cm.user_id <> auth.uid()
            AND public.has_company_permission(cm.company_id, 'settings', 'permissions', 'Manage')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_permission_scopes' AND policyname = 'user_permission_scopes_select_authorized'
  ) THEN
    CREATE POLICY user_permission_scopes_select_authorized
      ON public.user_permission_scopes FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.user_permissions up
          JOIN public.company_memberships cm ON cm.id = up.membership_id
          WHERE up.id = user_permission_scopes.user_permission_id
            AND (
              (cm.user_id = auth.uid() AND cm.status = 'active')
              OR public.has_company_permission(cm.company_id, 'settings', 'permissions', 'View')
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_permission_scopes' AND policyname = 'user_permission_scopes_write_authorized'
  ) THEN
    CREATE POLICY user_permission_scopes_write_authorized
      ON public.user_permission_scopes FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.user_permissions up
          JOIN public.company_memberships cm ON cm.id = up.membership_id
          WHERE up.id = user_permission_scopes.user_permission_id
            AND cm.user_id <> auth.uid()
            AND public.has_company_permission(cm.company_id, 'settings', 'permissions', 'Manage')
        )
      )
      WITH CHECK (
        public.is_platform_admin()
        OR EXISTS (
          SELECT 1
          FROM public.user_permissions up
          JOIN public.company_memberships cm ON cm.id = up.membership_id
          WHERE up.id = user_permission_scopes.user_permission_id
            AND cm.user_id <> auth.uid()
            AND public.has_company_permission(cm.company_id, 'settings', 'permissions', 'Manage')
        )
      );
  END IF;
END $$;

-- Policies: company_modules
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'company_modules' AND policyname = 'company_modules_select_member_or_admin'
  ) THEN
    CREATE POLICY company_modules_select_member_or_admin
      ON public.company_modules FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_active_company_member(company_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'company_modules' AND policyname = 'company_modules_write_authorized'
  ) THEN
    CREATE POLICY company_modules_write_authorized
      ON public.company_modules FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'settings', 'modules', 'Manage')
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'settings', 'modules', 'Manage')
      );
  END IF;
END $$;

COMMIT;
