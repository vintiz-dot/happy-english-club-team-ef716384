/**
 * Admin > Control center: the reads and the buttons' calls. The words and gauges are in src/lib/ops/controlCenter.ts
 * (pure); the page is src/components/admin/tabs/ControlCenterTab.tsx.
 *
 * Everything goes as the signed-in admin. The database's own functions check the admin role again on every call, and
 * Supabase itself is reached only through the edge function ops-control, which holds the one key it needs: no key
 * ever comes to the browser. Every read has a time limit, because the page matters most when the database is frozen
 * (8 Dec 2026) and a read that hangs would freeze the page with it.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { supabase } from "@/integrations/supabase/client";
import { isMissingFunction } from "@/components/admin/fixit/data";
import {
  CONTROL_ACTIONS, parseVitals, parseView,
  type CommandAnswer, type CommandRow, type DbVitals, type RestartAnswer, type ServerCommand, type SupabaseView,
} from "@/lib/ops/controlCenter";
import type { HourlyCopy } from "@/lib/ops/ownServer";
import type { FixLogRow } from "@/lib/ops/lessonHealth";

// The new tables and functions are not in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** How long the database may take to answer before the page calls it "not answering". */
export const VITALS_TIMEOUT_MS = 8_000;

/** The database (or the way to it) did not answer: frozen, restarting, or offline. */
export class NoAnswer extends Error {
  constructor(message = "The database did not answer") {
    super(message);
    this.name = "NoAnswer";
  }
}

export const isNoAnswer = (e: unknown): boolean => e instanceof NoAnswer;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

/** A stopped request (postgrest-js hands back the DOMException's code, "20" or "23", not an empty one). */
const wasStopped = (e: unknown) => {
  const o = e as { name?: string; code?: string | number; message?: string } | null;
  return o?.name === "AbortError" || String(o?.code ?? "") === "20" || String(o?.code ?? "") === "23" || /abort/i.test(String(o?.message ?? ""));
};

/**
 * The database's own figures (ops_db_vitals), timed in the browser. Null when the function is not in the database yet
 * (the update goes in by itself after the merge). Throws NoAnswer when it does not answer in 8 s or the way to it is
 * down (Supabase's 5xx and Cloudflare's 522 of 8 Dec 2026).
 */
