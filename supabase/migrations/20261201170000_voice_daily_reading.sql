-- The daily voice reading and readings that teach by themselves (owner, 1 Dec 2026, decisions O1, O2, O5).
--
-- Why: every lesson, each child reads a short daily script (20-30 s) at their own Lark mic, which keeps that child's
-- voiceprint training. A child's first 2 readings wait for the teacher's confirmation; after that a reading teaches by
-- itself when the lesson monitor (the VM, signed in as an admin) is sure: one clear voice at the child's mic, like that
-- child's print and like no other child's. Anything doubtful waits for the teacher. A teacher who corrects a reading
-- that taught by itself pauses it for that child until 2 new readings are confirmed. Precision first.
--
-- What changes:
--   1. lesson_speaker_marks: roll_call_part may also be 'script' (the daily reading), with script_id
--      ('picture-07', 'junior-12', 'teen-03'), required for a script part and refused on any other mark. The consent
--      trigger of 20261130210000 is unchanged: only a child with voiceprint consent reads.
--   2. lesson_monitor_voice_groups: kind ('voice' | 'enrol' | 'roll_call' | 'reading'), answer_source ('teacher' |
--      'auto', NULL while unanswered), wait_reason (a code: why a reading waits for the teacher) and auto_detail (the
--      numbers behind a reading that taught by itself: score, other, margin, clean_s, mic, share, one_voice, model,
--      calibration; nothing else). Old answers are backfilled as 'teacher'; old groups' kind is read from their report.
--   3. lesson_monitor_voice_reading_trust (one row per child): readings confirmed by a teacher, since when the child's
--      readings teach by themselves, and a pause. Admins read it; every write is a function below. A consent withdrawal
--      deletes the row. A merge of two records leaves it with the dropped record (the kept child earns its own).
--   4. lesson_monitor_save_voice_groups: each group may carry "kind" and "wait". A group sent without a kind (an older
--      VM) takes it from its report, as the backfill does, else 'voice'; no wait, as before. The engine's spot check
--      ("check") is not stored: which readings would have taught themselves stays in the VM's sealed file (D8).
--   5. lesson_monitor_auto_name_voice_groups (new, admin only = the VM): names reading groups as the suggested child,
--      answer_source 'auto', only where the database agrees: a 'reading' group, unanswered, not waiting, the suggested
--      child, voiceprint consent, and that child's readings teach by themselves. Every other key is refused with a code,
--      which becomes the group's wait_reason. The VM adds samples only for the keys named.
--   6. lesson_monitor_name_voice_group: answer_source 'teacher'; a teacher's confirmation of a roll-call or reading group
--      counts toward the 2; a teacher changing or clearing a reading that taught by itself pauses that child; clearing or
--      changing any answer leaves a tombstone so the VM takes out whatever samples it may hold of that group.
--   7. lesson_monitor_voice_untrain + lesson_monitor_voice_untrains() / lesson_monitor_voice_untrained(ids): the
--      tombstones (recording, group), admin only. Run them BEFORE learning from answers in each batch.
--   8. lesson_monitor_voice_answers (DROP + CREATE): adds answer_source and kind.
--   9. lesson_monitor_voice_overview: the answer counts and the shown guess's accuracy are TEACHER answers only, and the
--      accuracy counts ordinary voice groups only (an enrolment, roll-call or reading group's suggestion is the child
--      whose turn it was, not a guess); auto answers and corrected auto answers are counted on their own.
--  10. lesson_monitor__roll_call_rows (DROP + CREATE) and lesson_monitor_voice_print_status: the 'script' part, its
--      script_id, how each part was answered (and as whom), why it waits, per child a "reading" object and the number
--      of full roll calls done (roll_calls_done: daily readings soon fill the 8 newest rows).
--  11. lesson_voice_reading_today(session) (new): whether today's lesson has the daily reading, for the lesson's staff.
--  12. lesson_monitor_pause_voice_reading(student) (new, admin only): stops a child's readings teaching by themselves.
--  13. lesson_monitor_delete_everything also deletes the trust rows (the tombstones stay: ids only, they make the VM
--      forget). The audit takes 'voice_groups_auto_named', 'voice_groups_untrained' and 'voice_reading_paused'.
-- Families see none of it: no policy or grant here reaches a family, and no function returns a transcript line.
--
-- PASTE: after 20261124120000_lesson_monitor_voiceprints.sql, 20261126090000_voice_admin_overview.sql,
-- 20261127140000_recorder_audio_kept_for_voice_groups.sql and 20261130210000_voice_roll_call.sql, in the Supabase SQL
-- editor. One transaction; safe to paste twice. Without it the daily reading screen says it is not switched on yet,
-- and the lesson monitor saves and learns as before. No edge function to deploy.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lesson_monitor_voice_groups') IS NULL
     OR to_regclass('public.lesson_monitor_voiceprint_consents') IS NULL
     OR to_regprocedure('public.lesson_monitor_name_voice_group(uuid,text,text,uuid)') IS NULL
     OR to_regprocedure('public.lesson_monitor__voiceprint_ok(uuid,uuid,date)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the voice step (20261124120000) is not installed';
  END IF;
  IF to_regclass('public.lesson_monitor_voice_stats') IS NULL
     OR to_regprocedure('public.lesson_monitor_voice_overview()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: Admin > Voices (20261126090000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder__voice_groups_waiting(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the voice-group audio rule (20261127140000) is not installed';
  END IF;
  IF to_regprocedure('public.lesson_monitor__roll_call_rows(uuid,date)') IS NULL
     OR to_regprocedure('public.lesson_monitor_voice_print_status(uuid)') IS NULL
     OR to_regprocedure('public.lesson_report_staff_can(uuid)') IS NULL
     OR to_regclass('public.lesson_mic_seats') IS NULL
     OR to_regclass('public.class_recording_tracks') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = 'public.lesson_speaker_marks'::regclass
                     AND a.attname = 'roll_call_part' AND a.attnum > 0 AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'Refusing to install: the voice roll call (20261130210000) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1. the daily reading's marks
ALTER TABLE public.lesson_speaker_marks ADD COLUMN IF NOT EXISTS script_id text;
ALTER TABLE public.lesson_speaker_marks DROP CONSTRAINT IF EXISTS lesson_speaker_marks_roll_call;
ALTER TABLE public.lesson_speaker_marks ADD CONSTRAINT lesson_speaker_marks_roll_call CHECK (
  roll_call_part IS NULL OR (roll_call_part IN ('read', 'talk', 'script') AND kind = 'student' AND cardinality(student_ids) = 1));
-- A script part names its script; no other mark carries one.
ALTER TABLE public.lesson_speaker_marks DROP CONSTRAINT IF EXISTS lesson_speaker_marks_script;
ALTER TABLE public.lesson_speaker_marks ADD CONSTRAINT lesson_speaker_marks_script CHECK (
  (roll_call_part IS NOT DISTINCT FROM 'script') = (script_id IS NOT NULL)
  AND (script_id IS NULL OR script_id ~ '^(picture|junior|teen)-[0-9]{2}$'));
CREATE INDEX IF NOT EXISTS lesson_speaker_marks_script_idx
  ON public.lesson_speaker_marks (session_id) WHERE roll_call_part = 'script';

-- ================================================================ 2. the voice groups: kind, how answered, why waiting
ALTER TABLE public.lesson_monitor_voice_groups ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'voice';
ALTER TABLE public.lesson_monitor_voice_groups ADD COLUMN IF NOT EXISTS answer_source text;
ALTER TABLE public.lesson_monitor_voice_groups ADD COLUMN IF NOT EXISTS wait_reason text;
ALTER TABLE public.lesson_monitor_voice_groups ADD COLUMN IF NOT EXISTS auto_detail jsonb;

-- Every answer so far was a teacher's.
UPDATE public.lesson_monitor_voice_groups SET answer_source = 'teacher' WHERE answer IS NOT NULL AND answer_source IS NULL;

-- A group's kind as its report says it (NULL when the report says nothing): a roll-call part's group (a daily reading
-- when its part is 'script'), else an enrolment group. A group with both a full roll-call part and a script part is a
-- roll call (never a reading, which could teach by itself). The one rule for the backfill below and for a group the VM
-- saves without a kind (a VM older than this file, which still writes the roll call into the report).
CREATE OR REPLACE FUNCTION public.lesson_monitor__body_group_kind(p_body jsonb, p_key text)
RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT x.kind FROM (
    SELECT CASE WHEN e->>'part' = 'script' THEN 'reading' ELSE 'roll_call' END AS kind,
           CASE WHEN e->>'part' = 'script' THEN 2 ELSE 1 END AS pri
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_body->'mics'->'enrol'->'roll_call') = 'array'
                                     THEN p_body->'mics'->'enrol'->'roll_call' ELSE '[]'::jsonb END) e
     WHERE jsonb_typeof(e) = 'object' AND e->>'outcome' IS DISTINCT FROM 'refused' AND e->>'group' = p_key
    UNION ALL
    SELECT 'enrol', 3
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_body->'mics'->'enrol'->'groups') = 'array'
                                     THEN p_body->'mics'->'enrol'->'groups' ELSE '[]'::jsonb END) e
     WHERE jsonb_typeof(e) = 'string' AND (e #>> '{}') = p_key
    UNION ALL
    SELECT 'enrol', 4
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_body->'voice'->'groups') = 'array'
                                     THEN p_body->'voice'->'groups' ELSE '[]'::jsonb END) e
     WHERE jsonb_typeof(e) = 'object' AND e->>'key' = p_key AND e->'enrol' = 'true'::jsonb
  ) x
  WHERE p_key ~ '^G[0-9]{1,3}$'
  ORDER BY x.pri
  LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__body_group_kind(jsonb, text) FROM PUBLIC, anon, authenticated;

