-- =============================================================================
-- Migration: 20261213013000_core_multi_company_schema.sql
-- Purpose:   Core Multi-Company Business ERP Foundation Schema & RLS Policies
-- Notes:     - Uses Supabase Auth (auth.users) as the single identity source.
--            - Non-destructive, idempotent, and wrapped in a transaction.
-- =============================================================================

BEGIN;

-- Ensure UUID generation support
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Shared Trigger Function for updated_at Maintenance
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Core Tables
-- -----------------------------------------------------------------------------

-- A. companies
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url text,
  business_type text,
  email text,
  phone text,
  address text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_companies_status
  ON public.companies (status);

-- B. user_profiles (references auth.users.id directly; no redundant users table)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  profile_photo text,
  alternate_phone text,
  address text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- C. company_memberships
CREATE TABLE IF NOT EXISTS public.company_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_code text,
  designation text,
  role_id uuid NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'invited', 'suspended')),
  joined_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_memberships_company_user UNIQUE (company_id, user_id),
  CONSTRAINT uq_company_memberships_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_company_memberships_company_id
  ON public.company_memberships (company_id);

CREATE INDEX IF NOT EXISTS idx_company_memberships_user_id
  ON public.company_memberships (user_id);

CREATE INDEX IF NOT EXISTS idx_company_memberships_company_status
  ON public.company_memberships (company_id, status);

CREATE INDEX IF NOT EXISTS idx_company_memberships_user_active
  ON public.company_memberships (user_id, company_id)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_memberships_company_employee_code
  ON public.company_memberships (company_id, employee_code)
  WHERE employee_code IS NOT NULL AND char_length(trim(employee_code)) > 0;

-- D. platform_admins (separated from company_memberships to prevent privilege conflation)
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_admins_user_active
  ON public.platform_admins (user_id)
  WHERE status = 'active';

-- -----------------------------------------------------------------------------
-- 3. updated_at Triggers (Non-destructive creation)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_companies_updated_at') THEN
    CREATE TRIGGER trg_companies_updated_at
      BEFORE UPDATE ON public.companies
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_user_profiles_updated_at') THEN
    CREATE TRIGGER trg_user_profiles_updated_at
      BEFORE UPDATE ON public.user_profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_company_memberships_updated_at') THEN
    CREATE TRIGGER trg_company_memberships_updated_at
      BEFORE UPDATE ON public.company_memberships
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Automatic Profile Provisioning on auth.users Signup / Invitation
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created') THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_auth_user();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Hardened Security Helper Functions for RLS
--    - Fixed search_path prevents search_path hijacking.
--    - Evaluates strictly against auth.uid() to prevent cross-user probing.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
        AND pa.status = 'active'
    );
$$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_active_company_member(target_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT auth.uid() IS NOT NULL
    AND target_company_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.company_memberships cm
      JOIN public.companies c ON c.id = cm.company_id
      WHERE cm.company_id = target_company_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND c.status = 'active'
    );
$$;

REVOKE ALL ON FUNCTION public.is_active_company_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_company_member(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) & Privileges
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.companies FROM anon;
REVOKE ALL ON public.user_profiles FROM anon;
REVOKE ALL ON public.company_memberships FROM anon;
REVOKE ALL ON public.platform_admins FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_admins TO authenticated;

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- Policies: companies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_select_member_or_platform_admin'
  ) THEN
    CREATE POLICY companies_select_member_or_platform_admin
      ON public.companies
      FOR SELECT
      TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_active_company_member(id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_insert_platform_admin_only'
  ) THEN
    CREATE POLICY companies_insert_platform_admin_only
      ON public.companies
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_update_platform_admin_only'
  ) THEN
    CREATE POLICY companies_update_platform_admin_only
      ON public.companies
      FOR UPDATE
      TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_delete_platform_admin_only'
  ) THEN
    CREATE POLICY companies_delete_platform_admin_only
      ON public.companies
      FOR DELETE
      TO authenticated
      USING (public.is_platform_admin());
  END IF;
END $$;

-- Policies: user_profiles (users view and update only their own profile; platform admins have platform access)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_profiles' AND policyname = 'user_profiles_select_own_or_platform_admin'
  ) THEN
    CREATE POLICY user_profiles_select_own_or_platform_admin
      ON public.user_profiles
      FOR SELECT
      TO authenticated
      USING (
        auth.uid() = id
        OR public.is_platform_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_profiles' AND policyname = 'user_profiles_insert_own_or_platform_admin'
  ) THEN
    CREATE POLICY user_profiles_insert_own_or_platform_admin
      ON public.user_profiles
      FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() = id
        OR public.is_platform_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_profiles' AND policyname = 'user_profiles_update_own_or_platform_admin'
  ) THEN
    CREATE POLICY user_profiles_update_own_or_platform_admin
      ON public.user_profiles
      FOR UPDATE
      TO authenticated
      USING (
        auth.uid() = id
        OR public.is_platform_admin()
      )
      WITH CHECK (
        auth.uid() = id
        OR public.is_platform_admin()
      );
  END IF;
END $$;

-- Policies: company_memberships (isolated strictly per active company membership; mutations by platform admin only)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'company_memberships' AND policyname = 'company_memberships_select_active_company_or_admin'
  ) THEN
    CREATE POLICY company_memberships_select_active_company_or_admin
      ON public.company_memberships
      FOR SELECT
      TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_active_company_member(company_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'company_memberships' AND policyname = 'company_memberships_insert_platform_admin_only'
  ) THEN
    CREATE POLICY company_memberships_insert_platform_admin_only
      ON public.company_memberships
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'company_memberships' AND policyname = 'company_memberships_update_platform_admin_only'
  ) THEN
    CREATE POLICY company_memberships_update_platform_admin_only
      ON public.company_memberships
      FOR UPDATE
      TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'company_memberships' AND policyname = 'company_memberships_delete_platform_admin_only'
  ) THEN
    CREATE POLICY company_memberships_delete_platform_admin_only
      ON public.company_memberships
      FOR DELETE
      TO authenticated
      USING (public.is_platform_admin());
  END IF;
END $$;

-- Policies: platform_admins (normal users cannot self-promote or list other platform admins)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_admins' AND policyname = 'platform_admins_select_self_or_admin'
  ) THEN
    CREATE POLICY platform_admins_select_self_or_admin
      ON public.platform_admins
      FOR SELECT
      TO authenticated
      USING (
        user_id = auth.uid()
        OR public.is_platform_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_admins' AND policyname = 'platform_admins_insert_admin_only'
  ) THEN
    CREATE POLICY platform_admins_insert_admin_only
      ON public.platform_admins
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_admins' AND policyname = 'platform_admins_update_admin_only'
  ) THEN
    CREATE POLICY platform_admins_update_admin_only
      ON public.platform_admins
      FOR UPDATE
      TO authenticated
      USING (public.is_platform_admin())
      WITH CHECK (public.is_platform_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'platform_admins' AND policyname = 'platform_admins_delete_admin_only'
  ) THEN
    CREATE POLICY platform_admins_delete_admin_only
      ON public.platform_admins
      FOR DELETE
      TO authenticated
      USING (public.is_platform_admin());
  END IF;
END $$;

COMMIT;
