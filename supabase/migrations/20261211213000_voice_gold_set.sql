-- The hand-checked test set for naming children by voice ("gold set"; owner, 11 Dec 2026, the outside review of the
-- voice work: "prove it on 300 hand-checked turns, two people, 99 % of the names right and none wrong, before
-- anything names a child by itself").
--
-- What it is. A TURN is a few seconds at one microphone of one kept lesson: (recording, mic, from, to), in LESSON
-- seconds, the clock of the report's lines. The lesson server proposes turns (voice_gold_add_turns; hard cases on
-- purpose, each with its "stratum"), never from inside a child's own roll call or reading. Two people then each say,
-- WITHOUT seeing the other's answer or the engine's, who speaks there: a child of the class with voiceprint consent,
-- the teacher, several at once, a child without voice consent (no name is stored for that child), not speech, or
-- "cannot tell". For "several" they may tick the children they can tell apart. They listen in the app, to the turn's
-- own microphone where the lesson server gave its place in that mic's track (mic_a_s / mic_e_s), and to the room track,
-- as the voice questions do: no clip is cut and nothing leaves the server. Two equal answers are final. Two different answers wait for a third look by someone who gave
-- neither; until then the turn is undecided and counts for nothing.
--
-- Rules held here (voice-gold-set.test.mjs):
--   - admins only, for every function; the tables have no policy at all, so nothing reads or writes them but these
--     functions and the service role;
--   - a turn is offered only to someone who may listen to that lesson (recorder_can_listen) and has not answered it;
--   - nobody is shown another person's answer before the turn is disputed, and then only someone who gave neither
--     answer sees the two, without who gave which;
--   - an answer may be changed only while it is the turn's only answer; a third look is never changed;
--   - "a child" must be a child enrolled in that class on the lesson's date whose voiceprint consent is granted;
--   - what leaves for the scorer (voice_gold_export) is the final turns only.
--
-- Adds two tables and seven functions. Changes nothing that exists.
BEGIN;

CREATE TABLE IF NOT EXISTS public.voice_gold_turns (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recording_id  uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
  mic           text NOT NULL CHECK (mic ~ '^mic[1-8]$'),
  -- Lesson seconds (the report's clock), to the hundredth.
  a_s           numeric(9,2) NOT NULL CHECK (a_s >= 0),
  e_s           numeric(9,2) NOT NULL,
  -- The same moment in the mic's own stored track (seconds on its parts' clock), when the lesson server knows it:
  -- the page then plays that microphone itself. NULL = only the room track can be played.
  mic_a_s       numeric(9,2) CHECK (mic_a_s IS NULL OR mic_a_s >= 0),
  mic_e_s       numeric(9,2),
  -- Why this turn was proposed: the kind of case it is meant to test.
  stratum       text NOT NULL CHECK (stratum IN ('one_child_mic', 'shared_mic', 'many_mic', 'short', 'teacher_near', 'low_lead', 'other')),
  added_by      uuid,
  added_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT voice_gold_turns_span CHECK (e_s - a_s >= 0.4 AND e_s - a_s <= 30),
  CONSTRAINT voice_gold_turns_mic_span CHECK ((mic_a_s IS NULL) = (mic_e_s IS NULL) AND (mic_a_s IS NULL OR abs((mic_e_s - mic_a_s) - (e_s - a_s)) <= 0.5)),
  -- Plain UNIQUE: the ON CONFLICT target of voice_gold_add_turns.
  CONSTRAINT voice_gold_turns_once UNIQUE (recording_id, mic, a_s, e_s)
);

