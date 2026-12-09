-- Lesson reports reach parents as free phone alerts (owner, 9 Dec 2026, card: "Free: family page + phone alerts",
-- instead of paying Zalo 2.5M VND a year for template messages).
--
-- Each child already has a secret page, /r/<token> (report_parent_links, 20261209200000). The school sends that link
-- to the family ONCE (Admin > Fix it > "Parent report pages", Send on Zalo). On the page a parent taps "Turn on
-- alerts"; from then on, every approved report of that child pings their phone (Web Push: free, no phone number, no
-- Zalo plan). The edge function parent-push does the sending; this file keeps the state.
--
--   report_parent_links.last_seen_at  When a parent last opened the page (at most once per 10 minutes), so the school
--                                     sees who has it.
--   parent_push_keys        One row, service role only: the school's VAPID key pair (made by parent-push the first
--                           time it is asked; the private half never leaves the database and the function).
--   parent_push_subs        One row per (child, phone): where the push service delivers. One phone may hold two
--                           siblings' pages, so the key is (student_id, endpoint). Service role only; endpoints are
--                           limited to the big push services so the function never posts anywhere else.
--   parent_push_sends       One row per (report, child), made when the child's part is written by an approval and
--                           the child has at least one phone. A re-approval writes nothing new (ON CONFLICT DO NOTHING).
--   parent_link_seen(token, endpoint)            anon: notes the visit; says whether THIS phone has alerts on.
--   parent_push_subscribe / _unsubscribe(token, ...)  anon: the page's Turn on / Turn off.
--   parent_links_overview() / parent_link_for_student(student)  admin: the Fix it list and a child's link.
--   parent_push_claim / parent_push_done                       service role: the sender's side.
--
-- Nothing here sends anything, and an approval never fails because of alerts: the queueing trigger swallows its own
-- errors with a warning. Zalo's tables and functions (20261209200000) are left as they are, off.

-- ------------------------------------------------------------------ visits

ALTER TABLE public.report_parent_links ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

-- ------------------------------------------------------------------ the school's key (service role only)

CREATE TABLE IF NOT EXISTS public.parent_push_keys (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  public_key text NOT NULL CHECK (public_key ~ '^[A-Za-z0-9_-]{87}$'),
  private_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.parent_push_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_push_keys FROM anon, authenticated;
GRANT ALL ON public.parent_push_keys TO service_role;

-- ------------------------------------------------------------------ phones

-- The same hosts as allowedEndpoint in supabase/functions/_lib/web-push.ts: change both together.
CREATE OR REPLACE FUNCTION public.parent_push_endpoint_ok(p text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $f$
  SELECT p IS NOT NULL AND length(p) <= 1000 AND p ~ (
    '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
    || '|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com'
    || '|[a-z0-9-]+\.notify\.windows\.com)/')
$f$;
GRANT EXECUTE ON FUNCTION public.parent_push_endpoint_ok(text) TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.parent_push_subs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  endpoint text NOT NULL CHECK (public.parent_push_endpoint_ok(endpoint)),
  p256dh text NOT NULL CHECK (p256dh ~ '^[A-Za-z0-9_-]{87,88}=?$'),
  auth text NOT NULL CHECK (auth ~ '^[A-Za-z0-9_-]{22,24}=*$'),
  device text CHECK (device IS NULL OR length(device) <= 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_ok_at timestamptz,
  fails integer NOT NULL DEFAULT 0,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 300),
  CONSTRAINT parent_push_subs_once UNIQUE (student_id, endpoint)
);
ALTER TABLE public.parent_push_subs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_push_subs FROM anon, authenticated;
GRANT ALL ON public.parent_push_subs TO service_role;

-- ------------------------------------------------------------------ the queue

CREATE TABLE IF NOT EXISTS public.parent_push_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sending', 'sent', 'failed', 'expired')),
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  phones integer,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  CONSTRAINT parent_push_sends_once UNIQUE (report_id, student_id)
);
CREATE INDEX IF NOT EXISTS parent_push_sends_state ON public.parent_push_sends (state, next_try_at);
ALTER TABLE public.parent_push_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS parent_push_sends_admin_read ON public.parent_push_sends;
CREATE POLICY parent_push_sends_admin_read ON public.parent_push_sends FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
GRANT SELECT ON public.parent_push_sends TO authenticated;
GRANT ALL ON public.parent_push_sends TO service_role;

