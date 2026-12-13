-- =============================================================================
-- Migration: 20261213016800_waytone_flexible_sources_and_admission_cost.sql
-- Purpose:   1. Flexible Custom Lead Sources (case & whitespace normalized)
--            2. Preserve source attribution across lead reassignments
--            3. Post-Admission Lead Acquisition Cost Ledger + Immutable Audit Log
--            4. Source Performance Attribution Support (missing cost != 0)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Seed Extended Predefined Waytone Lead Sources (Idempotent, Non-Destructive)
-- -----------------------------------------------------------------------------
INSERT INTO public.lead_sources (company_id, name, is_active)
SELECT c.id, v.name, true
FROM public.companies c
CROSS JOIN (
  VALUES
    ('Facebook Ads'),
    ('Instagram Ads'),
    ('Google Ads'),
    ('Website'),
    ('Referral'),
    ('Walk-in'),
    ('WhatsApp'),
    ('Personal Data Collection'),
    ('Friend Reference'),
    ('Direct Contact')
) AS v(name)
WHERE c.slug = 'waytone'
  AND NOT EXISTS (
    SELECT 1
    FROM public.lead_sources ls
    WHERE ls.company_id = c.id
      AND lower(regexp_replace(trim(ls.name), '\s+', ' ', 'g'))
        = lower(regexp_replace(trim(v.name), '\s+', ' ', 'g'))
  );

-- Enforce whitespace-collapsed & case-insensitive uniqueness safely going forward
CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_sources_company_normalized_name
  ON public.lead_sources (company_id, lower(regexp_replace(trim(name), '\s+', ' ', 'g')));

-- -----------------------------------------------------------------------------
-- 2. Resolve or Create Flexible Lead Source (Custom Sources Saved & Reused)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_or_create_lead_source(
  p_company_id uuid,
  p_source_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role text := public.get_user_crm_role(p_company_id);
  v_clean text := regexp_replace(trim(COALESCE(p_source_name, '')), '\s+', ' ', 'g');
  v_source_id uuid;
BEGIN
  IF v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to create or resolve CRM lead sources'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF char_length(v_clean) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT ls.id INTO v_source_id
  FROM public.lead_sources ls
  WHERE ls.company_id = p_company_id
    AND lower(regexp_replace(trim(ls.name), '\s+', ' ', 'g')) = lower(v_clean)
  LIMIT 1;

  IF v_source_id IS NOT NULL THEN
    RETURN v_source_id;
  END IF;

  INSERT INTO public.lead_sources (company_id, name, is_active)
  VALUES (p_company_id, v_clean, true)
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_source_id;

  IF v_source_id IS NULL THEN
    SELECT ls.id INTO v_source_id
    FROM public.lead_sources ls
    WHERE ls.company_id = p_company_id
      AND lower(regexp_replace(trim(ls.name), '\s+', ' ', 'g')) = lower(v_clean)
    LIMIT 1;
  END IF;

  RETURN v_source_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_or_create_lead_source(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_or_create_lead_source(uuid, text) TO authenticated;

-- Never clear original source attribution during lead reassignment or stage moves
CREATE OR REPLACE FUNCTION public.preserve_lead_source_attribution_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF OLD.source_id IS NOT NULL AND NEW.source_id IS NULL THEN
    NEW.source_id := OLD.source_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preserve_lead_source_attribution ON public.leads;
CREATE TRIGGER trg_preserve_lead_source_attribution
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.preserve_lead_source_attribution_fn();

-- -----------------------------------------------------------------------------
-- 3. Post-Admission Lead Acquisition Cost & Immutable Audit Trail
--    (Costs exist ONLY for Admission Won leads; unrecorded = NO ROW, never 0)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_lead_acquisition_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  cost_amount numeric(12, 2) NOT NULL CHECK (cost_amount >= 0),
  cost_category text NOT NULL DEFAULT '',
  cost_description text NOT NULL DEFAULT '',
  recorded_date date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_acq_cost_lead_company
    FOREIGN KEY (lead_id, company_id) REFERENCES public.leads(id, company_id) ON DELETE CASCADE,
  CONSTRAINT uq_lead_acq_cost_lead UNIQUE (company_id, lead_id)
);

CREATE INDEX IF NOT EXISTS idx_lead_acq_cost_company_date
  ON public.crm_lead_acquisition_costs (company_id, recorded_date DESC);

CREATE TABLE IF NOT EXISTS public.crm_lead_cost_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  cost_id uuid NOT NULL REFERENCES public.crm_lead_acquisition_costs(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('Created', 'Updated')),
  old_values jsonb,
  new_values jsonb NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_lead_cost_audit_lead
  ON public.crm_lead_cost_audit_logs (company_id, lead_id, changed_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_lead_acq_costs_updated_at') THEN
    CREATE TRIGGER trg_lead_acq_costs_updated_at
      BEFORE UPDATE ON public.crm_lead_acquisition_costs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.audit_crm_lead_cost_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  INSERT INTO public.crm_lead_cost_audit_logs (
    company_id, cost_id, lead_id, action, old_values, new_values, changed_by, changed_at
  )
  VALUES (
    NEW.company_id,
    NEW.id,
    NEW.lead_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'Created' ELSE 'Updated' END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE jsonb_build_object(
      'cost_amount', OLD.cost_amount,
      'cost_category', OLD.cost_category,
      'cost_description', OLD.cost_description,
      'recorded_date', OLD.recorded_date
    ) END,
    jsonb_build_object(
      'cost_amount', NEW.cost_amount,
      'cost_category', NEW.cost_category,
      'cost_description', NEW.cost_description,
      'recorded_date', NEW.recorded_date
    ),
    COALESCE(auth.uid(), NEW.updated_by, NEW.recorded_by),
    timezone('utc', now())
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_crm_lead_cost ON public.crm_lead_acquisition_costs;
CREATE TRIGGER trg_audit_crm_lead_cost
  AFTER INSERT OR UPDATE ON public.crm_lead_acquisition_costs
  FOR EACH ROW EXECUTE FUNCTION public.audit_crm_lead_cost_fn();

REVOKE ALL ON public.crm_lead_acquisition_costs, public.crm_lead_cost_audit_logs FROM anon;
GRANT SELECT ON public.crm_lead_acquisition_costs, public.crm_lead_cost_audit_logs TO authenticated;
ALTER TABLE public.crm_lead_acquisition_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_lead_cost_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_lead_cost_select_scoped ON public.crm_lead_acquisition_costs;
CREATE POLICY crm_lead_cost_select_scoped ON public.crm_lead_acquisition_costs FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id AND l.company_id = company_id
        AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by)
    )
  );

