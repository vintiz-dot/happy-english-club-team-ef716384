-- A clean voice roll call teaches the child's voice at once (owner, 10 Dec 2026: "Yes, when the roll call is clean":
-- "A roll call that passes every check (own mic, one voice, 20 seconds) teaches that child's voice at once. The
-- teacher can still undo it.").
--
-- Why: voiceprints learned only from a teacher's answer, and in the last eight lessons with Lark mics one lesson's
-- questions were answered (about 250 wait). No child had a print the engine could name by, so 6 % of the children's
-- speech got a name. In a voice roll call the teacher taps the child, the child reads and talks at their own mic,
-- and the lesson server already checks it is one voice with 20 s of clean speech: who is speaking is known without a
-- second confirmation.
--
-- What changes (the lesson server decides which roll calls are clean, autoteach.decide_roll_call; the database
-- agrees or refuses, as it does for a daily reading):
--   1. lesson_monitor_voice_groups_auto: an answer with answer_source 'auto' may sit on a 'roll_call' group as well
--      as on a 'reading' group (still only the answer "this child").
--   2. lesson_monitor_auto_name_voice_groups: exactly 20261208100000's, plus the roll call. A roll-call group is
--      named when it is unanswered, was saved without a wait reason, is suggested as that child, the child's
--      voiceprint consent stands, and the child is not PAUSED. It does not need the two teacher-confirmed readings a
--      reading needs (lesson_monitor_voice_reading_trust.auto_since): those guard a voice MATCH, and here the child
--      is known by the tap. A refused roll call keeps waiting with its reason, like a reading.
--      The teacher's undo is unchanged and already covers it (lesson_monitor_name_voice_group, 20261201170000):
--      changing or clearing an automatic answer writes a tombstone (the server takes the samples back out) and
--      pauses that child, so the child's next roll calls and readings wait until a teacher has confirmed two.
--   3. lesson_monitor__auto_detail: "mic" may be mic1 to mic8 (the students' mic of the two-channel kit is mic 5;
--      20261209010000 allowed eight mics everywhere else).
--
-- A lesson server from before this change never sends a roll call here, and a server with this change on a database
-- without this file is answered "not_reading": the roll call waits for the teacher, as before. Either order is safe.
--
-- Applied by the automatic deploy. Safe to run twice. Changes no rows. No edge function.
-- Test: scripts/pgtest/roll-call-teaches-by-itself.test.mjs.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)') IS NULL
     OR to_regclass('public.lesson_monitor_voice_reading_trust') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the daily reading (20261201170000) is not installed';
  END IF;
  IF pg_get_functiondef('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)'::regprocedure) NOT LIKE '%speaking_journey.defer%' THEN
    RAISE EXCEPTION 'Refusing to install: 20261208100000 (voice groups save with one rebuild) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1. an automatic answer may sit on a roll call
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_auto;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_auto
  CHECK (answer_source IS DISTINCT FROM 'auto' OR (kind IN ('reading', 'roll_call') AND answer = 'child'));

