/**
 * lesson-report-file - serves one picture of an approved lesson report to a
 * family or a child: a photo the teacher ticked to share, or that child's own
 * work listed in their part.
 *
 * Families have no Storage read on lesson photos or on a classmate's work, and
 * must not get one. This function asks lesson_report_file() AS THE CALLER
 * (their JWT); the database answers only for a shared photo of a lesson of a
 * class the child was in that day, or the child's own work listed in their own
 * part, and only when the caller can view that child (staff of the lesson may
 * fetch any of its photos). Only then is the file read, with the service key,
 * from R2 or Supabase (_lib/file-store.ts), and returned.
 *
 * A parent's secret link (/r/<token>, owner 9 Dec 2026, Zalo lesson reports) has no session: with `token` in the
 * body, lesson_report_file_by_link answers with the same rules for the link's child (service key).
 *
 * A class clip of the lesson (owner, 10 Dec 2026: the report shows the class's video highlights): kind "clip" asks
 * lesson_report_clip / lesson_report_clip_by_link (20261210170000: approved, that lesson's, the child was enrolled,
 * and recording consent for the children in it) and answers with a two-hour link to the video, not its bytes: a clip
 * is tens of megabytes and the player needs to seek in it.
 *
 * Input:  { kind: "photo" | "work" | "clip", id: string, student_id?: string, token?: string }
 * Output: the file's bytes, Content-Type from its name; for a clip { url }. 403 when not allowed.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { downloadFile, fileStoreEnvFromDeno, signedReadUrls } from "../_lib/file-store.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  heic: "image/heic", pdf: "application/pdf",
};
const UUID = /^[0-9a-fA-F-]{36}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Sign in first" }, 401);

  const body = await req.json().catch(() => ({}));
  const kind = String(body.kind ?? "");
  const id = String(body.id ?? "").trim();
  const student = body.student_id == null || body.student_id === "" ? null : String(body.student_id).trim();
  if (kind !== "photo" && kind !== "work" && kind !== "clip") return json({ error: "kind is photo, work or clip" }, 400);
  if (!UUID.test(id)) return json({ error: "id is required" }, 400);
  if (student !== null && !UUID.test(student)) return json({ error: "student_id is not an id" }, 400);

  const token = typeof body.token === "string" ? body.token.trim() : "";
  let where: { bucket?: string; path?: string } | null = null;
  if (token) {
    if (!/^[0-9a-f]{32}$/.test(token)) return json({ error: "Not available" }, 403);
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = kind === "clip"
      ? await svc.rpc("lesson_report_clip_by_link", { p_token: token, p_id: id })
      : await svc.rpc("lesson_report_file_by_link", { p_token: token, p_kind: kind, p_id: id });
    if (error) return json({ error: "Could not check access" }, 500);
    where = data;
  } else {
    // As the caller: the database decides.
    const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data, error } = kind === "clip"
      ? await asCaller.rpc("lesson_report_clip", { p_id: id, p_student: student })
      : await asCaller.rpc("lesson_report_file", { p_kind: kind, p_id: id, p_student: student });
    if (error) return json({ error: "Could not check access" }, 500);
    where = data;
  }
  if (!where?.bucket || !where?.path) return json({ error: "Not available" }, 403);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (kind === "clip") {
    try {
      // deno-lint-ignore no-explicit-any
      const urls = await signedReadUrls(sb as any, fileStoreEnvFromDeno(), String(where.bucket), [String(where.path)], 2 * 3600);
      const url = urls[String(where.path)];
      if (!url) return json({ error: "File not found" }, 404);
      return new Response(JSON.stringify({ url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "private, no-store" },
      });
    } catch {
      return json({ error: "File not found" }, 404);
    }
  }
  try {
    const file = await downloadFile(sb, fileStoreEnvFromDeno(), String(where.bucket), String(where.path));
    const ext = String(where.path).split(".").pop()?.toLowerCase() ?? "";
    return new Response(file, {
      headers: {
        ...corsHeaders,
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        // Private: the answer depends on the caller's own session, so no shared cache.
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return json({ error: "File not found" }, 404);
  }
});