DROP POLICY IF EXISTS crm_lead_cost_audit_select_scoped ON public.crm_lead_cost_audit_logs;
CREATE POLICY crm_lead_cost_audit_select_scoped ON public.crm_lead_cost_audit_logs FOR SELECT TO authenticated
  USING (
    public.get_user_crm_role(company_id) = 'ceo'
    OR (
      public.get_user_crm_role(company_id) = 'marketing_manager'
      AND EXISTS (
        SELECT 1 FROM public.leads l
        WHERE l.id = lead_id AND l.company_id = company_id
          AND public.is_lead_accessible_to_caller(l.company_id, l.id, l.assigned_to, l.created_by)
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 4. RPC to Record or Edit Cost ONLY After Admission Won
--    Editing existing cost is restricted to CEO and authorized Marketing Head.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_admission_lead_cost(
  p_company_id uuid,
  p_lead_id uuid,
  p_cost_amount numeric,
  p_cost_category text DEFAULT '',
  p_cost_description text DEFAULT '',
  p_recorded_date date DEFAULT CURRENT_DATE
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.get_user_crm_role(p_company_id);
  v_lead public.leads%ROWTYPE;
  v_is_won boolean := false;
  v_existing public.crm_lead_acquisition_costs%ROWTYPE;
  v_cost_id uuid;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to manage acquisition cost'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_cost_amount IS NULL OR p_cost_amount < 0 THEN
    RAISE EXCEPTION 'Lead Cost must be a valid non-negative amount'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found in company scope' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT (v_lead.status = 'Converted' OR COALESCE(ps.is_won_stage, false)) INTO v_is_won
  FROM public.pipeline_stages ps
  WHERE ps.id = v_lead.stage_id;

  IF NOT COALESCE(v_is_won, false) THEN
    RAISE EXCEPTION 'Acquisition cost can only be recorded after a lead reaches Admission Won'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN
    RAISE EXCEPTION 'Lead is outside your authorized scope' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_existing
  FROM public.crm_lead_acquisition_costs
  WHERE company_id = p_company_id AND lead_id = p_lead_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_role NOT IN ('ceo', 'marketing_manager') THEN
      RAISE EXCEPTION 'Only CEO and authorized Marketing Head may edit recorded acquisition costs'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    UPDATE public.crm_lead_acquisition_costs
    SET cost_amount = p_cost_amount,
        cost_category = COALESCE(trim(p_cost_category), ''),
        cost_description = COALESCE(trim(p_cost_description), ''),
        recorded_date = COALESCE(p_recorded_date, CURRENT_DATE),
        updated_by = v_uid
    WHERE id = v_existing.id
    RETURNING id INTO v_cost_id;

    RETURN v_cost_id;
  END IF;

  INSERT INTO public.crm_lead_acquisition_costs (
    company_id, lead_id, cost_amount, cost_category, cost_description,
    recorded_date, recorded_by, updated_by
  )
  VALUES (
    p_company_id, p_lead_id, p_cost_amount, COALESCE(trim(p_cost_category), ''),
    COALESCE(trim(p_cost_description), ''), COALESCE(p_recorded_date, CURRENT_DATE), v_uid, v_uid
  )
  RETURNING id INTO v_cost_id;

  RETURN v_cost_id;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_admission_lead_cost(uuid, uuid, numeric, text, text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_admission_lead_cost(uuid, uuid, numeric, text, text, date) TO authenticated;

-- Extend confirm_counsellor_admission cleanly to accept optional post-admission cost
DROP FUNCTION IF EXISTS public.confirm_counsellor_admission(
  uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text
);

CREATE OR REPLACE FUNCTION public.confirm_counsellor_admission(
  p_company_id uuid,
  p_lead_id uuid,
  p_student_name text,
  p_parent_name text,
  p_package_id uuid,
  p_package_name text,
  p_package_amount numeric,
  p_paid_amount numeric,
  p_payment_date date,
  p_payment_mode text,
  p_transaction_reference text DEFAULT '',
  p_admission_notes text DEFAULT '',
  p_cost_amount numeric DEFAULT NULL,
  p_cost_category text DEFAULT '',
  p_cost_description text DEFAULT '',
  p_cost_recorded_date date DEFAULT CURRENT_DATE
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := public.get_user_crm_role(p_company_id);
  v_lead public.leads%ROWTYPE;
  v_won_stage_id uuid;
  v_admission_id uuid;
  v_leader record;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('ceo', 'marketing_manager', 'academic_counsellor') THEN
    RAISE EXCEPTION 'Unauthorized to confirm admission' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_package_amount < 0 OR p_paid_amount < 0 OR p_paid_amount > p_package_amount THEN
    RAISE EXCEPTION 'Paid amount must be between 0 and Package Amount'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_cost_amount IS NOT NULL AND p_cost_amount < 0 THEN
    RAISE EXCEPTION 'Lead acquisition cost cannot be negative'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lead.status = 'Converted' THEN
    RAISE EXCEPTION 'Admission has already been confirmed for this lead'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF NOT public.is_lead_accessible_to_caller(p_company_id, v_lead.id, v_lead.assigned_to, v_lead.created_by) THEN
    RAISE EXCEPTION 'Unauthorized access to confirm admission on this lead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT id INTO v_won_stage_id
  FROM public.pipeline_stages
  WHERE company_id = p_company_id AND pipeline_id = v_lead.pipeline_id AND is_won_stage = true
  LIMIT 1;

  IF v_won_stage_id IS NULL THEN
    RAISE EXCEPTION 'Won admission stage is not configured in pipeline'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.crm_admission_records (
    company_id, lead_id, counsellor_id, student_name, parent_name,
    package_id, package_name, package_amount, paid_amount, payment_date,
    payment_mode, transaction_reference, admission_notes, confirmed_by
  )
  VALUES (
    p_company_id, p_lead_id, COALESCE(v_lead.assigned_to, v_uid),
    trim(p_student_name), COALESCE(trim(p_parent_name), ''),
    p_package_id, trim(p_package_name), p_package_amount, p_paid_amount,
    COALESCE(p_payment_date, CURRENT_DATE), p_payment_mode,
    COALESCE(trim(p_transaction_reference), ''), COALESCE(trim(p_admission_notes), ''), v_uid
  )
  RETURNING id INTO v_admission_id;

  -- Transitions lead to Admission Won & awards Counsellor (+5) and Demo Mentor (+10)
  PERFORM public.move_lead_pipeline_stage(
    p_company_id,
    p_lead_id,
    v_won_stage_id,
    'Admission confirmed · Package: ' || trim(p_package_name) || ' · Paid: ' || p_paid_amount::text
  );

  -- Store optional acquisition cost ONLY when provided
  IF p_cost_amount IS NOT NULL THEN
    INSERT INTO public.crm_lead_acquisition_costs (
      company_id, lead_id, cost_amount, cost_category, cost_description,
      recorded_date, recorded_by, updated_by
    )
    VALUES (
      p_company_id, p_lead_id, p_cost_amount, COALESCE(trim(p_cost_category), ''),
      COALESCE(trim(p_cost_description), ''), COALESCE(p_cost_recorded_date, CURRENT_DATE), v_uid, v_uid
    )
    ON CONFLICT (company_id, lead_id) DO NOTHING;
  END IF;

  FOR v_leader IN
    SELECT DISTINCT cm.user_id
    FROM public.company_memberships cm
    JOIN public.roles r ON r.id = cm.role_id
    WHERE cm.company_id = p_company_id
      AND cm.status = 'active'
      AND lower(r.name) IN ('company ceo', 'company admin', 'marketing manager', 'crm manager')
  LOOP
    INSERT INTO public.notifications (
      company_id, user_id, title, message, notification_type, category,
      reference_type, reference_id, action_route, idempotency_key
    )
    VALUES (
      p_company_id,
      v_leader.user_id,
      'New Admission Confirmed',
      trim(p_student_name) || ' confirmed ' || trim(p_package_name) || ' (Paid: ' || p_paid_amount::text || ' / ' || p_package_amount::text || ')',
      'admission_confirmed',
      'CRM',
      'crm_admission',
      v_admission_id::text,
      '/crm/converted-leads',
      'adm_won:' || v_admission_id::text || ':' || v_leader.user_id::text
    )
    ON CONFLICT DO NOTHING;
  END LOOP;

  RETURN v_admission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_counsellor_admission(
  uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text, numeric, text, text, date
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_counsellor_admission(
  uuid, uuid, text, text, uuid, text, numeric, numeric, date, text, text, text, numeric, text, text, date
) TO authenticated;

COMMIT;
