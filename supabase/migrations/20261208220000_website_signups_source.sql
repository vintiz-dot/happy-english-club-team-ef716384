-- Where a website sign-up came from (owner chose the lean paid ad plan, 8 Dec
-- 2026). hanoienglish.com remembers the first thing that brought a parent to
-- the site for 30 days and sends it with the form, for example:
--   fb-a, fb-b       a Facebook/Instagram ad version (links carry ?src=fb-a)
--   facebook, google-ads   an ad click that had no ?src= (fbclid / gclid)
--   ref, gbp, zalo   a friend's link, the Google Maps profile, Zalo
--   web:google.com   no tag, but the parent came from that site
-- Staff see it in Admin > Website sign-ups as "Came from". Anyone may send it,
-- like the rest of the form; it changes no rights.
BEGIN;

ALTER TABLE public.website_signups
  ADD COLUMN IF NOT EXISTS source text CHECK (source IS NULL OR length(source) <= 80);

COMMIT;
