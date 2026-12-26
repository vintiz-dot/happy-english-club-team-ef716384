-- School Wi-Fi social media & YouTube filter switch on the Admin bar (26 Dec 2026).
--
-- Stores the single-row state and optional Cloudflare Zero Trust API token used by the
-- admin-only `school-wifi` edge function to toggle the Cloudflare Gateway DNS block rule
-- ("HEC Wi-Fi: Block YouTube & Social Media") and keep the school's public IPv4 in sync.
--
-- Security:
--   - RLS is enabled and ALL privileges are revoked from PUBLIC, anon, and authenticated.
--   - Only `service_role` (inside the `school-wifi` edge function after `requireRole(["admin"])`)
--     can read or update this table; `cf_api_token` is never readable via PostgREST and never
--     returned to the browser.

DO $pre$
BEGIN
  IF to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: public.has_role(uuid, public.app_role) is required';
  END IF;
END
$pre$;

CREATE TABLE IF NOT EXISTS public.school_wifi_settings (
  id               boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  cf_api_token     text CHECK (cf_api_token IS NULL OR length(cf_api_token) BETWEEN 20 AND 512),
  account_id       text NOT NULL DEFAULT 'f677f0174394a2cc2bdd5db598551083' CHECK (length(account_id) BETWEEN 8 AND 64),
  location_id      text NOT NULL DEFAULT '32151cf32e184fc8ae3b5f5f55ed5ce0' CHECK (length(location_id) BETWEEN 8 AND 64),
  allow_rule_id    text NOT NULL DEFAULT 'fd0802b1-43c5-431f-b91f-395ebd8f8e01' CHECK (length(allow_rule_id) BETWEEN 8 AND 64),
  block_rule_id    text NOT NULL DEFAULT '78c93f9c-4401-44a8-a2c8-6c7f480866b0' CHECK (length(block_rule_id) BETWEEN 8 AND 64),
  blocking_enabled boolean NOT NULL DEFAULT true,
  school_ipv4      text DEFAULT '116.96.46.179' CHECK (school_ipv4 IS NULL OR length(school_ipv4) BETWEEN 7 AND 45),
  updated_by       uuid,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.school_wifi_settings (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.school_wifi_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.school_wifi_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.school_wifi_settings TO service_role;
