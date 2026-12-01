// How long each leg of a chunk's upload takes (owner, 1 Dec 2026). Pure: imports nothing.
//
// Every chunk goes register -> upload -> read-back -> hash -> confirm (uploader.ts). A good
// day takes 5-9 s a chunk; bad evenings took 90 s to 50 minutes, and nothing said which leg
// was slow. The uploader feeds each leg's duration and each failed try in here; the summary
// rides on UploadProgress.stats (one line on the recorder screen, uploadStatsLine) and is
// saved in class_recordings.client_info.upload_stats.
//
// Percentiles are nearest-rank over the most recent `keep` samples of a leg (default 500,
// a 90-minute lesson is about 360 chunks); `n`, `max` and `errors` cover the whole recording.

export type UploadStep = "register" | "upload" | "readback" | "hash" | "confirm";
export const UPLOAD_STEPS: readonly UploadStep[] = ["register", "upload", "readback", "hash", "confirm"];

export interface Spread { n: number; p50: number | null; p95: number | null; max: number | null }
export interface StepStats extends Spread { errors: number; lastError: string | null }

export interface UploadStats {
  /** Per leg: successful tries timed in ms, failed tries counted with the last message. */
  steps: Record<UploadStep, StepStats>;
  /** Registered -> confirmed per chunk, in ms (waiting for a lane and retries included). */
  chunk: Spread;
  /** Failed tries over every leg. */
  retries: number;
  /** Chunks confirmed per minute over the last 5 minutes; null until 30 s have been watched. */
  confirmedPerMin: number | null;
  /** Now minus the oldest chunk not yet on the server (0 = nothing waiting). */
  lagMs: number | null;
  /** Upload lanes per track right now (1 to 3). */
  lanes?: Record<string, number>;
  /** When this summary was made (the uploader's clock, epoch ms). */
  at: number;
}

const ERROR_CHARS = 200;
const MIN = 60_000;

/** Nearest-rank percentile of an ASCENDING list (p in 0..100), or null when empty. */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return sorted[rank - 1];
}

/** n, p50, p95 and max of some samples (ms, rounded). `n` and `max` may cover more than the samples kept. */
export function spread(samples: readonly number[], n = samples.length, max: number | null = null): Spread {
  const s = [...samples].sort((a, b) => a - b);
  const r = (v: number | null) => (v === null ? null : Math.round(v));
  const top = max ?? (s.length ? s[s.length - 1] : null);
  return { n, p50: r(percentile(s, 50)), p95: r(percentile(s, 95)), max: r(top) };
}

interface Series { kept: number[]; n: number; max: number | null; errors: number; lastError: string | null }
const series = (): Series => ({ kept: [], n: 0, max: null, errors: 0, lastError: null });

export class UploadStatsCollector {
  private legs: Record<UploadStep, Series> = { register: series(), upload: series(), readback: series(), hash: series(), confirm: series() };
  private chunks: Series = series();
  private confirms: number[] = [];
  private firstAt: number | null = null;
  private readonly keep: number;
  private readonly windowMs: number;
  /** Goes up with every change, so a caller can tell whether anything is new since it last saved. */
  version = 0;

  constructor(o: { keep?: number; windowMs?: number } = {}) {
    this.keep = Math.max(1, o.keep ?? 500);
    this.windowMs = Math.max(MIN, o.windowMs ?? 5 * MIN);
  }

  private seen(at: number) { if (this.firstAt === null || at < this.firstAt) this.firstAt = at; this.version++; }
  private push(s: Series, v: number) {
    s.kept.push(v);
    if (s.kept.length > this.keep) s.kept.shift();
    s.n++;
    s.max = s.max === null ? v : Math.max(s.max, v);
  }

  /** A leg that worked, and how long it took (ms). `at` is the clock time it ended. */
  sample(step: UploadStep, ms: number, at: number) {
    if (!Number.isFinite(ms)) return;
    this.push(this.legs[step], Math.max(0, ms));
    this.seen(at);
  }