-- Queued when a child's part is written by an approval, if the child has a phone with alerts on. Never stops the
-- approval. Only lessons of the last 3 days: a report approved again long after its lesson is not news.
CREATE OR REPLACE FUNCTION public.parent_push_sends__queue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.parent_push_subs WHERE student_id = NEW.student_id)
       AND EXISTS (SELECT 1 FROM public.lesson_reports r JOIN public.sessions s ON s.id = r.session_id
                    WHERE r.id = NEW.report_id AND s.date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 3) THEN
      INSERT INTO public.parent_push_sends (report_id, student_id)
      VALUES (NEW.report_id, NEW.student_id)
      ON CONFLICT ON CONSTRAINT parent_push_sends_once DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'parent alert queue: %', SQLERRM;
  END;
  RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS parent_push_sends__queue ON public.lesson_report_students;
CREATE TRIGGER parent_push_sends__queue AFTER INSERT ON public.lesson_report_students
  FOR EACH ROW EXECUTE FUNCTION public.parent_push_sends__queue();

-- ------------------------------------------------------------------ the parent's page (anon, by the secret link)

CREATE OR REPLACE FUNCTION public.parent_link_student(p_token text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT l.student_id FROM public.report_parent_links l WHERE p_token ~ '^[0-9a-f]{32}$' AND l.token = p_token
$f$;
REVOKE ALL ON FUNCTION public.parent_link_student(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_student(text) TO service_role;

-- The page opened: noted at most once per 10 minutes. alerts_on: this phone (its endpoint) gets this child's alerts.
CREATE OR REPLACE FUNCTION public.parent_link_seen(p_token text, p_endpoint text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid := public.parent_link_student(p_token);
BEGIN
  IF v_student IS NULL THEN RETURN jsonb_build_object('ok', false); END IF;
  UPDATE public.report_parent_links SET last_seen_at = now()
   WHERE student_id = v_student AND (last_seen_at IS NULL OR last_seen_at < now() - interval '10 minutes');
  RETURN jsonb_build_object('ok', true,
    'alerts_on', p_endpoint IS NOT NULL AND EXISTS (SELECT 1 FROM public.parent_push_subs
                                                     WHERE student_id = v_student AND endpoint = p_endpoint));
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_seen(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_seen(text, text) TO anon, authenticated, service_role;

-- Turn on alerts on this phone. At most 10 phones per child (the oldest goes).
CREATE OR REPLACE FUNCTION public.parent_push_subscribe(p_token text, p_endpoint text, p_p256dh text, p_auth text,
  p_device text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid := public.parent_link_student(p_token);
BEGIN
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.parent_push_endpoint_ok(p_endpoint) THEN
    RAISE EXCEPTION 'This browser''s alert address is not one the school sends to' USING ERRCODE = '22023';
  END IF;
  IF coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87,88}=?$' OR coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22,24}=*$' THEN
    RAISE EXCEPTION 'The phone''s alert keys look wrong' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.parent_push_subs (student_id, endpoint, p256dh, auth, device)
  VALUES (v_student, p_endpoint, p_p256dh, p_auth, left(nullif(trim(coalesce(p_device, '')), ''), 40))
  ON CONFLICT ON CONSTRAINT parent_push_subs_once
  DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, device = EXCLUDED.device, fails = 0, last_error = NULL;
  DELETE FROM public.parent_push_subs
   WHERE student_id = v_student
     AND id NOT IN (SELECT id FROM public.parent_push_subs WHERE student_id = v_student ORDER BY created_at DESC, id LIMIT 10);
  RETURN jsonb_build_object('ok', true, 'alerts_on', true);
END $f$;
REVOKE ALL ON FUNCTION public.parent_push_subscribe(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_push_subscribe(text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.parent_push_unsubscribe(p_token text, p_endpoint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid := public.parent_link_student(p_token);
BEGIN
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  DELETE FROM public.parent_push_subs WHERE student_id = v_student AND endpoint = p_endpoint;
  RETURN jsonb_build_object('ok', true, 'alerts_on', false);
END $f$;
REVOKE ALL ON FUNCTION public.parent_push_unsubscribe(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_push_unsubscribe(text, text) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------ admin

-- Every active child with a family: their page (if made), when it was last opened, how many phones get alerts.
CREATE OR REPLACE FUNCTION public.parent_links_overview()
RETURNS TABLE (student_id uuid, full_name text, family_name text, class_names text, token text,
               last_seen_at timestamptz, phones integer, last_alert_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
#variable_conflict use_column
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can see the parent report pages' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT s.id, s.full_name::text, f.name::text,
         (SELECT string_agg(DISTINCT c.name::text, ', ')
            FROM public.enrollments e JOIN public.classes c ON c.id = e.class_id
           WHERE e.student_id = s.id AND e.start_date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
             AND (e.end_date IS NULL OR e.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)),
         l.token, l.last_seen_at,
         (SELECT count(*)::integer FROM public.parent_push_subs p WHERE p.student_id = s.id),
         (SELECT max(x.sent_at) FROM public.parent_push_sends x WHERE x.student_id = s.id AND x.state = 'sent')
    FROM public.students s
    LEFT JOIN public.families f ON f.id = s.family_id
    LEFT JOIN public.report_parent_links l ON l.student_id = s.id
   WHERE s.is_active
   ORDER BY f.name NULLS LAST, s.full_name;
END $f$;
REVOKE ALL ON FUNCTION public.parent_links_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_links_overview() TO authenticated;

-- A child's page link (made the first time).
CREATE OR REPLACE FUNCTION public.parent_link_for_student(p_student uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can make a parent report page' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student) THEN
    RAISE EXCEPTION 'No such student' USING ERRCODE = 'P0002';
  END IF;
  RETURN public.report_parent_link_token(p_student);
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_for_student(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_link_for_student(uuid) TO authenticated;

-- A new secret for a child (the old link stops working), e.g. a link forwarded to the wrong person. The phones that
-- turned alerts on with the old link stop getting them too. (20261209200000's version, plus the phones.)
CREATE OR REPLACE FUNCTION public.report_parent_link_renew(p_student uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can renew a parent link' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.parent_push_subs WHERE student_id = p_student;
  UPDATE public.report_parent_links SET token = replace(gen_random_uuid()::text, '-', ''), created_at = now(),
         last_seen_at = NULL
   WHERE student_id = p_student;
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_link_renew(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_parent_link_renew(uuid) TO authenticated;

-- ------------------------------------------------------------------ the sender's side (service role)

-- Up to p_limit alerts to send now, each marked 'sending', with the child's phones. Housekeeping first:
-- waiting more than 48 h: expired; 'sending' for more than 15 min (the function stopped mid-way): failed;
-- no phone any more: failed with why.
CREATE OR REPLACE FUNCTION public.parent_push_claim(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_out jsonb := '[]'::jsonb; r record; v_subs jsonb;
BEGIN
  UPDATE public.parent_push_sends SET state = 'expired', last_error = coalesce(last_error, 'Could not be sent within 48 hours')
   WHERE state = 'waiting' AND queued_at < now() - interval '48 hours';
  UPDATE public.parent_push_sends
     SET state = 'failed', last_error = 'The send was interrupted; it may or may not have arrived.'
   WHERE state = 'sending' AND claimed_at < now() - interval '15 minutes';

  FOR r IN
    SELECT x.id, x.report_id, x.student_id, s.full_name, c.name AS class_name, ss.date AS lesson_date
      FROM public.parent_push_sends x
      JOIN public.students s ON s.id = x.student_id
      JOIN public.lesson_reports rp ON rp.id = x.report_id
      JOIN public.sessions ss ON ss.id = rp.session_id
      LEFT JOIN public.classes c ON c.id = ss.class_id
     WHERE x.state = 'waiting' AND x.next_try_at <= now()
     ORDER BY x.queued_at
     LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
     FOR UPDATE OF x SKIP LOCKED
  LOOP
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)
                              ORDER BY p.created_at), '[]'::jsonb)
      INTO v_subs FROM public.parent_push_subs p WHERE p.student_id = r.student_id;
    IF jsonb_array_length(v_subs) = 0 THEN
      UPDATE public.parent_push_sends SET state = 'failed', last_error = 'No phone has alerts on for this child any more'
       WHERE id = r.id;
      CONTINUE;
    END IF;
    UPDATE public.parent_push_sends SET state = 'sending', claimed_at = now(), attempts = attempts + 1 WHERE id = r.id;
    v_out := v_out || jsonb_build_object(
      'id', r.id, 'report_id', r.report_id, 'student_name', r.full_name, 'class_name', coalesce(r.class_name, ''),
      'lesson_date', to_char(r.lesson_date, 'YYYY-MM-DD'), 'token', public.report_parent_link_token(r.student_id),
      'subs', v_subs);
  END LOOP;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.parent_push_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_push_claim(integer) TO service_role;

-- What the push services answered for one alert. p_ok: phones that took it; p_gone: phones that dropped alerts
-- (404/410: deleted); p_bad: other refusals (a phone refused 10 times in a row is deleted). Any phone took it: sent.
-- Otherwise p_retry (network, service busy) tries again later, up to 5 times; else failed with why.
CREATE OR REPLACE FUNCTION public.parent_push_done(p_id uuid, p_ok uuid[], p_gone uuid[], p_bad uuid[],
  p_error text DEFAULT NULL, p_retry boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  DELETE FROM public.parent_push_subs WHERE id = ANY (coalesce(p_gone, '{}'));
  UPDATE public.parent_push_subs SET last_ok_at = now(), fails = 0, last_error = NULL WHERE id = ANY (coalesce(p_ok, '{}'));
  UPDATE public.parent_push_subs SET fails = fails + 1, last_error = left(p_error, 300) WHERE id = ANY (coalesce(p_bad, '{}'));
  DELETE FROM public.parent_push_subs WHERE id = ANY (coalesce(p_bad, '{}')) AND fails >= 10;

  IF coalesce(cardinality(p_ok), 0) > 0 THEN
    UPDATE public.parent_push_sends SET state = 'sent', sent_at = now(), phones = cardinality(p_ok), last_error = NULL
     WHERE id = p_id AND state = 'sending';
  ELSIF p_retry THEN
    UPDATE public.parent_push_sends
       SET state = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'waiting' END,
           next_try_at = now() + make_interval(mins => 5 * attempts), last_error = left(p_error, 500)
     WHERE id = p_id AND state = 'sending';
  ELSE
    UPDATE public.parent_push_sends
       SET state = 'failed', last_error = left(coalesce(p_error, 'No phone took the alert'), 500)
     WHERE id = p_id AND state = 'sending';
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.parent_push_done(uuid, uuid[], uuid[], uuid[], text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_push_done(uuid, uuid[], uuid[], uuid[], text, boolean) TO service_role;

-- ------------------------------------------------------------------ the timer
-- Every minute, ONLY when an alert is waiting (one cheap EXISTS otherwise). The runner token is read at run time.
-- Skipped with a NOTICE where pg_cron / pg_net / the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'parent alerts: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('parent-push'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'parent-push',
    '* * * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/parent-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 60000)
    where exists (select 1 from public.parent_push_sends where state = 'waiting' and next_try_at <= now());
    $cmd$);
END
$do$;
