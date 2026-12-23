/*
# Include an approval note when an account is activated

1. Modified functions
- `admin_set_account_status(p_user_id, p_status, p_reason)`: when the status is `active`, the optional reason is now appended to the customer's welcome or reactivation notification as a note from the bank.

2. Security
- No change to access. The function still requires an administrator and keeps its existing grants.

3. Notes
- Suspend and block still require a reason. Reject and activate accept an optional note.
*/

CREATE OR REPLACE FUNCTION public.admin_set_account_status(p_user_id uuid, p_status text, p_reason text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
VALUES (p_user_id, 'Your account has been reactivated', 'Your account is active again and all features are available.' || COALESCE(' Note from the bank: ' || v_reason, ''));
ELSE
INSERT INTO public.notifications (user_id, title, body)
VALUES (p_user_id, 'Your account is active', 'Welcome to the bank. Your account number is ' || v_number || ' and your account is now open for use.' || COALESCE(' Note from the bank: ' || v_reason, ''));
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
$function$;