  /** A try of a leg that failed. */
  error(step: UploadStep, message: string, at: number) {
    const s = this.legs[step];
    s.errors++;
    s.lastError = String(message ?? "").slice(0, ERROR_CHARS) || "error";
    this.seen(at);
  }

  /** A chunk the server confirmed at `at`; `chunkMs` = registered -> confirmed when known. */
  confirmed(at: number, chunkMs?: number | null) {
    this.confirms.push(at);
    while (this.confirms.length && this.confirms[0] < at - this.windowMs) this.confirms.shift();
    if (typeof chunkMs === "number" && Number.isFinite(chunkMs)) this.push(this.chunks, Math.max(0, chunkMs));
    this.seen(at);
  }

  summary(now: number, extra: { oldestOpenAt?: number | null; lanes?: Record<string, number> } = {}): UploadStats {
    const steps = {} as Record<UploadStep, StepStats>;
    let retries = 0;
    for (const k of UPLOAD_STEPS) {
      const s = this.legs[k];
      steps[k] = { ...spread(s.kept, s.n, s.max), errors: s.errors, lastError: s.lastError };
      retries += s.errors;
    }
    const watched = this.firstAt === null ? 0 : Math.min(this.windowMs, now - this.firstAt);
    const recent = this.confirms.filter((t) => t >= now - this.windowMs && t <= now).length;
    const perMin = watched >= 30_000 ? Math.round((recent / (watched / MIN)) * 10) / 10 : null;
    const lag = extra.oldestOpenAt === undefined ? null : extra.oldestOpenAt === null ? 0 : Math.max(0, now - extra.oldestOpenAt);
    return {
      steps,
      chunk: spread(this.chunks.kept, this.chunks.n, this.chunks.max),
      retries,
      confirmedPerMin: perMin,
      lagMs: lag,
      ...(extra.lanes ? { lanes: { ...extra.lanes } } : {}),
      at: now,
    };
  }
}

const STEP_WORD: Record<UploadStep, string> = { register: "register", upload: "upload", readback: "read-back", hash: "check", confirm: "confirm" };
export function stepWord(s: UploadStep): string { return STEP_WORD[s]; }

/** "0.4 s", "6.1 s", "42 s", "3 min". */
export function durationShort(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  if (s < 10) return `${s.toFixed(1)} s`;
  if (s < 120) return `${Math.round(s)} s`;
  return `${Math.round(s / 60)} min`;
}

/** Behind by this much and the line turns to a warning. */
export const LAG_WARN_MS = 2 * MIN;

/**
 * The recorder screen's one line, e.g. "Upload 6.1 s per chunk · slowest: read-back 3.9 s · 2 retries".
 * null while nothing has been measured. The tone names match recorderUi's Tone.
 */
export function uploadStatsLine(s: UploadStats | null | undefined): { tone: "info" | "warn"; text: string } | null {
  if (!s) return null;
  const parts: string[] = [];
  if (s.chunk.n > 0 && s.chunk.p50 !== null) parts.push(`Upload ${durationShort(s.chunk.p50)} per chunk`);
  let slow: UploadStep | null = null;
  for (const k of UPLOAD_STEPS) {
    const p = s.steps[k]?.p50;
    if (p !== null && p !== undefined && (slow === null || p > (s.steps[slow].p50 ?? -1))) slow = k;
  }
  if (slow) parts.push(`slowest: ${stepWord(slow)} ${durationShort(s.steps[slow].p50!)}`);
  if (s.retries > 0) parts.push(`${s.retries} ${s.retries === 1 ? "retry" : "retries"}`);
  const behind = (s.lagMs ?? 0) >= LAG_WARN_MS;
  if (behind) parts.push(`${durationShort(s.lagMs!)} behind`);
  if (!parts.length) return null;
  const text = parts.join(" · ");
  return { tone: behind ? "warn" : "info", text: text[0].toUpperCase() + text.slice(1) };
}
