-- Teaching Assistant 48-hour expiry window for Lesson Packs, Lesson Decks & Books, and Resources (owner, 26 Dec 2026):
--   "the ta's should only have the current lessons packs and resources for the lesson today. available for 48hrs then
--    wiped. so they don't see too far behind and not too far ahead"
--
-- Agreed rules:
--   1. A TA's access window for an assigned, non-cancelled lesson opens at 00:00 (Asia/Ho_Chi_Minh) on the lesson's
--      own day and expires 48 hours after the lesson ends ((date + end_time) + interval '48 hours'). Future days are
--      never visible, and lessons more than 48 hours past their end time are wiped from TA access.
--   2. Evening-before Zalo run sheets and bell notices ('evening' kind) go to the lesson's teachers only, not TAs.
--      Any lesson_pack_ready bell notices for TA-only accounts are deleted by lesson_pack_tick() once past 48 hours.
--   3. TAs cannot change which lesson deck a session uses (lesson_pack_set_deck is restricted to admins and the
--      class's lead teachers), and cannot write class_deck_state.
--   4. Flipbooks (teacher_flipbooks) and class_deck_state are readable by a TA only while that class has an assigned
--      lesson inside its 48-hour window.
--   5. Resources (public.resources, public.resource_class_access, storage bucket 'resources', and lesson_resources /
--      bucket 'lesson-resources') are no longer open to every user holding app_role = 'teacher' forever:
--        - Admins and registered teachers (public.teachers) keep full access.
--        - Students and families keep shared resource access for their enrolled classes.
--        - TAs have read-only access ONLY to resources linked directly to an active 48h TA session (resources.session_id)
--          or assigned to a class with an active 48h TA session and added/updated within that lesson's 48h window.

ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_resources_session_id
  ON public.resources (session_id)
  WHERE session_id IS NOT NULL;

-- ------------------------------------------------------------------ staff & 48-hour window helpers

-- True when p_user holds app_role 'teacher' and has an active row in public.teachers.
CREATE OR REPLACE FUNCTION public.is_registered_teacher(p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL
     AND COALESCE(public.has_role(p_user, 'admin'::public.app_role), false) = false
     AND COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
     AND EXISTS (
       SELECT 1 FROM public.teachers t
        WHERE t.user_id = p_user AND COALESCE(t.is_active, true)
     )
$f$;
REVOKE ALL ON FUNCTION public.is_registered_teacher(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_registered_teacher(uuid) TO authenticated, service_role;

-- True when p_user is a teaching assistant without admin role and without an active public.teachers row.
CREATE OR REPLACE FUNCTION public.is_ta_only_account(p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL
     AND NOT COALESCE(public.has_role(p_user, 'admin'::public.app_role), false)
     AND NOT EXISTS (
       SELECT 1 FROM public.teachers t
        WHERE t.user_id = p_user AND COALESCE(t.is_active, true)
     )
     AND EXISTS (
       SELECT 1 FROM public.teaching_assistants a
        WHERE a.user_id = p_user AND COALESCE(a.is_active, true)
     )
$f$;
REVOKE ALL ON FUNCTION public.is_ta_only_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_ta_only_account(uuid) TO authenticated, service_role;

-- True when p_user is a lead/cover teacher (in public.teachers, NOT merely a TA) of p_class.
-- Uses to_jsonb(c) for schedule_template so minimal test preludes without that column work identically.
CREATE OR REPLACE FUNCTION public.is_class_lead_teacher(p_user uuid, p_class uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL AND p_class IS NOT NULL AND (
    EXISTS (
      SELECT 1
        FROM public.classes c
        JOIN public.teachers t ON t.id = c.default_teacher_id
       WHERE c.id = p_class
         AND t.user_id = p_user
         AND COALESCE(t.is_active, true)
    )
    OR EXISTS (
      SELECT 1
        FROM public.sessions s
        JOIN public.teachers t ON t.id = s.teacher_id
       WHERE s.class_id = p_class
         AND t.user_id = p_user
         AND COALESCE(t.is_active, true)
         AND s.status::text <> 'Canceled'
         AND s.date >= ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7)
         AND s.date <= ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 60)
    )
    OR EXISTS (
      SELECT 1
        FROM public.classes c
        CROSS JOIN LATERAL jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(to_jsonb(c) #> '{schedule_template,weeklySlots}') = 'array'
            THEN to_jsonb(c) #> '{schedule_template,weeklySlots}'
            ELSE '[]'::jsonb
          END
        ) AS slot
        JOIN public.teachers t ON t.id = (slot ->> 'teacherId')::uuid
       WHERE c.id = p_class
         AND (slot ->> 'teacherId') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
         AND t.user_id = p_user
         AND COALESCE(t.is_active, true)
    )
  )
$f$;
REVOKE ALL ON FUNCTION public.is_class_lead_teacher(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_lead_teacher(uuid, uuid) TO authenticated, service_role;

-- Exact UTC timestamptz when a lesson's 48-hour TA window expires (48 hours after end_time in Asia/Ho_Chi_Minh).
CREATE OR REPLACE FUNCTION public.ta_session_expires_at(p_date date, p_end_time time)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $f$
  SELECT (((p_date + COALESCE(p_end_time, time '23:59:59')) + interval '48 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh')
$f$;
REVOKE ALL ON FUNCTION public.ta_session_expires_at(date, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ta_session_expires_at(date, time) TO authenticated, service_role;

-- Opens 00:00 on p_date (Hanoi time) and closes 48 hours after p_end_time (Hanoi time); cancelled excluded.
CREATE OR REPLACE FUNCTION public.session_in_ta_window(p_date date, p_end_time time, p_status text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_date IS NOT NULL
     AND COALESCE(p_status, '') <> 'Canceled'
     AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh') >= p_date::timestamp
     AND (now() AT TIME ZONE 'Asia/Ho_Chi_Minh') <= (p_date + COALESCE(p_end_time, time '23:59:59')) + interval '48 hours'
$f$;
REVOKE ALL ON FUNCTION public.session_in_ta_window(date, time, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_in_ta_window(date, time, text) TO authenticated, service_role;

-- True when p_user is an active teaching assistant assigned to p_session (per-session or standing class TA).
CREATE OR REPLACE FUNCTION public.ta_assigned_to_session(p_user uuid, p_session uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL AND p_session IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.sessions s
      JOIN public.teaching_assistants a
        ON a.user_id = p_user AND COALESCE(a.is_active, true)
     WHERE s.id = p_session
       AND (
         EXISTS (
           SELECT 1 FROM public.session_participants sp
            WHERE sp.session_id = s.id
              AND sp.teaching_assistant_id = a.id
              AND sp.participant_type = 'teaching_assistant'
         )
         OR EXISTS (
           SELECT 1 FROM public.class_teaching_assistants ca
            WHERE ca.class_id = s.class_id
              AND ca.teaching_assistant_id = a.id
         )
       )
  )
$f$;
REVOKE ALL ON FUNCTION public.ta_assigned_to_session(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ta_assigned_to_session(uuid, uuid) TO authenticated, service_role;

-- True when p_user is a TA with at least one assigned session of p_class currently inside its 48-hour window.
CREATE OR REPLACE FUNCTION public.ta_has_active_lesson_for_class(p_user uuid, p_class uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL AND p_class IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.sessions s
     WHERE s.class_id = p_class
       AND public.session_in_ta_window(s.date, s.end_time, s.status::text)
       AND public.ta_assigned_to_session(p_user, s.id)
  )
$f$;
REVOKE ALL ON FUNCTION public.ta_has_active_lesson_for_class(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ta_has_active_lesson_for_class(uuid, uuid) TO authenticated, service_role;

-- ------------------------------------------------------------------ lesson packs: 48-hour TA window

CREATE OR REPLACE FUNCTION public.lesson_pack__may_session(p_user uuid, p_session uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL AND p_session IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.sessions se
     WHERE se.id = p_session
       AND (
         COALESCE(public.has_role(p_user, 'admin'::public.app_role), false)
         OR public.is_class_lead_teacher(p_user, se.class_id)
         OR (
           se.date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
           AND COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
           AND EXISTS (SELECT 1 FROM public.lesson_pack_printers pr WHERE pr.user_id = p_user)
         )
         OR (
           COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
           AND public.ta_assigned_to_session(p_user, se.id)
           AND public.session_in_ta_window(se.date, se.end_time, se.status::text)
         )
       )
  )
$f$;
REVOKE ALL ON FUNCTION public.lesson_pack__may_session(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack__may_session(uuid, uuid) TO service_role;

-- Keep the 3-argument helper consistent with lesson_pack__may_session.
CREATE OR REPLACE FUNCTION public.lesson_pack__may(p_user uuid, p_class uuid, p_date date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL AND (
    COALESCE(public.has_role(p_user, 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(p_user, p_class)
    OR (
      p_date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      AND COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
      AND EXISTS (SELECT 1 FROM public.lesson_pack_printers pr WHERE pr.user_id = p_user)
    )
    OR (
      COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
      AND EXISTS (
        SELECT 1 FROM public.sessions se
         WHERE se.class_id = p_class
           AND se.date = p_date
           AND public.ta_assigned_to_session(p_user, se.id)
           AND public.session_in_ta_window(se.date, se.end_time, se.status::text)
      )
    )
  )
$f$;
REVOKE ALL ON FUNCTION public.lesson_pack__may(uuid, uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack__may(uuid, uuid, date) TO service_role;

CREATE OR REPLACE FUNCTION public.lesson_pack_data(p_session uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  s record;
  v_uid uuid := auth.uid();
  v_now timestamp := now() AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_full boolean;
  v_out jsonb;
BEGIN
  SELECT se.id, se.class_id, se.date, se.end_time, se.status::text AS status
    INTO s
    FROM public.sessions se
   WHERE se.id = p_session;

  IF NOT FOUND OR v_uid IS NULL THEN
    RAISE EXCEPTION 'This lesson''s pack is for its teachers' USING ERRCODE = '42501';
  END IF;

  IF NOT public.lesson_pack__may_session(v_uid, p_session) THEN
    IF COALESCE(public.has_role(v_uid, 'teacher'::public.app_role), false)
       AND public.ta_assigned_to_session(v_uid, p_session)
       AND s.status <> 'Canceled' THEN
      IF v_now < s.date::timestamp THEN
        RAISE EXCEPTION 'This lesson''s pack opens on the day of the lesson' USING ERRCODE = '42501';
      ELSIF v_now > (s.date + COALESCE(s.end_time, time '23:59:59')) + interval '48 hours' THEN
        RAISE EXCEPTION 'This lesson''s pack expired 48 hours after the lesson ended' USING ERRCODE = '42501';
      END IF;
    END IF;
    RAISE EXCEPTION 'This lesson''s pack is for its teachers' USING ERRCODE = '42501';
  END IF;

  v_full := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false)
            OR public.is_class_lead_teacher(v_uid, s.class_id);
  v_out := public.lesson_pack__data(p_session);
  RETURN v_out || jsonb_build_object(
    'ta_only', public.is_ta_only_account(v_uid),
    'ta_window', NOT v_full,
    'expires_at', CASE WHEN NOT v_full THEN public.ta_session_expires_at(s.date, s.end_time) ELSE NULL END
  );
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_data(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_pack_data(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_pack_days(p_from date DEFAULT NULL, p_to date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_ta_only boolean;
  v_from date;
  v_to date;
  st record;
  v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  v_admin := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false);
  v_ta_only := public.is_ta_only_account(v_uid);

  IF v_ta_only THEN
    v_from := GREATEST(COALESCE(p_from, v_today - 3), v_today - 3);
    v_to := LEAST(COALESCE(p_to, v_today), v_today);
  ELSE
    v_from := COALESCE(p_from, v_today);
    v_to := LEAST(COALESCE(p_to, v_from), v_from + 14);
  END IF;

  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', se.id, 'class_id', se.class_id, 'class_name', c.name, 'date', se.date, 'start_time', se.start_time,
      'end_time', se.end_time, 'status', se.status::text, 'teacher_name', btrim(t.full_name),
      'mine', COALESCE(public.is_teacher_of_class(v_uid, se.class_id), false),
      'ta_window', NOT (v_admin OR public.is_class_lead_teacher(v_uid, se.class_id)),
      'expires_at', CASE
        WHEN NOT (v_admin OR public.is_class_lead_teacher(v_uid, se.class_id))
        THEN public.ta_session_expires_at(se.date, se.end_time)
        ELSE NULL
      END,
      'print_state', COALESCE(lp.print_state, 'none'), 'print_at', lp.print_at,
      'print_claimed_at', lp.print_claimed_at, 'print_claimed_by', lp.print_claimed_by,
      'print_detail', COALESCE(lp.print_detail, '{}'::jsonb)
    ) ORDER BY se.date, se.start_time, c.name), '[]'::jsonb)
    INTO v_out
    FROM public.sessions se
    JOIN public.classes c ON c.id = se.class_id
    LEFT JOIN public.teachers t ON t.id = COALESCE(se.teacher_id, c.default_teacher_id)
    LEFT JOIN public.lesson_packs lp ON lp.session_id = se.id
   WHERE se.date BETWEEN v_from AND v_to
     AND se.status::text <> 'Canceled'
     AND public.lesson_pack__may_session(v_uid, se.id);

  RETURN jsonb_build_object(
    'today', v_today,
    'now', to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS'),
    'lessons', v_out,
    'admin', v_admin,
    'ta_only', v_ta_only,
    'prints_for_all', EXISTS (SELECT 1 FROM public.lesson_pack_printers pr WHERE pr.user_id = v_uid),
    'settings', jsonb_build_object(
      'print_mode', st.print_mode, 'print_minutes_before', st.print_minutes_before,
      'spare_copies', st.spare_copies, 'two_sided', st.two_sided,
      'run_sheet_on_paper', st.run_sheet_on_paper, 'evening_time', to_char(st.evening_time, 'HH24:MI'),
      'teacher_zalo', st.teacher_zalo
    )
  );
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_days(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_pack_days(date, date) TO authenticated;

-- Only an admin or the class's lead teacher may change which lesson deck a session uses (prevents TAs from switching
-- today's pack to future or past lessons in the book).
CREATE OR REPLACE FUNCTION public.lesson_pack_set_deck(p_session uuid, p_deck text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  s record;
  v_uid uuid := auth.uid();
BEGIN
  SELECT se.class_id INTO s FROM public.sessions se WHERE se.id = p_session;
  IF NOT FOUND OR v_uid IS NULL OR NOT (
    COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(v_uid, s.class_id)
  ) THEN
    RAISE EXCEPTION 'Only this lesson''s teachers can choose its lesson' USING ERRCODE = '42501';
  END IF;
  IF p_deck IS NOT NULL AND p_deck !~ '^[a-z0-9-]{1,80}$' THEN
    RAISE EXCEPTION 'That is not a lesson' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.lesson_packs (session_id, class_id, deck_id, deck_set_by, deck_set_at)
  VALUES (p_session, s.class_id, p_deck, v_uid, now())
  ON CONFLICT (session_id) DO UPDATE
    SET deck_id = EXCLUDED.deck_id, deck_set_by = v_uid, deck_set_at = now(), updated_at = now();
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_set_deck(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_pack_set_deck(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_pack_print_claim(p_session uuid, p_device text, p_force boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  s record;
  pk public.lesson_packs%ROWTYPE;
  v_uid uuid := auth.uid();
  v_dev text := left(btrim(COALESCE(p_device, '')), 80);
BEGIN
  SELECT se.class_id, se.date, se.status::text AS status INTO s FROM public.sessions se WHERE se.id = p_session;
  IF NOT FOUND OR NOT public.lesson_pack__may_session(v_uid, p_session) THEN
    RAISE EXCEPTION 'This lesson''s pack is for its teachers' USING ERRCODE = '42501';
  END IF;
  IF v_dev = '' THEN RAISE EXCEPTION 'Which laptop is this?' USING ERRCODE = '22023'; END IF;
  IF s.status = 'Canceled' THEN RETURN jsonb_build_object('ok', false, 'state', 'none', 'why', 'canceled'); END IF;
  INSERT INTO public.lesson_packs (session_id, class_id) VALUES (p_session, s.class_id) ON CONFLICT (session_id) DO NOTHING;
  SELECT * INTO pk FROM public.lesson_packs WHERE session_id = p_session FOR UPDATE;
  IF NOT COALESCE(p_force, false) AND pk.print_state IN ('printed', 'nothing', 'skipped', 'missed') THEN
    RETURN jsonb_build_object('ok', false, 'state', pk.print_state, 'why', 'done');
  END IF;
  IF pk.print_state = 'claimed' AND pk.print_claimed_by IS DISTINCT FROM v_dev AND pk.print_claimed_at > now() - interval '10 minutes' THEN
    RETURN jsonb_build_object('ok', false, 'state', 'claimed', 'why', 'another_laptop');
  END IF;
  UPDATE public.lesson_packs
     SET print_state = 'claimed', print_claimed_by = v_dev, print_claimed_at = now(), updated_at = now()
   WHERE session_id = p_session;
  RETURN jsonb_build_object('ok', true, 'state', 'claimed');
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_print_claim(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_pack_print_claim(uuid, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_pack_print_done(p_session uuid, p_device text, p_state text, p_detail jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  s record;
  v_uid uuid := auth.uid();
  v_detail jsonb := COALESCE(p_detail, '{}'::jsonb);
BEGIN
  SELECT se.class_id, se.date INTO s FROM public.sessions se WHERE se.id = p_session;
  IF NOT FOUND OR NOT public.lesson_pack__may_session(v_uid, p_session) THEN
    RAISE EXCEPTION 'This lesson''s pack is for its teachers' USING ERRCODE = '42501';
  END IF;
  IF p_state NOT IN ('printed', 'nothing', 'skipped', 'failed') THEN
    RAISE EXCEPTION 'Not a printing result' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(v_detail) <> 'object' OR length(v_detail::text) > 4000 THEN v_detail := '{}'::jsonb; END IF;
  INSERT INTO public.lesson_packs (session_id, class_id) VALUES (p_session, s.class_id) ON CONFLICT (session_id) DO NOTHING;
  UPDATE public.lesson_packs
     SET print_state = p_state, print_at = now(), print_by = v_uid, updated_at = now(),
         print_detail = v_detail || jsonb_build_object('device', left(btrim(COALESCE(p_device, '')), 80))
   WHERE session_id = p_session;
  IF p_state IN ('printed', 'nothing') THEN
    PERFORM public.lesson_pack__queue(p_session, 'print');
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_print_done(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_pack_print_done(uuid, text, text, jsonb) TO authenticated;

-- Evening-before run sheets (Zalo PDF + bell notice) go to teachers only (f.is_teacher = true), never TAs.
-- Day-of print notes ('print') still reach both teacher and assistant on the lesson day.
CREATE OR REPLACE FUNCTION public.lesson_pack__queue(p_session uuid, p_kind text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  st record;
  f record;
  v_new integer := 0;
  v_id uuid;
  v_zalo boolean;
  v_bot boolean;
  s record;
BEGIN
  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;
  SELECT se.id, se.class_id, se.date, se.start_time, c.name AS class_name
    INTO s
    FROM public.sessions se
    JOIN public.classes c ON c.id = se.class_id
   WHERE se.id = p_session;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_bot := EXISTS (SELECT 1 FROM public.zalo_bots b WHERE b.token IS NOT NULL);
  FOR f IN
    SELECT * FROM public.lesson_pack__staff(p_session) stf
     WHERE (p_kind <> 'evening' OR stf.is_teacher)
  LOOP
    v_zalo := st.teacher_zalo AND v_bot AND EXISTS (
      SELECT 1 FROM public.lesson_pack_zalo z
        JOIN public.zalo_bot_chats c ON c.id = z.chat
        JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
       WHERE z.user_id = f.user_id AND c.blocked_at IS NULL
    );
    v_id := NULL;
    INSERT INTO public.lesson_pack_sends (session_id, user_id, kind, state)
    VALUES (p_session, f.user_id, p_kind, CASE WHEN v_zalo THEN 'waiting' ELSE 'no_zalo' END)
    ON CONFLICT ON CONSTRAINT lesson_pack_sends_once DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN CONTINUE; END IF;
    v_new := v_new + 1;
    IF p_kind = 'evening' THEN
      BEGIN
        DELETE FROM public.notifications
         WHERE user_id = f.user_id AND type = 'lesson_pack_ready' AND is_read = false
           AND metadata ->> 'session_id' = p_session::text;
        INSERT INTO public.notifications (user_id, type, title, message, metadata)
        VALUES (
          f.user_id, 'lesson_pack_ready', 'Run sheet ready',
          COALESCE(s.class_name, 'Your class') || ', ' || to_char(s.date, 'Dy DD Mon') || ' ' || to_char(s.start_time, 'HH24:MI')
            || ': the run sheet and the teacher''s copy are ready.',
          jsonb_build_object('session_id', p_session, 'class_id', s.class_id, 'class_name', s.class_name, 'lesson_date', s.date)
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'lesson pack: bell notice skipped: %', SQLSTATE;
      END;
    END IF;
  END LOOP;
  RETURN v_new;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack__queue(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack__queue(uuid, text) TO service_role;

-- Timer: also wipes any TA lesson_pack_ready notifications past the 48-hour expiry and expires TA sends outside window.
CREATE OR REPLACE FUNCTION public.lesson_pack_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  st record;
  k record;
  v_now timestamp := now() AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_evening integer := 0;
  v_missed integer := 0;
  v_expired integer := 0;
  v_wiped integer := 0;
BEGIN
  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;
  UPDATE public.lesson_pack_settings SET last_tick_at = now() WHERE id = 1;

  FOR k IN
    SELECT se.id FROM public.sessions se
     WHERE se.status::text = 'Scheduled'
       AND ((se.date = v_today + 1 AND v_now::time >= st.evening_time)
            OR (se.date = v_today AND (se.date + se.start_time) > v_now + interval '1 hour'))
       AND NOT EXISTS (SELECT 1 FROM public.lesson_pack_sends q WHERE q.session_id = se.id AND q.kind = 'evening')
  LOOP
    v_evening := v_evening + public.lesson_pack__queue(k.id, 'evening');
  END LOOP;

  IF st.print_mode <> 'off' THEN
    FOR k IN
      SELECT se.id, se.class_id, COALESCE(lp.print_state, 'none') AS state
        FROM public.sessions se LEFT JOIN public.lesson_packs lp ON lp.session_id = se.id
       WHERE se.date = v_today AND se.status::text <> 'Canceled'
         AND (se.date + se.start_time) <= v_now AND (se.date + se.end_time) > v_now
         AND COALESCE(lp.print_state, 'none') IN ('none', 'claimed', 'failed')
    LOOP
      INSERT INTO public.lesson_packs (session_id, class_id, print_state, print_at, print_detail)
      VALUES (k.id, k.class_id, 'missed', now(), jsonb_build_object('why', 'laptop'))
      ON CONFLICT (session_id) DO UPDATE
        SET print_state = 'missed', print_at = now(), updated_at = now(),
            print_detail = public.lesson_packs.print_detail || jsonb_build_object('why',
              CASE k.state WHEN 'claimed' THEN 'no_click' WHEN 'failed' THEN COALESCE(public.lesson_packs.print_detail ->> 'why', 'printer') ELSE 'laptop' END);
      PERFORM public.lesson_pack__queue(k.id, 'print');
      v_missed := v_missed + 1;
    END LOOP;
  END IF;

  UPDATE public.lesson_pack_sends q
     SET state = 'expired'
    FROM public.sessions se
   WHERE se.id = q.session_id
     AND q.state = 'waiting'
     AND (
       (se.date + se.end_time) < v_now
       OR (public.is_ta_only_account(q.user_id) AND (q.kind = 'evening' OR NOT public.session_in_ta_window(se.date, se.end_time, se.status::text)))
     );
  GET DIAGNOSTICS v_expired = ROW_COUNT;

  DELETE FROM public.notifications n
   WHERE n.type = 'lesson_pack_ready'
     AND public.is_ta_only_account(n.user_id)
     AND (
       n.created_at < now() - interval '48 hours'
       OR NOT EXISTS (
         SELECT 1 FROM public.sessions se
          WHERE se.id::text = n.metadata ->> 'session_id'
            AND public.session_in_ta_window(se.date, se.end_time, se.status::text)
       )
     );
  GET DIAGNOSTICS v_wiped = ROW_COUNT;

  RETURN jsonb_build_object('evening', v_evening, 'missed', v_missed, 'expired', v_expired, 'wiped', v_wiped);
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack_tick() TO service_role;

-- ------------------------------------------------------------------ flipbooks & class_deck_state: 48-hour TA window

DROP POLICY IF EXISTS tf_class_staff_read ON public.teacher_flipbooks;
CREATE POLICY tf_class_staff_read ON public.teacher_flipbooks
  FOR SELECT TO authenticated
  USING (
    class_id IS NOT NULL
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR public.is_class_lead_teacher(auth.uid(), class_id)
      OR public.ta_has_active_lesson_for_class(auth.uid(), class_id)
    )
  );

DROP POLICY IF EXISTS class_deck_state_staff ON public.class_deck_state;
DROP POLICY IF EXISTS class_deck_state_staff_select ON public.class_deck_state;
DROP POLICY IF EXISTS class_deck_state_staff_insert ON public.class_deck_state;
DROP POLICY IF EXISTS class_deck_state_staff_update ON public.class_deck_state;
DROP POLICY IF EXISTS class_deck_state_staff_delete ON public.class_deck_state;

CREATE POLICY class_deck_state_staff_select ON public.class_deck_state
  FOR SELECT TO authenticated
  USING (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(auth.uid(), class_id)
    OR public.ta_has_active_lesson_for_class(auth.uid(), class_id)
  );

CREATE POLICY class_deck_state_staff_insert ON public.class_deck_state
  FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(auth.uid(), class_id)
  );

CREATE POLICY class_deck_state_staff_update ON public.class_deck_state
  FOR UPDATE TO authenticated
  USING (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(auth.uid(), class_id)
  )
  WITH CHECK (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(auth.uid(), class_id)
  );

CREATE POLICY class_deck_state_staff_delete ON public.class_deck_state
  FOR DELETE TO authenticated
  USING (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_class_lead_teacher(auth.uid(), class_id)
  );

-- ------------------------------------------------------------------ resources & storage: 48-hour TA window

-- A TA may read a resource ONLY when:
--   (a) it is explicitly tied to an assigned session currently inside its 48h window (resources.session_id), OR
--   (b) it has no session_id, is assigned to a class where the TA currently has an active 48h session s, AND was
--       added/updated within the last 48 hours (or within 24 hours before s.date while preparing that lesson).
CREATE OR REPLACE FUNCTION public.ta_may_read_resource(p_user uuid, p_resource uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_user IS NOT NULL
     AND p_resource IS NOT NULL
     AND COALESCE(public.has_role(p_user, 'teacher'::public.app_role), false)
     AND EXISTS (
       SELECT 1
         FROM public.resources r
        WHERE r.id = p_resource
          AND (
            (
              r.session_id IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM public.sessions s
                 WHERE s.id = r.session_id
                   AND public.ta_assigned_to_session(p_user, s.id)
                   AND public.session_in_ta_window(s.date, s.end_time, s.status::text)
              )
            )
            OR (
              r.session_id IS NULL
              AND EXISTS (
                SELECT 1
                  FROM public.resource_class_access rca
                  JOIN public.sessions s ON s.class_id = rca.class_id
                 WHERE rca.resource_id = r.id
                   AND public.ta_assigned_to_session(p_user, s.id)
                   AND public.session_in_ta_window(s.date, s.end_time, s.status::text)
                   AND (
                     GREATEST(r.created_at, COALESCE(r.updated_at, r.created_at)) >= now() - interval '48 hours'
                     OR (GREATEST(r.created_at, COALESCE(r.updated_at, r.created_at)) AT TIME ZONE 'Asia/Ho_Chi_Minh') >= (s.date::timestamp - interval '24 hours')
                   )
              )
            )
          )
     )
$f$;
REVOKE ALL ON FUNCTION public.ta_may_read_resource(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ta_may_read_resource(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resource_file_may_read(_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT auth.uid() IS NOT NULL AND (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_registered_teacher(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.resources r
       WHERE r.storage_key = _name
         AND public.ta_may_read_resource(auth.uid(), r.id)
    )
    OR EXISTS (
      SELECT 1
        FROM public.resources r
        JOIN public.resource_class_access rca ON rca.resource_id = r.id
        JOIN public.enrollments e ON e.class_id = rca.class_id
        JOIN public.students s ON s.id = e.student_id
       WHERE r.storage_key = _name
         AND r.visibility = 'shared'
         AND e.end_date IS NULL
         AND (
           COALESCE(public.can_view_student(s.id, auth.uid()), false)
           OR s.linked_user_id = auth.uid()
           OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = auth.uid())
         )
    )
  )
$f$;
REVOKE ALL ON FUNCTION public.resource_file_may_read(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resource_file_may_read(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Teachers and admins can view all resources" ON public.resources;
DROP POLICY IF EXISTS resources_teachers_admins_select ON public.resources;
DROP POLICY IF EXISTS resources_ta_window_select ON public.resources;
DROP POLICY IF EXISTS resources_staff_insert_own ON public.resources;
DROP POLICY IF EXISTS resources_staff_update_own ON public.resources;
DROP POLICY IF EXISTS resources_staff_delete_own ON public.resources;

CREATE POLICY resources_teachers_admins_select ON public.resources
  FOR SELECT TO authenticated
  USING (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_registered_teacher(auth.uid())
  );

CREATE POLICY resources_ta_window_select ON public.resources
  FOR SELECT TO authenticated
  USING (public.ta_may_read_resource(auth.uid(), id));

CREATE POLICY resources_staff_insert_own ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false) AND public.is_registered_teacher(auth.uid()))
    )
  );

CREATE POLICY resources_staff_update_own ON public.resources
  FOR UPDATE TO authenticated
  USING (
    uploaded_by = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false) AND public.is_registered_teacher(auth.uid()))
    )
  )
  WITH CHECK (
    uploaded_by = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false) AND public.is_registered_teacher(auth.uid()))
    )
  );

CREATE POLICY resources_staff_delete_own ON public.resources
  FOR DELETE TO authenticated
  USING (
    uploaded_by = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false) AND public.is_registered_teacher(auth.uid()))
    )
  );

-- Helper so policies on resource_class_access never trigger RLS recursion back through resources -> resource_class_access.
CREATE OR REPLACE FUNCTION public.resource_owned_by(p_resource uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT p_resource IS NOT NULL
     AND p_user IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM public.resources r
        WHERE r.id = p_resource AND r.uploaded_by = p_user
     )
$f$;
REVOKE ALL ON FUNCTION public.resource_owned_by(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resource_owned_by(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Teachers and admins can manage resource class access" ON public.resource_class_access;
DROP POLICY IF EXISTS rca_admin_all ON public.resource_class_access;
DROP POLICY IF EXISTS rca_teacher_select ON public.resource_class_access;
DROP POLICY IF EXISTS rca_teacher_insert ON public.resource_class_access;
DROP POLICY IF EXISTS rca_teacher_update ON public.resource_class_access;
DROP POLICY IF EXISTS rca_teacher_delete ON public.resource_class_access;
DROP POLICY IF EXISTS rca_ta_window_select ON public.resource_class_access;

CREATE POLICY rca_admin_all ON public.resource_class_access
  FOR ALL TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false))
  WITH CHECK (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

CREATE POLICY rca_teacher_select ON public.resource_class_access
  FOR SELECT TO authenticated
  USING (public.is_registered_teacher(auth.uid()));

CREATE POLICY rca_teacher_insert ON public.resource_class_access
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_registered_teacher(auth.uid())
    AND public.resource_owned_by(resource_id, auth.uid())
  );

CREATE POLICY rca_teacher_update ON public.resource_class_access
  FOR UPDATE TO authenticated
  USING (
    public.is_registered_teacher(auth.uid())
    AND public.resource_owned_by(resource_id, auth.uid())
  )
  WITH CHECK (
    public.is_registered_teacher(auth.uid())
    AND public.resource_owned_by(resource_id, auth.uid())
  );

CREATE POLICY rca_teacher_delete ON public.resource_class_access
  FOR DELETE TO authenticated
  USING (
    public.is_registered_teacher(auth.uid())
    AND public.resource_owned_by(resource_id, auth.uid())
  );

CREATE POLICY rca_ta_window_select ON public.resource_class_access
  FOR SELECT TO authenticated
  USING (
    public.ta_has_active_lesson_for_class(auth.uid(), class_id)
    AND public.ta_may_read_resource(auth.uid(), resource_id)
  );

-- Storage bucket 'resources': scoped to admins, registered teachers, active 48h TA window, and enrolled students/families.
DROP POLICY IF EXISTS "Authenticated users can view resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update own resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete own resources" ON storage.objects;
DROP POLICY IF EXISTS resources_files_select ON storage.objects;
DROP POLICY IF EXISTS resources_files_insert ON storage.objects;
DROP POLICY IF EXISTS resources_files_update ON storage.objects;
DROP POLICY IF EXISTS resources_files_delete ON storage.objects;

CREATE POLICY resources_files_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'resources'
    AND (
      public.resource_file_may_read(name)
      OR (
        split_part(name, '/', 1) = auth.uid()::text
        AND (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) OR public.is_registered_teacher(auth.uid()))
      )
    )
  );

CREATE POLICY resources_files_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'resources'
    AND split_part(name, '/', 1) = auth.uid()::text
    AND (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) OR public.is_registered_teacher(auth.uid()))
  );

CREATE POLICY resources_files_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'resources'
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (split_part(name, '/', 1) = auth.uid()::text AND public.is_registered_teacher(auth.uid()))
    )
  )
  WITH CHECK (
    bucket_id = 'resources'
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (split_part(name, '/', 1) = auth.uid()::text AND public.is_registered_teacher(auth.uid()))
    )
  );

CREATE POLICY resources_files_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'resources'
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (split_part(name, '/', 1) = auth.uid()::text AND public.is_registered_teacher(auth.uid()))
    )
  );

-- Transcript lesson_resources & bucket 'lesson-resources': lead teachers manage all; TAs read only within 48h window.
DROP POLICY IF EXISTS "teachers_manage_lesson_resources" ON public.lesson_resources;
DROP POLICY IF EXISTS lesson_resources_lead_teacher_all ON public.lesson_resources;
DROP POLICY IF EXISTS lesson_resources_ta_window_select ON public.lesson_resources;

CREATE POLICY lesson_resources_lead_teacher_all ON public.lesson_resources
  FOR ALL TO authenticated
  USING (public.is_class_lead_teacher(auth.uid(), class_id))
  WITH CHECK (public.is_class_lead_teacher(auth.uid(), class_id));

CREATE POLICY lesson_resources_ta_window_select ON public.lesson_resources
  FOR SELECT TO authenticated
  USING (
    public.ta_has_active_lesson_for_class(auth.uid(), class_id)
    AND created_at >= now() - interval '48 hours'
  );

CREATE OR REPLACE FUNCTION public.lesson_resource_file_staff_can(_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT auth.uid() IS NOT NULL
     AND COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
     AND split_part(_name, '/', 1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     AND public.is_class_lead_teacher(auth.uid(), split_part(_name, '/', 1)::uuid)
$f$;
REVOKE EXECUTE ON FUNCTION public.lesson_resource_file_staff_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_resource_file_staff_can(text) TO authenticated, service_role;

DROP POLICY IF EXISTS lesson_resource_files_ta_select ON storage.objects;
CREATE POLICY lesson_resource_files_ta_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'lesson-resources'
    AND EXISTS (
      SELECT 1 FROM public.lesson_resources lr
       WHERE lr.storage_path = name
         AND public.ta_has_active_lesson_for_class(auth.uid(), lr.class_id)
         AND lr.created_at >= now() - interval '48 hours'
    )
  );
