-- A parent signs up from the lesson report link in one tap, and the report shows the lesson's class clips
-- (owner, 10 Dec 2026: "a way for parents who have not signed up to securely sign up on very few clicks from the
-- lesson reports ... save the sign up on device ... so the next click opens in the webapp and has the student
-- logged in"; "it's missing any video highlights made in the class").
--
-- Each child already has one secret page, /r/<token> (report_parent_links, 20261209200000), sent to the family by
-- the school. On that page a parent now taps "Open the app": the edge function parent-link-signup finds or makes the
-- family's account, and the browser is signed in and stays signed in. Owner, 10 Dec 2026 (in words, after the card):
-- "they can also set up a 4 digit pin". So the link opens the door and the PIN keeps a forwarded link out:
--
--   parent_signup           One row: mode 'pin' (the default: the first sign-up chooses 4 digits, a new browser must
--                           give them), 'link' (the link alone, on at most max_phones browsers per child plus
--                           report_parent_links.extra_phones) or 'off'. Admins change it (parent_signup_set).
--   parent_signup_pins      One row per family ACCOUNT (brothers and sisters share one login, so one PIN): a salted
--                           PBKDF2 hash made by the edge function, the count of wrong tries, and locked_at. Five wrong
--                           tries lock it until an admin resets it (parent_pin_reset). Service role only.
--                           parent_pin_try counts the try BEFORE the digits are compared, so tries made at the same
--                           moment cannot exceed five; parent_pin_ok clears the count after a right one.
--   report_link_devices     One row per (child, browser) that signed up with the link (in pin mode: after the right
--                           PIN). A browser makes its own random id and keeps it; only its SHA-256 is stored. A known
--                           browser signs in again with one tap. Service role only.
--   parent_link_signup_look(token, device hash)   service role (the edge function): the link's child and account, the
--                           mode, whether this browser is known, and in link mode whether there is room.
--   parent_link_signup_note(student, device hash, label, capped)   service role: the sign-in is being handed out; the
--                           browser is noted (in link mode only while there is room: the link's row is locked, so two
--                           taps at once cannot both take the last place).
--   parent_link_me(token)   signed in: the link's child, only when the caller may view that child (their own account).
--                           The page uses it to open the app straight away on a phone that signed up before.
--   parent_link_summary(token)   anon: the child's name, classes, and plain counts from their approved reports (lessons
--                           and points this month, first lesson), for the page's heading. Numbers only, no notes.
--   report_parent_link_renew   as before, and the browsers that signed up with the old link lose their place (the edge
--                           function also signs the account out everywhere when an admin presses New link).
--   parent_links_overview() now also says, per child: the family's id and the classes (to group the list), whether an account
--                           exists, how many browsers signed up with the link and when last, whether the link is full
--                           (link mode), and whether the family's PIN is set or locked.
--
-- Class clips in a report (class_highlights, 20261129090000). A family sees a clip of a lesson only when ALL hold:
--   - an admin approved it (status 'approved') and it is not past its show_until date;
--   - it is that lesson's (its session, or with no session: the lesson's class and day);
--   - the child the reader may view was enrolled in the class that day (the rule for the lesson's photos);
--   - recording consent: every child NAMED in the clip has a granted lesson-recording consent
--     (lesson_monitor_child_consents) and has not opted out of videos (students.reception_video_opt_out). A clip that
--     names nobody could show anyone, so every child enrolled in the class that day must pass the same test.
--   lesson_report_clips(student, reports)            signed in (can_view_student): the clips of those reports.
--   lesson_report_clips_by_link(token, reports)      anon: the same for the link's child.
--   lesson_report_clip(id, student) / lesson_report_clip_by_link(token, id)   where one clip's file is, same rules
--                           (lesson-report-file signs a short-lived link to it; no storage policy opens the bucket).
--
-- Nothing here creates an account or a session: only the edge function does, with the service key.

-- ------------------------------------------------------------------ settings

CREATE TABLE IF NOT EXISTS public.parent_signup (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode text NOT NULL DEFAULT 'pin' CHECK (mode IN ('off', 'link', 'pin')),
  max_phones integer NOT NULL DEFAULT 4 CHECK (max_phones BETWEEN 1 AND 20),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.parent_signup (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.parent_signup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_signup FROM anon, authenticated;
GRANT ALL ON public.parent_signup TO service_role;

ALTER TABLE public.report_parent_links ADD COLUMN IF NOT EXISTS extra_phones integer NOT NULL DEFAULT 0;
ALTER TABLE public.report_parent_links DROP CONSTRAINT IF EXISTS report_parent_links_extra_phones_range;
ALTER TABLE public.report_parent_links ADD CONSTRAINT report_parent_links_extra_phones_range
  CHECK (extra_phones BETWEEN 0 AND 40);

-- ------------------------------------------------------------------ browsers that signed up with a link

CREATE TABLE IF NOT EXISTS public.report_link_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  device_hash text NOT NULL CHECK (device_hash ~ '^[0-9a-f]{64}$'),
  device text CHECK (device IS NULL OR length(device) <= 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  sign_ins integer NOT NULL DEFAULT 0,
  CONSTRAINT report_link_devices_once UNIQUE (student_id, device_hash)
);
ALTER TABLE public.report_link_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_link_devices FROM anon, authenticated;
GRANT ALL ON public.report_link_devices TO service_role;

-- The edge function's first question. why: no_link (wrong or renewed link), off. Nothing is written.
CREATE OR REPLACE FUNCTION public.parent_link_signup_look(p_token text, p_device_hash text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid; v_extra integer; v_mode text; v_max integer; v_have integer; v_known boolean; s record;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' OR p_device_hash IS NULL OR p_device_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('ok', false, 'why', 'no_link');
  END IF;
  SELECT l.student_id, l.extra_phones INTO v_student, v_extra
    FROM public.report_parent_links l WHERE l.token = p_token;
  IF v_student IS NULL THEN RETURN jsonb_build_object('ok', false, 'why', 'no_link'); END IF;
  SELECT mode, max_phones INTO v_mode, v_max FROM public.parent_signup WHERE id = 1;
  IF coalesce(v_mode, 'off') = 'off' THEN RETURN jsonb_build_object('ok', false, 'why', 'off'); END IF;

  SELECT count(*)::integer, coalesce(bool_or(d.device_hash = p_device_hash), false) INTO v_have, v_known
    FROM public.report_link_devices d WHERE d.student_id = v_student;
  SELECT st.id, st.full_name, st.family_id, st.linked_user_id, st.is_active INTO s
    FROM public.students st WHERE st.id = v_student;
  IF NOT coalesce(s.is_active, false) THEN RETURN jsonb_build_object('ok', false, 'why', 'no_link'); END IF;
  RETURN jsonb_build_object('ok', true, 'mode', v_mode, 'student_id', s.id, 'full_name', s.full_name,
    'family_id', s.family_id, 'linked_user_id', s.linked_user_id, 'known', v_known, 'phones', v_have,
    'room', v_known OR v_mode = 'pin' OR v_have < v_max + v_extra);
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_signup_look(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_signup_look(text, text) TO service_role;

-- The sign-in is being handed out: note the browser. p_capped (link mode): false when there is no room for a new one.
CREATE OR REPLACE FUNCTION public.parent_link_signup_note(p_student uuid, p_device_hash text, p_device text DEFAULT NULL,
  p_capped boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_extra integer; v_max integer; v_have integer; v_known boolean;
BEGIN
  IF p_device_hash IS NULL OR p_device_hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  SELECT l.extra_phones INTO v_extra FROM public.report_parent_links l WHERE l.student_id = p_student FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT count(*)::integer, coalesce(bool_or(d.device_hash = p_device_hash), false) INTO v_have, v_known
    FROM public.report_link_devices d WHERE d.student_id = p_student;
  IF NOT v_known THEN
    IF p_capped THEN
      SELECT max_phones INTO v_max FROM public.parent_signup WHERE id = 1;
      IF v_have >= coalesce(v_max, 4) + coalesce(v_extra, 0) THEN RETURN false; END IF;
    END IF;
    INSERT INTO public.report_link_devices (student_id, device_hash, device)
    VALUES (p_student, p_device_hash, left(nullif(trim(coalesce(p_device, '')), ''), 40));
  END IF;
  UPDATE public.report_link_devices SET last_at = now(), sign_ins = sign_ins + 1
   WHERE student_id = p_student AND device_hash = p_device_hash;
  RETURN true;
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_signup_note(uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_link_signup_note(uuid, text, text, boolean) TO service_role;

-- ------------------------------------------------------------------ the family's 4-digit PIN (service role only)

CREATE TABLE IF NOT EXISTS public.parent_signup_pins (
  user_id uuid PRIMARY KEY,
  salt text NOT NULL CHECK (salt ~ '^[0-9a-f]{32}$'),
  pin_hash text NOT NULL CHECK (pin_hash ~ '^[0-9a-f]{64}$'),
  fails integer NOT NULL DEFAULT 0,
  locked_at timestamptz,
  set_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.parent_signup_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_signup_pins FROM anon, authenticated;
GRANT ALL ON public.parent_signup_pins TO service_role;

-- The first to choose wins: false when the account already has a PIN.
CREATE OR REPLACE FUNCTION public.parent_pin_set(p_user uuid, p_salt text, p_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v integer;
BEGIN
  INSERT INTO public.parent_signup_pins (user_id, salt, pin_hash) VALUES (p_user, p_salt, p_hash)
  ON CONFLICT (user_id) DO NOTHING;
  GET DIAGNOSTICS v = ROW_COUNT;
  RETURN v = 1;
END $f$;
REVOKE ALL ON FUNCTION public.parent_pin_set(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_pin_set(uuid, text, text) TO service_role;

-- One try is counted NOW, before any comparison. state: none (no PIN yet), locked, or try (with the salt and hash
-- to compare against, and how many tries are left after this one). The fifth try locks if it is not followed by
-- parent_pin_ok.
CREATE OR REPLACE FUNCTION public.parent_pin_try(p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE r public.parent_signup_pins%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.parent_signup_pins WHERE user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('state', 'none'); END IF;
  IF r.locked_at IS NOT NULL OR r.fails >= 5 THEN
    UPDATE public.parent_signup_pins SET locked_at = coalesce(locked_at, now()) WHERE user_id = p_user;
    RETURN jsonb_build_object('state', 'locked');
  END IF;
  UPDATE public.parent_signup_pins
     SET fails = fails + 1, locked_at = CASE WHEN fails + 1 >= 5 THEN now() END
   WHERE user_id = p_user;
  RETURN jsonb_build_object('state', 'try', 'salt', r.salt, 'pin_hash', r.pin_hash, 'left', 4 - r.fails);
END $f$;
REVOKE ALL ON FUNCTION public.parent_pin_try(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_pin_try(uuid) TO service_role;

-- The digits were right: the count starts again (also lifts the lock the fifth try set a moment ago).
CREATE OR REPLACE FUNCTION public.parent_pin_ok(p_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $f$
  UPDATE public.parent_signup_pins SET fails = 0, locked_at = NULL WHERE user_id = p_user AND fails <= 5
$f$;
REVOKE ALL ON FUNCTION public.parent_pin_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_pin_ok(uuid) TO service_role;

-- Signed in: is this link's child one of mine? Staff and other families get NULL, never a name.
CREATE OR REPLACE FUNCTION public.parent_link_me(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT jsonb_build_object('student_id', s.id, 'name', s.full_name)
    FROM public.report_parent_links l JOIN public.students s ON s.id = l.student_id
   WHERE p_token ~ '^[0-9a-f]{32}$' AND l.token = p_token
     AND auth.uid() IS NOT NULL AND coalesce(public.can_view_student(s.id, auth.uid()), false)
$f$;
REVOKE ALL ON FUNCTION public.parent_link_me(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_link_me(text) TO authenticated, service_role;

-- What the page's heading says: counts from the child's approved reports, never a note or a classmate.
CREATE OR REPLACE FUNCTION public.parent_link_summary(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid; v_name text; v_account boolean;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_month date := date_trunc('month', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::date;
  v_out jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN RETURN NULL; END IF;
  SELECT s.id, s.full_name, s.linked_user_id IS NOT NULL INTO v_student, v_name, v_account
    FROM public.report_parent_links l JOIN public.students s ON s.id = l.student_id WHERE l.token = p_token;
  IF v_student IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
      'name', v_name,
      'has_account', v_account,
      'signup', coalesce((SELECT mode FROM public.parent_signup WHERE id = 1), 'off'),
      'classes', coalesce((SELECT jsonb_agg(DISTINCT c.name::text)
                             FROM public.enrollments e JOIN public.classes c ON c.id = e.class_id
                            WHERE e.student_id = v_student AND e.start_date <= v_today
                              AND (e.end_date IS NULL OR e.end_date >= v_today)), '[]'::jsonb),
      'lessons', count(*),
      'first_lesson', min(x.d),
      'month_lessons', count(*) FILTER (WHERE x.d >= v_month AND x.att IN ('Present', 'Late')),
      'month_points', coalesce(sum(x.pts) FILTER (WHERE x.d >= v_month), 0))
    INTO v_out
    FROM (SELECT ss.date AS d, ls.part ->> 'attendance' AS att,
                 CASE WHEN ls.part ->> 'points' ~ '^-?[0-9]{1,6}$' THEN (ls.part ->> 'points')::integer END AS pts
            FROM public.lesson_report_students ls
            JOIN public.lesson_reports r ON r.id = ls.report_id
            JOIN public.sessions ss ON ss.id = r.session_id
           WHERE ls.student_id = v_student) x;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_summary(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_summary(text) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------ admin

CREATE OR REPLACE FUNCTION public.parent_signup_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can see the parent sign-up setting' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN (SELECT jsonb_build_object('mode', mode, 'max_phones', max_phones) FROM public.parent_signup WHERE id = 1);
END $f$;
REVOKE ALL ON FUNCTION public.parent_signup_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_signup_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.parent_signup_set(p_mode text DEFAULT NULL, p_max_phones integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can change the parent sign-up setting' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_mode IS NOT NULL AND p_mode NOT IN ('off', 'link', 'pin') THEN
    RAISE EXCEPTION 'mode is off, link or pin' USING ERRCODE = '22023';
  END IF;
  IF p_max_phones IS NOT NULL AND p_max_phones NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Between 1 and 20 phones' USING ERRCODE = '22023';
  END IF;
  UPDATE public.parent_signup SET mode = coalesce(p_mode, mode), max_phones = coalesce(p_max_phones, max_phones),
         updated_at = now() WHERE id = 1;
  RETURN (SELECT jsonb_build_object('mode', mode, 'max_phones', max_phones) FROM public.parent_signup WHERE id = 1);
END $f$;
REVOKE ALL ON FUNCTION public.parent_signup_set(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_signup_set(text, integer) TO authenticated;

-- Admin: room for two more browsers on a child's link (a family whose link says it is full).
CREATE OR REPLACE FUNCTION public.parent_link_allow_more(p_student uuid, p_more integer DEFAULT 2)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v integer;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can allow more phones' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.report_parent_links
     SET extra_phones = least(40, extra_phones + greatest(1, least(coalesce(p_more, 2), 10)))
   WHERE student_id = p_student RETURNING extra_phones INTO v;
  IF v IS NULL THEN RAISE EXCEPTION 'This child has no page yet' USING ERRCODE = 'P0002'; END IF;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_allow_more(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_link_allow_more(uuid, integer) TO authenticated;

-- Admin: the family forgot their PIN, or it locked after five wrong tries. The PIN is removed; the next sign-up from
-- the child's link chooses a new one. The browsers already signed in stay signed in.
CREATE OR REPLACE FUNCTION public.parent_pin_reset(p_student uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_user uuid;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can reset a family''s PIN' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT coalesce(s.linked_user_id, f.primary_user_id) INTO v_user
    FROM public.students s LEFT JOIN public.families f ON f.id = s.family_id WHERE s.id = p_student;
  IF v_user IS NULL THEN RETURN false; END IF;
  DELETE FROM public.parent_signup_pins WHERE user_id = v_user;
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.parent_pin_reset(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_pin_reset(uuid) TO authenticated;

-- A new secret for a child: the old link stops working, its phones stop getting alerts (20261209230000), and the
-- browsers that signed up with it lose their place (the count starts again, with no extra room).
CREATE OR REPLACE FUNCTION public.report_parent_link_renew(p_student uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can renew a parent link' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.parent_push_subs WHERE student_id = p_student;
  DELETE FROM public.report_link_devices WHERE student_id = p_student;
  UPDATE public.report_parent_links SET token = replace(gen_random_uuid()::text, '-', ''), created_at = now(),
         last_seen_at = NULL, extra_phones = 0
   WHERE student_id = p_student;
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_link_renew(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_parent_link_renew(uuid) TO authenticated;

-- The Fix it list (20261209230000's, with what grouping and sign-up need). The return type changes, so it is dropped
-- first; the page already on screen reads only the columns it knows.
DROP FUNCTION IF EXISTS public.parent_links_overview();
CREATE FUNCTION public.parent_links_overview()
RETURNS TABLE (student_id uuid, full_name text, family_id uuid, family_name text, classes jsonb, class_names text,
               token text, last_seen_at timestamptz, phones integer, last_alert_at timestamptz,
               has_account boolean, signed_phones integer, last_signup_at timestamptz, link_full boolean,
               pin_set boolean, pin_locked boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
#variable_conflict use_column
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date; v_max integer; v_mode text;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can see the parent report pages' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT max_phones, mode INTO v_max, v_mode FROM public.parent_signup WHERE id = 1;
  RETURN QUERY
  SELECT s.id, s.full_name::text, s.family_id, f.name::text,
         coalesce((SELECT jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name) ORDER BY k.name, k.id)
                     FROM (SELECT DISTINCT c.id, c.name::text AS name
                             FROM public.enrollments e JOIN public.classes c ON c.id = e.class_id
                            WHERE e.student_id = s.id AND e.start_date <= v_today
                              AND (e.end_date IS NULL OR e.end_date >= v_today)) k), '[]'::jsonb),
         (SELECT string_agg(DISTINCT c.name::text, ', ')
            FROM public.enrollments e JOIN public.classes c ON c.id = e.class_id
           WHERE e.student_id = s.id AND e.start_date <= v_today
             AND (e.end_date IS NULL OR e.end_date >= v_today)),
         l.token, l.last_seen_at,
         (SELECT count(*)::integer FROM public.parent_push_subs p WHERE p.student_id = s.id),
         (SELECT max(x.sent_at) FROM public.parent_push_sends x WHERE x.student_id = s.id AND x.state = 'sent'),
         s.linked_user_id IS NOT NULL,
         d.n, d.last_at,
         l.token IS NOT NULL AND v_mode = 'link' AND d.n >= coalesce(v_max, 4) + coalesce(l.extra_phones, 0),
         pin.user_id IS NOT NULL,
         pin.user_id IS NOT NULL AND (pin.locked_at IS NOT NULL OR pin.fails >= 5)
    FROM public.students s
    LEFT JOIN public.families f ON f.id = s.family_id
    LEFT JOIN public.report_parent_links l ON l.student_id = s.id
    LEFT JOIN public.parent_signup_pins pin ON pin.user_id = coalesce(s.linked_user_id, f.primary_user_id)
    LEFT JOIN LATERAL (SELECT count(*)::integer AS n, max(x.last_at) AS last_at
                         FROM public.report_link_devices x WHERE x.student_id = s.id) d ON true
   WHERE s.is_active
   ORDER BY f.name NULLS LAST, s.full_name;
END $f$;
REVOKE ALL ON FUNCTION public.parent_links_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_links_overview() TO authenticated;

-- Admin: every listed child's link at once (made where missing), for "send to the whole family / class".
CREATE OR REPLACE FUNCTION public.parent_links_for_students(p_students uuid[])
RETURNS TABLE (student_id uuid, token text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
#variable_conflict use_column
DECLARE v uuid;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can make a parent report page' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF coalesce(cardinality(p_students), 0) > 200 THEN
    RAISE EXCEPTION 'At most 200 children at a time' USING ERRCODE = '22023';
  END IF;
  FOR v IN SELECT s.id FROM public.students s WHERE s.id = ANY (coalesce(p_students, '{}')) AND s.is_active LOOP
    student_id := v;
    token := public.report_parent_link_token(v);
    RETURN NEXT;
  END LOOP;
END $f$;
REVOKE ALL ON FUNCTION public.parent_links_for_students(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_links_for_students(uuid[]) TO authenticated;

-- ------------------------------------------------------------------ class clips in a report

-- Has this child a granted recording consent, and no "no videos" from the family?
CREATE OR REPLACE FUNCTION public._clip_child_ok(p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT EXISTS (SELECT 1 FROM public.students s
                  WHERE s.id = p_student AND NOT coalesce(s.reception_video_opt_out, false))
     AND EXISTS (SELECT 1 FROM public.lesson_monitor_child_consents c
                  WHERE c.student_id = p_student AND c.status = 'granted')
$f$;
REVOKE ALL ON FUNCTION public._clip_child_ok(uuid) FROM PUBLIC, anon, authenticated;

-- The clips of the given reports this child's family may see (the rules at the top). No access check here: the two
-- callers below make it.
CREATE OR REPLACE FUNCTION public._lesson_report_clips(p_student uuid, p_reports uuid[])
RETURNS TABLE (report_id uuid, clip_id uuid, title text, caption_en text, caption_vi text, duration_seconds integer,
               mine boolean, storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT r.id, h.id, h.title, h.caption_en, h.caption_vi, h.duration_seconds, p_student = ANY (h.student_ids),
         h.storage_path
    FROM public.lesson_reports r
    JOIN public.sessions s ON s.id = r.session_id
    JOIN public.class_highlights h
      ON h.class_id = s.class_id
     AND (h.session_id = s.id
          OR (h.session_id IS NULL AND (h.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = s.date))
   WHERE r.id = ANY (coalesce(p_reports, '{}'))
     AND h.status = 'approved'
     AND (h.show_until IS NULL OR h.show_until >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
     AND h.storage_path IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.enrollments e
                  WHERE e.student_id = p_student AND e.class_id = s.class_id
                    AND e.start_date <= s.date AND (e.end_date IS NULL OR e.end_date >= s.date))
     AND CASE WHEN cardinality(h.student_ids) > 0
              THEN NOT EXISTS (SELECT 1 FROM unnest(h.student_ids) AS k(id) WHERE NOT public._clip_child_ok(k.id))
              ELSE NOT EXISTS (SELECT 1 FROM public.enrollments e
                                WHERE e.class_id = s.class_id AND e.start_date <= s.date
                                  AND (e.end_date IS NULL OR e.end_date >= s.date)
                                  AND NOT public._clip_child_ok(e.student_id)) END
   ORDER BY s.date DESC, (p_student = ANY (h.student_ids)) DESC, h.created_at
$f$;
REVOKE ALL ON FUNCTION public._lesson_report_clips(uuid, uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lesson_report_clips(p_student uuid, p_reports uuid[])
RETURNS TABLE (report_id uuid, clip_id uuid, title text, caption_en text, caption_vi text, duration_seconds integer,
               mine boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF auth.uid() IS NULL OR p_student IS NULL
     OR NOT coalesce(public.can_view_student(p_student, auth.uid()), false) THEN
    RAISE EXCEPTION 'Not your child' USING ERRCODE = '42501';
  END IF;
  IF coalesce(cardinality(p_reports), 0) > 100 THEN RAISE EXCEPTION 'Too many reports' USING ERRCODE = '22023'; END IF;
  RETURN QUERY SELECT c.report_id, c.clip_id, c.title, c.caption_en, c.caption_vi, c.duration_seconds, c.mine
                 FROM public._lesson_report_clips(p_student, p_reports) c;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_report_clips(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_report_clips(uuid, uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lesson_report_clips_by_link(p_token text, p_reports uuid[])
RETURNS TABLE (report_id uuid, clip_id uuid, title text, caption_en text, caption_vi text, duration_seconds integer,
               mine boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  SELECT l.student_id INTO v_student FROM public.report_parent_links l WHERE l.token = p_token;
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  IF coalesce(cardinality(p_reports), 0) > 100 THEN RAISE EXCEPTION 'Too many reports' USING ERRCODE = '22023'; END IF;
  RETURN QUERY SELECT c.report_id, c.clip_id, c.title, c.caption_en, c.caption_vi, c.duration_seconds, c.mine
                 FROM public._lesson_report_clips(v_student, p_reports) c;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_report_clips_by_link(text, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lesson_report_clips_by_link(text, uuid[]) TO anon, authenticated, service_role;

-- Where one clip's file is, for lesson-report-file: only a clip the child's family may see in one of the child's reports.
CREATE OR REPLACE FUNCTION public._lesson_report_clip_path(p_student uuid, p_clip uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT jsonb_build_object('bucket', 'class-highlights', 'path', c.storage_path)
    FROM public.class_highlights h
    JOIN public.sessions s ON s.class_id = h.class_id
     AND (h.session_id = s.id
          OR (h.session_id IS NULL AND (h.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = s.date))
    JOIN public.lesson_reports r ON r.session_id = s.id
    JOIN LATERAL public._lesson_report_clips(p_student, ARRAY[r.id]) c ON c.clip_id = h.id
   WHERE h.id = p_clip
   LIMIT 1
$f$;
REVOKE ALL ON FUNCTION public._lesson_report_clip_path(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lesson_report_clip(p_id uuid, p_student uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF auth.uid() IS NULL OR p_id IS NULL OR p_student IS NULL
     OR NOT coalesce(public.can_view_student(p_student, auth.uid()), false) THEN RETURN NULL; END IF;
  RETURN public._lesson_report_clip_path(p_student, p_id);
END $f$;
REVOKE ALL ON FUNCTION public.lesson_report_clip(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_report_clip(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lesson_report_clip_by_link(p_token text, p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' OR p_id IS NULL THEN RETURN NULL; END IF;
  SELECT l.student_id INTO v_student FROM public.report_parent_links l WHERE l.token = p_token;
  IF v_student IS NULL THEN RETURN NULL; END IF;
  RETURN public._lesson_report_clip_path(v_student, p_id);
END $f$;
REVOKE ALL ON FUNCTION public.lesson_report_clip_by_link(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_report_clip_by_link(text, uuid) TO service_role;