export async function readVitals(): Promise<{ vitals: DbVitals | null; ms: number } | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), VITALS_TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const { data, error, status } = await db.rpc("ops_db_vitals").abortSignal(ctl.signal);
    const ms = performance.now() - t0;
    if (error) {
      if (isMissingFunction(error)) return null;
      if (ctl.signal.aborted || wasStopped(error) || !status || Number(status) >= 500) throw new NoAnswer();
      throw new Error(errText(error));
    }
    return { vitals: parseVitals(data), ms };
  } catch (e) {
    if (e instanceof NoAnswer) throw e;
    if (ctl.signal.aborted || wasStopped(e) || e instanceof TypeError) throw new NoAnswer();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------------------------------------- our own server

const FILES_WORKER = (import.meta.env?.VITE_HEC_FILES_URL as string | undefined) ?? "https://hec-files.vintizfjes.workers.dev";

/** The newest hourly copy, asked of the place that stores it (hec-files GET /v1/backup/newest). null: there is none. */
export async function readHourlyCopy(): Promise<Exclude<HourlyCopy, undefined>> {
  try {
    const r = await fetch(`${FILES_WORKER}/v1/backup/newest`, {
      cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${await accessToken()}` },
    });
    if (!r.ok) return "no_answer";
    const b = (await r.json()) as { hourly?: { at?: unknown; bytes?: unknown } | null } | null;
    if (b?.hourly === null) return null;
    if (typeof b?.hourly?.at !== "string") return "no_answer";
    return { at: b.hourly.at, bytes: typeof b.hourly.bytes === "number" ? b.hourly.bytes : null };
  } catch {
    return "no_answer";
  }
}

// ------------------------------------------------------------------------------------------------- Supabase itself

const CONTROL_URL = `${getSupabaseBaseUrl()}/functions/v1/ops-control`;

/** The session's token, without waiting on a sign-in server that may be down with the database. */
async function accessToken(): Promise<string> {
  try {
    const r = await Promise.race([
      supabase.auth.getSession(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000)),
    ]);
    return r && "data" in r ? r.data.session?.access_token ?? "" : "";
  } catch {
    return "";
  }
}

async function callControl(body: Record<string, unknown>, ms: number): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const token = await accessToken();
    const r = await fetch(CONTROL_URL, {
      method: "POST",
      signal: ctl.signal,
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    let parsed: Record<string, unknown> | null = null;
    try {
      const j = await r.json();
      parsed = j && typeof j === "object" ? (j as Record<string, unknown>) : null;
    } catch { /* not JSON: a gateway page */ }
    return { status: r.status, body: parsed };
  } catch {
    return { status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

/** What the page knows about Supabase's own view, or why it does not. */
export type ViewRead =
  | { kind: "view"; view: SupabaseView }
  /** ops-control is not deployed yet (it deploys by itself after the merge). */
  | { kind: "missing" }
  /** The database did not answer, so who is asking could not be checked (and HEC_CONTROL_ADMINS is not set up). */
  | { kind: "db_silent" }
  /** The session ran out: sign in again. */
  | { kind: "signed_out" }
  /** Supabase's functions did not answer either. */
  | { kind: "no_answer" }
  | { kind: "error"; text: string };

export async function readView(): Promise<ViewRead> {
  const r = await callControl({ action: "status" }, 15_000);
  if (r.status === 200 && r.body) {
    const view = parseView(r.body);
    return view ? { kind: "view", view } : { kind: "error", text: "Supabase's answer could not be read." };
  }
  if (r.status === 404) return { kind: "missing" };
  if (r.status === 503 && r.body?.reason === "db_silent") return { kind: "db_silent" };
  if (r.status === 401) return { kind: "signed_out" };
  if (r.status === 0 || r.status >= 500) return { kind: "no_answer" };
  return { kind: "error", text: String(r.body?.error ?? `Supabase answered ${r.status}.`) };
}

/**
 * Restart the database server (about 4 minutes offline). `during`: the owner said yes a second time while a lesson is
 * recording. The function checks everything again; its answer is in words in restartAnswerWords.
 */
export async function restartDatabase(during: boolean): Promise<RestartAnswer> {
  const r = await callControl({ action: "restart", confirm: "restart", during }, 35_000);
  if (r.status === 200 && r.body) return r.body as RestartAnswer;
  if (r.status === 503 && r.body?.reason === "db_silent") {
    return { ok: false, reason: "db_silent", error: "The database is not answering, so the app could not check that you are an admin. Use Restart in Supabase this time; the Set up steps make this button work even then." };
  }
  if (r.status === 401) return { ok: false, reason: "signed_out", error: "You were signed out. Sign in again, or use Restart in Supabase." };
  if (r.status === 404) return { ok: false, reason: "missing", error: "The restart button is still being installed. Use Restart in Supabase for now." };
  if (r.status === 0) return { ok: false, reason: "supabase_silent" };
  return { ok: false, reason: "refused", status: r.status, error: String(r.body?.error ?? "") || undefined };
}

// ------------------------------------------------------------------------------------------------- the lesson server

/** The newest button press for the lesson server (ops_server_commands); undefined before its table is in. */
export async function readCommand(): Promise<CommandRow | null | undefined> {
  const { data, error } = await db.from("ops_server_commands").select("id, command, state, asked_at, taken_at, finished_at, note")
    .eq("server", "lesson-monitor").order("asked_at", { ascending: false }).limit(1);
  if (error) {
    if (isMissingFunction(error)) return undefined;
    throw new Error(errText(error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r: any = (data ?? [])[0];
  return r
    ? { id: String(r.id), command: String(r.command), state: String(r.state), askedAt: String(r.asked_at), takenAt: r.taken_at ?? null, finishedAt: r.finished_at ?? null, note: r.note ?? null }
    : null;
}

/** Ask the lesson server to do one of its buttons (it takes it within a minute, between lessons). */
export async function requestCommand(command: ServerCommand): Promise<CommandAnswer> {
  const { data, error } = await db.rpc("ops_server_command_request", { p_command: command, p_server: "lesson-monitor" });
  if (error) {
    if (isMissingFunction(error)) return { ok: false, reason: "no_control" };
    throw new Error(errText(error));
  }
  return (data ?? { ok: false }) as CommandAnswer;
}

// ------------------------------------------------------------------------------------------------- history, set-up

/** The control presses, newest first (ops_fix_log). */
export async function readControlLog(): Promise<FixLogRow[] | null> {
  const { data, error } = await db.from("ops_fix_log").select("at, action, recording_id, mic, ok, detail")
    .in("action", CONTROL_ACTIONS as unknown as string[]).order("at", { ascending: false }).limit(12);
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(errText(error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({ at: String(r.at), action: String(r.action), recordingId: r.recording_id ?? null, mic: r.mic ?? null, ok: !!r.ok, detail: r.detail ?? {} }));
}

/** The admins' user ids, for the Set up sheet's HEC_CONTROL_ADMINS (not secret: an id lets no one in). */
export async function readAdminIds(): Promise<string[]> {
  const { data, error } = await db.from("user_roles").select("user_id").eq("role", "admin");
  if (error) throw new Error(errText(error));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return [...new Set(((data ?? []) as any[]).map((r) => String(r.user_id)).filter(Boolean))].sort();
}
