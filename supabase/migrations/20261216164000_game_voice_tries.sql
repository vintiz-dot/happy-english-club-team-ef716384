-- Classroom game voice recognition telemetry (16 Dec 2026).
--
-- Records lightweight per-session / per-turn diagnostics when classroom games open the microphone
-- (which microphone label and resolution path were used, Azure vs browser speech engine, whether spoken
-- turns matched automatically or required teacher override, utterance/word counts, and Azure errors).
-- Never stores audio clips, base64 payloads, child names, or raw child transcripts.

CREATE TABLE IF NOT EXISTS public.game_voice_tries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL DEFAULT auth.uid(),
  happened_at timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  run_id      text NOT NULL,
  step        text NOT NULL,
  game        text NOT NULL,
  class_id    uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  session_id  uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT game_voice_tries_step CHECK (step IN ('open', 'open_failed', 'turn', 'error', 'close')),
  CONSTRAINT game_voice_tries_game CHECK (game ~ '^[a-z][a-z0-9_]{1,30}$'),
  CONSTRAINT game_voice_tries_run_id CHECK (char_length(run_id) BETWEEN 1 AND 40),
  CONSTRAINT game_voice_tries_small CHECK (jsonb_typeof(detail) = 'object' AND pg_column_size(detail) <= 2000)
);

CREATE INDEX IF NOT EXISTS game_voice_tries_when ON public.game_voice_tries (happened_at DESC);
CREATE INDEX IF NOT EXISTS game_voice_tries_mine ON public.game_voice_tries (user_id, happened_at DESC);
CREATE INDEX IF NOT EXISTS game_voice_tries_class ON public.game_voice_tries (class_id, happened_at DESC);

ALTER TABLE public.game_voice_tries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Game voice tries: staff add their own" ON public.game_voice_tries;
CREATE POLICY "Game voice tries: staff add their own" ON public.game_voice_tries
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR (
        COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
        AND (class_id IS NULL OR public.is_teacher_of_class(auth.uid(), class_id))
      )
    )
  );

DROP POLICY IF EXISTS "Game voice tries: admins read all, staff their own" ON public.game_voice_tries;
CREATE POLICY "Game voice tries: admins read all, staff their own" ON public.game_voice_tries
  FOR SELECT TO authenticated USING (
    user_id = auth.uid() OR COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
  );

-- No UPDATE and no DELETE policy: diagnostic rows are append-only.
REVOKE ALL ON public.game_voice_tries FROM anon, public;
GRANT SELECT, INSERT ON public.game_voice_tries TO authenticated;
GRANT ALL ON public.game_voice_tries TO service_role;
