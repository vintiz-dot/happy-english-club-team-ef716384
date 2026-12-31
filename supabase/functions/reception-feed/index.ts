/**
 * Reception display feed. No sign-in: the TV in reception holds the display
 * token from reception_settings, and that token IS the key. Returns only what
 * the screen shows - students' names, photos, class and points, the centre's
 * own figures, admin content and APPROVED feedback the sender agreed to show.
 * Never contact details, families, money or anything about one child beyond
 * what the board already shows in class.
 *
 * Lesson highlights (optional, only while Admin > Reception > Screen has
 * "Lesson highlights at pick-up" on): each of today's lessons may carry
 * recap / cards / numbers / stars / last, built by _lib/reception-lesson-cards.ts.
 * Names, photos, the approved quote, its translation and tag: never an id,
 * `why`, a score or an award's notes. Redeploy this function when that lib changes.
 *
 * Supabase setting: verify_jwt = false (the TV has no session).
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import QRCode from "npm:qrcode@1.5.4";
import { fileStoreEnvFromDeno, signedReadUrls } from "../_lib/file-store.ts";
import { highlightLinksForToday } from "../_lib/reception-highlight-links.ts";
import { backupPaths, tvBackup } from "../_lib/reception-highlight-backup.ts";
import { lessonFieldsForToday, type LessonFields, type SessionRow } from "../_lib/reception-lesson-cards.ts";
import { homeworkThisMonth } from "../_lib/reception-homework.ts";
import { AFTER_MINUTES, LEAD_MINUTES, nextDates, screenHours } from "../_lib/reception-hours.ts";
import { topSpeakers, weekStart, type SpeakPlay } from "../_lib/reception-speakers.ts";
import { cleanCode } from "../_lib/tv-permission.ts";
import { pushFirebaseLive } from "../_lib/firebase-rtdb.ts";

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

/**
 * The TV's "now" report, kept to known fields and short strings: it is shown
 * to admins and handed back to the preview, so nothing else may ride along.
 */
