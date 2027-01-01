/**
 * Admin > Control center (owner, 9 Dec 2026: "build an intuitive interface that shows me and lets me control superbase
 * and oracle vm from the admin page ... i want a real control center").
 *
 * Pure: what the two servers report in, plain words and gauges out. The owner is not an engineer: no "swap", no
 * "slot", no "replication", no commit numbers; every state says what it means and, when it needs anything, what to
 * press. The reads and calls are in src/components/admin/control/data.ts; the page is ControlCenterTab.tsx.
 *
 *   The main database   Supabase (free plan, the "Nano" server with 0.5 GB of memory). Its own figures come from
 *                       ops_db_vitals (20261210010000) every 30 s; Supabase's view of it (running / restarting,
 *                       each service's health, the machine's memory and disk) from the edge function ops-control.
 *   The lesson server   The Oracle Cloud machine that makes the lesson reports and keeps the backup copy. It checks
 *                       in every few minutes (ops_server_checkins; detail.vm carries its CPU, memory and disk).
 */
import { onOwnServer } from "../../../supabase/functions/_lib/app-host";
import { SWAP_ACT_MB, SWAP_WATCH_MB } from "./dbMemoryCheck";
import { hanoiWhen, SERVER_IDLE_STALE_MS, SERVER_WORK_STALE_MS, updateNoteWords, type ServerCheckin, type ServerUpdate } from "./lessonHealth";

export type Level = "ok" | "watch" | "act" | "wait" | "unknown";

/** Worst first: what the page leads with. */
const RANK: Record<Level, number> = { act: 0, watch: 1, wait: 2, unknown: 3, ok: 4 };
export const worst = (levels: Level[]): Level => levels.reduce<Level>((w, l) => (RANK[l] < RANK[w] ? l : w), "ok");

// ------------------------------------------------------------------------------------------------- small words

const MB = 1024 * 1024;

/** "121 MB", "1.2 GB". */
export function bytesWords(bytes: number | null | undefined): string {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1024 * MB) return `${(b / (1024 * MB)).toFixed(1)} GB`;
  return `${Math.round(b / MB)} MB`;
}

/** "45 s", "12 min", "3 h 5 min", "2 days". */
export function durationWords(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 90) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rm = m % 60;
  if (h < 48) return rm ? `${h} h ${rm} min` : `${h} h`;
  return `${Math.round(h / 24)} days`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago"; "" when there is no time. */
export function agoWords(iso: string | null | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "";
  const s = (now - t) / 1000;
  if (s < 45) return "just now";
  return `${durationWords(s)} ago`;
}

/** Supabase's names for its services, in the owner's words. */
export const SERVICE_WORDS: Record<string, string> = {
  db: "Database",
  auth: "Sign-in",
  rest: "App data",
  storage: "Files",
  realtime: "Live updates",
  pooler: "Connections",
};

// ------------------------------------------------------------------------------------------------- what comes in

/** ops_db_vitals (20261210010000). */
export interface DbVitals {
  at: string;
  sizeBytes: number;
  connections: number;
  maxConnections: number;
  active: number;
  longestS: number;
  startedAt: string | null;
  slotBehindBytes: number | null;
  slotActive: boolean | null;
  recording: number;
  uploading: number;
}

const num = (v: unknown): number | null => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export function parseVitals(raw: unknown): DbVitals | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const size = num(r.size_bytes), conns = num(r.connections), max = num(r.max_connections);
  if (size == null || conns == null || max == null) return null;
  return {
    at: String(r.at ?? ""),
    sizeBytes: size,
    connections: conns,
    maxConnections: max,
    active: num(r.active) ?? 0,
    longestS: num(r.longest_s) ?? 0,
    startedAt: typeof r.started_at === "string" ? r.started_at : null,
    slotBehindBytes: num(r.slot_behind_bytes),
    slotActive: typeof r.slot_active === "boolean" ? r.slot_active : null,
    recording: num(r.recording) ?? 0,
    uploading: num(r.uploading) ?? 0,
  };
}

/** The database server's machine, as ops-control reads it from Supabase's metrics. */
export interface Machine {
  memTotal: number | null;
  memAvailable: number | null;
  swapTotal: number | null;
  swapFree: number | null;
  load1: number | null;
  cores: number | null;
  diskSize: number | null;
  diskAvail: number | null;
}

/** ops-control's "status" answer. */
export interface SupabaseView {
  at: string;
  /** The restart key (HEC_SUPABASE_MGMT_TOKEN) is set up. */
  mgmt: boolean;
  /** The admins who may restart while the database is frozen (HEC_CONTROL_ADMINS) are set up. */
  fallback: boolean;
  /** How the caller was let in: "list" means the database did not answer. */
  how: "db" | "list";
  project: { status: string; region: string | null; version: string | null } | null;
  services: { name: string; status: string }[] | null;
  machine: Machine | null;
}

