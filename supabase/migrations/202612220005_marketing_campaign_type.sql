-- =============================================================================
-- Migration: 202612220005_marketing_campaign_type.sql
-- Purpose:
--   Add campaign_type column to crm_marketing_campaigns so Waytone CRM tracks
--   Lead / Admission, Followers Increase, Branding, and Custom campaign types cleanly.
-- =============================================================================

BEGIN;

ALTER TABLE public.crm_marketing_campaigns
  ADD COLUMN IF NOT EXISTS campaign_type text NOT NULL DEFAULT 'Lead / Admission';

NOTIFY pgrst, 'reload schema';

COMMIT;
