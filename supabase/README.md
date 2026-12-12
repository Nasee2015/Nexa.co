# Supabase Database Migrations & Verification

## Migration Files (`supabase/migrations/`)
1. `20261213013000_core_multi_company_schema.sql`:
   - Creates `public.companies`, `public.user_profiles`, `public.company_memberships`, and `public.platform_admins`.
   - Adds `updated_at` triggers, `on_auth_user_created` profile provisioning trigger, foreign keys, and company-scoped indexes.
   - Enables PostgreSQL Row Level Security (RLS) with hardened `SECURITY DEFINER` helpers (`is_platform_admin()`, `is_active_company_member(uuid)`).
2. `20261213013100_seed_initial_companies.sql`:
   - Idempotently inserts `Waytone`, `Ithra Future`, and `Bizgroo` (`ON CONFLICT (slug) DO NOTHING`).
3. `20261213013200_roles_permissions_rbac_schema.sql`:
   - Creates `public.roles`, `public.permissions`, `public.role_permissions`, `public.role_permission_scopes`, `public.user_permissions`, `public.user_permission_scopes`, and `public.company_modules`.
   - Links `company_memberships.role_id` with same-company validation triggers and prevents self-permission escalation.
   - Implements centralized 8-step evaluation (`evaluate_permission`, `has_company_permission`, `can_access_scoped_record`) and RBAC RLS policies.
4. `20261213013300_seed_roles_permissions_templates.sql`:
   - Seeds canonical permissions catalog, initial system role templates (`Company CEO`, `Company Admin`, `Manager`, `Employee`, `Finance Staff`), scopes, and enabled `company_modules`.
5. `20261213013400_dynamic_module_management_schema.sql`:
   - Creates `public.modules`, `public.sub_modules`, `public.module_features`, `public.company_module_features`, `public.feature_requests`, `public.module_releases`, and `public.module_audit_logs`.
   - Non-destructively upgrades `public.company_modules` (`module_id`, `enabled_by`, `enabled_at`) and locks module/feature activation to `is_platform_admin()`.
6. `20261213013500_seed_module_library.sql`:
   - Seeds all 15 initial modules, submodules, features, release metadata, and backfills `company_modules` & `company_module_features`.
7. `20261213013600_crm_schema_and_security.sql`:
   - Creates all 16 CRM & audit tables (`contacts`, `leads`, `lead_contacts`, `lead_sources`, `pipelines`, `pipeline_stages`, `lead_assignments`, `lead_followups`, `lead_interactions`, `lead_stage_history`, `lead_assignment_rules`, `lead_loss_reasons`, `lead_custom_fields`, `lead_custom_field_values`, `lead_conversion_history`, `crm_audit_logs`), composite tenant-safe FKs, duplicate detection, safe assignment/conversion functions, and RLS policies.
8. `20261213013700_seed_crm_pipelines_and_sources.sql`:
   - Seeds configurable pipelines and stages for Waytone, Ithra Future, and Bizgroo, plus default lead sources, loss reasons, and assignment rules.
9. `20261213013800_clients_services_projects_schema.sql`:
   - Creates `public.clients`, `public.services`, `public.project_code_sequences`, `public.projects`, `public.project_services`, `public.project_history`, and `public.delivery_audit_logs` with tenant-safe composite FKs, duplicate conversion guard, concurrency-safe company project code generation, agreed price preservation, controlled project status transitions, workflow RPCs, and RLS policies.
10. `20261213013900_seed_services_and_delivery_defaults.sql`:
   - Seeds company project code prefixes and editable initial service catalog records (including Bizgroo creative/marketing services).
11. `20261213014000_tasks_and_workflow_engine_schema.sql`:
   - Creates `public.workflow_templates`, `public.workflow_template_steps`, `public.task_workflow_instances`, `public.tasks`, `public.task_assignments`, `public.task_dependencies`, `public.task_comments`, `public.task_assignment_history`, `public.task_submissions`, `public.task_submission_files`, `public.task_approvals`, `public.task_revisions`, `public.task_workflow_history`, and `public.task_audit_logs` with circular dependency detection, immutable submission versioning, separate approval statuses, workflow progression, and scoped RLS policies.
12. `20261213014100_seed_workflow_templates_and_defaults.sql`:
   - Seeds configurable workflow templates including Bizgroo's 7-step Video Production & Campaign Workflow and Website Launch Workflow, plus Waytone and Ithra Future defaults.
13. `20261213014200_performance_points_incentives_schema.sql`:
   - Creates `public.point_rules`, `public.point_transactions`, `public.performance_snapshots`, `public.leaderboard_configs`, `public.commission_rules`, `public.commission_records`, `public.bonus_rules`, `public.bonus_records`, `public.incentive_approvals`, and `public.performance_audit_logs` with duplicate credit prevention, point reversal ledger, anti-self-approval RPCs, approved-only leaderboard ranking, payroll-ready payment guard, and scoped RLS.
14. `20261213014300_seed_performance_points_and_rules.sql`:
   - Seeds granular `performance` permissions, company leaderboard weights, editable Bizgroo point rules (`Script Writing`, `Video Shooting`, `Video Editing`, `Poster Design`, `Meta Ads Setup`, `Website Development`), commission rules, and bonus rules.
