-- =============================================================================
-- Migration: 202612220006_marketing_campaign_aim_type.sql
-- Purpose:
--   Add aim_type column ('Admissions' | 'Lead' | 'Count' | custom text) to
--   public.crm_marketing_campaigns so Pending to AIM tracks the exact metric type.
-- =============================================================================

BEGIN;

ALTER TABLE public.crm_marketing_campaigns
  ADD COLUMN IF NOT EXISTS aim_type text NOT NULL DEFAULT 'Admissions';

NOTIFY pgrst, 'reload schema';

COMMIT;
