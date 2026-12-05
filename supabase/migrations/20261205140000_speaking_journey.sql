-- Speaking journey (owner, 5 Dec 2026): every child's spoken contribution, lesson by lesson, kept so a teacher can pull
-- up any period (a week, two months, a custom range) and a child can see their own journey.
--
-- WHAT IS COUNTED, AND HOW SURE IT IS
--   A line of a lesson monitor report counts for a child only when a PERSON tied it to that child:
--     named   the teacher answered the line's voice group "child: <name>" (lesson_monitor_voice_groups.answer = 'child');
--     tapped  the teacher tapped the child on "Who's speaking" while the line was said (the line's "m"), and the line's
--             group was not answered "teacher".
--   The teacher's answer comes first, then the teacher's own microphone (only when the report says the teacher wore it),
--   then the tap: the same order as the report screen (src/lib/lessonMonitorVoices.ts speakerOf).
--   The voice engine's own naming (body.mics.speaking.children_s) is kept apart as likely_s, for staff only: it was 0 of
--   12 right on real lessons (5 Dec 2026), so it never adds to a child's figures and never reaches a family.
--   A computer suggestion the teacher has not answered counts for nobody. Voice-card (enrolment) groups are reading
--   aloud for the voiceprint, not taking part in the lesson: left out. A line that may not be speech ("f") is left out.
--
-- COVERAGE: every row carries its lesson's totals, so a screen can say how much of the children's speech was tied to
--   any child at all. lesson_child_s = the seconds of the lines the computer heard as children (a voice-group line not
--   answered "teacher", or a tapped line); lesson_attributed_s = the part of it tied to a child. A child with 0 s in a
--   lesson where 5 % was tied to anyone was not "silent": the screens say so.
--
-- LANGUAGE: the transcriber is set to English (recording-pipeline: language forced "en"), so other_lang_turns counts
--   only the lines it still wrote with Vietnamese letters. It undercounts; the screens say so.
--
-- WHY A TABLE THAT OUTLIVES THE REPORT: a report is deleted report_days (at most 30) after its lesson. These rows hold
--   numbers only - no words, no audio, no transcript - and stay when a report EXPIRES, so two months can be shown.
--   They go with the report when it is deleted inside its window (the teacher's "Delete now", a re-run, a consent
--   withdrawal deleting the class's reports), with the child when their monitor consent is withdrawn, and all of them
--   with "delete everything".
--
-- WHO READS: the table itself, admins and the class's teachers (RLS). A child or family reads ONLY their own child's
--   confirmed figures through speaking_journey_for_student (no likely_s, no other child). Nobody writes but the
--   triggers below.
--
-- Rows are rebuilt from the report whenever the report or one of its voice groups changes, so a group the teacher
-- names next week moves that lesson's figures (while the report is still there to read).

DO $pre$
BEGIN
  IF to_regclass('public.lesson_monitor_reports') IS NULL
     OR to_regclass('public.lesson_monitor_voice_groups') IS NULL
     OR to_regclass('public.lesson_monitor_child_consents') IS NULL
     OR to_regclass('public.lesson_monitor_audit') IS NULL
     OR to_regclass('public.attendance') IS NULL
     OR to_regprocedure('public.lesson_monitor__today()') IS NULL
     OR to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL
     OR to_regprocedure('public.is_teacher_of_class(uuid, uuid)') IS NULL
     OR to_regprocedure('public.can_view_student(uuid, uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs the lesson monitor with voice groups, attendance, has_role, is_teacher_of_class and can_view_student';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ the ledger

CREATE TABLE IF NOT EXISTS public.speaking_journey_lessons (
  -- No foreign key to the report: a row outlives the report's window on purpose (see the header).
  report_id              uuid NOT NULL,
  student_id             uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id               uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  session_id             uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  session_date           date NOT NULL,
  -- Marked Present or Late for the lesson when the row was built.
  attended               boolean NOT NULL DEFAULT false,
  -- Tied to the child by a person (named + tapped). Seconds of transcript lines, each capped at 60 s.
  confirmed_s            numeric(8,1) NOT NULL DEFAULT 0 CHECK (confirmed_s >= 0),
  named_s                numeric(8,1) NOT NULL DEFAULT 0 CHECK (named_s >= 0),
  tapped_s               numeric(8,1) NOT NULL DEFAULT 0 CHECK (tapped_s >= 0),
  turns                  integer NOT NULL DEFAULT 0 CHECK (turns >= 0),
  words                  integer NOT NULL DEFAULT 0 CHECK (words >= 0),
  distinct_words         integer NOT NULL DEFAULT 0 CHECK (distinct_words >= 0),
  questions              integer NOT NULL DEFAULT 0 CHECK (questions >= 0),
  longest_turn_s         numeric(6,1) NOT NULL DEFAULT 0 CHECK (longest_turn_s >= 0),
  other_lang_turns       integer NOT NULL DEFAULT 0 CHECK (other_lang_turns >= 0),
  -- The voice engine's own naming, NOT checked by a person. Staff only, never added to the figures above.
  likely_s               numeric(8,1) NOT NULL DEFAULT 0 CHECK (likely_s >= 0),
  -- The lesson's totals (the same on every row of a report), for coverage.
  lesson_duration_s      numeric(8,1),
  lesson_child_s         numeric(8,1) NOT NULL DEFAULT 0 CHECK (lesson_child_s >= 0),
  lesson_attributed_s    numeric(8,1) NOT NULL DEFAULT 0 CHECK (lesson_attributed_s >= 0),
  lesson_groups          integer NOT NULL DEFAULT 0,
  lesson_groups_answered integer NOT NULL DEFAULT 0,
  computed_at            timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, student_id)
);
CREATE INDEX IF NOT EXISTS speaking_journey_lessons_student_idx ON public.speaking_journey_lessons (student_id, session_date);
CREATE INDEX IF NOT EXISTS speaking_journey_lessons_class_idx ON public.speaking_journey_lessons (class_id, session_date);

ALTER TABLE public.speaking_journey_lessons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.speaking_journey_lessons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.speaking_journey_lessons TO authenticated;
GRANT ALL ON public.speaking_journey_lessons TO service_role;

DROP POLICY IF EXISTS speaking_journey_lessons_staff_read ON public.speaking_journey_lessons;
CREATE POLICY speaking_journey_lessons_staff_read ON public.speaking_journey_lessons
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND (
    COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    OR public.is_teacher_of_class(auth.uid(), class_id)));

-- ------------------------------------------------------------------ building one report's rows

CREATE OR REPLACE FUNCTION public.speaking_journey__refresh(p_report uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rep    public.lesson_monitor_reports%ROWTYPE;
  v_worn boolean;
  v_n    integer;
BEGIN
  SELECT * INTO rep FROM public.lesson_monitor_reports WHERE id = p_report;
  -- Gone (deleted or expired): the delete trigger decided what happens to its rows. Nothing to rebuild.
  IF NOT FOUND THEN RETURN 0; END IF;
  v_worn := COALESCE(rep.body #>> '{mics,teacher_worn}', '') = 'true';

  DELETE FROM public.speaking_journey_lessons WHERE report_id = p_report;

  WITH
  enrol AS (
    SELECT g ->> 'key' AS k
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body #> '{voice,groups}') = 'array'
                                     THEN rep.body #> '{voice,groups}' ELSE '[]'::jsonb END) g
     WHERE jsonb_typeof(g) = 'object' AND g ->> 'enrol' = 'true'),
  raw AS (
    SELECT l FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body -> 'lines') = 'array'
                                            THEN rep.body -> 'lines' ELSE '[]'::jsonb END) l
     WHERE jsonb_typeof(l) = 'object'),
  lines AS (
    SELECT CASE WHEN jsonb_typeof(l -> 't') = 'number' THEN (l ->> 't')::numeric END AS t,
           CASE WHEN jsonb_typeof(l -> 'e') = 'number' THEN (l ->> 'e')::numeric END AS e,
           CASE WHEN jsonb_typeof(l -> 'text') = 'string' THEN l ->> 'text' END AS text,
           CASE WHEN l ->> 'g' ~ '^G[0-9]{1,3}$' THEN l ->> 'g' END AS g,
           CASE WHEN l ->> 'm' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN (l ->> 'm')::uuid END AS m,
           (v_worn AND COALESCE(l ->> 'who', '') = 'T') AS teacher_mic,
           (COALESCE(l ->> 'f', '') = 'true') AS faded
      FROM raw),
  scored AS (
    SELECT ln.text,
           LEAST(GREATEST(COALESCE(ln.e, ln.t) - ln.t, 0), 60) AS dur,
           CASE WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN vg.student_id
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                ELSE ln.m END AS who,
           CASE WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN 'named'
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                WHEN ln.m IS NOT NULL THEN 'tapped' END AS how,
           (NOT ln.teacher_mic AND COALESCE(vg.answer, '') <> 'teacher' AND (ln.g IS NOT NULL OR ln.m IS NOT NULL)) AS child_line
      FROM lines ln
      LEFT JOIN public.lesson_monitor_voice_groups vg ON vg.report_id = p_report AND vg.group_key = ln.g
     WHERE ln.t IS NOT NULL AND COALESCE(btrim(ln.text), '') <> '' AND NOT ln.faded
       AND (ln.g IS NULL OR ln.g NOT IN (SELECT k FROM enrol))),
  known AS (
    -- A line counts for a child only if that child exists (a stale tap id counts for nobody).
    SELECT s.text, s.dur, s.how, s.child_line, CASE WHEN st.id IS NOT NULL THEN s.who END AS who
      FROM scored s LEFT JOIN public.students st ON st.id = s.who),
  per AS (
    SELECT who AS student_id,
           round(sum(dur), 1) AS confirmed_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'named'), 0), 1) AS named_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'tapped'), 0), 1) AS tapped_s,
           count(*)::integer AS turns,
           count(*) FILTER (WHERE btrim(text) LIKE '%?')::integer AS questions,
           round(max(dur), 1) AS longest_turn_s,
           count(*) FILTER (WHERE text ~* '[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]')::integer AS other_lang_turns
      FROM known WHERE who IS NOT NULL GROUP BY who),
  toks AS (
    SELECT k.who, btrim(w, '''') AS w
      FROM known k, regexp_split_to_table(lower(k.text), '[^[:alpha:]'']+') AS w
     WHERE k.who IS NOT NULL),
  wc AS (
    SELECT who AS student_id, count(*)::integer AS words, count(DISTINCT w)::integer AS distinct_words
      FROM toks WHERE w <> '' GROUP BY who),
  lesson AS (
    SELECT round(COALESCE(sum(dur) FILTER (WHERE child_line OR who IS NOT NULL), 0), 1) AS child_s,
           round(COALESCE(sum(dur) FILTER (WHERE who IS NOT NULL), 0), 1) AS attributed_s
      FROM known),
  groups AS (
    SELECT count(*)::integer AS n, count(*) FILTER (WHERE answer IS NOT NULL)::integer AS answered
      FROM public.lesson_monitor_voice_groups
     WHERE report_id = p_report AND group_key NOT IN (SELECT k FROM enrol)),
  likely AS (
    SELECT key::uuid AS student_id, round(sum((value)::numeric), 1) AS likely_s
      FROM jsonb_each_text(CASE WHEN jsonb_typeof(rep.body #> '{mics,speaking,children_s}') = 'object'
                                THEN rep.body #> '{mics,speaking,children_s}' ELSE '{}'::jsonb END)
     WHERE key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       AND value ~ '^[0-9]+(\.[0-9]+)?$'
     GROUP BY key),
  present AS (
    SELECT a.student_id FROM public.attendance a
     WHERE rep.session_id IS NOT NULL AND a.session_id = rep.session_id AND a.status IN ('Present', 'Late')),
  everyone AS (
    SELECT student_id FROM per UNION SELECT student_id FROM likely UNION SELECT student_id FROM present)
  INSERT INTO public.speaking_journey_lessons (
    report_id, student_id, class_id, session_id, session_date, attended,
    confirmed_s, named_s, tapped_s, turns, words, distinct_words, questions, longest_turn_s, other_lang_turns,
    likely_s, lesson_duration_s, lesson_child_s, lesson_attributed_s, lesson_groups, lesson_groups_answered)
  SELECT p_report, ev.student_id, rep.class_id, rep.session_id, rep.session_date,
         EXISTS (SELECT 1 FROM present pr WHERE pr.student_id = ev.student_id),
         COALESCE(per.confirmed_s, 0), COALESCE(per.named_s, 0), COALESCE(per.tapped_s, 0), COALESCE(per.turns, 0),
         COALESCE(wc.words, 0), COALESCE(wc.distinct_words, 0), COALESCE(per.questions, 0),
         COALESCE(per.longest_turn_s, 0), COALESCE(per.other_lang_turns, 0), COALESCE(likely.likely_s, 0),
         CASE WHEN jsonb_typeof(rep.body #> '{lesson,duration_s}') = 'number'
              THEN round((rep.body #>> '{lesson,duration_s}')::numeric, 1) END,
         lesson.child_s, lesson.attributed_s, groups.n, groups.answered
    FROM everyone ev
    JOIN public.students st ON st.id = ev.student_id
    CROSS JOIN lesson CROSS JOIN groups
    LEFT JOIN per ON per.student_id = ev.student_id
    LEFT JOIN wc ON wc.student_id = ev.student_id
    LEFT JOIN likely ON likely.student_id = ev.student_id
   WHERE NOT EXISTS (SELECT 1 FROM public.lesson_monitor_child_consents c
                      WHERE c.student_id = ev.student_id AND c.status = 'withdrawn');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__refresh(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ keeping it current

-- A report saved, or its body changed (the voice and mics parts are added after the first save).
CREATE OR REPLACE FUNCTION public.speaking_journey__on_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.speaking_journey__refresh(NEW.id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_report() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_report ON public.lesson_monitor_reports;
CREATE TRIGGER speaking_journey_on_report
  AFTER INSERT OR UPDATE OF body ON public.lesson_monitor_reports
  FOR EACH ROW EXECUTE FUNCTION public.speaking_journey__on_report();

-- A report deleted. Inside its window (the teacher's "Delete now", a re-run, a consent withdrawal): its rows go too.
-- Past its window (expiry, lesson_monitor__purge_expired): the rows stay - that is what makes a two-month view.
CREATE OR REPLACE FUNCTION public.speaking_journey__on_report_deleted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.session_date >= public.lesson_monitor__today()
                         - COALESCE((SELECT report_days FROM public.lesson_monitor_settings WHERE id = 1), 30) THEN
    DELETE FROM public.speaking_journey_lessons WHERE report_id = OLD.id;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_report_deleted() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_report_deleted ON public.lesson_monitor_reports;
CREATE TRIGGER speaking_journey_on_report_deleted
  AFTER DELETE ON public.lesson_monitor_reports
  FOR EACH ROW EXECUTE FUNCTION public.speaking_journey__on_report_deleted();

-- A voice group saved, named, renamed or removed: rebuild each report touched, once per statement.
CREATE OR REPLACE FUNCTION public.speaking_journey__on_groups()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_report uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    FOR v_report IN SELECT DISTINCT report_id FROM old_rows LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  ELSE
    FOR v_report IN SELECT DISTINCT report_id FROM new_rows LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_groups() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_groups_ins ON public.lesson_monitor_voice_groups;
CREATE TRIGGER speaking_journey_on_groups_ins AFTER INSERT ON public.lesson_monitor_voice_groups
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.speaking_journey__on_groups();
DROP TRIGGER IF EXISTS speaking_journey_on_groups_upd ON public.lesson_monitor_voice_groups;
CREATE TRIGGER speaking_journey_on_groups_upd AFTER UPDATE ON public.lesson_monitor_voice_groups
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.speaking_journey__on_groups();
DROP TRIGGER IF EXISTS speaking_journey_on_groups_del ON public.lesson_monitor_voice_groups;
CREATE TRIGGER speaking_journey_on_groups_del AFTER DELETE ON public.lesson_monitor_voice_groups
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.speaking_journey__on_groups();

-- A child's monitor consent withdrawn: every row of theirs goes, at once and for every lesson.
CREATE OR REPLACE FUNCTION public.speaking_journey__on_consent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.speaking_journey_lessons WHERE student_id = NEW.student_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_consent() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_consent ON public.lesson_monitor_child_consents;
CREATE TRIGGER speaking_journey_on_consent
  AFTER INSERT OR UPDATE ON public.lesson_monitor_child_consents
  FOR EACH ROW WHEN (NEW.status = 'withdrawn') EXECUTE FUNCTION public.speaking_journey__on_consent();

-- "Delete everything the pilot put in the database" (lesson_monitor_delete_everything) always writes this audit row:
-- the journey goes with it, without redefining that function here.
CREATE OR REPLACE FUNCTION public.speaking_journey__on_delete_everything()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.speaking_journey_lessons;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_delete_everything() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_delete_everything ON public.lesson_monitor_audit;
CREATE TRIGGER speaking_journey_on_delete_everything
  AFTER INSERT ON public.lesson_monitor_audit
  FOR EACH ROW WHEN (NEW.action = 'delete_everything') EXECUTE FUNCTION public.speaking_journey__on_delete_everything();

-- ------------------------------------------------------------------ reading

-- A child's own journey, for the child, their family, the class's teachers and admins: confirmed figures only (never
-- the voice engine's guess), and for a teacher only the lessons of their own classes.
CREATE OR REPLACE FUNCTION public.speaking_journey_for_student(p_student uuid, p_from date, p_to date)
RETURNS TABLE (report_id uuid, class_id uuid, session_id uuid, session_date date, attended boolean,
               confirmed_s numeric, named_s numeric, tapped_s numeric, turns integer, words integer,
               distinct_words integer, questions integer, longest_turn_s numeric, other_lang_turns integer,
               lesson_duration_s numeric, lesson_child_s numeric, lesson_attributed_s numeric,
               lesson_groups integer, lesson_groups_answered integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_all boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'Choose a period of at most 400 days' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_all := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false)
           OR COALESCE(public.can_view_student(p_student, v_uid), false);
  RETURN QUERY
    SELECT j.report_id, j.class_id, j.session_id, j.session_date, j.attended,
           j.confirmed_s, j.named_s, j.tapped_s, j.turns, j.words, j.distinct_words, j.questions, j.longest_turn_s,
           j.other_lang_turns, j.lesson_duration_s, j.lesson_child_s, j.lesson_attributed_s,
           j.lesson_groups, j.lesson_groups_answered
      FROM public.speaking_journey_lessons j
     WHERE j.student_id = p_student AND j.session_date BETWEEN p_from AND p_to
       AND (v_all OR public.is_teacher_of_class(v_uid, j.class_id))
     ORDER BY j.session_date, j.report_id;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey_for_student(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speaking_journey_for_student(uuid, date, date) TO authenticated;

-- Rebuild every report still in the database (an admin, after a fix to the counting).
CREATE OR REPLACE FUNCTION public.speaking_journey_rebuild()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_report uuid; v_n integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  FOR v_report IN SELECT id FROM public.lesson_monitor_reports LOOP
    v_n := v_n + public.speaking_journey__refresh(v_report);
  END LOOP;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey_rebuild() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speaking_journey_rebuild() TO authenticated;

-- ------------------------------------------------------------------ the reports already saved

DO $backfill$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN SELECT id FROM public.lesson_monitor_reports LOOP
    PERFORM public.speaking_journey__refresh(v_report);
  END LOOP;
END
$backfill$;
