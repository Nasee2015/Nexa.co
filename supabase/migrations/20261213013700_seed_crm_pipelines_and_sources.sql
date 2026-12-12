-- =============================================================================
-- Migration: 20261213013700_seed_crm_pipelines_and_sources.sql
-- Purpose:   Seed configurable CRM pipelines, stages, lead sources, loss reasons,
--            and default assignment rules for Waytone, Ithra Future, and Bizgroo.
-- Notes:     Stored as configurable database records (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Default Pipelines for Initial Companies
-- -----------------------------------------------------------------------------
INSERT INTO public.pipelines (company_id, name, description, is_default, is_active)
SELECT c.id, v.name, v.description, true, true
FROM public.companies c
JOIN (
  VALUES
    ('waytone', 'Waytone Admissions Pipeline', 'Configurable enquiry-to-admission funnel for Waytone.'),
    ('ithra-future', 'Ithra Future Counselling Pipeline', 'Configurable academic counselling and enrollment funnel.'),
    ('bizgroo', 'Bizgroo B2B Delivery Pipeline', 'Configurable B2B lead-to-project pipeline for Bizgroo.')
) AS v(slug, name, description) ON c.slug = v.slug
ON CONFLICT (company_id, lower(name)) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Seed Configurable Stages per Company Pipeline
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_waytone_pid uuid;
  v_waytone_cid uuid;
  v_ithra_pid uuid;
  v_ithra_cid uuid;
  v_bizgroo_pid uuid;
  v_bizgroo_cid uuid;
BEGIN
  -- Waytone: New Enquiry -> Contacted -> Interested -> Demo Booked -> Demo Completed -> Follow-up -> Admission -> Lost
  SELECT p.id, p.company_id INTO v_waytone_pid, v_waytone_cid
  FROM public.pipelines p
  JOIN public.companies c ON c.id = p.company_id
  WHERE c.slug = 'waytone' AND p.is_default = true;

  IF v_waytone_pid IS NOT NULL THEN
    INSERT INTO public.pipeline_stages (company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage)
    VALUES
      (v_waytone_cid, v_waytone_pid, 'New Enquiry', '#64748b', 10, 1, false, false),
      (v_waytone_cid, v_waytone_pid, 'Contacted', '#3b82f6', 20, 2, false, false),
      (v_waytone_cid, v_waytone_pid, 'Interested', '#6366f1', 35, 3, false, false),
      (v_waytone_cid, v_waytone_pid, 'Demo Booked', '#8b5cf6', 50, 4, false, false),
      (v_waytone_cid, v_waytone_pid, 'Demo Completed', '#0ea5e9', 65, 5, false, false),
      (v_waytone_cid, v_waytone_pid, 'Follow-up', '#f59e0b', 80, 6, false, false),
      (v_waytone_cid, v_waytone_pid, 'Admission', '#10b981', 100, 7, true, false),
      (v_waytone_cid, v_waytone_pid, 'Lost', '#ef4444', 0, 8, false, true)
    ON CONFLICT (pipeline_id, lower(name)) DO NOTHING;
  END IF;

  -- Ithra Future: New Enquiry -> Contacted -> Course Interested -> Counselling Scheduled -> Counselling Completed -> Fee Discussion -> Admission -> Lost
  SELECT p.id, p.company_id INTO v_ithra_pid, v_ithra_cid
  FROM public.pipelines p
  JOIN public.companies c ON c.id = p.company_id
  WHERE c.slug = 'ithra-future' AND p.is_default = true;

  IF v_ithra_pid IS NOT NULL THEN
    INSERT INTO public.pipeline_stages (company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage)
    VALUES
      (v_ithra_cid, v_ithra_pid, 'New Enquiry', '#64748b', 10, 1, false, false),
      (v_ithra_cid, v_ithra_pid, 'Contacted', '#3b82f6', 20, 2, false, false),
      (v_ithra_cid, v_ithra_pid, 'Course Interested', '#6366f1', 35, 3, false, false),
      (v_ithra_cid, v_ithra_pid, 'Counselling Scheduled', '#8b5cf6', 50, 4, false, false),
      (v_ithra_cid, v_ithra_pid, 'Counselling Completed', '#0ea5e9', 65, 5, false, false),
      (v_ithra_cid, v_ithra_pid, 'Fee Discussion', '#f59e0b', 80, 6, false, false),
      (v_ithra_cid, v_ithra_pid, 'Admission', '#10b981', 100, 7, true, false),
      (v_ithra_cid, v_ithra_pid, 'Lost', '#ef4444', 0, 8, false, true)
    ON CONFLICT (pipeline_id, lower(name)) DO NOTHING;
  END IF;

  -- Bizgroo: New Lead -> Contacted -> Meeting Scheduled -> Meeting Completed -> Requirement Analysis -> Quotation Sent -> Negotiation -> Client Won -> Project Started -> Lost
  SELECT p.id, p.company_id INTO v_bizgroo_pid, v_bizgroo_cid
  FROM public.pipelines p
  JOIN public.companies c ON c.id = p.company_id
  WHERE c.slug = 'bizgroo' AND p.is_default = true;

  IF v_bizgroo_pid IS NOT NULL THEN
    INSERT INTO public.pipeline_stages (company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage)
    VALUES
      (v_bizgroo_cid, v_bizgroo_pid, 'New Lead', '#64748b', 5, 1, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Contacted', '#3b82f6', 15, 2, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Meeting Scheduled', '#6366f1', 25, 3, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Meeting Completed', '#8b5cf6', 40, 4, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Requirement Analysis', '#0ea5e9', 55, 5, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Quotation Sent', '#f59e0b', 70, 6, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Negotiation', '#f97316', 85, 7, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Client Won', '#22c55e', 95, 8, false, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Project Started', '#10b981', 100, 9, true, false),
      (v_bizgroo_cid, v_bizgroo_pid, 'Lost', '#ef4444', 0, 10, false, true)
    ON CONFLICT (pipeline_id, lower(name)) DO NOTHING;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Seed Lead Sources, Loss Reasons & Default Assignment Rules per Company
-- -----------------------------------------------------------------------------
INSERT INTO public.lead_sources (company_id, name, is_active)
SELECT c.id, s.name, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Website Enquiry'),
    ('Referral'),
    ('Social Media'),
    ('Walk-In'),
    ('Partner Network'),
    ('Cold Outreach')
) AS s(name)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

INSERT INTO public.lead_loss_reasons (company_id, name, description, is_active)
SELECT c.id, lr.name, lr.description, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Pricing / Budget Mismatch', 'Prospect budget did not align with proposal.'),
    ('Competitor Selected', 'Prospect selected an alternative provider.'),
    ('Unresponsive', 'Prospect stopped responding after repeated follow-ups.'),
    ('Timeline Deferred', 'Decision postponed to a future quarter.')
) AS lr(name, description)
ON CONFLICT (company_id, lower(name)) DO NOTHING;

INSERT INTO public.lead_assignment_rules (company_id, name, strategy, respect_availability, is_active)
SELECT c.id, 'Default Round Robin Intake', 'Round Robin', true, true
FROM public.companies c
WHERE NOT EXISTS (
  SELECT 1 FROM public.lead_assignment_rules r WHERE r.company_id = c.id
);

COMMIT;
