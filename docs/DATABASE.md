# Database Architecture — Waytone ERP

## 1. Platform
- **Engine**: Supabase PostgreSQL
- **Identity Source**: `auth.users` (Supabase Auth)

## 2. Step 15.1 Status
- **Step 15.1** initializes the project structure, environment contract, and centralized client without adding new Waytone business tables yet.
- Existing `supabase/` SQL migrations, functions, and test suites preserved in this repository remain untouched for inspection and future alignment.

## 3. Security Rules
- All tables enforce Row Level Security (`ENABLE ROW LEVEL SECURITY`).
- Frontend uses `VITE_SUPABASE_URL` and public `VITE_SUPABASE_ANON_KEY` only.
- Service-role / secret keys remain exclusively server-side.
