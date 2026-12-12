-- =============================================================================
-- Migration: 20261213014400_hr_attendance_leave_schema.sql
-- Purpose:   Step 15.15 - HR, Attendance, Working Hours & Leave Management
--            - Creates company_working_days, company_holidays,
--              employee_work_schedules, attendance_records, attendance_sessions,
--              attendance_edits, attendance_regularization_requests,
--              leave_policies, leave_types, leave_policy_assignments,
--              leave_requests, leave_balances, leave_balance_transactions,
--              hr_audit_logs
--            - Enforces multi-session non-overlap & valid checkout rules
--            - Enforces immutable correction history (attendance_edits)
--            - Enforces holiday/weekly-off aware leave calculation, half-day,
--              balance guard & overlap prevention
--            - Enforces RLS with company isolation & scoped RBAC
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Company Working Calendar & Employee Schedules
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_working_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday .. 6=Saturday
  is_working_day boolean NOT NULL DEFAULT true,
  is_half_day boolean NOT NULL DEFAULT false,
  default_start_time time NOT NULL DEFAULT '09:00:00',
  default_end_time time NOT NULL DEFAULT '18:00:00',
  expected_minutes integer NOT NULL DEFAULT 480 CHECK (expected_minutes >= 0),
  grace_minutes integer NOT NULL DEFAULT 15 CHECK (grace_minutes >= 0),
  overtime_enabled boolean NOT NULL DEFAULT false,
  overtime_threshold_minutes integer NOT NULL DEFAULT 480 CHECK (overtime_threshold_minutes >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_working_day UNIQUE (company_id, day_of_week)
);

CREATE TABLE IF NOT EXISTS public.company_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  holiday_date date NOT NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  is_optional boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_company_holiday_date UNIQUE (company_id, holiday_date)
);

