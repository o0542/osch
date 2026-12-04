CREATE TABLE public.app_auth_sessions (
 session_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_auth_sessions TO service_role;
ALTER TABLE public.app_auth_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX app_auth_sessions_user_idx ON public.app_auth_sessions(user_id);
CREATE INDEX app_auth_sessions_expiry_idx ON public.app_auth_sessions(expires_at);
CREATE TABLE public.app_auth_attempts (
 key_hash text PRIMARY KEY,
 window_start timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_auth_attempts TO service_role;
ALTER TABLE public.app_auth_attempts ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.app_auth_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER app_auth_sessions_updated BEFORE UPDATE ON public.app_auth_sessions FOR EACH ROW EXECUTE FUNCTION public.app_auth_updated_at();
CREATE TRIGGER app_auth_attempts_updated BEFORE UPDATE ON public.app_auth_attempts FOR EACH ROW EXECUTE FUNCTION public.app_auth_updated_at();
CREATE OR REPLACE FUNCTION public.claim_app_auth_attempt(_key_hash text, _limit integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF length(_key_hash) <> 64 OR _limit < 1 OR _limit > 100 THEN RAISE EXCEPTION 'Invalid attempt parameters'; END IF;
 INSERT INTO public.app_auth_attempts(key_hash) VALUES (_key_hash)
 ON CONFLICT (key_hash) DO UPDATE SET
 attempts = CASE WHEN app_auth_attempts.window_start <= now() - interval '15 minutes' THEN 1 ELSE app_auth_attempts.attempts + 1 END,
 window_start = CASE WHEN app_auth_attempts.window_start <= now() - interval '15 minutes' THEN now() ELSE app_auth_attempts.window_start END
 RETURNING attempts INTO n;
 RETURN n <= _limit;
END $$;
REVOKE ALL ON FUNCTION public.claim_app_auth_attempt(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_app_auth_attempt(text, integer) TO service_role;