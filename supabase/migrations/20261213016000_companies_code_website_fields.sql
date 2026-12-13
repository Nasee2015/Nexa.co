-- =============================================================================
-- Migration: 20261213016000_companies_code_website_fields.sql
-- Purpose:   Adds company_code and website fields to public.companies with
--            case-insensitive uniqueness on company_code for company creation
--            and duplicate code prevention.
-- Notes:     Additive migration only; never drops tables or deletes data.
-- =============================================================================

BEGIN;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS company_code text;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS website text;

UPDATE public.companies
SET company_code = upper(slug)
WHERE company_code IS NULL OR char_length(trim(company_code)) = 0;

CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_company_code
  ON public.companies (lower(trim(company_code)))
  WHERE company_code IS NOT NULL AND char_length(trim(company_code)) > 0;

COMMIT;
