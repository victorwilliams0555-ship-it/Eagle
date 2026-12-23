/*
# Customer session and activity tracking

1. New tables
- `user_sessions`: one row per dashboard browser session (id chosen by the browser), with start time, last seen time, optional sign-out time and device description.
- `user_activity`: a timeline of customer events: session started, dashboard tab opened, signed out, every account transaction, and profile or settings changes.

2. Security
- Row level security is enabled on both tables. Administrators can read everything. Customers cannot read or write these tables directly.
- Customers record events only through functions that act on their own signed-in account.
- Triggers that write transactions and profile changes run as the table owner and are not callable by clients.

3. Notes
- Deleting a customer removes their session and activity history.
*/

CREATE TABLE public.user_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  user_agent text CHECK (char_length(COALESCE(user_agent, '')) <= 300)
);

CREATE INDEX user_sessions_user_last_seen_idx ON public.user_sessions (user_id, last_seen_at DESC);
CREATE INDEX user_sessions_last_seen_idx ON public.user_sessions (last_seen_at DESC);

CREATE TABLE public.user_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.user_sessions(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('session_started', 'tab_viewed', 'signed_out', 'transaction', 'profile_updated')),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_activity_created_idx ON public.user_activity (created_at DESC);
CREATE INDEX user_activity_user_created_idx ON public.user_activity (user_id, created_at DESC);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.user_sessions TO authenticated;
GRANT SELECT ON public.user_activity TO authenticated;

CREATE POLICY "Admins read all sessions" ON public.user_sessions
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admins read all activity" ON public.user_activity
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE FUNCTION public.start_user_session(p_session_id uuid, p_user_agent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;

IF EXISTS (SELECT 1 FROM public.user_sessions WHERE id = p_session_id) THEN
UPDATE public.user_sessions SET last_seen_at = now()
WHERE id = p_session_id AND user_id = auth.uid();
RETURN;
END IF;

INSERT INTO public.user_sessions (id, user_id, user_agent)
VALUES (p_session_id, auth.uid(), left(p_user_agent, 300));

INSERT INTO public.user_activity (user_id, session_id, kind, description)
VALUES (auth.uid(), p_session_id, 'session_started', 'Dashboard session started');
END;
$function$;

CREATE FUNCTION public.touch_user_session(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
UPDATE public.user_sessions SET last_seen_at = now()
WHERE id = p_session_id AND user_id = auth.uid() AND ended_at IS NULL;
END;
$function$;

CREATE FUNCTION public.record_user_activity(p_session_id uuid, p_kind text, p_description text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'You must be signed in';
END IF;
IF p_kind NOT IN ('tab_viewed', 'signed_out') THEN
RAISE EXCEPTION 'Unsupported activity type';
END IF;
IF NOT EXISTS (SELECT 1 FROM public.user_sessions WHERE id = p_session_id AND user_id = auth.uid()) THEN
RAISE EXCEPTION 'Session not found';
END IF;

INSERT INTO public.user_activity (user_id, session_id, kind, description)
VALUES (auth.uid(), p_session_id, p_kind, left(COALESCE(NULLIF(btrim(p_description), ''), 'Activity'), 300));

IF p_kind = 'signed_out' THEN
UPDATE public.user_sessions SET ended_at = now(), last_seen_at = now() WHERE id = p_session_id;
ELSE
UPDATE public.user_sessions SET last_seen_at = now() WHERE id = p_session_id;
END IF;
END;
$function$;

CREATE FUNCTION public.log_transaction_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
INSERT INTO public.user_activity (user_id, kind, description)
VALUES (
NEW.user_id,
'transaction',
left(
initcap(replace(NEW.kind, '_', ' ')) || ': ' || to_char(NEW.amount, 'FM999999999990.00') || ' ' || NEW.currency
|| COALESCE(' - ' || NULLIF(btrim(NEW.description), ''), ''),
300
)
);
RETURN NEW;
END;
$function$;

CREATE TRIGGER transactions_log_activity
AFTER INSERT ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.log_transaction_activity();

CREATE FUNCTION public.log_profile_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_changed text[] := ARRAY[]::text[];
BEGIN
IF NEW.phone IS DISTINCT FROM OLD.phone THEN v_changed := v_changed || 'phone number'::text; END IF;
IF NEW.occupation IS DISTINCT FROM OLD.occupation THEN v_changed := v_changed || 'occupation'::text; END IF;
IF NEW.nationality IS DISTINCT FROM OLD.nationality THEN v_changed := v_changed || 'nationality'::text; END IF;
IF NEW.address IS DISTINCT FROM OLD.address THEN v_changed := v_changed || 'address'::text; END IF;
IF NEW.city IS DISTINCT FROM OLD.city THEN v_changed := v_changed || 'city'::text; END IF;
IF NEW.state IS DISTINCT FROM OLD.state THEN v_changed := v_changed || 'state'::text; END IF;
IF NEW.avatar_path IS DISTINCT FROM OLD.avatar_path THEN v_changed := v_changed || 'profile photo'::text; END IF;
IF NEW.card_style IS DISTINCT FROM OLD.card_style THEN v_changed := v_changed || 'card design'::text; END IF;

IF cardinality(v_changed) > 0 THEN
INSERT INTO public.user_activity (user_id, kind, description)
VALUES (NEW.id, 'profile_updated', 'Updated ' || array_to_string(v_changed, ', '));
END IF;
RETURN NEW;
END;
$function$;

CREATE TRIGGER profiles_log_activity
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.log_profile_activity();

REVOKE EXECUTE ON FUNCTION public.start_user_session(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.touch_user_session(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_user_activity(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.log_transaction_activity() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_profile_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_user_session(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.touch_user_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_user_activity(uuid, text, text) TO authenticated;
