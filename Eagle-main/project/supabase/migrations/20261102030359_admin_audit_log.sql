/*
# Admin activity audit log

1. New Table
- `admin_audit_log`: one row per action an administrator takes.
  - `id` (uuid, primary key)
  - `admin_id` (uuid, the administrator who acted; cleared if that profile is deleted)
  - `admin_name` (text, snapshot of the administrator's name at the time)
  - `action` (text: account_status_changed, balance_adjusted, loan_decided, card_decided)
  - `target_user_id` (uuid, the customer affected; cleared if that profile is deleted)
  - `target_name` (text, snapshot of the customer's name)
  - `details` (text, human-readable summary)
  - `created_at` (timestamptz)

2. Automatic recording (triggers, no changes to existing admin functions)
- Customer status changes made by an administrator (approval, rejection, reset to pending).
- Balance credits and debits made by an administrator.
- Loan and card decisions made by an administrator.
- Actions performed by customers themselves are not recorded here.

3. Security
- Row level security is enabled. Administrators can read the log; nobody can write to it directly.
- Only the recording triggers insert rows, and those helper functions are not callable by any API role.

# Important Notes
1. The log is append-only from the app: there are no update or delete policies.
2. Name snapshots keep the log readable even if a customer's name changes later.
*/

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('account_status_changed', 'balance_adjusted', 'loan_decided', 'card_decided')),
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_name text NOT NULL,
  details text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_log_created_at_idx ON public.admin_audit_log (created_at DESC);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.admin_audit_log TO authenticated;

DROP POLICY IF EXISTS "admins_read_audit_log" ON public.admin_audit_log;
CREATE POLICY "admins_read_audit_log" ON public.admin_audit_log FOR SELECT
  TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.on_admin_status_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NOT public.is_admin() THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.admin_audit_log (admin_id, admin_name, action, target_user_id, target_name, details)
  VALUES (v_actor.id, v_actor.full_name, 'account_status_changed', NEW.id, NEW.full_name,
    'Account status changed from ' || OLD.status || ' to ' || NEW.status || COALESCE(' (account ' || NEW.account_number || ')', ''));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profile_status_audit ON public.profiles;
CREATE TRIGGER profile_status_audit AFTER UPDATE OF status ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.on_admin_status_changed();

CREATE OR REPLACE FUNCTION public.on_admin_balance_adjusted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_target public.profiles%ROWTYPE;
BEGIN
  IF NEW.kind NOT IN ('admin_credit', 'admin_debit') OR NOT public.is_admin() THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_target FROM public.profiles WHERE id = NEW.user_id;
  INSERT INTO public.admin_audit_log (admin_id, admin_name, action, target_user_id, target_name, details)
  VALUES (v_actor.id, v_actor.full_name, 'balance_adjusted', v_target.id, v_target.full_name,
    CASE WHEN NEW.kind = 'admin_credit' THEN 'Credited ' ELSE 'Debited ' END
    || NEW.currency || ' ' || to_char(NEW.amount, 'FM999,999,999,990.00')
    || '. Note: ' || NEW.description
    || '. New balance: ' || NEW.currency || ' ' || to_char(NEW.balance_after, 'FM999,999,999,990.00') || '.');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS transaction_audit ON public.transactions;
CREATE TRIGGER transaction_audit AFTER INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.on_admin_balance_adjusted();

CREATE OR REPLACE FUNCTION public.on_admin_application_decided()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_target public.profiles%ROWTYPE;
  v_kind text := CASE WHEN TG_TABLE_NAME = 'loan_applications' THEN 'loan' ELSE 'card' END;
  v_action text := CASE WHEN TG_TABLE_NAME = 'loan_applications' THEN 'loan_decided' ELSE 'card_decided' END;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('approved', 'rejected') OR NOT public.is_admin() THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_target FROM public.profiles WHERE id = NEW.user_id;
  INSERT INTO public.admin_audit_log (admin_id, admin_name, action, target_user_id, target_name, details)
  VALUES (v_actor.id, v_actor.full_name, v_action, v_target.id, v_target.full_name,
    'Decided ' || v_kind || ' application as ' || NEW.status || COALESCE('. Note: ' || NEW.admin_note, ''));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS loan_decision_audit ON public.loan_applications;
CREATE TRIGGER loan_decision_audit AFTER UPDATE OF status ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_admin_application_decided();

DROP TRIGGER IF EXISTS card_decision_audit ON public.card_applications;
CREATE TRIGGER card_decision_audit AFTER UPDATE OF status ON public.card_applications
  FOR EACH ROW EXECUTE FUNCTION public.on_admin_application_decided();

REVOKE EXECUTE ON FUNCTION public.on_admin_status_changed() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_admin_balance_adjusted() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_admin_application_decided() FROM PUBLIC, anon, authenticated;
