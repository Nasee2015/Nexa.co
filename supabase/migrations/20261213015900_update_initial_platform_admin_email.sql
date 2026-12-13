-- =============================================================================
-- Migration: 20261213015900_update_initial_platform_admin_email.sql
-- Purpose:   Transfers initial Super Admin designation to nasim19v@gmail.com
--            (if registered in auth.users) and revokes the previous initial
--            placeholder email if present in platform_admins.
-- Security:  Never stores passwords in migrations or code. Create the user and
--            set/rotate its password in Supabase Authentication Users UI.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_new_admin_id uuid;
  v_old_admin_id uuid;
BEGIN
  SELECT id INTO v_old_admin_id
  FROM auth.users
  WHERE lower(email) = 'nas2015v@gmail.com'
  LIMIT 1;

  IF v_old_admin_id IS NOT NULL THEN
    UPDATE public.platform_admins
    SET status = 'revoked'
    WHERE user_id = v_old_admin_id
      AND status <> 'revoked';
  END IF;

  SELECT id INTO v_new_admin_id
  FROM auth.users
  WHERE lower(email) = 'nasim19v@gmail.com'
  LIMIT 1;

  IF v_new_admin_id IS NOT NULL THEN
    INSERT INTO public.user_profiles (id, full_name)
    VALUES (v_new_admin_id, 'Super Admin')
    ON CONFLICT (id) DO NOTHING;

    UPDATE auth.users
    SET raw_app_meta_data =
      COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "Super Admin"}'::jsonb
    WHERE id = v_new_admin_id;

    INSERT INTO public.platform_admins (user_id, status)
    VALUES (v_new_admin_id, 'active')
    ON CONFLICT (user_id) DO UPDATE
      SET status = 'active';
  ELSE
    RAISE NOTICE 'User nasim19v@gmail.com not yet found in auth.users. Create the user in Supabase Authentication first, then re-run this block.';
  END IF;
END $$;

COMMIT;