CREATE TABLE IF NOT EXISTS public.voice_gold_labels (
  turn_id     uuid NOT NULL REFERENCES public.voice_gold_turns(id) ON DELETE CASCADE,
  labeller    uuid NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('child', 'teacher', 'several', 'no_consent_child', 'not_speech', 'unclear')),
  -- Only for 'child'. A child who is removed takes their answers along; the turn then needs answers again.
  student_id  uuid REFERENCES public.students(id) ON DELETE CASCADE,
  -- Only for 'several': the children of the class this person could tell apart in it (may be empty).
  among       uuid[] NOT NULL DEFAULT '{}',
  -- The third look at a disputed turn: it decides, and it is never changed.
  third       boolean NOT NULL DEFAULT false,
  made_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (turn_id, labeller),
  CONSTRAINT voice_gold_labels_child CHECK ((kind = 'child') = (student_id IS NOT NULL)),
  CONSTRAINT voice_gold_labels_among CHECK (kind = 'several' OR among = '{}')
);
CREATE INDEX IF NOT EXISTS voice_gold_labels_labeller ON public.voice_gold_labels (labeller);

ALTER TABLE public.voice_gold_turns  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_gold_labels ENABLE ROW LEVEL SECURITY;
-- No policy on purpose: a signed-in person reaches these rows only through the functions below.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voice_gold_turns, public.voice_gold_labels TO authenticated;
GRANT ALL ON public.voice_gold_turns, public.voice_gold_labels TO service_role;

-- ---------------------------------------------------------------- helpers (not callable from outside)
-- A turn's state from its answers: 'final' with the answer, 'disputed', 'one', 'none'. Two "several" answers agree
-- whatever children each ticked; the final "among" is everyone either of them heard (the third look's own, if any).
CREATE OR REPLACE FUNCTION public.voice_gold__state(p_turn uuid)
RETURNS TABLE (state text, kind text, student_id uuid, how text, among uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH l AS (SELECT * FROM public.voice_gold_labels WHERE turn_id = p_turn),
  t AS (SELECT l.kind, l.student_id, l.among FROM l WHERE l.third LIMIT 1),
  o AS (SELECT count(*) AS n, count(DISTINCT (l.kind, l.student_id)) AS d, min(l.kind) AS kind,
               (array_agg(l.student_id))[1] AS student_id,
               COALESCE((SELECT array_agg(DISTINCT u ORDER BY u) FROM l l2, unnest(l2.among) u WHERE NOT l2.third), '{}') AS among
        FROM l WHERE NOT l.third)
  SELECT CASE WHEN EXISTS (SELECT 1 FROM t) THEN 'final'
              WHEN o.n >= 2 AND o.d = 1 THEN 'final'
              WHEN o.n >= 2 THEN 'disputed'
              WHEN o.n = 1 THEN 'one' ELSE 'none' END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.kind FROM t) WHEN o.n >= 2 AND o.d = 1 THEN o.kind END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.student_id FROM t) WHEN o.n >= 2 AND o.d = 1 THEN o.student_id END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN 'third' WHEN o.n >= 2 AND o.d = 1 THEN 'agreed' END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.among FROM t) WHEN o.n >= 2 AND o.d = 1 THEN o.among ELSE '{}' END
  FROM o;
$$;
REVOKE ALL ON FUNCTION public.voice_gold__state(uuid) FROM PUBLIC, anon, authenticated;

-- The children a turn's answer may name: enrolled in the lesson's class on its date, voiceprint consent granted.
CREATE OR REPLACE FUNCTION public.voice_gold__children(p_recording uuid)
RETURNS TABLE (id uuid, name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT st.id, st.full_name
  FROM public.class_recordings r
  JOIN public.enrollments en ON en.class_id = r.class_id
    AND en.start_date <= r.session_date AND (en.end_date IS NULL OR en.end_date >= r.session_date)
  JOIN public.students st ON st.id = en.student_id
  JOIN public.lesson_monitor_voiceprint_consents c ON c.student_id = st.id AND c.status = 'granted'
  WHERE r.id = p_recording
  ORDER BY st.full_name;
$$;
REVOKE ALL ON FUNCTION public.voice_gold__children(uuid) FROM PUBLIC, anon, authenticated;

-- What the page needs to show and play one turn. Nothing of anyone's answer.
CREATE OR REPLACE FUNCTION public.voice_gold__card(p_turn uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', t.id, 'recording_id', t.recording_id, 'session_id', COALESCE(r.session_id, r.armed_session_id),
    'class_name', cl.name, 'session_date', r.session_date, 'mic', t.mic, 'a_s', t.a_s, 'e_s', t.e_s,
    'mic_a_s', t.mic_a_s, 'mic_e_s', t.mic_e_s,
    'offset_s', (rep.body #>> '{lesson,offset_s}')::numeric, 'duration_s', (rep.body #>> '{lesson,duration_s}')::numeric,
    'children', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name) ORDER BY k.name)
                          FROM public.voice_gold__children(t.recording_id) k), '[]'::jsonb))
  FROM public.voice_gold_turns t
  JOIN public.class_recordings r ON r.id = t.recording_id
  JOIN public.classes cl ON cl.id = r.class_id
  LEFT JOIN public.lesson_monitor_reports rep ON rep.recording_id = t.recording_id
  WHERE t.id = p_turn;
