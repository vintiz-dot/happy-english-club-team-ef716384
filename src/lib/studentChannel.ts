/**
 * The students' side of a two-channel kit (owner, 7 Dec 2026: a BOYA receiver, one transmitter on the teacher, one
 * passed among the children; src/lib/recorder/twoChannel.ts says how the sides are found).
 *
 * While a lesson is captured, the recorder hands this file the students' side (16 kHz, 16-bit) on the recording's
 * own timeline. It is kept on THIS laptop in IndexedDB `hec-student-channel`, in pieces of about 30 s, so a reload
 * or a crash keeps what was captured. After class, once the server calls the recording complete (a mic can only be
 * added to a complete recording), the pieces become ONE WAV, silence filling any gap so frame n is the recording's
 * frame n, and it goes into the Lark mic queue (src/lib/larkImports) as the mic number the mic check saved. From
 * there it is exactly a Lark transmitter: sent whole, lined up and voice-named by the lesson monitor, shown on the
 * report. Nothing here talks to the server except to read the recording's status and, when no Lark mics are used in
 * the room, to say "transcribe now" once the mic is up.
 *
 * Nothing is deleted from the laptop until the queue says the mic is done (or 7 days pass).
 */
import { supabase } from "@/integrations/supabase/client";
import { larkImports } from "@/lib/larkImports";
import { layoutTransmitter, parseWavHeader } from "@/lib/recorder/larkImport";
import {
  DEFAULT_STUDENT_MIC, MIN_STUDENT_MS, readSetup, studentWavName, wavHeader, wavPlan, type PieceSpan, type StudentChannelSink, type TwoChannelSetup,
} from "@/lib/recorder";

const DB = "hec-student-channel";
const PIECES = "pieces";
const LESSONS = "lessons";
/** About 30 s at 16 kHz per stored piece. */
const PIECE_FRAMES = 16000 * 30;
const KEEP_MS = 7 * 86400_000;
const POLL_MS = 10_000;

interface PieceRow { id: string; recordingId: string; seq: number; tMs: number; frames: number; sampleRate: number; blob: Blob }
interface LessonRow {
  recordingId: string;
  userId: string;
  setup: TwoChannelSetup;
  label: string;
  /** ended: capture over; queued: handed to the Lark queue; done: the mic is on the server; dropped: too short. */
  state: "capturing" | "ended" | "queued" | "done" | "dropped";
  startNowAsked?: boolean;
  updatedAt: number;
  note?: string;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
let dbP: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("no IndexedDB"));
  dbP ??= new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(PIECES)) d.createObjectStore(PIECES, { keyPath: "id" }).createIndex("rec", "recordingId");
      if (!d.objectStoreNames.contains(LESSONS)) d.createObjectStore(LESSONS, { keyPath: "recordingId" });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbP = null; no(r.error); };
  });
  return dbP;
}
async function put(store: string, v: unknown) { const d = await db(); await req(d.transaction(store, "readwrite").objectStore(store).put(v)); }
async function getLesson(id: string): Promise<LessonRow | undefined> { const d = await db(); return req(d.transaction(LESSONS).objectStore(LESSONS).get(id)); }
async function allLessons(): Promise<LessonRow[]> { const d = await db(); return req(d.transaction(LESSONS).objectStore(LESSONS).getAll()); }
async function piecesOf(id: string): Promise<PieceRow[]> { const d = await db(); return req(d.transaction(PIECES).objectStore(PIECES).index("rec").getAll(id)); }
async function forgetPieces(id: string) {
  const d = await db();
  const keys = await req(d.transaction(PIECES).objectStore(PIECES).index("rec").getAllKeys(id));
  const tx = d.transaction(PIECES, "readwrite");
  for (const k of keys) tx.objectStore(PIECES).delete(k);
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); });
}

// ---- while recording ----------------------------------------------------------------------------------------------

interface Open { seq: number; tMs: number; frames: number; sampleRate: number; parts: Int16Array[]; nextTMs: number }

