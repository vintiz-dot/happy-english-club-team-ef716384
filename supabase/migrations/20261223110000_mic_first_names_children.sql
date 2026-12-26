-- Naming by mic first goes live (owner, 23 Dec 2026: "do 1 and 2", after the hand-checked test set passed).
--
-- Why: the lesson server's mic-first rule (scripts/lesson-monitor/micfirst.py) ran in shadow from 10 Dec 2026. On
-- the hand-checked test set (450 settled turns over 7 lessons, the bar in gold_score.py: 300 turns, 99 % right, no
-- wrong name) the 3D-Speaker voice model with floor_q 0.15 named 133 turns right and none wrong. Until now nothing it
-- decided reached a report: the children's speech it could name stayed in unnamed voice groups nobody answers.
--
-- What changes (the lesson server decides which clips are a child's; the database agrees or refuses, exactly as for a
-- clean voice roll call, 20261210140000):
--   1. lesson_monitor_voice_groups_kind: a group may be kind 'mic_first' (one per child the rule named: the clips the
--      child's own mic carried and the child's own voice of this lesson agreed with).
--   2. lesson_monitor_voice_groups_auto: an automatic answer may sit on a 'mic_first' group (still only "this child").
--   3. lesson_monitor_save_voice_groups: exactly 20261208100000's, with the new kind accepted.
--   4. lesson_monitor_auto_name_voice_groups: exactly 20261210140000's, plus 'mic_first', judged as a roll call: named
--      when unanswered, saved without a wait reason, suggested as that child, the child's voiceprint consent stands,
--      and the child is not PAUSED. The teacher's undo is unchanged and covers it (lesson_monitor_name_voice_group,
--      20261201170000): changing or clearing an automatic answer writes a tombstone and pauses that child, so the
--      child's next mic-first groups, roll calls and readings wait until a teacher has confirmed two.
--
-- A named group's lines become the child's verified speech ('named' in speaking_journey__lines): the family's
-- learning journey, the lesson report's child highlights and Reception TV line cards read them. A 'mic_first' group
-- never teaches a voiceprint by itself: the lesson server adds no sample for it (only a teacher's own answer to it
-- would teach, as for any group).
--
-- A lesson server from before this change never sends the kind. A server with it on a database without this file is
-- refused at the save ("A group's kind is ..."), so it saves no groups for that lesson; apply this file first (the
-- automatic deploy does, on merge, before anyone presses "Update the server").
--
-- Applied by the automatic deploy. Safe to run twice. Changes no rows. No edge function.
-- Test: scripts/pgtest/mic-first-names-children.test.mjs.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)') IS NULL
     OR to_regprocedure('public.lesson_monitor_save_voice_groups(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the daily reading (20261201170000) is not installed';
  END IF;
  IF pg_get_functiondef('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)'::regprocedure) NOT LIKE '%roll_calls%' THEN
    RAISE EXCEPTION 'Refusing to install: 20261210140000 (a clean roll call teaches by itself) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1 + 2. the kind, and an automatic answer on it
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_kind;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_kind
  CHECK (kind IN ('voice', 'enrol', 'roll_call', 'reading', 'mic_first'));
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_auto;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_auto
  CHECK (answer_source IS DISTINCT FROM 'auto' OR (kind IN ('reading', 'roll_call', 'mic_first') AND answer = 'child'));

-- ================================================================ 3. the lesson server saves a report's groups
-- As in 20261208100000, with 'mic_first' accepted.
CREATE OR REPLACE FUNCTION public.lesson_monitor_save_voice_groups(p_recording uuid, p_groups jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.lesson_monitor_reports%ROWTYPE;
  g jsonb;
  v_sug uuid;
  v_kind text;
  v_wait text;
  v_saved integer := 0;
  v_dropped integer := 0;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.lesson_monitor_reports WHERE recording_id = p_recording;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Save the report first'; END IF;
  IF p_groups IS NULL OR jsonb_typeof(p_groups) <> 'array' OR jsonb_array_length(p_groups) > 200 THEN
    RAISE EXCEPTION 'Groups are a list of at most 200';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups WHERE report_id = r.id) THEN
    RAISE EXCEPTION 'This report''s voice groups are already saved';
  END IF;
  -- the learning journey is rebuilt once, below, not after every group (20261208100000)
  PERFORM set_config('speaking_journey.defer', 'on', true);
  FOR g IN SELECT * FROM jsonb_array_elements(p_groups) LOOP
    v_kind := CASE WHEN jsonb_typeof(g->'kind') IS NULL OR jsonb_typeof(g->'kind') = 'null'
                   THEN COALESCE(public.lesson_monitor__body_group_kind(r.body, g->>'key'), 'voice')
                   ELSE g->>'kind' END;
    IF jsonb_typeof(g->'kind') NOT IN ('string', 'null')
       OR v_kind NOT IN ('voice', 'enrol', 'roll_call', 'reading', 'mic_first') THEN
      RAISE EXCEPTION 'A group''s kind is voice, enrol, roll_call, reading or mic_first';
    END IF;
    v_wait := CASE WHEN jsonb_typeof(g->'wait') = 'string' THEN g->>'wait' END;
    IF (jsonb_typeof(g->'wait') IS NOT NULL AND jsonb_typeof(g->'wait') NOT IN ('string', 'null'))
       OR (v_wait IS NOT NULL AND v_wait !~ '^[a-z_]{1,32}$') THEN
      RAISE EXCEPTION 'A group''s wait is a short code (lower-case letters and _)';
    END IF;
    IF v_wait = 'check' THEN v_wait := NULL; END IF;
    v_sug := NULL;
    IF jsonb_typeof(g->'suggested') = 'string' AND (g->>'suggested') ~* '^[0-9a-f-]{36}$' THEN
      v_sug := (g->>'suggested')::uuid;
      IF NOT public.lesson_monitor__voiceprint_ok(v_sug, r.class_id, r.session_date) THEN
        v_sug := NULL;
        v_dropped := v_dropped + 1;
      END IF;
    END IF;
    INSERT INTO public.lesson_monitor_voice_groups
      (report_id, group_key, recording_id, class_id, session_date, seconds, line_count, suggested_student, suggested_score,
       kind, wait_reason)
    VALUES (r.id, g->>'key', r.recording_id, r.class_id, r.session_date,
            round(COALESCE((g->>'seconds')::numeric, 0), 1), COALESCE((g->>'lines')::integer, 0),
            v_sug, CASE WHEN v_sug IS NULL THEN NULL ELSE (g->>'score')::real END,
            v_kind, v_wait);
    v_saved := v_saved + 1;
  END LOOP;
  PERFORM set_config('speaking_journey.defer', '', true);
  PERFORM public.speaking_journey__refresh(r.id);
  PERFORM public.lesson_monitor__audit('voice_groups_saved', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('groups', v_saved, 'suggestions_dropped', v_dropped));
  RETURN jsonb_build_object('groups', v_saved, 'suggestions_dropped', v_dropped);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_save_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_save_voice_groups(uuid, jsonb) TO authenticated;

-- ================================================================ 4. readings, clean roll calls and mic-first names
-- p_groups: [{"key":"G7","student":"<uuid>","detail":{...}}, ...]. Returns {named: [key...], refused: [{key, why}]}.
-- why: not_reading (no such reading, roll-call or mic-first group), answered, the group's own wait code,
-- not_suggested, no_consent, paused, and for a reading only first_readings. Nothing is learned here.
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
  v_mic integer := 0;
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
    IF v.report_id IS NULL OR v.kind IS NULL OR v.kind NOT IN ('reading', 'roll_call', 'mic_first') THEN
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
        -- a roll call (known by the tap) or a mic-first group (known by the child's own mic and this lesson's voice):
        -- no confirmed readings are needed; a teacher's correction still pauses the child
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
      IF v.kind = 'mic_first' THEN v_mic := v_mic + 1; END IF;
    ELSE
      -- a group of these kinds still waiting for the teacher says why (an answered one, or another kind, is left)
      IF v.report_id IS NOT NULL AND v.kind IN ('reading', 'roll_call', 'mic_first') AND v.answer IS NULL AND v.wait_reason IS NULL THEN
        UPDATE public.lesson_monitor_voice_groups SET wait_reason = v_why WHERE report_id = r.id AND group_key = v_key;
      END IF;
      v_refused := v_refused || jsonb_build_object('key', v_key, 'why', v_why);
      v_whys := v_whys || jsonb_build_object(v_why, COALESCE((v_whys->>v_why)::integer, 0) + 1);
    END IF;
  END LOOP;
  PERFORM set_config('speaking_journey.defer', '', true);
  PERFORM public.speaking_journey__refresh(r.id);
  PERFORM public.lesson_monitor__audit('voice_groups_auto_named', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('named', jsonb_array_length(v_named), 'roll_calls', v_roll, 'mic_first', v_mic,
                       'refused', jsonb_array_length(v_refused), 'why', v_whys));
  RETURN jsonb_build_object('named', v_named, 'refused', v_refused);
END;
$$;

REVOKE ALL ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) TO authenticated;

COMMIT;