$$;
REVOKE ALL ON FUNCTION public.voice_gold__card(uuid) FROM PUBLIC, anon, authenticated;

-- May the caller work on this turn at all: an admin who may listen to its lesson, whose audio still exists.
CREATE OR REPLACE FUNCTION public.voice_gold__open_to_me(p_turn uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.lesson_monitor__is_admin() AND EXISTS (
    SELECT 1 FROM public.voice_gold_turns t JOIN public.class_recordings r ON r.id = t.recording_id
    WHERE t.id = p_turn AND r.audio_deleted_at IS NULL AND r.status <> 'deleted'
      AND public.recorder_can_listen(r.class_id, COALESCE(r.session_id, r.armed_session_id)));
$$;
REVOKE ALL ON FUNCTION public.voice_gold__open_to_me(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------- the lesson server proposes turns
-- p_turns: [{"rec": "<recording id>", "mic": "mic3", "a": 754.2, "e": 757.9, "stratum": "shared_mic", "ma": 2301.7, "me": 2305.4}, ...]
-- a / e: lesson seconds. ma / me (both or neither): the same moment on the clock of that mic's stored track.
CREATE OR REPLACE FUNCTION public.voice_gold_add_turns(p_turns jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  x jsonb;
  v_rec uuid; v_a numeric; v_e numeric; v_mic text; v_stratum text; v_ma numeric; v_me numeric;
  v_added integer := 0; v_already integer := 0; v_n integer;
  v_refused jsonb := '{}'::jsonb;
  v_why text;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_turns IS NULL OR jsonb_typeof(p_turns) <> 'array' THEN RAISE EXCEPTION 'p_turns must be a list'; END IF;
  IF jsonb_array_length(p_turns) > 2000 THEN RAISE EXCEPTION 'At most 2000 turns in one call'; END IF;
  FOR x IN SELECT * FROM jsonb_array_elements(p_turns) LOOP
    v_why := NULL;
    BEGIN
      v_rec := (x ->> 'rec')::uuid; v_a := round((x ->> 'a')::numeric, 2); v_e := round((x ->> 'e')::numeric, 2);
      v_mic := x ->> 'mic'; v_stratum := COALESCE(x ->> 'stratum', 'other');
      v_ma := round((x ->> 'ma')::numeric, 2); v_me := round((x ->> 'me')::numeric, 2);
    EXCEPTION WHEN others THEN v_why := 'not_readable';
    END;
    IF v_why IS NULL THEN
      v_why := CASE
        WHEN v_rec IS NULL OR v_a IS NULL OR v_e IS NULL OR v_mic IS NULL THEN 'not_readable'
        WHEN v_mic !~ '^mic[1-8]$' THEN 'mic'
        WHEN v_a < 0 OR v_e - v_a < 0.4 OR v_e - v_a > 30 THEN 'length'
        WHEN (v_ma IS NULL) <> (v_me IS NULL) OR v_ma < 0 OR abs((v_me - v_ma) - (v_e - v_a)) > 0.5 THEN 'mic_time'
        WHEN v_stratum NOT IN ('one_child_mic', 'shared_mic', 'many_mic', 'short', 'teacher_near', 'low_lead', 'other') THEN 'stratum'
        WHEN NOT EXISTS (SELECT 1 FROM public.class_recordings r WHERE r.id = v_rec AND r.status <> 'deleted') THEN 'no_recording'
        WHEN EXISTS (SELECT 1 FROM public.class_recordings r WHERE r.id = v_rec AND r.audio_deleted_at IS NOT NULL) THEN 'audio_gone'
        WHEN NOT EXISTS (SELECT 1 FROM public.lesson_monitor_reports p WHERE p.recording_id = v_rec) THEN 'no_report'
      END;
    END IF;
    IF v_why IS NOT NULL THEN
      v_refused := jsonb_set(v_refused, ARRAY[v_why], to_jsonb(COALESCE((v_refused ->> v_why)::integer, 0) + 1));
      CONTINUE;
    END IF;
    INSERT INTO public.voice_gold_turns (recording_id, mic, a_s, e_s, mic_a_s, mic_e_s, stratum, added_by)
    VALUES (v_rec, v_mic, v_a, v_e, v_ma, v_me, v_stratum, auth.uid())
    ON CONFLICT ON CONSTRAINT voice_gold_turns_once DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n = 1 THEN v_added := v_added + 1; ELSE v_already := v_already + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('added', v_added, 'already', v_already, 'refused', v_refused);
END
$$;

-- ---------------------------------------------------------------- one person's next turn
-- A turn that still needs an answer and that the caller has not answered; turns with one answer come first, so pairs
-- complete. The order within is fixed per person and looks random, so two people do not walk the same path.
CREATE OR REPLACE FUNCTION public.voice_gold_next()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_turn uuid;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT t.id INTO v_turn
  FROM public.voice_gold_turns t
  JOIN public.lesson_monitor_reports p ON p.recording_id = t.recording_id
  WHERE public.voice_gold__open_to_me(t.id)
    AND NOT EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = t.id AND (l.labeller = v_me OR l.third))
    AND (SELECT count(*) FROM public.voice_gold_labels l WHERE l.turn_id = t.id) < 2
  ORDER BY (SELECT count(*) FROM public.voice_gold_labels l WHERE l.turn_id = t.id) DESC, md5(t.id::text || v_me::text)
  LIMIT 1;
  RETURN jsonb_build_object('turn', CASE WHEN v_turn IS NULL THEN NULL ELSE public.voice_gold__card(v_turn) END);
END
$$;

-- ---------------------------------------------------------------- an answer
CREATE OR REPLACE FUNCTION public.voice_gold_label(p_turn uuid, p_kind text, p_student uuid DEFAULT NULL, p_among uuid[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_rec uuid;
  v_mine boolean;
  v_others integer;
  v_among uuid[] := COALESCE(p_among, '{}');
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT t.recording_id INTO v_rec FROM public.voice_gold_turns t WHERE t.id = p_turn FOR UPDATE;
  IF NOT FOUND OR NOT public.voice_gold__open_to_me(p_turn) THEN
    RAISE EXCEPTION 'This turn cannot be answered: it is not there, its audio is gone, or the lesson is not yours to listen to';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('child', 'teacher', 'several', 'no_consent_child', 'not_speech', 'unclear') THEN
    RAISE EXCEPTION 'Unknown answer';
  END IF;
  IF (p_kind = 'child') <> (p_student IS NOT NULL) THEN RAISE EXCEPTION 'Choose the child, or another answer'; END IF;
  IF p_kind = 'child' AND NOT EXISTS (SELECT 1 FROM public.voice_gold__children(v_rec) k WHERE k.id = p_student) THEN
    RAISE EXCEPTION 'That child is not in this lesson''s class with voiceprint consent';
  END IF;
  IF cardinality(v_among) > 0 AND p_kind <> 'several' THEN RAISE EXCEPTION 'Children can be ticked only for several at once'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_among) u WHERE NOT EXISTS (SELECT 1 FROM public.voice_gold__children(v_rec) k WHERE k.id = u)) THEN
    RAISE EXCEPTION 'A ticked child is not in this lesson''s class with voiceprint consent';
  END IF;
  v_among := ARRAY(SELECT DISTINCT u FROM unnest(v_among) u ORDER BY u);
  IF EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = p_turn AND l.third) THEN
    RAISE EXCEPTION 'This turn is decided';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = p_turn AND l.labeller = v_me),
         (SELECT count(*) FROM public.voice_gold_labels l WHERE l.turn_id = p_turn AND l.labeller <> v_me)
  INTO v_mine, v_others;
  IF v_mine AND v_others >= 1 THEN
    RAISE EXCEPTION 'Your answer can no longer be changed: someone else has answered this turn too';
  END IF;
  IF NOT v_mine AND v_others >= 2 THEN RAISE EXCEPTION 'This turn already has two answers'; END IF;
  INSERT INTO public.voice_gold_labels (turn_id, labeller, kind, student_id, among)
  VALUES (p_turn, v_me, p_kind, p_student, v_among)
  ON CONFLICT (turn_id, labeller) DO UPDATE SET kind = EXCLUDED.kind, student_id = EXCLUDED.student_id, among = EXCLUDED.among, made_at = now();
  -- Says nothing of the other answer: the second person must not learn whether they agreed.
  RETURN jsonb_build_object('ok', true);
