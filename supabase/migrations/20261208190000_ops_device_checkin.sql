-- Admin > Fix it, the classroom laptop part (owner, 8 Dec 2026: "i need every fix available through the app").
--
-- The page could not tell which version of the HEC Classroom app the recording laptop runs, or when the app was last
-- open, so "has the laptop got the fix yet?" needed someone at the laptop (7 Dec 2026: uploads stopped after the app
-- updated itself; the fixes in 1.0.24 to 1.0.30 each had to be checked on the laptop by hand). Now the app's page
-- checks in (src/lib/desktopCheckin.ts, only inside the app, on opening and every 10 minutes while signed in):
--
--   ops_device_checkins        One row per laptop (a random id the app keeps in its own storage): which app, its
--                              version, the account signed in, when it first and last checked in, and a few facts
--                              (whether the app has rclone). Admins read it; nobody writes it directly.
--   ops_device_checkin(...)    The app's call, as whoever is signed in there (a teacher or an admin): the row above,
--                              replaced. At most 20 laptops; one not seen for 90 days is forgotten.
--
-- Safe to paste twice. Needs nothing newer than the roles (has_role).
BEGIN;

CREATE TABLE IF NOT EXISTS public.ops_device_checkins (
  device text PRIMARY KEY CHECK (device ~ '^[A-Za-z0-9-]{8,64}$'),
  app text NOT NULL CHECK (app IN ('classroom')),
  version text CHECK (version IS NULL OR version ~ '^[0-9A-Za-z.+-]{1,40}$'),
  user_id uuid NOT NULL,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.ops_device_checkins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_device_checkins_admin_read ON public.ops_device_checkins;
CREATE POLICY ops_device_checkins_admin_read ON public.ops_device_checkins FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Written only by ops_device_checkin (no write policy).
REVOKE ALL ON public.ops_device_checkins FROM PUBLIC, anon;
GRANT SELECT ON public.ops_device_checkins TO authenticated;
GRANT ALL ON public.ops_device_checkins TO service_role;

CREATE OR REPLACE FUNCTION public.ops_device_checkin(p_device text, p_version text, p_detail jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF auth.uid() IS NULL
     OR NOT (COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
             OR COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)) THEN
    RAISE EXCEPTION 'Only a teacher or an admin checks a laptop in' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_device IS NULL OR p_device !~ '^[A-Za-z0-9-]{8,64}$' THEN RAISE EXCEPTION 'Name the laptop'; END IF;
  IF p_version IS NOT NULL AND p_version !~ '^[0-9A-Za-z.+-]{1,40}$' THEN
    RAISE EXCEPTION 'The version is a short version number';
  END IF;
  IF p_detail IS NOT NULL AND (jsonb_typeof(p_detail) <> 'object' OR pg_column_size(p_detail) > 1024) THEN
    RAISE EXCEPTION 'Detail is a small object';
  END IF;
  DELETE FROM public.ops_device_checkins WHERE last_seen < now() - interval '90 days';
  IF NOT EXISTS (SELECT 1 FROM public.ops_device_checkins WHERE device = p_device)
     AND (SELECT count(*) FROM public.ops_device_checkins) >= 20 THEN
    RAISE EXCEPTION 'Twenty laptops have checked in already';
  END IF;
  INSERT INTO public.ops_device_checkins (device, app, version, user_id, first_seen, last_seen, detail)
  VALUES (p_device, 'classroom', p_version, auth.uid(), now(), now(), COALESCE(p_detail, '{}'::jsonb))
  ON CONFLICT (device) DO UPDATE
    SET version = EXCLUDED.version, user_id = EXCLUDED.user_id, last_seen = EXCLUDED.last_seen, detail = EXCLUDED.detail;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_device_checkin(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_device_checkin(text, text, jsonb) TO authenticated;

COMMIT;
