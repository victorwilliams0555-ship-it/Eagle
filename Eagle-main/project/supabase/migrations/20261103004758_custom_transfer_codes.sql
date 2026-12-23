/*
# Custom transfer code sections

Plain-English summary: the bank can now assign four named security codes to every customer. Each code has a name chosen by the admin and a value the customer must type in order (section 1, then 2, then 3, then 4). Until all four are verified, the customer cannot send money to another account.

1. New table
- `custom_codes`: one row per customer per section (slot 1 to 4), holding the section name, the secret code value, and when the customer verified it.

2. Security
- Row level security is enabled and all table privileges are revoked from anonymous and signed-in users, so the code values can only be read or written through the functions below.
- `admin_set_custom_codes` and `admin_get_custom_codes` are limited to administrators.
- `get_my_custom_codes` returns names and verification status only, never the code values.
- `verify_custom_code` only accepts the next unverified section, in order.
- `create_transfer` now refuses to send money until all four sections are verified.

3. Important notes
- Changing a code value clears its verification and every later section, so the customer must re-verify from that point.
- A customer with no codes assigned cannot send transfers until the admin sets them.
*/

CREATE TABLE IF NOT EXISTS public.custom_codes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 4),
  code_name text NOT NULL CHECK (char_length(btrim(code_name)) BETWEEN 1 AND 60),
  code_value text NOT NULL CHECK (char_length(btrim(code_value)) BETWEEN 1 AND 64),
  verified_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, slot)
);

ALTER TABLE public.custom_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_codes FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_custom_codes(p_user_id uuid, p_codes jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_slot smallint;
  v_name text;
  v_value text;
  v_first_open smallint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF jsonb_typeof(p_codes) <> 'array' OR jsonb_array_length(p_codes) <> 4 THEN
    RAISE EXCEPTION 'Four code sections are required';
  END IF;
  IF (SELECT count(DISTINCT e->>'slot') FROM jsonb_array_elements(p_codes) AS e) <> 4 THEN
    RAISE EXCEPTION 'Each code section must be used exactly once';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_codes) AS value LOOP
    v_slot := (v_item->>'slot')::smallint;
    v_name := btrim(COALESCE(v_item->>'name', ''));
    v_value := btrim(COALESCE(v_item->>'value', ''));
    IF v_slot IS NULL OR v_slot NOT BETWEEN 1 AND 4 THEN
      RAISE EXCEPTION 'Invalid code section';
    END IF;
    IF char_length(v_name) < 1 OR char_length(v_name) > 60 THEN
      RAISE EXCEPTION 'Each code section needs a name of up to 60 characters';
    END IF;
    IF char_length(v_value) < 1 OR char_length(v_value) > 64 THEN
      RAISE EXCEPTION 'Each code section needs a code of up to 64 characters';
    END IF;

    INSERT INTO public.custom_codes (user_id, slot, code_name, code_value, verified_at, updated_at)
    VALUES (p_user_id, v_slot, v_name, v_value, NULL, now())
    ON CONFLICT (user_id, slot) DO UPDATE
      SET code_name = EXCLUDED.code_name,
          verified_at = CASE WHEN public.custom_codes.code_value = EXCLUDED.code_value THEN public.custom_codes.verified_at ELSE NULL END,
          code_value = EXCLUDED.code_value,
          updated_at = now();
  END LOOP;

  SELECT min(c.slot) INTO v_first_open FROM public.custom_codes c WHERE c.user_id = p_user_id AND c.verified_at IS NULL;
  IF v_first_open IS NOT NULL THEN
    UPDATE public.custom_codes c SET verified_at = NULL WHERE c.user_id = p_user_id AND c.slot > v_first_open;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_custom_codes(p_user_id uuid)
