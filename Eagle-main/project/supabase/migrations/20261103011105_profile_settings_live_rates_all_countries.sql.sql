/*
# Profile settings, photos, card styles, live-rate transfers and crypto sales

1. New Tables
- `market_prices`: latest USD price and 24h change for the 8 supported coins, refreshed by the market-rates edge function.
- `fx_rates`: latest exchange rate for every currency (units per 1 USD), refreshed by the same function.

2. Modified Tables
- `profiles`: adds `avatar_path` (storage path of the customer photo) and `card_style` (one of five preset card designs, default 'emerald').
- `profiles`: customers may now only update their own contact details, photo and card style. Other columns stay read-only for customers.
- `profiles`: new accounts are forced to pending with a zero balance and no admin rights, whatever the client sends.

3. Functions
- `create_transfer`: transfers to accounts in another currency are converted with the stored live rates.
- `create_withdrawal`: adds an international wire option (any country, paid out in any currency).
- `swap_to_crypto`: the coin amount is now computed on the server from the stored live price, not supplied by the browser.
- `sell_crypto_to_fiat`: new. Sells held crypto back into the account balance at the stored live price.
- `lookup_transfer_recipient`: new. Confirms a recipient's name and currency before sending.

4. Security
- Market and rate tables: read-only for signed-in users, written only by the server.
- Profile photos: private storage bucket, each customer can only manage files in their own folder, admins can read them.
- Every new or changed function is executable by signed-in users only.

## Notes
1. Crypto and exchange rates expire after 15 minutes (crypto) and 2 hours (currency). The app refreshes them before every action.
2. Old 3-argument swap and 2-argument withdrawal versions are replaced, so existing calls use the new signatures.
*/