export function parseView(raw: unknown): SupabaseView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const m = r.machine && typeof r.machine === "object" ? (r.machine as Record<string, unknown>) : null;
  const p = r.project && typeof r.project === "object" ? (r.project as Record<string, unknown>) : null;
  return {
    at: String(r.at ?? ""),
    mgmt: r.mgmt === true,
    fallback: r.fallback === true,
    how: r.how === "list" ? "list" : "db",
    project: p ? { status: String(p.status ?? "UNKNOWN"), region: (p.region as string) ?? null, version: (p.version as string) ?? null } : null,
    services: Array.isArray(r.services)
      ? (r.services as { name?: unknown; status?: unknown }[]).map((s) => ({ name: String(s.name ?? ""), status: String(s.status ?? "") }))
      : null,
    machine: m
      ? {
          memTotal: num(m.memTotal), memAvailable: num(m.memAvailable), swapTotal: num(m.swapTotal), swapFree: num(m.swapFree),
          load1: num(m.load1), cores: num(m.cores), diskSize: num(m.diskSize), diskAvail: num(m.diskAvail),
        }
      : null,
  };
}

/** The lesson server's own figures (checkin.py vitals(), in its check-in's detail.vm). */
export interface ServerVitals {
  load: number | null;
  cores: number | null;
  memMb: number | null;
  memFreeMb: number | null;
  swapMb: number | null;
  diskGb: number | null;
  diskFreeGb: number | null;
  upS: number | null;
}

export function serverVitals(c: ServerCheckin | null | undefined): ServerVitals | null {
  const vm = c?.detail && typeof c.detail === "object" ? (c.detail as Record<string, unknown>).vm : null;
  if (!vm || typeof vm !== "object") return null;
  const v = vm as Record<string, unknown>;
  return {
    load: num(v.load), cores: num(v.cores), memMb: num(v.mem_mb), memFreeMb: num(v.mem_free_mb), swapMb: num(v.swap_mb),
    diskGb: num(v.disk_gb), diskFreeGb: num(v.disk_free_gb), upS: num(v.up_s),
  };
}

// ------------------------------------------------------------------------------------------------- gauges