END
$$;

-- ---------------------------------------------------------------- the third look
-- A disputed turn the caller answered neither way: the turn and the two answers, without who gave which.
CREATE OR REPLACE FUNCTION public.voice_gold_third_next()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_turn uuid;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT t.id INTO v_turn
  FROM public.voice_gold_turns t
  WHERE public.voice_gold__open_to_me(t.id)
    AND (SELECT s.state FROM public.voice_gold__state(t.id) s) = 'disputed'
    AND NOT EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = t.id AND l.labeller = v_me)
  ORDER BY t.added_at, t.id LIMIT 1;
  IF v_turn IS NULL THEN RETURN jsonb_build_object('turn', NULL); END IF;
  RETURN jsonb_build_object('turn', public.voice_gold__card(v_turn),
    'answers', (SELECT jsonb_agg(jsonb_build_object('kind', l.kind, 'student_id', l.student_id, 'among', to_jsonb(l.among)) ORDER BY l.kind, l.student_id)
                FROM public.voice_gold_labels l WHERE l.turn_id = v_turn AND NOT l.third));
END
$$;

CREATE OR REPLACE FUNCTION public.voice_gold_decide(p_turn uuid, p_kind text, p_student uuid DEFAULT NULL, p_among uuid[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_rec uuid;
  v_among uuid[] := COALESCE(p_among, '{}');
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT t.recording_id INTO v_rec FROM public.voice_gold_turns t WHERE t.id = p_turn FOR UPDATE;
  IF NOT FOUND OR NOT public.voice_gold__open_to_me(p_turn) THEN
    RAISE EXCEPTION 'This turn cannot be answered: it is not there, its audio is gone, or the lesson is not yours to listen to';
  END IF;
  IF (SELECT s.state FROM public.voice_gold__state(p_turn) s) <> 'disputed' THEN
    RAISE EXCEPTION 'Only a turn with two different answers needs a third look';
  END IF;
  IF EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = p_turn AND l.labeller = v_me) THEN
    RAISE EXCEPTION 'The third look must be by someone who did not answer this turn';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('child', 'teacher', 'several', 'no_consent_child', 'not_speech', 'unclear') THEN
    RAISE EXCEPTION 'Unknown answer';
  END IF;
  IF (p_kind = 'child') <> (p_student IS NOT NULL) THEN RAISE EXCEPTION 'Choose the child, or another answer'; END IF;
  IF p_kind = 'child' AND NOT EXISTS (SELECT 1 FROM public.voice_gold__children(v_rec) k WHERE k.id = p_student) THEN
    RAISE EXCEPTION 'That child is not in this lesson''s class with voiceprint consent';
  END IF;
  IF cardinality(v_among) > 0 AND p_kind <> 'several' THEN RAISE EXCEPTION 'Children can be ticked only for several at once'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_among) u WHERE NOT EXISTS (SELECT 1 FROM public.voice_gold__children(v_rec) k WHERE k.id = u)) THEN
    RAISE EXCEPTION 'A ticked child is not in this lesson''s class with voiceprint consent';
  END IF;
  v_among := ARRAY(SELECT DISTINCT u FROM unnest(v_among) u ORDER BY u);
  INSERT INTO public.voice_gold_labels (turn_id, labeller, kind, student_id, among, third) VALUES (p_turn, v_me, p_kind, p_student, v_among, true);
  RETURN jsonb_build_object('ok', true);
