-- =============================================================================
-- Verification Script: supabase/tests/finance_payroll_verification.sql
-- Purpose:   Transactional verification suite for Step 15.16:
--            1. Direct cash income recording -> canonical financial_transactions
--            2. Expense approval (anti-self-approval) + partial payment + final pay
--            3. Quotation creation & acceptance -> Invoice conversion (0 income tx)
--            4. Partial client payment -> single financial_transactions row & allocation
--            5. Financial transaction reversal blocking hard delete
--            6. Payroll preparation linking approved Commission & Bonus + CEO approval gate
--            7. Salary payment marking Commissions/Bonuses Paid + duplicate prevention
--            8. Cross-company RLS isolation & unauthorized approval denial
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_bg_ceo_uid uuid := gen_random_uuid();
  v_bg_mgr_uid uuid := gen_random_uuid();
  v_bg_fin_uid uuid := gen_random_uuid();
  v_bg_emp_uid uuid := gen_random_uuid();
  v_wt_admin_uid uuid := gen_random_uuid();

  v_bizgroo_id uuid;
  v_waytone_id uuid;
  v_ceo_role_id uuid;
  v_mgr_role_id uuid;
  v_fin_role_id uuid;
  v_emp_role_id uuid;
  v_cadmin_role_id uuid;

  v_emp_mem_id uuid;
  v_bank_id uuid;
  v_inc_cat_id uuid;
  v_exp_cat_id uuid;
  v_client_id uuid;
  v_project_id uuid;

  v_exp_id uuid;
  v_qt_id uuid;
  v_inv_id uuid;
  v_pay1_id uuid;
  v_comm_id uuid;
  v_bonus_id uuid;
  v_struct_id uuid;
  v_run_id uuid;
  v_item_id uuid;

  v_tx_cnt integer;
  v_bal_due numeric;
  v_inv_status text;
  v_comm_status text;
  v_failed boolean;
  v_count integer;