function cleanNow(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const s = (v: unknown, n = 120) => (typeof v === "string" ? v.slice(0, n) : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
  const pair = (v: unknown) => (Array.isArray(v) ? [s(v[0]), s(v[1])] : [null, null]);
  return {
    k: s(r.k, 200),
    i: num(r.i),
    n: num(r.n),
    t: pair(r.t),
    kind: s(r.kind, 20),
    video: s(r.video, 20),
    started: s(r.started, 40),
    build: s(r.build, 40),
    // What the background music is doing, and whether the black keep-awake clip is moving (8 Dec 2026).
    music: s(r.music, 40),
    awake: s(r.awake, 20),
    // A clip's clock and decoded frames, or why it went to its backup (10 Dec 2026).
    clip: s(r.clip, 40),
    // How the screens move: "frames 30 fps", or "css (slow 9 fps)" when the TV fell back (frames.js, 10 Dec 2026).
    fx: s(r.fx, 40),
    focus: Array.isArray(r.focus)
      ? r.focus.slice(0, 6).map((f) => ({ c: s((f as Record<string, unknown>)?.c, 80), m: s((f as Record<string, unknown>)?.m, 10) }))
      : [],
    list: Array.isArray(r.list) ? r.list.slice(0, 100).map((x) => (Array.isArray(x) ? [s(x[0], 200), s(x[1])] : [null, null])) : [],
    // How long the page has run (s), its script memory (MB), and the restarts the TV made with what the display was
    // doing at the time, newest first (public/reception-tv/restarts.js; 10 Dec 2026).
    up: num(r.up),
    heap: num(r.heap),
    restarts: Array.isArray(r.restarts) ? r.restarts.slice(0, 5).map(cleanRestart).filter((x) => x.at) : [],
  };
}
function cleanRestart(v: unknown) {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const s = (w: unknown, n: number) => (typeof w === "string" ? w.slice(0, n) : null);
  const num = (w: unknown) => (typeof w === "number" && Number.isFinite(w) ? Math.round(w) : null);
  return { at: s(x.at, 40), up: num(x.up), t: s(x.t, 120), kind: s(x.kind, 20), music: s(x.music, 40), video: s(x.video, 20),
    clip: s(x.clip, 40), heap: num(x.heap), nb: x.nb === true };
}

/** Today and this month in Hanoi (UTC+7, no daylight saving). */
function hanoiToday(now = new Date()) {
  const d = new Date(now.getTime() + 7 * 3600 * 1000);
  const today = d.toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return { today, month, prevMonth: prev, monthStart: `${month}-01`, nextMonthStart: next };
}

function sameToken(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function qr(url: string | null) {
  if (!url) return null;
  try {
    const svg: string = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1b3a", light: "#ffffff" } });
    return { url, svg };
  } catch {
    return { url, svg: null };
  }
}

// What the website (hanoienglish.com) says about each programme, used when a
// class in HEC has no description of its own. Matched on the class name.
const PROGRAMME_NOTES: Record<string, { en: string; vi: string }> = {
  mars: { en: "National Geographic Look Starter: first steps in real English.", vi: "Nat Geo Look Starter: những bước đầu với tiếng Anh thật." },
  venus: { en: "National Geographic Look 1: reading, speaking and curiosity.", vi: "Nat Geo Look 1: đọc, nói và khám phá." },
  neptune: { en: "National Geographic Look 2: confident readers and speakers.", vi: "Nat Geo Look 2: tự tin đọc và nói." },
  jupiter: { en: "Reach Higher ELA for Grades 3-4: US Common Core reading and writing.", vi: "Reach Higher ELA lớp 3-4: đọc và viết theo chuẩn Common Core Hoa Kỳ." },
  sky: { en: "Oxford Discover ELA for Grades 5-6: thinking, reading and writing.", vi: "Oxford Discover ELA lớp 5-6: tư duy, đọc và viết." },
  sanrio: { en: "Grammar and Writing for Grade 6.", vi: "Ngữ pháp và Viết cho lớp 6." },
  mercury: { en: "Cambridge Maths taught in English.", vi: "Toán Cambridge bằng tiếng Anh." },
  sun: { en: "IELTS: a Cambridge and British Council blend.", vi: "IELTS: kết hợp Cambridge và British Council." },
};
const noteFor = (name: string) => {
  const key = Object.keys(PROGRAMME_NOTES).find((k) => name.toLowerCase().includes(k));
  return key ? PROGRAMME_NOTES[key] : null;
};

// ---------------------------------------------------------------- lesson highlights (WP3)
// Reads what _lib/reception-lesson-cards.ts needs. Every query tolerates a missing table (the migration
// 20261201180000 is pasted by the owner): the answer is then simply no cards. The select lists name their
// columns: `why` (staff-only) and an award's `notes` are never read.
const rowsOf = (r: any): any[] => (r && !r.error ? r.data ?? [] : []);

async function loadLessonFields(db: any, today: string, todayRows: any[], roster: Map<string, Set<string>>,
  kids: Map<string, { id: string; name: string; photo: string | null }>): Promise<Map<string, LessonFields>> {
  const sessions: SessionRow[] = todayRows.map((r) => ({ id: r.id, class_id: r.class_id, date: today, start_time: String(r.start_time) }));
  const ids = sessions.map((s) => s.id);
  const classIds = [...new Set(sessions.map((s) => s.class_id))];
  const [cardsRes, runsRes, plansRes, pointsRes] = await Promise.all([
    db.from("lesson_highlight_cards")
      .select("session_id, class_id, student_id, quote_en, quote_vi, tag, tag_word, status, show_until")
      .eq("status", "approved").gte("show_until", today).in("class_id", classIds)
      .order("show_until", { ascending: false }).limit(500), // newest first, so a cut never drops today's cards
    db.from("lesson_highlight_runs").select("session_id, status, stats").in("session_id", ids),
    db.from("session_lesson_plans")
      .select("session_id, position, lesson:curriculum_lessons(lesson, unit_from, unit_to, vocabulary, words_in_context, grammar, big_question)")
      .in("session_id", ids),
    // every row of the lesson, deductions included: a child is listed only when the net is above 0
    db.from("point_transactions").select("session_id, student_id, points, type").in("session_id", ids).limit(2000),
  ]);
  const cards = rowsOf(cardsRes);
  const points = rowsOf(pointsRes);
  const known = new Set(ids);
  const otherIds = [...new Set(cards.map((c) => c.session_id).filter((id: string) => !known.has(id)))];
  let otherSessions: SessionRow[] = [];
  if (otherIds.length) {
    otherSessions = rowsOf(await db.from("sessions").select("id, class_id, date, start_time").in("id", otherIds))
      .map((r) => ({ id: r.id, class_id: r.class_id, date: r.date, start_time: String(r.start_time) }));
  }
  // Families who said no, asked of the database again; if that cannot be read, no child is shown.
  const children = [...new Set([...cards.map((c) => c.student_id), ...points.map((p) => p.student_id)])];
  let optedOut: Set<string> | null = new Set();
  if (children.length) {
    const r: any = await db.from("students").select("id, reception_video_opt_out").in("id", children);
    if (r.error) optedOut = null;
    else for (const k of r.data ?? []) if (k.reception_video_opt_out) optedOut.add(k.id);
  }
  return lessonFieldsForToday({
    today, sessions, roster, kids, optedOut, cards, otherSessions,
    runs: rowsOf(runsRes), plans: rowsOf(plansRes), points,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === "string" ? body.token.trim().toLowerCase() : "";
    if (!/^[a-f0-9]{48}$/.test(token)) return json({ error: "Display not recognised" }, 401);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: settings, error: settingsErr } = await db.from("reception_settings").select("*").eq("id", true).maybeSingle();
    if (settingsErr) throw settingsErr;
    if (!settings || !sameToken(token, settings.display_token)) return json({ error: "Display not recognised" }, 401);

    // The helper on the centre's computer asks for a power command from
    // Admin > Reception every 20 s ("command") and reports what it did
    // ("ack"). Both are cheap: nothing below runs for them. Until migration
    // 20261121090000 is pasted the columns are absent and there is never a command.
    if (body?.op === "command") {
      // "Last seen" needs minutes, not seconds: written at most once a minute. The ESP32 and the PC helper
      // both ask every 20 s, and a write on every ask was half of all requests to the database (Supabase quota, 7 Dec 2026).
      const seen = settings.helper_seen_at ? Date.parse(settings.helper_seen_at) : 0;
      if (!seen || Date.now() - seen >= 60 * 1000) {
        await db.from("reception_settings").update({ helper_seen_at: new Date().toISOString() }).eq("id", true).then(() => {}, () => {});
      }
      const at = settings.tv_command_at ? Date.parse(settings.tv_command_at) : 0;
      const done = settings.tv_command_done_at ? Date.parse(settings.tv_command_done_at) : 0;
      const waiting = settings.tv_command && at > done && Date.now() - at < 15 * 60 * 1000;
      return json({ command: waiting ? settings.tv_command : null, at: waiting ? settings.tv_command_at : null });
    }
    if (body?.op === "ack") {
      const result = typeof body.result === "string" ? body.result.slice(0, 300) : null;
      if (typeof body.at === "string" && body.at === settings.tv_command_at) {
        await db.from("reception_settings")
          .update({ tv_command_done_at: new Date().toISOString(), tv_command_result: result })
          .eq("id", true).eq("tv_command_at", body.at);
      }
      return json({ ok: true });
    }

    // The TV's permission to run the display (LG Developer Mode, 50 hours a renewal; owner, 11 Dec 2026). The
    // laptop's helper hands in the TV's session code whenever it reads it, and says when it has just renewed the
    // permission itself; reception-tv-permission renews with that code twice a day, so the laptop no longer has
    // to be on the TV's Wi-Fi every other day. The code goes into a table only the server reads, and is never
    // sent back. Until migration 20261211210000 is in, the writes fail quietly and the helper carries on as before.
    if (body?.op === "permission") {
      const code = cleanCode(body.code);
      if (!code) return json({ ok: false });
      const at = new Date().toISOString();
      const before = await db.from("reception_tv_permission_code").select("code").eq("id", true).maybeSingle();
      const kept = await db.from("reception_tv_permission_code").upsert({ id: true, code, updated_at: at });
      if (kept.error) return json({ ok: false });
      const row: Record<string, unknown> = { id: true, code_at: at };
      // A different code is a new session (Developer Mode was set up again): what LG said to the old one is over.
      if (before.data?.code !== code) Object.assign(row, { error: null, refused: false });
      // The laptop renewed with it just now, so LG knows the code. What the server's own last try said (error)
      // stays until the server's next try: it must stay visible if the server cannot reach LG.
      if (body.renewed === true) Object.assign(row, { renewed_at: at, renewed_by: "laptop", refused: false });
      await db.from("reception_tv_permission").upsert(row).then(() => {}, () => {});
      return json({ ok: true });
    }

    // What the screen is showing now (owner, 3 Dec 2026). The packaged TV app
    // reports each scene ("now"); Admin > Reception > Screen and its preview
    // read it back ("now-get"). Until migration 20261203140000 is pasted the
    // columns are absent: the write fails quietly and "now-get" answers null.
    if (body?.op === "now") {
      if (body?.screen !== "tv") return json({ ok: false });
      const now = cleanNow(body.now);
      const at = new Date().toISOString();
      await db.from("reception_settings").update({ tv_now: now, tv_now_at: at, last_seen_at: at }).eq("id", true)
        .then(({ error }) => {
          if (error) return db.from("reception_settings").update({ last_seen_at: at }).eq("id", true);
        }, () => {});
      void pushFirebaseLive("hec_live/reception/tv_now", {
        tv_now: now,
        tv_now_at: at,
        last_seen_at: at,
      });
      return json({ ok: true });
    }
    if (body?.op === "now-get") {
      return json({ now: settings.tv_now ?? null, at: settings.tv_now_at ?? null, seen: settings.last_seen_at ?? null, server: new Date().toISOString() });
    }

    // When the TV is on (owner, 5 Dec 2026): from the timetable, 20 minutes before
    // each lesson to 20 after it, for today and the next 7 days. The ESP32 and
    // the PC helper ask every few minutes, so a moved or new lesson reaches the
    // TV by itself. Cheap: one read of sessions, times only (no class or child names).
    if (body?.op === "hours") {
      const days = nextDates(hanoiToday().today, 8);
      const { data, error } = await db.from("sessions").select("date, start_time, end_time, status")
        .gte("date", days[0]).lte("date", days[days.length - 1]).neq("status", "Canceled").limit(2000);
      if (error) throw error;
      return json({ days: screenHours(data ?? [], days), lead: LEAD_MINUTES, after: AFTER_MINUTES, server: new Date().toISOString() });
    }

    const t = hanoiToday();

    const [classesRes, enrollRes, pointsRes, leadersRes, itemsRes, feedbackRes, hwRes, attTotalRes, attPresentRes, engineRes, todayRes, highlightsRes, monthSessionsRes] = await Promise.all([
      db.from("classes").select("id, name, curriculum, age_range, description, max_students").eq("is_active", true).order("name"),
      db.from("enrollments").select("student_id, class_id, start_date, end_date, allowed_days, students!inner(id, full_name, avatar_url, is_active, family_id)")
        .lte("start_date", t.today).or(`end_date.is.null,end_date.gte.${t.today}`).limit(5000),
      db.from("student_points").select("student_id, class_id, total_points, homework_points, participation_points").eq("month", t.month).limit(5000),
      db.from("monthly_leaders").select("student_id, class_id, total_points").eq("month", t.prevMonth).limit(500),
      db.from("reception_items").select("id, kind, title_en, title_vi, body_en, body_vi, stat_value, image_url, student_id, starts_on, ends_on, sort_order, images, video_source, video_url, youtube_id, play_seconds, sound")
        .eq("is_active", true).or(`ends_on.is.null,ends_on.gte.${t.today}`)
        .order("sort_order").order("created_at", { ascending: false }).limit(200),
      db.from("reception_feedback").select("name, relation, rating, message, approved_at").eq("may_show", true)
        .not("approved_at", "is", null).order("approved_at", { ascending: false }).limit(12),
      db.from("homework_submissions").select("id", { count: "exact", head: true })
        .gte("submitted_at", `${t.monthStart}T00:00:00+07:00`).lt("submitted_at", `${t.nextMonthStart}T00:00:00+07:00`),
      db.from("attendance").select("id, sessions!inner(date)", { count: "exact", head: true })
        .gte("sessions.date", t.monthStart).lte("sessions.date", t.today),
      db.from("attendance").select("id, sessions!inner(date)", { count: "exact", head: true })
        .eq("status", "Present").gte("sessions.date", t.monthStart).lte("sessions.date", t.today),
      // The class boards' own calculation (20261117120000): ranks with ties,
      // and last month's champions from the ledger. Until that migration is
      // pasted this errors and the screen keeps the reckoning below.
      // Every child, not a top list (owner, 17 Nov 2026: "show every student
      // in the reception tv").
      db.rpc("leaderboard_tv_feed", { p_top: 1000 }),
      // Today's lessons: the screen puts a class first around its start and end (focus.js).
      db.from("sessions").select("id, class_id, start_time, end_time, status").eq("date", t.today).neq("status", "Canceled").order("start_time"),
      // Teachers' class highlights an admin approved (20261129090000). Until
      // that migration is pasted this errors and the screen simply has none.
      db.from("class_highlights").select("*").eq("status", "approved").or(`show_until.is.null,show_until.gte.${t.today}`)
        .order("approved_at", { ascending: false }).limit(60),
      // This month's lessons so far: homework counts one per lesson per enrolled child (owner, 9 Dec 2026).
      db.from("sessions").select("class_id").gte("date", t.monthStart).lte("date", t.today).neq("status", "Canceled").limit(5000),
    ]);
    for (const r of [classesRes, enrollRes, pointsRes, itemsRes]) if (r.error) throw r.error;

    const classes = classesRes.data ?? [];
    const classById = new Map<string, any>(classes.map((c: any) => [c.id, c]));

    // Who is in which class today (active students in active classes).
    type Kid = { id: string; name: string; photo: string | null };
    const rawKids = new Map<string, { id: string; name: string; rawPhoto: string | null }>();
    const roster = new Map<string, Set<string>>(); // class -> students
    for (const e of enrollRes.data ?? []) {
      const s: any = e.students;
      if (!s?.is_active || !classById.has(e.class_id)) continue;
      rawKids.set(s.id, { id: s.id, name: s.full_name, rawPhoto: s.avatar_url ?? null });
      if (!roster.has(e.class_id)) roster.set(e.class_id, new Set());
      roster.get(e.class_id)!.add(s.id);
    }

    // Honor each child's "Hide my photo" & display_mode setting across every Reception TV scene
    // (leaderboard, class boards, champions, top speakers, featured student items).
    const gameProfileById = new Map<string, { display_mode?: string | null; hide_photo_on_class_screen?: boolean | null }>();
    let maskAllRealPhotos = false;
    if (rawKids.size > 0) {
      const gpRes: any = await db.from("student_game_profiles")
        .select("student_id, display_mode, hide_photo_on_class_screen")
        .in("student_id", [...rawKids.keys()])
        .then((r: any) => r, () => ({ data: null, error: { code: "NETWORK" } }));
      if (gpRes?.error) {
        const code = String(gpRes.error.code ?? "");
        if (code !== "PGRST205" && code !== "42P01") maskAllRealPhotos = true;
      } else {
        for (const gp of gpRes?.data ?? []) {
          if (gp?.student_id) gameProfileById.set(gp.student_id, gp);
        }
      }
    }
    const receptionPhotoOf = (studentId: string, rawUrl: string | null): string | null => {
      const trimmed = (rawUrl ?? "").trim();
      if (!trimmed) return null;
      if (
        trimmed === "hec-initials" ||
        trimmed.startsWith("hec-custom-avatar:") ||
        trimmed.startsWith("hec-avatar:") ||
        trimmed.startsWith("/src/assets/avatars/avatar-") ||
        /\/assets\/avatars\/avatar-\d+/i.test(trimmed)
      ) {
        return null;
      }
      if (maskAllRealPhotos) return null;
      const gp = gameProfileById.get(studentId);
      if (
        gp?.hide_photo_on_class_screen === true ||
        gp?.display_mode === "initials" ||
        gp?.display_mode === "custom" ||
        gp?.display_mode === "preset"
      ) {
        return null;
      }
      return trimmed;
    };
    const kids = new Map<string, Kid>();
    for (const [id, rk] of rawKids.entries()) {
      kids.set(id, { id, name: rk.name, photo: receptionPhotoOf(id, rk.rawPhoto) });
    }

    // This month's points, per class and across the centre.
    const overall = new Map<string, number>();
    const perClass = new Map<string, { id: string; points: number }[]>();
    let pointsMonth = 0;
    for (const p of pointsRes.data ?? []) {
      if (!roster.get(p.class_id)?.has(p.student_id)) continue;
      const pts = Number(p.total_points ?? (p.homework_points ?? 0) + (p.participation_points ?? 0)) || 0;
      pointsMonth += Math.max(0, pts);
      overall.set(p.student_id, (overall.get(p.student_id) ?? 0) + pts);
      if (!perClass.has(p.class_id)) perClass.set(p.class_id, []);
      perClass.get(p.class_id)!.push({ id: p.student_id, points: pts });
    }
    const person = (id: string, points: number, classId?: string) => {
      const k = kids.get(id)!;
      return { name: k.name, photo: k.photo, points, class_name: classId ? classById.get(classId)?.name ?? null : null };
    };
    const classesOf = (id: string) =>
      classes.filter((c) => roster.get(c.id)?.has(id)).map((c) => c.name).join(" · ");

    const engine: any = engineRes && !engineRes.error ? engineRes.data : null;

    // Children on today's register with no points yet are on every list too:
    // no rank, after everyone ranked, by name (no points, no rank).
    const noPoints = (ids: Iterable<string>, ranked: Set<string>) =>
      [...new Set(ids)].filter((id) => kids.has(id) && !ranked.has(id))
        .sort((a, b) => kids.get(a)!.name.localeCompare(kids.get(b)!.name));

    const centreRanked = [...overall.entries()]
      .filter(([id, pts]) => kids.has(id) && pts > 0)
      .sort((a, b) => b[1] - a[1] || kids.get(a[0])!.name.localeCompare(kids.get(b[0])!.name));
    let top: Array<{ rank: number | null; name: string; photo: string | null; points: number; class_name: string | null }> = [
      ...centreRanked.map(([id, pts], i) => ({ rank: i + 1, ...person(id, pts), class_name: classesOf(id) })),
      ...noPoints(kids.keys(), new Set(centreRanked.map(([id]) => id)))
        .map((id) => ({ rank: null, ...person(id, 0), class_name: classesOf(id) })),
    ];

    let classBoards = classes
      .map((c) => {
        const ranked = (perClass.get(c.id) ?? []).filter((r) => r.points > 0 && kids.has(r.id))
          .sort((a, b) => b.points - a.points || kids.get(a.id)!.name.localeCompare(kids.get(b.id)!.name));
        const rows: Array<{ rank: number | null; name: string; photo: string | null; points: number; class_name: string | null }> = [
          ...ranked.map((r, i) => ({ rank: i + 1, ...person(r.id, r.points) })),
          ...noPoints(roster.get(c.id) ?? [], new Set(ranked.map((r) => r.id))).map((id) => ({ rank: null, ...person(id, 0) })),
        ];
        // `top` stays the class's top five, as the installed TV app reads it;
        // `everyone` is every child, for the app that lists them all.
        return { class_name: c.name, curriculum: c.curriculum, students: roster.get(c.id)?.size ?? 0,
          top: rows.filter((r) => r.rank != null).slice(0, 5), everyone: rows };
      })
      .filter((b) => b.everyone.length > 0);

    // Last month's champions (archived when the month closed).
    let champions = (leadersRes.data ?? [])
      .filter((l) => kids.has(l.student_id) && classById.has(l.class_id))
      .map((l) => ({ ...person(l.student_id, l.total_points, l.class_id) }))
      .sort((a, b) => (a.class_name ?? "").localeCompare(b.class_name ?? ""));

    if (engine) {
      // Same shape as above, from the one calculation. Only children on
      // today's register are shown (a champion who has left is not).
      const centreRows = (engine.centre ?? []).filter((r: any) => kids.has(r.student_id));
      top = [
        ...centreRows.map((r: any) => ({ rank: r.rank, ...person(r.student_id, Number(r.points)), class_name: classesOf(r.student_id) })),
        ...noPoints(kids.keys(), new Set<string>(centreRows.map((r: any) => r.student_id)))
          .map((id) => ({ rank: null, ...person(id, 0), class_name: classesOf(id) })),
      ];
      const rowsOf = new Map<string, any[]>((engine.classes ?? []).map((c: any) => [c.class_id, c.rows ?? []]));
      classBoards = classes
        .map((c) => {
          const ranked = (rowsOf.get(c.id) ?? []).filter((r: any) => kids.has(r.student_id));
          const rows = [
            ...ranked.map((r: any) => ({ rank: r.rank, ...person(r.student_id, Number(r.points)) })),
            ...noPoints(roster.get(c.id) ?? [], new Set<string>(ranked.map((r: any) => r.student_id)))
              .map((id) => ({ rank: null, ...person(id, 0) })),
          ];
          return { class_name: c.name, curriculum: c.curriculum, students: roster.get(c.id)?.size ?? 0,
            top: rows.filter((r) => r.rank != null).slice(0, 5), everyone: rows };
        })
        .filter((b) => b.everyone.length > 0);
      champions = (engine.champions ?? [])
        .filter((w: any) => kids.has(w.student_id) && classById.has(w.class_id))
        .map((w: any) => ({ ...person(w.student_id, Number(w.points), w.class_id) }))
        .sort((a: any, b: any) => (a.class_name ?? "").localeCompare(b.class_name ?? ""));
    }

    const courses = classes.map((c) => {
      const note = noteFor(c.name);
      return {
        name: c.name,
        curriculum: c.curriculum,
        age_range: c.age_range,
        description_en: c.description || note?.en || null,
        description_vi: note?.vi || null,
        seats_taken: roster.get(c.id)?.size ?? 0,
        seats_max: c.max_students ?? 12,
      };
    });

    // Dates: an item shows from starts_on to ends_on. An EVENT's starts_on is
    // the day it happens, so it shows ahead of that day and drops off once the
    // day (or its ends_on) has passed.
    const showing = (i: any) =>
      i.kind === "event"
        ? (i.ends_on ?? i.starts_on ?? t.today) >= t.today
        : !i.starts_on || i.starts_on <= t.today;
    const shown = (itemsRes.data ?? []).filter(showing);
    // YouTube cannot play inside the TV app (its 2016 browser): those go to
    // the helper, which plays them in the TV's YouTube app between loops.
    const youtube = shown
      .filter((i) => i.kind === "video" && i.video_source === "youtube" && i.youtube_id)
      .map((i) => ({ id: i.id, title: i.title_en, youtube_id: i.youtube_id, play_seconds: i.play_seconds, sound: i.sound }));
    const items = shown
      .filter((i) => !(i.kind === "video" && i.video_source === "youtube"))
      .map((i) => {
        const k = i.student_id ? kids.get(i.student_id) : null;
        return { ...i, student_id: undefined, youtube_id: undefined, student: k ? { name: k.name, photo: k.photo } : null };
      });

    const attTotal = attTotalRes.count ?? 0;
    const stats = {
      students: kids.size,
      classes: classes.length,
      points_this_month: pointsMonth,
      homework_this_month: homeworkThisMonth(monthSessionsRes && !monthSessionsRes.error ? monthSessionsRes.data ?? [] : [], roster, hwRes.count ?? 0),
      attendance_rate: attTotal > 0 ? Math.round(((attPresentRes.count ?? 0) / attTotal) * 100) : null,
      max_class_size: 12,
      review_score: "5.0",
      review_count: 47,
    };

    const todayRows: any[] = (todayRes && !todayRes.error ? todayRes.data ?? [] : []).filter((s: any) => classById.has(s.class_id));

    // A clip is shown only while every child in it is on today's register and
    // no family of theirs said no to reception videos; links last 12 hours
    // (the TV reloads every 6 and refreshes every 3 minutes).
    let highlights: any[] = [];
    const hlRows: any[] = highlightsRes && !highlightsRes.error ? highlightsRes.data ?? [] : [];
    if (hlRows.length) {
      const tagged = [...new Set(hlRows.flatMap((h) => h.student_ids ?? []))];
      const optedOut = new Set<string>();
      if (tagged.length) {
        const { data: oo, error: ooErr } = await db.from("students").select("id, reception_video_opt_out").in("id", tagged);
        if (ooErr) tagged.forEach((id) => optedOut.add(id)); // cannot tell: show none of them
        else for (const r of oo ?? []) if ((r as any).reception_video_opt_out) optedOut.add((r as any).id);
      }
      const sessionDates = new Map<string, string>();
      const sids = [...new Set(hlRows.map((h) => h.session_id).filter(Boolean))];
      if (sids.length) {
        const { data: ss } = await db.from("sessions").select("id, date").in("id", sids);
        for (const r of ss ?? []) sessionDates.set((r as any).id, (r as any).date);
      }
      const ok = hlRows.filter((h) => classById.has(h.class_id) && h.storage_path
        && (h.student_ids ?? []).every((id: string) => !optedOut.has(id) && kids.has(id)));
      // Each clip is read from wherever it is stored: R2 (a file_objects row) or Supabase Storage.
      let linked: Record<string, string> = {};
      if (ok.length) {
        // The backup's still and sound (highlight_backup.py on the lesson monitor server) are signed with the clip.
        const paths = ok.flatMap((h) => [h.storage_path, ...backupPaths(h)]);
        try { linked = await signedReadUrls(db as any, fileStoreEnvFromDeno(), "class-highlights", paths, 12 * 3600); }
        catch (e) { console.warn("reception-feed: highlight links failed", e instanceof Error ? e.message : e); }
      }
      const urlOf = new Map<string, string>(Object.entries(linked));
      highlights = ok.filter((h) => urlOf.has(h.storage_path)).map((h) => ({
        class_id: h.class_id, student_ids: h.student_ids ?? [],
        id: h.id, class_name: classById.get(h.class_id).name, title: h.title ?? null,
        caption_vi: h.caption_vi ?? null, caption_en: h.caption_en ?? null,
        duration_seconds: h.duration_seconds ?? null, lesson_date: h.session_id ? sessionDates.get(h.session_id) ?? null : null,
        video_url: urlOf.get(h.storage_path),
        backup: tvBackup(h, urlOf),
      }));
    }

    // Each of today's lessons carries the clips that go with it: its own, the
    // other classes of the children coming, their brothers' and sisters'
    // (_lib/reception-highlight-links.ts). Only clip ids reach the TV.
    const links = highlightLinksForToday({
      classIds: todayRows.map((r) => r.class_id),
      enrollments: (enrollRes.data ?? []).filter((e: any) => kids.has(e.student_id) && classById.has(e.class_id))
        .map((e: any) => ({ student_id: e.student_id, class_id: e.class_id, allowed_days: e.allowed_days ?? null })),
      familyOf: new Map((enrollRes.data ?? []).filter((e: any) => kids.has(e.student_id))
        .map((e: any) => [e.student_id, (e.students as any)?.family_id ?? null] as [string, string | null])),
      highlights,
      weekday: new Date(`${t.today}T00:00:00Z`).getUTCDay(),
    });
    // Lesson highlights at pick-up (docs/LESSON_HIGHLIGHTS_BUILD.md, WP3): only while an admin switched the
    // section on in Admin > Reception > Screen; every field is optional, so an older TV ignores it.
    let lessonFields = new Map<string, LessonFields>();
    if (settings.sections?.lesson_highlights === true && todayRows.length) {
      try {
        lessonFields = await loadLessonFields(db, t.today, todayRows, roster, kids);
      } catch (e) {
        console.warn("reception-feed: lesson highlights failed", e instanceof Error ? e.message : e);
      }
    }
    const todaySessions = todayRows.map((r: any) => ({
      class_name: classById.get(r.class_id).name, start: String(r.start_time).slice(0, 5), end: String(r.end_time).slice(0, 5),
      highlight_ids: links.get(r.class_id) ?? [],
      // the session's own id never leaves: only the fields built from it
      ...(lessonFields.get(r.id) ?? {}),
    }));
    // class and children stay on the server
    highlights = highlights.map(({ class_id: _c, student_ids: _s, ...h }) => h);

    const [feedbackQr, zaloQr, googleQr] = await Promise.all([qr(settings.feedback_url), qr(settings.zalo_url), qr(settings.google_review_url)]);

    // Speaking games (20261211100000): each class's top speaker this week, the child who said the most right
    // answers out loud. Names and photos of children on today's register only; an error (the table not there
    // yet) leaves the screen without that scene.
    const speakFrom = weekStart(t.today);
    const speakRes: any = await db.from("speak_plays").select("student_id, class_id, rights, day").gte("day", speakFrom).limit(5000)
      .then((r: any) => r, () => ({ data: null, error: true }));
    const speakers = speakRes?.error ? [] : topSpeakers((speakRes?.data ?? []) as SpeakPlay[], classes,
      (id) => kids.get(id), (classId, id) => !!roster.get(classId)?.has(id), speakFrom);

    // The TV checks in on every refresh; the dashboard shows when it last did.
    // Only the packaged app says screen: "tv", so the admin preview does not count.
    if (body?.screen === "tv") {
      await db.from("reception_settings").update({ last_seen_at: new Date().toISOString() }).eq("id", true);
    }

    return json({
      generated_at: new Date().toISOString(),
      today: t.today,
      month: t.month,
      champions_month: t.prevMonth,
      settings: { scene_seconds: settings.scene_seconds, sections: settings.sections, youtube_every_minutes: settings.youtube_every_minutes ?? 10 },
      stats,
      // `leaderboard` stays the top ten, as the installed TV app reads it;
      // `everyone` is every child on today's register.
      leaderboard: top.filter((r) => r.rank != null).slice(0, 10),
      everyone: top,
      class_boards: classBoards,
      top_speakers: speakers,
      champions,
      courses,
      items,
      youtube,
      today_sessions: todaySessions,
      highlights,
      feedback: (feedbackRes.data ?? []).map((f) => ({ name: f.name, relation: f.relation, rating: f.rating, message: f.message })),
      qr: { feedback: feedbackQr, zalo: zaloQr, google: googleQr },
    });
  } catch (e) {
    console.error("reception-feed", e);
    return json({ error: "Internal error" }, 500);
  }
});
