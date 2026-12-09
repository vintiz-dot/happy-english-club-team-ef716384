// Admin > Control center's line to Supabase: the pure parts of supabase/functions/ops-control (owner, 9 Dec 2026).
// Who may restart while the database is frozen, what the metrics say about the database server, and when a restart
// is refused.
import { describe, expect, test } from "bun:test";
import {
  adminList, jwtClaims, listedAdmin, parseMachine, pickServices, restartVerdict, RESTART_GAP_MS, SERVICES, type RestartAsk,
} from "../supabase/functions/_lib/ops-control.ts";

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const token = (payload: Record<string, unknown>) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.c2lnbmF0dXJl`;
const ID = "0f5e7c1a-2b3c-4d5e-8f90-a1b2c3d4e5f6";
const OTHER = "11111111-2222-4333-8444-555555555555";
const NOW = Date.parse("2026-12-09T18:00:00Z");

describe("the session token", () => {
  test("a signed-in user's token gives its user id and expiry", () => {
    expect(jwtClaims(token({ sub: ID, role: "authenticated", exp: 1_900_000_000 }))).toEqual({ sub: ID, exp: 1_900_000_000, role: "authenticated" });
  });
  test("the user id is compared in lower case", () => {
    expect(jwtClaims(token({ sub: ID.toUpperCase(), role: "authenticated", exp: 1 }))?.sub).toBe(ID);
  });
  test("the public key and the service key are not a person", () => {
    expect(jwtClaims(token({ role: "anon", exp: 1_900_000_000 }))).toBeNull();
    expect(jwtClaims(token({ role: "service_role", exp: 1_900_000_000 }))).toBeNull();
  });
  test("anything else is refused", () => {
    expect(jwtClaims(token({ sub: "not-a-uuid", role: "authenticated", exp: 1 }))).toBeNull();
    expect(jwtClaims(token({ sub: ID, role: "authenticated", exp: "soon" }))).toBeNull();
    expect(jwtClaims(token({ sub: ID, role: "authenticated" }))).toBeNull();
    expect(jwtClaims("two.parts")).toBeNull();
    expect(jwtClaims("a.%%%.c")).toBeNull();
    expect(jwtClaims("")).toBeNull();
  });
});

describe("the admins let in while the database is frozen", () => {
  test("the list keeps ids only, in lower case, whatever separates them", () => {
    expect([...adminList(` ${ID.toUpperCase()},\n${OTHER}  nonsense, ,`)]).toEqual([ID, OTHER]);
    expect(adminList(undefined).size).toBe(0);
    expect(adminList("").size).toBe(0);
  });
  test("a listed admin with a token that has not run out is let in", () => {
    const list = adminList(ID);
    expect(listedAdmin({ sub: ID, exp: NOW / 1000 + 600, role: "authenticated" }, list, NOW)).toBe(true);
  });
  test("an expired token, someone not listed, or no token is not", () => {
    const list = adminList(ID);
    expect(listedAdmin({ sub: ID, exp: NOW / 1000 - 1, role: "authenticated" }, list, NOW)).toBe(false);
    expect(listedAdmin({ sub: OTHER, exp: NOW / 1000 + 600, role: "authenticated" }, list, NOW)).toBe(false);
    expect(listedAdmin(null, list, NOW)).toBe(false);
    expect(listedAdmin({ sub: ID, exp: NOW / 1000 + 600, role: "authenticated" }, adminList(""), NOW)).toBe(false);
  });
});

describe("the database server's machine (Supabase's metrics text)", () => {
  const text = [
    "# HELP node_memory_MemTotal_bytes Memory information field MemTotal_bytes.",
    'node_memory_MemTotal_bytes{service_type="db"} 4.2e+08',
    'node_memory_MemAvailable_bytes{service_type="db"} 6.0e+07',
    "node_memory_SwapTotal_bytes 1073741824",
    "node_memory_SwapFree_bytes 1.5e+08",
    'node_load1{service_type="db"} 1.75',
    'node_cpu_seconds_total{cpu="0",mode="idle"} 1000',
    'node_cpu_seconds_total{cpu="0",mode="user"} 50',
    'node_cpu_seconds_total{cpu="1",mode="idle"} 990',
    'node_filesystem_size_bytes{device="/dev/root",mountpoint="/"} 1.0e+10',
    'node_filesystem_avail_bytes{device="/dev/root",mountpoint="/"} 4.0e+09',
    'node_filesystem_size_bytes{device="/dev/nvme1n1",mountpoint="/data"} 8.0e+09',
    'node_filesystem_avail_bytes{device="/dev/nvme1n1",mountpoint="/data"} 7.0e+09',
  ].join("\n");
  test("memory, borrowed disk, load, cores, and the database's own disk", () => {
    expect(parseMachine(text)).toEqual({
      memTotal: 4.2e8, memAvailable: 6e7, swapTotal: 1073741824, swapFree: 1.5e8, load1: 1.75, cores: 2, diskSize: 8e9, diskAvail: 7e9,
    });
  });
  test("without a /data disk it reads the root disk", () => {
    const m = parseMachine(text.split("\n").filter((l) => !l.includes("/data")).join("\n"));
    expect(m.diskSize).toBe(1e10);
    expect(m.diskAvail).toBe(4e9);
  });
  test("figures that are not there are null, not 0", () => {
    expect(parseMachine("")).toEqual({ memTotal: null, memAvailable: null, swapTotal: null, swapFree: null, load1: null, cores: null, diskSize: null, diskAvail: null });
  });
});

describe("when a restart may go ahead", () => {
  const ask = (o: Partial<RestartAsk> = {}): RestartAsk => ({
    hasToken: true, projectStatus: "ACTIVE_HEALTHY", lastRestartAt: null, recording: 0, uploading: 0, during: false, nowMs: NOW, ...o,
  });
  test("an ordinary restart goes ahead", () => {
    expect(restartVerdict(ask())).toEqual({ go: true });
  });
  test("not without the key", () => {
    expect(restartVerdict(ask({ hasToken: false }))).toEqual({ go: false, reason: "no_token" });
  });
  test("not while Supabase is already restarting it", () => {
    for (const s of ["RESTARTING", "COMING_UP", "GOING_DOWN", "RESTORING", "UPGRADING", "RESIZING"]) {
      expect(restartVerdict(ask({ projectStatus: s }))).toMatchObject({ go: false, reason: "already_restarting", status: s });
    }
  });
  test("a paused project is restored, not restarted", () => {
    expect(restartVerdict(ask({ projectStatus: "INACTIVE" }))).toMatchObject({ go: false, reason: "asleep" });
    expect(restartVerdict(ask({ projectStatus: "PAUSED" }))).toMatchObject({ go: false, reason: "asleep" });
  });
  test("not twice within 10 minutes", () => {
    expect(restartVerdict(ask({ lastRestartAt: new Date(NOW - 5 * 60_000).toISOString() }))).toEqual({ go: false, reason: "just_restarted" });
    expect(restartVerdict(ask({ lastRestartAt: new Date(NOW - RESTART_GAP_MS - 1000).toISOString() }))).toEqual({ go: true });
  });
  test("a lesson recording or a Lark upload moving asks the owner a second time", () => {
    expect(restartVerdict(ask({ recording: 1 }))).toEqual({ go: false, reason: "lesson_now", recording: 1, uploading: 0 });
    expect(restartVerdict(ask({ uploading: 2 }))).toEqual({ go: false, reason: "lesson_now", recording: 0, uploading: 2 });
    expect(restartVerdict(ask({ recording: 1, during: true }))).toEqual({ go: true });
  });
  test("a frozen database that cannot say what is recording is restarted: that is what the button is for", () => {
    expect(restartVerdict(ask({ recording: null, uploading: null, lastRestartAt: null, projectStatus: null }))).toEqual({ go: true });
  });
});

describe("Supabase's services", () => {
  test("only the six the page shows, in its order, with the status Supabase gives", () => {
    const body = [
      { name: "storage", healthy: true, status: "ACTIVE_HEALTHY" },
      { name: "db", healthy: false, status: "UNHEALTHY" },
      { name: "functions", status: "ACTIVE_HEALTHY" },
      { name: "auth", healthy: true },
      { name: "pooler", healthy: false },
    ];
    expect(pickServices(body)).toEqual([
      { name: "db", status: "UNHEALTHY" },
      { name: "auth", status: "ACTIVE_HEALTHY" },
      { name: "storage", status: "ACTIVE_HEALTHY" },
      { name: "pooler", status: "UNHEALTHY" },
    ]);
    expect(SERVICES).toEqual(["db", "auth", "rest", "storage", "realtime", "pooler"]);
  });
  test("an answer that is not a list is no answer", () => {
    expect(pickServices({ message: "Unauthorized" })).toBeNull();
    expect(pickServices(null)).toBeNull();
  });
});
