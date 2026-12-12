-- =============================================================================
-- Migration: 20261213014100_seed_workflow_templates_and_defaults.sql
-- Purpose:   Seed configurable workflow templates & steps (idempotent):
--            - Bizgroo Video Production & Campaign Workflow (7-step pattern)
--            - Bizgroo Website Launch Workflow
--            - Waytone & Ithra Future Enrollment Delivery Workflows
-- =============================================================================

BEGIN;

-- 1. Seed Workflow Templates
INSERT INTO public.workflow_templates (
  company_id, name, description, auto_advance_enabled, is_active
)
SELECT c.id, v.name, v.description, v.auto_advance, true
FROM public.companies c
JOIN (
  VALUES
    ('bizgroo', 'Video Production & Campaign Workflow', 'End-to-end video delivery: Script Writing -> Script Approval -> Video Shooting -> Video Editing -> Manager Review -> Client Approval -> Delivery.', false),
    ('bizgroo', 'Website Launch Workflow', 'Structured web design, build, QA, client approval, and production deployment.', false),
    ('waytone', 'Admissions Demo & Onboarding Workflow', 'Counselling verification, demo scheduling, review, and cohort onboarding.', false),
    ('ithra-future', 'Academic Counselling & Enrollment Workflow', 'Counselling prep, session delivery, fee review, and admission confirmation.', false)
) AS v(slug, name, description, auto_advance) ON c.slug = v.slug
ON CONFLICT (company_id, lower(name)) DO NOTHING;

-- 2. Seed Configurable Steps for Bizgroo Video Production Workflow
DO $$
DECLARE
  v_bg_cid uuid;
  v_vid_tpl_id uuid;
  v_web_tpl_id uuid;
BEGIN
  SELECT id INTO v_bg_cid FROM public.companies WHERE slug = 'bizgroo';

  IF v_bg_cid IS NOT NULL THEN
    SELECT id INTO v_vid_tpl_id
    FROM public.workflow_templates
    WHERE company_id = v_bg_cid AND lower(name) = 'video production & campaign workflow';

    IF v_vid_tpl_id IS NOT NULL THEN
      INSERT INTO public.workflow_template_steps (
        company_id, template_id, step_order, step_name, task_type,
        requires_approval, auto_advance_on_complete, depends_on_previous_step,
        default_responsibility_type, estimated_hours
      )
      VALUES
        (v_bg_cid, v_vid_tpl_id, 1, 'Script Writing', 'Deliverable', false, false, false, 'Owner', 4),
        (v_bg_cid, v_vid_tpl_id, 2, 'Script Approval', 'Approval', true, false, true, 'Approver', 1.5),
        (v_bg_cid, v_vid_tpl_id, 3, 'Video Shooting', 'Deliverable', false, false, true, 'Owner', 6),
        (v_bg_cid, v_vid_tpl_id, 4, 'Video Editing', 'Deliverable', false, false, true, 'Owner', 8),
        (v_bg_cid, v_vid_tpl_id, 5, 'Manager Review', 'Review', true, false, true, 'Reviewer', 2),
        (v_bg_cid, v_vid_tpl_id, 6, 'Client Approval', 'Approval', true, false, true, 'Approver', 2),
        (v_bg_cid, v_vid_tpl_id, 7, 'Delivery', 'Milestone', false, true, true, 'Owner', 1)
      ON CONFLICT (template_id, step_order) DO NOTHING;
    END IF;

    SELECT id INTO v_web_tpl_id
    FROM public.workflow_templates
    WHERE company_id = v_bg_cid AND lower(name) = 'website launch workflow';

    IF v_web_tpl_id IS NOT NULL THEN
      INSERT INTO public.workflow_template_steps (
        company_id, template_id, step_order, step_name, task_type,
        requires_approval, auto_advance_on_complete, depends_on_previous_step,
        default_responsibility_type, estimated_hours
      )
      VALUES
        (v_bg_cid, v_web_tpl_id, 1, 'Wireframe & Copy', 'Deliverable', false, false, false, 'Owner', 6),
        (v_bg_cid, v_web_tpl_id, 2, 'Design Sign-off', 'Approval', true, false, true, 'Approver', 2),
        (v_bg_cid, v_web_tpl_id, 3, 'Frontend & CMS Build', 'Deliverable', false, false, true, 'Owner', 16),
        (v_bg_cid, v_web_tpl_id, 4, 'QA & Performance Audit', 'Review', true, false, true, 'Reviewer', 4),
        (v_bg_cid, v_web_tpl_id, 5, 'Production Launch', 'Milestone', false, true, true, 'Owner', 2)
      ON CONFLICT (template_id, step_order) DO NOTHING;
    END IF;
  END IF;
END $$;

COMMIT;
