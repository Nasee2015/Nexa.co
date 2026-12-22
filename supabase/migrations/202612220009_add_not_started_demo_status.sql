-- =============================================================================
-- Migration: 202612220009_add_not_started_demo_status.sql
-- Purpose:
--   Allow 'Not Started' as a valid status in both public.crm_demos and
--   public.crm_demo_reports CHECK constraints.
-- =============================================================================

BEGIN;

ALTER TABLE public.crm_demos
  DROP CONSTRAINT IF EXISTS crm_demos_status_check;

ALTER TABLE public.crm_demos
  ADD CONSTRAINT crm_demos_status_check
  CHECK (status IN (
    'Not Started',
    'Scheduled',
    'In Progress',
    'Attended',
    'Completed',
    'Rescheduled',
    'Cancelled',
    'Student Absent',
    'No Show'
  ));

ALTER TABLE public.crm_demo_reports
  DROP CONSTRAINT IF EXISTS crm_demo_reports_demo_status_check;

ALTER TABLE public.crm_demo_reports
  ADD CONSTRAINT crm_demo_reports_demo_status_check
  CHECK (demo_status IN (
    'Not Started',
    'Scheduled',
    'In Progress',
    'Attended',
    'Completed',
    'Rescheduled',
    'Cancelled',
    'Student Absent',
    'No Show'
  ));

COMMIT;
