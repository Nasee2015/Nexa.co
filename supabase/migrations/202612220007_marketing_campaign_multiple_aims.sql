-- =============================================================================
-- Migration: 202612220007_marketing_campaign_multiple_aims.sql
-- Purpose:
--   Allow a single Marketing Campaign to track 1 or more AIMs:
--     - crm_marketing_campaigns.additional_aims (jsonb array of { id, aimType, aim })
--     - crm_marketing_campaign_reports.aim_updates (jsonb array of { aimId, aimType, count })
-- =============================================================================

BEGIN;

ALTER TABLE public.crm_marketing_campaigns
  ADD COLUMN IF NOT EXISTS additional_aims jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.crm_marketing_campaign_reports
  ADD COLUMN IF NOT EXISTS aim_updates jsonb NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';

COMMIT;
