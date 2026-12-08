// recorder-lark-file-delete - a teacher's "Delete it" for one Lark file the
// lesson monitor left out of a lesson (30 Nov 2026).
//
// WHO MAY RUN IT. Whoever the DATABASE says may: the permission check is the
// caller's own rpc `recorder_lark_file_decide` (anon key + the caller's
// Authorization header, so auth.uid() is the teacher). It records the
// decision and answers the chunks of that file. This function never decides
// permission itself and never takes an identity from the body.
//
// WHAT IT DELETES. Only the audio OBJECTS of the chunks the database says lie
// WHOLLY inside the file (`wholly = true`; the chunk rule in
// 20261130200000_lark_file_decisions.sql). A chunk the file only partly covers
// holds good audio of another file and is kept (it goes with the lesson's
// normal deletion). A chunk ROW is never touched. A path that is not exactly
// `{class}/{recording}/{track}/<one name>` is refused and nothing is removed.
//
// TWO STORES, as recorder-retention: a `file_objects` row means R2 (the object
// through the hec-files Worker as the service role, then its row); no row
// means Supabase Storage. The service client does only the removal, the
// "gone in both stores" check and `recorder_lark_file_mark_deleted`, which the
// database refuses while an object is still present. FAILS CLOSED: any failure
// leaves the decision unmarked; running it again finishes the job.
//
// LOGS ids, codes and counts only. No paths, no file names, no audio.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { fileStoreEnvFromDeno, DEFAULT_FILES_WORKER, type FileStoreEnv } from "../_lib/file-store.ts";

/** The recorder's own bucket (same constant as recorder-retention). */
export const BUCKET = "class-recorder-audio";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TRACKS = ["mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8"];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

export const STATUS_OF: Record<string, number> = {
  not_signed_in: 401,
  not_allowed: 403,
  unknown_recording: 400,
  unknown_track: 400,
  unknown_file: 400,
  bad_decision: 400,
  import_not_finished: 409,
  audio_already_deleted: 409,
  already_deleted: 409,
};

export interface LarkDeleteResult {
  status: number;
  body: { ok: true; deleted_chunks: number; kept_chunks: number[] } | { error: string };
}

/** The code inside `LARK_FILE: <code>`, or null for any other error. */
function larkCode(err: any): string | null {
  const m = /LARK_FILE:\s*([a-z_]+)/i.exec(String(err?.message ?? ""));
  return m ? m[1].toLowerCase() : null;
}

/** Is the object (chunk) in R2? A `file_objects` row means yes. */
async function r2RowExists(sb: any, path: string): Promise<boolean> {
  const { data, error } = await sb.from("file_objects").select("path").eq("bucket_id", BUCKET).eq("path", path);
  if (error) throw new Error(`file_objects read failed: ${error.message ?? error}`);
  return (data ?? []).length > 0;
}

