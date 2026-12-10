/**
 * Admin > Reception > Screen, "Now on the TV": the words for what the TV
 * reported it is showing (owner, 3 Dec 2026: "the admin doesn't know what the
 * screen is showing ... sync them").
 *
 * The packaged TV app reports each scene change through reception-feed
 * (op "now") into reception_settings.tv_now / tv_now_at (migration
 * 20261203140000). Pure and imports nothing; reception-now.test.mjs holds it.
 */
export type TvNow = {
  k?: string | null;
  i?: number | null;
  n?: number | null;
  t?: (string | null)[] | null;
  kind?: string | null;
  video?: string | null;
  started?: string | null;
  build?: string | null;
  focus?: { c?: string | null; m?: string | null }[] | null;
  list?: (string | null)[][] | null;
  music?: string | null;
  // 10 Dec 2026: how long the page has run (s), its script memory (MB), and the restarts the TV made, newest first.
  up?: number | null;
  heap?: number | null;
  restarts?: TvRestart[] | null;
};

/** A restart the TV made, as the display noted it last before it (public/reception-tv/restarts.js). */
export type TvRestart = {
  at?: string | null;
  up?: number | null;
  t?: string | null;
  kind?: string | null;
  music?: string | null;
  video?: string | null;
  clip?: string | null;
  heap?: number | null;
  nb?: boolean | null;
};

export type TvRestartView = {
  atMs: number;
  afterSeconds: number | null; // how long the display had run
  scene: string;
  doing: string; // "music loading a song · video playing"
  update: boolean; // the helper was installing an update
};

export type TvNowView =
  | { state: "unavailable" } // the columns are not there yet (migration not pasted)
  // C11 lead (R14-ADMIN R2): the admin's own read of the report failed. Says nothing about the TV: the last report it
  // did read, if any, is shown as of when it was read, never turned into "the TV is off".
  | { state: "unread"; lastReadMs: number | null }
  | { state: "none"; lastSeenMs: number | null } // the TV has never reported (an older app)
  | {
      state: "live" | "stale";
      titleEn: string;
      titleVi: string;
      position: string | null; // "Scene 5 of 23"
      focus: string | null; // "Pick-up: Stars · Drop-off: Venus"
      video: { tone: "ok" | "wait" | "bad"; words: string } | null;
      onForSeconds: number | null; // since this scene began
      reportedSecondsAgo: number;
      upNext: string[];
      build: string | null;
      runningForSeconds: number | null; // since the display (re)started
      restarts: TvRestartView[];
    };

/** A report older than this means the TV is off, asleep or showing something else. */
export const STALE_AFTER_SECONDS = 3 * 60;

const VIDEO: Record<string, { tone: "ok" | "wait" | "bad"; words: string }> = {
  loading: { tone: "wait", words: "Video starting" },
  playing: { tone: "ok", words: "Video playing" },
  failed: { tone: "bad", words: "This video did not play on the TV, so it moved on" },
  stalled: { tone: "bad", words: "This video stopped part-way (too slow to load), so it moved on" },
  // A class highlight the TV could not play: its backup (still picture, cleaned sound, subtitles) took over.
  "backup:playing": { tone: "ok", words: "Video would not play, so its backup is on: still picture, sound and subtitles" },
  "backup:error": { tone: "wait", words: "Video would not play on the TV, starting its backup" },
  "backup:no-start": { tone: "wait", words: "Video did not start, starting its backup" },
  "backup:stalled": { tone: "wait", words: "Video stopped moving, starting its backup" },
  "backup:frozen": { tone: "wait", words: "Video picture froze, starting its backup" },
  "backup:picture-end": { tone: "wait", words: "This clip's picture stops part-way, carrying on with its backup" },
  "backup:known": { tone: "wait", words: "This video failed here before, starting its backup" },
  "backup:failed": { tone: "bad", words: "Neither the video nor its backup played, so it moved on" },
};

const MUSIC_WORDS: Record<string, string> = {
  loading: "music loading a song",
  playing: "music playing",
  "off for a video": "music off for a video",
  "waiting: just started": "music waiting (just started)",
  starting: "music starting",
};

