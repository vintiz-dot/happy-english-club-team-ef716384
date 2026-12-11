/**
 * The server, standing in the test page (test/e2e): the four tables and the few functions the Lark upload talks to,
 * kept in memory, answering in Supabase's own shapes. Enough of the query builder for the calls the real code makes
 * (serverMics.ts, larkImports/index.ts): select, in, eq, like, contains, not-in, limit, maybeSingle.
 *
 * It also plays the lesson server: `check()` turns every transmitter whose files are all up into a mic track
 * checked complete, listing the files exactly as the laptop described them (what recorder_lark_finish does).
 */
import { hooks, received } from "./fakeFiles";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const db: Record<string, Row[]> = { class_recordings: [], classes: [], class_recording_tracks: [], lark_raw_uploads: [], lesson_mic_seats: [] };
export const calls: { fn: string; args: Row }[] = [];
/** Options set by the test's config. */
export const server = { early: true };

const matches = (have: unknown, want: unknown): boolean => {
  if (Array.isArray(want)) return Array.isArray(have) && want.every((w) => have.some((h) => matches(h, w)));
  if (want && typeof want === "object") return !!have && typeof have === "object" && Object.entries(want).every(([k, v]) => matches((have as Row)[k], v));
  return have === want;
};

class Query implements PromiseLike<{ data: any; error: null }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  private tests: ((r: Row) => boolean)[] = [];
  private max = Infinity;
  private one = false;
  constructor(private table: string) {}
  select() { return this; }
  in(col: string, vals: unknown[]) { this.tests.push((r) => vals.includes(r[col])); return this; }
  eq(col: string, v: unknown) { this.tests.push((r) => r[col] === v); return this; }
  like(col: string, pat: string) { const head = pat.replace(/%$/, ""); this.tests.push((r) => String(r[col] ?? "").startsWith(head)); return this; }
  contains(col: string, want: unknown) { this.tests.push((r) => matches(r[col], want)); return this; }
  not(col: string, op: string, val: string) {
    if (op !== "in") throw new Error(`the test server does not know not.${op}`);
    const list = val.replace(/^\(|\)$/g, "").split(",").filter(Boolean);
    this.tests.push((r) => !list.includes(String(r[col])));
    return this;
  }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.one = true; return this; }
  then<A, B>(ok?: (v: { data: any; error: null }) => A | PromiseLike<A>, bad?: (e: unknown) => B | PromiseLike<B>): PromiseLike<A | B> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const rows = (db[this.table] ?? []).filter((r) => this.tests.every((t) => t(r))).slice(0, this.max).map((r) => structuredClone(r));
    return Promise.resolve({ data: this.one ? rows[0] ?? null : rows, error: null }).then(ok, bad);
  }
}

const fns: Record<string, (a: Row) => unknown> = {
  lark_raw_waits_for_recording: () => { if (!server.early) throw new Error("function public.lark_raw_waits_for_recording() does not exist"); return true; },
  lesson_monitor_hold: () => null,
  lesson_monitor_start_now: () => { throw new Error("the page must not release a lesson by itself"); },
  lark_raw_begin: (a) => {
    const rec = db.class_recordings.find((r) => r.id === a.p_recording);
    if (!rec) throw new Error("Only a teacher of this lesson or an admin can add its microphones");
    if (db.class_recording_tracks.some((t) => t.recording_id === a.p_recording && t.track === `mic${a.p_transmitter}` && t.import_state === "complete")) throw new Error(`Transmitter ${a.p_transmitter} is already added to this lesson`);
    let row = db.lark_raw_uploads.find((r) => r.recording_id === a.p_recording && r.transmitter === a.p_transmitter);
    if (row && ["uploaded", "processing", "done"].includes(row.state)) return structuredClone(row);
    if (!row) { row = { id: crypto.randomUUID(), recording_id: a.p_recording, transmitter: a.p_transmitter }; db.lark_raw_uploads.push(row); }
    Object.assign(row, { state: "uploading", error: null, duration_ms: a.p_duration_ms, source: a.p_source, layout: a.p_layout });
    return structuredClone(row);
  },
  lark_raw_uploaded: (a) => {
    const row = db.lark_raw_uploads.find((r) => r.id === a.p_id);
    if (!row) throw new Error("Not your upload");
    if (row.state !== "uploading") return structuredClone(row);
    const missing = (row.layout.files as { path: string; bytes: number }[]).filter((f) => received.get(f.path)?.bytes !== f.bytes);
    if (missing.length) throw new Error(`${missing.length} file(s) of transmitter ${row.transmitter} are not all on the server yet`);
    row.state = "uploaded";
    return structuredClone(row);
  },
};

export const supabase = {
  from: (table: string) => new Query(table),
  rpc: async (fn: string, args: Row = {}) => {
    calls.push({ fn, args: structuredClone(args) });
    try {
      if (!fns[fn]) throw new Error(`the test server has no function ${fn}`);
      const data = fns[fn](args);
      hooks.changed();
      return { data, error: null };
    } catch (e) { return { data: null, error: { message: String((e as Error).message) } }; }
  },
};

/** The lesson server's turn: every transmitter whose files are all up becomes a mic track, checked complete. */
export function check(): number {
  let n = 0;
  for (const row of db.lark_raw_uploads) {
    if (row.state !== "uploaded") continue;
    const rec = db.class_recordings.find((r) => r.id === row.recording_id);
    if (!rec || rec.status !== "complete") continue;      // the mic waits for the recording (migration 20261211010000)
    row.state = "done";
    db.class_recording_tracks.push({ recording_id: row.recording_id, track: `mic${row.transmitter}`, import_state: "complete", import_completed_at: new Date().toISOString(), total_ms: row.duration_ms, source: row.source });
    n++;
  }
  hooks.changed();
  return n;
}
