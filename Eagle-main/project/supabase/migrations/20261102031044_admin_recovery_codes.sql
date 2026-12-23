/*
# Admin recovery codes for password reset without email

1. New Table
- `admin_recovery_codes`: at most one active recovery code per administrator.
  - `admin_id` (uuid, primary key, the administrator it belongs to)
  - `code_hash` (text, a bcrypt hash of the code; the plain code is never stored)
  - `failed_attempts` (integer, wrong attempts since the code was generated)
  - `created_at` (timestamptz)

2. New Functions
- `admin_generate_recovery_code()`: signed-in administrators only. Creates a new 16-character code,
  replaces any previous code, and returns it once so the administrator can store it safely.
- `admin_recovery_code_status()`: signed-in administrators only. Returns when their current code was created, or nothing if none exists.
- `consume_admin_recovery_code(p_username, p_code)`: server-only (used by the password reset function).
  Checks the username and code, returns the administrator's id when they match, and deletes the code so it can be used once.
  After 5 wrong attempts the code is locked and the administrator must generate a new one.

3. Security
- Row level security is enabled with no policies and no table grants, so the table cannot be read or written directly.
- Only the service role can run `consume_admin_recovery_code`; signed-in users can only run the generate and status functions, and both check `is_admin()`.
- The plain code is shown once and is never retrievable from the database.

# Important Notes
1. Generating a new code immediately invalidates the previous one.
2. Usernames that do not belong to an administrator get the same response as a wrong code, so account names cannot be probed.
*/

CREATE TABLE IF NOT EXISTS public.admin_recovery_codes (
  admin_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_recovery_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.admin_generate_recovery_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_raw text := '';
  v_display text := '';
  i integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  v_bytes := gen_random_bytes(16);
  FOR i IN 0..15 LOOP
    v_raw := v_raw || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  END LOOP;
  FOR i IN 1..16 LOOP
    v_display := v_display || substr(v_raw, i, 1);
    IF i % 4 = 0 AND i < 16 THEN
      v_display := v_display || '-';
    END IF;
  END LOOP;

  INSERT INTO public.admin_recovery_codes (admin_id, code_hash, failed_attempts, created_at)
  VALUES (auth.uid(), crypt(v_raw, gen_salt('bf')), 0, now())
  ON CONFLICT (admin_id) DO UPDATE
    SET code_hash = EXCLUDED.code_hash, failed_attempts = 0, created_at = now();

  RETURN v_display;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_recovery_code_status()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  RETURN (SELECT created_at FROM public.admin_recovery_codes WHERE admin_id = auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_admin_recovery_code(p_username text, p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_admin_id uuid;
  v_row public.admin_recovery_codes%ROWTYPE;
  v_normalized text := upper(regexp_replace(COALESCE(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
BEGIN
  SELECT p.id INTO v_admin_id
    FROM public.profiles p
    WHERE p.email = lower(btrim(COALESCE(p_username, ''))) || '@eagle-admin.com' AND p.is_admin;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_row FROM public.admin_recovery_codes WHERE admin_id = v_admin_id FOR UPDATE;
  IF NOT FOUND OR v_row.failed_attempts >= 5 THEN
    RETURN NULL;
  END IF;

  IF v_row.code_hash = crypt(v_normalized, v_row.code_hash) THEN
    DELETE FROM public.admin_recovery_codes WHERE admin_id = v_admin_id;
    RETURN v_admin_id;
  END IF;

  UPDATE public.admin_recovery_codes SET failed_attempts = failed_attempts + 1 WHERE admin_id = v_admin_id;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_generate_recovery_code() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_recovery_code_status() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.consume_admin_recovery_code(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_generate_recovery_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_recovery_code_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_admin_recovery_code(text, text) TO service_role;
