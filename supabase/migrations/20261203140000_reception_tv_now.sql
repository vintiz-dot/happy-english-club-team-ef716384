-- Reception TV: what the screen is showing NOW (owner, 3 Dec 2026: "the
-- admin doesn't know what the screen is showing ... sync them").
--
-- The packaged TV app (screen: "tv") reports every scene change through
-- reception-feed (op "now"); the function, with the service role, writes it
-- here. Admin > Reception > Screen reads it ("Now on the TV") and its preview
-- follows it (op "now-get", display token). Only what is already on the
-- screen is in it: scene titles, the class in focus, a clip's id, whether
-- the video played. No names of families, contact details or money.
--
--   tv_now     { k, i, n, t:[en,vi], kind, focus:[{c,m}], list:[[k,title]],
--                video, started, build }
--   tv_now_at  when the TV last reported
--
-- reception-feed works without these columns (it ignores the failed write),
-- so the function and this file can ship in either order.

ALTER TABLE public.reception_settings
  ADD COLUMN IF NOT EXISTS tv_now    jsonb,
  ADD COLUMN IF NOT EXISTS tv_now_at timestamptz;
