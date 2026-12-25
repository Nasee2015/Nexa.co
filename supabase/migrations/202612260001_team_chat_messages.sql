-- =============================================================================
-- Migration: 202612260001_team_chat_messages.sql
-- Purpose:
--   Add Team Chat box persistence for "Chat With Team" (bottom-left chat icon):
--   - Staff name + role
--   - Option 1: Report a Issue ('report_issue')
--   - Option 2: Request a Feature ('request_feature')
--   - Shared company-wide team chat feed & status workflow ('Open', 'In Review', 'Resolved')
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.team_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name text NOT NULL CHECK (char_length(trim(sender_name)) > 0),
  sender_role text NOT NULL DEFAULT '',
  message_type text NOT NULL CHECK (message_type IN ('report_issue', 'request_feature')),
  message_text text NOT NULL CHECK (char_length(trim(message_text)) > 0),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Review', 'Resolved')),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_team_chat_messages_company_created
  ON public.team_chat_messages (company_id, created_at DESC);

ALTER TABLE public.team_chat_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.team_chat_messages FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.team_chat_messages TO authenticated;

DROP POLICY IF EXISTS team_chat_messages_select ON public.team_chat_messages;
CREATE POLICY team_chat_messages_select ON public.team_chat_messages
  FOR SELECT TO authenticated
  USING (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS team_chat_messages_insert ON public.team_chat_messages;
CREATE POLICY team_chat_messages_insert ON public.team_chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_company_member(company_id));

DROP POLICY IF EXISTS team_chat_messages_update ON public.team_chat_messages;
CREATE POLICY team_chat_messages_update ON public.team_chat_messages
  FOR UPDATE TO authenticated
  USING (
    public.is_active_company_member(company_id)
    AND (
      public.get_user_crm_role(company_id) IN ('ceo', 'marketing_manager')
      OR sender_id = auth.uid()
    )
  )
  WITH CHECK (public.is_active_company_member(company_id));

CREATE OR REPLACE FUNCTION public.fetch_team_chat_messages(
  p_company_id uuid,
  p_limit integer DEFAULT 60
) RETURNS TABLE (
  id uuid,
  company_id uuid,
  sender_id uuid,
  sender_name text,
  sender_role text,
  message_type text,
  message_text text,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    t.id,
    t.company_id,
    t.sender_id,
    t.sender_name,
    t.sender_role,
    t.message_type,
    t.message_text,
    t.status,
    t.created_at
  FROM public.team_chat_messages t
  WHERE t.company_id = p_company_id
  ORDER BY t.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 60), 200));
END;
$$;

GRANT EXECUTE ON FUNCTION public.fetch_team_chat_messages(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.send_team_chat_message(
  p_company_id uuid,
  p_sender_name text,
  p_message_type text,
  p_message_text text
) RETURNS public.team_chat_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := '';
  v_profile_name text := '';
  v_clean_name text := '';
  v_clean_type text := lower(trim(COALESCE(p_message_type, '')));
  v_clean_text text := trim(COALESCE(p_message_text, ''));
  v_row public.team_chat_messages%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_clean_type NOT IN ('report_issue', 'request_feature') THEN
    RAISE EXCEPTION 'Invalid team chat category. Choose Report an Issue or Request a Feature.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF char_length(v_clean_text) = 0 THEN
    RAISE EXCEPTION 'Message text is required.' USING ERRCODE = 'check_violation';
  END IF;

  SELECT COALESCE(p.full_name, '') INTO v_profile_name
  FROM public.profiles p WHERE p.id = v_uid;

  v_clean_name := COALESCE(NULLIF(trim(p_sender_name), ''), NULLIF(trim(v_profile_name), ''), 'Staff');
  v_role := COALESCE(public.get_user_crm_role(p_company_id), '');

  INSERT INTO public.team_chat_messages (
    company_id,
    sender_id,
    sender_name,
    sender_role,
    message_type,
    message_text,
    status
  )
  VALUES (
    p_company_id,
    v_uid,
    v_clean_name,
    v_role,
    v_clean_type,
    v_clean_text,
    'Open'
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_team_chat_message(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_team_chat_status(
  p_company_id uuid,
  p_message_id uuid,
  p_status text
) RETURNS public.team_chat_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := '';
  v_clean_status text := trim(COALESCE(p_status, ''));
  v_row public.team_chat_messages%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_role := COALESCE(public.get_user_crm_role(p_company_id), '');
  IF v_role NOT IN ('ceo', 'marketing_manager') THEN
    RAISE EXCEPTION 'Only CEO or Marketing Head can update issue/feature status.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_clean_status NOT IN ('Open', 'In Review', 'Resolved') THEN
    RAISE EXCEPTION 'Invalid status value.' USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.team_chat_messages
  SET status = v_clean_status,
      resolved_by = CASE WHEN v_clean_status = 'Resolved' THEN v_uid ELSE resolved_by END
  WHERE id = p_message_id
    AND company_id = p_company_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team chat message not found.' USING ERRCODE = 'no_data_found';
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_team_chat_status(uuid, uuid, text) TO authenticated;

COMMIT;