-- ================================================================ 3. the numbers kept with an automatic answer
-- As in 20261201170000, with mic1 to mic8.
CREATE OR REPLACE FUNCTION public.lesson_monitor__auto_detail(p jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN COALESCE((
    SELECT jsonb_object_agg(e.k, e.v)
      FROM jsonb_each(p) AS e(k, v)
     WHERE (e.k IN ('score', 'other', 'margin', 'clean_s', 'share', 'one_voice') AND jsonb_typeof(e.v) = 'number')
        OR (e.k = 'mic' AND jsonb_typeof(e.v) = 'string' AND (e.v #>> '{}') ~ '^mic[1-8]$')
        OR (e.k IN ('model', 'calibration') AND jsonb_typeof(e.v) = 'string' AND (e.v #>> '{}') ~ '^[a-z0-9_.:-]{1,40}$')
  ), '{}'::jsonb) END;
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__auto_detail(jsonb) FROM PUBLIC, anon, authenticated;

-- ================================================================ 2. readings and clean roll calls named by themselves
-- p_groups: [{"key":"G7","student":"<uuid>","detail":{...}}, ...]. Returns {named: [key...], refused: [{key, why}]}.
-- why: not_reading (no such reading or roll-call group), answered, the group's own wait code, not_suggested,
-- no_consent, paused, and for a reading only first_readings. Nothing is learned here: the VM adds samples for the
-- named keys only, then calls lesson_monitor_voice_learned.
CREATE OR REPLACE FUNCTION public.lesson_monitor_auto_name_voice_groups(p_recording uuid, p_groups jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.lesson_monitor_reports%ROWTYPE;
  v public.lesson_monitor_voice_groups%ROWTYPE;
  t public.lesson_monitor_voice_reading_trust%ROWTYPE;
  g jsonb;
  v_key text;
  v_student uuid;
  v_why text;
  v_named jsonb := '[]'::jsonb;
  v_refused jsonb := '[]'::jsonb;
  v_whys jsonb := '{}'::jsonb;
  v_roll integer := 0;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.lesson_monitor_reports WHERE recording_id = p_recording;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Save the report first'; END IF;
  IF p_groups IS NULL OR jsonb_typeof(p_groups) <> 'array' OR jsonb_array_length(p_groups) > 200 THEN
    RAISE EXCEPTION 'Groups are a list of at most 200';
  END IF;
  -- the learning journey is rebuilt once, below, not after every group (20261208100000)
  PERFORM set_config('speaking_journey.defer', 'on', true);
  FOR g IN SELECT * FROM jsonb_array_elements(p_groups) LOOP
    IF jsonb_typeof(g) <> 'object' OR jsonb_typeof(g->'key') IS DISTINCT FROM 'string' OR (g->>'key') !~ '^G[0-9]{1,3}$' THEN
      RAISE EXCEPTION 'Each group is {key, student, detail} with a key like G7';
    END IF;
    v_key := g->>'key';
    v_student := CASE WHEN jsonb_typeof(g->'student') = 'string'
                       AND (g->>'student') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      THEN (g->>'student')::uuid END;
    v_why := NULL;
    -- (SELECT INTO leaves every field NULL when no row is found)
    SELECT * INTO v FROM public.lesson_monitor_voice_groups WHERE report_id = r.id AND group_key = v_key FOR UPDATE;
    IF v.report_id IS NULL OR v.kind IS NULL OR v.kind NOT IN ('reading', 'roll_call') THEN
      v_why := 'not_reading';
    ELSIF v.answer IS NOT NULL THEN
      v_why := 'answered';
    ELSIF v.wait_reason IS NOT NULL THEN
      v_why := v.wait_reason;
    ELSIF v_student IS NULL OR v.suggested_student IS DISTINCT FROM v_student THEN
      v_why := 'not_suggested';
    ELSIF NOT public.lesson_monitor__voiceprint_ok(v_student, v.class_id, v.session_date) THEN
      v_why := 'no_consent';
    ELSE
      SELECT * INTO t FROM public.lesson_monitor_voice_reading_trust WHERE student_id = v_student FOR SHARE;
      IF v.kind = 'reading' THEN
        IF t.student_id IS NULL OR t.auto_since IS NULL THEN
          v_why := CASE WHEN t.paused_at IS NOT NULL THEN 'paused' ELSE 'first_readings' END;
        END IF;
      ELSIF t.paused_at IS NOT NULL THEN
        -- a roll call: the child is known by the tap, so no confirmed readings are needed; a pause still holds
        v_why := 'paused';
      END IF;
    END IF;

    IF v_why IS NULL THEN
      UPDATE public.lesson_monitor_voice_groups
         SET answer = 'child', student_id = v_student, answer_source = 'auto',
             answered_by = auth.uid(), answered_at = now(), learned_at = NULL, wait_reason = NULL,
             auto_detail = public.lesson_monitor__auto_detail(g->'detail')
       WHERE report_id = r.id AND group_key = v_key;
      v_named := v_named || to_jsonb(v_key);
      IF v.kind = 'roll_call' THEN v_roll := v_roll + 1; END IF;
    ELSE
      -- a reading or a roll call still waiting for the teacher says why (an answered one, or another kind, is left)
      IF v.report_id IS NOT NULL AND v.kind IN ('reading', 'roll_call') AND v.answer IS NULL AND v.wait_reason IS NULL THEN
        UPDATE public.lesson_monitor_voice_groups SET wait_reason = v_why WHERE report_id = r.id AND group_key = v_key;
      END IF;
      v_refused := v_refused || jsonb_build_object('key', v_key, 'why', v_why);
      v_whys := v_whys || jsonb_build_object(v_why, COALESCE((v_whys->>v_why)::integer, 0) + 1);
    END IF;
  END LOOP;
  PERFORM set_config('speaking_journey.defer', '', true);
  PERFORM public.speaking_journey__refresh(r.id);
  PERFORM public.lesson_monitor__audit('voice_groups_auto_named', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('named', jsonb_array_length(v_named), 'roll_calls', v_roll,
                       'refused', jsonb_array_length(v_refused), 'why', v_whys));
  RETURN jsonb_build_object('named', v_named, 'refused', v_refused);
END;
$$;

REVOKE ALL ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) TO authenticated;

COMMIT;
