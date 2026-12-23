/*
# Bank operations: transfers, withdrawals, approvals, admin balance adjustments, notifications

1. New Functions (callable by signed-in customers)
- `create_transfer(to_account, amount, description)`: moves money between two active
  accounts in the same currency, writes a ledger entry for both sides.
- `create_withdrawal(amount, method)`: debits the customer's own account and writes a ledger entry.

2. New Functions (admin only, checked with `is_admin()`)
- `admin_set_account_status(user_id, status)`: approves or rejects a customer. Approval
  issues a unique 10-digit account number and notifies the customer.
- `admin_adjust_balance(user_id, direction, amount, note)`: credits or debits a customer.
- `admin_decide_loan(loan_id, decision, note)`: approves or rejects a loan application.
- `admin_decide_card(card_id, decision, note)`: approves or rejects a card application.

3. Triggers (automatic notifications)
- New customer application: customer gets a confirmation that their account details will be
  sent when active; all admins get an alert.
- Every ledger entry (credit, debit, transfer, withdrawal): customer gets a notification with
  the amount, currency, description and new balance.
- New loan or card application: admins are alerted; customer gets a confirmation.
- Loan or card decision: customer is notified of the outcome.

4. Security
- Helper trigger functions are not callable by any API role.
- Every RPC revokes PUBLIC/anon execute and grants only `authenticated`; admin RPCs also check `is_admin()` inside.
- Balances are changed only inside these functions, never by direct table writes.

# Important Notes
1. Notifications are stored in the app and are the source for email alerts; email delivery needs a mail provider.
2. Transfers require both accounts to be active and use the same currency; no conversion is applied.
3. All statements are idempotent and safe to re-run.
*/

CREATE OR REPLACE FUNCTION public.notify_admins(p_title text, p_body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body)
  SELECT p.id, p_title, p_body FROM public.profiles p WHERE p.is_admin;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_profile_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body)
  VALUES (
    NEW.id,
    'Application received',
    'Thank you, ' || NEW.full_name || '. We have received your ' || NEW.account_type || ' account application. Your account details will be sent to ' || NEW.email || ' once your account is active.'
  );
  PERFORM public.notify_admins('New account application', NEW.full_name || ' (' || NEW.email || ') applied for a ' || NEW.account_type || ' account.');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profile_created_notify ON public.profiles;
CREATE TRIGGER profile_created_notify AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.on_profile_created();