-- An old group's kind, from its report. Only groups still at the default are touched, so a second paste changes
-- nothing; a group saved by an older VM between the paste and the new VM's deploy is given its kind on save.
UPDATE public.lesson_monitor_voice_groups g
   SET kind = public.lesson_monitor__body_group_kind(r.body, g.group_key)
  FROM public.lesson_monitor_reports r
 WHERE r.id = g.report_id AND g.kind = 'voice'
   AND public.lesson_monitor__body_group_kind(r.body, g.group_key) IS NOT NULL;

ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_kind;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_kind
  CHECK (kind IN ('voice', 'enrol', 'roll_call', 'reading'));
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_source;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_source
  CHECK ((answer_source IS NULL OR answer_source IN ('teacher', 'auto')) AND ((answer IS NULL) = (answer_source IS NULL)));
-- Only a daily reading teaches by itself, and only as one child.
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_auto;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_auto
  CHECK (answer_source IS DISTINCT FROM 'auto' OR (kind = 'reading' AND answer = 'child'));
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_wait;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_wait
  CHECK (wait_reason IS NULL OR wait_reason ~ '^[a-z_]{1,32}$');
-- Numbers and codes only, under known keys; only on an answer that taught by itself.
ALTER TABLE public.lesson_monitor_voice_groups DROP CONSTRAINT IF EXISTS lesson_monitor_voice_groups_auto_detail;
ALTER TABLE public.lesson_monitor_voice_groups ADD CONSTRAINT lesson_monitor_voice_groups_auto_detail
  CHECK (auto_detail IS NULL OR (answer_source = 'auto' AND jsonb_typeof(auto_detail) = 'object'
         AND (auto_detail - ARRAY['score', 'other', 'margin', 'clean_s', 'mic', 'share', 'one_voice', 'model', 'calibration']::text[]) = '{}'::jsonb));
CREATE INDEX IF NOT EXISTS lesson_monitor_voice_groups_child_idx
  ON public.lesson_monitor_voice_groups (student_id) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lesson_monitor_voice_groups_suggested_idx
  ON public.lesson_monitor_voice_groups (suggested_student) WHERE suggested_student IS NOT NULL;

-- New audit actions; every old one kept (the list of 20261124120000).
ALTER TABLE public.lesson_monitor_audit DROP CONSTRAINT IF EXISTS lesson_monitor_audit_action_check;
ALTER TABLE public.lesson_monitor_audit ADD CONSTRAINT lesson_monitor_audit_action_check CHECK (action IN (
  'switch_on', 'switch_off', 'switch_off_auto', 'consent_granted', 'consent_withdrawn',
  'audio_download', 'report_saved', 'run_recorded', 'report_opened', 'report_feedback',
  'report_deleted', 'reports_expired', 'targets_set', 'delete_everything', 'settings_changed',
  'voiceprint_consent_granted', 'voiceprint_consent_withdrawn', 'voice_groups_saved', 'voice_group_named',
  'voice_groups_learned',
  'voice_groups_auto_named', 'voice_groups_untrained', 'voice_reading_paused'));

-- ================================================================ 3. a child's readings: waiting, teaching by themselves, paused
-- confirmed: readings a teacher confirmed since the last pause (a roll-call or reading group answered as the child
-- whose turn it was). At 2, auto_since is set and the child's readings may teach by themselves. A pause (a teacher
-- corrected one, or an admin) clears auto_since and the count.
CREATE TABLE IF NOT EXISTS public.lesson_monitor_voice_reading_trust (
  student_id     uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  confirmed      integer NOT NULL DEFAULT 0 CHECK (confirmed >= 0),
  auto_since     timestamptz,
  paused_at      timestamptz,
  paused_reason  text CHECK (paused_reason IS NULL OR paused_reason IN ('teacher_corrected', 'admin')),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_monitor_voice_reading_trust_pause CHECK ((paused_at IS NULL) = (paused_reason IS NULL)),
  CONSTRAINT lesson_monitor_voice_reading_trust_one_state CHECK (auto_since IS NULL OR paused_at IS NULL)
);