/** The restarts the TV reported, newest first, in words; ones without a time are left out. */
export function describeRestarts(list: TvRestart[] | null | undefined): TvRestartView[] {
  const out: TvRestartView[] = [];
  for (const r of Array.isArray(list) ? list : []) {
    const atMs = r && r.at ? Date.parse(r.at) : NaN;
    if (Number.isNaN(atMs)) continue;
    const music = r.music ? MUSIC_WORDS[r.music] ?? (r.music.startsWith("quiet") ? "music quiet" : `music ${r.music}`) : null;
    const video = r.video ? (r.video.startsWith("backup") ? "the highlight's backup on screen" : `video ${r.video}`) : null;
    out.push({
      atMs,
      afterSeconds: typeof r.up === "number" ? r.up : null,
      // no scene yet: the page died while it was starting (app.js notes once as it starts)
      scene: r.t || (r.kind === "highlight" ? "a class highlight" : r.kind ? "a scene" : "starting up"),
      doing: [video, music].filter(Boolean).join(" · "),
      update: r.nb === true,
    });
  }
  return out;
}

export function describeTvNow(
  row: { tv_now?: TvNow | null; tv_now_at?: string | null; last_seen_at?: string | null } | null | undefined,
  nowMs: number,
  /** C11 lead (R14-ADMIN R2): the latest read failed (`failed`), and when the shown row was read. */
  read?: { failed: boolean; lastReadMs?: number | null },
): TvNowView {
  if (read?.failed) return { state: "unread", lastReadMs: read.lastReadMs ?? null };
  if (!row || !("tv_now" in row)) return { state: "unavailable" };
  const now = row.tv_now;
  const at = row.tv_now_at ? Date.parse(row.tv_now_at) : NaN;
  if (!now || !now.k || Number.isNaN(at)) {
    const seen = row.last_seen_at ? Date.parse(row.last_seen_at) : NaN;
    return { state: "none", lastSeenMs: Number.isNaN(seen) ? null : seen };
  }
  const ago = Math.max(0, Math.round((nowMs - at) / 1000));
  const started = now.started ? Date.parse(now.started) : NaN;
  const t = now.t ?? [];
  const list = Array.isArray(now.list) ? now.list : [];
  const i = typeof now.i === "number" ? now.i : -1;
  const upNext: string[] = [];
  if (i >= 0 && list.length > 1) {
    for (let j = 1; j <= Math.min(3, list.length - 1); j++) {
      const title = list[(i + j) % list.length]?.[1];
      if (title) upNext.push(title);
    }
  }
  const focus = (now.focus ?? [])
    .filter((f) => f && f.c)
    .map((f) => `${f.m === "leave" ? "Pick-up" : "Drop-off"}: ${f.c}`)
    .join(" · ");
  return {
    state: ago > STALE_AFTER_SECONDS ? "stale" : "live",
    titleEn: t[0] ?? "",
    titleVi: t[1] ?? "",
    position: i >= 0 && typeof now.n === "number" && now.n > 0 ? `Scene ${i + 1} of ${now.n}` : null,
    focus: focus || null,
    video: now.video ? VIDEO[now.video] ?? null : null,
    onForSeconds: Number.isNaN(started) ? null : Math.max(0, Math.round((nowMs - started) / 1000)),
    reportedSecondsAgo: ago,
    upNext,
    build: now.build ?? null,
    runningForSeconds: typeof now.up === "number" ? now.up + ago : null,
    restarts: describeRestarts(now.restarts),
  };
}

/**
 * C11 lead (R14-ADMIN R1): the one sentence a screen reader hears, from the state and the video's tone only, never a
 * time or a counter, so two reads in the same scene (or a second later) give the same sentence and nothing is said again.
 * The card's visible lines (the scene, "on for 12 s") sit outside any live region.
 */
export function announceTvNow(view: TvNowView | null): string {
  if (!view) return "";
  switch (view.state) {
    case "unread":
      return "Could not read the TV's report.";
    case "unavailable":
      return "The TV report is not set up yet.";
    case "none":
      return "The TV has not reported a scene yet.";
    case "stale":
      return "The TV has stopped reporting.";
    default:
      return view.video?.tone === "bad" ? "A video did not play on the TV, so it moved on." : "The TV is reporting.";
  }
}

/** "45 s", "3 min", "2 h 5 min". */
export function shortDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