END
$$;

-- ---------------------------------------------------------------- how far it is (numbers only)
CREATE OR REPLACE FUNCTION public.voice_gold_progress()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v jsonb;
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  WITH s AS (
    SELECT t.id, t.stratum, st.state, st.kind, st.how,
           EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = t.id AND l.labeller = v_me) AS mine,
           (r.audio_deleted_at IS NOT NULL OR r.status = 'deleted') AS gone
    FROM public.voice_gold_turns t
    JOIN public.class_recordings r ON r.id = t.recording_id
    CROSS JOIN LATERAL public.voice_gold__state(t.id) st
  )
  SELECT jsonb_build_object(
    'target', 300,
    'turns', count(*),
    'final', count(*) FILTER (WHERE state = 'final'),
    'agreed', count(*) FILTER (WHERE how = 'agreed'),
    'third', count(*) FILTER (WHERE how = 'third'),
    'disputed', count(*) FILTER (WHERE state = 'disputed'),
    'one', count(*) FILTER (WHERE state = 'one'),
    'none', count(*) FILTER (WHERE state = 'none'),
    'mine', count(*) FILTER (WHERE mine),
    'for_me', count(*) FILTER (WHERE NOT mine AND state IN ('none', 'one') AND NOT gone),
    'audio_gone_open', count(*) FILTER (WHERE gone AND state <> 'final'),
    'final_one_voice', count(*) FILTER (WHERE state = 'final' AND kind IN ('child', 'teacher')),
    'by_kind', COALESCE((SELECT jsonb_object_agg(k.kind, k.n) FROM (SELECT kind, count(*) AS n FROM s WHERE state = 'final' GROUP BY kind) k), '{}'::jsonb),
    'by_stratum', COALESCE((SELECT jsonb_object_agg(k.stratum, jsonb_build_object('turns', k.n, 'final', k.f))
                            FROM (SELECT stratum, count(*) AS n, count(*) FILTER (WHERE state = 'final') AS f FROM s GROUP BY stratum) k), '{}'::jsonb))
  INTO v FROM s;
  RETURN v;
