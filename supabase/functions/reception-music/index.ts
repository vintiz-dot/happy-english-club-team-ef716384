/**
 * Reception TV background music. No sign-in: like reception-feed, the display
 * token IS the key. Returns what the screen's music player needs and nothing
 * else: whether music is on, its volume, the songs in reception-video/music/
 * (public URLs, title, artist, licence; tv_url / tv_bytes where the TV's lighter
 * copy in music-tv/ exists, 10 Dec 2026) and today's lesson TIMES (no class,
 * teacher or child), so the player stays quiet while a lesson runs.
 *
 * Admin > Reception > The screen reads it too, with the same token.
 * Until 20261130220000_reception_music.sql is pasted, music is on at 35 %.
 *
 * Supabase setting: verify_jwt = false (the TV has no session).
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { MUSIC_FOLDER, TV_FOLDER, lessonTimes, musicVolume, parseTrackName, tvCopyName } from "../_lib/reception-music.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function sameToken(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === "string" ? body.token.trim().toLowerCase() : "";
    if (!/^[a-f0-9]{48}$/.test(token)) return json({ error: "Display not recognised" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: settings, error: settingsErr } = await db.from("reception_settings").select("*").eq("id", true).maybeSingle();
    if (settingsErr) throw settingsErr;
    if (!settings || !sameToken(token, settings.display_token)) return json({ error: "Display not recognised" }, 401);

    const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); // Hanoi
    const [filesRes, classesRes, sessionsRes, tvRes] = await Promise.all([
      db.storage.from("reception-video").list(MUSIC_FOLDER, { limit: 500, sortBy: { column: "name", order: "asc" } }),
      db.from("classes").select("id").eq("is_active", true),
      db.from("sessions").select("class_id, start_time, end_time, status").eq("date", today).neq("status", "Canceled"),
      // the TV's lighter copies (scripts/reception-tv-songs.mjs); none readable: every song plays from its own file
      db.storage.from("reception-video").list(TV_FOLDER, { limit: 1000 }).then((r: any) => r, () => ({ data: null })),
    ]);
    if (filesRes.error) throw filesRes.error;
    if (classesRes.error) throw classesRes.error;
    if (sessionsRes.error) throw sessionsRes.error;

    const active = new Set((classesRes.data ?? []).map((c: any) => c.id));
    const base = `${url}/storage/v1/object/public/reception-video/${MUSIC_FOLDER}/`;
    const tvBase = `${url}/storage/v1/object/public/reception-video/${TV_FOLDER}/`;
    const copies = new Map<string, number | null>();
    for (const c of (tvRes?.error ? null : tvRes?.data) ?? []) if (c?.id && c.name) copies.set(c.name, c.metadata?.size ?? null);
    const tracks = (filesRes.data ?? [])
      .map((f: any) => ({ f, t: parseTrackName(f.name) }))
      .filter((x) => x.t && x.f.id) // id is null for a folder
      .map(({ f, t }) => {
        const bytes = f.metadata?.size ?? null;
        // a copy made from exactly this file (its name carries the size): the TV plays and bundles that instead
        const copy = tvCopyName(f.name, bytes);
        const tv = copy && copies.has(copy) ? { tv_url: tvBase + encodeURIComponent(copy), tv_bytes: copies.get(copy) ?? null } : {};
        return { ...t!, url: base + encodeURIComponent(f.name), bytes, ...tv };
      });

    return json({
      generated_at: new Date().toISOString(),
      today,
      enabled: settings.music_enabled !== false,
      volume: musicVolume(settings.music_volume),
      installed: "music_enabled" in settings, // false until the migration is pasted
      tracks,
      lessons: lessonTimes((sessionsRes.data ?? []).filter((s: any) => active.has(s.class_id))),
    });
  } catch (e) {
    console.error("reception-music", e);
    return json({ error: "Internal error" }, 500);
  }
});
