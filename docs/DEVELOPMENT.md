# Development Guide — Waytone ERP

## 1. Prerequisites
- Node.js & npm
- Public Supabase Project URL and Anon/Publishable Key

## 2. Local Setup
1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Install packages (if not already present): `npm install`
3. Start development server: `npm run dev`
4. Run TypeScript strict checks: `npm run typecheck`
5. Run linter: `npm run lint`
6. Run production build: `npm run build`
7. Run smoke tests: `node tests/smoke.test.mjs`

## 3. Coding Standards
- Strict TypeScript (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`).
- Modular separation: UI components in `components/` & `layouts/`, business logic in `services/` & `utils/`, domain boundaries in `modules/`.
- Never add demo data or secret keys to client code.