CREATE OR REPLACE FUNCTION public.on_ledger_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
BEGIN
  v_title := CASE NEW.kind
    WHEN 'deposit' THEN 'Deposit received'
    WHEN 'withdrawal' THEN 'Withdrawal processed'
    WHEN 'transfer_in' THEN 'Money received'
    WHEN 'transfer_out' THEN 'Transfer sent'
    WHEN 'admin_credit' THEN 'Account credited'
    WHEN 'admin_debit' THEN 'Account debited'
  END;
  INSERT INTO public.notifications (user_id, title, body)
  VALUES (
    NEW.user_id,
    v_title,
    NEW.currency || ' ' || to_char(NEW.amount, 'FM999,999,999,990.00') || ' - ' || NEW.description || '. New balance: ' || NEW.currency || ' ' || to_char(NEW.balance_after, 'FM999,999,999,990.00') || '.'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ledger_entry_notify ON public.transactions;
CREATE TRIGGER ledger_entry_notify AFTER INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.on_ledger_entry();

CREATE OR REPLACE FUNCTION public.on_application_submitted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_label text;
BEGIN
  SELECT full_name INTO v_name FROM public.profiles WHERE id = NEW.user_id;
  IF TG_TABLE_NAME = 'loan_applications' THEN
    v_label := NEW.loan_type || ' loan of ' || NEW.currency || ' ' || NEW.amount::text;
  ELSE
    v_label := initcap(NEW.card_tier) || ' ' || NEW.card_kind || ' card (' || NEW.network || ')';
  END IF;
  INSERT INTO public.notifications (user_id, title, body)
  VALUES (NEW.user_id, 'Application submitted', 'We received your request for a ' || v_label || '. You will be notified once it is reviewed.');
  PERFORM public.notify_admins('New ' || CASE WHEN TG_TABLE_NAME = 'loan_applications' THEN 'loan' ELSE 'card' END || ' application', COALESCE(v_name, 'A customer') || ' requested a ' || v_label || '.');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS loan_submitted_notify ON public.loan_applications;
CREATE TRIGGER loan_submitted_notify AFTER INSERT ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_application_submitted();

DROP TRIGGER IF EXISTS card_submitted_notify ON public.card_applications;
CREATE TRIGGER card_submitted_notify AFTER INSERT ON public.card_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_application_submitted();

CREATE OR REPLACE FUNCTION public.on_application_decided()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_label text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    IF TG_TABLE_NAME = 'loan_applications' THEN
      v_label := 'Your ' || NEW.loan_type || ' loan application';
    ELSE
      v_label := 'Your ' || initcap(NEW.card_tier) || ' ' || NEW.card_kind || ' card application';
    END IF;
    INSERT INTO public.notifications (user_id, title, body)
    VALUES (
      NEW.user_id,
      v_label || ' was ' || NEW.status,
      v_label || ' was ' || NEW.status || '.' || COALESCE(' Note from the bank: ' || NEW.admin_note, '')
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS loan_decided_notify ON public.loan_applications;
CREATE TRIGGER loan_decided_notify AFTER UPDATE ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_application_decided();

DROP TRIGGER IF EXISTS card_decided_notify ON public.card_applications;
CREATE TRIGGER card_decided_notify AFTER UPDATE ON public.card_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_application_decided();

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

CREATE OR REPLACE FUNCTION public.create_withdrawal(p_amount numeric, p_method text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me public.profiles%ROWTYPE;
  v_amount numeric(18, 2) := round(p_amount, 2);
  v_new_balance numeric(18, 2);
  v_method_label text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  v_method_label := CASE p_method
    WHEN 'atm' THEN 'ATM cash withdrawal'
    WHEN 'branch' THEN 'Branch cash collection'
    WHEN 'external' THEN 'Transfer to external bank account'
    ELSE NULL
  END;
  IF v_method_label IS NULL THEN
    RAISE EXCEPTION 'Choose a valid withdrawal method';
  END IF;

  SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_me.status <> 'active' THEN
    RAISE EXCEPTION 'Your account is not active yet';
  END IF;
  IF v_me.balance < v_amount THEN
    RAISE EXCEPTION 'Insufficient funds';
  END IF;

  UPDATE public.profiles SET balance = balance - v_amount WHERE id = v_me.id RETURNING balance INTO v_new_balance;
  INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
  VALUES (v_me.id, 'withdrawal', v_amount, v_me.currency, v_method_label, v_new_balance);

  RETURN jsonb_build_object('balance', v_new_balance);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_account_status(p_user_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_number text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_status NOT IN ('active', 'rejected', 'pending') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  IF p_status = 'active' THEN
    LOOP
      v_number := lpad((floor(random() * 10000000000))::bigint::text, 10, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE account_number = v_number);
    END LOOP;
    UPDATE public.profiles
      SET status = 'active',
          account_number = COALESCE(account_number, v_number),
          approved_at = COALESCE(approved_at, now())
      WHERE id = p_user_id;
    INSERT INTO public.notifications (user_id, title, body)
    SELECT id, 'Your account is active',
      'Welcome to the bank. Your account number is ' || account_number || ' and your account is now open for use.'
    FROM public.profiles WHERE id = p_user_id;
  ELSE
    UPDATE public.profiles SET status = p_status WHERE id = p_user_id;
    IF p_status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, title, body)
      VALUES (p_user_id, 'Account application not approved', 'Unfortunately we could not approve your account application. Please contact the bank for details.');
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_adjust_balance(p_user_id uuid, p_direction text, p_amount numeric, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.profiles%ROWTYPE;
  v_amount numeric(18, 2) := round(p_amount, 2);
  v_new_balance numeric(18, 2);
  v_note text := left(COALESCE(NULLIF(btrim(p_note), ''), 'Bank adjustment'), 140);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  IF p_direction = 'credit' THEN
    UPDATE public.profiles SET balance = balance + v_amount WHERE id = p_user_id RETURNING balance INTO v_new_balance;
    INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
    VALUES (p_user_id, 'admin_credit', v_amount, v_target.currency, v_note, v_new_balance);
  ELSIF p_direction = 'debit' THEN
    IF v_target.balance < v_amount THEN
      RAISE EXCEPTION 'Customer balance is too low for this debit';
    END IF;
    UPDATE public.profiles SET balance = balance - v_amount WHERE id = p_user_id RETURNING balance INTO v_new_balance;
    INSERT INTO public.transactions (user_id, kind, amount, currency, description, balance_after)
    VALUES (p_user_id, 'admin_debit', v_amount, v_target.currency, v_note, v_new_balance);
  ELSE
    RAISE EXCEPTION 'Direction must be credit or debit';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_loan(p_loan_id uuid, p_decision text, p_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;
  UPDATE public.loan_applications
    SET status = p_decision, admin_note = NULLIF(btrim(p_note), ''), decided_at = now()
    WHERE id = p_loan_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found or already decided';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_card(p_card_id uuid, p_decision text, p_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;
  UPDATE public.card_applications
    SET status = p_decision, admin_note = NULLIF(btrim(p_note), ''), decided_at = now()
    WHERE id = p_card_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card application not found or already decided';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_admins(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_profile_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_ledger_entry() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_application_submitted() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_application_decided() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.create_transfer(text, numeric, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_withdrawal(numeric, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_account_status(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_balance(uuid, text, numeric, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_decide_loan(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_decide_card(uuid, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_transfer(text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_withdrawal(numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_account_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_balance(uuid, text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_loan(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_card(uuid, text, text) TO authenticated;