/** One ring on a card: how full, the figure in its middle, a line under it, and whether it is a worry. */
export interface Gauge {
  key: string;
  label: string;
  /** 0..1, or null when not known (the ring is drawn empty and says so). */
  value: number | null;
  figure: string;
  sub: string;
  level: Level;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;
const byShare = (x: number, watch: number, act: number): Level => (x >= act ? "act" : x >= watch ? "watch" : "ok");

/** The free plan's database size limit. */
export const FREE_DB_LIMIT_BYTES = 500 * MB;

export function databaseGauges(v: DbVitals | null, m: Machine | null): Gauge[] {
  const out: Gauge[] = [];
  if (m && m.memTotal && m.memAvailable != null) {
    const used = clamp01((m.memTotal - m.memAvailable) / m.memTotal);
    const swapMb = m.swapTotal != null && m.swapFree != null ? Math.max(0, (m.swapTotal - m.swapFree) / MB) : 0;
    const level: Level = swapMb >= SWAP_ACT_MB ? "act" : swapMb >= SWAP_WATCH_MB ? "watch" : "ok";
    out.push({
      key: "memory", label: "Memory", value: used, figure: pct(used),
      sub: swapMb >= 1 ? `of ${bytesWords(m.memTotal)}, plus ${Math.round(swapMb)} MB borrowed from disk` : `of ${bytesWords(m.memTotal)}`,
      level,
    });
  } else {
    out.push({ key: "memory", label: "Memory", value: null, figure: "–", sub: "Not read yet", level: "unknown" });
  }
  if (v) {
    const share = clamp01(v.sizeBytes / FREE_DB_LIMIT_BYTES);
    out.push({ key: "size", label: "Size", value: share, figure: bytesWords(v.sizeBytes), sub: "of 500 MB on the free plan", level: byShare(share, 0.7, 0.9) });
    const c = v.maxConnections > 0 ? clamp01(v.connections / v.maxConnections) : 0;
    out.push({ key: "connections", label: "Connections", value: c, figure: String(v.connections), sub: `of ${v.maxConnections} allowed`, level: byShare(c, 0.75, 0.9) });
  } else {
    out.push({ key: "size", label: "Size", value: null, figure: "–", sub: "Not read yet", level: "unknown" });
    out.push({ key: "connections", label: "Connections", value: null, figure: "–", sub: "Not read yet", level: "unknown" });
  }
  return out;
}

export function serverGauges(s: ServerVitals | null): Gauge[] {
  const unknown = (key: string, label: string): Gauge => ({ key, label, value: null, figure: "–", sub: "After its next update", level: "unknown" });
  if (!s) return [unknown("cpu", "Processor"), unknown("memory", "Memory"), unknown("disk", "Disk")];
  const out: Gauge[] = [];
  if (s.load != null && s.cores) {
    const x = clamp01(s.load / s.cores);
    // A lesson keeps it at 75-80 % for most of an hour (8 Dec 2026): busy is its job, not a worry.
    out.push({ key: "cpu", label: "Processor", value: x, figure: pct(x), sub: `${s.cores} cores`, level: x >= 0.98 ? "watch" : "ok" });
  } else out.push(unknown("cpu", "Processor"));
  if (s.memMb && s.memFreeMb != null) {
    const x = clamp01((s.memMb - s.memFreeMb) / s.memMb);
    out.push({ key: "memory", label: "Memory", value: x, figure: pct(x), sub: `of ${bytesWords(s.memMb * MB)}`, level: byShare(x, 0.85, 0.95) });
  } else out.push(unknown("memory", "Memory"));
  if (s.diskGb && s.diskFreeGb != null) {
    const x = clamp01((s.diskGb - s.diskFreeGb) / s.diskGb);
    out.push({ key: "disk", label: "Disk", value: x, figure: pct(x), sub: `${Math.round(s.diskFreeGb)} GB free of ${Math.round(s.diskGb)} GB`, level: byShare(x, 0.8, 0.92) });
  } else out.push(unknown("disk", "Disk"));
  return out;
}

// ------------------------------------------------------------------------------------------------- the two servers

export interface StateWords {
  level: Level;
  /** One or two words for the badge: "Running", "Not answering". */
  badge: string;
  title: string;
  why: string;
}

const MOVING = new Set(["RESTARTING", "COMING_UP", "GOING_DOWN", "RESTORING", "UPGRADING", "RESIZING"]);
const ASLEEP = new Set(["INACTIVE", "PAUSED", "PAUSING", "PAUSE_FAILED"]);
/** How long the page says "Restarting" after its own restart, if Supabase does not say so itself. */
export const RESTART_SHOWN_MS = 8 * 60_000;
/** Answers slower than this are "slow". */
export const SLOW_MS = 1500;

export interface DatabaseInput {
  vitals: DbVitals | null;
  /** The last ops_db_vitals read failed or timed out. */
  silent: boolean;
  /** Since when it has not answered (ms epoch), when silent. */
  silentSince: number | null;
  view: SupabaseView | null;
  /** The last answer's time, measured in the browser. */
  pingMs: number | null;
  /** When the page itself asked for a restart. */
  restartedAt: number | null;
  now: number;
}

export function databaseState(i: DatabaseInput): StateWords {
  const status = i.view?.project?.status ?? null;
  const sinceRestart = i.restartedAt != null ? i.now - i.restartedAt : Infinity;
  // Supabase takes a few seconds to say "restarting": the page's own press shows it at once (first minute), and
  // after that for as long as the database is silent or not healthy yet, up to 8 minutes.
  const justRestarted = sinceRestart < 60_000 || (sinceRestart < RESTART_SHOWN_MS && (i.silent || status !== "ACTIVE_HEALTHY"));
  if ((status && MOVING.has(status)) || justRestarted) {
    return { level: "wait", badge: "Restarting", title: "The database is restarting", why: "The app is offline for about 4 minutes. This page checks again by itself; nothing to do." };
  }
  if (status && ASLEEP.has(status)) {
    return { level: "act", badge: "Paused", title: "Supabase has paused the database", why: "The app cannot work until it is restored. Open Supabase and press Restore project." };
  }
  if (i.silent) {
    const forS = i.silentSince != null ? (i.now - i.silentSince) / 1000 : null;
    const since = forS != null && forS >= 30 ? `No answer for ${durationWords(forS)}.` : "No answer in the last few seconds.";
    const sb = status === "ACTIVE_HEALTHY" ? " Supabase says the server is up, yet it does not answer: the freezes of 8 Dec looked like this." : "";
    return { level: "act", badge: "Not answering", title: "The database is not answering", why: `${since}${sb} A restart fixes it (about 4 minutes offline).` };
  }
  const m = i.view?.machine;
  const swapMb = m && m.swapTotal != null && m.swapFree != null ? Math.max(0, (m.swapTotal - m.swapFree) / MB) : 0;
  if (swapMb >= SWAP_ACT_MB) {
    return { level: "act", badge: "Out of memory", title: "The database is out of memory", why: `It is borrowing ${Math.round(swapMb)} MB of slow disk to keep going; the app slows down and can freeze. Restart it when no lesson is running.` };
  }
  const down = (i.view?.services ?? []).filter((s) => s.status && s.status !== "ACTIVE_HEALTHY");
  if (down.length) {
    const names = down.map((s) => SERVICE_WORDS[s.name] ?? s.name).join(", ");
    return { level: "watch", badge: "Part down", title: `${names} ${down.length === 1 ? "is" : "are"} not healthy`, why: "Supabase says so itself. It usually recovers within minutes; a restart helps if it does not." };
  }
  if (i.vitals && i.vitals.sizeBytes >= FREE_DB_LIMIT_BYTES * 0.9) {
    return { level: "act", badge: "Nearly full", title: "The database is nearly full", why: `It holds ${bytesWords(i.vitals.sizeBytes)} of the free plan's 500 MB. Past 500 MB Supabase makes it read-only.` };
  }
  if ((i.pingMs != null && i.pingMs >= SLOW_MS) || (i.vitals && i.vitals.longestS >= 20)) {
    const why = i.vitals && i.vitals.longestS >= 20
      ? `One request has been running for ${durationWords(i.vitals.longestS)}. Pages may wait.`
      : `It takes ${(i.pingMs! / 1000).toFixed(1)} s to answer. Pages feel slow.`;
    return { level: "watch", badge: "Slow", title: "The database is slow", why };
  }
  if (swapMb >= SWAP_WATCH_MB) {
    return { level: "watch", badge: "Short of memory", title: "The database is short of memory", why: `It is borrowing ${Math.round(swapMb)} MB of slow disk. Fine for now; past ${SWAP_ACT_MB} MB, restart it between lessons.` };
  }
  if (!i.vitals) return { level: "unknown", badge: "Checking", title: "Checking the database", why: "" };
  const answers = i.pingMs != null ? `Answers in ${Math.round(i.pingMs)} ms.` : "Answering.";
  return { level: "ok", badge: "Running", title: "The database is running", why: answers };
}

const DOING: Record<string, string> = {
  lesson: "making a lesson report",
  lark: "making Lark mic tracks",
  phone: "taking in phone recordings",
  update: "updating itself",
};

/**
 * The lesson server's state from its newest check-in. `dbSilent`: the main database is not answering. The server
 * checks in THROUGH that database, so then its silence says nothing about the server itself, and the card says so
 * instead of "not reporting" (it is probably fine, and its restart would not help).
 */
export function serverState(c: ServerCheckin | null | undefined, now: number, opts: { dbSilent?: boolean; own?: boolean } = {}): StateWords {
  const own = opts.own ?? onOwnServer();
  const waitingForDb = (last: string | null): StateWords => ({
    level: "unknown", badge: "Not known", title: "Waiting for the main database",
    why: `The lesson server reports through the main database, which is not answering.${own ? " Both are on the same machine." : " The server itself is probably fine."}${last ? ` Last heard from it ${last}.` : ""}`,
  });
  if (c === undefined) return opts.dbSilent ? waitingForDb(null) : { level: "unknown", badge: "Checking", title: "Checking the lesson server", why: "" };
  if (c === null) {
    return opts.dbSilent ? waitingForDb(null) : { level: "unknown", badge: "Not known", title: "The lesson server has not checked in yet", why: "It checks in once it runs the code from 8 Dec 2026 or later." };
  }
  const age = now - Date.parse(c.lastSeen);
  if (c.state === "stopping") {
    return { level: "act", badge: "Stopped", title: "The lesson server is switched off", why: "Its off switch is on, so no lesson report is made. Turning it back on is done on the server itself." };
  }
  const stale = c.state === "working" ? SERVER_WORK_STALE_MS : SERVER_IDLE_STALE_MS;
  if ((!Number.isFinite(age) || age > stale) && opts.dbSilent) return waitingForDb(agoWords(c.lastSeen, now) || null);
  if (!Number.isFinite(age) || age > stale) {
    return {
      level: "act", badge: "Not reporting", title: "The lesson server is not reporting",
      why: `It last said something ${agoWords(c.lastSeen, now) || "a while ago"}. If it was mid-lesson it may still be busy; ${own ? "otherwise ask Claude to look (the database is on the same machine, so restarting it takes the app offline)" : "otherwise restart it from Oracle Cloud (Compute > Instances > Reboot)"}.`,
    };
  }
  if (c.state === "working") {
    const doing = DOING[String(c.detail?.doing ?? "lesson")] ?? DOING.lesson;
    return { level: "ok", badge: "Working", title: `The lesson server is ${doing}`, why: "Its buttons wait until it finishes." };
  }
  return { level: "ok", badge: "Running", title: "The lesson server is running", why: "Between lessons, waiting for the next one." };
}

/** The line at the top of the page. */
export function overallWords(levels: Level[]): { level: Level; title: string } {
  const acts = levels.filter((l) => l === "act").length;
  if (acts) return { level: "act", title: acts === 1 ? "One thing needs you" : `${acts} things need you` };
  const w = worst(levels);
  if (w === "watch") return { level: "watch", title: "Running, with something to watch" };
  if (w === "wait") return { level: "wait", title: "Restarting, back in a few minutes" };
  if (levels.every((l) => l === "unknown")) return { level: "unknown", title: "Checking…" };
  return { level: "ok", title: "Everything is running" };
}

// ------------------------------------------------------------------------------------------------- the buttons

/**
 * test_backup (12 Dec 2026, owner: "how can i test to see that i can run the site safely if superbase goes down or locks
 * me out?"): the lesson server rebuilds the school from last night's backup in a throwaway database and checks it
 * (standby/db_backup.py --retest). The result goes to Admin > Fix it, under the database backup.
 */
export type ServerCommand = "restart_monitor" | "restart_backup" | "fresh_copy" | "reboot" | "test_backup" | "run_backup" | "sync_gdrive";

export interface CommandText {
  label: string;
  description: string;
  confirmTitle: string;
  confirmBody: string;
  confirmAction: string;
  busy: string;
  tone: "confirm" | "danger";
  /** Asks "are you sure?" first. Only the ones that interrupt something or replace something do (apple-design:
   *  a confirmation for every press trains people to click through). The others are refused while a lesson is
   *  being worked on anyway. */
  confirm: boolean;
}

export const COMMAND_TEXT: Record<ServerCommand, CommandText> = {
  restart_monitor: {
    label: "Restart the lesson monitor",
    description: "When reports wait and nothing moves. It carries on where it left off.",
    confirmTitle: "Restart the lesson monitor?",
    confirmBody: "The program that makes lesson reports starts again, between lessons only. Nothing is lost: it carries on where it left off. Takes a few seconds.",
    confirmAction: "Restart it",
    busy: "Asking…",
    tone: "confirm",
    confirm: false,
  },
  restart_backup: {
    label: "Restart the backup copy",
    description: "When the backup copy says it needs a look.",
    confirmTitle: "Restart the backup copy?",
    confirmBody: "The copy of the database on the lesson server starts again and catches up by itself. The main database is not touched.",
    confirmAction: "Restart it",
    busy: "Asking…",
    tone: "confirm",
    confirm: false,
  },
  fresh_copy: {
    label: "Make a fresh backup copy",
    description: "Copies the whole database again, in about a minute.",
    confirmTitle: "Make a fresh backup copy?",
    confirmBody: "The backup copy is made again from the start, in about a minute. It waits while a lesson is recording. The main database is only read.",
    confirmAction: "Make it",
    busy: "Asking…",
    tone: "confirm",
    confirm: true,
  },
  // No "are you sure?": it interrupts nothing and replaces nothing, and it is refused while a lesson is worked on.
  run_backup: {
    label: "Make a nightly backup now",
    description: "Makes a fresh database backup now and sends it to Cloudflare R2 and Google Drive (when set up). Takes a few minutes, between lessons only.",
    confirmTitle: "Make a nightly backup now?",
    confirmBody: "The lesson server reads a fresh snapshot of the database, stores it in Cloudflare R2 and Google Drive, and runs the restore check. It runs between lessons only.",
    confirmAction: "Back up now",
    busy: "Asking…",
    tone: "confirm",
    confirm: false,
  },
  sync_gdrive: {
    label: "Upload backup to Google Drive",
    description: "Encrypts the newest database backup on the lesson server and uploads it to Google Drive. Takes about a minute, between lessons only.",
    confirmTitle: "Upload backup to Google Drive?",
    confirmBody: "The lesson server encrypts its newest database backup with your age key and uploads it to Google Drive (making a fresh backup first if none is recent).",
    confirmAction: "Upload now",
    busy: "Asking…",
    tone: "confirm",
    confirm: false,
  },
  test_backup: {
    label: "Test last night's backup",
    description: "Rebuilds the school from last night's copy on the lesson server and checks sign-in, class lists and bills. Takes about 3 minutes and does not touch the live database.",
    confirmTitle: "Test last night's backup?",
    confirmBody: "The lesson server rebuilds the school from last night's copy in a throwaway database, then checks that sign-in works and that an admin, a teacher and a student account see what they should. It takes about 3 minutes, between lessons only. The live database is not touched.",
    confirmAction: "Test it",
    busy: "Asking…",
    tone: "confirm",
    confirm: false,
  },
  reboot: {
    label: "Restart the whole server",
    description: "The last resort, when nothing else helps. Back in about 3 minutes.",
    confirmTitle: "Restart the whole lesson server?",
    confirmBody: onOwnServer()
      ? "The machine turns off and on again, between lessons only. The main database and sign-in are on it too, so the whole app is offline for everyone for those minutes."
      : "The machine turns off and on again, between lessons only. Reports and the backup copy pause for about 3 minutes and then carry on by themselves.",
    confirmAction: "Restart the server",
    busy: "Asking…",
    tone: "danger",
    confirm: true,
  },
};

export const isCommand = (s: string): s is ServerCommand => s in COMMAND_TEXT;

export interface CommandAnswer {
  ok?: boolean;
  already?: boolean;
  reason?: string | null;
  doing?: string;
  command?: string;
  state?: string;
}

/** What the server function answered to a press, in words. */
export function commandAnswerWords(a: CommandAnswer | null | undefined): { ok: boolean; text: string } {
  if (!a) return { ok: false, text: "No answer. Press again in a minute." };
  if (a.ok) {
    return a.already
      ? { ok: true, text: a.state === "taken" ? "Already asked; the server is doing it now." : "Already asked; the server takes it within a minute." }
      : { ok: true, text: "Asked. The server takes it within a minute, between lessons." };
  }
  switch (a.reason) {
    case "busy":
      return { ok: false, text: `The server is ${DOING[String(a.doing ?? "lesson")] ?? DOING.lesson}. Press again when it finishes (usually within the hour).` };
    case "other_open": {
      const other = a.command && isCommand(a.command) ? COMMAND_TEXT[a.command].label : "Another button";
      return { ok: false, text: `${other} is still on its way. Wait for it, then press again.` };
    }
    case "updating":
      return { ok: false, text: "An update is on its way to the server. Press again after it." };
    case "stopped":
      return { ok: false, text: "The server's off switch is on, so it takes no buttons." };
    case "not_reporting":
      return { ok: false, text: "The server has not reported for 20 minutes, so it cannot take this. Restart it from Oracle Cloud if it stays silent." };
    case "never_checked_in":
      return { ok: false, text: "The server has never checked in, so it cannot take this yet." };
    case "no_control":
      return { ok: false, text: "The server needs one update before these buttons work: press Update the server first." };
    default:
      return { ok: false, text: `Not done (${a.reason ?? "no reason given"}).` };
  }
}

/** ops_server_commands' newest row. */
export interface CommandRow {
  id: string;
  command: string;
  state: string;
  askedAt: string;
  takenAt: string | null;
  finishedAt: string | null;
  note: string | null;
}

const NOTE_WORDS: Record<string, string> = {
  no_answer: "the server never said how it went",
  helper_missing: "the server's helper is not running; press Update the server",
  restart_failed: "the restart did not start",
  backup_restart_failed: "the backup copy did not start again",
  copy_failed: "the backup copy did not start",
  no_backup: "the backup copy is not set up on the server",
  unknown_command: "the server does not know this button yet; press Update the server",
  not_taken: "the server was busy for 30 minutes",
  no_test: "the server needs one update before it can run this test; press Update the server",
  test_failed: "the test did not start on the server",
  no_backup_unit: "the server needs one update before it can run this backup; press Update the server",
  backup_failed: "the database backup did not start on the server",
  no_gdrive: "the server needs one update before it can upload to Google Drive; press Update the server",
  gdrive_failed: "the Google Drive upload did not start on the server",
};

/** How long after "testing" the page still says the result is on its way (the test takes about 3 minutes). */
export const TEST_RESULT_SOON_MS = 5 * 60_000;

/** The newest button press, while it matters (on its way, or finished in the last 2 hours). Null otherwise. */
export function commandProgress(row: CommandRow | null | undefined, now: number): { level: Level; text: string } | null {
  if (!row || !isCommand(row.command)) return null;
  const label = COMMAND_TEXT[row.command].label;
  if (row.state === "waiting") return { level: "wait", text: `${label}: waiting for the server. It takes it within a minute, between lessons.` };
  if (row.state === "taken") return { level: "wait", text: `${label}: the server is doing it now.` };
  const end = Date.parse(row.finishedAt ?? row.askedAt);
  if (!Number.isFinite(end) || now - end > 2 * 3600_000) return null;
  const when = agoWords(row.finishedAt ?? row.askedAt, now);
  if (row.state === "done") {
    // The server answers "testing" / "backing_up" / "syncing_gdrive" when the job has started, not when it has finished: say where its result shows.
    if (row.note === "testing") {
      const soon = now - end < TEST_RESULT_SOON_MS;
      return { level: "ok", text: `${label}: started ${when}. ${soon ? "The result shows in Fix it, under the database backup, in about 3 minutes." : "Its result is in Fix it, under the database backup."}` };
    }
    if (row.note === "backing_up") {
      const soon = now - end < TEST_RESULT_SOON_MS;
      return { level: "ok", text: `${label}: started ${when}. ${soon ? "The backup and Google Drive lines update in a few minutes." : "Its result is shown on the database backup line."}` };
    }
    if (row.note === "syncing_gdrive") {
      const soon = now - end < TEST_RESULT_SOON_MS;
      return { level: "ok", text: `${label}: started ${when}. ${soon ? "The Google Drive backup line turns green in about a minute." : "Its result is shown on the Google Drive backup line."}` };
    }
    const extra = row.note === "copying" ? " The backup line turns green once the new copy is live." : row.note === "rebooting" ? " It is back once it checks in again." : "";
    return { level: "ok", text: `${label}: done ${when}.${extra}` };
  }
  if (row.state === "expired") return { level: "watch", text: `${label}: not taken (${NOTE_WORDS.not_taken}). Press again.` };
  return { level: "act", text: `${label} did not work ${when}: ${NOTE_WORDS[row.note ?? ""] ?? row.note ?? "no reason given"}.` };
}

/** The newest "Update the server" (ops_server_updates), while it matters: on its way, or finished in the last 2 hours. */
export function updateProgress(u: ServerUpdate | null | undefined, now: number): { level: Level; text: string } | null {
  if (!u) return null;
  if (u.state === "waiting") return { level: "wait", text: "Update the server: waiting for the server. It starts between lessons." };
  if (u.state === "taken") return { level: "wait", text: "Update the server: updating now. This takes a few minutes; lessons are not interrupted." };
  const end = Date.parse(u.finishedAt ?? u.askedAt);
  if (!Number.isFinite(end) || now - end > 2 * 3600_000) return null;
  const when = agoWords(u.finishedAt ?? u.askedAt, now);
  if (u.state === "done") return { level: "ok", text: u.note === "already" ? `Update the server: it already had the newest version (${when}).` : `Update the server: updated ${when}.` };
  if (u.state === "expired") return { level: "watch", text: "Update the server: the server did not pick it up. Press again." };
  return { level: "act", text: `Update the server did not work ${when}: ${updateNoteWords(u.note)}.` };
}

export interface RestartAnswer {
  ok?: boolean;
  reason?: string;
  recording?: number;
  uploading?: number;
  status?: number | string;
  error?: string;
}

/** What ops-control answered to "restart", in words. needsYes: a lesson is on; the page asks a second time. */
export function restartAnswerWords(a: RestartAnswer | null | undefined): { ok: boolean; text: string; needsYes?: boolean } {
  if (!a) return { ok: false, text: "No answer from Supabase. Use Restart in Supabase instead." };
  if (a.ok) return { ok: true, text: "Restarting. The app is offline for about 4 minutes; this page checks again by itself." };
  switch (a.reason) {
    case "lesson_now": {
      const parts = [a.recording ? `${a.recording} lesson${a.recording === 1 ? " is" : "s are"} recording` : "", a.uploading ? `${a.uploading} Lark upload${a.uploading === 1 ? " is" : "s are"} moving` : ""].filter(Boolean);
      return { ok: false, needsYes: true, text: `${parts.join(" and ")} right now. The laptop keeps the audio and sends it after the restart, but uploads pause for about 4 minutes.` };
    }
    case "already_restarting":
      return { ok: false, text: "Supabase is already restarting it. Wait a few minutes." };
    case "just_restarted":
      return { ok: false, text: "It was restarted less than 10 minutes ago. Give it a few minutes before trying again." };
    case "asleep":
      return { ok: false, text: "The project is paused, not frozen. Open Supabase and press Restore project." };
    case "no_token":
      return { ok: false, text: "The restart button is not set up yet. Use Restart in Supabase for now, or set it up below." };
    case "refused":
      return { ok: false, text: `Supabase refused the restart (${a.status ?? "no code"}). Use Restart in Supabase instead.` };
    case "supabase_silent":
      return { ok: false, text: "Supabase did not answer. Use Restart in Supabase instead." };
    default:
      return { ok: false, text: a.error ?? "Not restarted." };
  }
}

/** The database restart's words (ops-control "restart"). Asks first: the whole app is offline for everyone. */
export const DB_RESTART_TEXT = {
  label: "Restart the database",
  description: "About 4 minutes offline for everyone. For a freeze, or when it is out of memory.",
  confirmTitle: "Restart the database?",
  confirmBody: "The whole app goes offline for about 4 minutes, for everyone: teachers, parents and the reception TV. Nothing is lost. A lesson that is recording keeps its audio on the laptop and sends it afterwards.",
  confirmAction: "Restart it",
  busy: "Restarting…",
  lessonTitle: "A lesson is on. Restart anyway?",
  lessonAction: "Restart anyway",
  keep: "Keep it running",
} as const;

/** Where the database lives, in plain words. */
const REGION_WORDS: Record<string, string> = {
  "ap-southeast-1": "Singapore",
  "ap-southeast-2": "Sydney",
  "ap-northeast-1": "Tokyo",
  "ap-northeast-2": "Seoul",
  "ap-south-1": "Mumbai",
  "us-east-1": "North Virginia",
  "us-west-1": "North California",
  "eu-central-1": "Frankfurt",
  "eu-west-1": "Ireland",
  "eu-west-2": "London",
};

/** "Supabase · Singapore · free plan" (the card's second line). */
export function databasePlace(view: SupabaseView | null): string {
  const region = view?.project?.region ? REGION_WORDS[view.project.region] ?? view.project.region : "";
  return ["Supabase", region, "free plan"].filter(Boolean).join(" · ");
}

/** "Oracle Cloud · 4 cores · 24 GB" from its own figures. */
export function serverPlace(s: ServerVitals | null): string {
  const parts = ["Oracle Cloud"];
  if (s?.cores) parts.push(`${s.cores} cores`);
  // The machine reports a little less than its size (the system keeps some): 23,998 MB is the 24 GB machine.
  if (s?.memMb) parts.push(`${Math.ceil(s.memMb / 1024)} GB`);
  return parts.join(" · ");
}

/** "None" / "1 lesson recording, 2 Lark uploads moving". */
export function lessonNowWords(v: DbVitals | null): string {
  if (!v) return "Not known";
  const parts = [
    v.recording ? `${v.recording} lesson${v.recording === 1 ? "" : "s"} recording` : "",
    v.uploading ? `${v.uploading} Lark upload${v.uploading === 1 ? "" : "s"} moving` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "None";
}

/** "5 h 12 min (since 04:17)" for how long the database server has run since its last restart. */
export function runningForWords(startedAt: string | null | undefined, now: number): string {
  const t = startedAt ? Date.parse(startedAt) : NaN;
  if (!Number.isFinite(t)) return "Not known";
  return `${durationWords((now - t) / 1000)} (since ${hanoiWhen(startedAt, now)})`;
}

/**
 * The backup copy's line in the control center: its own words (standbyCheck.ts) are kept, and its "what to do" now
 * points at this page's two buttons instead of asking for help.
 */
export function standbyFixWords(level: string): string | null {
  if (level !== "act") return null;
  return "Press Restart the backup copy. If it is still red 10 minutes later, press Make a fresh backup copy.";
}

/** The badge colour of a level. */
export function levelTone(level: Level): "success" | "warn" | "danger" | "neutral" {
  return level === "ok" ? "success" : level === "watch" ? "warn" : level === "act" ? "danger" : "neutral";
}

/** Is the restart button ready (both settings in Supabase)? What the Set up sheet still needs. */
export function setupWords(view: SupabaseView | null): { ready: boolean; key: boolean; admins: boolean; text: string } {
  const key = !!view?.mgmt, admins = !!view?.fallback;
  if (!view) return { ready: false, key, admins, text: "Not known yet" };
  if (key && admins) return { ready: true, key, admins, text: "Ready, even while the database is frozen" };
  if (key) return { ready: false, key, admins, text: "Ready, but not while the database is frozen" };
  return { ready: false, key, admins, text: "Not set up" };
}

// ------------------------------------------------------------------------------------------------- the history

/** The control actions the page lists (ops_fix_log). */
export const CONTROL_ACTIONS = ["db_restart", "server_control", "server_control_done", "server_update", "server_update_done", "gdrive_config_save"] as const;

const ACTION_WORDS: Record<string, string> = {
  db_restart: "Restart the database",
  server_update: "Update the server",
  server_update_done: "The server's update",
  gdrive_config_save: "Google Drive backup settings",
};

/** "Restart the backup copy", "Asked" for a control log row. */
export function controlLogWords(row: { at: string; action: string; ok: boolean; detail: Record<string, unknown> }, now: number): { when: string; what: string; result: string; ok: boolean } {
  const d = row.detail ?? {};
  const cmd = typeof d.command === "string" ? d.command : "";
  const reason = typeof d.reason === "string" ? d.reason : undefined;
  const when = hanoiWhen(row.at, now);
  if (row.action === "server_control" || row.action === "server_control_done") {
    const what = isCommand(cmd) ? COMMAND_TEXT[cmd].label : "A server button";
    if (row.action === "server_control") {
      return { when, what, ok: row.ok, result: row.ok ? "Asked" : commandAnswerWords({ ok: false, reason, doing: typeof d.doing === "string" ? d.doing : undefined }).text };
    }
    const okWords = reason === "copying" ? "Started a fresh copy"
      : reason === "rebooting" ? "Restarting"
      : reason === "testing" ? "Started the test"
      : reason === "backing_up" ? "Started the backup"
      : reason === "syncing_gdrive" ? "Started the Google Drive upload"
      : "Done";
    return { when, what, ok: row.ok, result: row.ok ? okWords : (NOTE_WORDS[reason ?? ""] ?? reason ?? "Did not work").replace(/^./, (c) => c.toUpperCase()) };
  }
  if (row.action === "db_restart") {
    const how = d.how === "list" ? " while it was not answering" : "";
    return { when, what: ACTION_WORDS.db_restart, ok: row.ok, result: row.ok ? `Restarted${how}` : restartAnswerWords({ ok: false, reason, recording: num(d.recording) ?? 0, uploading: num(d.uploading) ?? 0, status: d.status as number }).text };
  }
  if (row.action === "gdrive_config_save") {
    return { when, what: ACTION_WORDS.gdrive_config_save, ok: row.ok, result: d.mode === "off" ? "Cleared" : row.ok ? "Saved" : reason ?? "Not saved" };
  }
  return { when, what: ACTION_WORDS[row.action] ?? row.action, ok: row.ok, result: row.ok ? "Done" : reason ?? "Not done" };
}

// ------------------------------------------------------------------------------------------------- the response-time line

/** The last answers' times, newest last, at most `keep`. */
export function pushPing(list: number[], ms: number, keep = 24): number[] {
  const next = [...list, Math.max(0, Math.round(ms))];
  return next.length > keep ? next.slice(next.length - keep) : next;
}

/** Points for a small line of the answer times (0..w, 0..h, higher = slower), with a floor so a calm line is flat. */
export function sparkPoints(list: number[], w: number, h: number, floorMs = 400): string {
  if (list.length < 2) return "";
  const max = Math.max(floorMs, ...list);
  const step = w / (list.length - 1);
  return list.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 2) - 1).toFixed(1)}`).join(" ");
}