/** The sink the recorder is given (components/recorder/engine.ts). `setup` is read when a lesson's capture starts. */
export function studentChannelSink(o: { userId: string; setup: () => TwoChannelSetup | null }): StudentChannelSink {
  const open = new Map<string, Open>();
  const seqs = new Map<string, number>();
  const started = new Set<string>();
  let chain: Promise<unknown> = Promise.resolve();
  const later = (f: () => Promise<unknown>) => { chain = chain.then(f).catch((e) => console.warn("students' mic: not stored on this laptop", e)); return chain; };

  const flush = (id: string) => {
    const p = open.get(id);
    open.delete(id);
    if (!p || !p.frames) return;
    const blob = new Blob(p.parts as BlobPart[], { type: "application/octet-stream" });
    const row: PieceRow = { id: `${id}|${p.seq}`, recordingId: id, seq: p.seq, tMs: p.tMs, frames: p.frames, sampleRate: p.sampleRate, blob };
    void later(() => put(PIECES, row));
  };

  return {
    push(id, tMs, samples, sampleRate) {
      if (!started.has(id)) {
        started.add(id);
        const setup = o.setup();
        if (!setup) return;
        void later(async () => {
          const had = await getLesson(id);
          const seq = (await piecesOf(id)).reduce((m, p) => Math.max(m, p.seq + 1), 0); // a reload carries on numbering
          seqs.set(id, Math.max(seqs.get(id) ?? 0, seq));
          if (!had) await put(LESSONS, { recordingId: id, userId: o.userId, setup, label: "Students' mic", state: "capturing", updatedAt: Date.now() } satisfies LessonRow);
        });
      }
      let p = open.get(id);
      // A jump on the timeline (a stall, a reload) closes the piece: the next one carries its own start.
      if (p && (Math.abs(tMs - p.nextTMs) > 250 || p.sampleRate !== sampleRate)) { flush(id); p = undefined; }
      if (!p) {
        const seq = seqs.get(id) ?? 0;
        seqs.set(id, seq + 1);
        p = { seq, tMs, frames: 0, sampleRate, parts: [], nextTMs: tMs };
        open.set(id, p);
      }
      p.parts.push(samples);
      p.frames += samples.length;
      p.nextTMs = tMs + (samples.length * 1000) / sampleRate;
      if (p.frames >= PIECE_FRAMES) flush(id);
    },
    end(id, info) {
      flush(id);
      void later(async () => {
        const row = await getLesson(id);
        if (!row || row.state !== "capturing") return;
        await put(LESSONS, { ...row, state: "ended", label: `Students' mic, ${info.sessionDate}`, updatedAt: Date.now() });
      });
      void later(async () => { tickSoon(); });
    },
  };
}

// ---- after class: one WAV into the Lark queue ---------------------------------------------------------------------

async function buildWav(id: string): Promise<{ file: Blob; ms: number } | null> {
  const pieces = await piecesOf(id);
  if (!pieces.length) return null;
  const rate = pieces[0].sampleRate;
  const usable = pieces.filter((p) => p.sampleRate === rate);
  const spans: PieceSpan[] = usable.map((p) => ({ seq: p.seq, tMs: p.tMs, frames: p.frames }));
  const plan = wavPlan(spans, rate);
  const bySeq = new Map(usable.map((p) => [p.seq, p]));
  const parts: BlobPart[] = [wavHeader(plan.frames, rate) as BlobPart];
  const SIL = new Int16Array(rate); // 1 s of silence, reused
  for (const part of plan.parts) {
    if (part.kind === "silence") {
      let left = part.frames;
      while (left > 0) { const n = Math.min(left, SIL.length); parts.push(SIL.subarray(0, n) as BlobPart); left -= n; }
    } else {
      const p = bySeq.get(part.seq)!;
      const cut = plan.skip.get(part.seq) ?? 0;
      parts.push(cut ? p.blob.slice(cut * 2) : p.blob);
    }
  }
  return { file: new Blob(parts, { type: "audio/wav" }), ms: Math.round((plan.frames * 1000) / rate) };
}

async function recordingStatus(id: string): Promise<string | null> {
  const { data, error } = await (supabase as any).from("class_recordings").select("status").eq("id", id).maybeSingle();
  if (error) throw new Error(String(error.message ?? error));
  return data?.status ?? null;
}

