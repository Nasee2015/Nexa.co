-- =============================================================================
-- Migration: 20261213014700_seed_finance_payroll_defaults.sql
-- Purpose:   Seed additional Finance/Payroll permissions, income/expense
--            categories, cash/bank payment accounts, expense approval rules,
--            and company-specific document sequences (idempotent).
-- =============================================================================

BEGIN;

-- 1. Granular Finance & Employee Self-Service Permissions
INSERT INTO public.permissions (module_key, feature_key, action, description)
VALUES
  ('finance', 'settings', 'Manage', 'Manage chart categories, payment accounts, and approval thresholds'),
  ('finance', 'expenses', 'Create', 'Submit employee expense reimbursement claims'),
  ('payroll', 'self', 'View', 'View own salary structure and payslips')
ON CONFLICT (module_key, feature_key, action) DO NOTHING;

DO $$
DECLARE
  v_ceo_id uuid;
  v_cadmin_id uuid;
  v_mgr_id uuid;
  v_emp_id uuid;
  v_fin_id uuid;
BEGIN
  SELECT id INTO v_ceo_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_emp_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';
  SELECT id INTO v_fin_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff';

  IF v_ceo_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_ceo_id, p.id FROM public.permissions p WHERE p.module_key IN ('finance', 'payroll')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_cadmin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_cadmin_id, p.id FROM public.permissions p WHERE p.module_key IN ('finance', 'payroll')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_fin_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_fin_id, p.id FROM public.permissions p
    WHERE (p.module_key = 'finance' AND p.feature_key = 'settings' AND p.action = 'Manage')
       OR (p.module_key = 'finance' AND p.feature_key = 'expenses' AND p.action = 'Create')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Manager: prepare payroll drafts and submit expenses
  IF v_mgr_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_mgr_id, p.id FROM public.permissions p
    WHERE (p.module_key = 'payroll' AND p.feature_key = 'runs' AND p.action IN ('View', 'Create'))
       OR (p.module_key = 'finance' AND p.feature_key = 'expenses' AND p.action = 'Create')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  -- Employee: submit expenses + view own payslip
  IF v_emp_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_emp_id, p.id FROM public.permissions p
    WHERE (p.module_key = 'finance' AND p.feature_key = 'expenses' AND p.action = 'Create')
       OR (p.module_key = 'payroll' AND p.feature_key = 'self' AND p.action = 'View')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- 2. Default Income & Expense Categories per Company
INSERT INTO public.income_categories (company_id, name, description)
SELECT c.id, v.name, v.descr
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Client Retainers', 'Monthly recurring agency or platform retainer receipts'),
    ('Project Milestones', 'Fixed-fee project milestone and launch payments'),
    ('Training & Admissions', 'Tuition, cohort setup, and counselling fees')
) AS v(name, descr)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

INSERT INTO public.expense_categories (company_id, name, description)
SELECT c.id, v.name, v.descr
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Software & SaaS', 'Cloud infrastructure, editing suites, and SaaS licenses'),
    ('Ad Spend & Media', 'Client campaign media buying and production rentals'),
    ('Office & Operations', 'Studio utilities, equipment, and travel expenses'),
    ('Contractor Payouts', 'External freelancers and production crew charges')
) AS v(name, descr)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

-- 3. Cash & Bank Payment Accounts
INSERT INTO public.payment_accounts (company_id, account_name, account_type, account_number_masked, currency, opening_balance, current_balance)
SELECT c.id, v.acct_name, v.acct_type, v.masked, 'USD', v.bal, v.bal
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Primary Operating Bank', 'Bank', '•••• 4821', 50000.00),
    ('Petty Cash Register', 'Cash', 'CASH-01', 2500.00)
) AS v(acct_name, acct_type, masked, bal)
ON CONFLICT (company_id, lower(account_name)) DO NOTHING;

-- 4. Default Expense Approval Threshold Rules
INSERT INTO public.expense_approval_rules (company_id, name, min_amount, max_amount, requires_ceo_approval, is_active)
SELECT id, 'Standard Finance Review ($0 - $1,000)', 0, 1000, false, true FROM public.companies
ON CONFLICT DO NOTHING;

INSERT INTO public.expense_approval_rules (company_id, name, min_amount, max_amount, requires_ceo_approval, is_active)
SELECT id, 'Executive CEO Approval (Above $1,000)', 1000.01, NULL, true, true FROM public.companies
ON CONFLICT DO NOTHING;

-- 5. Initial Document Sequences
INSERT INTO public.document_sequences (company_id, doc_type, prefix, last_number)
SELECT c.id, dt.doc_type,
  dt.short || '-' || upper(left(regexp_replace(c.slug, '[^a-zA-Z0-9]', '', 'g'), 3)),
  1000
FROM public.companies c
CROSS JOIN (
  VALUES ('Invoice', 'INV'), ('Quotation', 'QTN'), ('Payment', 'PAY'), ('Payroll', 'PRL')
) AS dt(doc_type, short)
ON CONFLICT (company_id, doc_type) DO NOTHING;

COMMIT;