-- How many teacher-confirmed readings before a child's readings teach by themselves (the one place it is said).
CREATE OR REPLACE FUNCTION public.lesson_monitor__readings_needed()
RETURNS integer LANGUAGE sql IMMUTABLE AS $function$ SELECT 2 $function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__readings_needed() FROM PUBLIC, anon, authenticated;

-- A withdrawn (or deleted) voiceprint consent deletes the row.
CREATE OR REPLACE FUNCTION public.lesson_monitor__reading_trust_follows_consent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.lesson_monitor_voice_reading_trust WHERE student_id = OLD.student_id;
    RETURN OLD;
  END IF;
  IF NEW.status IS DISTINCT FROM 'granted' THEN
    DELETE FROM public.lesson_monitor_voice_reading_trust WHERE student_id = NEW.student_id;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__reading_trust_follows_consent() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_monitor_voiceprint_consents_reading_trust ON public.lesson_monitor_voiceprint_consents;
CREATE TRIGGER lesson_monitor_voiceprint_consents_reading_trust
  AFTER INSERT OR UPDATE OR DELETE ON public.lesson_monitor_voiceprint_consents
  FOR EACH ROW EXECUTE FUNCTION public.lesson_monitor__reading_trust_follows_consent();
DELETE FROM public.lesson_monitor_voice_reading_trust t
 WHERE NOT EXISTS (SELECT 1 FROM public.lesson_monitor_voiceprint_consents c
                    WHERE c.student_id = t.student_id AND c.status = 'granted');

ALTER TABLE public.lesson_monitor_voice_reading_trust ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_monitor_voice_reading_trust_admin_read ON public.lesson_monitor_voice_reading_trust;
CREATE POLICY lesson_monitor_voice_reading_trust_admin_read ON public.lesson_monitor_voice_reading_trust
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
-- Read only (admins, by the policy); every write is a function in this file.
REVOKE ALL ON public.lesson_monitor_voice_reading_trust FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lesson_monitor_voice_reading_trust TO authenticated;
GRANT ALL ON public.lesson_monitor_voice_reading_trust TO service_role;

-- ================================================================ 4. tombstones: the VM forgets an answer it learned from
-- No foreign key: a tombstone outlives its report (the VM must still take the samples out). Ids only.
CREATE TABLE IF NOT EXISTS public.lesson_monitor_voice_untrain (
  id            bigserial PRIMARY KEY,
  recording_id  uuid NOT NULL,
  group_key     text NOT NULL CHECK (group_key ~ '^G[0-9]{1,3}$'),
  made_at       timestamptz NOT NULL DEFAULT now(),
  done_at       timestamptz
);
CREATE INDEX IF NOT EXISTS lesson_monitor_voice_untrain_open_idx
  ON public.lesson_monitor_voice_untrain (id) WHERE done_at IS NULL;

ALTER TABLE public.lesson_monitor_voice_untrain ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_monitor_voice_untrain_admin_read ON public.lesson_monitor_voice_untrain;
CREATE POLICY lesson_monitor_voice_untrain_admin_read ON public.lesson_monitor_voice_untrain
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.lesson_monitor_voice_untrain FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lesson_monitor_voice_untrain TO authenticated;
GRANT ALL ON public.lesson_monitor_voice_untrain TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.lesson_monitor_voice_untrain_id_seq TO service_role;

-- The VM's list, oldest first: the tombstones not done yet. One that a later learning of the same group already
-- covers (learn_from_answers removes the group's samples before adding the new answer's) is left out.
-- ORDER per batch on the VM: untrains() -> remove each -> untrained(ids) -> THEN voice_answers() and learn.
CREATE OR REPLACE FUNCTION public.lesson_monitor_voice_untrains()
RETURNS TABLE (id bigint, recording_id uuid, group_key text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT u.id, u.recording_id, u.group_key
    FROM public.lesson_monitor_voice_untrain u
   WHERE u.done_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g
                      WHERE g.recording_id = u.recording_id AND g.group_key = u.group_key
                        AND g.learned_at IS NOT NULL AND g.learned_at >= u.made_at)
   ORDER BY u.id
   LIMIT 2000;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_untrains() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_untrains() TO authenticated;

