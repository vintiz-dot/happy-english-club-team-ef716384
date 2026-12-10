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
