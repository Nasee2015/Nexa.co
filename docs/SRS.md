# Software Requirements Specification (SRS) — Waytone ERP

## 1. Purpose & Scope
Waytone ERP is a dedicated, **single-company** private Enterprise Resource Planning system for **Waytone Skill Development Centre**. It is NOT a multi-company SaaS product.

## 2. Core Functional Areas (Planned Phases)
1. **Admissions & Enquiries** — Walk-in/digital enquiries, counselling tracking, conversion to students.
2. **Students & Parents** — Student profiles, parent/guardian links, academic status.
3. **Courses, Batches & Classes** — Skill curriculum definitions, intake batches, timetable scheduling.
4. **Mentors & Employees** — Trainer allocations, employee directory, roles.
5. **HR & Attendance** — Staff/student attendance, leave approvals, working calendars.
6. **Tasks & Performance** — Operational task assignments, review approvals, staff points/KPIs.
7. **Fees & Finance** — Student fee collection, instalment invoices, receipts, cash ledger.
8. **Reports & Notifications** — Admissions, attendance, fee recovery, financial P&L, reminders.

## 3. Non-Functional Requirements
- Strict TypeScript across `frontend/src/`.
- Single-company data boundary enforced by Supabase PostgreSQL + Row Level Security (RLS).
- Zero plaintext secrets or service-role keys in frontend code.
