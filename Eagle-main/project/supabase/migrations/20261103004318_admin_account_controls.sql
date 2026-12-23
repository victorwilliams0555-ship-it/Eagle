/*
# Admin account controls: suspend, block, 14-digit account numbers

1. Changed Table: profiles
- `status` now accepts two new values: `suspended` and `blocked`, alongside pending, active and rejected.
- New column `status_reason` (text): the reason written by the administrator when an account is suspended, blocked or rejected. Cleared when the account is activated.
- `account_number` must now be exactly 14 digits.
- Existing accounts with a shorter number are given a new unique 14-digit number, and the customer receives a notification with the new number.

2. Changed Function
- `admin_set_account_status(user, status, reason)`: administrators can now activate, reject, suspend, block or return an application to pending.
  - Suspending or blocking requires a reason. A reason is optional when rejecting.
  - Activating a suspended or blocked account restores access and clears the reason.
  - New account numbers are 14 digits.

3. Audit log
- Status changes recorded in the admin activity log now include the reason.

4. Security
- Suspended and blocked customers cannot send transfers or withdrawals, because those actions already require an active account.
- The function remains callable only by signed-in administrators, and it checks the administrator role inside.

# Important Notes
1. Account numbers of existing customers change to 14 digits. Past transaction history keeps the number that was current at the time it was made.
2. Deleting a customer is handled separately by an administrator-only server function and removes that customer's records.
*/

DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_status_check CHECK (status IN ('pending', 'active', 'rejected', 'suspended', 'blocked'));

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status_reason text;

DO $$
DECLARE
  r record;
  v_number text;
BEGIN
  FOR r IN SELECT id FROM public.profiles WHERE account_number IS NOT NULL AND account_number !~ '^[0-9]{14}$' LOOP
    LOOP
      v_number := lpad((floor(random() * 100000000000000))::bigint::text, 14, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE account_number = v_number);
    END LOOP;
    UPDATE public.profiles SET account_number = v_number WHERE id = r.id;
    INSERT INTO public.notifications (user_id, title, body)
    VALUES (r.id, 'Your account number has changed', 'Your new 14-digit account number is ' || v_number || '. Please update any saved payment details.');
  END LOOP;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_account_number_format') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_number_format CHECK (account_number IS NULL OR account_number ~ '^[0-9]{14}$');
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.admin_set_account_status(uuid, text);

CREATE OR REPLACE FUNCTION public.admin_set_account_status(p_user_id uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_number text;
  v_previous text;
  v_reason text := left(NULLIF(btrim(p_reason), ''), 500);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_status NOT IN ('active', 'rejected', 'pending', 'suspended', 'blocked') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  IF p_status IN ('suspended', 'blocked') AND v_reason IS NULL THEN
    RAISE EXCEPTION 'A reason is required to suspend or block an account';
  END IF;

  SELECT status INTO v_previous FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  IF p_status = 'active' THEN
    SELECT account_number INTO v_number FROM public.profiles WHERE id = p_user_id;
    IF v_number IS NULL THEN
      LOOP
        v_number := lpad((floor(random() * 100000000000000))::bigint::text, 14, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE account_number = v_number);
      END LOOP;
    END IF;
    UPDATE public.profiles
      SET status = 'active',
          status_reason = NULL,
          account_number = v_number,
          approved_at = COALESCE(approved_at, now())
      WHERE id = p_user_id;
    IF v_previous IN ('suspended', 'blocked') THEN
      INSERT INTO public.notifications (user_id, title, body)
      VALUES (p_user_id, 'Your account has been reactivated', 'Your account is active again and all features are available.');
    ELSE
      INSERT INTO public.notifications (user_id, title, body)
      VALUES (p_user_id, 'Your account is active', 'Welcome to the bank. Your account number is ' || v_number || ' and your account is now open for use.');
    END IF;
  ELSIF p_status = 'suspended' OR p_status = 'blocked' THEN
    UPDATE public.profiles SET status = p_status, status_reason = v_reason WHERE id = p_user_id;
    INSERT INTO public.notifications (user_id, title, body)
    VALUES (
      p_user_id,
      CASE WHEN p_status = 'suspended' THEN 'Your account has been suspended' ELSE 'Your account has been blocked' END,
      'Reason: ' || v_reason || '. Please contact the bank for more information.'
    );
  ELSE
    UPDATE public.profiles SET status = p_status, status_reason = CASE WHEN p_status = 'rejected' THEN v_reason ELSE NULL END WHERE id = p_user_id;
    IF p_status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, title, body)
      VALUES (
        p_user_id,
        'Account application not approved',
        'Unfortunately we could not approve your account application.' || COALESCE(' Reason: ' || v_reason, '') || ' Please contact the bank for details.'
      );
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_account_status(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_account_status(uuid, text, text) TO authenticated;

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
    'Account status changed from ' || OLD.status || ' to ' || NEW.status
    || COALESCE(' (account ' || NEW.account_number || ')', '')
    || COALESCE('. Reason: ' || NEW.status_reason, ''));
  RETURN NEW;
END;
$$;
