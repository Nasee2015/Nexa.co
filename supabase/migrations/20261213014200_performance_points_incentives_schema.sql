-- =============================================================================
-- Migration: 20261213014200_performance_points_incentives_schema.sql
-- Purpose:   Step 15.14 - Employee Performance, Points, Commission & Bonus
--            - Creates point_rules, point_transactions, performance_snapshots,
--              leaderboard_configs, commission_rules, commission_records,
--              bonus_rules, bonus_records, incentive_approvals,
--              performance_audit_logs
--            - Prevents duplicate task point credits via partial unique keys
--            - Separates Pending vs Approved points; enforces reversal ledger
--            - Separates monetary incentives from points & guards Paid status
--            - Prevents self-approval of points, commissions, and bonuses
--            - Enforces RLS with company isolation & scoped RBAC
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Point Rules (Configurable per company)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.point_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  service_id uuid,
  task_type text NOT NULL CHECK (char_length(trim(task_type)) > 0),
  base_points numeric(10, 2) NOT NULL CHECK (base_points >= 0),
  late_penalty_enabled boolean NOT NULL DEFAULT false,
  late_penalty_percentage numeric(5, 2) NOT NULL DEFAULT 0 CHECK (
    late_penalty_percentage >= 0 AND late_penalty_percentage <= 100
  ),
  revision_penalty_enabled boolean NOT NULL DEFAULT false,
  revision_penalty_points numeric(10, 2) NOT NULL DEFAULT 0 CHECK (
    revision_penalty_points >= 0
  ),
  approval_required boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_point_rules_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_point_rules_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_rules_company_type_service
  ON public.point_rules (company_id, lower(task_type), COALESCE(service_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- -----------------------------------------------------------------------------
-- 2. Point Transactions (Immutable history with Reversal & Idempotency)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.point_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  task_id uuid,
  point_rule_id uuid,
  reversed_transaction_id uuid,
  idempotency_key text,
  transaction_type text NOT NULL CHECK (
    transaction_type IN ('Earned', 'Deduction', 'Adjustment', 'Bonus Points', 'Reversal')
  ),
  points numeric(10, 2) NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Approved', 'Rejected', 'Reversed')
  ),
  reason text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  approved_at timestamptz,
  CONSTRAINT fk_point_tx_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_point_tx_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_point_tx_rule_company
    FOREIGN KEY (point_rule_id, company_id) REFERENCES public.point_rules(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_point_tx_id_company UNIQUE (id, company_id)
);

ALTER TABLE public.point_transactions
  DROP CONSTRAINT IF EXISTS fk_point_tx_reversed_company,
  ADD CONSTRAINT fk_point_tx_reversed_company
    FOREIGN KEY (reversed_transaction_id, company_id) REFERENCES public.point_transactions(id, company_id) ON DELETE RESTRICT;

-- Prevent duplicate credit for same idempotency key or same task+member active credit
CREATE UNIQUE INDEX IF NOT EXISTS uq_point_tx_company_idempotency
  ON public.point_transactions (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_tx_task_member_earned
  ON public.point_transactions (company_id, task_id, membership_id)
  WHERE task_id IS NOT NULL AND transaction_type = 'Earned' AND status IN ('Pending', 'Approved');

CREATE INDEX IF NOT EXISTS idx_point_tx_company_member_status
  ON public.point_transactions (company_id, membership_id, status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Performance Snapshots & Leaderboard Config (Reporting only; Attendance excluded)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.performance_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  period_type text NOT NULL CHECK (period_type IN ('Daily', 'Weekly', 'Monthly', 'Quarterly')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  total_points numeric(12, 2) NOT NULL DEFAULT 0,
  tasks_assigned integer NOT NULL DEFAULT 0 CHECK (tasks_assigned >= 0),
  tasks_completed integer NOT NULL DEFAULT 0 CHECK (tasks_completed >= 0),
  completion_rate numeric(5, 2) NOT NULL DEFAULT 0 CHECK (completion_rate >= 0 AND completion_rate <= 100),
  on_time_tasks integer NOT NULL DEFAULT 0 CHECK (on_time_tasks >= 0),
  deadline_performance numeric(5, 2) NOT NULL DEFAULT 0 CHECK (deadline_performance >= 0 AND deadline_performance <= 100),
  revision_rate numeric(5, 2) NOT NULL DEFAULT 0 CHECK (revision_rate >= 0 AND revision_rate <= 100),
  productivity_score numeric(6, 2) NOT NULL DEFAULT 0,
  quality_rating numeric(4, 2) NOT NULL DEFAULT 0 CHECK (quality_rating >= 0 AND quality_rating <= 5),
  calculated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_perf_snap_dates CHECK (period_end >= period_start),
  CONSTRAINT fk_perf_snap_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_perf_snap_period UNIQUE (company_id, membership_id, period_type, period_start, period_end)
);

CREATE TABLE IF NOT EXISTS public.leaderboard_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  points_weight numeric(5, 2) NOT NULL DEFAULT 1.0 CHECK (points_weight >= 0),
  completion_weight numeric(5, 2) NOT NULL DEFAULT 0.5 CHECK (completion_weight >= 0),
  on_time_weight numeric(5, 2) NOT NULL DEFAULT 0.5 CHECK (on_time_weight >= 0),
  quality_weight numeric(5, 2) NOT NULL DEFAULT 10.0 CHECK (quality_weight >= 0),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- 4. Commission Rules & Commission Records (Monetary, Payroll-Ready)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  service_id uuid,
  rule_type text NOT NULL CHECK (
    rule_type IN ('Fixed', 'Percentage', 'Task-Based', 'Project-Based', 'Custom')
  ),
  rate_value numeric(12, 4) NOT NULL CHECK (rate_value >= 0),
  base_amount_source text NOT NULL DEFAULT 'AgreedPrice' CHECK (
    base_amount_source IN ('AgreedPrice', 'ProjectBudget', 'TaskFlat', 'Custom')
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_comm_rules_service_company
    FOREIGN KEY (service_id, company_id) REFERENCES public.services(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_comm_rules_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_comm_rules_company_name
  ON public.commission_rules (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.commission_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  rule_id uuid,
  project_id uuid,
  task_id uuid,
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'USD',
  calculation_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key text,
  status text NOT NULL DEFAULT 'Pending Approval' CHECK (
    status IN ('Proposed', 'Pending Approval', 'Approved', 'Rejected', 'Linked to Payroll', 'Paid', 'Reversed')
  ),
  proposed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  payroll_run_id uuid, -- Reserved FK for upcoming Payroll module
  payment_reference_id uuid, -- Required before status may transition to Paid
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_comm_paid_requires_ref CHECK (status <> 'Paid' OR payment_reference_id IS NOT NULL),
  CONSTRAINT fk_comm_rec_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_comm_rec_rule_company
    FOREIGN KEY (rule_id, company_id) REFERENCES public.commission_rules(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_comm_rec_project_company
    FOREIGN KEY (project_id, company_id) REFERENCES public.projects(id, company_id) ON DELETE SET NULL,
  CONSTRAINT fk_comm_rec_task_company
    FOREIGN KEY (task_id, company_id) REFERENCES public.tasks(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_comm_rec_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_commissions_company_idempotency
  ON public.commission_records (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comm_rec_company_member
  ON public.commission_records (company_id, membership_id, status);

-- -----------------------------------------------------------------------------
-- 5. Bonus Rules & Bonus Records (Monetary, Payroll-Ready)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bonus_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  bonus_type text NOT NULL CHECK (
    bonus_type IN ('Performance', 'Monthly', 'Target Achievement', 'Special')
  ),
  default_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (default_amount >= 0),
  target_threshold numeric(12, 2),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_bonus_rules_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bonus_rules_company_name
  ON public.bonus_rules (company_id, lower(name));

CREATE TABLE IF NOT EXISTS public.bonus_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  rule_id uuid,
  bonus_type text NOT NULL CHECK (
    bonus_type IN ('Performance', 'Monthly', 'Target Achievement', 'Special')
  ),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'USD',
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  period_month date,
  idempotency_key text,
  status text NOT NULL DEFAULT 'Pending Approval' CHECK (
    status IN ('Proposed', 'Pending Approval', 'Approved', 'Rejected', 'Linked to Payroll', 'Paid', 'Reversed')
  ),
  proposed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  payroll_run_id uuid, -- Reserved FK for upcoming Payroll module
  payment_reference_id uuid, -- Required before status may transition to Paid
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_bonus_paid_requires_ref CHECK (status <> 'Paid' OR payment_reference_id IS NOT NULL),
  CONSTRAINT fk_bonus_rec_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_bonus_rec_rule_company
    FOREIGN KEY (rule_id, company_id) REFERENCES public.bonus_rules(id, company_id) ON DELETE SET NULL,
  CONSTRAINT uq_bonus_rec_id_company UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bonuses_company_idempotency
  ON public.bonus_records (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bonus_rec_company_member
  ON public.bonus_records (company_id, membership_id, status);

-- -----------------------------------------------------------------------------
-- 6. Incentive Approvals & Performance Audit Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.incentive_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('PointTransaction', 'Commission', 'Bonus')),
  entity_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  proposed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL DEFAULT 'Pending' CHECK (decision IN ('Pending', 'Approved', 'Rejected')),
  comments text NOT NULL DEFAULT '',
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_inc_apr_membership_company
    FOREIGN KEY (membership_id, company_id) REFERENCES public.company_memberships(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT uq_incentive_approval_entity UNIQUE (entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS public.performance_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_perf_audit_company
  ON public.performance_audit_logs (company_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. Integrity Triggers (Immutability & Payroll Unpaid Guard)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_approved_point_tx_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'Approved' AND (
    NEW.points IS DISTINCT FROM OLD.points
    OR NEW.transaction_type IS DISTINCT FROM OLD.transaction_type
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
  ) THEN
    RAISE EXCEPTION 'Approved point transactions are immutable; issue a Reversal transaction instead'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_incentive_payment_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'Paid' AND (
    NEW.payment_reference_id IS NULL
    OR OLD.status NOT IN ('Approved', 'Linked to Payroll', 'Paid')
  ) THEN
    RAISE EXCEPTION 'Incentives cannot be marked Paid without prior approval and an actual payment_reference_id'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_point_rules_updated_at ON public.point_rules;
CREATE TRIGGER trg_point_rules_updated_at
  BEFORE UPDATE ON public.point_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_point_tx_immutable ON public.point_transactions;
CREATE TRIGGER trg_point_tx_immutable
  BEFORE UPDATE ON public.point_transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_approved_point_tx_mutation();

DROP TRIGGER IF EXISTS trg_comm_rules_updated_at ON public.commission_rules;
CREATE TRIGGER trg_comm_rules_updated_at
  BEFORE UPDATE ON public.commission_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_comm_records_updated_at ON public.commission_records;
CREATE TRIGGER trg_comm_records_updated_at
  BEFORE UPDATE ON public.commission_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_comm_records_pay_guard ON public.commission_records;
CREATE TRIGGER trg_comm_records_pay_guard
  BEFORE INSERT OR UPDATE ON public.commission_records
  FOR EACH ROW EXECUTE FUNCTION public.enforce_incentive_payment_guard();

DROP TRIGGER IF EXISTS trg_bonus_rules_updated_at ON public.bonus_rules;
CREATE TRIGGER trg_bonus_rules_updated_at
  BEFORE UPDATE ON public.bonus_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bonus_records_updated_at ON public.bonus_records;
CREATE TRIGGER trg_bonus_records_updated_at
  BEFORE UPDATE ON public.bonus_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bonus_records_pay_guard ON public.bonus_records;
CREATE TRIGGER trg_bonus_records_pay_guard
  BEFORE INSERT OR UPDATE ON public.bonus_records
  FOR EACH ROW EXECUTE FUNCTION public.enforce_incentive_payment_guard();

-- -----------------------------------------------------------------------------
-- 8. Core Functions: Point Credit, Reversal, Incentive Approval, Leaderboard
-- -----------------------------------------------------------------------------

-- Credit task points safely with idempotency + late/revision penalties + optional approval
CREATE OR REPLACE FUNCTION public.credit_task_points(
  target_company_id uuid,
  target_membership_id uuid,
  target_task_id uuid,
  target_rule_id uuid DEFAULT NULL,
  override_reason text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_rule public.point_rules%ROWTYPE;
  v_rev_count integer := 0;
  v_is_late boolean := false;
  v_points numeric(10, 2);
  v_status text;
  v_tx_id uuid;
  v_idem text;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'performance', 'points', 'Create')
    OR public.has_company_permission(target_company_id, 'tasks', 'submissions', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to credit task points'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_task
  FROM public.tasks t
  WHERE t.id = target_task_id AND t.company_id = target_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found in company %', target_company_id;
  END IF;

  IF target_rule_id IS NOT NULL THEN
    SELECT * INTO v_rule
    FROM public.point_rules pr
    WHERE pr.id = target_rule_id AND pr.company_id = target_company_id AND pr.is_active = true;
  ELSE
    SELECT * INTO v_rule
    FROM public.point_rules pr
    WHERE pr.company_id = target_company_id
      AND pr.is_active = true
      AND lower(pr.task_type) = lower(v_task.task_type)
    ORDER BY pr.created_at ASC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active matching point rule found for task type %', v_task.task_type;
  END IF;

  v_points := v_rule.base_points;

  -- Check late penalty
  IF v_rule.late_penalty_enabled AND v_task.deadline IS NOT NULL AND COALESCE(v_task.completed_at, timezone('utc', now())) > v_task.deadline THEN
    v_is_late := true;
    v_points := v_points - ROUND(v_points * (v_rule.late_penalty_percentage / 100.0), 2);
  END IF;

  -- Check revision penalty
  IF v_rule.revision_penalty_enabled THEN
    SELECT count(*) INTO v_rev_count
    FROM public.task_revisions tr
    WHERE tr.company_id = target_company_id AND tr.task_id = target_task_id;
    IF v_rev_count > 0 THEN
      v_points := GREATEST(0, v_points - (v_rev_count * v_rule.revision_penalty_points));
    END IF;
  END IF;

  v_status := CASE WHEN v_rule.approval_required THEN 'Pending' ELSE 'Approved' END;
  v_idem := 'task:' || target_task_id::text || ':member:' || target_membership_id::text;

  INSERT INTO public.point_transactions (
    company_id, membership_id, task_id, point_rule_id, idempotency_key,
    transaction_type, points, status, reason, created_by, approved_by, approved_at
  )
  VALUES (
    target_company_id,
    target_membership_id,
    target_task_id,
    v_rule.id,
    v_idem,
    'Earned',
    v_points,
    v_status,
    COALESCE(NULLIF(trim(override_reason), ''), 'Task points credited for ' || v_task.title || CASE WHEN v_is_late THEN ' (late penalty applied)' ELSE '' END),
    auth.uid(),
    CASE WHEN v_status = 'Approved' THEN auth.uid() ELSE NULL END,
    CASE WHEN v_status = 'Approved' THEN timezone('utc', now()) ELSE NULL END
  )
  RETURNING id INTO v_tx_id;

  IF v_status = 'Pending' THEN
    INSERT INTO public.incentive_approvals (
      company_id, entity_type, entity_id, membership_id, proposed_by, decision
    )
    VALUES (
      target_company_id, 'PointTransaction', v_tx_id, target_membership_id, auth.uid(), 'Pending'
    );
  END IF;

  INSERT INTO public.performance_audit_logs (
    company_id, entity_type, entity_id, action, actor_id, metadata
  )
  VALUES (
    target_company_id, 'PointTransaction', v_tx_id, 'point_credited', auth.uid(),
    jsonb_build_object('points', v_points, 'status', v_status, 'task_id', target_task_id)
  );

  RETURN v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.credit_task_points(uuid, uuid, uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.credit_task_points(uuid, uuid, uuid, uuid, text) TO authenticated;

-- Point Reversal (preserves history with compensating Reversal entry)
CREATE OR REPLACE FUNCTION public.reverse_point_transaction(
  target_company_id uuid,
  target_tx_id uuid,
  reversal_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_orig public.point_transactions%ROWTYPE;
  v_rev_id uuid;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'performance', 'points', 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to reverse point transactions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_orig
  FROM public.point_transactions pt
  WHERE pt.id = target_tx_id AND pt.company_id = target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Point transaction not found';
  END IF;

  IF v_orig.status = 'Reversed' THEN
    RAISE EXCEPTION 'Transaction has already been reversed'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF v_orig.status <> 'Approved' THEN
    RAISE EXCEPTION 'Only Approved transactions may be reversed; use Reject for Pending items'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.point_transactions (
    company_id, membership_id, task_id, point_rule_id, reversed_transaction_id,
    transaction_type, points, status, reason, created_by, approved_by, approved_at
  )
  VALUES (
    target_company_id,
    v_orig.membership_id,
    v_orig.task_id,
    v_orig.point_rule_id,
    v_orig.id,
    'Reversal',
    -1 * v_orig.points,
    'Approved',
    COALESCE(NULLIF(trim(reversal_reason), ''), 'Reversal of point transaction ' || v_orig.id::text),
    auth.uid(),
    auth.uid(),
    timezone('utc', now())
  )
  RETURNING id INTO v_rev_id;

  UPDATE public.point_transactions
  SET status = 'Reversed'
  WHERE id = target_tx_id AND company_id = target_company_id;

  INSERT INTO public.performance_audit_logs (
    company_id, entity_type, entity_id, action, actor_id, metadata
  )
  VALUES (
    target_company_id, 'PointTransaction', v_rev_id, 'point_reversed', auth.uid(),
    jsonb_build_object('reversed_tx_id', v_orig.id, 'points', -1 * v_orig.points)
  );

  RETURN v_rev_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_point_transaction(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_point_transaction(uuid, uuid, text) TO authenticated;

-- Centralized Anti-Self-Approval Decision RPC for Points, Commissions & Bonuses
CREATE OR REPLACE FUNCTION public.approve_incentive_decision(
  target_company_id uuid,
  target_entity_type text,
  target_entity_id uuid,
  decision_status text,
  decision_comments text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_perm_feature text;
  v_membership_id uuid;
  v_target_user_id uuid;
  v_proposed_by uuid;
BEGIN
  IF decision_status NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid approval decision: %', decision_status;
  END IF;

  IF target_entity_type = 'PointTransaction' THEN
    v_perm_feature := 'points';
    SELECT membership_id, created_by INTO v_membership_id, v_proposed_by
    FROM public.point_transactions WHERE id = target_entity_id AND company_id = target_company_id FOR UPDATE;
  ELSIF target_entity_type = 'Commission' THEN
    v_perm_feature := 'incentives';
    SELECT membership_id, proposed_by INTO v_membership_id, v_proposed_by
    FROM public.commission_records WHERE id = target_entity_id AND company_id = target_company_id FOR UPDATE;
  ELSIF target_entity_type = 'Bonus' THEN
    v_perm_feature := 'incentives';
    SELECT membership_id, proposed_by INTO v_membership_id, v_proposed_by
    FROM public.bonus_records WHERE id = target_entity_id AND company_id = target_company_id FOR UPDATE;
  ELSE
    RAISE EXCEPTION 'Unsupported entity_type: %', target_entity_type;
  END IF;

  IF v_membership_id IS NULL THEN
    RAISE EXCEPTION '% record not found in company', target_entity_type;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR public.has_company_permission(target_company_id, 'performance', v_perm_feature, 'Approve')
  ) THEN
    RAISE EXCEPTION 'Insufficient permissions to approve %', target_entity_type
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT cm.user_id INTO v_target_user_id
  FROM public.company_memberships cm WHERE cm.id = v_membership_id;

  -- Strict anti-self-approval rule (employees/proposers cannot approve their own incentives)
  IF NOT public.is_platform_admin() AND (v_target_user_id = auth.uid() OR v_proposed_by = auth.uid()) THEN
    RAISE EXCEPTION 'Users cannot approve their own proposed or earned incentives'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target_entity_type = 'PointTransaction' THEN
    UPDATE public.point_transactions
    SET status = decision_status, approved_by = auth.uid(), approved_at = timezone('utc', now())
    WHERE id = target_entity_id AND company_id = target_company_id;
  ELSIF target_entity_type = 'Commission' THEN
    UPDATE public.commission_records
    SET status = decision_status, approved_by = auth.uid(), approved_at = timezone('utc', now())
    WHERE id = target_entity_id AND company_id = target_company_id;
  ELSE
    UPDATE public.bonus_records
    SET status = decision_status, approved_by = auth.uid(), approved_at = timezone('utc', now())
    WHERE id = target_entity_id AND company_id = target_company_id;
  END IF;

  INSERT INTO public.incentive_approvals (
    company_id, entity_type, entity_id, membership_id, proposed_by, approver_id, decision, comments, decided_at
  )
  VALUES (
    target_company_id, target_entity_type, target_entity_id, v_membership_id, v_proposed_by,
    auth.uid(), decision_status, COALESCE(decision_comments, ''), timezone('utc', now())
  )
  ON CONFLICT (entity_type, entity_id) DO UPDATE
    SET approver_id = auth.uid(),
        decision = EXCLUDED.decision,
        comments = EXCLUDED.comments,
        decided_at = EXCLUDED.decided_at;

  INSERT INTO public.performance_audit_logs (
    company_id, entity_type, entity_id, action, actor_id, metadata
  )
  VALUES (
    target_company_id, target_entity_type, target_entity_id,
    'incentive_' || lower(decision_status), auth.uid(),
    jsonb_build_object('comments', COALESCE(decision_comments, ''))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_incentive_decision(uuid, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_incentive_decision(uuid, text, uuid, text, text) TO authenticated;

-- Leaderboard Function (STRICTLY Approved points only; Attendance excluded)
CREATE OR REPLACE FUNCTION public.get_company_leaderboard(
  target_company_id uuid,
  period_scope text DEFAULT 'Monthly',
  ref_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  membership_id uuid,
  user_id uuid,
  full_name text,
  approved_points numeric,
  completed_tasks bigint,
  rank_score numeric,
  rank_position bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_start timestamptz;
  v_pw numeric := 1.0;
  v_cw numeric := 0.5;
BEGIN
  IF NOT (
    public.is_platform_admin()
    OR public.is_active_company_member(target_company_id)
  ) THEN
    RAISE EXCEPTION 'Unauthorized leaderboard access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT COALESCE(points_weight, 1.0), COALESCE(completion_weight, 0.5)
  INTO v_pw, v_cw
  FROM public.leaderboard_configs
  WHERE company_id = target_company_id;

  v_start := CASE period_scope
    WHEN 'Daily' THEN date_trunc('day', ref_date::timestamptz)
    WHEN 'Weekly' THEN date_trunc('week', ref_date::timestamptz)
    WHEN 'Monthly' THEN date_trunc('month', ref_date::timestamptz)
    ELSE '1970-01-01'::timestamptz
  END;

  RETURN QUERY
  WITH member_scores AS (
    SELECT
      cm.id AS mem_id,
      cm.user_id AS uid,
      COALESCE(up.full_name, 'Employee') AS fname,
      COALESCE((
        SELECT COALESCE(SUM(pt.points), 0)
        FROM public.point_transactions pt
        WHERE pt.company_id = target_company_id
          AND pt.membership_id = cm.id
          AND pt.status IN ('Approved', 'Reversed')
          AND pt.created_at >= v_start
      ), 0) AS pts,
      COALESCE((
        SELECT COUNT(DISTINCT t.id)
        FROM public.task_assignments ta
        JOIN public.tasks t ON t.id = ta.task_id AND t.company_id = ta.company_id
        WHERE ta.company_id = target_company_id
          AND ta.membership_id = cm.id
          AND ta.status IN ('Active', 'Completed')
          AND t.status = 'Completed'
          AND COALESCE(t.completed_at, t.updated_at) >= v_start
      ), 0) AS comp_cnt
    FROM public.company_memberships cm
    LEFT JOIN public.user_profiles up ON up.id = cm.user_id
    WHERE cm.company_id = target_company_id AND cm.status = 'active'
  )
  SELECT
    ms.mem_id,
    ms.uid,
    ms.fname,
    ms.pts,
    ms.comp_cnt,
    ROUND((ms.pts * v_pw) + (ms.comp_cnt * v_cw * 10), 2) AS r_score,
    RANK() OVER (ORDER BY (ms.pts * v_pw) + (ms.comp_cnt * v_cw * 10) DESC, ms.pts DESC) AS r_pos
  FROM member_scores ms
  ORDER BY r_pos ASC, ms.pts DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_company_leaderboard(uuid, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_company_leaderboard(uuid, text, date) TO authenticated;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
REVOKE ALL ON public.point_rules, public.point_transactions, public.performance_snapshots,
  public.leaderboard_configs, public.commission_rules, public.commission_records,
  public.bonus_rules, public.bonus_records, public.incentive_approvals,
  public.performance_audit_logs FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.point_rules, public.leaderboard_configs,
  public.commission_rules, public.bonus_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.point_transactions, public.commission_records,
  public.bonus_records, public.performance_snapshots, public.incentive_approvals TO authenticated;
GRANT SELECT ON public.performance_audit_logs TO authenticated;

ALTER TABLE public.point_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bonus_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bonus_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incentive_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_audit_logs ENABLE ROW LEVEL SECURITY;

-- Configuration rules & leaderboard config
DO $$
DECLARE
  v_cfg text;
BEGIN
  FOREACH v_cfg IN ARRAY ARRAY['point_rules', 'leaderboard_configs', 'commission_rules', 'bonus_rules'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_select_member') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin() OR (public.is_active_company_member(company_id) AND public.is_company_module_enabled(company_id, ''performance'')))',
        v_cfg || '_select_member', v_cfg
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_cfg AND policyname=v_cfg || '_manage_admin') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''performance'', ''reviews'', ''Manage'')) WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''performance'', ''reviews'', ''Manage''))',
        v_cfg || '_manage_admin', v_cfg
      );
    END IF;
  END LOOP;
END $$;

-- Point transactions (Employees see own; Managers/Admins see team/company; Approve required for Approve)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='point_transactions' AND policyname='point_tx_select_scoped') THEN
    CREATE POLICY point_tx_select_scoped ON public.point_transactions FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'performance', 'points', 'Approve')
        OR public.has_company_permission(company_id, 'performance', 'reviews', 'Manage')
        OR (
          public.has_company_permission(company_id, 'performance', 'points', 'View')
          AND EXISTS (
            SELECT 1 FROM public.company_memberships cm
            WHERE cm.id = point_transactions.membership_id
              AND cm.company_id = point_transactions.company_id
              AND cm.user_id = auth.uid()
              AND cm.status = 'active'
          )
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='point_transactions' AND policyname='point_tx_insert_authorized') THEN
    CREATE POLICY point_tx_insert_authorized ON public.point_transactions FOR INSERT TO authenticated
      WITH CHECK (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'performance', 'points', 'Create')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='point_transactions' AND policyname='point_tx_update_approve') THEN
    CREATE POLICY point_tx_update_approve ON public.point_transactions FOR UPDATE TO authenticated
      USING (public.is_platform_admin() OR public.has_company_permission(company_id, 'performance', 'points', 'Approve'))
      WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, 'performance', 'points', 'Approve'));
  END IF;
END $$;

-- Performance Snapshots (Own for employees; Manage/Approve for Managers & Admins)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='performance_snapshots' AND policyname='perf_snap_select_scoped') THEN
    CREATE POLICY perf_snap_select_scoped ON public.performance_snapshots FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'performance', 'reviews', 'Manage')
        OR public.has_company_permission(company_id, 'performance', 'points', 'Approve')
        OR (
          public.has_company_permission(company_id, 'performance', 'reviews', 'View')
          AND EXISTS (
            SELECT 1 FROM public.company_memberships cm
            WHERE cm.id = performance_snapshots.membership_id
              AND cm.company_id = performance_snapshots.company_id
              AND cm.user_id = auth.uid()
              AND cm.status = 'active'
          )
        )
      );
  END IF;
END $$;

-- Commission & Bonus Records (Strict Own privacy + Authorized Approve)
DO $$
DECLARE
  v_rec text;
BEGIN
  FOREACH v_rec IN ARRAY ARRAY['commission_records', 'bonus_records'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_rec AND policyname=v_rec || '_select_scoped') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
          public.is_platform_admin()
          OR public.has_company_permission(company_id, ''performance'', ''incentives'', ''Approve'')
          OR public.has_company_permission(company_id, ''payroll'', ''runs'', ''View'')
          OR (
            public.has_company_permission(company_id, ''performance'', ''incentives'', ''View'')
            AND EXISTS (
              SELECT 1 FROM public.company_memberships cm
              WHERE cm.id = %I.membership_id AND cm.company_id = %I.company_id
                AND cm.user_id = auth.uid() AND cm.status = ''active''
            )
          )
        )',
        v_rec || '_select_scoped', v_rec, v_rec, v_rec
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_rec AND policyname=v_rec || '_insert_propose') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (
          public.is_platform_admin() OR public.has_company_permission(company_id, ''performance'', ''incentives'', ''Create'')
        )',
        v_rec || '_insert_propose', v_rec
      );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=v_rec AND policyname=v_rec || '_update_approve') THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated
          USING (public.is_platform_admin() OR public.has_company_permission(company_id, ''performance'', ''incentives'', ''Approve''))
          WITH CHECK (public.is_platform_admin() OR public.has_company_permission(company_id, ''performance'', ''incentives'', ''Approve''))',
        v_rec || '_update_approve', v_rec
      );
    END IF;
  END LOOP;
END $$;

-- Incentive Approvals & Audit Logs
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='incentive_approvals' AND policyname='inc_apr_select') THEN
    CREATE POLICY inc_apr_select ON public.incentive_approvals FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'performance', 'incentives', 'Approve')
        OR public.has_company_permission(company_id, 'performance', 'points', 'Approve')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='performance_audit_logs' AND policyname='perf_audit_select') THEN
    CREATE POLICY perf_audit_select ON public.performance_audit_logs FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.has_company_permission(company_id, 'performance', 'reviews', 'Manage')
      );
  END IF;
END $$;

COMMIT;
