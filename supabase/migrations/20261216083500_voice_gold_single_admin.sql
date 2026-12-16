-- Voice test set: single-admin finalization and chunk-friendly ordering (owner, 16 Dec 2026:
-- "one admin is fine, make the workflow faster. once i click a name play the next recording on
-- repeat thill i click the next").
--
-- Changes from 20261211213000_voice_gold_set.sql:
--   1. voice_gold__state: one admin's answer settles a turn immediately as final (how = 'single').
--      Existing two-answer agreed ('agreed'), third-look ('third'), and disputed rows keep their
--      prior state so nothing recorded earlier is lost or contradicted.
--   2. voice_gold_label: a turn with another admin's answer is refused as already answered; the
--      admin who answered it can still change their own answer (for "Change my last answer").
--   3. voice_gold_next: skips any turn that already has an answer from any admin, walks turns in
--      newest-lesson, recording, mic, and time order (so turns sharing the same 4-minute audio
--      chunk play back-to-back without re-downloading), and returns the upcoming card in `next`
--      so the page can prefetch its audio chunk and advance with zero extra round trip.
--   4. voice_gold_progress: adds `single` count and computes `for_me` over unanswered open turns.
-- No tables, grants, or policies are loosened; every function remains admin-only.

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
              WHEN o.n = 1 THEN 'final'
              ELSE 'none' END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.kind FROM t)
              WHEN (o.n >= 2 AND o.d = 1) OR o.n = 1 THEN o.kind END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.student_id FROM t)
              WHEN (o.n >= 2 AND o.d = 1) OR o.n = 1 THEN o.student_id END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN 'third'
              WHEN o.n >= 2 AND o.d = 1 THEN 'agreed'
              WHEN o.n = 1 THEN 'single' END,
         CASE WHEN EXISTS (SELECT 1 FROM t) THEN (SELECT t.among FROM t)
              WHEN (o.n >= 2 AND o.d = 1) OR o.n = 1 THEN o.among
              ELSE '{}' END
  FROM o;
$$;
REVOKE ALL ON FUNCTION public.voice_gold__state(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.voice_gold_next()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF NOT public.lesson_monitor__is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT ARRAY(
    SELECT t.id
    FROM public.voice_gold_turns t
    JOIN public.class_recordings r ON r.id = t.recording_id
    JOIN public.lesson_monitor_reports p ON p.recording_id = t.recording_id
    WHERE public.voice_gold__open_to_me(t.id)
      AND NOT EXISTS (SELECT 1 FROM public.voice_gold_labels l WHERE l.turn_id = t.id)
    ORDER BY r.session_date DESC, t.recording_id, t.mic, t.a_s, t.id
    LIMIT 2
  ) INTO v_ids;
  RETURN jsonb_build_object(
    'turn', CASE WHEN v_ids[1] IS NULL THEN NULL ELSE public.voice_gold__card(v_ids[1]) END,
    'next', CASE WHEN v_ids[2] IS NULL THEN NULL ELSE public.voice_gold__card(v_ids[2]) END
  );
END
$$;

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
  IF NOT v_mine AND v_others >= 1 THEN
    RAISE EXCEPTION 'This turn has already been answered';
  END IF;
  INSERT INTO public.voice_gold_labels (turn_id, labeller, kind, student_id, among)
  VALUES (p_turn, v_me, p_kind, p_student, v_among)
  ON CONFLICT (turn_id, labeller) DO UPDATE SET kind = EXCLUDED.kind, student_id = EXCLUDED.student_id, among = EXCLUDED.among, made_at = now();
  RETURN jsonb_build_object('ok', true);
END
$$;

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
    'single', count(*) FILTER (WHERE how = 'single'),
    'agreed', count(*) FILTER (WHERE how = 'agreed'),
    'third', count(*) FILTER (WHERE how = 'third'),
    'disputed', count(*) FILTER (WHERE state = 'disputed'),
    'one', count(*) FILTER (WHERE state = 'one'),
    'none', count(*) FILTER (WHERE state = 'none'),
    'mine', count(*) FILTER (WHERE mine),
    'for_me', count(*) FILTER (WHERE state = 'none' AND NOT gone),
    'audio_gone_open', count(*) FILTER (WHERE gone AND state <> 'final'),
    'final_one_voice', count(*) FILTER (WHERE state = 'final' AND kind IN ('child', 'teacher')),
    'by_kind', COALESCE((SELECT jsonb_object_agg(k.kind, k.n) FROM (SELECT kind, count(*) AS n FROM s WHERE state = 'final' GROUP BY kind) k), '{}'::jsonb),
    'by_stratum', COALESCE((SELECT jsonb_object_agg(k.stratum, jsonb_build_object('turns', k.n, 'final', k.f))
                            FROM (SELECT stratum, count(*) AS n, count(*) FILTER (WHERE state = 'final') AS f FROM s GROUP BY stratum) k), '{}'::jsonb))
  INTO v FROM s;
  RETURN v;
END
$$;

REVOKE ALL ON FUNCTION public.voice_gold_next(), public.voice_gold_label(uuid, text, uuid, uuid[]), public.voice_gold_progress()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.voice_gold_next(), public.voice_gold_label(uuid, text, uuid, uuid[]), public.voice_gold_progress()
  TO authenticated, service_role;
