# Waytone ERP — Waytone Skill Development Centre

Private single-company ERP platform for managing the complete operations of **Waytone Skill Development Centre**.

## Architecture (Step 15.1 Initialization)
- **Single-Company Scope**: Dedicated exclusively to Waytone Skill Development Centre (no multi-company SaaS complexity or Super Admin tier).
- **Frontend**: React 19, TypeScript (strict mode), Vite, Tailwind CSS v4, React Router, shadcn/ui primitives.
- **Backend Platform**: Supabase (PostgreSQL + RLS), centralized client in `frontend/src/services/supabase.ts`.

## Project Structure
```text
frontend/src/
  assets/
  components/       # Reusable UI primitives and shared components
  contexts/         # Application shell contexts
  hooks/            # Reusable React hooks
  layouts/          # Responsive single-company layouts (MainLayout)
  lib/              # Helper libraries
  modules/          # 17 planned domain boundaries (no business logic yet)
  pages/            # Initialization & fallback pages
  routes/           # React Router configuration
  services/         # Supabase client & organization identity service
  styles/           # Tailwind CSS variables & theme tokens
  types/            # Strict TypeScript definitions
  utils/            # Pure utilities & env validation
supabase/
  migrations/
  functions/
  seed/
  tests/
docs/
  SRS.md
  DATABASE.md
  PERMISSIONS.md
  WORKFLOWS.md
  DEVELOPMENT.md
tests/
```

## Commands
- `npm run dev` — Start development server
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — Run `oxlint`
- `npm run build` — Run TypeScript build & Vite production bundle
- `node tests/smoke.test.mjs` — Run foundation smoke tests

## Environment Variables
Create `.env` from `.env.example`:
```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```
Never place `sb_secret_` or `service_role` keys in frontend environment files.
