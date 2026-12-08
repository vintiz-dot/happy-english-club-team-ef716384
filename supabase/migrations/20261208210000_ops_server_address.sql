-- Admin > Fix it, the lesson server's update command (owner, 8 Dec 2026, at the versions panel: "what?"). The page
-- asked the owner to type the server's address before it would show the command. Now the server's own check-in
-- records the address it called from, and the page fills it in: nothing is typed.
--
--   ops_server_checkins.addr   The address the server last checked in from (the request's client address, as
--                              Supabase passes it on), or null when not known. Admins read it, like the rest of the
--                              row. It is not in the public repository and is kept only here.
--   ops_server_checkin(...)    Unchanged for the server; it also records addr. A check-in with no address keeps the
--                              one before.
--
-- Safe to run twice. Needs the server check-in (20261208160000).

DO $pre$
BEGIN
  IF to_regclass('public.ops_server_checkins') IS NULL
     OR to_regprocedure('public.ops_server_checkin(text,text,timestamptz,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261208160000_ops_server_checkin.sql first';
  END IF;
END
$pre$;

BEGIN;

ALTER TABLE public.ops_server_checkins ADD COLUMN IF NOT EXISTS addr inet;

-- The caller's address: Cloudflare's own header first (Supabase's API sits behind it), else the first in the
-- forwarded list. Anything that is not an address gives null.
CREATE OR REPLACE FUNCTION public.ops__caller_addr()
RETURNS inet
LANGUAGE plpgsql STABLE SET search_path = public AS $f$
DECLARE
  h jsonb;
  a text;
BEGIN
  BEGIN
    h := NULLIF(current_setting('request.headers', true), '')::jsonb;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  a := btrim(COALESCE(NULLIF(h->>'cf-connecting-ip', ''), split_part(COALESCE(h->>'x-forwarded-for', ''), ',', 1)));
  IF a = '' OR length(a) > 64 THEN RETURN NULL; END IF;
  BEGIN
    RETURN a::inet;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
END
$f$;
REVOKE ALL ON FUNCTION public.ops__caller_addr() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_checkin(
  p_server text, p_version text, p_started_at timestamptz, p_state text, p_detail jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_addr inet := public.ops__caller_addr();
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only the lesson server (an admin account) checks in' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_server IS NULL OR p_server !~ '^[a-z][a-z0-9-]{1,39}$' THEN RAISE EXCEPTION 'Name the server'; END IF;
  IF p_state IS NULL OR p_state NOT IN ('idle', 'working', 'stopping') THEN RAISE EXCEPTION 'State is idle, working or stopping'; END IF;
  IF p_detail IS NOT NULL AND (jsonb_typeof(p_detail) <> 'object' OR pg_column_size(p_detail) > 2048) THEN
    RAISE EXCEPTION 'Detail is a small object';
  END IF;
  INSERT INTO public.ops_server_checkins (server, user_id, version, started_at, last_seen, state, detail, addr)
  VALUES (p_server, auth.uid(), left(p_version, 80), p_started_at, now(), p_state, COALESCE(p_detail, '{}'::jsonb), v_addr)
  ON CONFLICT (server) DO UPDATE
    SET user_id = EXCLUDED.user_id, version = EXCLUDED.version, started_at = EXCLUDED.started_at,
        last_seen = EXCLUDED.last_seen, state = EXCLUDED.state, detail = EXCLUDED.detail,
        addr = COALESCE(EXCLUDED.addr, public.ops_server_checkins.addr);
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_checkin(text, text, timestamptz, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_checkin(text, text, timestamptz, text, jsonb) TO authenticated;

COMMIT;
