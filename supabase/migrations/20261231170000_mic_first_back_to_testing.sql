-- Naming by mic first goes back to silent testing (owner's decision list, 31 Dec 2026).
--
-- The lesson server may keep measuring the rule, but no child is named by it until 4 of 5 held-out lessons pass
-- (scripts/lesson-monitor/gold_score.py, "held_out"). The server's own switch (HEC_MIC_FIRST_LIVE, now off unless set
-- to 1) reaches the server only at its next update; this file holds the line in the database from the deploy on:
--   1. lesson_monitor__mic_first_live(): false. Going live again is one new migration that makes it true (and the
--      server's switch), after the owner's yes.
--   2. lesson_monitor_auto_name_voice_groups: exactly 20261223110000's, plus one refusal: a 'mic_first' group waits
--      with why 'silent_testing'. Voice roll calls and daily readings are judged exactly as before.
--
-- Changes no rows. Safe to run twice. Test: scripts/pgtest/mic-first-names-children.test.mjs.

BEGIN;

DO $pre$
BEGIN
  IF pg_get_functiondef('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)'::regprocedure) NOT LIKE '%mic_first%' THEN
    RAISE EXCEPTION 'Refusing to install: 20261223110000 (mic first names children) is not installed';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.lesson_monitor__mic_first_live()
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT false $$;
REVOKE ALL ON FUNCTION public.lesson_monitor__mic_first_live() FROM PUBLIC, anon, authenticated;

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
    ELSIF v.kind = 'mic_first' AND NOT public.lesson_monitor__mic_first_live() THEN
      v_why := 'silent_testing';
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
