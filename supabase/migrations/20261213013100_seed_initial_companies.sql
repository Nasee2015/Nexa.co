-- =============================================================================
-- Migration: 20261213013100_seed_initial_companies.sql
-- Purpose:   Idempotently insert initial multi-company entities
--            (Waytone, Ithra Future, Bizgroo) only if they do not exist.
-- =============================================================================

BEGIN;

INSERT INTO public.companies (name, slug, business_type, status)
VALUES
  ('Waytone', 'waytone', 'Enterprise Operations', 'active'),
  ('Ithra Future', 'ithra-future', 'Technology & Consulting', 'active'),
  ('Bizgroo', 'bizgroo', 'Business Services', 'active')
ON CONFLICT (slug) DO NOTHING;

COMMIT;
