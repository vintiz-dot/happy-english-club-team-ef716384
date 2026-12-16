/**
 * Batched telemetry logger for classroom game voice recognition (`public.game_voice_tries`).
 *
 * Pure module (zero Supabase or DOM imports) so Node tests can drive batching, retries, queue caps,
 * and detail sanitization directly. Never stores audio or raw speech transcripts.
 */

export const GAME_VOICE_STEPS = ["open", "open_failed", "turn", "error", "close"] as const;
export type GameVoiceStep = (typeof GAME_VOICE_STEPS)[number];

export interface GameVoiceRow {
  run_id: string;
  step: GameVoiceStep;
  game: string;
  class_id: string | null;
  session_id: string | null;
  happened_at: string;
  detail: Record<string, unknown>;
}

export const GAME_VOICE_BATCH = 25;
export const GAME_VOICE_KEEP = 200;
export const GAME_VOICE_FLUSH_MS = 15_000;
export const GAME_VOICE_FLUSH_SOON_MS = 2_000;
export const GAME_VOICE_TEXT_MAX = 200;
export const GAME_VOICE_DETAIL_MAX_BYTES = 1600;

const STRIPPED_KEYS = new Set([
  "text",
  "heard",
  "transcript",
  "say",
  "answer",
  "wav",
  "audio",
  "base64",
  "child",
  "student",
  "studentname",
]);

const SOON_STEPS: ReadonlySet<GameVoiceStep> = new Set<GameVoiceStep>(["open", "open_failed", "error", "close"]);

export function newGameRunId(now = Date.now(), rand = Math.random()): string {
  return `g-${now.toString(36)}-${Math.floor(rand * 0xfffff).toString(36)}`.slice(0, 40);
}

export function tidyGameDetail(d: Record<string, unknown>): Record<string, unknown> {
  const cleanVal = (v: unknown): unknown => {
    if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined;
    if (typeof v === "string") return v.length > GAME_VOICE_TEXT_MAX ? `${v.slice(0, GAME_VOICE_TEXT_MAX - 1)}…` : v;
    if (typeof v === "boolean") return v;
    return undefined;
  };
  const out: Record<string, unknown> = {};
  let approxBytes = 2; // {}
  for (const [rawKey, v] of Object.entries(d)) {
    const key = rawKey.trim();
    if (!key || STRIPPED_KEYS.has(key.toLowerCase())) continue;
    let nextVal: unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const inner: Record<string, unknown> = {};
      for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) {
        if (!k2 || STRIPPED_KEYS.has(k2.toLowerCase())) continue;
        const c = cleanVal(v2);
        if (c !== undefined) inner[k2] = c;
      }
      if (Object.keys(inner).length) nextVal = inner;
    } else {
      nextVal = cleanVal(v);
    }
    if (nextVal === undefined) continue;
    const entrySize = JSON.stringify(key).length + JSON.stringify(nextVal).length + 4;
    if (approxBytes + entrySize > GAME_VOICE_DETAIL_MAX_BYTES) break;
    out[key] = nextVal;
    approxBytes += entrySize;
  }
  return out;
}

export interface GameVoiceLogOptions {
  send(rows: GameVoiceRow[]): Promise<boolean>;
  now?(): number;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(t: unknown): void;
}

export class GameVoiceLog {
  private rows: GameVoiceRow[] = [];
  private timer: unknown = null;
  private timerAt = Infinity;
  private sending = false;
  private stopped = false;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;

  constructor(private readonly o: GameVoiceLogOptions) {
    this.now = o.now ?? (() => Date.now());
    this.setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  }

  get waiting(): number {
    return this.rows.length;
  }

  add(r: {
    runId: string;
    step: GameVoiceStep;
    game: string;
    classId?: string | null;
    sessionId?: string | null;
    detail?: Record<string, unknown>;
  }): void {
    if (this.stopped) return;
    const game = /^[a-z][a-z0-9_]{1,30}$/.test(r.game) ? r.game : "unknown_game";
    this.rows.push({
      run_id: r.runId.slice(0, 40) || "g-0",
      step: r.step,
      game,
      class_id: r.classId ?? null,
      session_id: r.sessionId ?? null,
      happened_at: new Date(this.now()).toISOString(),
      detail: tidyGameDetail(r.detail ?? {}),
    });
    if (this.rows.length > GAME_VOICE_KEEP) this.rows.splice(0, this.rows.length - GAME_VOICE_KEEP);
    if (this.rows.length >= GAME_VOICE_BATCH) void this.flush();
    else this.arm(SOON_STEPS.has(r.step) ? GAME_VOICE_FLUSH_SOON_MS : GAME_VOICE_FLUSH_MS);
  }

  private arm(ms: number): void {
    const at = this.now() + ms;
    if (this.timer !== null && at >= this.timerAt) return;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timerAt = at;
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.timerAt = Infinity;
      void this.flush();
    }, ms);
  }

  async flush(): Promise<void> {
    if (this.sending || !this.rows.length) return;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
      this.timerAt = Infinity;
    }
    this.sending = true;
    const batch = this.rows.splice(0, GAME_VOICE_BATCH);
    let ok = false;
    try {
      ok = await this.o.send(batch);
    } catch {
      ok = false;
    }
    this.sending = false;
    if (!ok) {
      this.rows = [...batch, ...this.rows].slice(-GAME_VOICE_KEEP);
      if (!this.stopped) this.arm(GAME_VOICE_FLUSH_MS * 2);
      return;
    }
    if (this.rows.length && !this.stopped) {
      this.arm(this.rows.length >= GAME_VOICE_BATCH ? 0 : GAME_VOICE_FLUSH_SOON_MS);
    }
  }

  stop(): void {
    void this.flush();
    this.stopped = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }
}