CREATE TABLE IF NOT EXISTS public.employee_work_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  shift_name text NOT NULL DEFAULT 'Standard Shift',
  start_time time NOT NULL DEFAULT '09:00:00',
  end_time time NOT NULL DEFAULT '18:00:00',
  weekly_off_days integer[] NOT NULL DEFAULT ARRAY[0, 6],
  expected_daily_minutes integer NOT NULL DEFAULT 480 CHECK (expected_daily_minutes >= 0),
  overtime_eligible boolean NOT NULL DEFAULT false,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_emp_sched_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT fk_emp_sched_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 2. Employee Attendance, Multiple Sessions & Immutable Corrections
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  attendance_date date NOT NULL,
  check_in timestamptz,
  check_out timestamptz,
  total_working_minutes integer NOT NULL DEFAULT 0 CHECK (total_working_minutes >= 0),
  overtime_minutes integer NOT NULL DEFAULT 0 CHECK (overtime_minutes >= 0),
  is_late_arrival boolean NOT NULL DEFAULT false,
  is_early_departure boolean NOT NULL DEFAULT false,
  has_missing_checkout boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'Present' CHECK (
    status IN ('Present', 'Absent', 'Half Day', 'Leave', 'Holiday', 'Weekly Off')
  ),
  entry_method text NOT NULL DEFAULT 'Web Clock' CHECK (
    entry_method IN ('Web Clock', 'Mobile', 'Biometric', 'Regularized', 'System')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_att_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_attendance_member_date UNIQUE (membership_id, attendance_date),
  CONSTRAINT uq_attendance_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_att_records_company_date
  ON public.attendance_records (company_id, attendance_date DESC);

CREATE TABLE IF NOT EXISTS public.attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  attendance_id uuid NOT NULL,
  check_in timestamptz NOT NULL,
  check_out timestamptz,
  total_minutes integer NOT NULL DEFAULT 0 CHECK (total_minutes >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_att_session_checkout CHECK (check_out IS NULL OR check_out > check_in),
  CONSTRAINT fk_att_sess_attendance_company
    FOREIGN KEY (attendance_id, company_id) REFERENCES public.attendance_records(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_att_sessions_attendance
  ON public.attendance_sessions (company_id, attendance_id, check_in);

CREATE TABLE IF NOT EXISTS public.attendance_edits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  attendance_id uuid NOT NULL,
  old_values jsonb NOT NULL,
  new_values jsonb NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_att_edits_attendance_company
    FOREIGN KEY (attendance_id, company_id) REFERENCES public.attendance_records(id, company_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.attendance_regularization_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  attendance_date date NOT NULL,
  requested_check_in timestamptz NOT NULL,
  requested_check_out timestamptz NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_reg_req_times CHECK (requested_check_out > requested_check_in),
  CONSTRAINT fk_reg_req_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 3. Leave Policies, Types, Requests & Ledgered Balances
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leave_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  annual_leave_limit numeric(6, 2) NOT NULL DEFAULT 24 CHECK (annual_leave_limit >= 0),
  monthly_leave_limit numeric(5, 2) NOT NULL DEFAULT 3 CHECK (monthly_leave_limit >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_leave_policies_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_leave_policies_company_name
  ON public.leave_policies (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  is_paid boolean NOT NULL DEFAULT true,
  annual_limit numeric(6, 2) NOT NULL DEFAULT 12 CHECK (annual_limit >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_leave_types_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_leave_types_company_name
  ON public.leave_types (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.leave_policy_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  policy_id uuid NOT NULL,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_lpa_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT fk_lpa_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lpa_policy_company
    FOREIGN KEY (policy_id, company_id) REFERENCES public.leave_policies(id, company_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_half_day boolean NOT NULL DEFAULT false,
  half_day_period text CHECK (half_day_period IS NULL OR half_day_period IN ('First Half', 'Second Half')),
  total_days numeric(5, 2) NOT NULL CHECK (total_days > 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approval_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_leave_req_dates CHECK (end_date >= start_date),
  CONSTRAINT chk_leave_half_day CHECK (NOT is_half_day OR (start_date = end_date AND total_days = 0.5)),
  CONSTRAINT fk_leave_req_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_leave_req_type_company
    FOREIGN KEY (leave_type_id, company_id) REFERENCES public.leave_types(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_leave_requests_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_company_member
  ON public.leave_requests (company_id, membership_id, status);

CREATE TABLE IF NOT EXISTS public.leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  allocated_days numeric(6, 2) NOT NULL DEFAULT 0 CHECK (allocated_days >= 0),
  used_days numeric(6, 2) NOT NULL DEFAULT 0 CHECK (used_days >= 0),
  remaining_days numeric(6, 2) NOT NULL DEFAULT 0 CHECK (remaining_days >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_leave_bal_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_leave_bal_type_company
    FOREIGN KEY (leave_type_id, company_id) REFERENCES public.leave_types(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_leave_balance_member_type_year UNIQUE (company_id, membership_id, leave_type_id, year)
);

CREATE TABLE IF NOT EXISTS public.leave_balance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  leave_type_id uuid NOT NULL,
  leave_request_id uuid,
  year integer NOT NULL,
  transaction_type text NOT NULL CHECK (transaction_type IN ('Allocation', 'Usage', 'Adjustment', 'Reversal')),
  days numeric(6, 2) NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lbt_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lbt_type_company
    FOREIGN KEY (leave_type_id, company_id) REFERENCES public.leave_types(id, company_id) ON DELETE CASCADE,
  CONSTRAINT fk_lbt_request_company
    FOREIGN KEY (leave_request_id, company_id) REFERENCES public.leave_requests(id, company_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.hr_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- 4. Triggers: Session Non-Overlap, Minutes Calculation & Overlapping Leave Check
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_attendance_session_bounds()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_overlap boolean;
BEGIN
  IF NEW.check_out IS NOT NULL AND NEW.check_out <= NEW.check_in THEN
    RAISE EXCEPTION 'Session checkout (%) must be strictly after check-in (%)',
      NEW.check_out, NEW.check_in
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.check_out IS NOT NULL THEN
    NEW.total_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NEW.check_out - NEW.check_in)) / 60)::integer);
  ELSE
    NEW.total_minutes := 0;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.attendance_sessions s
    WHERE s.attendance_id = NEW.attendance_id
      AND s.company_id = NEW.company_id
      AND s.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND tstzrange(s.check_in, COALESCE(s.check_out, 'infinity'::timestamptz), '[)')
          && tstzrange(NEW.check_in, COALESCE(NEW.check_out, 'infinity'::timestamptz), '[)')
  ) INTO v_overlap;

  IF v_overlap THEN
    RAISE EXCEPTION 'Overlapping or active open attendance session exists for this day'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.recalculate_attendance_from_sessions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_att_id uuid := COALESCE(NEW.attendance_id, OLD.attendance_id);
  v_cid uuid := COALESCE(NEW.company_id, OLD.company_id);
  v_att public.attendance_records%ROWTYPE;
  v_first_in timestamptz;
  v_last_out timestamptz;
  v_sum_mins integer;
  v_open_count integer;
  v_sched public.employee_work_schedules%ROWTYPE;
  v_wday public.company_working_days%ROWTYPE;
  v_exp_start time := '09:00:00';
  v_exp_end time := '18:00:00';
  v_exp_mins integer := 480;
  v_grace integer := 15;
  v_ot_enabled boolean := false;
  v_ot_thresh integer := 480;
  v_dow integer;
  v_late boolean := false;
  v_early boolean := false;
  v_ot_mins integer := 0;
BEGIN
  SELECT * INTO v_att FROM public.attendance_records WHERE id = v_att_id AND company_id = v_cid;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT
    MIN(s.check_in),
    MAX(s.check_out),
    COALESCE(SUM(s.total_minutes), 0),
    COUNT(*) FILTER (WHERE s.check_out IS NULL)
  INTO v_first_in, v_last_out, v_sum_mins, v_open_count
  FROM public.attendance_sessions s
  WHERE s.attendance_id = v_att_id AND s.company_id = v_cid;

  v_dow := EXTRACT(DOW FROM v_att.attendance_date)::integer;
  SELECT * INTO v_wday FROM public.company_working_days
  WHERE company_id = v_cid AND day_of_week = v_dow;

  IF FOUND THEN
    v_exp_start := v_wday.default_start_time;
    v_exp_end := v_wday.default_end_time;
    v_exp_mins := v_wday.expected_minutes;
    v_grace := v_wday.grace_minutes;
    v_ot_enabled := v_wday.overtime_enabled;
    v_ot_thresh := v_wday.overtime_threshold_minutes;
  END IF;

  SELECT * INTO v_sched FROM public.employee_work_schedules
  WHERE company_id = v_cid AND membership_id = v_att.membership_id
    AND effective_from <= v_att.attendance_date
    AND (effective_to IS NULL OR effective_to >= v_att.attendance_date)
  ORDER BY effective_from DESC LIMIT 1;

  IF FOUND THEN
    v_exp_start := v_sched.start_time;
    v_exp_end := v_sched.end_time;
    v_exp_mins := v_sched.expected_daily_minutes;
    v_ot_enabled := v_ot_enabled OR v_sched.overtime_eligible;
  END IF;

  IF v_first_in IS NOT NULL THEN
    v_late := (v_first_in AT TIME ZONE 'UTC')::time > (v_exp_start + make_interval(mins => v_grace));
  END IF;

  IF v_open_count = 0 AND v_last_out IS NOT NULL THEN
    v_early := (v_last_out AT TIME ZONE 'UTC')::time < v_exp_end AND v_sum_mins < v_exp_mins;
  END IF;

  IF v_ot_enabled AND v_sum_mins > v_ot_thresh THEN
    v_ot_mins := v_sum_mins - v_ot_thresh;
  END IF;

  UPDATE public.attendance_records
  SET check_in = v_first_in,
      check_out = CASE WHEN v_open_count > 0 THEN NULL ELSE v_last_out END,
      total_working_minutes = COALESCE(v_sum_mins, 0),
      overtime_minutes = v_ot_mins,
      is_late_arrival = v_late,
      is_early_departure = v_early,
      has_missing_checkout = (v_open_count > 0),
      updated_at = timezone('utc', now())
  WHERE id = v_att_id AND company_id = v_cid;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_overlapping_leave_requests()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_overlap boolean;
BEGIN
  IF NEW.status NOT IN ('Pending', 'Approved') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.leave_requests lr
    WHERE lr.company_id = NEW.company_id
      AND lr.membership_id = NEW.membership_id
      AND lr.status = 'Approved'
      AND lr.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND daterange(lr.start_date, lr.end_date, '[]') && daterange(NEW.start_date, NEW.end_date, '[]')
  ) INTO v_overlap;

  IF v_overlap THEN
    RAISE EXCEPTION 'Leave dates (% to %) overlap an existing approved leave request',
      NEW.start_date, NEW.end_date
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_att_sessions_bounds ON public.attendance_sessions;
CREATE TRIGGER trg_att_sessions_bounds
  BEFORE INSERT OR UPDATE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.validate_attendance_session_bounds();

DROP TRIGGER IF EXISTS trg_att_sessions_recalc ON public.attendance_sessions;
CREATE TRIGGER trg_att_sessions_recalc
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_attendance_from_sessions();

DROP TRIGGER IF EXISTS trg_leave_requests_no_overlap ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_no_overlap
  BEFORE INSERT OR UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_overlapping_leave_requests();

DROP TRIGGER IF EXISTS trg_att_records_updated_at ON public.attendance_records;
CREATE TRIGGER trg_att_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_leave_requests_updated_at ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_updated_at
  BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Transactional RPCs (Clock In/Out, Regularization, Working Days, Leave Approval)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clock_in_attendance(
  target_company_id uuid,
  target_membership_id uuid,
  clock_time timestamptz DEFAULT timezone('utc', now()),
  in_entry_method text DEFAULT 'Web Clock'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_mem_uid uuid;
  v_att_date date := (clock_time AT TIME ZONE 'UTC')::date;
  v_att_id uuid;
  v_sess_id uuid;
BEGIN
  SELECT cm.user_id INTO v_mem_uid
  FROM public.company_memberships cm
  WHERE cm.id = target_membership_id AND cm.company_id = target_company_id AND cm.status = 'active';

  IF v_mem_uid IS NULL THEN
    RAISE EXCEPTION 'Active company membership required';
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR (v_mem_uid = auth.uid() AND public.has_company_permission(target_company_id, 'hr', 'attendance', 'Create'))
    OR public.has_company_permission(target_company_id, 'hr', 'attendance', 'Edit')
  ) THEN
    RAISE EXCEPTION 'Unauthorized clock-in attempt' USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.attendance_records (company_id, membership_id, attendance_date, status, entry_method)
  VALUES (target_company_id, target_membership_id, v_att_date, 'Present', COALESCE(in_entry_method, 'Web Clock'))
  ON CONFLICT (membership_id, attendance_date) DO UPDATE
    SET updated_at = timezone('utc', now())
  RETURNING id INTO v_att_id;

  INSERT INTO public.attendance_sessions (company_id, attendance_id, check_in)
  VALUES (target_company_id, v_att_id, clock_time)
  RETURNING id INTO v_sess_id;

  RETURN v_sess_id;
END;
$$;

REVOKE ALL ON FUNCTION public.clock_in_attendance(uuid, uuid, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clock_in_attendance(uuid, uuid, timestamptz, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.clock_out_attendance(
  target_company_id uuid,
  target_membership_id uuid,
  clock_time timestamptz DEFAULT timezone('utc', now())
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_mem_uid uuid;
  v_att_date date := (clock_time AT TIME ZONE 'UTC')::date;
  v_sess_id uuid;
BEGIN
  SELECT cm.user_id INTO v_mem_uid
  FROM public.company_memberships cm
  WHERE cm.id = target_membership_id AND cm.company_id = target_company_id AND cm.status = 'active';

  IF NOT (
    public.is_platform_admin()
    OR (v_mem_uid = auth.uid() AND public.has_company_permission(target_company_id, 'hr', 'attendance', 'Create'))
    OR public.has_company_permission(target_company_id, 'hr', 'attendance', 'Edit')
  ) THEN
    RAISE EXCEPTION 'Unauthorized clock-out attempt' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT s.id INTO v_sess_id
  FROM public.attendance_sessions s
  JOIN public.attendance_records ar ON ar.id = s.attendance_id AND ar.company_id = s.company_id
  WHERE ar.company_id = target_company_id
    AND ar.membership_id = target_membership_id
    AND ar.attendance_date <= v_att_date
    AND s.check_out IS NULL
  ORDER BY s.check_in DESC
  LIMIT 1;

  IF v_sess_id IS NULL THEN
    RAISE EXCEPTION 'No active open check-in session found to check out';
  END IF;

  UPDATE public.attendance_sessions
  SET check_out = clock_time
  WHERE id = v_sess_id AND company_id = target_company_id;

  RETURN v_sess_id;
END;
$$;

REVOKE ALL ON FUNCTION public.clock_out_attendance(uuid, uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clock_out_attendance(uuid, uuid, timestamptz) TO authenticated;

-- Regularization approval writing immutable attendance_edits + audit log
CREATE OR REPLACE FUNCTION public.review_attendance_regularization(
  target_company_id uuid,
  target_request_id uuid,
  decision_status text,
  review_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_req public.attendance_regularization_requests%ROWTYPE;
  v_mem_uid uuid;
  v_att public.attendance_records%ROWTYPE;
  v_old_json jsonb := '{}'::jsonb;
  v_new_json jsonb;
  v_att_id uuid;
BEGIN
  IF decision_status NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid regularization decision: %', decision_status;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'hr', 'attendance', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to approve attendance corrections'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_req
  FROM public.attendance_regularization_requests
  WHERE id = target_request_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Regularization request not found'; END IF;

  SELECT cm.user_id INTO v_mem_uid FROM public.company_memberships cm WHERE cm.id = v_req.membership_id;
  IF NOT public.is_platform_admin() AND v_mem_uid = auth.uid() THEN
    RAISE EXCEPTION 'Employees cannot approve their own attendance corrections'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.attendance_regularization_requests
  SET status = decision_status, reviewed_by = auth.uid(), reviewed_at = timezone('utc', now())
  WHERE id = target_request_id AND company_id = target_company_id;

  IF decision_status = 'Approved' THEN
    SELECT * INTO v_att FROM public.attendance_records
    WHERE membership_id = v_req.membership_id AND attendance_date = v_req.attendance_date AND company_id = target_company_id;

    IF FOUND THEN
      v_old_json := to_jsonb(v_att);
      v_att_id := v_att.id;
      DELETE FROM public.attendance_sessions WHERE attendance_id = v_att_id AND company_id = target_company_id;
      UPDATE public.attendance_records SET status = 'Present', entry_method = 'Regularized' WHERE id = v_att_id;
    ELSE
      INSERT INTO public.attendance_records (company_id, membership_id, attendance_date, status, entry_method)
      VALUES (target_company_id, v_req.membership_id, v_req.attendance_date, 'Present', 'Regularized')
      RETURNING id INTO v_att_id;
    END IF;

    INSERT INTO public.attendance_sessions (company_id, attendance_id, check_in, check_out)
    VALUES (target_company_id, v_att_id, v_req.requested_check_in, v_req.requested_check_out);

    SELECT to_jsonb(ar) INTO v_new_json FROM public.attendance_records ar WHERE ar.id = v_att_id;

    INSERT INTO public.attendance_edits (company_id, attendance_id, old_values, new_values, reason, updated_by)
    VALUES (
      target_company_id, v_att_id, v_old_json, v_new_json,
      COALESCE(NULLIF(trim(review_notes), ''), v_req.reason), auth.uid()
    );
  END IF;

  INSERT INTO public.hr_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'regularization', target_request_id, 'regularization_' || lower(decision_status), auth.uid(), jsonb_build_object('notes', review_notes));
END;
$$;

REVOKE ALL ON FUNCTION public.review_attendance_regularization(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_attendance_regularization(uuid, uuid, text, text) TO authenticated;

-- Leave Days Calculation excluding Holidays & Weekly Offs
CREATE OR REPLACE FUNCTION public.calculate_leave_working_days(
  target_company_id uuid,
  target_membership_id uuid,
  in_start_date date,
  in_end_date date,
  in_is_half_day boolean DEFAULT false
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_curr date;
  v_dow integer;
  v_is_holiday boolean;
  v_is_workday boolean;
  v_sched_offs integer[];
  v_days numeric := 0;
BEGIN
  IF in_end_date < in_start_date THEN
    RAISE EXCEPTION 'Leave end date must be on or after start date';
  END IF;

  SELECT ews.weekly_off_days INTO v_sched_offs
  FROM public.employee_work_schedules ews
  WHERE ews.company_id = target_company_id
    AND ews.membership_id = target_membership_id
    AND ews.effective_from <= in_start_date
    AND (ews.effective_to IS NULL OR ews.effective_to >= in_start_date)
  ORDER BY ews.effective_from DESC LIMIT 1;

  v_curr := in_start_date;
  WHILE v_curr <= in_end_date LOOP
    v_dow := EXTRACT(DOW FROM v_curr)::integer;

    SELECT EXISTS (
      SELECT 1 FROM public.company_holidays ch
      WHERE ch.company_id = target_company_id AND ch.holiday_date = v_curr AND ch.is_optional = false
    ) INTO v_is_holiday;

    IF NOT v_is_holiday THEN
      IF v_sched_offs IS NOT NULL THEN
        v_is_workday := NOT (v_dow = ANY(v_sched_offs));
      ELSE
        SELECT COALESCE(cwd.is_working_day, v_dow BETWEEN 1 AND 5) INTO v_is_workday
        FROM public.company_working_days cwd
        WHERE cwd.company_id = target_company_id AND cwd.day_of_week = v_dow;
        IF v_is_workday IS NULL THEN
          v_is_workday := (v_dow BETWEEN 1 AND 5);
        END IF;
      END IF;

      IF v_is_workday THEN
        v_days := v_days + 1;
      END IF;
    END IF;

    v_curr := v_curr + 1;
  END LOOP;

  IF in_is_half_day THEN
    IF in_start_date <> in_end_date OR v_days < 1 THEN
      RAISE EXCEPTION 'Half-day leave must be applied on a single working day';
    END IF;
    RETURN 0.5;
  END IF;

  RETURN v_days;
END;
$$;

REVOKE ALL ON FUNCTION public.calculate_leave_working_days(uuid, uuid, date, date, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calculate_leave_working_days(uuid, uuid, date, date, boolean) TO authenticated;

-- Leave Approval RPC: balance check + ledger deduction + attendance day marking
CREATE OR REPLACE FUNCTION public.review_leave_request(
  target_company_id uuid,
  target_request_id uuid,
  decision_status text,
  decision_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_req public.leave_requests%ROWTYPE;
  v_lt public.leave_types%ROWTYPE;
  v_bal public.leave_balances%ROWTYPE;
  v_mem_uid uuid;
  v_year integer;
  v_curr date;
  v_days numeric;
BEGIN
  IF decision_status NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid leave decision: %', decision_status;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'hr', 'attendance', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to review leave requests'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_req FROM public.leave_requests
  WHERE id = target_request_id AND company_id = target_company_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Leave request not found'; END IF;
  IF v_req.status <> 'Pending' THEN
    RAISE EXCEPTION 'Only Pending leave requests may be reviewed';
  END IF;

  SELECT cm.user_id INTO v_mem_uid FROM public.company_memberships cm WHERE cm.id = v_req.membership_id;
  IF NOT public.is_platform_admin() AND v_mem_uid = auth.uid() THEN
    RAISE EXCEPTION 'Employees cannot approve their own leave requests'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF decision_status = 'Rejected' THEN
    UPDATE public.leave_requests
    SET status = 'Rejected', approved_by = auth.uid(), approval_notes = COALESCE(decision_notes, '')
    WHERE id = target_request_id AND company_id = target_company_id;
    RETURN;
  END IF;

  SELECT * INTO v_lt FROM public.leave_types WHERE id = v_req.leave_type_id AND company_id = target_company_id;
  v_year := EXTRACT(YEAR FROM v_req.start_date)::integer;

  -- Re-check balance for paid/limited leave types
  IF v_lt.is_paid THEN
    SELECT * INTO v_bal FROM public.leave_balances
    WHERE company_id = target_company_id
      AND membership_id = v_req.membership_id
      AND leave_type_id = v_req.leave_type_id
      AND year = v_year
    FOR UPDATE;

    IF NOT FOUND OR v_bal.remaining_days < v_req.total_days THEN
      RAISE EXCEPTION 'Insufficient % balance (requested % days)', v_lt.name, v_req.total_days
        USING ERRCODE = 'check_violation';
    END IF;

    UPDATE public.leave_balances
    SET used_days = used_days + v_req.total_days,
        remaining_days = remaining_days - v_req.total_days,
        updated_at = timezone('utc', now())
    WHERE id = v_bal.id;
  END IF;

  UPDATE public.leave_requests
  SET status = 'Approved', approved_by = auth.uid(), approval_notes = COALESCE(decision_notes, '')
  WHERE id = target_request_id AND company_id = target_company_id;

  INSERT INTO public.leave_balance_transactions (
    company_id, membership_id, leave_type_id, leave_request_id, year,
    transaction_type, days, reason, created_by
  )
  VALUES (
    target_company_id, v_req.membership_id, v_req.leave_type_id, v_req.id, v_year,
    'Usage', -1 * v_req.total_days, 'Approved leave: ' || v_req.reason, auth.uid()
  );

  -- Mark attendance_records on covered working dates as Leave / Half Day
  v_curr := v_req.start_date;
  WHILE v_curr <= v_req.end_date LOOP
    v_days := public.calculate_leave_working_days(target_company_id, v_req.membership_id, v_curr, v_curr, v_req.is_half_day);
    IF v_days > 0 THEN
      INSERT INTO public.attendance_records (company_id, membership_id, attendance_date, status, entry_method)
      VALUES (
        target_company_id, v_req.membership_id, v_curr,
        CASE WHEN v_req.is_half_day THEN 'Half Day' ELSE 'Leave' END,
        'System'
      )
      ON CONFLICT (membership_id, attendance_date) DO UPDATE
        SET status = CASE WHEN v_req.is_half_day THEN 'Half Day' ELSE 'Leave' END,
            updated_at = timezone('utc', now());
    END IF;
    v_curr := v_curr + 1;
  END LOOP;

  INSERT INTO public.hr_audit_logs (company_id, entity_type, entity_id, action, actor_id, metadata)
  VALUES (target_company_id, 'leave_request', target_request_id, 'leave_approved', auth.uid(), jsonb_build_object('days', v_req.total_days));
END;
$$;

REVOKE ALL ON FUNCTION public.review_leave_request(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_leave_request(uuid, uuid, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) on All 14 HR Tables
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.company_working_days, public.company_holidays, public.employee_work_schedules,
  public.attendance_records, public.attendance_sessions, public.attendance_edits,
  public.attendance_regularization_requests, public.leave_policies, public.leave_types,
  public.leave_policy_assignments, public.leave_requests, public.leave_balances,
  public.leave_balance_transactions, public.hr_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_working_days, public.company_holidays,
  public.employee_work_schedules, public.leave_policies, public.leave_types,
  public.leave_policy_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_records, public.attendance_sessions,
  public.attendance_regularization_requests, public.leave_requests, public.leave_balances TO authenticated;
GRANT SELECT, INSERT ON public.attendance_edits, public.leave_balance_transactions TO authenticated;
GRANT SELECT ON public.hr_audit_logs TO authenticated;

ALTER TABLE public.company_working_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_work_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_regularization_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_policy_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_audit_logs ENABLE ROW LEVEL SECURITY;

-- Company Calendar & Leave Configuration RLS
DO $$
DECLARE
  v_cfg text;
BEGIN
  FOREACH v_cfg IN ARRAY ARRAY['company_working_days', 'company_holidays', 'leave_policies', 'leave_types'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_select') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, ''hr'')))',
        v_cfg || '_select', v_cfg
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_manage') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''hr'', ''settings'', ''Manage'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''hr'', ''settings'', ''Manage''))',
        v_cfg || '_manage', v_cfg
      );
    END IF;
  END LOOP;
END $$;

-- Employee-owned HR tables (Own for employees; Team/Approve for managers; Manage for HR Admins)
DO $$
DECLARE
  v_own text;
BEGIN
  FOREACH v_own IN ARRAY ARRAY[
    'employee_work_schedules', 'attendance_records',
    'attendance_regularization_requests', 'leave_policy_assignments',
    'leave_requests', 'leave_balances', 'leave_balance_transactions'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_own AND policyname=v_own || '_select_scoped') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
          public.is_platform_admin()
          OR public.has_company_permission(company_id, ''hr'', ''attendance'', ''Approve'')
          OR public.has_company_permission(company_id, ''hr'', ''settings'', ''Manage'')
          OR (
            public.has_company_permission(company_id, ''hr'', ''attendance'', ''View'')
            AND EXISTS (
              SELECT 1 FROM public.company_memberships cm
              WHERE cm.id = %I.membership_id AND cm.company_id = %I.company_id
                AND cm.user_id = auth.uid() AND cm.status = ''active''
            )
          )
        )',
        v_own || '_select_scoped', v_own, v_own, v_own
      );
    END IF;
  END LOOP;
END $$;

-- Employee insert policies for regularization & leave requests (strictly own membership!)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attendance_regularization_requests' AND policyname='reg_req_insert_own') THEN
    CREATE POLICY reg_req_insert_own ON public.attendance_regularization_requests FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR (
          public.has_company_permission(company_id, 'hr', 'attendance', 'Create')
          AND EXISTS (
            SELECT 1 FROM public.company_memberships cm
            WHERE cm.id = membership_id AND cm.company_id = attendance_regularization_requests.company_id
              AND cm.user_id = auth.uid() AND cm.status = 'active'
          )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leave_requests' AND policyname='leave_req_insert_own') THEN
    CREATE POLICY leave_req_insert_own ON public.leave_requests FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR (
          public.has_company_permission(company_id, 'hr', 'attendance', 'Create')
          AND EXISTS (
            SELECT 1 FROM public.company_memberships cm
            WHERE cm.id = membership_id AND cm.company_id = leave_requests.company_id
              AND cm.user_id = auth.uid() AND cm.status = 'active'
          )
        )
      );
  END IF;

  -- Direct UPDATE on attendance_records blocked for ordinary employees (must use clock_in/out or regularization!)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attendance_records' AND policyname='att_records_admin_edit') THEN
    CREATE POLICY att_records_admin_edit ON public.attendance_records FOR UPDATE TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'hr', 'attendance', 'Edit'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'hr', 'attendance', 'Edit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attendance_sessions' AND policyname='att_sessions_select_scoped') THEN
    CREATE POLICY att_sessions_select_scoped ON public.attendance_sessions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'hr', 'attendance', 'Approve')
        OR EXISTS (
          SELECT 1 FROM public.attendance_records ar
          JOIN public.company_memberships cm ON cm.id = ar.membership_id AND cm.company_id = ar.company_id
          WHERE ar.id = attendance_sessions.attendance_id
            AND ar.company_id = attendance_sessions.company_id
            AND cm.user_id = auth.uid()
            AND cm.status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attendance_edits' AND policyname='att_edits_select') THEN
    CREATE POLICY att_edits_select ON public.attendance_edits FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'hr', 'attendance', 'Approve')
        OR EXISTS (
          SELECT 1 FROM public.attendance_records ar
          JOIN public.company_memberships cm ON cm.id = ar.membership_id AND cm.company_id = ar.company_id
          WHERE ar.id = attendance_edits.attendance_id
            AND ar.company_id = attendance_edits.company_id
            AND cm.user_id = auth.uid()
            AND cm.status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hr_audit_logs' AND policyname='hr_audit_select') THEN
    CREATE POLICY hr_audit_select ON public.hr_audit_logs FOR SELECT TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'hr', 'settings', 'Manage'));
  END IF;
END $$;

COMMIT;
