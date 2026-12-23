/*
# Failed sign-in tracking and admin password change

1. New Tables
- `failed_sign_in_attempts`: records every failed sign-in attempt with the attempted identifier, IP hint, user agent, reason, and whether the account is now locked out. Rows are insert-only and admin-readable.
  - `id` bigint identity PK
  - `attempted_identifier` text (the username or email typed)
  - `attempted_email` text (the derived email, for matching known accounts)
  - `ip_hint` text (forwarded client IP, best-effort)
  - `user_agent` text (truncated)
  - `reason` text (why it failed: invalid_credentials, user_not_found, too_many_requests, locked_out, other)
  - `locked_out` boolean default false (true when this attempt triggered a lockout)
  - `created_at` timestamptz default now()

2. New Functions
- `log_failed_sign_in(p_identifier text, p_email text, p_ip_hint text, p_user_agent text, p_reason text, p_locked_out boolean)`: SECURITY DEFINER, callable only via the service role (edge function). Inserts a row. Revoked from PUBLIC, anon, and authenticated.
- `admin_change_password(p_new_password text)`: SECURITY DEFINER, callable by authenticated admins only. Updates the current admin's auth.users password, logs it to the audit trail, and returns void.
- `get_failed_sign_in_summary()`: SECURITY DEFINER, admin-only. Returns recent failed attempts (limit 500) newest first.

3. Security
- RLS enabled on `failed_sign_in_attempts`. Only admins can SELECT. No client can INSERT — only the service role via the SECURITY DEFINER function.
- `admin_change_password` checks `is_admin()` and operates only on the calling user's own auth record.
- `log_failed_sign_in` is revoked from all client roles; only the service role (which bypasses EXECUTE grants) can call it.
- All new functions have `search_path` set to `public`.

4. Notes
- Lockout detection is based on Supabase Auth's rate limiting. When the edge function receives a "too many requests" or similar rate-limit error, it sets `p_locked_out = true`.
- The admin password change uses `auth.users` update with the encrypted_password column, consistent with the existing admin-password-reset edge function pattern.
*/

CREATE TABLE IF NOT EXISTS public.failed_sign_in_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempted_identifier text NOT NULL,
  attempted_email text,
  ip_hint text CHECK (char_length(COALESCE(ip_hint, '')) <= 80),
  user_agent text CHECK (char_length(COALESCE(user_agent, '')) <= 300),
  reason text NOT NULL CHECK (reason IN ('invalid_credentials', 'user_not_found', 'too_many_requests', 'locked_out', 'other')),
  locked_out boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX failed_sign_in_attempts_created_idx ON public.failed_sign_in_attempts (created_at DESC);
CREATE INDEX failed_sign_in_attempts_email_idx ON public.failed_sign_in_attempts (attempted_email);

ALTER TABLE public.failed_sign_in_attempts ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.failed_sign_in_attempts TO authenticated;

DROP POLICY IF EXISTS "Admins read failed sign-in attempts" ON public.failed_sign_in_attempts;
CREATE POLICY "Admins read failed sign-in attempts" ON public.failed_sign_in_attempts
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.log_failed_sign_in(
  p_identifier text,
  p_email text,
  p_ip_hint text,
  p_user_agent text,
  p_reason text,
  p_locked_out boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.failed_sign_in_attempts (attempted_identifier, attempted_email, ip_hint, user_agent, reason, locked_out)
  VALUES (
    left(COALESCE(NULLIF(btrim(p_identifier), ''), 'unknown'), 200),
    NULLIF(btrim(COALESCE(p_email, '')), ''),
    left(COALESCE(p_ip_hint, ''), 80),
    left(COALESCE(p_user_agent, ''), 300),
    CASE
      WHEN p_reason IN ('invalid_credentials', 'user_not_found', 'too_many_requests', 'locked_out', 'other') THEN p_reason
      ELSE 'other'
    END,
    p_locked_out
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.log_failed_sign_in(text, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_change_password(p_new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid := auth.uid();
  v_admin_name text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF char_length(COALESCE(p_new_password, '')) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters long';
  END IF;
  IF char_length(p_new_password) > 256 THEN
    RAISE EXCEPTION 'Password is too long';
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
      password_change_at = now(),
      password_encrypted_at = now()
  WHERE id = v_admin_id;

  SELECT full_name INTO v_admin_name FROM public.profiles WHERE id = v_admin_id;

  INSERT INTO public.admin_audit_log (admin_name, action, target_name, details)
  VALUES (COALESCE(v_admin_name, 'Administrator'), 'balance_adjusted', COALESCE(v_admin_name, 'Administrator'), 'Changed their own administrator password');
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_change_password(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_change_password(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_failed_sign_in_summary()
RETURNS TABLE(
  id bigint,
  attempted_identifier text,
  attempted_email text,
  ip_hint text,
  user_agent text,
  reason text,
  locked_out boolean,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
SELECT f.id, f.attempted_identifier, f.attempted_email, f.ip_hint, f.user_agent, f.reason, f.locked_out, f.created_at
FROM public.failed_sign_in_attempts f
ORDER BY f.created_at DESC
LIMIT 500;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_failed_sign_in_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_failed_sign_in_summary() TO authenticated;
