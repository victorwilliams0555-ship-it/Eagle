/*
# Bank core schema: customer profiles, ledger, notifications, applications, ID storage

1. New Tables
- `profiles`: one row per customer, linked to their sign-in account. Holds the
  account-opening details (name, gender, date of birth, occupation, nationality,
  address, city, state, phone), chosen account type and currency, the uploaded
  ID document path, approval status (pending / active / rejected), the 10-digit
  account number issued on approval, and the balance.
- `transactions`: ledger of every money movement (deposits, withdrawals, transfers,
  admin credits and debits) with the balance left after each movement.
- `notifications`: in-app messages for a customer. Also used as the record behind
  email-style alerts for every debit, credit, and application update.
- `loan_applications`: loan requests submitted from the website or dashboard.
- `card_applications`: credit and debit card applications/orders.

2. Modified Tables
- None (all tables are new).

3. Helper Functions
- `is_admin()`: returns true when the signed-in user has the admin flag on their profile.
  Used by policies so admins can review applications and customers.

4. Storage
- Private bucket `id-documents` for passport / ID photos. Each customer may upload only
  into their own folder (named after their user id). Customers and admins may read them.

5. Security
- RLS enabled on every new table.
- Customers can read only their own rows; admins can read all rows.
- Customers can create their own profile, loan and card applications, but cannot set
  status, admin flags, balances, or account numbers (column-level grants + defaults).
- Customers cannot update or delete financial records directly. Money movement and
  approvals go through the secure functions in the follow-up migration.

# Important Notes
1. Account status starts as `pending`; nothing is active until an admin approves it.
2. Balances can never go negative (CHECK constraint).
3. All statements are idempotent and safe to re-run.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('female', 'male', 'non_binary', 'prefer_not_to_say')),
  date_of_birth date NOT NULL,
  occupation text NOT NULL,
  nationality text NOT NULL,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  phone text,
  account_type text NOT NULL CHECK (account_type IN ('checking', 'savings', 'business', 'premium')),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  id_document_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected')),
  is_admin boolean NOT NULL DEFAULT false,
  account_number text UNIQUE,
  balance numeric(18, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit', 'withdrawal', 'transfer_in', 'transfer_out', 'admin_credit', 'admin_debit')),
  amount numeric(18, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  description text NOT NULL,
  counterparty text,
  balance_after numeric(18, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON public.transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.loan_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  loan_type text NOT NULL CHECK (loan_type IN ('personal', 'home', 'auto', 'business', 'education')),
  amount numeric(18, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  term_months integer NOT NULL CHECK (term_months BETWEEN 6 AND 360),
  purpose text NOT NULL,
  employment_status text NOT NULL,
  monthly_income numeric(18, 2) NOT NULL CHECK (monthly_income >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS loan_applications_user_idx ON public.loan_applications (user_id);

CREATE TABLE IF NOT EXISTS public.card_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_kind text NOT NULL CHECK (card_kind IN ('credit', 'debit')),
  card_tier text NOT NULL CHECK (card_tier IN ('classic', 'gold', 'platinum', 'black')),
  network text NOT NULL CHECK (network IN ('visa', 'mastercard')),
  cardholder_name text NOT NULL,
  requested_limit numeric(18, 2) NOT NULL DEFAULT 0 CHECK (requested_limit >= 0),
  monthly_income numeric(18, 2) NOT NULL DEFAULT 0 CHECK (monthly_income >= 0),
  delivery_address text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS card_applications_user_idx ON public.card_applications (user_id);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()), false);
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_applications ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, email, full_name, gender, date_of_birth, occupation, nationality, address, city, state, phone, account_type, currency, id_document_path) ON public.profiles TO authenticated;

GRANT SELECT ON public.transactions TO authenticated;

GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

GRANT SELECT ON public.loan_applications TO authenticated;
GRANT INSERT (loan_type, amount, currency, term_months, purpose, employment_status, monthly_income, user_id) ON public.loan_applications TO authenticated;

GRANT SELECT ON public.card_applications TO authenticated;
GRANT INSERT (card_kind, card_tier, network, cardholder_name, requested_limit, monthly_income, delivery_address, user_id) ON public.card_applications TO authenticated;

DROP POLICY IF EXISTS "Customers read own profile" ON public.profiles;
CREATE POLICY "Customers read own profile" ON public.profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins read all profiles" ON public.profiles;
CREATE POLICY "Admins read all profiles" ON public.profiles FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Customers create own profile" ON public.profiles;
CREATE POLICY "Customers create own profile" ON public.profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Customers read own transactions" ON public.transactions;
CREATE POLICY "Customers read own transactions" ON public.transactions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all transactions" ON public.transactions;
CREATE POLICY "Admins read all transactions" ON public.transactions FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Customers read own notifications" ON public.notifications;
CREATE POLICY "Customers read own notifications" ON public.notifications FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Customers mark own notifications read" ON public.notifications;
CREATE POLICY "Customers mark own notifications read" ON public.notifications FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Customers read own loan applications" ON public.loan_applications;
CREATE POLICY "Customers read own loan applications" ON public.loan_applications FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all loan applications" ON public.loan_applications;
CREATE POLICY "Admins read all loan applications" ON public.loan_applications FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Customers submit own loan applications" ON public.loan_applications;
CREATE POLICY "Customers submit own loan applications" ON public.loan_applications FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Customers read own card applications" ON public.card_applications;
CREATE POLICY "Customers read own card applications" ON public.card_applications FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all card applications" ON public.card_applications;
CREATE POLICY "Admins read all card applications" ON public.card_applications FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Customers submit own card applications" ON public.card_applications;
CREATE POLICY "Customers submit own card applications" ON public.card_applications FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

INSERT INTO storage.buckets (id, name, public)
VALUES ('id-documents', 'id-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Customers upload own ID documents" ON storage.objects;
CREATE POLICY "Customers upload own ID documents" ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'id-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Owners and admins read ID documents" ON storage.objects;
CREATE POLICY "Owners and admins read ID documents" ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'id-documents' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin()));
