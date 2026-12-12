-- =============================================================================
-- Migration: 20261213014600_finance_invoicing_payroll_schema.sql
-- Purpose:   Step 15.16 - Finance, Invoices, Quotations, Payments & Payroll
--            - Canonical Cash Ledger (financial_transactions) + Adjustments
--            - Income, Expenses, Approval Rules, Partial Expense Payments
--            - Concurrency-safe Document Sequences, Quotations, Invoices,
--              Client Payments & Non-duplicating Payment Allocations
--            - Salary Structures, Payroll Components, Runs, Approvals & Payouts
--            - Integration with Step 15.14 Commission & Bonus records
--            - Strict RLS + Anti-self-approval + Immutability protections
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Categories, Payment Accounts & Canonical Cash Ledger
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.income_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_income_categories_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_income_categories_company_name
  ON public.income_categories (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_expense_categories_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_expense_categories_company_name
  ON public.expense_categories (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  account_name text NOT NULL CHECK (char_length(trim(account_name)) > 0),
  account_type text NOT NULL CHECK (account_type IN ('Cash', 'Bank', 'Digital Wallet')),
  account_number_masked text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'USD',
  opening_balance numeric(14, 2) NOT NULL DEFAULT 0,
  current_balance numeric(14, 2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_payment_accounts_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_accounts_company_name
  ON public.payment_accounts (company_id, lower(account_name));

-- Canonical Cash Basis Ledger (single source of cash truth; never hard-deleted)
CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  transaction_type text NOT NULL CHECK (
    transaction_type IN ('Income', 'Expense', 'Payroll', 'Reversal', 'Adjustment')
  ),
  direction text NOT NULL CHECK (direction IN ('Credit', 'Debit')),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  transaction_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'Bank Transfer' CHECK (
    payment_method IN ('Cash', 'Bank Transfer', 'Card', 'UPI', 'Cheque', 'Online Gateway', 'Other')
  ),
  source_type text NOT NULL CHECK (
    source_type IN ('DirectIncome', 'ClientPayment', 'ExpensePayment', 'SalaryPayment', 'ManualAdjustment', 'Reversal')
  ),
  source_id uuid,
  client_id uuid,
  project_id uuid,
  reversed_transaction_id uuid,
  idempotency_key text,
  status text NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Reversed')),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_fin_tx_account_company
    FOREIGN KEY (account_id, company_id) REFERENCES public.payment_accounts(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_tx_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_fin_tx_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_fin_tx_id_company UNIQUE (id, company_id)
);

ALTER TABLE public.financial_transactions
  DROP CONSTRAINT IF EXISTS fk_fin_tx_reversed_company,
  ADD CONSTRAINT fk_fin_tx_reversed_company
    FOREIGN KEY (reversed_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fin_tx_company_idempotency
  ON public.financial_transactions (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fin_tx_company_date
  ON public.financial_transactions (company_id, transaction_date DESC);

CREATE TABLE IF NOT EXISTS public.financial_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  original_transaction_id uuid NOT NULL,
  adjustment_transaction_id uuid NOT NULL,
  adjustment_type text NOT NULL CHECK (adjustment_type IN ('Reversal', 'Correction')),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_fin_adj_orig_company
    FOREIGN KEY (original_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_adj_new_company
    FOREIGN KEY (adjustment_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT
);

-- Immutability guard: block deleting or altering posted financial amounts
CREATE OR REPLACE FUNCTION public.guard_financial_transaction_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Completed financial_transactions cannot be deleted; issue a reversal transaction instead'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.status = 'Posted' AND (
    NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.direction IS DISTINCT FROM OLD.direction
    OR NEW.account_id IS DISTINCT FROM OLD.account_id
    OR NEW.transaction_type IS DISTINCT FROM OLD.transaction_type
  ) THEN
    RAISE EXCEPTION 'Posted financial_transactions amounts/accounts are immutable; use financial_adjustments'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_tx_immutable ON public.financial_transactions;
CREATE TRIGGER trg_fin_tx_immutable
  BEFORE UPDATE OR DELETE ON public.financial_transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_financial_transaction_immutability();

-- -----------------------------------------------------------------------------
-- 2. Income & Expense Workflow (With Approval Rules & Partial Payments)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.income_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  account_id uuid NOT NULL,
  client_id uuid,
  project_id uuid,
  financial_transaction_id uuid NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'Bank Transfer',
  reference_no text NOT NULL DEFAULT '',
  receipt_url text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Recorded' CHECK (status IN ('Recorded', 'Reversed')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_inc_cat_company
    FOREIGN KEY (category_id, company_id) REFERENCES public.income_categories(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_acct_company
    FOREIGN KEY (account_id, company_id) REFERENCES public.payment_accounts(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_inc_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_tx_company
    FOREIGN KEY (financial_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.expense_approval_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  min_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (min_amount >= 0),
  max_amount numeric(14, 2) CHECK (max_amount IS NULL OR max_amount >= min_amount),
  requires_ceo_approval boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_exp_app_rules_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.expense_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  project_id uuid,
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  vendor_name text NOT NULL DEFAULT '',
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  paid_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  remaining_amount numeric(14, 2) NOT NULL CHECK (remaining_amount >= 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  receipt_file_name text NOT NULL DEFAULT '',
  receipt_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Pending Approval' CHECK (
    status IN ('Draft', 'Pending Approval', 'Approved', 'Rejected', 'Partially Paid', 'Paid', 'Reversed')
  ),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_expense_paid_bounds CHECK (paid_amount <= amount AND paid_amount + remaining_amount = amount),
  CONSTRAINT fk_exp_cat_company
    FOREIGN KEY (category_id, company_id) REFERENCES public.expense_categories(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_expense_records_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.expense_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  expense_id uuid NOT NULL,
  approver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL DEFAULT 'Pending' CHECK (decision IN ('Pending', 'Approved', 'Rejected')),
  comments text NOT NULL DEFAULT '',
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_exp_apr_expense_company
    FOREIGN KEY (expense_id, company_id) REFERENCES public.expense_records(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_expense_approval_expense UNIQUE (expense_id)
);

CREATE TABLE IF NOT EXISTS public.expense_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  expense_id uuid NOT NULL,
  account_id uuid NOT NULL,
  financial_transaction_id uuid NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'Bank Transfer',
  reference_no text NOT NULL DEFAULT '',
  idempotency_key text,
  paid_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_exp_pay_expense_company
    FOREIGN KEY (expense_id, company_id) REFERENCES public.expense_records(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_pay_account_company
    FOREIGN KEY (account_id, company_id) REFERENCES public.payment_accounts(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_exp_pay_tx_company
    FOREIGN KEY (financial_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_expense_payments_company_idempotency
  ON public.expense_payments (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. Document Sequences, Quotations, Invoices & Payment Allocations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('Invoice', 'Quotation', 'Payment', 'Payroll')),
  prefix text NOT NULL CHECK (char_length(trim(prefix)) BETWEEN 2 AND 16),
  last_number integer NOT NULL DEFAULT 1000 CHECK (last_number >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_doc_seq_company_type UNIQUE (company_id, doc_type)
);

CREATE OR REPLACE FUNCTION public.generate_company_document_number(
  target_company_id uuid,
  target_doc_type text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_slug text;
  v_default_prefix text;
  v_prefix text;
  v_next integer;
BEGIN
  SELECT upper(regexp_replace(COALESCE(slug, 'DOC'), '[^a-zA-Z0-9]', '', 'g'))
  INTO v_slug FROM public.companies WHERE id = target_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company % not found', target_company_id;
  END IF;

  v_default_prefix := CASE target_doc_type
    WHEN 'Invoice' THEN 'INV-' || left(v_slug, 3)
    WHEN 'Quotation' THEN 'QTN-' || left(v_slug, 3)
    WHEN 'Payment' THEN 'PAY-' || left(v_slug, 3)
    WHEN 'Payroll' THEN 'PRL-' || left(v_slug, 3)
    ELSE 'DOC-' || left(v_slug, 3)
  END;

  INSERT INTO public.document_sequences (company_id, doc_type, prefix, last_number)
  VALUES (target_company_id, target_doc_type, v_default_prefix, 1001)
  ON CONFLICT (company_id, doc_type) DO UPDATE
    SET last_number = public.document_sequences.last_number + 1,
        updated_at = timezone('utc', now())
  RETURNING prefix, last_number INTO v_prefix, v_next;

  RETURN v_prefix || '-' || v_next::text;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_company_document_number(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_company_document_number(uuid, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quotation_number text NOT NULL CHECK (char_length(trim(quotation_number)) > 0),
  client_id uuid NOT NULL,
  project_id uuid,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date NOT NULL,
  subtotal numeric(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Converted')
  ),
  converted_invoice_id uuid,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_quotation_dates CHECK (valid_until >= issue_date),
  CONSTRAINT fk_quotations_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_quotations_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_quotations_company_number UNIQUE (company_id, quotation_number),
  CONSTRAINT uq_quotations_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quotation_id uuid NOT NULL,
  service_id uuid,
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  quantity numeric(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(14, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total numeric(14, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  sort_order integer NOT NULL DEFAULT 1,
  CONSTRAINT fk_qt_items_quotation_company
    FOREIGN KEY (quotation_id, company_id) REFERENCES public.quotations(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_qt_items_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  invoice_number text NOT NULL CHECK (char_length(trim(invoice_number)) > 0),
  client_id uuid NOT NULL,
  project_id uuid,
  quotation_id uuid,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date NOT NULL,
  subtotal numeric(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance_due numeric(14, 2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  status text NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Unpaid', 'Partially Paid', 'Paid', 'Overdue', 'Void')
  ),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_invoice_dates CHECK (due_date >= issue_date),
  CONSTRAINT chk_invoice_balance CHECK (paid_amount <= total_amount AND paid_amount + balance_due = total_amount),
  CONSTRAINT fk_invoices_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_invoices_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_invoices_quotation_company
    FOREIGN KEY (quotation_id, company_id) REFERENCES public.quotations(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_invoices_company_number UNIQUE (company_id, invoice_number),
  CONSTRAINT uq_invoices_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_company_quotation
  ON public.invoices (company_id, quotation_id)
  WHERE quotation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL,
  service_id uuid,
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  quantity numeric(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(14, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total numeric(14, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  sort_order integer NOT NULL DEFAULT 1,
  CONSTRAINT fk_inv_items_invoice_company
    FOREIGN KEY (invoice_id, company_id) REFERENCES public.invoices(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_items_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.client_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payment_number text NOT NULL CHECK (char_length(trim(payment_number)) > 0),
  client_id uuid NOT NULL,
  account_id uuid NOT NULL,
  financial_transaction_id uuid NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  allocated_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (allocated_amount >= 0),
  unallocated_amount numeric(14, 2) NOT NULL CHECK (unallocated_amount >= 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'Bank Transfer',
  reference_no text NOT NULL DEFAULT '',
  idempotency_key text,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_client_pay_alloc CHECK (allocated_amount <= amount AND allocated_amount + unallocated_amount = amount),
  CONSTRAINT fk_cpay_client_company
    FOREIGN KEY (client_id, company_id) REFERENCES public.clients(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_cpay_account_company
    FOREIGN KEY (account_id, company_id) REFERENCES public.payment_accounts(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_cpay_tx_company
    FOREIGN KEY (financial_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_client_payments_company_number UNIQUE (company_id, payment_number),
  CONSTRAINT uq_client_payments_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_client_payments_company_idempotency
  ON public.client_payments (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  allocated_amount numeric(14, 2) NOT NULL CHECK (allocated_amount > 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_palloc_payment_company
    FOREIGN KEY (payment_id, company_id) REFERENCES public.client_payments(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_palloc_invoice_company
    FOREIGN KEY (invoice_id, company_id) REFERENCES public.invoices(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_payment_allocation_pair UNIQUE (payment_id, invoice_id)
);

-- -----------------------------------------------------------------------------
-- 4. Salary Structures, Payroll Components, Runs, Approvals & Salary Payments
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.salary_structures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  salary_type text NOT NULL CHECK (
    salary_type IN (
      'Fixed Monthly', 'Daily Wage', 'Hourly', 'Task Based',
      'Commission Based', 'Bonus Based', 'Combined Salary'
    )
  ),
  base_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (base_amount >= 0),
  daily_rate numeric(12, 2) NOT NULL DEFAULT 0 CHECK (daily_rate >= 0),
  hourly_rate numeric(12, 2) NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_salary_struct_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT fk_sal_struct_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_salary_structures_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.payroll_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  salary_structure_id uuid NOT NULL,
  component_name text NOT NULL CHECK (char_length(trim(component_name)) > 0),
  component_type text NOT NULL CHECK (component_type IN ('Allowance', 'Deduction')),
  calc_mode text NOT NULL DEFAULT 'Fixed' CHECK (calc_mode IN ('Fixed', 'PercentageOfBase')),
  amount_or_rate numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_or_rate >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_pay_comp_struct_company
    FOREIGN KEY (salary_structure_id, company_id) REFERENCES public.salary_structures(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  run_code text NOT NULL CHECK (char_length(trim(run_code)) > 0),
  period_month date NOT NULL, -- First day of payroll month
  is_adjustment_run boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Pending CEO Approval', 'Approved', 'Processing', 'Paid', 'Rejected')
  ),
  total_gross numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_gross >= 0),
  total_deductions numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_deductions >= 0),
  total_net numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_net >= 0),
  prepared_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_payroll_runs_company_code UNIQUE (company_id, run_code),
  CONSTRAINT uq_payroll_runs_id_company UNIQUE (id, company_id)
);

-- Ensure one active non-adjustment payroll run per company and period month
CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_run_company_period
  ON public.payroll_runs (company_id, period_month)
  WHERE is_adjustment_run = false AND status <> 'Rejected';

CREATE TABLE IF NOT EXISTS public.payroll_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payroll_run_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  salary_structure_id uuid,
  basic_salary numeric(14, 2) NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  allowances numeric(14, 2) NOT NULL DEFAULT 0 CHECK (allowances >= 0),
  incentives numeric(14, 2) NOT NULL DEFAULT 0 CHECK (incentives >= 0),
  commission_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  bonus_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (bonus_amount >= 0),
  deductions numeric(14, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  paid_leave_adjustment numeric(14, 2) NOT NULL DEFAULT 0,
  net_pay numeric(14, 2) NOT NULL DEFAULT 0 CHECK (net_pay >= 0),
  included_commission_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  included_bonus_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved', 'Paid')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_pay_item_run_company
    FOREIGN KEY (payroll_run_id, company_id) REFERENCES public.payroll_runs(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_item_member_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_pay_item_struct_company
    FOREIGN KEY (salary_structure_id, company_id) REFERENCES public.salary_structures(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_payroll_item_run_member UNIQUE (payroll_run_id, membership_id),
  CONSTRAINT uq_payroll_items_id_company UNIQUE (id, company_id)
);

CREATE TABLE IF NOT EXISTS public.payroll_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payroll_run_id uuid NOT NULL,
  approver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL DEFAULT 'Pending' CHECK (decision IN ('Pending', 'Approved', 'Rejected')),
  comments text NOT NULL DEFAULT '',
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_pay_apr_run_company
    FOREIGN KEY (payroll_run_id, company_id) REFERENCES public.payroll_runs(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_payroll_approval_run UNIQUE (payroll_run_id)
);

CREATE TABLE IF NOT EXISTS public.salary_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payroll_run_id uuid NOT NULL,
  payroll_item_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  account_id uuid NOT NULL,
  financial_transaction_id uuid NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount >= 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'Bank Transfer',
  reference_no text NOT NULL DEFAULT '',
  idempotency_key text,
  paid_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_sal_pay_run_company
    FOREIGN KEY (payroll_run_id, company_id) REFERENCES public.payroll_runs(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sal_pay_item_company
    FOREIGN KEY (payroll_item_id, company_id) REFERENCES public.payroll_items(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sal_pay_member_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sal_pay_account_company
    FOREIGN KEY (account_id, company_id) REFERENCES public.payment_accounts(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sal_pay_tx_company
    FOREIGN KEY (financial_transaction_id, company_id) REFERENCES public.financial_transactions(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_salary_payment_item UNIQUE (payroll_item_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_salary_payments_company_idempotency
  ON public.salary_payments (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.finance_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Trigger timestamps
DROP TRIGGER IF EXISTS trg_pay_accounts_updated_at ON public.payment_accounts;
CREATE TRIGGER trg_pay_accounts_updated_at
  BEFORE UPDATE ON public.payment_accounts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_expense_records_updated_at ON public.expense_records;
CREATE TRIGGER trg_expense_records_updated_at
  BEFORE UPDATE ON public.expense_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_quotations_updated_at ON public.quotations;
CREATE TRIGGER trg_quotations_updated_at
  BEFORE UPDATE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_invoices_updated_at ON public.invoices;
CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_salary_structures_updated_at ON public.salary_structures;
CREATE TRIGGER trg_salary_structures_updated_at
  BEFORE UPDATE ON public.salary_structures FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_payroll_runs_updated_at ON public.payroll_runs;
CREATE TRIGGER trg_payroll_runs_updated_at
  BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Transactional Financial & Payroll RPCs
-- -----------------------------------------------------------------------------

-- Direct Cash Income -> Canonical ledger Credit
CREATE OR REPLACE FUNCTION public.record_direct_income(
  target_company_id uuid,
  target_category_id uuid,
  target_account_id uuid,
  in_amount numeric,
  in_date date,
  in_payment_method text,
  target_client_id uuid DEFAULT NULL,
  target_project_id uuid DEFAULT NULL,
  in_reference text DEFAULT '',
  in_notes text DEFAULT '',
  in_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_tx_id uuid;
  v_inc_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Create')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to record income' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF in_amount <= 0 THEN
    RAISE EXCEPTION 'Income amount must be positive';
  END IF;

  INSERT INTO public.financial_transactions (
    company_id, account_id, transaction_type, direction, amount, transaction_date,
    payment_method, source_type, client_id, project_id, idempotency_key, notes, created_by
  )
  VALUES (
    target_company_id, target_account_id, 'Income', 'Credit', in_amount, COALESCE(in_date, CURRENT_DATE),
    COALESCE(in_payment_method, 'Bank Transfer'), 'DirectIncome', target_client_id, target_project_id,
    in_idempotency_key, COALESCE(in_notes, ''), auth.uid()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.income_records (
    company_id, category_id, account_id, client_id, project_id, financial_transaction_id,
    amount, received_date, payment_method, reference_no, notes, created_by
  )
  VALUES (
    target_company_id, target_category_id, target_account_id, target_client_id, target_project_id,
    v_tx_id, in_amount, COALESCE(in_date, CURRENT_DATE), COALESCE(in_payment_method, 'Bank Transfer'),
    COALESCE(in_reference, ''), COALESCE(in_notes, ''), auth.uid()
  )
  RETURNING id INTO v_inc_id;

  UPDATE public.financial_transactions SET source_id = v_inc_id WHERE id = v_tx_id;

  UPDATE public.payment_accounts
  SET current_balance = current_balance + in_amount
  WHERE id = target_account_id AND company_id = target_company_id;

  INSERT INTO public.finance_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'income', v_inc_id, 'income_recorded', auth.uid(), jsonb_build_object('amount', in_amount));

  RETURN v_inc_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_direct_income(uuid, uuid, uuid, numeric, date, text, uuid, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_direct_income(uuid, uuid, uuid, numeric, date, text, uuid, uuid, text, text, text) TO authenticated;

-- Controlled Reversal of a Posted Cash Ledger Entry (Never deletes history)
CREATE OR REPLACE FUNCTION public.reverse_financial_transaction(
  target_company_id uuid,
  target_tx_id uuid,
  reversal_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_orig public.financial_transactions%ROWTYPE;
  v_opp_dir text;
  v_rev_tx_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to reverse financial transactions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_orig FROM public.financial_transactions
  WHERE id = target_tx_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Financial transaction not found'; END IF;
  IF v_orig.status = 'Reversed' THEN
    RAISE EXCEPTION 'Transaction has already been reversed' USING ERRCODE = 'unique_violation';
  END IF;

  v_opp_dir := CASE WHEN v_orig.direction = 'Credit' THEN 'Debit' ELSE 'Credit' END;

  INSERT INTO public.financial_transactions (
    company_id, account_id, transaction_type, direction, amount, transaction_date,
    payment_method, source_type, source_id, client_id, project_id,
    reversed_transaction_id, status, notes, created_by
  )
  VALUES (
    target_company_id, v_orig.account_id, 'Reversal', v_opp_dir, v_orig.amount,
    CURRENT_DATE, v_orig.payment_method, 'Reversal', v_orig.id,
    v_orig.client_id, v_orig.project_id, v_orig.id, 'Posted',
    COALESCE(NULLIF(trim(reversal_reason), ''), 'Reversal of ' || v_orig.id::text), auth.uid()
  )
  RETURNING id INTO v_rev_tx_id;

  UPDATE public.financial_transactions SET status = 'Reversed' WHERE id = v_orig.id;

  INSERT INTO public.financial_adjustments (
    company_id, original_transaction_id, adjustment_transaction_id,
    adjustment_type, amount, reason, created_by
  )
  VALUES (
    target_company_id, v_orig.id, v_rev_tx_id, 'Reversal', v_orig.amount,
    COALESCE(NULLIF(trim(reversal_reason), ''), 'Controlled reversal'), auth.uid()
  );

  UPDATE public.payment_accounts
  SET current_balance = current_balance + CASE WHEN v_opp_dir = 'Credit' THEN v_orig.amount ELSE -v_orig.amount END
  WHERE id = v_orig.account_id AND company_id = target_company_id;

  INSERT INTO public.finance_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'financial_transaction', v_rev_tx_id, 'transaction_reversed', auth.uid(), jsonb_build_object('original_tx_id', v_orig.id, 'amount', v_orig.amount));

  RETURN v_rev_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_financial_transaction(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_financial_transaction(uuid, uuid, text) TO authenticated;

-- Review Expense (Anti-self-approval enforced)
CREATE OR REPLACE FUNCTION public.review_expense_record(
  target_company_id uuid,
  target_expense_id uuid,
  decision_status text,
  decision_comments text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_exp public.expense_records%ROWTYPE;
BEGIN
  IF decision_status NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid expense decision: %', decision_status;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to approve expenses' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_exp FROM public.expense_records
  WHERE id = target_expense_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;

  IF NOT public.is_platform_admin() AND v_exp.submitted_by = auth.uid() THEN
    RAISE EXCEPTION 'Submitters cannot approve their own expense claim' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.expense_records SET status = decision_status WHERE id = target_expense_id;

  INSERT INTO public.expense_approvals (company_id, expense_id, approver_id, decision, comments, decided_at)
  VALUES (target_company_id, target_expense_id, auth.uid(), decision_status, COALESCE(decision_comments, ''), timezone('utc', now()))
  ON CONFLICT (expense_id) DO UPDATE
    SET approver_id = auth.uid(), decision = EXCLUDED.decision, comments = EXCLUDED.comments, decided_at = EXCLUDED.decided_at;

  INSERT INTO public.finance_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'expense', target_expense_id, 'expense_' || lower(decision_status), auth.uid(), jsonb_build_object('comments', decision_comments));
END;
$$;

REVOKE ALL ON FUNCTION public.review_expense_record(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_expense_record(uuid, uuid, text, text) TO authenticated;

-- Pay Approved Expense (Supports partial payments & writes canonical Debit ledger row)
CREATE OR REPLACE FUNCTION public.pay_expense_record(
  target_company_id uuid,
  target_expense_id uuid,
  target_account_id uuid,
  pay_amount numeric,
  pay_date date DEFAULT CURRENT_DATE,
  pay_method text DEFAULT 'Bank Transfer',
  in_reference text DEFAULT '',
  in_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_exp public.expense_records%ROWTYPE;
  v_tx_id uuid;
  v_epay_id uuid;
  v_new_paid numeric;
  v_new_rem numeric;
  v_next_status text;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Create')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to pay expenses' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_exp FROM public.expense_records
  WHERE id = target_expense_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Expense record not found'; END IF;
  IF v_exp.status NOT IN ('Approved', 'Partially Paid') THEN
    RAISE EXCEPTION 'Only Approved or Partially Paid expenses may be disbursed';
  END IF;
  IF pay_amount <= 0 OR pay_amount > v_exp.remaining_amount THEN
    RAISE EXCEPTION 'Invalid payment amount % (remaining balance: %)', pay_amount, v_exp.remaining_amount
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.financial_transactions (
    company_id, account_id, transaction_type, direction, amount, transaction_date,
    payment_method, source_type, project_id, idempotency_key, notes, created_by
  )
  VALUES (
    target_company_id, target_account_id, 'Expense', 'Debit', pay_amount, COALESCE(pay_date, CURRENT_DATE),
    COALESCE(pay_method, 'Bank Transfer'), 'ExpensePayment', v_exp.project_id,
    in_idempotency_key, 'Expense payout: ' || v_exp.title, auth.uid()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.expense_payments (
    company_id, expense_id, account_id, financial_transaction_id, amount,
    payment_date, payment_method, reference_no, idempotency_key, paid_by
  )
  VALUES (
    target_company_id, target_expense_id, target_account_id, v_tx_id, pay_amount,
    COALESCE(pay_date, CURRENT_DATE), COALESCE(pay_method, 'Bank Transfer'),
    COALESCE(in_reference, ''), in_idempotency_key, auth.uid()
  )
  RETURNING id INTO v_epay_id;

  UPDATE public.financial_transactions SET source_id = v_epay_id WHERE id = v_tx_id;

  v_new_paid := v_exp.paid_amount + pay_amount;
  v_new_rem := v_exp.amount - v_new_paid;
  v_next_status := CASE WHEN v_new_rem = 0 THEN 'Paid' ELSE 'Partially Paid' END;

  UPDATE public.expense_records
  SET paid_amount = v_new_paid,
      remaining_amount = v_new_rem,
      status = v_next_status
  WHERE id = target_expense_id;

  UPDATE public.payment_accounts
  SET current_balance = current_balance - pay_amount
  WHERE id = target_account_id AND company_id = target_company_id;

  RETURN v_epay_id;
END;
$$;

REVOKE ALL ON FUNCTION public.pay_expense_record(uuid, uuid, uuid, numeric, date, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_expense_record(uuid, uuid, uuid, numeric, date, text, text, text) TO authenticated;

-- Convert Accepted Quotation to Unpaid Invoice (ZERO income transaction created!)
CREATE OR REPLACE FUNCTION public.convert_quotation_to_invoice(
  target_company_id uuid,
  target_quotation_id uuid,
  in_due_date date DEFAULT (CURRENT_DATE + 15)
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_qt public.quotations%ROWTYPE;
  v_inv_num text;
  v_inv_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Create')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to convert quotation' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_qt FROM public.quotations
  WHERE id = target_quotation_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation not found'; END IF;
  IF v_qt.status = 'Converted' OR v_qt.converted_invoice_id IS NOT NULL THEN
    RAISE EXCEPTION 'Quotation already converted to invoice %', v_qt.converted_invoice_id
      USING ERRCODE = 'unique_violation';
  END IF;
  IF v_qt.status <> 'Accepted' THEN
    RAISE EXCEPTION 'Only Accepted quotations may be converted into invoices';
  END IF;

  v_inv_num := public.generate_company_document_number(target_company_id, 'Invoice');

  INSERT INTO public.invoices (
    company_id, invoice_number, client_id, project_id, quotation_id,
    issue_date, due_date, subtotal, tax_amount, discount_amount,
    total_amount, paid_amount, balance_due, status, notes, created_by
  )
  VALUES (
    target_company_id, v_inv_num, v_qt.client_id, v_qt.project_id, v_qt.id,
    CURRENT_DATE, GREATEST(CURRENT_DATE, in_due_date), v_qt.subtotal, v_qt.tax_amount,
    v_qt.discount_amount, v_qt.total_amount, 0, v_qt.total_amount, 'Unpaid', v_qt.notes, auth.uid()
  )
  RETURNING id INTO v_inv_id;

  INSERT INTO public.invoice_items (company_id, invoice_id, service_id, description, quantity, unit_price, line_total, sort_order)
  SELECT company_id, v_inv_id, service_id, description, quantity, unit_price, line_total, sort_order
  FROM public.quotation_items
  WHERE quotation_id = target_quotation_id AND company_id = target_company_id;

  UPDATE public.quotations
  SET status = 'Converted', converted_invoice_id = v_inv_id
  WHERE id = target_quotation_id;

  INSERT INTO public.finance_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'invoice', v_inv_id, 'converted_from_quotation', auth.uid(), jsonb_build_object('quotation_id', v_qt.id));

  RETURN v_inv_id;
END;
$$;

REVOKE ALL ON FUNCTION public.convert_quotation_to_invoice(uuid, uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_quotation_to_invoice(uuid, uuid, date) TO authenticated;

-- Record ONE Client Payment in canonical ledger + Allocate across Invoices (NO duplicate income tx!)
CREATE OR REPLACE FUNCTION public.record_client_payment_and_allocate(
  target_company_id uuid,
  target_client_id uuid,
  target_account_id uuid,
  in_amount numeric,
  in_payment_date date,
  in_payment_method text,
  in_allocations jsonb, -- Array of { "invoice_id": uuid, "amount": numeric }
  in_reference text DEFAULT '',
  in_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_tx_id uuid;
  v_pay_num text;
  v_pay_id uuid;
  v_alloc jsonb;
  v_inv_id uuid;
  v_alloc_amt numeric;
  v_total_alloc numeric := 0;
  v_inv public.invoices%ROWTYPE;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Create')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to record client payment' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF in_amount <= 0 THEN RAISE EXCEPTION 'Payment amount must be positive'; END IF;

  v_pay_num := public.generate_company_document_number(target_company_id, 'Payment');

  -- Single canonical cash Credit transaction
  INSERT INTO public.financial_transactions (
    company_id, account_id, transaction_type, direction, amount, transaction_date,
    payment_method, source_type, client_id, idempotency_key, notes, created_by
  )
  VALUES (
    target_company_id, target_account_id, 'Income', 'Credit', in_amount, COALESCE(in_payment_date, CURRENT_DATE),
    COALESCE(in_payment_method, 'Bank Transfer'), 'ClientPayment', target_client_id,
    in_idempotency_key, 'Client payment ' || v_pay_num, auth.uid()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.client_payments (
    company_id, payment_number, client_id, account_id, financial_transaction_id,
    amount, allocated_amount, unallocated_amount, payment_date, payment_method,
    reference_no, idempotency_key, created_by
  )
  VALUES (
    target_company_id, v_pay_num, target_client_id, target_account_id, v_tx_id,
    in_amount, 0, in_amount, COALESCE(in_payment_date, CURRENT_DATE),
    COALESCE(in_payment_method, 'Bank Transfer'), COALESCE(in_reference, ''),
    in_idempotency_key, auth.uid()
  )
  RETURNING id INTO v_pay_id;

  UPDATE public.financial_transactions SET source_id = v_pay_id WHERE id = v_tx_id;

  -- Allocate without creating another financial_transactions row!
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(COALESCE(in_allocations, '[]'::jsonb))
  LOOP
    v_inv_id := (v_alloc->>'invoice_id')::uuid;
    v_alloc_amt := (v_alloc->>'amount')::numeric;

    SELECT * INTO v_inv FROM public.invoices
    WHERE id = v_inv_id AND company_id = target_company_id AND client_id = target_client_id FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invoice % not found for client in company', v_inv_id;
    END IF;
    IF v_alloc_amt <= 0 OR v_alloc_amt > v_inv.balance_due THEN
      RAISE EXCEPTION 'Allocation % exceeds invoice % balance due (%)', v_alloc_amt, v_inv.invoice_number, v_inv.balance_due
        USING ERRCODE = 'check_violation';
    END IF;

    INSERT INTO public.payment_allocations (company_id, payment_id, invoice_id, allocated_amount, created_by)
    VALUES (target_company_id, v_pay_id, v_inv_id, v_alloc_amt, auth.uid());

    UPDATE public.invoices
    SET paid_amount = paid_amount + v_alloc_amt,
        balance_due = balance_due - v_alloc_amt,
        status = CASE WHEN balance_due - v_alloc_amt = 0 THEN 'Paid' ELSE 'Partially Paid' END
    WHERE id = v_inv_id;

    v_total_alloc := v_total_alloc + v_alloc_amt;
  END LOOP;

  IF v_total_alloc > in_amount THEN
    RAISE EXCEPTION 'Total allocated (%) exceeds payment amount (%)', v_total_alloc, in_amount
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.client_payments
  SET allocated_amount = v_total_alloc,
      unallocated_amount = in_amount - v_total_alloc
  WHERE id = v_pay_id;

  UPDATE public.payment_accounts
  SET current_balance = current_balance + in_amount
  WHERE id = target_account_id AND company_id = target_company_id;

  RETURN v_pay_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_client_payment_and_allocate(uuid, uuid, uuid, numeric, date, text, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_client_payment_and_allocate(uuid, uuid, uuid, numeric, date, text, jsonb, text, text) TO authenticated;

-- Prepare Monthly Payroll Run (Integrates approved Commissions & Bonuses without double inclusion)
CREATE OR REPLACE FUNCTION public.prepare_monthly_payroll(
  target_company_id uuid,
  in_period_month date,
  in_is_adjustment boolean DEFAULT false,
  in_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_run_code text;
  v_run_id uuid;
  v_mem record;
  v_struct public.salary_structures%ROWTYPE;
  v_allowances numeric := 0;
  v_deductions numeric := 0;
  v_comm numeric := 0;
  v_comm_ids uuid[];
  v_bonus numeric := 0;
  v_bonus_ids uuid[];
  v_net numeric;
  v_tot_gross numeric := 0;
  v_tot_ded numeric := 0;
  v_tot_net numeric := 0;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'payroll', 'runs', 'Create')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to prepare payroll' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_run_code := public.generate_company_document_number(target_company_id, 'Payroll');

  INSERT INTO public.payroll_runs (
    company_id, run_code, period_month, is_adjustment_run, status, prepared_by, notes
  )
  VALUES (
    target_company_id, v_run_code, date_trunc('month', in_period_month)::date,
    in_is_adjustment, 'Pending CEO Approval', auth.uid(), COALESCE(in_notes, '')
  )
  RETURNING id INTO v_run_id;

  FOR v_mem IN
    SELECT cm.id AS mem_id FROM public.company_memberships cm
    WHERE cm.company_id = target_company_id AND cm.status = 'active'
  LOOP
    SELECT * INTO v_struct FROM public.salary_structures ss
    WHERE ss.company_id = target_company_id
      AND ss.membership_id = v_mem.mem_id
      AND ss.is_active = true
      AND ss.effective_from <= in_period_month
      AND (ss.effective_to IS NULL OR ss.effective_to >= in_period_month)
    ORDER BY ss.effective_from DESC LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    SELECT
      COALESCE(SUM(CASE WHEN pc.component_type = 'Allowance' THEN CASE WHEN pc.calc_mode = 'PercentageOfBase' THEN ROUND(v_struct.base_amount * pc.amount_or_rate / 100.0, 2) ELSE pc.amount_or_rate END ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN pc.component_type = 'Deduction' THEN CASE WHEN pc.calc_mode = 'PercentageOfBase' THEN ROUND(v_struct.base_amount * pc.amount_or_rate / 100.0, 2) ELSE pc.amount_or_rate END ELSE 0 END), 0)
    INTO v_allowances, v_deductions
    FROM public.payroll_components pc
    WHERE pc.salary_structure_id = v_struct.id AND pc.company_id = target_company_id AND pc.is_active = true;

    -- Pull ONLY Approved commissions not yet linked to a payroll run
    SELECT COALESCE(SUM(cr.amount), 0), COALESCE(ARRAY_AGG(cr.id), '{}'::uuid[])
    INTO v_comm, v_comm_ids
    FROM public.commission_records cr
    WHERE cr.company_id = target_company_id
      AND cr.membership_id = v_mem.mem_id
      AND cr.status = 'Approved'
      AND cr.payroll_run_id IS NULL;

    -- Pull ONLY Approved bonuses not yet linked to a payroll run
    SELECT COALESCE(SUM(br.amount), 0), COALESCE(ARRAY_AGG(br.id), '{}'::uuid[])
    INTO v_bonus, v_bonus_ids
    FROM public.bonus_records br
    WHERE br.company_id = target_company_id
      AND br.membership_id = v_mem.mem_id
      AND br.status = 'Approved'
      AND br.payroll_run_id IS NULL;

    v_net := GREATEST(0, v_struct.base_amount + v_allowances + v_comm + v_bonus - v_deductions);

    INSERT INTO public.payroll_items (
      company_id, payroll_run_id, membership_id, salary_structure_id,
      basic_salary, allowances, incentives, commission_amount, bonus_amount,
      deductions, net_pay, included_commission_ids, included_bonus_ids, status
    )
    VALUES (
      target_company_id, v_run_id, v_mem.mem_id, v_struct.id,
      v_struct.base_amount, v_allowances, v_comm + v_bonus, v_comm, v_bonus,
      v_deductions, v_net, v_comm_ids, v_bonus_ids, 'Draft'
    );

    -- Link incentives immediately to prevent double counting in concurrent runs
    IF array_length(v_comm_ids, 1) > 0 THEN
      UPDATE public.commission_records
      SET status = 'Linked to Payroll', payroll_run_id = v_run_id
      WHERE id = ANY(v_comm_ids) AND company_id = target_company_id;
    END IF;

    IF array_length(v_bonus_ids, 1) > 0 THEN
      UPDATE public.bonus_records
      SET status = 'Linked to Payroll', payroll_run_id = v_run_id
      WHERE id = ANY(v_bonus_ids) AND company_id = target_company_id;
    END IF;

    v_tot_gross := v_tot_gross + v_struct.base_amount + v_allowances + v_comm + v_bonus;
    v_tot_ded := v_tot_ded + v_deductions;
    v_tot_net := v_tot_net + v_net;
  END LOOP;

  UPDATE public.payroll_runs
  SET total_gross = v_tot_gross, total_deductions = v_tot_ded, total_net = v_tot_net
  WHERE id = v_run_id;

  INSERT INTO public.payroll_approvals (company_id, payroll_run_id, decision)
  VALUES (target_company_id, v_run_id, 'Pending');

  RETURN v_run_id;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_monthly_payroll(uuid, date, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prepare_monthly_payroll(uuid, date, boolean, text) TO authenticated;

-- Mandatory CEO Payroll Approval (blocks self-approval)
CREATE OR REPLACE FUNCTION public.approve_payroll_run(
  target_company_id uuid,
  target_run_id uuid,
  decision_status text,
  decision_comments text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_run public.payroll_runs%ROWTYPE;
BEGIN
  IF decision_status NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid payroll approval decision';
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'payroll', 'runs', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Only CEO or authorized payroll approvers can approve payroll'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_run FROM public.payroll_runs
  WHERE id = target_run_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;

  IF NOT public.is_platform_admin() AND v_run.prepared_by = auth.uid() THEN
    RAISE EXCEPTION 'Preparer cannot self-approve payroll run'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.payroll_runs
  SET status = decision_status, approved_by = auth.uid(), approved_at = timezone('utc', now())
  WHERE id = target_run_id;

  IF decision_status = 'Approved' THEN
    UPDATE public.payroll_items SET status = 'Approved' WHERE payroll_run_id = target_run_id;
  ELSE
    -- Release linked commissions & bonuses back to Approved if payroll run is rejected
    UPDATE public.commission_records SET status = 'Approved', payroll_run_id = NULL
    WHERE payroll_run_id = target_run_id AND company_id = target_company_id AND status = 'Linked to Payroll';
    UPDATE public.bonus_records SET status = 'Approved', payroll_run_id = NULL
    WHERE payroll_run_id = target_run_id AND company_id = target_company_id AND status = 'Linked to Payroll';
  END IF;

  INSERT INTO public.payroll_approvals (company_id, payroll_run_id, approver_id, decision, comments, decided_at)
  VALUES (target_company_id, target_run_id, auth.uid(), decision_status, COALESCE(decision_comments, ''), timezone('utc', now()))
  ON CONFLICT (payroll_run_id) DO UPDATE
    SET approver_id = auth.uid(), decision = EXCLUDED.decision, comments = EXCLUDED.comments, decided_at = EXCLUDED.decided_at;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_payroll_run(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_payroll_run(uuid, uuid, text, text) TO authenticated;

-- Process Salary Payment (Mandatory CEO Approval check + updates commissions/bonuses Paid!)
CREATE OR REPLACE FUNCTION public.process_salary_payment(
  target_company_id uuid,
  target_payroll_item_id uuid,
  target_account_id uuid,
  pay_date date DEFAULT CURRENT_DATE,
  pay_method text DEFAULT 'Bank Transfer',
  in_reference text DEFAULT '',
  in_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_item public.payroll_items%ROWTYPE;
  v_run public.payroll_runs%ROWTYPE;
  v_tx_id uuid;
  v_spay_id uuid;
  v_unpaid_cnt integer;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'finance', 'transactions', 'Create')
    OR public.has_company_permission(target_company_id, 'payroll', 'runs', 'Edit')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to process salary payments' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_item FROM public.payroll_items
  WHERE id = target_payroll_item_id AND company_id = target_company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll item not found'; END IF;

  SELECT * INTO v_run FROM public.payroll_runs
  WHERE id = v_item.payroll_run_id AND company_id = target_company_id FOR UPDATE;

  IF v_run.status NOT IN ('Approved', 'Processing') THEN
    RAISE EXCEPTION 'Mandatory CEO approval required before processing salary payment (current run status: %)',
      v_run.status USING ERRCODE = 'check_violation';
  END IF;

  IF v_item.status = 'Paid' THEN
    RAISE EXCEPTION 'Salary already paid for this payroll item' USING ERRCODE = 'unique_violation';
  END IF;

  INSERT INTO public.financial_transactions (
    company_id, account_id, transaction_type, direction, amount, transaction_date,
    payment_method, source_type, idempotency_key, notes, created_by
  )
  VALUES (
    target_company_id, target_account_id, 'Payroll', 'Debit', v_item.net_pay,
    COALESCE(pay_date, CURRENT_DATE), COALESCE(pay_method, 'Bank Transfer'),
    'SalaryPayment', in_idempotency_key, 'Salary disbursement ' || v_run.run_code, auth.uid()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.salary_payments (
    company_id, payroll_run_id, payroll_item_id, membership_id, account_id,
    financial_transaction_id, amount, payment_date, payment_method, reference_no,
    idempotency_key, paid_by
  )
  VALUES (
    target_company_id, v_run.id, v_item.id, v_item.membership_id, target_account_id,
    v_tx_id, v_item.net_pay, COALESCE(pay_date, CURRENT_DATE),
    COALESCE(pay_method, 'Bank Transfer'), COALESCE(in_reference, ''),
    in_idempotency_key, auth.uid()
  )
  RETURNING id INTO v_spay_id;

  UPDATE public.financial_transactions SET source_id = v_spay_id WHERE id = v_tx_id;
  UPDATE public.payroll_items SET status = 'Paid' WHERE id = v_item.id;

  -- Mark linked commissions & bonuses as Paid with actual payment_reference_id!
  IF array_length(v_item.included_commission_ids, 1) > 0 THEN
    UPDATE public.commission_records
    SET status = 'Paid', payment_reference_id = v_spay_id, paid_at = timezone('utc', now())
    WHERE id = ANY(v_item.included_commission_ids) AND company_id = target_company_id;
  END IF;

  IF array_length(v_item.included_bonus_ids, 1) > 0 THEN
    UPDATE public.bonus_records
    SET status = 'Paid', payment_reference_id = v_spay_id, paid_at = timezone('utc', now())
    WHERE id = ANY(v_item.included_bonus_ids) AND company_id = target_company_id;
  END IF;

  UPDATE public.payment_accounts
  SET current_balance = current_balance - v_item.net_pay
  WHERE id = target_account_id AND company_id = target_company_id;

  SELECT COUNT(*) INTO v_unpaid_cnt FROM public.payroll_items
  WHERE payroll_run_id = v_run.id AND status <> 'Paid';

  UPDATE public.payroll_runs
  SET status = CASE WHEN v_unpaid_cnt = 0 THEN 'Paid' ELSE 'Processing' END
  WHERE id = v_run.id;

  RETURN v_spay_id;
END;
$$;

REVOKE ALL ON FUNCTION public.process_salary_payment(uuid, uuid, uuid, date, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_salary_payment(uuid, uuid, uuid, date, text, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) Across All 24 Finance & Payroll Tables
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.income_categories, public.expense_categories, public.payment_accounts,
  public.financial_transactions, public.financial_adjustments, public.income_records,
  public.expense_approval_rules, public.expense_records, public.expense_approvals,
  public.expense_payments, public.document_sequences, public.quotations,
  public.quotation_items, public.invoices, public.invoice_items,
  public.client_payments, public.payment_allocations, public.salary_structures,
  public.payroll_components, public.payroll_runs, public.payroll_items,
  public.payroll_approvals, public.salary_payments, public.finance_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.income_categories, public.expense_categories,
  public.payment_accounts, public.expense_approval_rules, public.quotations,
  public.quotation_items, public.invoices, public.invoice_items,
  public.salary_structures, public.payroll_components TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.financial_transactions, public.income_records,
  public.expense_records, public.expense_approvals, public.expense_payments,
  public.client_payments, public.payment_allocations, public.payroll_runs,
  public.payroll_items, public.payroll_approvals, public.salary_payments TO authenticated;
GRANT SELECT, INSERT ON public.financial_adjustments TO authenticated;
GRANT SELECT ON public.document_sequences, public.finance_audit_logs TO authenticated;

ALTER TABLE public.income_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_approval_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_audit_logs ENABLE ROW LEVEL SECURITY;

-- Settings & reference tables
DO $$
DECLARE
  v_cfg text;
BEGIN
  FOREACH v_cfg IN ARRAY ARRAY['income_categories', 'expense_categories', 'payment_accounts', 'expense_approval_rules', 'document_sequences'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_select') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, ''finance'')))',
        v_cfg || '_select', v_cfg
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_manage') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''finance'', ''settings'', ''Manage'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''finance'', ''settings'', ''Manage''))',
        v_cfg || '_manage', v_cfg
      );
    END IF;
  END LOOP;
END $$;

-- Core Finance operational tables
DO $$
DECLARE
  v_fin text;
BEGIN
  FOREACH v_fin IN ARRAY ARRAY[
    'financial_transactions', 'financial_adjustments', 'income_records',
    'expense_approvals', 'expense_payments', 'quotations', 'quotation_items',
    'invoices', 'invoice_items', 'client_payments', 'payment_allocations'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_fin AND policyname=v_fin || '_select') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''finance'', ''transactions'', ''View''))',
        v_fin || '_select', v_fin
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_fin AND policyname=v_fin || '_write') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''finance'', ''transactions'', ''Create'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''finance'', ''transactions'', ''Create''))',
        v_fin || '_write', v_fin
      );
    END IF;
  END LOOP;
END $$;

-- Expense Records (Employees can submit & view own; Finance Staff/Managers/CEO view company/team)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='expense_records' AND policyname='expense_records_select') THEN
    CREATE POLICY expense_records_select ON public.expense_records FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'finance', 'transactions', 'View')
        OR (submitted_by = auth.uid() AND public.is_active_company_member(company_id))
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='expense_records' AND policyname='expense_records_insert') THEN
    CREATE POLICY expense_records_insert ON public.expense_records FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'finance', 'transactions', 'Create')
        OR (public.has_company_permission(company_id, 'finance', 'expenses', 'Create') AND submitted_by = auth.uid())
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='expense_records' AND policyname='expense_records_update') THEN
    CREATE POLICY expense_records_update ON public.expense_records FOR UPDATE TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'finance', 'transactions', 'Edit') OR public.has_company_permission(company_id, 'finance', 'transactions', 'Approve'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'finance', 'transactions', 'Edit') OR public.has_company_permission(company_id, 'finance', 'transactions', 'Approve'));
  END IF;
END $$;

-- Payroll & Salary Privacy (Employees see ONLY own salary/payslip; Payroll users see company)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='salary_structures' AND policyname='salary_structures_select') THEN
    CREATE POLICY salary_structures_select ON public.salary_structures FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'payroll', 'runs', 'View')
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = salary_structures.membership_id AND cm.company_id = salary_structures.company_id
            AND cm.user_id = auth.uid() AND cm.status = 'active'
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='salary_structures' AND policyname='salary_structures_manage') THEN
    CREATE POLICY salary_structures_manage ON public.salary_structures FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Edit'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_components' AND policyname='payroll_components_select') THEN
    CREATE POLICY payroll_components_select ON public.payroll_components FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_components' AND policyname='payroll_components_manage') THEN
    CREATE POLICY payroll_components_manage ON public.payroll_components FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Edit'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_runs' AND policyname='payroll_runs_select') THEN
    CREATE POLICY payroll_runs_select ON public.payroll_runs FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'View'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_runs' AND policyname='payroll_runs_write') THEN
    CREATE POLICY payroll_runs_write ON public.payroll_runs FOR ALL TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Create') OR public.has_company_permission(company_id, 'payroll', 'runs', 'Approve'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'Create') OR public.has_company_permission(company_id, 'payroll', 'runs', 'Approve'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_items' AND policyname='payroll_items_select') THEN
    CREATE POLICY payroll_items_select ON public.payroll_items FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'payroll', 'runs', 'View')
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = payroll_items.membership_id AND cm.company_id = payroll_items.company_id
            AND cm.user_id = auth.uid() AND cm.status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='payroll_approvals' AND policyname='payroll_approvals_select') THEN
    CREATE POLICY payroll_approvals_select ON public.payroll_approvals FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'payroll', 'runs', 'View'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='salary_payments' AND policyname='salary_payments_select') THEN
    CREATE POLICY salary_payments_select ON public.salary_payments FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'payroll', 'runs', 'View')
        OR EXISTS (
          SELECT 1 FROM public.company_memberships cm
          WHERE cm.id = salary_payments.membership_id AND cm.company_id = salary_payments.company_id
            AND cm.user_id = auth.uid() AND cm.status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='finance_audit_logs' AND policyname='finance_audit_logs_select') THEN
    CREATE POLICY finance_audit_logs_select ON public.finance_audit_logs FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'finance', 'transactions', 'View'));
  END IF;
END $$;

COMMIT;