/** The number the students' mic goes up as: 5 to 8 (a lesson captured before 8 Dec 2026 may say 4; it goes as 5). */
const studentMicOf = (row: LessonRow) => readSetup(row.setup)?.studentMic ?? DEFAULT_STUDENT_MIC;

async function queueOne(row: LessonRow) {
  const status = await recordingStatus(row.recordingId);
  if (status !== "complete") {
    // Still uploading: wait. Gone, deleted or given up: nothing can be added; keep the pieces until they expire.
    if (status && status !== "recording" && status !== "uploading" && status !== "armed") await put(LESSONS, { ...row, state: "dropped", note: `recording ${status}`, updatedAt: Date.now() });
    return;
  }
  const wav = await buildWav(row.recordingId);
  if (!wav || wav.ms < MIN_STUDENT_MS) {
    await put(LESSONS, { ...row, state: "dropped", note: "under a minute", updatedAt: Date.now() });
    await forgetPieces(row.recordingId);
    return;
  }
  const head = new Uint8Array(await wav.file.slice(0, 4096).arrayBuffer());
  const info = parseWavHeader(head, wav.file.size);
  const name = studentWavName(row.recordingId);
  const lastModified = row.updatedAt;
  const key = `${name}|${wav.file.size}|${lastModified}`;
  const tx = studentMicOf(row);
  const layout = layoutTransmitter(tx, [{ key, name, relativePath: name, bytes: wav.file.size, lastModified, info }]);
  if (layout.problems.length) {
    await put(LESSONS, { ...row, state: "dropped", note: layout.problems.join("; "), updatedAt: Date.now() });
    return;
  }
  await larkImports.add({
    recordingId: row.recordingId,
    label: row.label,
    layouts: [layout],
    files: [{ key, file: wav.file, name, relativePath: name, bytes: wav.file.size, lastModified, transmitter: tx, device: "hec-two-channel" }],
  });
  await put(LESSONS, { ...row, state: "queued", updatedAt: Date.now() });
}

async function followUp(row: LessonRow) {
  const job = larkImports.snapshot().find((j) => j.recordingId === row.recordingId);
  const st = job?.states[studentMicOf(row)];
  if (st?.kind !== "done" && st?.kind !== "refused") return;
  if (st.kind === "done" && !row.setup.larkToo && !row.startNowAsked) {
    // No Lark transmitters in this room: the lesson need not wait for "Done, transcribe now".
    try { await (supabase as any).rpc("lesson_monitor_start_now", { p_recording: row.recordingId, p_replace_report: false }); } catch { /* the hold lapses by itself */ }
  }
  await put(LESSONS, { ...row, state: "done", startNowAsked: true, note: st.kind === "refused" ? st.error : undefined, updatedAt: Date.now() });
  await forgetPieces(row.recordingId);
}

let ticking = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let me: string | null = null;

async function tick() {
  if (ticking || !me) return;
  ticking = true;
  let again = false;
  try {
    for (const row of await allLessons()) {
      if (row.userId !== me) continue;
      if (Date.now() - row.updatedAt > KEEP_MS && row.state !== "capturing") { await forgetPieces(row.recordingId); continue; }
      try {
        if (row.state === "ended") { again = true; await queueOne(row); }
        else if (row.state === "queued") { again = true; await followUp(row); }
        else if (row.state === "capturing" && Date.now() - row.updatedAt > 6 * 3600_000) {
          // The page died while recording and never came back to this lesson: treat it as ended.
          await put(LESSONS, { ...row, state: "ended", updatedAt: Date.now() });
          again = true;
        }
      } catch (e) {
        console.warn("students' mic: will try again", e);
      }
    }
  } catch { /* no IndexedDB */ }
  finally {
    ticking = false;
    if (timer) clearTimeout(timer);
    timer = me ? setTimeout(() => void tick(), again ? POLL_MS : 5 * 60_000) : null;
  }
}
function tickSoon() { if (timer) clearTimeout(timer); timer = setTimeout(() => void tick(), 1000); }

/** Started by LarkImportsBoot for a signed-in teacher or admin; stopped at sign-out. */
export function runStudentChannel(userId: string | null) {
  me = userId;
  if (timer) { clearTimeout(timer); timer = null; }
  if (userId) tickSoon();
}
