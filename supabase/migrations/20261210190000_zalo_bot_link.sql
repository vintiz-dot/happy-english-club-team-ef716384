-- The bot's link in Fix it: accept the link Zalo really gives (owner, 10 Dec 2026).
--
-- 20261210180000 took only a link starting with https://zalo.me/, which was a guess: Zalo's documents show no link
-- for a bot. The first real bot ("Bot Happy English Club", made 10 Dec 2026) shows its link in Zalo Bot Manager
-- under Thông tin > Chia sẻ > Deeplink, and it starts with https://bot.zaloplatforms.com/bots/. The box in Fix it
-- refused it. Both hosts are Zalo's own; nothing else is ever made into the parent's "Open on Zalo" button.
--
-- Safe to run twice. Changes no row: every saved link today is NULL or a zalo.me one, which stays allowed.

CREATE OR REPLACE FUNCTION public.zalo_bot__link_ok(p_link text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT p_link ~ '^https://(zalo\.me|bot\.zaloplatforms\.com)/[A-Za-z0-9/_.?=&%-]{1,200}$'
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__link_ok(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__link_ok(text) TO service_role;

ALTER TABLE public.zalo_bots DROP CONSTRAINT IF EXISTS zalo_bots_share_link_check;
ALTER TABLE public.zalo_bots ADD CONSTRAINT zalo_bots_share_link_check
  CHECK (share_link IS NULL OR share_link ~ '^https://(zalo\.me|bot\.zaloplatforms\.com)/[A-Za-z0-9/_.?=&%-]{1,200}$');

-- The name parents are told to look for and the bot's link (both typed by an admin). '' clears the link.
CREATE OR REPLACE FUNCTION public.zalo_bot_save(p_bot smallint, p_name text DEFAULT NULL, p_link text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_link text := nullif(btrim(coalesce(p_link, '')), '');
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo Bot' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_link IS NOT NULL AND NOT public.zalo_bot__link_ok(v_link) THEN
    RAISE EXCEPTION 'That is not the bot''s link. Copy the Deeplink from Zalo Bot Manager: it starts with https://bot.zaloplatforms.com/bots/'
      USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_bots SET
    display_name = CASE WHEN p_name IS NULL THEN display_name ELSE nullif(left(btrim(p_name), 80), '') END,
    share_link = CASE WHEN p_link IS NULL THEN share_link ELSE v_link END,
    updated_at = now()
  WHERE id = p_bot;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such bot' USING ERRCODE = 'P0002'; END IF;
  RETURN public.zalo_bot_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_save(smallint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_save(smallint, text, text) TO authenticated;