15. `20261213014400_hr_attendance_leave_schema.sql`:
   - Creates `public.company_working_days`, `public.company_holidays`, `public.employee_work_schedules`, `public.attendance_records`, `public.attendance_sessions`, `public.attendance_edits`, `public.attendance_regularization_requests`, `public.leave_policies`, `public.leave_types`, `public.leave_policy_assignments`, `public.leave_requests`, `public.leave_balances`, `public.leave_balance_transactions`, and `public.hr_audit_logs` with non-overlapping multi-session attendance calculation, immutable correction audit logs, holiday/weekly-off aware leave calculation, half-day support, overlapping leave prevention, and scoped RLS.
16. `20261213014500_seed_hr_policies_and_calendars.sql`:
   - Seeds HR edit/settings permissions, default company working days and weekly offs, sample holidays, standard leave policies, and default leave types (`Casual Leave`, `Sick Leave`, `Emergency Leave`, `Unpaid Leave`).
17. `20261213014600_finance_invoicing_payroll_schema.sql`:
   - Creates canonical cash ledger (`financial_transactions`, `financial_adjustments`), categories, payment accounts, income/expense workflow (`income_records`, `expense_records`, `expense_approval_rules`, `expense_approvals`, `expense_payments`), document sequences, quotations, invoices, client payments & allocations, salary structures, payroll components/runs/items/approvals, salary payouts (integrated with `commission_records` & `bonus_records`), and scoped RLS.
18. `20261213014700_seed_finance_payroll_defaults.sql`:
   - Seeds finance settings/expense/self-payslip permissions, default income/expense categories, cash/bank accounts, expense approval rules, and per-company document sequences.

## Applying Migrations
Apply in versioned order using either:
- **Supabase CLI**:
  ```bash
  npx supabase link --project-ref <project-ref>
  npx supabase db push
  ```
- **Supabase Dashboard SQL Editor**: Run migrations `20261213013000` through `20261213015800` in order.

## Verifying Security & RLS (`supabase/tests/`)
- `supabase/tests/rls_security_verification.sql`: Core multi-company isolation & platform admin tests.
- `supabase/tests/rbac_security_verification.sql`: Roles, permissions, explicit Deny override, scope, and self-approval tests.
- `supabase/tests/module_management_verification.sql`: Dynamic module/feature toggles, audit logs, feature request workflow, and cross-company isolation tests.
- `supabase/tests/crm_security_verification.sql`: CRM configurable pipelines, duplicate detection, assignment validation, follow-ups, conversion safeguards, and cross-company isolation tests.
- `supabase/tests/client_project_service_verification.sql`: Client deduplication, editable services, preserved agreed pricing, company project code uniqueness, controlled status transitions, manager validation, and RLS isolation tests.
- `supabase/tests/task_workflow_verification.sql`: Multi-employee assignments, circular dependency prevention, submission versioning, approval separation, revision/resubmission, workflow steps, and scoped RLS isolation tests.
- `supabase/tests/performance_incentives_verification.sql`: Task point calculation, duplicate credit block, point reversal, approved-only leaderboard ranking, commission/bonus anti-self-approval, payment reference guard, and RLS isolation tests.
- `supabase/tests/hr_attendance_leave_verification.sql`: Multi-session attendance, overlap/checkout guards, regularization & audit edits, holiday/weekly-off aware leave days, half-day leave, balance deduction, overlapping leave block, and cross-company RLS isolation tests.
- `supabase/tests/finance_payroll_verification.sql`: Canonical cash ledger, expense approval & partial payments, quotation->invoice conversion (0 income), partial invoice allocations, immutability, payroll prep integrating commissions/bonuses, CEO approval gate, salary payout, and RLS isolation tests.
- `supabase/tests/reports_analytics_verification.sql`: Super Admin platform overview privilege guard, Company CEO cash-basis/operations/sales/employee aggregation, timezone date handling, audited `export_jobs` creation, unauthorized export denial, and cross-company isolation tests.
- `supabase/tests/notifications_automation_verification.sql`: In-app notification emission, unread counter, mark read, user & company isolation, idempotency duplicate blocking, mandatory security alert opt-out lock, automation rule authorization, and retry/failure logging tests.
- `supabase/tests/google_drive_documents_verification.sql`: Server-only OAuth token isolation (`google_drive_oauth_tokens` inaccessible to `authenticated`), per-company Drive folder/file creation, authorized vs denied download (`request_authorized_file_link`), and cross-company isolation tests.
- `supabase/tests/import_export_backup_restore_verification.sql`: Import error persistence, Company Admin isolation from Platform backups, mandatory backup checksum verification prior to restore, cross-company restore block, and verified same-company restore audit tests.
- `supabase/tests/audit_security_verification.sql`: Unified `audit_logs` immutability triggers (`UPDATE`/`DELETE` blocked), secret/token redaction (`[REDACTED]`), `security_events` immutability guards, Explicit Deny priority in `evaluate_permission`, unauthorized employee & cross-company audit denial, and inactive membership session revocation checks (`verify_active_session_access`).
All test scripts run inside `BEGIN; ... ROLLBACK;` blocks so no test records persist.
