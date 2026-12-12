-- =============================================================================
-- Migration: 20261213015800_promote_initial_platform_admin.sql
-- Purpose:   Idempotently promotes the existing Supabase Auth account
--            (nas2015v@gmail.com) to Super Admin in raw_app_meta_data and
--            registers it in public.platform_admins.
-- Security:  Never stores passwords or service secrets in migrations. Create the
--            user account and set/rotate its password via Supabase Auth UI/CLI.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_user_id uuid;
BEGIN
  SELECT id
  INTO v_admin_user_id
  FROM auth.users
  WHERE lower(email) = 'nas2015v@gmail.com'
  LIMIT 1;

  IF v_admin_user_id IS NOT NULL THEN
    -- Ensure user_profiles exists cleanly
    INSERT INTO public.user_profiles (id, full_name)
    VALUES (v_admin_user_id, 'Super Admin')
    ON CONFLICT (id) DO NOTHING;

    -- Assign server-controlled app_metadata role used by frontend route helpers
    UPDATE auth.users
    SET raw_app_meta_data =
      COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "Super Admin"}'::jsonb
    WHERE id = v_admin_user_id;

    -- Grant active platform-level administrative status in PostgreSQL RLS
    INSERT INTO public.platform_admins (user_id, status)
    VALUES (v_admin_user_id, 'active')
    ON CONFLICT (user_id) DO UPDATE
      SET status = 'active';
  ELSE
    RAISE NOTICE 'User nas2015v@gmail.com not yet found in auth.users. Create the user in Supabase Authentication first, then re-run this block.';
  END IF;
END $$;

COMMIT;
