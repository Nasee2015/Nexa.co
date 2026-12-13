-- =============================================================================
-- Migration: 20261213016900_waytone_staff_teams_reporting_and_auth_hardening.sql
-- Purpose:   Staff Team & Reporting Manager fields, transactional server-side
--            staff provisioning RPC (preventing orphan Auth accounts),
--            privilege-escalation protection on user_profiles, and account
--            creation/modification audit log reader for Waytone CEO.
-- Security:  Never stores passwords. Enforces strict RLS & service_role-only
--            admin RPC execution.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Team & Reporting Manager Attributes on company_memberships
-- -----------------------------------------------------------------------------
ALTER TABLE public.company_memberships
  ADD COLUMN IF NOT EXISTS team_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reporting_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_company_memberships_reporting_manager
  ON public.company_memberships (company_id, reporting_manager_id);

-- -----------------------------------------------------------------------------
-- 2. Peer Directory Read Access + Profile Status Privilege Hardening
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_profiles' AND policyname = 'user_profiles_select_company_peers'
  ) THEN
    CREATE POLICY user_profiles_select_company_peers
      ON public.user_profiles
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.company_memberships cm
          WHERE cm.user_id = user_profiles.id
            AND public.is_active_company_member(cm.company_id)
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.protect_user_profile_security_fields_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND current_setting('role', true) <> 'service_role'
     AND NOT public.is_platform_admin() THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Only authorized platform or CEO administrators can modify account_status.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_profile_security_fields ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profile_security_fields
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_profile_security_fields_fn();

