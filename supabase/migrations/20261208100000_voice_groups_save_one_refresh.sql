-- Voice groups save again on long Lark lessons, and their audio is not deleted when they did not (owner's fix
-- thread, 8 Dec 2026 Hanoi).
--
-- What went wrong (Sun Class 6 Dec, report 6ed2b94a): lesson_monitor_save_voice_groups inserts its groups one
-- statement at a time, and the statement trigger speaking_journey_on_groups_ins rebuilt the learning journey after
-- EVERY insert. Since the learning-journey files of 7 Dec one rebuild takes ~0.5 s on a long Lark lesson with a filled
-- mic board, so 40 groups took ~20 s and the 8 s statement timeout cancelled the save: no groups, and the lesson's
-- audio was deleted 3 hours later because no group was "waiting".
--
-- This file:
--   1. speaking_journey__on_groups skips its rebuild while the transaction-local setting speaking_journey.defer is
--      'on'. Only the two functions below set it, and each rebuilds the report once at its end. Every other change
--      to the groups (a teacher's answer, a deletion) rebuilds as before.
--   2. lesson_monitor_save_voice_groups and lesson_monitor_auto_name_voice_groups: exactly 20261201170000's, plus
--      that setting and one rebuild at the end. Same checks, same answers, same audit rows.
--   3. recorder__voice_groups_waiting (the retention rule's question "does a group still wait for a teacher?") also
--      answers yes when the report lists voice groups (body.voice.groups) but none were saved: a failed save keeps
--      the audio, still at most 7 days after the report (recorder_transcribed_audio_deletable is unchanged).
--
-- PASTE: in the Supabase SQL editor, after 20261201170000 and 20261207150000. Idempotent; safe to paste twice.
-- It changes no rows.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.speaking_journey__refresh(uuid)') IS NULL
     OR to_regprocedure('public.speaking_journey__on_groups()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the speaking journey (20261205140000) is not installed';
  END IF;
  IF to_regprocedure('public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the daily reading (20261201170000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder__voice_groups_waiting(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261127140000 (audio kept for voice groups) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1. the trigger can wait for the end
-- As in 20261205140000, plus the first line.
CREATE OR REPLACE FUNCTION public.speaking_journey__on_groups()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_report uuid;
BEGIN
  -- inside lesson_monitor_save_voice_groups / _auto_name_voice_groups, which rebuild once at their end
  IF current_setting('speaking_journey.defer', true) = 'on' THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN
    FOR v_report IN SELECT DISTINCT report_id FROM old_rows LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  ELSE
    FOR v_report IN SELECT DISTINCT report_id FROM new_rows LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.speaking_journey__on_groups() FROM PUBLIC, anon, authenticated;

-- ================================================================ 2. the VM saves a report's groups: one rebuild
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
    IF jsonb_typeof(g->'kind') NOT IN ('string', 'null') OR v_kind NOT IN ('voice', 'enrol', 'roll_call', 'reading') THEN
      RAISE EXCEPTION 'A group''s kind is voice, enrol, roll_call or reading';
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

-- ================================================================ 2b. readings named by themselves: one rebuild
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
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.lesson_monitor_reports WHERE recording_id = p_recording;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Save the report first'; END IF;
  IF p_groups IS NULL OR jsonb_typeof(p_groups) <> 'array' OR jsonb_array_length(p_groups) > 200 THEN
    RAISE EXCEPTION 'Groups are a list of at most 200';
  END IF;
  -- the learning journey is rebuilt once, below, not after every reading (20261208100000)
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
    IF v.report_id IS NULL OR v.kind IS DISTINCT FROM 'reading' THEN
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
      IF t.student_id IS NULL OR t.auto_since IS NULL THEN
        v_why := CASE WHEN t.paused_at IS NOT NULL THEN 'paused' ELSE 'first_readings' END;
      END IF;
    END IF;

    IF v_why IS NULL THEN
      UPDATE public.lesson_monitor_voice_groups
         SET answer = 'child', student_id = v_student, answer_source = 'auto',
             answered_by = auth.uid(), answered_at = now(), learned_at = NULL, wait_reason = NULL,
             auto_detail = public.lesson_monitor__auto_detail(g->'detail')
       WHERE report_id = r.id AND group_key = v_key;
      v_named := v_named || to_jsonb(v_key);
    ELSE
      -- a reading still waiting for the teacher says why (an answered one, or another kind, is left as it is)
      IF v.report_id IS NOT NULL AND v.kind = 'reading' AND v.answer IS NULL AND v.wait_reason IS NULL THEN
        UPDATE public.lesson_monitor_voice_groups SET wait_reason = v_why WHERE report_id = r.id AND group_key = v_key;
      END IF;
      v_refused := v_refused || jsonb_build_object('key', v_key, 'why', v_why);
      v_whys := v_whys || jsonb_build_object(v_why, COALESCE((v_whys->>v_why)::integer, 0) + 1);
    END IF;
  END LOOP;
  PERFORM set_config('speaking_journey.defer', '', true);
  PERFORM public.speaking_journey__refresh(r.id);
  PERFORM public.lesson_monitor__audit('voice_groups_auto_named', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('named', jsonb_array_length(v_named), 'refused', jsonb_array_length(v_refused), 'why', v_whys));
  RETURN jsonb_build_object('named', v_named, 'refused', v_refused);
END;
$$;

REVOKE ALL ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) TO authenticated;

-- ================================================================ 3. a failed save keeps the audio
-- As in 20261127140000, plus: the report lists voice groups and not one of them is in the table.
CREATE OR REPLACE FUNCTION public.recorder__voice_groups_waiting(p_report uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g WHERE g.report_id = p_report AND g.answered_at IS NULL)
      OR (NOT EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g WHERE g.report_id = p_report)
          AND EXISTS (SELECT 1 FROM public.lesson_monitor_reports rep
                       WHERE rep.id = p_report
                         AND jsonb_typeof(rep.body->'voice'->'groups') = 'array'
                         AND jsonb_array_length(rep.body->'voice'->'groups') > 0));
$function$;
REVOKE ALL ON FUNCTION public.recorder__voice_groups_waiting(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder__voice_groups_waiting(uuid) TO authenticated, service_role;

COMMIT;
