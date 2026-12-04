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
};

export function describeTvNow(
  row: { tv_now?: TvNow | null; tv_now_at?: string | null; last_seen_at?: string | null } | null | undefined,
  nowMs: number,
): TvNowView {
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

/** "45 s", "3 min", "2 h 5 min". */
export function shortDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
