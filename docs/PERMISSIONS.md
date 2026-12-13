# Permissions & RBAC Foundation — Waytone ERP

## 1. Single-Company Role Model (Waytone Skill Development Centre)
Planned organizational roles (no Super Admin / multi-tenant SaaS tier):
- `director` — Full executive visibility and final financial/payroll approvals.
- `center_admin` — Centre operations, staff provisioning, module configuration.
- `admissions_counselor` — Admissions enquiries, follow-ups, student intake.
- `mentor` — Assigned batches, class sessions, student attendance, task submissions.
- `hr_coordinator` — Attendance verification, leave review, staff records.
- `finance_officer` — Fee collection, receipts, income/expense ledger entries.
- `staff` — Self-service profile, attendance, and assigned operational tasks.

## 2. Security Enforcement Order
Authentication -> Active staff status -> Role permissions -> Individual overrides (Explicit Deny overrides Allow) -> Data scope (`Own`, `Assigned`, `Batch`, `Centre`) -> PostgreSQL RLS enforcement.
