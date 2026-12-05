CREATE OR REPLACE FUNCTION public.claim_app_auth_attempt_v1(_key_hash text, _limit integer, _window_minutes integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF length(_key_hash) <> 64 OR _limit < 1 OR _limit > 100 OR _window_minutes < 1 OR _window_minutes > 1440 THEN RAISE EXCEPTION 'Invalid attempt parameters'; END IF;
 INSERT INTO public.app_auth_attempts(key_hash) VALUES (_key_hash)
 ON CONFLICT (key_hash) DO UPDATE SET
 attempts = CASE WHEN app_auth_attempts.window_start <= now() - make_interval(mins => _window_minutes) THEN 1 ELSE app_auth_attempts.attempts + 1 END,
 window_start = CASE WHEN app_auth_attempts.window_start <= now() - make_interval(mins => _window_minutes) THEN now() ELSE app_auth_attempts.window_start END
 RETURNING attempts INTO n;
 RETURN n <= _limit;
END $$;
REVOKE ALL ON FUNCTION public.claim_app_auth_attempt_v1(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_app_auth_attempt_v1(text, integer, integer) TO service_role;
CREATE OR REPLACE FUNCTION public.register_app_auth_session(_hash text, _user_id uuid, _expires_at timestamptz, _max_sessions integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE status_value text; active_count integer;
BEGIN
 IF length(_hash) <> 64 OR _max_sessions < 1 OR _max_sessions > 10 OR _expires_at <= now() OR _expires_at > now() + interval '8 hours' THEN RAISE EXCEPTION 'Invalid session parameters'; END IF;
 SELECT status INTO status_value FROM public.profiles WHERE id = _user_id FOR UPDATE;
 IF NOT FOUND OR status_value <> 'active' THEN RETURN false; END IF;
 SELECT count(*) INTO active_count FROM public.app_auth_sessions WHERE user_id = _user_id AND revoked_at IS NULL AND expires_at > now();
 IF active_count >= _max_sessions THEN RETURN false; END IF;
 INSERT INTO public.app_auth_sessions(session_hash, user_id, expires_at) VALUES (_hash, _user_id, _expires_at);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.register_app_auth_session(text, uuid, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_app_auth_session(text, uuid, timestamptz, integer) TO service_role;