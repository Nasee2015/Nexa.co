-- =============================================================================
-- Migration: 20261213013900_seed_services_and_delivery_defaults.sql
-- Purpose:   Seed company project code prefixes and editable initial service
--            catalog records (including Bizgroo creative/marketing services).
-- Notes:     All records are editable company database records, idempotent.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Company-Specific Project Code Sequences
-- -----------------------------------------------------------------------------
INSERT INTO public.project_code_sequences (company_id, prefix, last_number)
SELECT c.id, v.prefix, 100
FROM public.companies c
JOIN (
  VALUES
    ('waytone', 'WT-PRJ'),
    ('ithra-future', 'ITH-PRJ'),
    ('bizgroo', 'BG-PRJ')
) AS v(slug, prefix) ON c.slug = v.slug
ON CONFLICT (company_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Seed Initial Bizgroo Editable Service Catalog
-- -----------------------------------------------------------------------------
INSERT INTO public.services (
  company_id, service_name, description, default_price, pricing_type, is_active
)
SELECT c.id, v.service_name, v.description, v.default_price, v.pricing_type, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Social Media Management', 'End-to-end channel calendar management, publishing, and community engagement.', 1200.00, 'Monthly'),
    ('Content Planning', 'Monthly campaign strategy, editorial pillar creation, and content calendar planning.', 650.00, 'Monthly'),
    ('Poster Design', 'Brand-aligned promotional posters, carousels, and static creative deliverables.', 450.00, 'Monthly'),
    ('Video Script Writing', 'Short-form and commercial storytelling scripts tailored for conversion campaigns.', 350.00, 'Custom'),
    ('Video Shooting', 'On-site or studio production crew shoot packages including lighting and capture.', 1500.00, 'One-Time'),
    ('Video Editing', 'Color grading, motion titles, sound design, and multi-aspect ratio reels editing.', 800.00, 'Monthly'),
    ('Meta Ads', 'Facebook and Instagram paid acquisition campaign setup, A/B testing, and optimization.', 950.00, 'Monthly'),
    ('Google Ads', 'Search, display, and YouTube performance campaign setup and keyword bid management.', 1050.00, 'Monthly'),
    ('Website Development', 'Responsive custom company website or high-converting landing page build.', 3800.00, 'One-Time'),
    ('Monthly Reporting', 'KPI attribution dashboarding, ROAS breakdown, and executive strategy review.', 400.00, 'Monthly')
) AS v(service_name, description, default_price, pricing_type)
WHERE c.slug = 'bizgroo'
ON CONFLICT (company_id, lower(service_name)) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Seed Starter Editable Services for Waytone & Ithra Future
-- -----------------------------------------------------------------------------
INSERT INTO public.services (
  company_id, service_name, description, default_price, pricing_type, is_active
)
SELECT c.id, v.service_name, v.description, v.default_price, v.pricing_type, true
FROM public.companies c
JOIN (
  VALUES
    ('waytone', 'Institutional Onboarding & Setup', 'Initial LMS portal configuration, cohort provisioning, and staff orientation.', 2200.00, 'One-Time'),
    ('waytone', 'Monthly Academic Support Retainer', 'Dedicated technical assistance, batch onboarding, and assessment analytics.', 900.00, 'Monthly'),
    ('ithra-future', 'Career & Admission Counselling Package', 'Comprehensive student mentoring and overseas application guidance.', 1400.00, 'One-Time'),
    ('ithra-future', 'Custom Curriculum Workshop', 'Tailored institutional workshop series priced per cohort size.', 0.00, 'Custom')
) AS v(slug, service_name, description, default_price, pricing_type) ON c.slug = v.slug
ON CONFLICT (company_id, lower(service_name)) DO NOTHING;

COMMIT;
