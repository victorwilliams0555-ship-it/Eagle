/*
# Admin credit and debit in any currency with a chosen date

1. Modified functions
- Replaces `admin_adjust_balance` with a version that takes two new optional inputs:
  - `p_currency`: the currency the administrator enters the amount in (any currency worldwide). Defaults to the account's currency.
  - `p_effective_at`: the date and time the transaction is recorded for. Defaults to now.
- When the entered currency differs from the account currency, the amount is converted with the stored live exchange rate and posted in the account currency. The transaction note records the original amount.
- The transaction date cannot be in the future or before the account was opened.

2. Security
- Still restricted to administrators. The old version is removed and the new one is granted only to signed-in users, with public and anonymous access revoked.

3. Notes
- Back-dated entries are stored with the chosen date, but the running balance shown on each transaction is the balance at the time of posting.
*/

DROP FUNCTION IF EXISTS public.admin_adjust_balance(uuid, text, numeric, text);

CREATE FUNCTION public.admin_adjust_balance(
p_user_id uuid,
p_direction text,
p_amount numeric,
p_note text,
p_currency text DEFAULT NULL,
p_effective_at timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_target public.profiles%ROWTYPE;
v_source_currency text;
v_amount numeric(18, 2);
v_posted numeric(18, 2);
v_new_balance numeric(18, 2);
v_effective timestamptz := COALESCE(p_effective_at, now());
v_note text := COALESCE(NULLIF(btrim(p_note), ''), 'Bank adjustment');
v_description text;
BEGIN
IF NOT public.is_admin() THEN
RAISE EXCEPTION 'Admin access required';
END IF;
IF p_amount IS NULL OR round(p_amount, 2) <= 0 THEN
RAISE EXCEPTION 'Amount must be greater than zero';
END IF;
IF p_direction NOT IN ('credit', 'debit') THEN
RAISE EXCEPTION 'Direction must be credit or debit';
END IF;

SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
IF NOT FOUND THEN
RAISE EXCEPTION 'Customer not found';
END IF;

IF v_effective > now() THEN
RAISE EXCEPTION 'Transaction date cannot be in the future';
END IF;
IF v_effective < v_target.created_at THEN
RAISE EXCEPTION 'Transaction date cannot be before the account was opened';
END IF;

v_source_currency := upper(COALESCE(NULLIF(btrim(p_currency), ''), v_target.currency));
v_amount := round(p_amount, 2);

IF v_source_currency = v_target.currency THEN
v_posted := v_amount;
v_description := left(v_note, 140);
ELSE
v_posted := round(public.convert_amount(v_amount, v_source_currency, v_target.currency), 2);
v_description := left(v_note || ' (' || v_source_currency || ' ' || to_char(v_amount, 'FM999999999990.00') || ' converted)', 140);
END IF;

IF v_posted IS NULL OR v_posted <= 0 THEN
RAISE EXCEPTION 'Converted amount must be greater than zero';
END IF;

IF p_direction = 'credit' THEN
UPDATE public.profiles SET balance = balance + v_posted WHERE id = p_user_id RETURNING balance INTO v_new_balance;
INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after, created_at)
VALUES (p_user_id, 'admin_credit', v_posted, v_target.currency, v_description, v_new_balance, v_effective);
ELSE
IF v_target.balance < v_posted THEN
RAISE EXCEPTION 'Customer balance is too low for this debit';
END IF;
UPDATE public.profiles SET balance = balance - v_posted WHERE id = p_user_id RETURNING balance INTO v_new_balance;
INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after, created_at)
VALUES (p_user_id, 'admin_debit', v_posted, v_target.currency, v_description, v_new_balance, v_effective);
END IF;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_adjust_balance(uuid, text, numeric, text, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_balance(uuid, text, numeric, text, text, timestamptz) TO authenticated;
