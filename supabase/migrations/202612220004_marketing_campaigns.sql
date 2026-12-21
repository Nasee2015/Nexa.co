-- =============================================================================
-- Migration: 202612220004_marketing_campaigns.sql
-- Purpose:
--   Add Marketing Campaign & Campaign Report Tracking tables + RLS for Waytone CRM:
--     1. public.crm_marketing_campaigns (Campaign Name, Spending Limit, Numerical Goal,
--        ROI, Starting Date, Ending Date, Budget, Objective, Aim, Responsible, Active/Inactive)
--     2. public.crm_marketing_campaign_reports (Dated updates for Data Collected,
--        Amount Spent, Revenue Generated, ROI & Notes powering Campaign Graphs)
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.crm_marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  campaign_name text NOT NULL CHECK (char_length(trim(campaign_name)) > 0),
  source_id uuid REFERENCES public.lead_sources(id) ON DELETE SET NULL,
  source_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  starting_date date NOT NULL,
  ending_date date,
  budget numeric(12, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
  spending_limit numeric(12, 2) CHECK (spending_limit IS NULL OR spending_limit >= 0),
  numerical_goal integer CHECK (numerical_goal IS NULL OR numerical_goal >= 0),
  target_roi numeric(10, 2) NOT NULL DEFAULT 0,
  objective text NOT NULL DEFAULT '',
  aim text NOT NULL DEFAULT '',
  responsible_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  responsible_name text NOT NULL DEFAULT '',
  amount_spent numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  data_collected_manual integer NOT NULL DEFAULT 0 CHECK (data_collected_manual >= 0),
  revenue_generated numeric(12, 2) NOT NULL DEFAULT 0 CHECK (revenue_generated >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_marketing_campaigns_company_status
  ON public.crm_marketing_campaigns (company_id, status, starting_date DESC);

DROP TRIGGER IF EXISTS trg_crm_marketing_campaigns_updated_at ON public.crm_marketing_campaigns;
CREATE TRIGGER trg_crm_marketing_campaigns_updated_at
  BEFORE UPDATE ON public.crm_marketing_campaigns
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.crm_marketing_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_marketing_campaigns_select ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_select
  ON public.crm_marketing_campaigns
  FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

DROP POLICY IF EXISTS crm_marketing_campaigns_insert ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_insert
  ON public.crm_marketing_campaigns
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

DROP POLICY IF EXISTS crm_marketing_campaigns_update ON public.crm_marketing_campaigns;
CREATE POLICY crm_marketing_campaigns_update
  ON public.crm_marketing_campaigns
  FOR UPDATE TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  )
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

CREATE TABLE IF NOT EXISTS public.crm_marketing_campaign_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.waytone_company_id(),
  campaign_id uuid NOT NULL REFERENCES public.crm_marketing_campaigns(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  data_collected integer NOT NULL DEFAULT 0 CHECK (data_collected >= 0),
  amount_spent numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  revenue_generated numeric(12, 2) NOT NULL DEFAULT 0 CHECK (revenue_generated >= 0),
  roi numeric(10, 2) NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crm_campaign_reports_campaign_date
  ON public.crm_marketing_campaign_reports (company_id, campaign_id, report_date ASC);

ALTER TABLE public.crm_marketing_campaign_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_campaign_reports_select ON public.crm_marketing_campaign_reports;
CREATE POLICY crm_campaign_reports_select
  ON public.crm_marketing_campaign_reports
  FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

DROP POLICY IF EXISTS crm_campaign_reports_insert ON public.crm_marketing_campaign_reports;
CREATE POLICY crm_campaign_reports_insert
  ON public.crm_marketing_campaign_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
  );

REVOKE ALL ON public.crm_marketing_campaigns, public.crm_marketing_campaign_reports FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.crm_marketing_campaigns TO authenticated;
GRANT SELECT, INSERT ON public.crm_marketing_campaign_reports TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
