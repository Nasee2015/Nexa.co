-- =============================================================================
-- Migration: 20261213016400_waytone_primary_ceo_account.sql
-- Purpose:   Safely link the primary Waytone CEO Supabase Auth user
--            (nasim19v@gmail.com) to user_profiles, company_memberships
--            (Company CEO role), and platform_admins without duplicating rows
--            or storing any credentials/passwords in migrations.
-- Security:  Never stores passwords. Never modifies CRM lead records.
-- =============================================================================

BEGIN;

-- Ensure Waytone company record exists idempotently
INSERT INTO public.companies (name, slug, business_type, status)
VALUES ('Waytone Skill Development Centre', 'waytone', 'Education / Training', 'active')
ON CONFLICT (slug) DO UPDATE
SET status = 'active';

-- Ensure Company CEO system role exists idempotently
INSERT INTO public.roles (company_id, name, description, is_system_role)
SELECT NULL, 'Company CEO', 'Full Waytone CRM visibility, staff management, reports, points, FAQs, and settings', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo'
);

DO $$
DECLARE
  v_ceo_user_id uuid;
  v_waytone_id uuid;
  v_ceo_role_id uuid;
BEGIN
  SELECT id INTO v_waytone_id
  FROM public.companies
  WHERE slug = 'waytone'
  LIMIT 1;

  SELECT id INTO v_ceo_role_id
  FROM public.roles
  WHERE company_id IS NULL AND lower(name) = 'company ceo'
  LIMIT 1;

  SELECT id INTO v_ceo_user_id
  FROM auth.users
  WHERE lower(email) = 'nasim19v@gmail.com'
  LIMIT 1;

  IF v_ceo_user_id IS NULL THEN
    RAISE NOTICE 'Primary CEO account (nasim19v@gmail.com) not yet found in auth.users. Create the user in Supabase Authentication -> Users first, then run this migration again.';
    RETURN;
  END IF;

  -- Link Auth User ID to user_profiles (Nasim, active) without duplicates
  INSERT INTO public.user_profiles (id, full_name, email, account_status)
  VALUES (v_ceo_user_id, 'Nasim', 'nasim19v@gmail.com', 'active')
  ON CONFLICT (id) DO UPDATE
  SET full_name = 'Nasim',
      email = 'nasim19v@gmail.com',
      account_status = 'active',
      updated_at = timezone('utc', now());

  -- Assign Company CEO role in Waytone company_memberships
  INSERT INTO public.company_memberships (company_id, user_id, employee_code, designation, role_id, status)
  VALUES (v_waytone_id, v_ceo_user_id, 'WT-CEO-001', 'CEO', v_ceo_role_id, 'active')
  ON CONFLICT (company_id, user_id) DO UPDATE
  SET role_id = v_ceo_role_id,
      designation = 'CEO',
      status = 'active',
      updated_at = timezone('utc', now());

  -- Keep active platform_admins designation aligned cleanly
  INSERT INTO public.platform_admins (user_id, status)
  VALUES (v_ceo_user_id, 'active')
  ON CONFLICT (user_id) DO UPDATE
  SET status = 'active';
END $$;

COMMIT;