-- The VM took them out. Also closes tombstones a later learning covered, and forgets closed ones after 30 days.
CREATE OR REPLACE FUNCTION public.lesson_monitor_voice_untrained(p_ids bigint[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n integer;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.lesson_monitor_voice_untrain SET done_at = now()
   WHERE id = ANY (COALESCE(p_ids, '{}')) AND done_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE public.lesson_monitor_voice_untrain u SET done_at = now()
   WHERE u.done_at IS NULL
     AND EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g
                  WHERE g.recording_id = u.recording_id AND g.group_key = u.group_key
                    AND g.learned_at IS NOT NULL AND g.learned_at >= u.made_at);
  DELETE FROM public.lesson_monitor_voice_untrain WHERE done_at < now() - interval '30 days';
  IF v_n > 0 THEN
    PERFORM public.lesson_monitor__audit('voice_groups_untrained', NULL, NULL, NULL, NULL, jsonb_build_object('groups', v_n));
  END IF;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_untrained(bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_untrained(bigint[]) TO authenticated;

-- ================================================================ 5. the VM saves a report's groups
-- p_groups: [{"key":"G1","seconds":12.5,"lines":4,"suggested":"<uuid>|null","score":0.71|null,
--             "kind":"voice|enrol|roll_call|reading" (optional), "wait":"<code>" (optional)}, ...]
-- As in 20261124120000, plus kind and wait. Without a kind, the report's own (lesson_monitor__body_group_kind), else
-- 'voice': a VM older than this file still writes its roll call into the report, so its groups are not taken for
-- ordinary voice groups (which feed Admin > Voices' accuracy and the engine's calibration).
-- The wait "check" (the engine's spot check of a reading that would have taught itself, D8) is stored as no wait:
-- which readings were eligible stays only in the VM's sealed pending file, like blind groups, so a teacher answering
-- one cannot tell the engine was sure.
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
  PERFORM public.lesson_monitor__audit('voice_groups_saved', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('groups', v_saved, 'suggestions_dropped', v_dropped));
  RETURN jsonb_build_object('groups', v_saved, 'suggestions_dropped', v_dropped);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_save_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_save_voice_groups(uuid, jsonb) TO authenticated;

-- ================================================================ 6. a reading teaches by itself (the VM)
-- The numbers behind it: known keys only, numbers for the scores, codes for the mic, the model and the calibration.
CREATE OR REPLACE FUNCTION public.lesson_monitor__auto_detail(p jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN COALESCE((
    SELECT jsonb_object_agg(e.k, e.v)
      FROM jsonb_each(p) AS e(k, v)
     WHERE (e.k IN ('score', 'other', 'margin', 'clean_s', 'share', 'one_voice') AND jsonb_typeof(e.v) = 'number')
        OR (e.k = 'mic' AND jsonb_typeof(e.v) = 'string' AND (e.v #>> '{}') ~ '^mic[1-4]$')
        OR (e.k IN ('model', 'calibration') AND jsonb_typeof(e.v) = 'string' AND (e.v #>> '{}') ~ '^[a-z0-9_.:-]{1,40}$')
  ), '{}'::jsonb) END;
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__auto_detail(jsonb) FROM PUBLIC, anon, authenticated;

-- p_groups: [{"key":"G7","student":"<uuid>","detail":{...}}, ...]. Returns {named: [key...], refused: [{key, why}]}.
-- why: not_reading (no such reading group), answered (a teacher or an earlier call answered it), the group's own
-- wait code (it was saved as waiting), not_suggested, no_consent, paused, first_readings. A refused reading keeps
-- waiting for the teacher, with the code as its wait_reason. Nothing is learned here: the VM adds samples for the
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
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.lesson_monitor_reports WHERE recording_id = p_recording;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Save the report first'; END IF;
  IF p_groups IS NULL OR jsonb_typeof(p_groups) <> 'array' OR jsonb_array_length(p_groups) > 200 THEN
    RAISE EXCEPTION 'Groups are a list of at most 200';
  END IF;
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
  PERFORM public.lesson_monitor__audit('voice_groups_auto_named', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('named', jsonb_array_length(v_named), 'refused', jsonb_array_length(v_refused), 'why', v_whys));
  RETURN jsonb_build_object('named', v_named, 'refused', v_refused);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_auto_name_voice_groups(uuid, jsonb) TO authenticated;

-- ================================================================ 7. the teacher names a group
-- As in 20261124120000, plus:
--   * answer_source 'teacher' (NULL when the answer is cleared); auto_detail goes with an auto answer.
--   * Trust (roll-call and reading groups only, children with voiceprint consent only):
--       - a teacher's answer "this child" on a group suggested as that child counts as a confirmed reading (once: the
--         same answer again does not count twice; confirming a reading that taught by itself does count);
--         at lesson_monitor__readings_needed() the child's readings teach by themselves and any pause is lifted;
--       - a teacher changing or clearing a reading that taught by itself pauses that child (count back to 0);
--       - a teacher taking back their own confirmation takes it off the count (and below the number needed, the
--         child's readings wait again).
--   * Changing or clearing ANY answer writes a tombstone (lesson_monitor_voice_untrain), not only one marked learned:
--     the VM adds a reading's samples before it marks the group learned (a failed mark leaves them unmarked), and
--     confirming a reading that taught by itself unmarks it while its samples stay; a group with no samples on the VM
--     loses nothing, and a later learning of the group covers its tombstone (lesson_monitor_voice_untrains).
--   * Confirming a reading that taught by itself makes the VM learn it again, as the teacher's.
CREATE OR REPLACE FUNCTION public.lesson_monitor_name_voice_group(
  p_report uuid, p_group text, p_answer text, p_student uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.lesson_monitor_reports%ROWTYPE;
  v public.lesson_monitor_voice_groups%ROWTYPE;
  v_new_student uuid;
  v_new_source text;
  v_changed boolean;
  v_was_auto boolean;
  v_conf_old boolean;
  v_conf_new boolean;
  v_untrain boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO r FROM public.lesson_monitor_reports WHERE id = p_report;
  IF r.id IS NULL OR NOT public.lesson_monitor_can_read_report(r.teacher_user_id, r.class_id, r.session_id, r.session_date) THEN
    RAISE EXCEPTION 'Only the lesson''s teacher can name its voices' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v FROM public.lesson_monitor_voice_groups WHERE report_id = r.id AND group_key = p_group FOR UPDATE;
  IF v.report_id IS NULL THEN RAISE EXCEPTION 'No such voice group'; END IF;
  IF p_answer IS NOT NULL AND p_answer NOT IN ('child', 'several', 'teacher', 'unknown') THEN
    RAISE EXCEPTION 'The answer is a child, several voices, the teacher or unknown';
  END IF;
  IF p_answer = 'child' THEN
    IF p_student IS NULL OR NOT EXISTS (
         SELECT 1 FROM public.enrollments e WHERE e.student_id = p_student AND e.class_id = r.class_id
            AND e.start_date <= r.session_date AND (e.end_date IS NULL OR e.end_date >= r.session_date)) THEN
      RAISE EXCEPTION 'Only a child enrolled in this class on the lesson''s date can be named';
    END IF;
  ELSIF p_student IS NOT NULL THEN
    RAISE EXCEPTION 'A child is named only with the answer "child"';
  END IF;

  v_new_student := CASE WHEN p_answer = 'child' THEN p_student END;
  v_new_source := CASE WHEN p_answer IS NULL THEN NULL ELSE 'teacher' END;
  v_changed := p_answer IS DISTINCT FROM v.answer OR v_new_student IS DISTINCT FROM v.student_id;
  v_was_auto := v.answer_source IS NOT DISTINCT FROM 'auto';
  v_conf_old := COALESCE(v.kind IN ('roll_call', 'reading') AND v.answer = 'child' AND v.answer_source = 'teacher'
                         AND v.student_id = v.suggested_student, false);
  v_conf_new := COALESCE(v.kind IN ('roll_call', 'reading') AND p_answer = 'child'
                         AND p_student = v.suggested_student, false);
  v_untrain := v.answer IS NOT NULL AND v_changed;

  -- NULL clears the answer (the teacher's undo). An answer the VM already learned from is learned again only if it
  -- changed, or if it was the VM's own and the teacher now confirms it.
  UPDATE public.lesson_monitor_voice_groups
     SET answer = p_answer,
         student_id = v_new_student,
         answer_source = v_new_source,
         auto_detail = NULL,
         answered_by = CASE WHEN p_answer IS NULL THEN NULL ELSE auth.uid() END,
         answered_at = CASE WHEN p_answer IS NULL THEN NULL ELSE now() END,
         learned_at = CASE WHEN NOT v_changed AND v.answer_source IS NOT DISTINCT FROM v_new_source THEN v.learned_at END
   WHERE report_id = r.id AND group_key = p_group;

  IF v_untrain THEN
    INSERT INTO public.lesson_monitor_voice_untrain (recording_id, group_key) VALUES (v.recording_id, v.group_key);
  END IF;

  IF v_was_auto AND v_changed THEN
    -- a teacher corrected a reading that taught by itself: that child's readings wait again
    IF EXISTS (SELECT 1 FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = v.student_id AND c.status = 'granted') THEN
      INSERT INTO public.lesson_monitor_voice_reading_trust AS t
        (student_id, confirmed, auto_since, paused_at, paused_reason, updated_at)
      VALUES (v.student_id, 0, NULL, now(), 'teacher_corrected', now())
      ON CONFLICT (student_id) DO UPDATE
        SET confirmed = 0, auto_since = NULL, paused_at = now(), paused_reason = 'teacher_corrected', updated_at = now();
    END IF;
  ELSIF v_conf_new AND NOT v_conf_old THEN
    IF EXISTS (SELECT 1 FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = p_student AND c.status = 'granted') THEN
      INSERT INTO public.lesson_monitor_voice_reading_trust AS t (student_id, confirmed, auto_since, updated_at)
      VALUES (p_student, 1, CASE WHEN 1 >= public.lesson_monitor__readings_needed() THEN now() END, now())
      ON CONFLICT (student_id) DO UPDATE
        SET confirmed = t.confirmed + 1, updated_at = now(),
            auto_since = CASE WHEN t.auto_since IS NULL AND t.confirmed + 1 >= public.lesson_monitor__readings_needed()
                              THEN now() ELSE t.auto_since END,
            paused_at = CASE WHEN t.auto_since IS NULL AND t.confirmed + 1 >= public.lesson_monitor__readings_needed()
                             THEN NULL ELSE t.paused_at END,
            paused_reason = CASE WHEN t.auto_since IS NULL AND t.confirmed + 1 >= public.lesson_monitor__readings_needed()
                                 THEN NULL ELSE t.paused_reason END;
    END IF;
  ELSIF v_conf_old AND NOT v_conf_new THEN
    -- the teacher took back their own confirmation
    UPDATE public.lesson_monitor_voice_reading_trust
       SET confirmed = GREATEST(confirmed - 1, 0), updated_at = now(),
           auto_since = CASE WHEN confirmed - 1 < public.lesson_monitor__readings_needed() THEN NULL ELSE auto_since END
     WHERE student_id = v.student_id;
  END IF;

  PERFORM public.lesson_monitor__audit('voice_group_named', r.class_id, r.recording_id, r.id, NULL,
    jsonb_build_object('group', p_group, 'answer', p_answer, 'kind', v.kind,
                       'matches_suggestion', p_answer = 'child' AND p_student = v.suggested_student,
                       'was_auto', v_was_auto, 'corrected_auto', v_was_auto AND v_changed, 'untrain', v_untrain));
  RETURN jsonb_build_object('group', p_group, 'answer', p_answer);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_name_voice_group(uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_name_voice_group(uuid, text, text, uuid) TO authenticated;

-- ================================================================ 8. the VM learns from the answers
-- As in 20261124120000, plus how each was answered and the group's kind (the return type changes, so DROP + CREATE).
-- An auto answer is learned as the VM's own sample (src "auto"), never as a teacher's, and never feeds calibration;
-- nor do enrolment, roll-call and reading groups.
DROP FUNCTION IF EXISTS public.lesson_monitor_voice_answers(integer);
CREATE FUNCTION public.lesson_monitor_voice_answers(p_limit integer DEFAULT 500)
RETURNS TABLE (recording_id uuid, group_key text, answer text, student_id uuid, may_learn boolean,
               suggested_student uuid, suggested_score real, answered_at timestamptz,
               answer_source text, kind text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT g.recording_id, g.group_key, g.answer, g.student_id,
         -- may_learn: only a named child whose voiceprint consent stands today.
         (g.answer = 'child' AND public.lesson_monitor__voiceprint_ok(g.student_id, g.class_id, g.session_date)),
         g.suggested_student, g.suggested_score, g.answered_at,
         g.answer_source, g.kind
    FROM public.lesson_monitor_voice_groups g
   WHERE g.answered_at IS NOT NULL AND g.learned_at IS NULL
   ORDER BY g.answered_at
   LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 2000);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_answers(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_answers(integer) TO authenticated;

-- ================================================================ 9. Admin > Voices: teacher answers only
-- As in 20261126090000, except:
--   groups.answered / child / several / teacher / unknown and by_class / by_week answered: TEACHER answers;
--   groups.suggested / suggested_answered_child / suggested_right and by_class's: ordinary voice groups ('voice') and
--   teacher answers only (the accuracy of the shown guess);
--   new: groups.auto (answers that taught by themselves), groups.auto_corrected (those a teacher then changed),
--   groups.waiting_for_teacher (roll-call and reading groups not answered), groups.by_kind, by_class.auto,
--   readings {teaching_by_themselves, waiting, paused, needed}.
CREATE OR REPLACE FUNCTION public.lesson_monitor_voice_overview()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT jsonb_build_object(
    'children', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'student_id', c.student_id, 'name', s.full_name, 'status', c.status, 'recorded_at', c.recorded_at)
        ORDER BY s.full_name)
      FROM public.lesson_monitor_voiceprint_consents c JOIN public.students s ON s.id = c.student_id), '[]'::jsonb),
    'reports', jsonb_build_object(
      'total', (SELECT count(*) FROM public.lesson_monitor_reports),
      'with_voice_groups', (SELECT count(DISTINCT report_id) FROM public.lesson_monitor_voice_groups)),
    'groups', (SELECT jsonb_build_object(
        'total', count(*),
        'answered', count(*) FILTER (WHERE answered_at IS NOT NULL AND answer_source = 'teacher'),
        'child', count(*) FILTER (WHERE answer = 'child' AND answer_source = 'teacher'),
        'several', count(*) FILTER (WHERE answer = 'several' AND answer_source = 'teacher'),
        'teacher', count(*) FILTER (WHERE answer = 'teacher' AND answer_source = 'teacher'),
        'unknown', count(*) FILTER (WHERE answer = 'unknown' AND answer_source = 'teacher'),
        'suggested', count(*) FILTER (WHERE kind = 'voice' AND suggested_student IS NOT NULL),
        'suggested_answered_child', count(*) FILTER (WHERE kind = 'voice' AND answer_source = 'teacher'
                                                       AND suggested_student IS NOT NULL AND answer = 'child'),
        'suggested_right', count(*) FILTER (WHERE kind = 'voice' AND answer_source = 'teacher'
                                              AND suggested_student IS NOT NULL AND answer = 'child' AND student_id = suggested_student),
        'learned', count(*) FILTER (WHERE learned_at IS NOT NULL),
        'waiting_to_learn', count(*) FILTER (WHERE answered_at IS NOT NULL AND learned_at IS NULL),
        'auto', count(*) FILTER (WHERE answer_source = 'auto'),
        'auto_corrected', (SELECT count(*) FROM public.lesson_monitor_audit a
                            WHERE a.action = 'voice_group_named' AND a.detail->>'corrected_auto' = 'true'),
        'waiting_for_teacher', count(*) FILTER (WHERE kind IN ('roll_call', 'reading') AND answer IS NULL),
        'by_kind', jsonb_build_object(
          'voice', count(*) FILTER (WHERE kind = 'voice'), 'enrol', count(*) FILTER (WHERE kind = 'enrol'),
          'roll_call', count(*) FILTER (WHERE kind = 'roll_call'), 'reading', count(*) FILTER (WHERE kind = 'reading')))
      FROM public.lesson_monitor_voice_groups),
    'readings', (SELECT jsonb_build_object(
        'needed', public.lesson_monitor__readings_needed(),
        'teaching_by_themselves', count(*) FILTER (WHERE auto_since IS NOT NULL),
        'paused', count(*) FILTER (WHERE paused_at IS NOT NULL),
        'waiting', count(*) FILTER (WHERE auto_since IS NULL AND paused_at IS NULL))
      FROM public.lesson_monitor_voice_reading_trust),
    'by_class', COALESCE((SELECT jsonb_agg(x ORDER BY x->>'last_lesson' DESC) FROM (
        SELECT jsonb_build_object('class_id', g.class_id, 'class_name', cl.name, 'groups', count(*),
               'answered', count(*) FILTER (WHERE g.answered_at IS NOT NULL AND g.answer_source = 'teacher'),
               'suggested_answered_child', count(*) FILTER (WHERE g.kind = 'voice' AND g.answer_source = 'teacher'
                                                              AND g.suggested_student IS NOT NULL AND g.answer = 'child'),
               'suggested_right', count(*) FILTER (WHERE g.kind = 'voice' AND g.answer_source = 'teacher'
                                                     AND g.suggested_student IS NOT NULL AND g.answer = 'child'
                                                     AND g.student_id = g.suggested_student),
               'auto', count(*) FILTER (WHERE g.answer_source = 'auto'),
               'last_lesson', max(g.session_date)) AS x
          FROM public.lesson_monitor_voice_groups g LEFT JOIN public.classes cl ON cl.id = g.class_id
         GROUP BY g.class_id, cl.name) t), '[]'::jsonb),
    'by_week', COALESCE((SELECT jsonb_agg(x ORDER BY x->>'week') FROM (
        SELECT jsonb_build_object('week', date_trunc('week', session_date)::date, 'groups', count(*),
               'answered', count(*) FILTER (WHERE answered_at IS NOT NULL AND answer_source = 'teacher'),
               'auto', count(*) FILTER (WHERE answer_source = 'auto')) AS x
          FROM public.lesson_monitor_voice_groups
         WHERE session_date >= CURRENT_DATE - 84
         GROUP BY date_trunc('week', session_date)) t), '[]'::jsonb),
    'snapshot', (SELECT jsonb_build_object('published_at', published_at, 'stats', stats)
                   FROM public.lesson_monitor_voice_stats ORDER BY id DESC LIMIT 1)
  ) INTO v;
  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_overview() TO authenticated;

-- ================================================================ 10. roll calls and readings per child
-- Internal (no grant), as in 20261130210000 plus: the 'script' part, its script_id (the report's, else the lesson's
-- script mark for that child), how the group was answered, why it waits, and the group's kind.
-- Only codes, ids and numbers are copied out of the report body.
DROP FUNCTION IF EXISTS public.lesson_monitor__roll_call_rows(uuid, date);
CREATE FUNCTION public.lesson_monitor__roll_call_rows(p_class uuid, p_since date)
RETURNS TABLE (student_id uuid, session_id uuid, session_date date, part text, outcome text, reason text,
               seconds numeric, clean_s numeric, heard_s numeric, teacher_s numeric, share numeric, lead_db numeric,
               mic text, group_key text, sounds_like uuid, answer text, answered_child uuid, learned boolean,
               script_id text, answer_source text, wait_reason text, kind text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (e->>'child')::uuid, r.session_id, r.session_date,
         CASE WHEN e->>'part' IN ('read', 'talk', 'script') THEN e->>'part' END,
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
         g.answer, g.student_id, g.learned_at IS NOT NULL,
         CASE WHEN e->>'part' = 'script' THEN COALESCE(
           CASE WHEN e->>'script_id' ~ '^(picture|junior|teen)-[0-9]{2}$' THEN e->>'script_id' END,
           (SELECT m.script_id FROM public.lesson_speaker_marks m
             WHERE m.session_id = r.session_id AND m.roll_call_part = 'script'
               AND m.student_ids[1] = (e->>'child')::uuid
             ORDER BY m.at DESC LIMIT 1)) END,
         g.answer_source, g.wait_reason, g.kind
    FROM public.lesson_monitor_reports r
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(r.body->'mics'->'enrol'->'roll_call') = 'array' THEN r.body->'mics'->'enrol'->'roll_call' ELSE '[]'::jsonb END) e
    LEFT JOIN public.lesson_monitor_voice_groups g ON g.report_id = r.id AND g.group_key = e->>'group'
   WHERE r.class_id = p_class AND r.session_date >= p_since AND jsonb_typeof(e) = 'object'
     AND (e->>'child') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__roll_call_rows(uuid, date) FROM PUBLIC, anon, authenticated;

-- {published_at, min_s, readings_needed, children: [{student_id, name, consent, seconds, samples, lessons, newest,
--   roll_call_s, roll_calls_done,
--   reading: {needed, confirmed, auto_since, paused_at, paused_reason, auto_learned, waiting},
--   roll_calls: [{date, session_id, part, script_id, outcome, reason, seconds, clean_s, heard_s, teacher_s, share,
--                 lead_db, mic, group, sounds_like, answer, answered_child, source, confirmed, auto, learned,
--                 wait_reason}]
--                 (newest first, at most 8)}]}
-- As in 20261130210000, plus the reading object and the new row fields. "confirmed" is now a TEACHER's confirmation;
-- "auto" (a boolean here, unlike the engine's note in a report body) says the reading taught by itself as this child;
-- "answered_child" is the child the answer named (an id). reading.auto_learned counts the child's readings that
-- taught by themselves; reading.waiting the child's roll-call and reading groups in this class not answered yet.
-- roll_calls_done: the lessons (in the 180 days read) in which the child did a full roll call part (read or talk),
-- for the card rotation: one daily reading a lesson soon pushes the full roll calls out of the 8 newest rows.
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
    'readings_needed', public.lesson_monitor__readings_needed(),
    'children', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'student_id', k.id, 'name', k.full_name,
        'consent', (SELECT c.status FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = k.id),
        'seconds', f.seconds, 'samples', f.samples, 'lessons', f.lessons, 'newest', f.newest, 'roll_call_s', f.roll_call_s,
        'roll_calls_done', (SELECT count(DISTINCT COALESCE(rc.session_id::text, rc.session_date::text))
                              FROM rc WHERE rc.student_id = k.id AND rc.part IN ('read', 'talk')),
        'reading', jsonb_build_object(
          'needed', public.lesson_monitor__readings_needed(),
          'confirmed', COALESCE(t.confirmed, 0), 'auto_since', t.auto_since,
          'paused_at', t.paused_at, 'paused_reason', t.paused_reason,
          'auto_learned', (SELECT count(*) FROM public.lesson_monitor_voice_groups g
                            WHERE g.student_id = k.id AND g.answer_source = 'auto' AND g.kind = 'reading'),
          'waiting', (SELECT count(*) FROM public.lesson_monitor_voice_groups g
                       WHERE g.class_id = p_class AND g.suggested_student = k.id
                         AND g.kind IN ('roll_call', 'reading') AND g.answer IS NULL)),
        'roll_calls', COALESCE((SELECT jsonb_agg(x ORDER BY x->>'date' DESC, x->>'part') FROM (
            SELECT jsonb_build_object('date', rc.session_date, 'session_id', rc.session_id, 'part', rc.part,
                     'script_id', rc.script_id,
                     'outcome', rc.outcome, 'reason', rc.reason, 'seconds', rc.seconds, 'clean_s', rc.clean_s,
                     'heard_s', rc.heard_s, 'teacher_s', rc.teacher_s, 'share', rc.share, 'lead_db', rc.lead_db,
                     'mic', rc.mic, 'group', rc.group_key, 'sounds_like', rc.sounds_like, 'answer', rc.answer,
                     'answered_child', rc.answered_child, 'source', rc.answer_source,
                     'confirmed', COALESCE(rc.answer = 'child' AND rc.answered_child = k.id AND rc.answer_source = 'teacher', false),
                     'auto', COALESCE(rc.answer = 'child' AND rc.answered_child = k.id AND rc.answer_source = 'auto', false),
                     'learned', rc.learned, 'wait_reason', CASE WHEN rc.answer IS NULL THEN rc.wait_reason END) AS x
              FROM rc WHERE rc.student_id = k.id
             ORDER BY rc.session_date DESC, rc.part LIMIT 8) t2), '[]'::jsonb))
        ORDER BY k.full_name)
      FROM kids k
      LEFT JOIN f ON f.student_id = k.id
      LEFT JOIN public.lesson_monitor_voice_reading_trust t ON t.student_id = k.id), '[]'::jsonb)) INTO v;
  RETURN v;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_voice_print_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_voice_print_status(uuid) TO authenticated;

-- ================================================================ 11. does today's lesson have the daily reading?
-- For the lesson's staff (lesson_report_staff_can). {applies, why_not, class_id, curriculum, age_range, ordinal,
-- present, done, turns, register_taken}:
--   applies     the lesson monitor is on for the class on the lesson's date, the class has Lark mics (a mic track
--               imported for one of its recordings, or a mic seat set for this lesson or the class, in the 28 days up
--               to the lesson), and a child enrolled that day has voiceprint consent;
--   why_not     'no_monitor' | 'no_lark' | 'no_consent' (the first that fails) or null;
--   ordinal     how many of the class's lessons come before this one (cancelled ones too): the script rotation's index;
--   present     consenting enrolled children marked Present or Late; while nobody has taken the register (no mark
--               made by a person for this lesson), every consenting enrolled child;
--   done        children with a daily-reading mark in this lesson;
--   turns       children who had any roll-call turn in this lesson: a daily reading, or a full roll call (read or
--               talk) for a child whose print is new or weak (the page's "n of m had their turn");
--   register_taken  a person has marked attendance for this lesson.
-- No child is named.
CREATE OR REPLACE FUNCTION public.lesson_voice_reading_today(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s record;
  v_cls jsonb;
  v_monitor boolean;
  v_lark boolean;
  v_register boolean;
  v_consenting integer;
  v_present integer;
  v_done integer;
  v_turns integer;
  v_ordinal integer;
BEGIN
  IF NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the staff of this lesson can see its voice reading' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT x.id, x.class_id, x.date, x.start_time INTO s FROM public.sessions x WHERE x.id = p_session;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No such lesson'; END IF;
  SELECT to_jsonb(c) INTO v_cls FROM public.classes c WHERE c.id = s.class_id;

  v_monitor := public.lesson_monitor__class_on(s.class_id, s.date);
  v_lark := EXISTS (SELECT 1 FROM public.class_recording_tracks t JOIN public.class_recordings r ON r.id = t.recording_id
                     WHERE r.class_id = s.class_id AND t.track ~ '^mic[1-4]$'
                       AND r.session_date BETWEEN s.date - 28 AND s.date)
         OR EXISTS (SELECT 1 FROM public.lesson_mic_seats m WHERE m.session_id = p_session)
         OR EXISTS (SELECT 1 FROM public.lesson_mic_seats m
                     WHERE m.class_id = s.class_id
                       AND (m.at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN s.date - 28 AND s.date);
  v_register := EXISTS (SELECT 1 FROM public.attendance a WHERE a.session_id = p_session AND a.marked_by IS NOT NULL);

  WITH kids AS (
    SELECT DISTINCT e.student_id
      FROM public.enrollments e
     WHERE e.class_id = s.class_id AND e.start_date <= s.date AND (e.end_date IS NULL OR e.end_date >= s.date)
       AND EXISTS (SELECT 1 FROM public.lesson_monitor_voiceprint_consents c
                    WHERE c.student_id = e.student_id AND c.status = 'granted'))
  SELECT count(*)::integer,
         (count(*) FILTER (WHERE NOT v_register OR EXISTS (
            SELECT 1 FROM public.attendance a
             WHERE a.session_id = p_session AND a.student_id = kids.student_id AND a.status IN ('Present', 'Late'))))::integer
    INTO v_consenting, v_present
    FROM kids;

  SELECT (count(DISTINCT m.student_ids[1]) FILTER (WHERE m.roll_call_part = 'script'))::integer,
         count(DISTINCT m.student_ids[1])::integer
    INTO v_done, v_turns
    FROM public.lesson_speaker_marks m
   WHERE m.session_id = p_session AND m.roll_call_part IN ('script', 'read', 'talk');

  SELECT count(*)::integer INTO v_ordinal
    FROM public.sessions x
   WHERE x.class_id = s.class_id AND (x.date, x.start_time, x.id) < (s.date, s.start_time, s.id);

  RETURN jsonb_build_object(
    'applies', v_monitor AND v_lark AND v_consenting > 0,
    'why_not', CASE WHEN NOT v_monitor THEN 'no_monitor' WHEN NOT v_lark THEN 'no_lark'
                    WHEN v_consenting = 0 THEN 'no_consent' END,
    'class_id', s.class_id,
    'curriculum', v_cls->>'curriculum',
    'age_range', v_cls->>'age_range',
    'ordinal', v_ordinal,
    'present', v_present,
    'done', v_done,
    'turns', v_turns,
    'register_taken', v_register);
END
$$;
REVOKE ALL ON FUNCTION public.lesson_voice_reading_today(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_voice_reading_today(uuid) TO authenticated;

-- ================================================================ 12. an admin stops a child's readings teaching by themselves
-- The pause lifts like a teacher's: after lesson_monitor__readings_needed() new readings a teacher confirms.
CREATE OR REPLACE FUNCTION public.lesson_monitor_pause_voice_reading(p_student uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lesson_monitor_voiceprint_consents c WHERE c.student_id = p_student AND c.status = 'granted') THEN
    RETURN jsonb_build_object('paused', false);
  END IF;
  INSERT INTO public.lesson_monitor_voice_reading_trust (student_id, confirmed, auto_since, paused_at, paused_reason, updated_at)
  VALUES (p_student, 0, NULL, now(), 'admin', now())
  ON CONFLICT (student_id) DO UPDATE
    SET confirmed = 0, auto_since = NULL, paused_at = now(), paused_reason = 'admin', updated_at = now();
  PERFORM public.lesson_monitor__audit('voice_reading_paused', NULL, NULL, NULL, p_student, '{}'::jsonb);
  RETURN jsonb_build_object('paused', true);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_pause_voice_reading(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_pause_voice_reading(uuid) TO authenticated;

-- ================================================================ 13. delete everything, now including the readings' trust
-- As in 20261124120000, plus the trust rows. The tombstones stay: they hold ids only, and they are how the VM forgets.
CREATE OR REPLACE FUNCTION public.lesson_monitor_delete_everything(p_confirm text, p_consents boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_reports integer; v_targets integer; v_runs integer; v_classes integer; v_consents integer := 0; v_scrubbed integer;
        v_groups integer; v_vconsents integer := 0; v_trust integer;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_confirm IS DISTINCT FROM 'DELETE ALL PILOT DATA' THEN
    RAISE EXCEPTION 'Type DELETE ALL PILOT DATA to confirm';
  END IF;
  DELETE FROM public.lesson_monitor_voice_groups; GET DIAGNOSTICS v_groups = ROW_COUNT;
  DELETE FROM public.lesson_monitor_voice_reading_trust; GET DIAGNOSTICS v_trust = ROW_COUNT;
  DELETE FROM public.lesson_monitor_reports; GET DIAGNOSTICS v_reports = ROW_COUNT;
  DELETE FROM public.lesson_monitor_targets; GET DIAGNOSTICS v_targets = ROW_COUNT;
  DELETE FROM public.lesson_monitor_runs;    GET DIAGNOSTICS v_runs = ROW_COUNT;
  DELETE FROM public.lesson_monitor_classes; GET DIAGNOSTICS v_classes = ROW_COUNT;
  IF COALESCE(p_consents, false) THEN
    DELETE FROM public.lesson_monitor_child_consents; GET DIAGNOSTICS v_consents = ROW_COUNT;
    DELETE FROM public.lesson_monitor_voiceprint_consents; GET DIAGNOSTICS v_vconsents = ROW_COUNT;
  END IF;
  PERFORM set_config('lesson_monitor.scrub', 'on', true);
  UPDATE public.lesson_monitor_audit SET student_id = NULL WHERE student_id IS NOT NULL;
  GET DIAGNOSTICS v_scrubbed = ROW_COUNT;
  PERFORM set_config('lesson_monitor.scrub', 'off', true);
  PERFORM public.lesson_monitor__audit('delete_everything', NULL, NULL, NULL, NULL,
    jsonb_build_object('reports', v_reports, 'targets', v_targets, 'runs', v_runs, 'classes', v_classes, 'consents', v_consents,
                       'voice_groups', v_groups, 'voiceprint_consents', v_vconsents, 'reading_trust', v_trust,
                       'student_ids_cleared', v_scrubbed));
  RETURN jsonb_build_object('reports', v_reports, 'targets', v_targets, 'runs', v_runs, 'classes', v_classes, 'consents', v_consents,
    'voice_groups', v_groups, 'voiceprint_consents', v_vconsents, 'reading_trust', v_trust,
    'left', (SELECT count(*) FROM public.lesson_monitor_reports) + (SELECT count(*) FROM public.lesson_monitor_targets)
          + (SELECT count(*) FROM public.lesson_monitor_runs) + (SELECT count(*) FROM public.lesson_monitor_classes)
          + (SELECT count(*) FROM public.lesson_monitor_voice_groups)
          + (SELECT count(*) FROM public.lesson_monitor_voice_reading_trust));
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_delete_everything(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_delete_everything(text, boolean) TO authenticated;

-- ================================================================ 14. merging two records of one child
-- admin_merge_students (20261121120000) moves every student_id row to the kept child and refuses a unique clash.
-- The trust row STAYS with the dropped record, like the audits: it vouches for the voiceprint the VM keeps under that
-- record's id, which the merge does not carry over, so the kept child earns its own (precision first). Replaced only
-- when the merge is installed and its list is still the one of 20261121120000 (or this file's); otherwise a merge of
-- two children who both have a trust row is refused as a clash, which changes nothing.
DO $merge$
DECLARE v_def text;
BEGIN
  IF to_regprocedure('public._merge_student_tables()') IS NULL THEN
    RETURN;
  END IF;
  v_def := pg_get_functiondef('public._merge_student_tables()'::regprocedure);
  IF position('''recorder_audit_log'') THEN ''stay''' IN v_def) = 0
     AND position('lesson_monitor_voice_reading_trust' IN v_def) = 0 THEN
    RAISE NOTICE 'admin_merge_students'' list has changed since 20261121120000: add lesson_monitor_voice_reading_trust to its stay list by hand';
    RETURN;
  END IF;
  EXECUTE $def$
CREATE OR REPLACE FUNCTION public._merge_student_tables()
RETURNS TABLE (table_name text, column_name text, mode text)
LANGUAGE sql STABLE SET search_path = public, pg_catalog AS $fn$
  WITH cols AS (
    SELECT c.relname::text AS t, a.attname::text AS col
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition
       AND a.attname = 'student_id' AND a.atttypid = 'uuid'::regtype AND a.attnum > 0 AND NOT a.attisdropped
       AND c.relname <> 'students'
    UNION
    SELECT c.relname::text, a.attname::text
      FROM pg_constraint k
      JOIN pg_class c ON c.oid = k.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
     WHERE k.contype = 'f' AND k.confrelid = 'public.students'::regclass AND n.nspname = 'public'
       AND cardinality(k.conkey) = 1 AND c.relname <> 'students' AND NOT c.relispartition
  )
  SELECT t, col,
         CASE
           WHEN t IN ('ai_actions', 'invoice_state_floor', 'lesson_monitor_audit', 'recorder_audit_log',
                      'lesson_monitor_voice_reading_trust') THEN 'stay'
           WHEN t = 'student_points' THEN 'derived'
           WHEN t = 'invoices' AND col = 'student_id' THEN 'bills'
           WHEN t = 'attendance' AND col = 'student_id' THEN 'marks'
           WHEN t = 'enrollments' AND col = 'student_id' THEN 'copy'
           WHEN t = 'ledger_accounts' AND col = 'student_id' THEN 'ledger'
           -- KEEP_WINS: caches and counters; on a clash the kept child's row stands.
           WHEN t IN ('student_attendance_streaks', 'student_login_streaks', 'daily_login_rewards',
                      'stars_sync_attendance_state', 'student_learning_profiles') THEN 'keep_wins'
           ELSE 'move'
         END
    FROM cols
$fn$;
$def$;
  EXECUTE 'REVOKE ALL ON FUNCTION public._merge_student_tables() FROM PUBLIC, anon, authenticated, service_role';
END
$merge$;

COMMIT;
