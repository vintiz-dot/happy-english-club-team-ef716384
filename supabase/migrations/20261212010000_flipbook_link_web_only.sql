-- A flipbook's link is a plain web address (security review, 12 Dec 2026).
--
-- A teacher's flipbook link is shown to every teacher of the class and to the admin: framed in the lesson deck with
-- this site's origin allowed (FlipbookFrame: allow-scripts allow-same-origin) and opened in a tab from the Books page.
-- A link written as "javascript:..." ran there as whoever opened it, admin included, and could read their session.
-- The pages now frame and open only http(s) links (src/lib/safeUrl.ts); the table refuses anything else too, as the
-- other stored-link columns already do (20261113140000). The three links live on 12 Dec 2026 are all https. NOT VALID,
-- like those: every new or changed link is checked, and an old row can never stop the deploy.

ALTER TABLE public.teacher_flipbooks DROP CONSTRAINT IF EXISTS teacher_flipbooks_url_web;
ALTER TABLE public.teacher_flipbooks ADD CONSTRAINT teacher_flipbooks_url_web
  CHECK (url ~* '^https?://[^[:space:][:cntrl:]]+$') NOT VALID;