-- -----------------------------------------------------------------------------
-- 3. Transactional Staff Provisioning & Audit RPCs (service_role only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_provision_waytone_staff_profile(
  p_company_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_role_name text,
  p_team_name text DEFAULT '',
  p_reporting_manager_id uuid DEFAULT NULL,
  p_status text DEFAULT 'active'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role_id uuid;
  v_membership_id uuid;
  v_clean_status text;
  v_manager_id uuid;
  v_clean_team text;
BEGIN
  v_clean_status := CASE WHEN lower(trim(COALESCE(p_status, 'active'))) = 'inactive' THEN 'inactive' ELSE 'active' END;
  v_clean_team := trim(COALESCE(p_team_name, ''));
  v_manager_id := CASE WHEN p_reporting_manager_id = p_user_id THEN NULL ELSE p_reporting_manager_id END;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE company_id IS NULL
    AND lower(name) = lower(trim(p_role_name))
  LIMIT 1;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" does not exist.', p_role_name;
  END IF;

  IF v_manager_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.company_memberships cm
    WHERE cm.company_id = p_company_id AND cm.user_id = v_manager_id
  ) THEN
    RAISE EXCEPTION 'Selected reporting manager does not belong to this Waytone workspace.';
  END IF;

  INSERT INTO public.user_profiles (id, full_name, email, phone, alternate_phone, account_status)
  VALUES (
    p_user_id,
    trim(p_full_name),
    lower(trim(p_email)),
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    v_clean_status
  )
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      email = EXCLUDED.email,
      phone = EXCLUDED.phone,
      alternate_phone = EXCLUDED.alternate_phone,
      account_status = EXCLUDED.account_status,
      updated_at = timezone('utc', now());

  INSERT INTO public.company_memberships (
    company_id, user_id, role_id, designation, team_name, reporting_manager_id, status
  )
  VALUES (
    p_company_id, p_user_id, v_role_id, trim(p_role_name), v_clean_team, v_manager_id, v_clean_status
  )
  ON CONFLICT (company_id, user_id) DO UPDATE
  SET role_id = EXCLUDED.role_id,
      designation = EXCLUDED.designation,
      team_name = EXCLUDED.team_name,
      reporting_manager_id = EXCLUDED.reporting_manager_id,
      status = EXCLUDED.status,
      updated_at = timezone('utc', now())
  RETURNING id INTO v_membership_id;

  -- Sync sales hierarchy in crm_team_members cleanly
  UPDATE public.crm_team_members
  SET is_active = false, updated_at = timezone('utc', now())
  WHERE company_id = p_company_id AND member_user_id = p_user_id;

  IF v_manager_id IS NOT NULL AND v_clean_status = 'active' THEN
    INSERT INTO public.crm_team_members (company_id, manager_user_id, member_user_id, is_active, assigned_by)
    VALUES (p_company_id, v_manager_id, p_user_id, true, p_actor_id)
    ON CONFLICT (company_id, manager_user_id, member_user_id) DO UPDATE
    SET is_active = true, assigned_by = EXCLUDED.assigned_by, updated_at = timezone('utc', now());
  END IF;

  INSERT INTO public.crm_audit_logs (company_id, action, actor_id, metadata)
  VALUES (
    p_company_id,
    'staff_created',
    p_actor_id,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'role_name', trim(p_role_name),
      'team_name', v_clean_team,
      'reporting_manager_id', v_manager_id,
      'status', v_clean_status
    )
  );

  INSERT INTO public.audit_logs (company_id, user_id, action, module, record_type, record_id, new_values)
  VALUES (
    p_company_id,
    p_actor_id,
    'staff_created',
    'auth_users',
    'staff_account',
    p_user_id,
    jsonb_build_object(
      'full_name', trim(p_full_name),
      'email', lower(trim(p_email)),
      'role_name', trim(p_role_name),
      'team_name', v_clean_team,
      'reporting_manager_id', v_manager_id,
      'account_status', v_clean_status
    )
  );

  RETURN v_membership_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_waytone_staff_profile(
  p_company_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_full_name text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_role_name text DEFAULT NULL,
  p_team_name text DEFAULT NULL,
  p_reporting_manager_id uuid DEFAULT NULL,
  p_clear_manager boolean DEFAULT false,
  p_status text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role_id uuid;
  v_prev_status text;
  v_next_status text;
  v_next_manager uuid;
  v_prev_manager uuid;
  v_prev_team text;
  v_prev_role text;
BEGIN
  SELECT cm.status, cm.reporting_manager_id, cm.team_name, r.name
  INTO v_prev_status, v_prev_manager, v_prev_team, v_prev_role
  FROM public.company_memberships cm
  LEFT JOIN public.roles r ON r.id = cm.role_id
  WHERE cm.company_id = p_company_id AND cm.user_id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff membership record not found.';
  END IF;

  v_next_status := CASE
    WHEN p_status IS NULL THEN v_prev_status
    WHEN lower(trim(p_status)) = 'inactive' THEN 'inactive'
    ELSE 'active'
  END;

  IF p_role_name IS NOT NULL THEN
    SELECT id INTO v_role_id
    FROM public.roles
    WHERE company_id IS NULL AND lower(name) = lower(trim(p_role_name))
    LIMIT 1;
    IF v_role_id IS NULL THEN
      RAISE EXCEPTION 'Role "%" does not exist.', p_role_name;
    END IF;
  END IF;

  v_next_manager := CASE
    WHEN p_clear_manager THEN NULL
    WHEN p_reporting_manager_id IS NOT NULL THEN
      CASE WHEN p_reporting_manager_id = p_user_id THEN NULL ELSE p_reporting_manager_id END
    ELSE v_prev_manager
  END;

  UPDATE public.user_profiles
  SET full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
      phone = CASE WHEN p_phone IS NOT NULL THEN NULLIF(trim(p_phone), '') ELSE phone END,
      alternate_phone = CASE WHEN p_phone IS NOT NULL THEN NULLIF(trim(p_phone), '') ELSE alternate_phone END,
      account_status = v_next_status,
      updated_at = timezone('utc', now())
  WHERE id = p_user_id;

  UPDATE public.company_memberships
  SET role_id = COALESCE(v_role_id, role_id),
      designation = COALESCE(NULLIF(trim(p_role_name), ''), designation),
      team_name = CASE WHEN p_team_name IS NOT NULL THEN trim(p_team_name) ELSE team_name END,
      reporting_manager_id = v_next_manager,
      status = v_next_status,
      updated_at = timezone('utc', now())
  WHERE company_id = p_company_id AND user_id = p_user_id;

  IF p_clear_manager OR p_reporting_manager_id IS NOT NULL OR p_status IS NOT NULL THEN
    UPDATE public.crm_team_members
    SET is_active = false, updated_at = timezone('utc', now())
    WHERE company_id = p_company_id AND member_user_id = p_user_id;

    IF v_next_manager IS NOT NULL AND v_next_status = 'active' THEN
      INSERT INTO public.crm_team_members (company_id, manager_user_id, member_user_id, is_active, assigned_by)
      VALUES (p_company_id, v_next_manager, p_user_id, true, p_actor_id)
      ON CONFLICT (company_id, manager_user_id, member_user_id) DO UPDATE
      SET is_active = true, assigned_by = EXCLUDED.assigned_by, updated_at = timezone('utc', now());
    END IF;
  END IF;

  INSERT INTO public.crm_audit_logs (company_id, action, actor_id, metadata)
  VALUES (
    p_company_id,
    'staff_updated',
    p_actor_id,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'previous_role', v_prev_role,
      'new_role', COALESCE(p_role_name, v_prev_role),
      'team_name', COALESCE(p_team_name, v_prev_team),
      'reporting_manager_id', v_next_manager,
      'status', v_next_status
    )
  );

  INSERT INTO public.audit_logs (company_id, user_id, action, module, record_type, record_id, old_values, new_values)
  VALUES (
    p_company_id,
    p_actor_id,
    'staff_updated',
    'auth_users',
    'staff_account',
    p_user_id,
    jsonb_build_object('role', v_prev_role, 'team_name', v_prev_team, 'reporting_manager_id', v_prev_manager, 'status', v_prev_status),
    jsonb_build_object('role', COALESCE(p_role_name, v_prev_role), 'team_name', COALESCE(p_team_name, v_prev_team), 'reporting_manager_id', v_next_manager, 'status', v_next_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_provision_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_provision_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, text, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.admin_update_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_waytone_staff_profile(uuid, uuid, uuid, text, text, text, text, uuid, boolean, text) TO service_role;

-- -----------------------------------------------------------------------------
-- 4. CEO-Only Staff Account Audit History Reader
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_staff_account_audit_logs(p_company_id uuid)
RETURNS TABLE (
  id uuid,
  action text,
  actor_id uuid,
  actor_name text,
  target_user_id uuid,
  details jsonb,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF public.get_user_crm_role(p_company_id) <> 'ceo' THEN
    RAISE EXCEPTION 'Only Company CEO or Super Admin can inspect account audit logs.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    al.id,
    al.action,
    al.user_id AS actor_id,
    COALESCE(NULLIF(up.full_name, ''), up.email, 'Administrator') AS actor_name,
    al.record_id AS target_user_id,
    COALESCE(al.new_values, '{}'::jsonb) AS details,
    al.created_at
  FROM public.audit_logs al
  LEFT JOIN public.user_profiles up ON up.id = al.user_id
  WHERE al.company_id = p_company_id
    AND al.module = 'auth_users'
  ORDER BY al.created_at DESC
  LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.get_staff_account_audit_logs(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_staff_account_audit_logs(uuid) TO authenticated;

COMMIT;