RETURNS TABLE (slot smallint, code_name text, code_value text, verified_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  RETURN QUERY
    SELECT c.slot, c.code_name, c.code_value, c.verified_at
    FROM public.custom_codes c
    WHERE c.user_id = p_user_id
    ORDER BY c.slot;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_custom_codes()
RETURNS TABLE (slot smallint, code_name text, verified_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.slot, c.code_name, c.verified_at
  FROM public.custom_codes c
  WHERE c.user_id = auth.uid()
  ORDER BY c.slot;
$$;

CREATE OR REPLACE FUNCTION public.verify_custom_code(p_slot smallint, p_value text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next record;
  v_total integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;

  SELECT count(*) INTO v_total FROM public.custom_codes c WHERE c.user_id = auth.uid();
  IF v_total = 0 THEN
    RAISE EXCEPTION 'Your transfer codes have not been set up yet';
  END IF;

  SELECT c.slot, c.code_value INTO v_next
  FROM public.custom_codes c
  WHERE c.user_id = auth.uid() AND c.verified_at IS NULL
  ORDER BY c.slot
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'All transfer code sections are already complete';
  END IF;
  IF p_slot IS DISTINCT FROM v_next.slot THEN
    RAISE EXCEPTION 'Complete code section % first', v_next.slot;
  END IF;
  IF btrim(COALESCE(p_value, '')) IS DISTINCT FROM v_next.code_value THEN
    RAISE EXCEPTION 'That code does not match section %', v_next.slot;
  END IF;

  UPDATE public.custom_codes c SET verified_at = now(), updated_at = now()
  WHERE c.user_id = auth.uid() AND c.slot = v_next.slot;

  RETURN jsonb_build_object(
    'verified_slot', v_next.slot,
    'remaining', (SELECT count(*) FROM public.custom_codes c WHERE c.user_id = auth.uid() AND c.verified_at IS NULL)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_transfer(p_to_account text, p_amount numeric, p_description text DEFAULT 'Transfer')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender public.profiles%ROWTYPE;
  v_recipient public.profiles%ROWTYPE;
  v_sender_balance numeric(18, 2);
  v_recipient_balance numeric(18, 2);
  v_amount numeric(18, 2) := round(p_amount, 2);
  v_description text := left(COALESCE(NULLIF(btrim(p_description), ''), 'Transfer'), 140);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  SELECT * INTO v_sender FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_sender.status <> 'active' THEN
    RAISE EXCEPTION 'Your account is not active yet';
  END IF;
  IF (SELECT count(*) FROM public.custom_codes c WHERE c.user_id = v_sender.id AND c.verified_at IS NOT NULL) < 4 THEN
    RAISE EXCEPTION 'Complete your 4 transfer code sections before sending money';
  END IF;

  SELECT * INTO v_recipient FROM public.profiles WHERE account_number = btrim(p_to_account);
  IF NOT FOUND OR v_recipient.status <> 'active' THEN
    RAISE EXCEPTION 'Recipient account was not found';
  END IF;
  IF v_recipient.id = v_sender.id THEN
    RAISE EXCEPTION 'You cannot transfer to your own account';
  END IF;
  IF v_recipient.currency <> v_sender.currency THEN
    RAISE EXCEPTION 'The recipient account uses %, your account uses %', v_recipient.currency, v_sender.currency;
  END IF;
  IF v_sender.balance < v_amount THEN
    RAISE EXCEPTION 'Insufficient funds';
  END IF;

  UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_sender.id RETURNING balance INTO v_sender_balance;
  UPDATE public.profiles SET balance = balance + v_amount WHERE id = v_recipient.id RETURNING balance INTO v_recipient_balance;

  INSERT INTO public.transactions (user_id, kind, amount, currency, description, counterparty, balance_after)
  VALUES (v_sender.id, 'transfer_out', v_amount, v_sender.currency, v_description, v_recipient.account_number, v_sender_balance);
  INSERT INTO public.transactions (user_id, kind, amount, currency, description, counterparty, balance_after)
  VALUES (v_recipient.id, 'transfer_in', v_amount, v_recipient.currency, v_description, v_sender.account_number, v_recipient_balance);

  RETURN jsonb_build_object('balance', v_sender_balance);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_custom_codes(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_get_custom_codes(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_custom_codes() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.verify_custom_code(smallint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_custom_codes(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_custom_codes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_custom_codes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_custom_code(smallint, text) TO authenticated;