CREATE TABLE IF NOT EXISTS public.market_prices (
  symbol text PRIMARY KEY CHECK (symbol IN ('BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC')),
  usd_price numeric(30, 12) NOT NULL CHECK (usd_price > 0),
  change_24h numeric(10, 2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fx_rates (
  currency text PRIMARY KEY CHECK (currency ~ '^[A-Z]{3}$'),
  usd_rate numeric(30, 12) NOT NULL CHECK (usd_rate > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fx_rates ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.market_prices, public.fx_rates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.market_prices, public.fx_rates TO service_role;

DROP POLICY IF EXISTS "Signed in users read market prices" ON public.market_prices;
CREATE POLICY "Signed in users read market prices" ON public.market_prices FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Signed in users read exchange rates" ON public.fx_rates;
CREATE POLICY "Signed in users read exchange rates" ON public.fx_rates FOR SELECT
  TO authenticated USING (true);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS card_style text NOT NULL DEFAULT 'emerald';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_card_style_check') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_card_style_check
      CHECK (card_style IN ('emerald', 'midnight', 'gold', 'rose', 'sapphire'));
  END IF;
END $$;

REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (phone, occupation, nationality, address, city, state, avatar_path, card_style) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Customers update own contact details" ON public.profiles;
CREATE POLICY "Customers update own contact details" ON public.profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.enforce_new_profile_defaults()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  NEW.status := 'pending';
  NEW.balance := 0;
  NEW.is_admin := false;
  NEW.status_reason := NULL;
  NEW.approved_at := NULL;
  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.enforce_new_profile_defaults() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_new_profile_defaults ON public.profiles;
CREATE TRIGGER enforce_new_profile_defaults
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_new_profile_defaults();

INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Customers upload own avatar" ON storage.objects;
CREATE POLICY "Customers upload own avatar" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Customers update own avatar" ON storage.objects;
CREATE POLICY "Customers update own avatar" ON storage.objects FOR UPDATE
  TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Customers delete own avatar" ON storage.objects;
CREATE POLICY "Customers delete own avatar" ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Owners and admins read avatars" ON storage.objects;
CREATE POLICY "Owners and admins read avatars" ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin()));

CREATE OR REPLACE FUNCTION public.live_fx_rate(p_currency text)
RETURNS numeric
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
v_rate numeric;
BEGIN
IF p_currency = 'USD' THEN
RETURN 1;
END IF;
SELECT usd_rate INTO v_rate FROM public.fx_rates
WHERE currency = p_currency AND updated_at > now() - interval '2 hours';
IF v_rate IS NULL THEN
RAISE EXCEPTION 'Exchange rate for % is unavailable, please try again', p_currency;
END IF;
RETURN v_rate;
END;
$function$;

CREATE OR REPLACE FUNCTION public.convert_amount(p_amount numeric, p_from text, p_to text)
RETURNS numeric
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
IF p_from = p_to THEN
RETURN round(p_amount, 2);
END IF;
RETURN round(p_amount / public.live_fx_rate(p_from) * public.live_fx_rate(p_to), 2);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.live_fx_rate(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.convert_amount(numeric, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_transfer(p_to_account text, p_amount numeric, p_description text DEFAULT 'Transfer'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_sender public.profiles%ROWTYPE;
v_recipient public.profiles%ROWTYPE;
v_sender_balance numeric(18, 2);
v_recipient_balance numeric(18, 2);
v_amount numeric(18, 2) := round(p_amount, 2);
v_received numeric(18, 2);
v_description text := left(COALESCE(NULLIF(btrim(p_description), ''), 'Transfer'), 140);
v_recipient_description text;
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
IF v_sender.balance < v_amount THEN
RAISE EXCEPTION 'Insufficient funds';
END IF;

v_received := public.convert_amount(v_amount, v_sender.currency, v_recipient.currency);
IF v_received IS NULL OR v_received <= 0 THEN
RAISE EXCEPTION 'The converted amount is too small to send';
END IF;
v_recipient_description := v_description;
IF v_recipient.currency <> v_sender.currency THEN
v_recipient_description := left(v_description || ' (converted from ' || v_sender.currency || ')', 140);
END IF;

UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_sender.id RETURNING balance INTO v_sender_balance;
UPDATE public.profiles SET balance = balance + v_received WHERE id = v_recipient.id RETURNING balance INTO v_recipient_balance;

INSERT INTO public.transactions (user_id, kind, amount, currency, description, counterparty, balance_after)
VALUES (v_sender.id, 'transfer_out', v_amount, v_sender.currency, v_description, v_recipient.account_number, v_sender_balance);
INSERT INTO public.transactions (user_id, kind, amount, currency, description, counterparty, balance_after)
VALUES (v_recipient.id, 'transfer_in', v_received, v_recipient.currency, v_recipient_description, v_sender.account_number, v_recipient_balance);

RETURN jsonb_build_object('balance', v_sender_balance);
END;
$function$;

CREATE OR REPLACE FUNCTION public.lookup_transfer_recipient(p_to_account text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_recipient public.profiles%ROWTYPE;
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
SELECT * INTO v_recipient FROM public.profiles WHERE account_number = btrim(p_to_account);
IF NOT FOUND OR v_recipient.status <> 'active' THEN
RAISE EXCEPTION 'Recipient account was not found';
END IF;
RETURN jsonb_build_object('full_name', v_recipient.full_name, 'currency', v_recipient.currency);
END;
$function$;

DROP FUNCTION IF EXISTS public.create_withdrawal(numeric, text);

CREATE OR REPLACE FUNCTION public.create_withdrawal(p_amount numeric, p_method text, p_country text DEFAULT NULL, p_payout_currency text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_me public.profiles%ROWTYPE;
v_amount numeric(18, 2) := round(p_amount, 2);
v_payout numeric(18, 2);
v_new_balance numeric(18, 2);
v_description text;
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
IF v_amount IS NULL OR v_amount <= 0 THEN
RAISE EXCEPTION 'Amount must be greater than zero';
END IF;
IF p_method NOT IN ('atm', 'branch', 'external', 'international') THEN
RAISE EXCEPTION 'Choose a valid withdrawal method';
END IF;

SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
IF NOT FOUND OR v_me.status <> 'active' THEN
RAISE EXCEPTION 'Your account is not active yet';
END IF;
IF v_me.balance < v_amount THEN
RAISE EXCEPTION 'Insufficient funds';
END IF;

IF p_method = 'international' THEN
IF p_country IS NULL OR btrim(p_country) = '' THEN
RAISE EXCEPTION 'Choose the destination country';
END IF;
IF p_payout_currency IS NULL OR p_payout_currency !~ '^[A-Z]{3}$' THEN
RAISE EXCEPTION 'Choose the payout currency';
END IF;
v_payout := public.convert_amount(v_amount, v_me.currency, p_payout_currency);
IF v_payout IS NULL OR v_payout <= 0 THEN
RAISE EXCEPTION 'The converted amount is too small to send';
END IF;
v_description := 'International wire to ' || left(btrim(p_country), 60) || ': ' || p_payout_currency || ' ' || to_char(v_payout, 'FM999G999G999G990D00');
ELSE
v_description := CASE p_method
WHEN 'atm' THEN 'ATM cash withdrawal'
WHEN 'branch' THEN 'Branch cash collection'
ELSE 'Transfer to external bank account'
END;
END IF;

UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_me.id RETURNING balance INTO v_new_balance;
INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
VALUES (v_me.id, 'withdrawal', v_amount, v_me.currency, v_description, v_new_balance);

RETURN jsonb_build_object('balance', v_new_balance);
END;
$function$;

DROP FUNCTION IF EXISTS public.swap_to_crypto(text, numeric, numeric);

CREATE OR REPLACE FUNCTION public.swap_to_crypto(p_symbol text, p_fiat_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_me public.profiles%ROWTYPE;
v_amount numeric(18, 2) := round(p_fiat_amount, 2);
v_price numeric(30, 12);
v_crypto numeric(30, 12);
v_new_balance numeric(18, 2);
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
IF p_symbol NOT IN ('BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC') THEN
RAISE EXCEPTION 'Unsupported cryptocurrency';
END IF;
IF v_amount IS NULL OR v_amount <= 0 THEN
RAISE EXCEPTION 'Amount must be greater than zero';
END IF;

SELECT usd_price INTO v_price FROM public.market_prices
WHERE symbol = p_symbol AND updated_at > now() - interval '15 minutes';
IF v_price IS NULL THEN
RAISE EXCEPTION 'Live crypto prices are unavailable, please try again';
END IF;

SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
IF NOT FOUND OR v_me.status <> 'active' THEN
RAISE EXCEPTION 'Your account is not active yet';
END IF;
IF v_me.balance < v_amount THEN
RAISE EXCEPTION 'Insufficient funds';
END IF;

v_crypto := round(v_amount / public.live_fx_rate(v_me.currency) / v_price, 12);
IF v_crypto <= 0 THEN
RAISE EXCEPTION 'The amount is too small to buy this cryptocurrency';
END IF;

UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_me.id RETURNING balance INTO v_new_balance;

INSERT INTO public.crypto_holdings (user_id, symbol, amount, updated_at)
VALUES (v_me.id, p_symbol, v_crypto, now())
ON CONFLICT (user_id, symbol) DO UPDATE
SET amount = public.crypto_holdings.amount + EXCLUDED.amount,
updated_at = now();

INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
VALUES (v_me.id, 'withdrawal', v_amount, v_me.currency, 'Crypto swap to ' || p_symbol, v_new_balance);

RETURN jsonb_build_object('balance', v_new_balance, 'crypto_amount', v_crypto);
END;
$function$;

CREATE OR REPLACE FUNCTION public.sell_crypto_to_fiat(p_symbol text, p_crypto_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_me public.profiles%ROWTYPE;
v_coin numeric(30, 12) := round(p_crypto_amount, 12);
v_held numeric(30, 12);
v_price numeric(30, 12);
v_fiat numeric(18, 2);
v_new_balance numeric(18, 2);
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
IF p_symbol NOT IN ('BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC') THEN
RAISE EXCEPTION 'Unsupported cryptocurrency';
END IF;
IF v_coin IS NULL OR v_coin <= 0 THEN
RAISE EXCEPTION 'Amount must be greater than zero';
END IF;

SELECT usd_price INTO v_price FROM public.market_prices
WHERE symbol = p_symbol AND updated_at > now() - interval '15 minutes';
IF v_price IS NULL THEN
RAISE EXCEPTION 'Live crypto prices are unavailable, please try again';
END IF;

SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
IF NOT FOUND OR v_me.status <> 'active' THEN
RAISE EXCEPTION 'Your account is not active yet';
END IF;

SELECT amount INTO v_held FROM public.crypto_holdings
WHERE user_id = v_me.id AND symbol = p_symbol FOR UPDATE;
IF v_held IS NULL OR v_held < v_coin THEN
RAISE EXCEPTION 'You do not hold enough % to sell that amount', p_symbol;
END IF;

v_fiat := round(v_coin * v_price * public.live_fx_rate(v_me.currency), 2);
IF v_fiat <= 0 THEN
RAISE EXCEPTION 'The amount is too small to sell';
END IF;

UPDATE public.crypto_holdings SET amount = amount - v_coin, updated_at = now()
WHERE user_id = v_me.id AND symbol = p_symbol;

UPDATE public.profiles SET balance = balance + v_fiat WHERE id = v_me.id RETURNING balance INTO v_new_balance;

INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
VALUES (v_me.id, 'deposit', v_fiat, v_me.currency, 'Crypto sale of ' || p_symbol, v_new_balance);

RETURN jsonb_build_object('balance', v_new_balance, 'fiat_amount', v_fiat);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.lookup_transfer_recipient(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_transfer(text, numeric, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_withdrawal(numeric, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.swap_to_crypto(text, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sell_crypto_to_fiat(text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_transfer_recipient(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_transfer(text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_withdrawal(numeric, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.swap_to_crypto(text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sell_crypto_to_fiat(text, numeric) TO authenticated;