/** Remove one object from R2 through the Worker as the service role, THEN its row. */
async function removeR2(sb: any, env: FileStoreEnv, path: string): Promise<void> {
  if (!env.serviceKey) throw new Error("R2 file exists but the service key is not available");
  const f = env.fetch ?? fetch;
  const base = env.workerUrl ?? DEFAULT_FILES_WORKER;
  const r = await f(`${base}/v1/sign`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.serviceKey}`, "x-hec-as": "service" },
    body: JSON.stringify({ op: "delete", bucket: BUCKET, path }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.deleted !== true) throw new Error(`R2 delete failed: ${j?.error ?? r.status}`);
  const { error } = await sb.from("file_objects").delete().eq("bucket_id", BUCKET).eq("path", path);
  if (error) throw new Error(`file_objects delete failed: ${error.message ?? error}`);
}

/** Is the object still listed in Supabase Storage? */
async function inSupabase(sb: any, path: string): Promise<boolean> {
  const slash = path.lastIndexOf("/");
  const dir = path.slice(0, slash), name = path.slice(slash + 1);
  const { data, error } = await sb.storage.from(BUCKET).list(dir, { limit: 1000, search: name });
  if (error) throw new Error(`list failed: ${error.message ?? error}`);
  return ((data ?? []) as { name: string }[]).some((r) => r.name === name);
}

export interface LarkDeleteInput { recording_id: unknown; track: unknown; file: unknown }

/**
 * The whole job. `userSb` is the CALLER's client (their Authorization header);
 * `sb` is the service client.
 */
export async function runLarkFileDelete(userSb: any, sb: any, input: LarkDeleteInput, opts: { env?: FileStoreEnv } = {}): Promise<LarkDeleteResult> {
  const { recording_id: rid, track, file } = input;
  if (typeof rid !== "string" || !UUID.test(rid)) return { status: 400, body: { error: "unknown_recording" } };
  if (typeof track !== "string" || !TRACKS.includes(track)) return { status: 400, body: { error: "unknown_track" } };
  if (typeof file !== "string" || file.length < 1 || file.length > 200) return { status: 400, body: { error: "unknown_file" } };

  // 1. The decision, as the caller. This IS the permission check.
  const dec = await userSb.rpc("recorder_lark_file_decide", { p_recording: rid, p_track: track, p_file: file, p_decision: "delete" });
  if (dec.error) {
    const code = larkCode(dec.error);
    if (code && STATUS_OF[code]) return { status: STATUS_OF[code], body: { error: code } };
    if ((dec.error as any)?.code === "42501") return { status: 403, body: { error: "not_allowed" } };
    throw new Error(`recorder_lark_file_decide: ${String(dec.error.message ?? "").slice(0, 100)}`);
  }
  const d = dec.data as any;
  const classId = d?.class_id;
  if (!d || d.ok !== true || typeof classId !== "string" || !UUID.test(classId) || d.recording_id !== rid || d.track !== track) {
    throw new Error("unexpected answer from recorder_lark_file_decide");
  }
  const chunks = (Array.isArray(d.chunks) ? d.chunks : []) as { seq: number; path: string; wholly: boolean }[];

  // 2. Only wholly-inside chunks, and only under this file's own track prefix.
  const prefix = `${classId}/${rid}/${track}/`;
  const inside = chunks.filter((c) => c.wholly === true);
  const kept = chunks.filter((c) => c.wholly !== true).map((c) => Number(c.seq));
  for (const c of inside) {
    const rest = typeof c.path === "string" && c.path.startsWith(prefix) ? c.path.slice(prefix.length) : "";
    if (!rest || rest.includes("/") || rest.includes("..") || !Number.isInteger(c.seq)) {
      return { status: 500, body: { error: "chunk_path_refused" } };
    }
  }

  // 3. Remove each from wherever it is, then check both stores are empty of it.
  const env = opts.env ?? fileStoreEnvFromDeno();
  for (const c of inside) {
    if (await r2RowExists(sb, c.path)) await removeR2(sb, env, c.path);
    const { error } = await sb.storage.from(BUCKET).remove([c.path]);
    if (error) throw new Error(`remove failed: ${error.message ?? error}`);
  }
  for (const c of inside) {
    if ((await r2RowExists(sb, c.path)) || (await inSupabase(sb, c.path))) throw new Error("an object is still present after removal");
  }

  // 4. Only now; the database checks again.
  const deletedSeqs = inside.map((c) => Number(c.seq)).sort((a, b) => a - b);
  const keptSeqs = kept.sort((a, b) => a - b);
  const mark = await sb.rpc("recorder_lark_file_mark_deleted", { p_recording: rid, p_track: track, p_file: file, p_deleted: deletedSeqs, p_kept: keptSeqs });
  if (mark.error || mark.data !== true) throw new Error(mark.error ? "the database refused the mark" : "not in a deletable state");
  return { status: 200, body: { ok: true, deleted_chunks: deletedSeqs.length, kept_chunks: keptSeqs } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "POST only" });
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) return json(401, { error: "not_signed_in" });
  let rid: string | null = null;
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !serviceKey || !anonKey) return json(500, { error: "not configured" });
    const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
    const userSb = createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });

    const body = await req.json().catch(() => ({}));
    rid = typeof body?.recording_id === "string" ? body.recording_id : null;
    const result = await runLarkFileDelete(userSb, sb, { recording_id: body?.recording_id, track: body?.track, file: body?.file });
    console.log(JSON.stringify({ fn: "recorder-lark-file-delete", recording: rid, track: typeof body?.track === "string" ? body.track : null, status: result.status, ...("error" in result.body ? { code: result.body.error } : { deleted_chunks: result.body.deleted_chunks, kept_chunks: result.body.kept_chunks.length }) }));
    return json(result.status, result.body);
  } catch (e) {
    console.error(JSON.stringify({ fn: "recorder-lark-file-delete", recording: rid, error: String((e as Error)?.message ?? e).slice(0, 120) }));
    return json(500, { error: "delete_failed" });
  }
});
