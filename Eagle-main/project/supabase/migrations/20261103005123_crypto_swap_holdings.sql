/*
# Crypto swap and holdings

Plain-English summary: customers can convert part of their account balance into cryptocurrency. The amount leaves the account balance and is added to a crypto holding for that coin. Each swap is recorded in the account activity.

1. New table
- `crypto_holdings`: one row per customer per coin (BTC, ETH, SOL, BNB, XRP, ADA, DOGE, LTC) with the amount held.

2. New function
- `swap_to_crypto(p_symbol, p_fiat_amount, p_crypto_amount)`: checks the account is active and has enough funds, debits the account, credits the holding, and writes an activity entry.

3. Security
- Row level security is enabled. Customers can only read their own holdings. Changes happen only through the swap function.
- The swap function runs with the required permissions and only for the signed-in customer.

4. Important notes
- The coin amount is calculated in the app from the live market rate at the moment of the swap.
- Holdings are shown as indicative values and are not withdrawable to an external wallet.
*/

CREATE TABLE IF NOT EXISTS public.crypto_holdings (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  symbol text NOT NULL CHECK (symbol IN ('BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC')),
  amount numeric(30, 12) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, symbol)
);

ALTER TABLE public.crypto_holdings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crypto_holdings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crypto_holdings TO authenticated;

DROP POLICY IF EXISTS "select_own_crypto_holdings" ON public.crypto_holdings;
CREATE POLICY "select_own_crypto_holdings" ON public.crypto_holdings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.swap_to_crypto(p_symbol text, p_fiat_amount numeric, p_crypto_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me public.profiles%ROWTYPE;
  v_amount numeric(18, 2) := round(p_fiat_amount, 2);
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
  IF p_crypto_amount IS NULL OR p_crypto_amount <= 0 THEN
    RAISE EXCEPTION 'The crypto price is unavailable, please try again';
  END IF;

  SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_me.status <> 'active' THEN
    RAISE EXCEPTION 'Your account is not active yet';
  END IF;
  IF v_me.balance < v_amount THEN
    RAISE EXCEPTION 'Insufficient funds';
  END IF;

  UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_me.id RETURNING balance INTO v_new_balance;

  INSERT INTO public.crypto_holdings (user_id, symbol, amount, updated_at)
  VALUES (v_me.id, p_symbol, round(p_crypto_amount, 12), now())
  ON CONFLICT (user_id, symbol) DO UPDATE
    SET amount = public.crypto_holdings.amount + EXCLUDED.amount,
        updated_at = now();

  INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
  VALUES (v_me.id, 'withdrawal', v_amount, v_me.currency, 'Crypto swap to ' || p_symbol, v_new_balance);

  RETURN jsonb_build_object('balance', v_new_balance);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.swap_to_crypto(text, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.swap_to_crypto(text, numeric, numeric) TO authenticated;
