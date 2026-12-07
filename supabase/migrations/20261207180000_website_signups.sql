-- Website sign-ups: what families send from hanoienglish.com (the static
-- site, a separate repo, vintiz-dot/hec-site). Two forms write here:
--   kind = 'camp'     the Summer Camp pre-registration on summer-camp.html
--   kind = 'enquiry'  the "Get in touch" form on the homepage, which until
--                     7 Dec 2026 only pretended to send (its code waited 1.2 s
--                     and showed a thank-you; nothing was kept)
--
-- The site never signs in. It holds the project's anon key and may only ADD a
-- row that starts as 'new' with no staff fields; it cannot read anything back,
-- not even its own row. Admins read, follow up and change the status under
-- Admin > Website sign-ups (/admin/website-signups).
BEGIN;

CREATE TABLE IF NOT EXISTS public.website_signups (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind              text NOT NULL CHECK (kind IN ('camp', 'enquiry')),
  camp_year         smallint CHECK (camp_year IS NULL OR camp_year BETWEEN 2026 AND 2100),
  parent_name       text CHECK (parent_name IS NULL OR length(parent_name) <= 120),
  phone             text NOT NULL CHECK (phone ~ '^[0-9+() .-]{7,24}$'),
  email             text CHECK (email IS NULL OR (length(email) <= 200 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  zalo              text CHECK (zalo IS NULL OR length(zalo) <= 60),
  contact_by        text CHECK (contact_by IS NULL OR contact_by IN ('zalo', 'phone', 'email', 'whatsapp')),
  -- [{ "name": "Minh", "grade": "3", "english": "some" }, ...], at most 4 children
  children          jsonb NOT NULL DEFAULT '[]'::jsonb
                    CHECK (jsonb_typeof(children) = 'array' AND jsonb_array_length(children) <= 4 AND length(children::text) <= 2000),
  program           text CHECK (program IS NULL OR length(program) <= 120),
  returning_family  boolean NOT NULL DEFAULT false,
  message           text CHECK (message IS NULL OR length(message) <= 1500),
  lang              text NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'vi')),
  page              text CHECK (page IS NULL OR length(page) <= 200),
  -- staff only (the insert policy keeps these at their defaults)
  status            text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'waitlist', 'enrolled', 'closed')),
  admin_note        text CHECK (admin_note IS NULL OR length(admin_note) <= 1000),
  handled_by        uuid,
  handled_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'camp' OR camp_year IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS website_signups_created_idx ON public.website_signups (created_at DESC);
CREATE INDEX IF NOT EXISTS website_signups_status_idx ON public.website_signups (status, kind);

ALTER TABLE public.website_signups ENABLE ROW LEVEL SECURITY;

-- Anyone may send one, but only as a new row with no staff fields.
DROP POLICY IF EXISTS website_signups_send ON public.website_signups;
CREATE POLICY website_signups_send ON public.website_signups
  FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'new' AND admin_note IS NULL AND handled_by IS NULL AND handled_at IS NULL);

DROP POLICY IF EXISTS website_signups_admin_read ON public.website_signups;
CREATE POLICY website_signups_admin_read ON public.website_signups
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS website_signups_admin_update ON public.website_signups;
CREATE POLICY website_signups_admin_update ON public.website_signups
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS website_signups_admin_delete ON public.website_signups;
CREATE POLICY website_signups_admin_delete ON public.website_signups
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- A public form needs a brake: at most 40 sign-ups in any 10 minutes, and at
-- most 5 an hour from one phone number. The trigger also sets the time and
-- trims the text, whoever writes (service_role included).
CREATE OR REPLACE FUNCTION public.website_signups_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.website_signups WHERE created_at > now() - interval '10 minutes') >= 40 THEN
    RAISE EXCEPTION 'Too many sign-ups at once, please try again in a few minutes' USING ERRCODE = 'P0001';
  END IF;
  NEW.phone := btrim(NEW.phone);
  IF (SELECT count(*) FROM public.website_signups
        WHERE created_at > now() - interval '1 hour'
          AND regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(NEW.phone, '[^0-9]', '', 'g')) >= 5 THEN
    RAISE EXCEPTION 'Too many sign-ups from this number, please try again later' USING ERRCODE = 'P0001';
  END IF;
  NEW.parent_name := NULLIF(btrim(NEW.parent_name), '');
  NEW.email := NULLIF(lower(btrim(NEW.email)), '');
  NEW.zalo := NULLIF(btrim(NEW.zalo), '');
  NEW.message := NULLIF(btrim(NEW.message), '');
  NEW.created_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS website_signups_guard ON public.website_signups;
CREATE TRIGGER website_signups_guard BEFORE INSERT ON public.website_signups
  FOR EACH ROW EXECUTE FUNCTION public.website_signups_guard();

-- 20260712023825 revoked the defaults on public, so every grant is explicit.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_signups TO authenticated;
GRANT INSERT ON public.website_signups TO anon;
GRANT ALL ON public.website_signups TO service_role;

COMMIT;
