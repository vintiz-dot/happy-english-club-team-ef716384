-- Lesson reports to parents by Zalo (owner, 9 Dec 2026: "build my zalo oa account to automatically send reports to
-- parents when lesson reports are ready"; card 9 Dec 02:37Z: "Phone-number messages (ZNS)").
--
-- When a teacher approves a lesson report, each child in it gets one Zalo template message (ZNS, now called ZBS
-- Template Message) on the family's Zalo number, with a button that opens THAT child's reports through a secret
-- link (/r/<token>), no sign-in. The edge function zalo-reports does the sending; this file keeps the state.
--
--   families.zalo_phone        The number the message goes to, 84xxxxxxxxx. Typed by an admin (zalo_family_set).
--   families.zalo_reports_off  The family asked not to get them.
--   zalo_oa                    One row, read by the service role only: the Zalo app's id and secret, the OA's tokens
--                              (the refresh token is single-use, so only one refresh runs at a time:
--                              zalo_claim_refresh), the approved template's id, the mode and the test number.
--                              mode: off (nothing is queued), test (each report's FIRST child only, and to the test
--                              number, never to a parent), live (to parents).
--   zalo_report_sends          One row per (report, child), made when the child's part is written by an approval
--                              while the mode is not off. A re-approval writes the parts again: ON CONFLICT DO NOTHING,
--                              so a parent never gets the same lesson twice. A row waits up to 48 hours for a number.
--   report_parent_links        One secret per child (32 hex), made the first time a message needs it.
--   lesson_reports_by_parent_link(token, limit, before)  anon: the rows get_lesson_reports_for_student returns, for the
--                              link's child. The SELECT is that function's (20261121131000), so a family reads exactly
--                              what it reads signed in: the class part and THIS child's part, cleaned the same way.
--   parent_link_child(token)   anon: the child's name, for the page's heading.
--   lesson_report_file_by_link(token, kind, id)  service role (lesson-report-file): lesson_report_file's rules for the
--                              link's child.
--
-- Nothing here sends anything, and an approval never fails because of Zalo: the queueing trigger swallows its own
-- errors with a warning.

-- ------------------------------------------------------------------ numbers

ALTER TABLE public.families ADD COLUMN IF NOT EXISTS zalo_phone text;
ALTER TABLE public.families ADD COLUMN IF NOT EXISTS zalo_reports_off boolean NOT NULL DEFAULT false;
ALTER TABLE public.families DROP CONSTRAINT IF EXISTS families_zalo_phone_shape;
ALTER TABLE public.families ADD CONSTRAINT families_zalo_phone_shape
  CHECK (zalo_phone IS NULL OR zalo_phone ~ '^84[1-9][0-9]{8}$');

-- '0912 345 678', '+84 912345678', '84912345678', '912345678' -> '84912345678'. Anything else: NULL.
CREATE OR REPLACE FUNCTION public.zalo_phone_normal(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT CASE
    WHEN d ~ '^0[1-9][0-9]{8}$' THEN '84' || substr(d, 2)
    WHEN d ~ '^84[1-9][0-9]{8}$' THEN d
    WHEN d ~ '^[1-9][0-9]{8}$' THEN '84' || d
    ELSE NULL END
  FROM (SELECT regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') AS d) x
$f$;
GRANT EXECUTE ON FUNCTION public.zalo_phone_normal(text) TO authenticated, service_role;

-- ------------------------------------------------------------------ the connection (service role only)

CREATE TABLE IF NOT EXISTS public.zalo_oa (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  app_id text CHECK (app_id IS NULL OR app_id ~ '^[0-9]{6,25}$'),
  app_secret text CHECK (app_secret IS NULL OR length(app_secret) BETWEEN 8 AND 200),
  oa_id text CHECK (oa_id IS NULL OR length(oa_id) <= 40),
  access_token text,
  access_expires_at timestamptz,
  refresh_token text,
  refresh_expires_at timestamptz,
  refresh_claimed_until timestamptz,
  oauth_state text,
  oauth_verifier text,
  oauth_redirect text,
  oauth_started_at timestamptz,
  connected_at timestamptz,
  connected_by uuid,
  template_id text CHECK (template_id IS NULL OR template_id ~ '^[0-9]{1,20}$'),
  mode text NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'test', 'live')),
  test_phone text CHECK (test_phone IS NULL OR test_phone ~ '^84[1-9][0-9]{8}$'),
  link_base text NOT NULL DEFAULT 'https://happy-class-mate.pages.dev'
    CHECK (link_base ~ '^https://[a-z0-9.-]+(/[A-Za-z0-9._/-]*)?$' AND link_base !~ '/$'),
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  last_error_at timestamptz,
  last_run_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.zalo_oa (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.zalo_oa ENABLE ROW LEVEL SECURITY;
-- No policy: secrets and tokens. Admins see what zalo_reports_status() tells them.
REVOKE ALL ON public.zalo_oa FROM anon, authenticated;
GRANT ALL ON public.zalo_oa TO service_role;

-- ------------------------------------------------------------------ the parent's link

CREATE TABLE IF NOT EXISTS public.report_parent_links (
  student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{32}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.report_parent_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_parent_links FROM anon, authenticated;
GRANT ALL ON public.report_parent_links TO service_role;

CREATE OR REPLACE FUNCTION public.report_parent_link_token(p_student uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v text;
BEGIN
  SELECT token INTO v FROM public.report_parent_links WHERE student_id = p_student;
  IF v IS NOT NULL THEN RETURN v; END IF;
  INSERT INTO public.report_parent_links (student_id, token)
  VALUES (p_student, replace(gen_random_uuid()::text, '-', ''))
  ON CONFLICT (student_id) DO NOTHING;
  SELECT token INTO v FROM public.report_parent_links WHERE student_id = p_student;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_link_token(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_parent_link_token(uuid) TO service_role;

-- ------------------------------------------------------------------ the queue

CREATE TABLE IF NOT EXISTS public.zalo_report_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'waiting'
    CHECK (state IN ('waiting', 'sending', 'sent', 'test_sent', 'test_skipped', 'failed', 'turned_off', 'expired')),
  mode text CHECK (mode IS NULL OR mode IN ('test', 'live')),
  sent_to_tail text CHECK (sent_to_tail IS NULL OR sent_to_tail ~ '^[0-9]{3}$'),
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  zalo_msg_id text CHECK (zalo_msg_id IS NULL OR length(zalo_msg_id) <= 100),
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  CONSTRAINT zalo_report_sends_once UNIQUE (report_id, student_id)
);
CREATE INDEX IF NOT EXISTS zalo_report_sends_state ON public.zalo_report_sends (state, next_try_at);
CREATE INDEX IF NOT EXISTS zalo_report_sends_queued ON public.zalo_report_sends (queued_at DESC);
ALTER TABLE public.zalo_report_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_report_sends_admin_read ON public.zalo_report_sends;
CREATE POLICY zalo_report_sends_admin_read ON public.zalo_report_sends FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
GRANT SELECT ON public.zalo_report_sends TO authenticated;
GRANT ALL ON public.zalo_report_sends TO service_role;

-- Queued when a child's part is written by an approval. Never stops the approval.
CREATE OR REPLACE FUNCTION public.zalo_report_sends__queue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  BEGIN
    IF (SELECT mode FROM public.zalo_oa WHERE id = 1) IN ('test', 'live')
       -- a report approved again long after its lesson is not news: only lessons of the last 3 days
       AND EXISTS (SELECT 1 FROM public.lesson_reports r JOIN public.sessions s ON s.id = r.session_id
                    WHERE r.id = NEW.report_id AND s.date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 3) THEN
      INSERT INTO public.zalo_report_sends (report_id, student_id)
      VALUES (NEW.report_id, NEW.student_id)
      ON CONFLICT ON CONSTRAINT zalo_report_sends_once DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo report queue: %', SQLERRM;
  END;
  RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS zalo_report_sends__queue ON public.lesson_report_students;
CREATE TRIGGER zalo_report_sends__queue AFTER INSERT ON public.lesson_report_students
  FOR EACH ROW EXECUTE FUNCTION public.zalo_report_sends__queue();

-- ------------------------------------------------------------------ admin

CREATE OR REPLACE FUNCTION public.zalo__admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$f$ SELECT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) $f$;
REVOKE ALL ON FUNCTION public.zalo__admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo__admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.zalo_reports_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE z public.zalo_oa%ROWTYPE;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can see the Zalo connection' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO z FROM public.zalo_oa WHERE id = 1;
  RETURN jsonb_build_object(
    'app_id', z.app_id,
    'has_secret', z.app_secret IS NOT NULL,
    'connected', z.refresh_token IS NOT NULL,
    'oa_id', z.oa_id,
    'connected_at', z.connected_at,
    'refresh_expires_at', z.refresh_expires_at,
    'template_id', z.template_id,
    'mode', z.mode,
    'test_phone', z.test_phone,
    'link_base', z.link_base,
    'last_error', z.last_error,
    'last_error_at', z.last_error_at,
    'last_run_at', z.last_run_at,
    'waiting', (SELECT count(*) FROM public.zalo_report_sends WHERE state IN ('waiting', 'sending')),
    'sent_7d', (SELECT count(*) FROM public.zalo_report_sends WHERE state IN ('sent', 'test_sent') AND sent_at > now() - interval '7 days'),
    'failed_7d', (SELECT count(*) FROM public.zalo_report_sends WHERE state IN ('failed', 'expired') AND queued_at > now() - interval '7 days'),
    'families', (SELECT count(*) FROM public.families f WHERE f.is_active
                   AND EXISTS (SELECT 1 FROM public.students s WHERE s.family_id = f.id AND s.is_active)),
    'families_with_number', (SELECT count(*) FROM public.families f WHERE f.is_active AND f.zalo_phone IS NOT NULL
                   AND NOT f.zalo_reports_off
                   AND EXISTS (SELECT 1 FROM public.students s WHERE s.family_id = f.id AND s.is_active)));
END $f$;
REVOKE ALL ON FUNCTION public.zalo_reports_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_reports_status() TO authenticated;

-- NULL leaves a setting as it is; '' clears it (not the link base, which falls back to the app's address).
CREATE OR REPLACE FUNCTION public.zalo_reports_save(
  p_app_id text DEFAULT NULL, p_app_secret text DEFAULT NULL, p_template_id text DEFAULT NULL,
  p_test_phone text DEFAULT NULL, p_link_base text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_phone text; v_app text;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_test_phone IS NOT NULL AND trim(p_test_phone) <> '' THEN
    v_phone := public.zalo_phone_normal(p_test_phone);
    IF v_phone IS NULL THEN RAISE EXCEPTION 'That test number does not look like a Vietnamese phone number' USING ERRCODE = '22023'; END IF;
  END IF;
  SELECT app_id INTO v_app FROM public.zalo_oa WHERE id = 1;
  UPDATE public.zalo_oa SET
    app_id = CASE WHEN p_app_id IS NULL THEN app_id ELSE nullif(trim(p_app_id), '') END,
    app_secret = CASE WHEN p_app_secret IS NULL THEN app_secret ELSE nullif(trim(p_app_secret), '') END,
    template_id = CASE WHEN p_template_id IS NULL THEN template_id ELSE nullif(trim(p_template_id), '') END,
    test_phone = CASE WHEN p_test_phone IS NULL THEN test_phone ELSE v_phone END,
    link_base = CASE WHEN p_link_base IS NULL THEN link_base
                     WHEN trim(p_link_base) = '' THEN 'https://happy-class-mate.pages.dev'
                     ELSE rtrim(trim(p_link_base), '/') END,
    updated_at = now()
  WHERE id = 1;
  -- Another Zalo app: the old OA tokens belong to the old app.
  IF p_app_id IS NOT NULL AND nullif(trim(p_app_id), '') IS DISTINCT FROM v_app THEN
    UPDATE public.zalo_oa SET access_token = NULL, access_expires_at = NULL, refresh_token = NULL,
      refresh_expires_at = NULL, connected_at = NULL, oa_id = NULL, mode = 'off' WHERE id = 1;
  END IF;
  RETURN public.zalo_reports_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_reports_save(text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_reports_save(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.zalo_reports_set_mode(p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE z public.zalo_oa%ROWTYPE;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can turn Zalo reports on or off' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_mode NOT IN ('off', 'test', 'live') THEN RAISE EXCEPTION 'mode is off, test or live' USING ERRCODE = '22023'; END IF;
  SELECT * INTO z FROM public.zalo_oa WHERE id = 1;
  IF p_mode <> 'off' AND (z.refresh_token IS NULL OR z.template_id IS NULL) THEN
    RAISE EXCEPTION 'Connect the Zalo account and enter the approved message number (template ID) first' USING ERRCODE = '22023';
  END IF;
  IF p_mode = 'test' AND z.test_phone IS NULL THEN
    RAISE EXCEPTION 'Enter your own number for test messages first' USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_oa SET mode = p_mode, updated_at = now() WHERE id = 1;
  -- Switching mode starts fresh: what waited under the old mode is not sent under the new one.
  IF p_mode IS DISTINCT FROM z.mode THEN
    UPDATE public.zalo_report_sends SET state = 'expired', last_error = 'Waiting when the mode changed'
     WHERE state = 'waiting';
  END IF;
  RETURN public.zalo_reports_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_reports_set_mode(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_reports_set_mode(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.zalo_family_set(p_family uuid, p_phone text, p_off boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_phone text;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change a family''s Zalo number' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_phone IS NOT NULL AND trim(p_phone) <> '' THEN
    v_phone := public.zalo_phone_normal(p_phone);
    IF v_phone IS NULL THEN RAISE EXCEPTION 'That does not look like a Vietnamese phone number' USING ERRCODE = '22023'; END IF;
  END IF;
  UPDATE public.families SET
    zalo_phone = CASE WHEN p_phone IS NULL THEN zalo_phone ELSE v_phone END,
    zalo_reports_off = coalesce(p_off, zalo_reports_off),
    updated_at = now()
  WHERE id = p_family;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such family' USING ERRCODE = 'P0002'; END IF;
  RETURN (SELECT jsonb_build_object('id', id, 'zalo_phone', zalo_phone, 'zalo_reports_off', zalo_reports_off)
            FROM public.families WHERE id = p_family);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_family_set(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_family_set(uuid, text, boolean) TO authenticated;

-- Admin: a failed or expired message goes again (once the mode is test or live).
CREATE OR REPLACE FUNCTION public.zalo_report_send_again(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can send a report again' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.zalo_report_sends
     SET state = 'waiting', attempts = 0, next_try_at = now(), queued_at = now(), last_error = NULL, claimed_at = NULL
   WHERE id = p_id AND state IN ('failed', 'expired', 'turned_off', 'test_skipped');
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'why', 'Already sent or on its way'); END IF;
  RETURN jsonb_build_object('ok', true);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_report_send_again(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_report_send_again(uuid) TO authenticated;

-- Admin: a new secret for a child (the old link stops working), e.g. a link forwarded to the wrong person.
CREATE OR REPLACE FUNCTION public.report_parent_link_renew(p_student uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can renew a parent link' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.report_parent_links SET token = replace(gen_random_uuid()::text, '-', ''), created_at = now()
   WHERE student_id = p_student;
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_link_renew(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_parent_link_renew(uuid) TO authenticated;

-- ------------------------------------------------------------------ the sender's side (service role)

-- One refresh at a time: the refresh token works once. Returns the app and refresh token while this caller holds
-- the claim for 60 seconds, or NULL.
CREATE OR REPLACE FUNCTION public.zalo_claim_refresh()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE z public.zalo_oa%ROWTYPE;
BEGIN
  UPDATE public.zalo_oa SET refresh_claimed_until = now() + interval '60 seconds'
   WHERE id = 1 AND refresh_token IS NOT NULL
     AND (refresh_claimed_until IS NULL OR refresh_claimed_until < now())
  RETURNING * INTO z;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('app_id', z.app_id, 'app_secret', z.app_secret, 'refresh_token', z.refresh_token);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_claim_refresh() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_claim_refresh() TO service_role;

-- Up to p_limit messages to send now, each marked 'sending'. Housekeeping first:
--   - waiting more than 48 h: expired (with why);
--   - 'sending' for more than 15 min (the function stopped mid-way): failed, "may or may not have arrived";
--   - a family that turned reports off: turned_off;
--   - test mode: only each report's first child (by name) is sent, to the test number; the rest test_skipped;
--   - no number yet: stays waiting (the admin can add it within the 48 h), with why.
CREATE OR REPLACE FUNCTION public.zalo_report_claim(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  z public.zalo_oa%ROWTYPE;
  v_out jsonb := '[]'::jsonb;
  r record;
  v_phone text;
BEGIN
  SELECT * INTO z FROM public.zalo_oa WHERE id = 1;
  UPDATE public.zalo_oa SET last_run_at = now() WHERE id = 1;

  UPDATE public.zalo_report_sends x
     SET state = 'expired',
         last_error = CASE WHEN f.id IS NULL THEN 'The child has no family in the app, so there was no number'
                           WHEN f.zalo_phone IS NULL THEN 'The family had no Zalo number for 48 hours'
                           ELSE coalesce(x.last_error, 'Could not be sent within 48 hours') END
    FROM public.students s LEFT JOIN public.families f ON f.id = s.family_id
   WHERE s.id = x.student_id AND x.state = 'waiting' AND x.queued_at < now() - interval '48 hours';

  UPDATE public.zalo_report_sends
     SET state = 'failed', last_error = 'The send was interrupted; it may or may not have arrived. Send again only if the parent did not get it.'
   WHERE state = 'sending' AND claimed_at < now() - interval '15 minutes';

  IF z.mode NOT IN ('test', 'live') OR z.template_id IS NULL THEN RETURN v_out; END IF;

  UPDATE public.zalo_report_sends x SET state = 'turned_off', last_error = 'The family asked not to get Zalo reports'
    FROM public.students s JOIN public.families f ON f.id = s.family_id
   WHERE s.id = x.student_id AND x.state = 'waiting' AND f.zalo_reports_off;

  IF z.mode = 'test' THEN
    UPDATE public.zalo_report_sends x SET state = 'test_skipped', last_error = 'Test mode: one message per lesson, to your own number'
     WHERE x.state = 'waiting'
       AND EXISTS (SELECT 1 FROM public.zalo_report_sends y JOIN public.students sy ON sy.id = y.student_id
                    JOIN public.students sx ON sx.id = x.student_id
                   WHERE y.report_id = x.report_id AND y.id <> x.id
                     AND (y.state IN ('sending', 'test_sent')
                          OR (y.state = 'waiting' AND (sy.full_name, y.id::text) < (sx.full_name, x.id::text))));
  END IF;

  FOR r IN
    SELECT x.id, x.report_id, x.student_id, s.full_name, f.zalo_phone, c.name AS class_name, ss.date AS lesson_date,
           coalesce(nullif(rp.class_part -> 'lesson' ->> 'title_vi', ''), nullif(rp.class_part -> 'lesson' ->> 'title', '')) AS lesson_title
      FROM public.zalo_report_sends x
      JOIN public.students s ON s.id = x.student_id
      LEFT JOIN public.families f ON f.id = s.family_id
      JOIN public.lesson_reports rp ON rp.id = x.report_id
      JOIN public.sessions ss ON ss.id = rp.session_id
      LEFT JOIN public.classes c ON c.id = ss.class_id
     WHERE x.state = 'waiting' AND x.next_try_at <= now()
     ORDER BY x.queued_at
     LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
     FOR UPDATE OF x SKIP LOCKED
  LOOP
    v_phone := CASE WHEN z.mode = 'test' THEN z.test_phone ELSE r.zalo_phone END;
    IF v_phone IS NULL THEN
      UPDATE public.zalo_report_sends SET last_error = 'No Zalo number for this family yet. Add it within 48 hours and it goes by itself.',
             next_try_at = now() + interval '10 minutes'
       WHERE id = r.id;
      CONTINUE;
    END IF;
    UPDATE public.zalo_report_sends SET state = 'sending', mode = z.mode, claimed_at = now(), attempts = attempts + 1,
           sent_to_tail = right(v_phone, 3)
     WHERE id = r.id;
    v_out := v_out || jsonb_build_object(
      'id', r.id, 'student_name', r.full_name, 'class_name', coalesce(r.class_name, ''),
      'lesson_date', to_char(r.lesson_date, 'DD/MM/YYYY'), 'lesson_title', coalesce(r.lesson_title, ''),
      'phone', v_phone, 'token', public.report_parent_link_token(r.student_id), 'mode', z.mode);
  END LOOP;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_report_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_report_claim(integer) TO service_role;

-- What Zalo answered. p_retry: a passing fault (network, Zalo busy, token being renewed) - try again later, up to 5
-- times; otherwise failed with Zalo's reason.
CREATE OR REPLACE FUNCTION public.zalo_report_done(p_id uuid, p_ok boolean, p_msg_id text, p_error text, p_retry boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF p_ok THEN
    UPDATE public.zalo_report_sends
       SET state = CASE WHEN mode = 'test' THEN 'test_sent' ELSE 'sent' END, sent_at = now(),
           zalo_msg_id = left(p_msg_id, 100), last_error = NULL
     WHERE id = p_id AND state = 'sending';
  ELSIF p_retry THEN
    UPDATE public.zalo_report_sends
       SET state = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'waiting' END,
           next_try_at = now() + make_interval(mins => 5 * attempts), last_error = left(p_error, 500)
     WHERE id = p_id AND state = 'sending';
  ELSE
    UPDATE public.zalo_report_sends SET state = 'failed', last_error = left(p_error, 500)
     WHERE id = p_id AND state = 'sending';
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_report_done(uuid, boolean, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_report_done(uuid, boolean, text, text, boolean) TO service_role;

-- ------------------------------------------------------------------ what the link opens (no sign-in)

CREATE OR REPLACE FUNCTION public.parent_link_child(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT jsonb_build_object('name', s.full_name)
    FROM public.report_parent_links l JOIN public.students s ON s.id = l.student_id
   WHERE p_token ~ '^[0-9a-f]{32}$' AND l.token = p_token
$f$;
REVOKE ALL ON FUNCTION public.parent_link_child(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_child(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lesson_reports_by_parent_link(p_token text, p_limit integer DEFAULT 20,
  p_before date DEFAULT NULL)
RETURNS TABLE (
  report_id uuid, session_id uuid, session_date date, start_time time, class_id uuid, class_name text,
  class_part jsonb, part jsonb, photos jsonb, review_homework_id uuid, approved_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
#variable_conflict use_column
DECLARE p_student uuid;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  SELECT l.student_id INTO p_student FROM public.report_parent_links l WHERE l.token = p_token;
  IF p_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  -- The SELECT of get_lesson_reports_for_student (20261121131000), unchanged: change both together.
  RETURN QUERY
  SELECT r.id, s.id, s.date, s.start_time, s.class_id, c.name::text,
         CASE WHEN jsonb_typeof(r.class_part -> 'objectives') = 'array'
              THEN jsonb_set(public._lesson_report_family_clean(r.class_part), '{objectives}',
                     (SELECT coalesce(jsonb_agg(CASE WHEN jsonb_typeof(o) = 'object' THEN o - 'evidence' ELSE o END
                                                ORDER BY n), '[]'::jsonb)
                        FROM jsonb_array_elements(r.class_part -> 'objectives') WITH ORDINALITY AS x(o, n)))
              ELSE public._lesson_report_family_clean(r.class_part) END,
         public._lesson_report_family_clean(ls.part),
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'id', p.id,
                    'caption', r.class_part -> 'photo_captions' -> (p.id::text) ->> 'caption',
                    'caption_vi', r.class_part -> 'photo_captions' -> (p.id::text) ->> 'caption_vi')
                  ORDER BY u.n), '[]'::jsonb)
            FROM unnest(r.photo_ids) WITH ORDINALITY AS u(pid, n)
            JOIN public.lesson_report_photos p ON p.id = u.pid AND p.session_id = r.session_id),
         r.review_homework_id, r.approved_at
    FROM public.lesson_reports r
    JOIN public.sessions s ON s.id = r.session_id
    LEFT JOIN public.classes c ON c.id = s.class_id
    LEFT JOIN public.lesson_report_students ls ON ls.report_id = r.id AND ls.student_id = p_student
   WHERE EXISTS (SELECT 1 FROM public.enrollments e
                  WHERE e.student_id = p_student AND e.class_id = s.class_id
                    AND e.start_date <= s.date AND (e.end_date IS NULL OR e.end_date >= s.date))
     AND (p_before IS NULL OR s.date < p_before)
   ORDER BY s.date DESC, s.start_time DESC
   LIMIT greatest(1, least(coalesce(p_limit, 20), 60));
END $f$;
REVOKE ALL ON FUNCTION public.lesson_reports_by_parent_link(text, integer, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lesson_reports_by_parent_link(text, integer, date) TO anon, authenticated, service_role;

-- lesson_report_file's rules for the link's child (a shared photo of a lesson the child was enrolled for; the
-- child's own work listed in their own part). For lesson-report-file, with the service key.
CREATE OR REPLACE FUNCTION public.lesson_report_file_by_link(p_token text, p_kind text, p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid; v_path text;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' OR p_id IS NULL THEN RETURN NULL; END IF;
  SELECT l.student_id INTO v_student FROM public.report_parent_links l WHERE l.token = p_token;
  IF v_student IS NULL THEN RETURN NULL; END IF;

  IF p_kind = 'photo' THEN
    SELECT p.storage_path INTO v_path
      FROM public.lesson_report_photos p
     WHERE p.id = p_id
       AND EXISTS (SELECT 1 FROM public.lesson_reports r
                    JOIN public.sessions s ON s.id = r.session_id
                   WHERE r.session_id = p.session_id AND p.id = ANY (r.photo_ids)
                     AND EXISTS (SELECT 1 FROM public.enrollments e
                                  WHERE e.student_id = v_student AND e.class_id = s.class_id
                                    AND e.start_date <= s.date
                                    AND (e.end_date IS NULL OR e.end_date >= s.date)));
    RETURN CASE WHEN v_path IS NULL THEN NULL ELSE jsonb_build_object('bucket', 'lesson-photos', 'path', v_path) END;
  END IF;

  IF p_kind = 'work' THEN
    EXECUTE $q$
      SELECT w.storage_path
        FROM public.student_work w
       WHERE w.id = $1 AND w.storage_path IS NOT NULL
         AND (w.student_id = $2 OR (w.is_teamwork AND $2 = ANY (w.member_student_ids)))
         AND EXISTS (SELECT 1 FROM public.lesson_report_students ls
                      JOIN public.lesson_reports r ON r.id = ls.report_id
                      JOIN public.sessions s ON s.id = r.session_id
                     WHERE ls.student_id = $2
                       AND jsonb_typeof(ls.part -> 'work_ids') = 'array'
                       AND (ls.part -> 'work_ids') ? ($1::text)
                       AND EXISTS (SELECT 1 FROM public.enrollments e
                                    WHERE e.student_id = $2 AND e.class_id = s.class_id
                                      AND e.start_date <= s.date
                                      AND (e.end_date IS NULL OR e.end_date >= s.date)))$q$
      INTO v_path USING p_id, v_student;
    RETURN CASE WHEN v_path IS NULL THEN NULL ELSE jsonb_build_object('bucket', 'student-work', 'path', v_path) END;
  END IF;

  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_report_file_by_link(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_report_file_by_link(text, text, uuid) TO service_role;

-- ------------------------------------------------------------------ the timer
-- Every 5 minutes, ONLY when there is something to do: a message waiting, or the OA token due for renewal (it lasts
-- about 25 hours; renewing it daily also keeps the 3-month refresh token alive). The runner token is read at run time.
-- Skipped with a NOTICE where pg_cron / pg_net / the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'zalo reports: pg_cron, pg_net or schedule_runner missing - no timer. Admin > Fix it > Send waiting now works by hand.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('zalo-reports'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'zalo-reports',
    '*/5 * * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/zalo-reports',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 120000)
    where exists (select 1 from public.zalo_report_sends where state = 'waiting' and next_try_at <= now())
       or exists (select 1 from public.zalo_oa where id = 1 and refresh_token is not null
                    and (access_expires_at is null or access_expires_at < now() + interval '3 hours'));
    $cmd$);
END
$do$;
