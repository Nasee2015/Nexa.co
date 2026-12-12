-- =============================================================================
-- Migration: 20261213015300_seed_documents_permissions_and_folders.sql
-- Purpose:   Step 15.19 — Seed document Download/Manage permissions and
--            configurable company folder structures (placeholders until OAuth).
-- =============================================================================

BEGIN;

INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('documents', 'vault', 'Download', 'Download authorized company documents from Google Drive'),
  ('documents', 'vault', 'Manage', 'Manage Google Drive connections, folders, and file sharing permissions')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_admin_id uuid;
  v_mgr_id uuid;
  v_emp_id uuid;
  v_fin_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo' LIMIT 1;
  SELECT id INTO v_admin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin' LIMIT 1;
  SELECT id INTO v_mgr_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager' LIMIT 1;
  SELECT id INTO v_emp_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee' LIMIT 1;
  SELECT id INTO v_fin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff' LIMIT 1;

  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p WHERE p.module_key = 'documents'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_admin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_id, p.id FROM public.permissions p WHERE p.module_key = 'documents'
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_mgr_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_mgr_id, p.id FROM public.permissions p
    WHERE p.module_key = 'documents' AND p.action IN ('View', 'Create', 'Download')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_fin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_fin_id, p.id FROM public.permissions p
    WHERE p.module_key = 'documents' AND p.action IN ('View', 'Create', 'Download')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Employee retains scoped task submission Create & explicitly shared file access via file_access_permissions
  IF v_emp_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_emp_id, p.id FROM public.permissions p
    WHERE p.module_key = 'documents' AND p.action IN ('Create')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- Seed baseline configurable folder hierarchy slots per company (real Drive IDs populated upon OAuth provisioning)
DO $$
DECLARE
  v_comp record;
  v_root_id uuid;
  v_finance_id uuid;
  v_hr_id uuid;
BEGIN
  FOR v_comp IN SELECT id, slug FROM public.companies
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.drive_folders
      WHERE company_id = v_comp.id AND folder_category = 'Company Root'
    ) THEN
      INSERT INTO public.drive_folders (company_id, folder_name, folder_category, google_folder_id)
      VALUES (v_comp.id, v_comp.slug || ' Root', 'Company Root', 'pending-root-' || v_comp.slug)
      RETURNING id INTO v_root_id;

      INSERT INTO public.drive_folders (company_id, parent_folder_id, folder_name, folder_category, google_folder_id)
      VALUES
        (v_comp.id, v_root_id, 'General Documents', 'General Documents', 'pending-general-' || v_comp.slug),
        (v_comp.id, v_root_id, 'Employees', 'Employees', 'pending-employees-' || v_comp.slug),
        (v_comp.id, v_root_id, 'Clients', 'Clients', 'pending-clients-' || v_comp.slug);

      INSERT INTO public.drive_folders (company_id, parent_folder_id, folder_name, folder_category, google_folder_id)
      VALUES (v_comp.id, v_root_id, 'Finance', 'Finance', 'pending-finance-' || v_comp.slug)
      RETURNING id INTO v_finance_id;

      INSERT INTO public.drive_folders (company_id, parent_folder_id, folder_name, folder_category, google_folder_id)
      VALUES
        (v_comp.id, v_finance_id, 'Invoices', 'Invoices', 'pending-invoices-' || v_comp.slug),
        (v_comp.id, v_finance_id, 'Quotations', 'Quotations', 'pending-quotations-' || v_comp.slug),
        (v_comp.id, v_finance_id, 'Receipts', 'Receipts', 'pending-receipts-' || v_comp.slug);

      INSERT INTO public.drive_folders (company_id, parent_folder_id, folder_name, folder_category, google_folder_id)
      VALUES (v_comp.id, v_root_id, 'HR', 'HR', 'pending-hr-' || v_comp.slug)
      RETURNING id INTO v_hr_id;

      INSERT INTO public.drive_folders (company_id, parent_folder_id, folder_name, folder_category, google_folder_id)
      VALUES (v_comp.id, v_hr_id, 'Employee Documents', 'Employee Documents', 'pending-empdocs-' || v_comp.slug);
    END IF;
  END LOOP;
END $$;

COMMIT;
