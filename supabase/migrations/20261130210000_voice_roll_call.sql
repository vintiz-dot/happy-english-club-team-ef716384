-- Voice roll call (owner, 30 Nov 2026): children's voiceprints from the first lesson. docs/VOICE_ROLL_CALL.md.
--
-- Why: 39 children have voiceprint consent and 10 have any voice on file, all of it from the old engine's taps on the
-- room mic, a different channel from the Lark transmitters the new engine hears. The Lark lessons' ordinary taps are
-- mostly too short to enrol, and Sun Class's ten voice cards were all refused. So a teacher runs a short "voice roll
-- call" in class: each child at their own Lark mic reads a card ("read") and talks about pictures ("talk") while the
-- teacher stands back and stays quiet. The screen writes the same lesson_speaker_marks rows as "Who's speaking".
--
-- What changes:
--   1. lesson_speaker_marks.roll_call_part ('read' | 'talk', NULL for every ordinary tap). A roll-call mark names ONE
--      child, and only a child whose voiceprint consent is granted (a trigger after lesson_speaker_marks_fill). The
--      lesson monitor (scripts/lesson-monitor/rollcall.py) runs such a turn until the next mark instead of ending it
--      at the teacher's first words, and keeps each part as its own sample once the teacher confirms the group.
--   2. lesson_monitor_publish_voice_stats: an enrolment row may also carry lessons (how many lessons the child's
--      confirmed voice comes from), newest (the newest sample's lesson date) and roll_call_s (seconds from roll calls).
--      Numbers and a date only; everything else is exactly as in 20261128190000.
--   3. lesson_voice_roll_call_roster(session): the lesson's children for the roll call screen: consent, today's mark,
--      the mic the board seats them at, their age (for the card), and their voice on file. Staff of the lesson.
--   4. lesson_monitor_voice_print_status(class): each child of the class, their voice on file and their latest roll
--      call results (ids, codes and numbers from the reports' mics.enrol.roll_call, never a line of the transcript),
--      for the class's teachers and admins. The reports themselves stay readable by the lesson's own teacher only.
-- Families see none of it: no policy or grant here reaches a family.
--
-- PASTE: after 20261121140000_lesson_speaker_marks.sql, 20261124120000_lesson_monitor_voiceprints.sql,
-- 20261126090000_voice_admin_overview.sql, 20261128090000_lesson_mic_seats.sql, 20261128190000_voice_stats_health.sql.
-- Safe to paste twice. Without it the roll call screen says it is not switched on yet, and the lesson monitor reads
-- the marks as before.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lesson_speaker_marks') IS NULL
     OR to_regclass('public.lesson_monitor_voiceprint_consents') IS NULL
     OR to_regclass('public.lesson_monitor_voice_stats') IS NULL
     OR to_regclass('public.lesson_mic_seats') IS NULL
     OR to_regclass('public.lesson_monitor_reports') IS NULL
     OR to_regprocedure('public.lesson_monitor_publish_voice_stats(jsonb)') IS NULL
     OR to_regprocedure('public.lesson_report_staff_can(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261121140000, 20261124120000, 20261126090000, 20261128090000 and 20261128190000';
  END IF;
END
$pre$;

-- ================================================================ 1. the roll-call marks
ALTER TABLE public.lesson_speaker_marks ADD COLUMN IF NOT EXISTS roll_call_part text;
ALTER TABLE public.lesson_speaker_marks DROP CONSTRAINT IF EXISTS lesson_speaker_marks_roll_call;
ALTER TABLE public.lesson_speaker_marks ADD CONSTRAINT lesson_speaker_marks_roll_call CHECK (
  roll_call_part IS NULL OR (roll_call_part IN ('read', 'talk') AND kind = 'student' AND cardinality(student_ids) = 1));

-- Runs after lesson_speaker_marks_fill (triggers of one event fire in name order), so student_ids is already clean.
CREATE OR REPLACE FUNCTION public.lesson_speaker_marks_roll_call_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- a mark of the wrong shape is left to the CHECK above, which names it
  IF NEW.roll_call_part IS NOT NULL AND NEW.kind = 'student' AND cardinality(NEW.student_ids) = 1 AND NOT EXISTS (
       SELECT 1 FROM public.lesson_monitor_voiceprint_consents c
        WHERE c.student_id = NEW.student_ids[1] AND c.status = 'granted') THEN
    RAISE EXCEPTION 'Only a child with voiceprint consent can do the voice roll call';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_speaker_marks_roll_call_check() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_speaker_marks_roll_call ON public.lesson_speaker_marks;
CREATE TRIGGER lesson_speaker_marks_roll_call BEFORE INSERT ON public.lesson_speaker_marks
  FOR EACH ROW EXECUTE FUNCTION public.lesson_speaker_marks_roll_call_check();

-- ================================================================ 2. the published figures
CREATE OR REPLACE FUNCTION public.lesson_monitor_publish_voice_stats(p_stats jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_key text; v_id bigint;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_stats IS NULL OR jsonb_typeof(p_stats) <> 'object' THEN RAISE EXCEPTION 'A snapshot is an object'; END IF;
  IF octet_length(p_stats::text) > 300000 THEN RAISE EXCEPTION 'That snapshot is too large'; END IF;
  FOR v_key IN SELECT jsonb_object_keys(p_stats) LOOP
    IF v_key NOT IN ('accuracy', 'enrolment', 'settings', 'health') THEN
      RAISE EXCEPTION 'A snapshot holds accuracy, enrolment, settings and health only (got %)', v_key;
    END IF;
  END LOOP;
  IF p_stats ? 'enrolment' THEN
    IF jsonb_typeof(p_stats->'enrolment') <> 'array'
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_stats->'enrolment') e
                   WHERE jsonb_typeof(e) <> 'object'
                      OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k
                                  WHERE k NOT IN ('student_id', 'seconds', 'samples', 'lessons', 'newest', 'roll_call_s'))) THEN
      RAISE EXCEPTION 'Enrolment is a list of student_id, seconds, samples, lessons, newest and roll_call_s only';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_stats->'enrolment') e
                WHERE (e ? 'newest' AND jsonb_typeof(e->'newest') <> 'null'
                       AND (jsonb_typeof(e->'newest') <> 'string' OR (e->>'newest') !~ '^\d{4}-\d{2}-\d{2}$'))
                   OR (e ? 'lessons' AND jsonb_typeof(e->'lessons') NOT IN ('number', 'null'))
                   OR (e ? 'roll_call_s' AND jsonb_typeof(e->'roll_call_s') NOT IN ('number', 'null'))) THEN
      RAISE EXCEPTION 'Enrolment: lessons and roll_call_s are numbers, newest a date';
    END IF;
  END IF;
  IF p_stats ? 'health' THEN
    IF jsonb_typeof(p_stats->'health') <> 'object'
       OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_stats->'health') k WHERE k NOT IN ('engine', 'last_run', 'lessons', 'precision')) THEN
      RAISE EXCEPTION 'Health holds engine, last_run, lessons and precision only';
    END IF;
    -- numbers about the engine: no child, no name, no lesson text, no voice data
    IF (p_stats->'health')::text ~* '"(student_id|student_name|child_id|child_name|full_name|name|children|text|vec|vecs|embedding|embeddings)"' THEN
      RAISE EXCEPTION 'Health may not name a child or carry voice data';
    END IF;
  END IF;
  INSERT INTO public.lesson_monitor_voice_stats (published_by, stats) VALUES (auth.uid(), p_stats) RETURNING id INTO v_id;
  DELETE FROM public.lesson_monitor_voice_stats WHERE id <= v_id - 60;
  RETURN jsonb_build_object('id', v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_publish_voice_stats(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_publish_voice_stats(jsonb) TO authenticated;

-- ================================================================ shared: the newest snapshot's figures per child
-- Internal (no grant): {student_id -> {seconds, samples, lessons, newest, roll_call_s}} and when it was published.
CREATE OR REPLACE FUNCTION public.lesson_monitor__voice_figures()
RETURNS TABLE (student_id uuid, seconds numeric, samples integer, lessons integer, newest date, roll_call_s numeric,
               published_at timestamptz, min_s numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH v AS (SELECT stats, published_at FROM public.lesson_monitor_voice_stats ORDER BY id DESC LIMIT 1)
  SELECT (e->>'student_id')::uuid,
         CASE WHEN jsonb_typeof(e->'seconds') = 'number' THEN (e->>'seconds')::numeric END,
         CASE WHEN jsonb_typeof(e->'samples') = 'number' THEN (e->>'samples')::numeric::integer END,
         CASE WHEN jsonb_typeof(e->'lessons') = 'number' THEN (e->>'lessons')::numeric::integer END,
         CASE WHEN jsonb_typeof(e->'newest') = 'string' AND (e->>'newest') ~ '^\d{4}-\d{2}-\d{2}$' THEN (e->>'newest')::date END,
         CASE WHEN jsonb_typeof(e->'roll_call_s') = 'number' THEN (e->>'roll_call_s')::numeric END,
         v.published_at,
         CASE WHEN jsonb_typeof(v.stats->'settings'->'enrol_min_s') = 'number' THEN (v.stats->'settings'->>'enrol_min_s')::numeric END
    FROM v, jsonb_array_elements(CASE WHEN jsonb_typeof(v.stats->'enrolment') = 'array' THEN v.stats->'enrolment' ELSE '[]'::jsonb END) e
   WHERE jsonb_typeof(e) = 'object' AND (e->>'student_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__voice_figures() FROM PUBLIC, anon, authenticated;

-- Internal (no grant): each roll-call part a report recorded for a class, with the teacher's answer to its group.
-- Only codes, ids and numbers are copied out of the report body.
CREATE OR REPLACE FUNCTION public.lesson_monitor__roll_call_rows(p_class uuid, p_since date)
RETURNS TABLE (student_id uuid, session_id uuid, session_date date, part text, outcome text, reason text,
               seconds numeric, clean_s numeric, heard_s numeric, teacher_s numeric, share numeric, lead_db numeric,
               mic text, group_key text, sounds_like uuid, answer text, answered_child uuid, learned boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (e->>'child')::uuid, r.session_id, r.session_date,
         CASE WHEN e->>'part' IN ('read', 'talk') THEN e->>'part' END,
         CASE WHEN e->>'outcome' IN ('group', 'refused') THEN e->>'outcome' END,
         CASE WHEN e->>'reason' ~ '^[a-z_]{1,40}$' THEN e->>'reason' END,
         CASE WHEN jsonb_typeof(e->'seconds') = 'number' THEN (e->>'seconds')::numeric END,
         CASE WHEN jsonb_typeof(e->'clean_s') = 'number' THEN (e->>'clean_s')::numeric END,
         CASE WHEN jsonb_typeof(e->'heard_s') = 'number' THEN (e->>'heard_s')::numeric END,
         CASE WHEN jsonb_typeof(e->'teacher_s') = 'number' THEN (e->>'teacher_s')::numeric END,
         CASE WHEN jsonb_typeof(e->'share') = 'number' THEN (e->>'share')::numeric END,
         CASE WHEN jsonb_typeof(e->'lead_db') = 'number' THEN (e->>'lead_db')::numeric END,
         CASE WHEN e->>'mic' ~ '^mic[1-4]$' THEN e->>'mic' END,
         CASE WHEN e->>'group' ~ '^G[0-9]{1,3}$' THEN e->>'group' END,
         CASE WHEN (e->>'sounds_like') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (e->>'sounds_like')::uuid END,
         g.answer, g.student_id, g.learned_at IS NOT NULL
    FROM public.lesson_monitor_reports r
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(r.body->'mics'->'enrol'->'roll_call') = 'array' THEN r.body->'mics'->'enrol'->'roll_call' ELSE '[]'::jsonb END) e
    LEFT JOIN public.lesson_monitor_voice_groups g ON g.report_id = r.id AND g.group_key = e->>'group'
   WHERE r.class_id = p_class AND r.session_date >= p_since AND jsonb_typeof(e) = 'object'
     AND (e->>'child') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__roll_call_rows(uuid, date) FROM PUBLIC, anon, authenticated;

-- ================================================================ 3. the roll call screen's roster
CREATE OR REPLACE FUNCTION public.lesson_voice_roll_call_roster(p_session uuid)
RETURNS TABLE (student_id uuid, full_name text, avatar_url text, age_years integer, consent text, attendance text,
               mic smallint, seconds numeric, samples integer, lessons integer, newest date, roll_call_s numeric,
               published_at timestamptz, min_s numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the staff of this lesson can run its voice roll call' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  WITH s AS (SELECT id, class_id, date FROM public.sessions WHERE id = p_session),
  kids AS (
    SELECT DISTINCT st.id, st.full_name, st.avatar_url, st.date_of_birth, s.date AS on_date
      FROM s JOIN public.enrollments en ON en.class_id = s.class_id
        AND en.start_date <= s.date AND (en.end_date IS NULL OR en.end_date >= s.date)
      JOIN public.students st ON st.id = en.student_id),
  f AS (SELECT * FROM public.lesson_monitor__voice_figures())
  SELECT k.id, k.full_name, k.avatar_url,
         CASE WHEN k.date_of_birth IS NOT NULL AND k.date_of_birth <= k.on_date
              THEN extract(year FROM age(k.on_date, k.date_of_birth))::integer END,
         (SELECT c.status FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = k.id),
         (SELECT a.status FROM public.attendance a WHERE a.session_id = p_session AND a.student_id = k.id),
         (SELECT m.mic FROM public.lesson_mic_seats m WHERE m.session_id = p_session AND m.student_id = k.id
           ORDER BY m.at DESC, m.created_at DESC LIMIT 1),
         f.seconds, f.samples, f.lessons, f.newest, f.roll_call_s,
         (SELECT max(x.published_at) FROM f x), (SELECT max(x.min_s) FROM f x)
    FROM kids k LEFT JOIN f ON f.student_id = k.id
   ORDER BY k.full_name;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_voice_roll_call_roster(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_voice_roll_call_roster(uuid) TO authenticated;

-- ================================================================ 4. who has a usable print, and why a roll call was refused
-- {published_at, min_s, children: [{student_id, name, consent, seconds, samples, lessons, newest, roll_call_s,
--   roll_calls: [{date, session_id, part, outcome, reason, seconds, clean_s, heard_s, teacher_s, share, lead_db, mic,
--                 group, sounds_like, answer, confirmed, learned}]  (newest first, at most 8)}]}
-- The children enrolled in the class today (Hanoi); roll calls of the last 180 days.
CREATE OR REPLACE FUNCTION public.lesson_monitor_voice_print_status(p_class uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(), 'admin'::public.app_role)
                                OR public.is_teacher_of_class(auth.uid(), p_class)) THEN
    RAISE EXCEPTION 'Only the class''s teachers and admins can see its voiceprints' USING ERRCODE = 'insufficient_privilege';
  END IF;
  WITH f AS (SELECT * FROM public.lesson_monitor__voice_figures()),
  rc AS (SELECT * FROM public.lesson_monitor__roll_call_rows(p_class, v_today - 180)),
  kids AS (
    SELECT DISTINCT st.id, st.full_name
      FROM public.enrollments en JOIN public.students st ON st.id = en.student_id
     WHERE en.class_id = p_class AND en.start_date <= v_today AND (en.end_date IS NULL OR en.end_date >= v_today))
  SELECT jsonb_build_object(
    'published_at', (SELECT max(published_at) FROM f),
    'min_s', (SELECT max(min_s) FROM f),
    'children', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'student_id', k.id, 'name', k.full_name,
        'consent', (SELECT c.status FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = k.id),
        'seconds', f.seconds, 'samples', f.samples, 'lessons', f.lessons, 'newest', f.newest, 'roll_call_s', f.roll_call_s,
        'roll_calls', COALESCE((SELECT jsonb_agg(x ORDER BY x->>'date' DESC, x->>'part') FROM (
            SELECT jsonb_build_object('date', rc.session_date, 'session_id', rc.session_id, 'part', rc.part,
                     'outcome', rc.outcome, 'reason', rc.reason, 'seconds', rc.seconds, 'clean_s', rc.clean_s,
                     'heard_s', rc.heard_s, 'teacher_s', rc.teacher_s, 'share', rc.share, 'lead_db', rc.lead_db,
                     'mic', rc.mic, 'group', rc.group_key, 'sounds_like', rc.sounds_like, 'answer', rc.answer,
                     'confirmed', COALESCE(rc.answer = 'child' AND rc.answered_child = k.id, false),
                     'learned', rc.learned) AS x
              FROM rc WHERE rc.student_id = k.id
             ORDER BY rc.session_date DESC, rc.part LIMIT 8) t), '[]'::jsonb))
        ORDER BY k.full_name)
      FROM kids k LEFT JOIN f ON f.student_id = k.id), '[]'::jsonb)) INTO v;
  RETURN v;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_print_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_print_status(uuid) TO authenticated;

COMMIT;
