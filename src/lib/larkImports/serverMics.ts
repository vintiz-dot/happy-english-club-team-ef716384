/**
 * What the server holds of the Lark mics, read for the select-and-upload panel (selectUpload.ts decides with it;
 * LarkDrivesUpload.tsx asks). The questions the plug-and-go panel asked before 10 Dec 2026, in one place:
 *   - per lesson: which mic tracks are CHECKED COMPLETE and which files they list, and which transmitters' files the
 *     server holds whole and is still adding (lark_raw_uploads);
 *   - per file: does a lesson OTHER than these hold it already (a second recording of the same class), and does a
 *     checked track of another lesson list it (then it may be deleted from the transmitter).
 * Reads only. A person reads their own uploads and their lessons' tracks; an admin reads all (the tables' own rules).
 */
import { supabase } from "@/integrations/supabase/client";
import { clearSig, fileSig, sourceSigs } from "./drives";
import type { LessonRow, ServerMics } from "./selectUpload";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- these tables and functions are not in the generated types
const db: any = supabase;
const fail = (error: unknown) => new Error(String((error as { message?: string } | null)?.message ?? error));

/** The fileSigs (name|bytes) a `source` lists. */
function nameSigs(source: unknown): string[] {
  const files = (source as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files.flatMap((f) => (f && typeof f.name === "string" && Number.isFinite(Number(f.bytes)) ? [fileSig({ name: f.name, bytes: Number(f.bytes) })] : []));
}

/** The lessons with these ids, labelled "Venus, 2026-12-10". */
export async function loadLessons(ids: string[]): Promise<LessonRow[]> {
  if (!ids.length) return [];
  const { data, error } = await db.from("class_recordings")
    .select("id, status, audio_deleted_at, scheduled_start, scheduled_end, started_at, ended_at, session_date, class_id").in("id", ids);
  if (error) throw fail(error);
  const rows: (Omit<LessonRow, "label"> & { session_date: string; class_id: string })[] = data ?? [];
  const classIds = [...new Set(rows.map((r) => r.class_id))];
  const names = new Map<string, string>();
  if (classIds.length) {
    const { data: cls } = await db.from("classes").select("id, name").in("id", classIds);
    for (const x of cls ?? []) names.set(x.id, x.name);
  }
  return rows.map((r) => ({ ...r, label: `${names.get(r.class_id) ?? "A class"}, ${r.session_date}` }));
}

/** Per lesson: its complete mic tracks and its whole-file uploads. */
export async function loadServerMics(recordingIds: string[]): Promise<Map<string, ServerMics>> {
  const out = new Map<string, ServerMics>(recordingIds.map((id) => [id, { complete: new Map(), raw: new Map() }]));
  if (!recordingIds.length) return out;
  const tracks = await db.from("class_recording_tracks").select("recording_id, track, import_state, source")
    .in("recording_id", recordingIds).like("track", "mic%");
  if (tracks.error) throw fail(tracks.error);
  for (const t of (tracks.data ?? []) as { recording_id: string; track: string; import_state: string | null; source: unknown }[]) {
    if (t.import_state === "complete" && /^mic[1-8]$/.test(t.track)) out.get(t.recording_id)?.complete.set(Number(t.track.slice(3)), new Set(sourceSigs(t.source)));
  }
  const raw = await db.from("lark_raw_uploads").select("recording_id, transmitter, state, error, source").in("recording_id", recordingIds);
  if (raw.error) throw fail(raw.error);
  for (const r of (raw.data ?? []) as { recording_id: string; transmitter: number; state: string; error: string | null; source: unknown }[]) {
    out.get(r.recording_id)?.raw.set(Number(r.transmitter), { state: String(r.state), error: r.error ?? null, sigs: new Set(nameSigs(r.source)) });
  }
  return out;
}

async function inChunks<T>(items: T[], size: number, f: (x: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(f));
}

/** Of these files, the ones a lesson that is NOT one of `except` already holds (a track of it, or files sent whole): fileSigs. */
export async function sentElsewhere(except: string[], files: { name: string; bytes: number }[]): Promise<Set<string>> {
  const out = new Set<string>();
  const not = `(${except.join(",")})`;
  await inChunks(files, 6, async (f) => {
    const has = { files: [{ name: f.name, bytes: f.bytes }] };
    let q = db.from("class_recording_tracks").select("recording_id").like("track", "mic%").contains("source", has).limit(1);
    if (except.length) q = q.not("recording_id", "in", not);
    const t = await q;
    if (t.error) throw fail(t.error);
    if (t.data?.length) { out.add(fileSig(f)); return; }
    let r = db.from("lark_raw_uploads").select("recording_id").in("state", ["uploaded", "processing", "done"]).contains("source", has).limit(1);
    if (except.length) r = r.not("recording_id", "in", not);
    const w = await r;
    if (!w.error && w.data?.length) out.add(fileSig(f));
  });
  return out;
}

/** Of these files, the ones a CHECKED COMPLETE track of a lesson that is not one of `except` lists by name, size and time: clearSigs. */
export async function checkedElsewhere(except: string[], files: { name: string; bytes: number; lastModified: number }[]): Promise<Set<string>> {
  const out = new Set<string>();
  const not = `(${except.join(",")})`;
  await inChunks(files, 6, async (f) => {
    let q = db.from("class_recording_tracks").select("recording_id").like("track", "mic%").eq("import_state", "complete")
      .contains("source", { files: [{ name: f.name, bytes: f.bytes, last_modified: new Date(f.lastModified).toISOString() }] }).limit(1);
    if (except.length) q = q.not("recording_id", "in", not);
    const t = await q;
    if (t.error) throw fail(t.error);
    if (t.data?.length) out.add(clearSig(f));
  });
  return out;
}

let early: boolean | null = null;
/**
 * Does the server wait for a lesson's recording to be saved before it adds a mic sent early (migration
 * 20261211010000)? Then a transmitter may go up as soon as its lesson is over. Asked until it answers yes.
 */
export async function serverTakesEarlyMics(): Promise<boolean> {
  if (early) return true;
  try {
    const { data, error } = await db.rpc("lark_raw_waits_for_recording");
    early = !error && data === true;
  } catch { early = false; }
  return !!early;
}

/** Hold the lesson's report for its mics (as opening "Add Lark mics" does); best effort. */
export async function holdForMics(recordingId: string): Promise<void> {
  try { await db.rpc("lesson_monitor_hold", { p_recording: recordingId }); } catch { /* no hold: the upload still runs */ }
}