END
$$;

-- ---------------------------------------------------------------- the final turns, for the scorer on the lesson server
-- THIS NAMES CHILDREN (ids and moments). Admins only; the scorer prints numbers and keeps nothing.
CREATE OR REPLACE FUNCTION public.voice_gold_export()
RETURNS TABLE (rec uuid, mic text, a numeric, e numeric, kind text, who uuid, among uuid[], stratum text, how text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT t.recording_id, t.mic, t.a_s, t.e_s, st.kind, st.student_id, st.among, t.stratum, st.how
  FROM public.voice_gold_turns t CROSS JOIN LATERAL public.voice_gold__state(t.id) st
  WHERE st.state = 'final'
  ORDER BY t.recording_id, t.a_s, t.mic;
END
$$;

REVOKE ALL ON FUNCTION public.voice_gold_add_turns(jsonb), public.voice_gold_next(), public.voice_gold_label(uuid, text, uuid, uuid[]),
  public.voice_gold_third_next(), public.voice_gold_decide(uuid, text, uuid, uuid[]), public.voice_gold_progress(), public.voice_gold_export()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.voice_gold_add_turns(jsonb), public.voice_gold_next(), public.voice_gold_label(uuid, text, uuid, uuid[]),
  public.voice_gold_third_next(), public.voice_gold_decide(uuid, text, uuid, uuid[]), public.voice_gold_progress(), public.voice_gold_export()
  TO authenticated, service_role;

COMMIT;