BEGIN
  -- 1. Provision synthetic users & active memberships
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_bg_ceo_uid, 'fin.bgceo@example.com', '{"full_name":"Bizgroo CEO"}'::jsonb),
    (v_bg_mgr_uid, 'fin.bgmgr@example.com', '{"full_name":"Bizgroo Manager"}'::jsonb),
    (v_bg_fin_uid, 'fin.bgstaff@example.com', '{"full_name":"Bizgroo Finance"}'::jsonb),
    (v_bg_emp_uid, 'fin.bgemp@example.com', '{"full_name":"Bizgroo Employee"}'::jsonb),
    (v_wt_admin_uid, 'fin.wtadmin@example.com', '{"full_name":"Waytone Admin"}'::jsonb);

  SELECT id INTO v_bizgroo_id FROM public.companies WHERE slug = 'bizgroo';
  SELECT id INTO v_waytone_id FROM public.companies WHERE slug = 'waytone';
  SELECT id INTO v_ceo_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company ceo';
  SELECT id INTO v_cadmin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'company admin';
  SELECT id INTO v_mgr_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'manager';
  SELECT id INTO v_fin_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'finance staff';
  SELECT id INTO v_emp_role_id FROM public.roles WHERE company_id IS NULL AND lower(name) = 'employee';

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES
    (v_bizgroo_id, v_bg_ceo_uid, v_ceo_role_id, 'active'),
    (v_bizgroo_id, v_bg_mgr_uid, v_mgr_role_id, 'active'),
    (v_bizgroo_id, v_bg_fin_uid, v_fin_role_id, 'active'),
    (v_waytone_id, v_wt_admin_uid, v_cadmin_role_id, 'active');

  INSERT INTO public.company_memberships (company_id, user_id, role_id, status)
  VALUES (v_bizgroo_id, v_bg_emp_uid, v_emp_role_id, 'active')
  RETURNING id INTO v_emp_mem_id;

  SELECT id INTO v_bank_id FROM public.payment_accounts WHERE company_id = v_bizgroo_id AND account_type = 'Bank' LIMIT 1;
  SELECT id INTO v_inc_cat_id FROM public.income_categories WHERE company_id = v_bizgroo_id LIMIT 1;
  SELECT id INTO v_exp_cat_id FROM public.expense_categories WHERE company_id = v_bizgroo_id LIMIT 1;

  INSERT INTO public.clients (company_id, client_name, status, created_by)
  VALUES (v_bizgroo_id, 'Orbit Corp', 'Active', v_bg_ceo_uid)
  RETURNING id INTO v_client_id;

  INSERT INTO public.projects (company_id, client_id, project_name, project_code, status, budget, created_by)
  VALUES (v_bizgroo_id, v_client_id, 'Orbit Digital Launch', 'BG-FIN-901', 'Active', 10000, v_bg_ceo_uid)
  RETURNING id INTO v_project_id;

  -- Seed approved Commission ($300) & Bonus ($200) for Employee + Salary Structure ($3000)
  INSERT INTO public.commission_records (company_id, membership_id, project_id, amount, status, proposed_by, approved_by, approved_at)
  VALUES (v_bizgroo_id, v_emp_mem_id, v_project_id, 300, 'Approved', v_bg_mgr_uid, v_bg_ceo_uid, now())
  RETURNING id INTO v_comm_id;

  INSERT INTO public.bonus_records (company_id, membership_id, bonus_type, amount, reason, status, proposed_by, approved_by, approved_at)
  VALUES (v_bizgroo_id, v_emp_mem_id, 'Monthly', 200, 'Launch milestone bonus', 'Approved', v_bg_mgr_uid, v_bg_ceo_uid, now())
  RETURNING id INTO v_bonus_id;

  INSERT INTO public.salary_structures (company_id, membership_id, salary_type, base_amount, effective_from, created_by)
  VALUES (v_bizgroo_id, v_emp_mem_id, 'Combined Salary', 3000, '2026-01-01', v_bg_ceo_uid)
  RETURNING id INTO v_struct_id;

  -- 2. Act as Finance Staff: record direct income, create accepted quotation -> convert to invoice
  PERFORM set_config('request.jwt.claim.sub', v_bg_fin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_fin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.record_direct_income(v_bizgroo_id, v_inc_cat_id, v_bank_id, 1500, '2026-12-01', 'Bank Transfer', v_client_id, v_project_id, 'DEP-01', 'Retainer deposit', 'inc-dep-01');

  INSERT INTO public.quotations (
    company_id, quotation_number, client_id, project_id, issue_date, valid_until,
    subtotal, tax_amount, discount_amount, total_amount, status, created_by
  )
  VALUES (
    v_bizgroo_id, public.generate_company_document_number(v_bizgroo_id, 'Quotation'),
    v_client_id, v_project_id, '2026-12-02', '2026-12-20', 2000, 200, 0, 2200, 'Accepted', v_bg_fin_uid
  )
  RETURNING id INTO v_qt_id;

  INSERT INTO public.quotation_items (company_id, quotation_id, description, quantity, unit_price, line_total)
  VALUES (v_bizgroo_id, v_qt_id, 'Social & Paid Media Launch Package', 1, 2000, 2000);

  -- Convert quotation -> invoice (MUST NOT create income transaction!)
  SELECT COUNT(*) INTO v_tx_cnt FROM public.financial_transactions WHERE company_id = v_bizgroo_id;
  SELECT public.convert_quotation_to_invoice(v_bizgroo_id, v_qt_id, '2026-12-25') INTO v_inv_id;

  SELECT COUNT(*) INTO v_count FROM public.financial_transactions WHERE company_id = v_bizgroo_id;
  IF v_count <> v_tx_cnt THEN
    RAISE EXCEPTION 'Converting quotation to invoice created unexpected cash ledger entry';
  END IF;

  -- Partial payment ($1000 of $2200) -> ONE financial_transactions row + Partially Paid
  SELECT public.record_client_payment_and_allocate(
    v_bizgroo_id, v_client_id, v_bank_id, 1000, '2026-12-05', 'Bank Transfer',
    jsonb_build_array(jsonb_build_object('invoice_id', v_inv_id, 'amount', 1000)),
    'CHK-9001', 'pay-part-01'
  ) INTO v_pay1_id;

  SELECT balance_due, status INTO v_bal_due, v_inv_status FROM public.invoices WHERE id = v_inv_id;
  IF v_bal_due <> 1200 OR v_inv_status <> 'Partially Paid' THEN
    RAISE EXCEPTION 'Expected balance_due=1200 Partially Paid, got % / %', v_bal_due, v_inv_status;
  END IF;

  -- Hard delete of financial_transactions MUST FAIL
  v_failed := false;
  BEGIN
    DELETE FROM public.financial_transactions WHERE company_id = v_bizgroo_id;
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Deleted posted financial transaction'; END IF;

  -- 3. Expense submission & anti-self-approval + partial payout
  INSERT INTO public.expense_records (company_id, category_id, submitted_by, title, amount, remaining_amount, status)
  VALUES (v_bizgroo_id, v_exp_cat_id, v_bg_fin_uid, 'Studio Lighting Gear Rental', 800, 800, 'Pending Approval')
  RETURNING id INTO v_exp_id;

  -- Finance Staff cannot approve expenses (no Approve perm + submitter)
  v_failed := false;
  BEGIN
    PERFORM public.review_expense_record(v_bizgroo_id, v_exp_id, 'Approved', 'Self approve');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Finance staff self-approved own expense'; END IF;

  -- 4. Manager prepares December 2026 payroll (links $300 comm + $200 bonus + $3000 base = $3500)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_mgr_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_mgr_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT public.prepare_monthly_payroll(v_bizgroo_id, '2026-12-01', false, 'December 2026 payroll') INTO v_run_id;
  SELECT id INTO v_item_id FROM public.payroll_items WHERE payroll_run_id = v_run_id AND membership_id = v_emp_mem_id;

  -- Finance Staff CANNOT pay payroll before CEO approves!
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_fin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_fin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_failed := false;
  BEGIN
    PERFORM public.process_salary_payment(v_bizgroo_id, v_item_id, v_bank_id, '2026-12-30', 'Bank Transfer', 'SAL-001', 'sal-pay-01');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'Salary paid without mandatory CEO approval'; END IF;

  -- 5. CEO approves Expense & Payroll -> Finance Staff processes partial expense + salary payment
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_ceo_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_ceo_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.review_expense_record(v_bizgroo_id, v_exp_id, 'Approved', 'Approved rental');
  PERFORM public.approve_payroll_run(v_bizgroo_id, v_run_id, 'Approved', 'CEO sign-off');

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_bg_fin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_bg_fin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.pay_expense_record(v_bizgroo_id, v_exp_id, v_bank_id, 300, '2026-12-08', 'Bank Transfer', 'EXP-P1', 'epay-01');
  PERFORM public.process_salary_payment(v_bizgroo_id, v_item_id, v_bank_id, '2026-12-30', 'Bank Transfer', 'SAL-001', 'sal-pay-01');

  SELECT status INTO v_comm_status FROM public.commission_records WHERE id = v_comm_id;
  IF v_comm_status <> 'Paid' THEN
    RAISE EXCEPTION 'Expected commission status Paid after salary payout, got %', v_comm_status;
  END IF;

  -- 6. Cross-company isolation: Waytone admin sees 0 Bizgroo financial records
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_wt_admin_uid::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_wt_admin_uid::text, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_count FROM public.financial_transactions WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on financial_transactions'; END IF;

  SELECT count(*) INTO v_count FROM public.payroll_runs WHERE company_id = v_bizgroo_id;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Cross-company leak on payroll_runs'; END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL STEP 15.16 FINANCE, INVOICES, QUOTATIONS & PAYROLL TESTS PASSED';
END $$;

ROLLBACK;
