-- Voice points: a record of every try (owner, 10 Dec 2026, on choosing "Say HEC, no set-up, plus a talk key":
-- "Every try is recorded").
--
-- Why: from its launch on 27 Nov to 10 Dec 2026 voice points saved no point at all, and nothing said why:
-- how well "HEC" matched, why a command was dropped and what the listening service answered stayed on the
-- teacher's device and were gone when the page closed. Two rounds of changes were made without a single number.
--
-- What a row is: one step of one try, written by the teacher's own browser in small batches.
--   listening  voice points started listening (which microphone, which way of hearing the wake word)
--   heard      a command began: the phrase "HEC add" was heard, or the talk key was pressed
--   not_sent   the clip was dropped on the device, and why (too short, not the teacher, no lesson ...)
--   sent       the clip went to the listening service
--   answer     what the service answered (understood or not, or its refusal: register not taken ...)
--   saved / cancelled / undone / ignored / error   what then happened, in the words the teacher saw
-- NO SOUND is kept, here or anywhere: numbers (loudness, scores, milliseconds), the microphone's name, and
-- the sentence the teacher saw on screen.
--
-- Who: a teacher or an admin adds rows for themselves. An admin reads all (Admin > Fix it > Voice points);
-- a teacher reads their own. Nobody changes a row. Families and children see nothing.

CREATE TABLE IF NOT EXISTS public.voice_point_tries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  -- when it happened on the device (rows arrive in batches, up to half a minute later)
  happened_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- the steps of one try share it (made on the device)
  try_id text NOT NULL,
  step text NOT NULL,
  trigger text,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT voice_point_tries_step CHECK (
    step IN ('listening', 'heard', 'not_sent', 'sent', 'answer', 'saved', 'cancelled', 'undone', 'ignored', 'error')
  ),
  CONSTRAINT voice_point_tries_trigger CHECK (trigger IS NULL OR trigger IN ('phrase', 'samples', 'key', 'button')),
  CONSTRAINT voice_point_tries_try_id CHECK (char_length(try_id) BETWEEN 1 AND 40),
  -- numbers and one sentence: never a place to put a recording
  CONSTRAINT voice_point_tries_small CHECK (jsonb_typeof(detail) = 'object' AND pg_column_size(detail) <= 2000)
);

CREATE INDEX IF NOT EXISTS voice_point_tries_when ON public.voice_point_tries (happened_at DESC);
CREATE INDEX IF NOT EXISTS voice_point_tries_mine ON public.voice_point_tries (user_id, happened_at DESC);

ALTER TABLE public.voice_point_tries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Voice tries: staff add their own" ON public.voice_point_tries;
CREATE POLICY "Voice tries: staff add their own" ON public.voice_point_tries
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND (
      COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
      OR COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
    )
  );

DROP POLICY IF EXISTS "Voice tries: admins read all, staff their own" ON public.voice_point_tries;
CREATE POLICY "Voice tries: admins read all, staff their own" ON public.voice_point_tries
  FOR SELECT TO authenticated USING (
    user_id = auth.uid() OR COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
  );

-- No UPDATE and no DELETE policy: the record is not edited.
REVOKE ALL ON public.voice_point_tries FROM anon, public;
GRANT SELECT, INSERT ON public.voice_point_tries TO authenticated;
GRANT ALL ON public.voice_point_tries TO service_role;
