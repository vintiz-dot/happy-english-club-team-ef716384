-- Lesson highlights (owner, 1 Dec 2026; docs/LESSON_HIGHLIGHTS_BUILD.md, WP0): the database contract.
--
-- During a recorded lesson the teacher taps "Great moment" (a star) from the recording bar. The lesson monitor
-- server transcribes the moments around taps, stars and awards; when the lesson ends the judge
-- (lesson-highlights-judge) drafts at most ONE card per child: the child's own English words, a Vietnamese
-- translation and a tag. A person on the lesson's staff approves the set (lesson_highlights_decide); only
-- approved cards reach the reception TV (reception-feed, service role).
--
--   lesson_highlight_marks   the stars. Staff of the lesson add them and undo their own; the server stamps who,
--                            when, the recording and the offset into its audio (the speaker marks' rule). A star
--                            is NOT attendance proof: it is never added to attendance_proof_rows.
--   lesson_highlight_runs    one per lesson: live -> judging -> ready | failed | skipped. Stats are CLASS-LEVEL
--                            only (children_spoke, english_lines, target_words_used); a CHECK refuses anything
--                            else, so no per-child figure can be stored there. Admin / service role write.
--   lesson_highlight_cards   the drafts. One per child per lesson (plain UNIQUE). A card is inserted as a draft;
--                            its words never change afterwards (only its status does); decided_by / decided_at are
--                            set here from auth.uid(), never by the client; there is no UPDATE policy: decisions
--                            go through lesson_highlights_decide. A child whose family said no to the reception
--                            screen (students.reception_video_opt_out) gets no draft and is never approved.
--   lesson_highlights_decide(session, approve[], remove[])   the staff's one tap (and the x).
--   lesson_highlights_live_queue()                            admin: today's lesson recordings to listen to.
--   lesson_highlights_may_continue(recording)                 admin: lesson_monitor_may_continue's answer (class
--                            switch + every child's consent), plus 'gone' once the audio is deleted or its deletion
--                            is asked for. It opens or touches no lesson_monitor_runs row.
--   A run that turns ready with at least one draft card puts ONE bell notification per teacher of the lesson
--   (type lesson_highlights_ready, metadata.link /teacher/lesson-highlights/<session>), replacing that teacher's
--   unread one for the lesson. The notice names the class and the date, never a child.
--
-- Families and students read nothing here. Nothing here holds audio.
--
-- PASTE: in the Supabase SQL editor, after 20261201090000 (and after 20261201170000 if that is pasted). Idempotent.
-- Refuses to install without the lesson reports (20261121130000), the recorder (20261112100000), the lesson monitor
-- (20261117090000, 20261130140000), class highlights (20261129090000) or the notifications table.
-- Deploy nothing for it (the judge and the feed are deployed by their own packages).

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_report_staff_can(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs lesson_report_staff_can (20261121130000)';
  END IF;
  IF to_regclass('public.class_recordings') IS NULL OR to_regclass('public.class_recording_chunks') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs the class recorder (20261112100000)';
  END IF;
  IF to_regprocedure('public.lesson_monitor_may_continue(uuid)') IS NULL
     OR to_regprocedure('public.lesson_monitor__readable(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs the lesson monitor (20261117090000, 20261130140000)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'reception_video_opt_out') THEN
    RAISE EXCEPTION 'Refusing to install: needs students.reception_video_opt_out (20261129090000)';
  END IF;
  IF to_regclass('public.notifications') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: there is no notifications table';
  END IF;
END
$pre$;

-- ---------------------------------------------------------------------------------------------- the stars

CREATE TABLE IF NOT EXISTS public.lesson_highlight_marks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id   uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  class_id     uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  recording_id uuid REFERENCES public.class_recordings(id) ON DELETE SET NULL,
  -- The server's clock at the tap (the truth); client_at is the device's claim.
  at           timestamptz NOT NULL DEFAULT now(),
  -- Milliseconds into the recording's audio (started_at - pre_start_ms), NULL when no recording had started.
  offset_ms    bigint,
  client_at    timestamptz,
  -- The child the teacher picked ("who was it?"); empty = whoever the speaker marks say was speaking at `at`.
  student_ids  uuid[] NOT NULL DEFAULT '{}',
  made_by      uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_highlight_marks_session_at ON public.lesson_highlight_marks (session_id, at);

CREATE OR REPLACE FUNCTION public.lesson_highlight_marks_fill()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s   record;
  r   record;
  bad int;
BEGIN
  SELECT id, class_id, date INTO s FROM public.sessions WHERE id = NEW.session_id;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No such lesson'; END IF;
  IF auth.uid() IS NOT NULL THEN NEW.made_by := auth.uid(); END IF;
  IF NEW.made_by IS NULL THEN RAISE EXCEPTION 'A star needs the person who made it'; END IF;
  NEW.class_id := s.class_id;
  NEW.at := now();
  NEW.created_at := now();
  NEW.student_ids := COALESCE(ARRAY(SELECT DISTINCT x FROM unnest(NEW.student_ids) x WHERE x IS NOT NULL), '{}');
  SELECT count(*) INTO bad FROM unnest(NEW.student_ids) x
  WHERE NOT EXISTS (SELECT 1 FROM public.enrollments en
                    WHERE en.class_id = s.class_id AND en.student_id = x
                      AND en.start_date <= s.date AND (en.end_date IS NULL OR en.end_date >= s.date));
  IF bad > 0 THEN
    RAISE EXCEPTION 'Only children enrolled in this class on the lesson''s date can be starred';
  END IF;
  -- The recording of this lesson that is under way (else the latest that started): the speaker marks' rule.
  SELECT id, started_at, pre_start_ms INTO r FROM public.class_recordings
  WHERE COALESCE(session_id, armed_session_id) = s.id AND started_at IS NOT NULL
  ORDER BY (status = 'recording') DESC, started_at DESC LIMIT 1;
  NEW.recording_id := r.id;
  NEW.offset_ms := CASE WHEN r.id IS NULL THEN NULL
    ELSE GREATEST(0, (extract(epoch FROM (NEW.at - r.started_at)) * 1000)::bigint + r.pre_start_ms) END;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlight_marks_fill() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS lesson_highlight_marks_fill ON public.lesson_highlight_marks;
CREATE TRIGGER lesson_highlight_marks_fill BEFORE INSERT ON public.lesson_highlight_marks
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_marks_fill();

-- A star is a fact about a moment: it can be undone (deleted), never rewritten.
CREATE OR REPLACE FUNCTION public.lesson_highlight_marks_no_edit()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A star cannot be changed; undo it instead';
END
$$;
DROP TRIGGER IF EXISTS lesson_highlight_marks_no_edit ON public.lesson_highlight_marks;
CREATE TRIGGER lesson_highlight_marks_no_edit BEFORE UPDATE ON public.lesson_highlight_marks
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_marks_no_edit();

ALTER TABLE public.lesson_highlight_marks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_highlight_marks_staff_read ON public.lesson_highlight_marks;
CREATE POLICY lesson_highlight_marks_staff_read ON public.lesson_highlight_marks FOR SELECT TO authenticated
  USING (public.lesson_report_staff_can(session_id));
DROP POLICY IF EXISTS lesson_highlight_marks_staff_add ON public.lesson_highlight_marks;
CREATE POLICY lesson_highlight_marks_staff_add ON public.lesson_highlight_marks FOR INSERT TO authenticated
  WITH CHECK (public.lesson_report_staff_can(session_id));
DROP POLICY IF EXISTS lesson_highlight_marks_own_undo ON public.lesson_highlight_marks;
CREATE POLICY lesson_highlight_marks_own_undo ON public.lesson_highlight_marks FOR DELETE TO authenticated
  USING (made_by = auth.uid() AND public.lesson_report_staff_can(session_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_highlight_marks TO authenticated;
GRANT ALL ON public.lesson_highlight_marks TO service_role;

-- ---------------------------------------------------------------------------------------------- the runs

-- Class-level figures only. Anything else (a child's id, a name, seconds) is refused.
CREATE OR REPLACE FUNCTION public.lesson_highlights__stats_ok(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p IS NOT NULL AND jsonb_typeof(p) = 'object'
    AND (p - ARRAY['children_spoke', 'english_lines', 'target_words_used']) = '{}'::jsonb
    AND (NOT (p ? 'children_spoke') OR jsonb_typeof(p -> 'children_spoke') = 'number')
    AND (NOT (p ? 'english_lines') OR jsonb_typeof(p -> 'english_lines') = 'number')
    AND (NOT (p ? 'target_words_used') OR (
          jsonb_typeof(p -> 'target_words_used') = 'array'
          AND jsonb_array_length(p -> 'target_words_used') <= 30
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p -> 'target_words_used') w
                          WHERE jsonb_typeof(w) <> 'string' OR length(w #>> '{}') > 60)));
$$;
-- The CHECK below runs it as whoever writes the row (the lesson monitor's admin login, or the service role).
GRANT EXECUTE ON FUNCTION public.lesson_highlights__stats_ok(jsonb) TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.lesson_highlight_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id   uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  class_id     uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  recording_id uuid REFERENCES public.class_recordings(id) ON DELETE SET NULL,
  status       text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'judging', 'ready', 'failed', 'skipped')),
  -- A plain reason (a code or a short sentence) for failed / skipped. Never a child's name or words.
  reason       text CHECK (reason IS NULL OR length(reason) <= 300),
  -- Moments found so far (candidate windows, class-level), for "Listening: 4 moments so far".
  moments      integer NOT NULL DEFAULT 0 CHECK (moments >= 0),
  stats        jsonb NOT NULL DEFAULT '{}'::jsonb CONSTRAINT lesson_highlight_runs_class_level_stats
                 CHECK (public.lesson_highlights__stats_ok(stats)),
  model        text CHECK (model IS NULL OR length(model) <= 80),
  usage        jsonb,
  started_at   timestamptz NOT NULL DEFAULT now(),
  judged_at    timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_highlight_runs_one_per_lesson UNIQUE (session_id)
);

CREATE OR REPLACE FUNCTION public.lesson_highlight_runs_fill()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_class uuid;
BEGIN
  SELECT class_id INTO v_class FROM public.sessions WHERE id = NEW.session_id;
  IF v_class IS NULL THEN RAISE EXCEPTION 'No such lesson'; END IF;
  NEW.class_id := v_class;
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.session_id := OLD.session_id;
  END IF;
  IF NEW.status IN ('ready', 'failed', 'skipped')
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    NEW.judged_at := now();
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlight_runs_fill() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_highlight_runs_fill ON public.lesson_highlight_runs;
CREATE TRIGGER lesson_highlight_runs_fill BEFORE INSERT OR UPDATE ON public.lesson_highlight_runs
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_runs_fill();

ALTER TABLE public.lesson_highlight_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_highlight_runs_staff_read ON public.lesson_highlight_runs;
CREATE POLICY lesson_highlight_runs_staff_read ON public.lesson_highlight_runs FOR SELECT TO authenticated
  USING (public.lesson_report_staff_can(session_id));
DROP POLICY IF EXISTS lesson_highlight_runs_admin_write ON public.lesson_highlight_runs;
CREATE POLICY lesson_highlight_runs_admin_write ON public.lesson_highlight_runs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_highlight_runs TO authenticated;
GRANT ALL ON public.lesson_highlight_runs TO service_role;

-- ---------------------------------------------------------------------------------------------- the cards

CREATE TABLE IF NOT EXISTS public.lesson_highlight_cards (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  class_id    uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id  uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  -- The child's own words, copied by code from the transcript (the model never writes this line).
  quote_en    text NOT NULL CHECK (char_length(quote_en) BETWEEN 3 AND 220),
  quote_vi    text CHECK (quote_vi IS NULL OR char_length(quote_vi) <= 300),
  tag         text NOT NULL CHECK (tag IN ('target_word', 'full_sentence', 'question', 'own_idea', 'long_answer', 'teacher_star')),
  tag_word    text CHECK (tag_word IS NULL OR char_length(tag_word) <= 60),
  source      text NOT NULL CHECK (source IN ('tap', 'star', 'award')),
  t_start_ms  bigint CHECK (t_start_ms IS NULL OR t_start_ms >= 0),
  t_end_ms    bigint,
  -- Staff-only: the measures and the model's evidence. Never sent to the TV.
  why         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'removed')),
  decided_by  uuid,
  decided_at  timestamptz,
  -- The lesson's date + 7 (set here).
  show_until  date,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_highlight_cards_span CHECK (t_end_ms IS NULL OR t_start_ms IS NULL OR t_end_ms >= t_start_ms),
  CONSTRAINT lesson_highlight_cards_one_per_child UNIQUE (session_id, student_id)
);
CREATE INDEX IF NOT EXISTS lesson_highlight_cards_shown ON public.lesson_highlight_cards (status, show_until);

CREATE OR REPLACE FUNCTION public.lesson_highlight_cards_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s record;
  v_opted boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT id, class_id, date INTO s FROM public.sessions WHERE id = NEW.session_id;
    IF s.id IS NULL THEN RAISE EXCEPTION 'No such lesson'; END IF;
    IF NEW.status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'LESSON_HIGHLIGHTS: a card starts as a draft; a person approves it' USING ERRCODE = '23514';
    END IF;
    NEW.class_id := s.class_id;
    NEW.show_until := s.date + 7;
    NEW.decided_by := NULL;
    NEW.decided_at := NULL;
    NEW.created_at := now();
    IF NOT EXISTS (SELECT 1 FROM public.enrollments en
                   WHERE en.class_id = s.class_id AND en.student_id = NEW.student_id
                     AND en.start_date <= s.date AND (en.end_date IS NULL OR en.end_date >= s.date)) THEN
      RAISE EXCEPTION 'LESSON_HIGHLIGHTS: the child is not enrolled in this class on the lesson''s date'
        USING ERRCODE = '23514';
    END IF;
    SELECT reception_video_opt_out INTO v_opted FROM public.students WHERE id = NEW.student_id;
    IF COALESCE(v_opted, false) THEN
      RAISE EXCEPTION 'LESSON_HIGHLIGHTS: this child''s family said no to the reception screen' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: only the status moves. The words a person approved are the words shown.
  IF NEW.session_id IS DISTINCT FROM OLD.session_id OR NEW.class_id IS DISTINCT FROM OLD.class_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id OR NEW.quote_en IS DISTINCT FROM OLD.quote_en
     OR NEW.quote_vi IS DISTINCT FROM OLD.quote_vi OR NEW.tag IS DISTINCT FROM OLD.tag
     OR NEW.tag_word IS DISTINCT FROM OLD.tag_word OR NEW.source IS DISTINCT FROM OLD.source
     OR NEW.t_start_ms IS DISTINCT FROM OLD.t_start_ms OR NEW.t_end_ms IS DISTINCT FROM OLD.t_end_ms
     OR NEW.why IS DISTINCT FROM OLD.why OR NEW.show_until IS DISTINCT FROM OLD.show_until
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: a card''s words cannot be changed, only approved or removed'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    NEW.decided_by := OLD.decided_by;
    NEW.decided_at := OLD.decided_at;
    RETURN NEW;
  END IF;
  IF NEW.status = 'draft' THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: a decided card does not go back to draft' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'approved' THEN
    SELECT reception_video_opt_out INTO v_opted FROM public.students WHERE id = NEW.student_id;
    IF COALESCE(v_opted, false) THEN
      RAISE EXCEPTION 'LESSON_HIGHLIGHTS: this child''s family said no to the reception screen' USING ERRCODE = '23514';
    END IF;
  END IF;
  NEW.decided_by := auth.uid();
  NEW.decided_at := now();
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlight_cards_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_highlight_cards_guard ON public.lesson_highlight_cards;
CREATE TRIGGER lesson_highlight_cards_guard BEFORE INSERT OR UPDATE ON public.lesson_highlight_cards
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_cards_guard();

ALTER TABLE public.lesson_highlight_cards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_highlight_cards_staff_read ON public.lesson_highlight_cards;
CREATE POLICY lesson_highlight_cards_staff_read ON public.lesson_highlight_cards FOR SELECT TO authenticated
  USING (public.lesson_report_staff_can(session_id));
-- The judge (the lesson monitor's admin login, or the function's service role) writes drafts and replaces the
-- drafts nobody decided. No UPDATE policy for anyone signed in: decisions go through lesson_highlights_decide.
DROP POLICY IF EXISTS lesson_highlight_cards_admin_add ON public.lesson_highlight_cards;
CREATE POLICY lesson_highlight_cards_admin_add ON public.lesson_highlight_cards FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS lesson_highlight_cards_admin_drop_draft ON public.lesson_highlight_cards;
CREATE POLICY lesson_highlight_cards_admin_drop_draft ON public.lesson_highlight_cards FOR DELETE TO authenticated
  USING (status = 'draft' AND public.has_role(auth.uid(), 'admin'::public.app_role));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_highlight_cards TO authenticated;
GRANT ALL ON public.lesson_highlight_cards TO service_role;

-- ---------------------------------------------------------------------------------------------- the decision

-- Approve and remove cards of one lesson. Remove wins when a card is in both lists. A card of a child whose family
-- said no, or who is no longer enrolled in the class (today, Hanoi), is never approved: it is set removed and
-- reported back in refused_cards. Ids of other lessons are ignored.
CREATE OR REPLACE FUNCTION public.lesson_highlights_decide(p_session uuid, p_approve uuid[] DEFAULT '{}', p_remove uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today    date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_approve  uuid[] := COALESCE(p_approve, '{}');
  v_remove   uuid[] := COALESCE(p_remove, '{}');
  v_approved integer := 0;
  v_removed  integer := 0;
  v_refused  jsonb := '[]'::jsonb;
  c          record;
BEGIN
  IF p_session IS NULL OR NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the staff of this lesson can decide its highlights' USING ERRCODE = 'insufficient_privilege';
  END IF;

  FOR c IN SELECT hc.id FROM public.lesson_highlight_cards hc
           WHERE hc.session_id = p_session AND hc.id = ANY (v_remove) AND hc.status <> 'removed'
           ORDER BY hc.id FOR UPDATE
  LOOP
    UPDATE public.lesson_highlight_cards SET status = 'removed' WHERE id = c.id;
    v_removed := v_removed + 1;
  END LOOP;

  FOR c IN SELECT hc.id, hc.status, hc.class_id, st.reception_video_opt_out AS opted_out,
                  EXISTS (SELECT 1 FROM public.enrollments en
                          WHERE en.class_id = hc.class_id AND en.student_id = hc.student_id
                            AND en.start_date <= v_today AND (en.end_date IS NULL OR en.end_date >= v_today)) AS enrolled
           FROM public.lesson_highlight_cards hc
           JOIN public.students st ON st.id = hc.student_id
           WHERE hc.session_id = p_session AND hc.id = ANY (v_approve) AND NOT (hc.id = ANY (v_remove))
             AND hc.status <> 'approved'
           ORDER BY hc.id FOR UPDATE OF hc
  LOOP
    IF COALESCE(c.opted_out, false) OR NOT c.enrolled THEN
      IF c.status <> 'removed' THEN
        UPDATE public.lesson_highlight_cards SET status = 'removed' WHERE id = c.id;
      END IF;
      v_refused := v_refused || jsonb_build_array(jsonb_build_object('card_id', c.id,
        'reason', CASE WHEN COALESCE(c.opted_out, false) THEN 'opted_out' ELSE 'not_enrolled' END));
    ELSE
      UPDATE public.lesson_highlight_cards SET status = 'approved' WHERE id = c.id;
      v_approved := v_approved + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('approved', v_approved, 'removed', v_removed,
                            'refused', jsonb_array_length(v_refused), 'refused_cards', v_refused);
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights_decide(uuid, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_highlights_decide(uuid, uuid[], uuid[]) TO authenticated, service_role;

-- ---------------------------------------------------------------------------------------------- the lesson monitor's calls

-- Today's (Hanoi) LESSON recordings that are under way or just finished and whose highlights are not settled yet
-- (no run, or a run still live / judging). Statuses are the recorder's: recording, uploading, complete, and an
-- abandoned recording the lesson monitor may still read (lesson_monitor__readable). A cancelled lesson, deleted
-- audio or a deletion request leaves the queue.
CREATE OR REPLACE FUNCTION public.lesson_highlights_live_queue()
RETURNS TABLE (recording_id uuid, session_id uuid, class_id uuid, session_date date, status text,
               started_at timestamptz, pre_start_ms bigint, ended_at timestamptz,
               lesson_starts_at timestamptz, lesson_ends_at timestamptz, run_status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT r.id, s.id, r.class_id, r.session_date, r.status, r.started_at, r.pre_start_ms, r.ended_at,
         (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
         (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
         hr.status
  FROM public.class_recordings r
  JOIN public.sessions s ON s.id = COALESCE(r.session_id, r.armed_session_id)
  LEFT JOIN public.lesson_highlight_runs hr ON hr.session_id = s.id
  WHERE r.session_date = v_today
    AND r.purpose = 'lesson'
    AND r.started_at IS NOT NULL
    AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL
    AND (r.status IN ('recording', 'uploading', 'complete')
         OR (r.status = 'abandoned' AND public.lesson_monitor__readable(r.id)))
    AND s.status::text <> 'Canceled'
    AND (hr.status IS NULL OR hr.status IN ('live', 'judging'))
  ORDER BY r.started_at;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights_live_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_highlights_live_queue() TO authenticated, service_role;

-- Asked before EVERY upload of a highlight window: the lesson monitor's own answer (lesson_monitor_may_continue:
-- 'ok', 'gone', 'class_off', 'consent_missing'), not a second copy of its rule, plus 'gone' once the recording's
-- audio is deleted or its deletion is asked for. It reads; it opens, closes or touches no lesson_monitor_runs row,
-- so the nightly job still takes the lesson as before.
CREATE OR REPLACE FUNCTION public.lesson_highlights_may_continue(p_recording uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT cr.status, cr.purpose, cr.audio_deleted_at, cr.deletion_requested_at INTO r
    FROM public.class_recordings cr WHERE cr.id = p_recording;
  IF NOT FOUND OR r.status = 'deleted' OR r.purpose IS DISTINCT FROM 'lesson'
     OR r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN 'gone';
  END IF;
  RETURN public.lesson_monitor_may_continue(p_recording);
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights_may_continue(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_highlights_may_continue(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------------------------- the bell

-- The teachers of a lesson: its own teacher and the class's default teacher (once each).
CREATE OR REPLACE FUNCTION public.lesson_highlights__teacher_users(p_session uuid)
RETURNS TABLE (user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT t.user_id
    FROM public.sessions s
    JOIN public.classes c ON c.id = s.class_id
    JOIN public.teachers t ON t.id IN (s.teacher_id, c.default_teacher_id)
   WHERE s.id = p_session AND t.user_id IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights__teacher_users(uuid) FROM PUBLIC, anon, authenticated;

-- p_replace: a run that has just turned ready replaces each teacher's UNREAD notice for the lesson; a draft that
-- arrives while the run is already ready only adds the notice where the teacher has none for the lesson yet.
CREATE OR REPLACE FUNCTION public.lesson_highlights__notify(p_session uuid, p_replace boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_class   text;
  v_class_id uuid;
  v_date    date;
  v_drafts  integer;
  u         record;
BEGIN
  SELECT count(*) INTO v_drafts FROM public.lesson_highlight_cards WHERE session_id = p_session AND status = 'draft';
  IF v_drafts = 0 THEN RETURN; END IF;
  SELECT c.name, c.id, s.date INTO v_class, v_class_id, v_date
    FROM public.sessions s JOIN public.classes c ON c.id = s.class_id WHERE s.id = p_session;
  FOR u IN SELECT tu.user_id FROM public.lesson_highlights__teacher_users(p_session) tu LOOP
    IF p_replace THEN
      DELETE FROM public.notifications
       WHERE user_id = u.user_id AND type = 'lesson_highlights_ready' AND is_read = false
         AND metadata ->> 'session_id' = p_session::text;
    ELSIF EXISTS (SELECT 1 FROM public.notifications
                  WHERE user_id = u.user_id AND type = 'lesson_highlights_ready'
                    AND metadata ->> 'session_id' = p_session::text) THEN
      CONTINUE;
    END IF;
    INSERT INTO public.notifications (user_id, type, title, message, metadata)
    VALUES (u.user_id, 'lesson_highlights_ready', 'Lesson highlights ready',
            COALESCE(v_class, 'Your class') || COALESCE(', ' || to_char(v_date, 'DD Mon'), '')
              || ': ' || v_drafts || CASE WHEN v_drafts = 1 THEN ' highlight is' ELSE ' highlights are' END
              || ' ready. Check them and show them on the reception TV.',
            jsonb_build_object('session_id', p_session, 'class_id', v_class_id, 'class_name', v_class,
                               'lesson_date', v_date, 'link', '/teacher/lesson-highlights/' || p_session::text));
  END LOOP;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights__notify(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- A failure here never blocks the run or the card (the notice is skipped).
CREATE OR REPLACE FUNCTION public.lesson_highlight_runs_ready_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM 'ready' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'ready' THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.lesson_highlights__notify(NEW.session_id, true);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'lesson highlights notice skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlight_runs_ready_notice() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_highlight_runs_ready_notice ON public.lesson_highlight_runs;
CREATE TRIGGER lesson_highlight_runs_ready_notice AFTER INSERT OR UPDATE OF status ON public.lesson_highlight_runs
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_runs_ready_notice();

CREATE OR REPLACE FUNCTION public.lesson_highlight_cards_ready_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.lesson_highlight_runs WHERE session_id = NEW.session_id AND status = 'ready') THEN
    BEGIN
      PERFORM public.lesson_highlights__notify(NEW.session_id, false);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'lesson highlights notice skipped: %', SQLSTATE;
    END;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.lesson_highlight_cards_ready_notice() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_highlight_cards_ready_notice ON public.lesson_highlight_cards;
CREATE TRIGGER lesson_highlight_cards_ready_notice AFTER INSERT ON public.lesson_highlight_cards
  FOR EACH ROW EXECUTE FUNCTION public.lesson_highlight_cards_ready_notice();

COMMIT;
