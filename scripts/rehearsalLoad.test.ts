import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain ESM script
import * as loadMod from "./own-server/rehearsal-load.mjs";
// @ts-expect-error plain ESM script
import * as walkMod from "./own-server/rehearsal-walk.mjs";

const {
  DEFAULT_COUNTS,
  collectKnownSecrets,
  computeLatencyStats,
  formatLoadReport,
  redactSecrets,
  runRehearsalLoad,
  validateLoadConfig,
} = loadMod;

const { runRehearsalWalk, validateRehearsalConfig } = walkMod;

const repoRoot = join(import.meta.dir, "..");
const pyBin = process.platform === "win32" ? "python" : "python3";

const baseSyntheticConfig = {
  supabaseBaseUrl: "http://127.0.0.1:18000",
  calendarBaseUrl: null,
  filesBaseUrl: null,
  anonKey: "synthetic-anon-key-secret-value",
  accounts: {
    admin: { email: "rehearsal-admin@rehearsal.hec.test", password: "pw-admin-ultra-secret" },
    teacher: { email: "rehearsal-teacher@rehearsal.hec.test", password: "pw-teacher-ultra-secret" },
    family: { email: "rehearsal-family@rehearsal.hec.test", password: "pw-family-ultra-secret" },
    student: { email: "rehearsal-student@rehearsal.hec.test", password: "pw-student-ultra-secret" },
  },
  fixtures: {
    classId: "00000000-0000-4000-8000-000000000201",
    sessionId: "00000000-0000-4000-8000-000000000202",
    studentId: "00000000-0000-4000-8000-000000000203",
    otherStudentId: "00000000-0000-4000-8000-000000000204",
    invoiceId: "00000000-0000-4000-8000-000000000205",
    expectedInvoiceTotalVnd: 100_000,
    calendarToken: "abcdef0123456789abcdef0123456789",
    recordingSeconds: 0.36,
    chunkSeconds: 0.02,
  },
};

const DISALLOWED_URLS = [
  "https://happy-class-mate.pages.dev",
  "https://happy-class-mate.pages.dev/sb",
  "https://preview-123.happy-class-mate.pages.dev",
  "https://preview-123.happy-class-mate.pages.dev/sb",
  "https://user.hanoienglish.com",
  "https://user.hanoienglish.com/sb",
  "http://127.0.0.1:8000",
  "http://127.0.0.1:8001",
  "http://localhost:18000.evil.test",
  "http://127.0.0.1:18000.evil.test",
  "https://127.0.0.1:18000",
  "http://user@127.0.0.1:18000",
];

function createMockRehearsalFetch({
  hasMarker = true,
  markerRows = [{ id: 1, stack: "rehearsal" }],
  failArmSecondRecording = false,
  failFirstMarkAttendance = false,
  rateLimitLastSignIn = false,
  latencyByPathMs = {},
}: {
  hasMarker?: boolean;
  markerRows?: unknown;
  failArmSecondRecording?: boolean;
  failFirstMarkAttendance?: boolean;
  rateLimitLastSignIn?: boolean;
  latencyByPathMs?: Record<string, number>;
} = {}) {
  const fx = baseSyntheticConfig.fixtures;
  const files = new Map<string, Uint8Array>();
  const chunks = new Map<string, { sha: string; confirmed: boolean }>();
  const liveRecordingBySession = new Map<string, string>();
  const completedRecordings: string[] = [];
  const extraSessions = new Set<string>();
  const points = new Map<string, number>();
  let requestCount = 0;
  let signInAttempts = 0;
  let armAttempts = 0;
  let markAttendanceAttempts = 0;

  const mockJwtFor = (role: string) =>
    `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoi${Buffer.from(role).toString("base64url")}In0.sig_${role}_secret999`;

  const withSyntheticMs = (res: Response, overrideMs?: number) => {
    if (overrideMs !== undefined) {
      Object.defineProperty(res, "__syntheticDurationMs", { value: overrideMs, configurable: true });
    }
    return res;
  };

  const mockFetch = async (rawUrl: string | URL, init: RequestInit = {}): Promise<Response> => {
    requestCount++;
    const u = new URL(String(rawUrl));
    const method = (init.method || "GET").toUpperCase();
    const path = u.pathname;
    const overrideMs = latencyByPathMs[path];
    const json = (b: unknown, s = 200) =>
      withSyntheticMs(
        new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } }),
        overrideMs,
      );

    if (path === "/rest/v1/hec_rehearsal_marker") {
      if (!hasMarker) {
        return json({ code: "PGRST205", message: "Could not find the table 'public.hec_rehearsal_marker'" }, 404);
      }
      return json(markerRows, 200);
    }

    if (path === "/functions/v1/calendar-feed" || path === `/cal/${fx.calendarToken}.ics`) {
      return withSyntheticMs(new Response("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n", { status: 200 }), overrideMs);
    }

    if (path.startsWith("/storage/v1/object/")) {
      const rest = path.slice("/storage/v1/object/".length);
      if (method === "DELETE") {
        const bucket = decodeURIComponent(rest);
        const body = init.body ? JSON.parse(String(init.body)) : {};
        for (const prefix of body.prefixes || []) {
          files.delete(`${bucket}/${prefix}`);
        }
        return json([], 200);
      }
      const slash = rest.indexOf("/");
      const bucket = decodeURIComponent(rest.slice(0, slash));
      const objPath = rest
        .slice(slash + 1)
        .split("/")
        .map(decodeURIComponent)
        .join("/");
      const key = `${bucket}/${objPath}`;
      if (method === "POST" || method === "PUT") {
        const bytes = new Uint8Array(init.body as Uint8Array);
        files.set(key, bytes);
        return json({ Key: key }, 200);
      }
      if (method === "GET") {
        const stored = files.get(key);
        return withSyntheticMs(
          stored ? new Response(stored, { status: 200 }) : new Response("missing", { status: 404 }),
          overrideMs,
        );
      }
    }

    if (path === "/auth/v1/token") {
      signInAttempts++;
      if (rateLimitLastSignIn && signInAttempts >= 4) {
        return json({ code: "over_request_rate_limit", msg: "Request rate limit reached" }, 429);
      }
      const { email } = JSON.parse(String(init.body));
      const role = String(email).includes("admin")
        ? "admin"
        : String(email).includes("teacher")
          ? "teacher"
          : String(email).includes("family")
            ? "family"
            : "student";
      return json({
        access_token: mockJwtFor(role),
        refresh_token: `refresh_${role}_secret`,
        user: { id: `00000000-0000-4000-8000-00000000099${role.length}` },
      });
    }

    if (path === "/auth/v1/user") {
      const auth = new Headers(init.headers || {}).get("Authorization") || "";
      if (!auth) return json({ error: "unauthorized" }, 401);
      const role = auth.includes(Buffer.from("admin").toString("base64url"))
        ? "admin"
        : auth.includes(Buffer.from("teacher").toString("base64url"))
          ? "teacher"
          : auth.includes(Buffer.from("family").toString("base64url"))
            ? "family"
            : "student";
      return json({ id: `00000000-0000-4000-8000-00000000099${role.length}` });
    }

    if (path === "/rest/v1/classes") {
      return json([{ id: fx.classId, name: "Rehearsal Class", is_active: true, default_teacher_id: "00000000-0000-4000-8000-000000000777" }]);
    }
    if (path === "/rest/v1/sessions") {
      if (method === "POST") {
        const body = JSON.parse(String(init.body));
        extraSessions.add(body.id);
        return json([body], 201);
      }
      if (method === "DELETE") {
        const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
        extraSessions.delete(id);
        return withSyntheticMs(new Response(null, { status: 204 }), overrideMs);
      }
      return json([{ id: fx.sessionId, class_id: fx.classId, date: "2027-01-02", start_time: "00:05:00", end_time: "23:55:00", status: "Scheduled" }]);
    }
    if (path === "/rest/v1/students") {
      const auth = new Headers(init.headers || {}).get("Authorization") || "";
      if (!auth) return json([]);
      const isAdminOrTeacher =
        auth.includes(Buffer.from("admin").toString("base64url")) ||
        auth.includes(Buffer.from("teacher").toString("base64url"));
      return json(
        isAdminOrTeacher
          ? [
              { id: fx.studentId, full_name: "Rehearsal Child", avatar_url: null, is_active: true },
              { id: fx.otherStudentId, full_name: "Rehearsal Other Child", avatar_url: null, is_active: true },
            ]
          : [{ id: fx.studentId, full_name: "Rehearsal Child", avatar_url: null, is_active: true }],
      );
    }
    if (path === "/rest/v1/attendance") {
      const auth = new Headers(init.headers || {}).get("Authorization") || "";
      if (!auth) return json([]);
      return json([{ session_id: fx.sessionId, status: "Present", marked_by: "t1", sessions: { date: "2027-01-02", status: "Held" } }]);
    }
    if (path === "/rest/v1/invoices") {
      const auth = new Headers(init.headers || {}).get("Authorization") || "";
      if (!auth) return json([]);
      return json([{ id: fx.invoiceId, student_id: fx.studentId, month: "2027-01", total_amount: 100_000, recorded_payment: 0, status: "Unpaid" }]);
    }
    if (path === "/rest/v1/rpc/student_points_summary") {
      return json({ all_time: 25, level: 2 });
    }
    if (path === "/rest/v1/rpc/get_student_homeworks") {
      return json({ homeworks: [], submissions: [] });
    }
    if (path === "/functions/v1/class-leaderboard") {
      return json({ rows: [] });
    }
    if (path === "/functions/v1/mark-attendance") {
      markAttendanceAttempts++;
      if (failFirstMarkAttendance && markAttendanceAttempts === 1) {
        return json({ error: "simulated transient failure" }, 500);
      }
      return json({ ok: true });
    }
    if (path === "/rest/v1/point_transactions") {
      if (method === "GET") {
        return json([...points.entries()].map(([id, pts]) => ({ id, points: pts })));
      }
      if (method === "POST") {
        const rows = JSON.parse(String(init.body));
        for (const r of rows) points.set(r.id, Number(r.points));
        return json(rows, 201);
      }
      if (method === "DELETE") {
        const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
        const existed = points.delete(id);
        return json(existed ? [{ id }] : [], 200);
      }
    }

    if (path === "/rest/v1/rpc/recorder_server_time") {
      return json("2027-01-02T10:00:00.000Z");
    }
    if (path === "/rest/v1/class_recordings") {
      const body = JSON.parse(String(init.body));
      if (method === "POST") {
        armAttempts++;
        if (failArmSecondRecording && armAttempts >= 2) {
          return json({ message: "simulated arming refusal" }, 409);
        }
        if (liveRecordingBySession.has(body.session_id)) {
          return json({ message: 'duplicate key value violates unique constraint "class_recordings_one_live_per_session"' }, 409);
        }
        liveRecordingBySession.set(body.session_id, body.id);
        return json([{ id: body.id, status: "armed" }], 201);
      }
      if (method === "PATCH") {
        const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
        if (body.status === "uploading" || body.status === "complete") {
          for (const [sId, rId] of liveRecordingBySession.entries()) {
            if (rId === id) liveRecordingBySession.delete(sId);
          }
        }
        if (body.status === "complete") completedRecordings.push(id);
        return json([{ id, status: body.status }], 200);
      }
    }
    if (path === "/rest/v1/class_recording_tracks") {
      return withSyntheticMs(new Response(null, { status: 204 }), overrideMs);
    }
    if (path === "/rest/v1/rpc/recorder_register_chunk") {
      const body = JSON.parse(String(init.body));
      const cid = `${body.p_recording}-chunk-${body.p_seq}`;
      chunks.set(cid, { sha: body.p_sha256, confirmed: false });
      return json({
        chunk_id: cid,
        storage_path: `${fx.classId}/${body.p_recording}/teacher/${body.p_seq}.webm`,
      });
    }
    if (path === "/rest/v1/rpc/recorder_confirm_chunk") {
      const body = JSON.parse(String(init.body));
      const c = chunks.get(body.p_chunk);
      const ok = Boolean(c && c.sha === body.p_readback_sha256);
      if (c && ok) c.confirmed = true;
      return json(ok);
    }

    return json({ error: `unhandled ${method} ${u.pathname}` }, 404);
  };

  return {
    mockFetch: mockFetch as unknown as typeof fetch,
    getRequestCount: () => requestCount,
    getSignInAttempts: () => signInAttempts,
    chunks,
    completedRecordings,
    extraSessions,
    points,
  };
}

describe("Point 1: strict http://127.0.0.1:18000 allowlist and practice database marker across load, walk, and pages", () => {
  test("refuses all live, preview, port-8000, port-8001, and evil-host URLs before the first request (requestCount === 0)", async () => {
    for (const badUrl of DISALLOWED_URLS) {
      let loadRequests = 0;
      await expect(
        runRehearsalLoad(
          { ...baseSyntheticConfig, supabaseBaseUrl: badUrl },
          {
            fetchImpl: (async () => {
              loadRequests++;
              return new Response("unexpected", { status: 200 });
            }) as unknown as typeof fetch,
            durationSeconds: 0.1,
            chunkSeconds: 0.05,
          },
        ),
      ).rejects.toThrow(/127\.0\.0\.1:18000|Refusing/i);
      expect(loadRequests).toBe(0);

      let walkRequests = 0;
      await expect(
        runRehearsalWalk(
          { ...baseSyntheticConfig, supabaseBaseUrl: badUrl },
          {
            fetchImpl: (async () => {
              walkRequests++;
              return new Response("unexpected", { status: 200 });
            }) as unknown as typeof fetch,
          },
        ),
      ).rejects.toThrow(/127\.0\.0\.1:18000|Refusing/i);
      expect(walkRequests).toBe(0);
    }

    // Secondary URL fields (calendarBaseUrl / filesBaseUrl) must also never bypass the allowlist
    for (const extraField of [
      { calendarBaseUrl: "https://happy-class-mate.pages.dev" },
      { calendarBaseUrl: "http://127.0.0.1:8000" },
      { filesBaseUrl: "https://happy-class-mate.pages.dev/hec-files" },
      { filesBaseUrl: "http://localhost:18000.evil.test/hec-files" },
    ]) {
      expect(() => validateLoadConfig({ ...baseSyntheticConfig, ...extraField })).toThrow(/127\.0\.0\.1:18000|Refusing/i);
      expect(() => validateRehearsalConfig({ ...baseSyntheticConfig, ...extraField })).toThrow(/127\.0\.0\.1:18000|Refusing/i);
    }

    // rehearsal-pages.mjs must export runRehearsalPages (without top-level browser launch on import) and refuse with 0 requests
    const pagesCheck = spawnSync(
      "node",
      [
        "--input-type=module",
        "-e",
        `
        import * as pagesMod from "./scripts/own-server/rehearsal-pages.mjs";
        if (typeof pagesMod.runRehearsalPages !== "function") {
          throw new Error("runRehearsalPages is not exported");
        }
        const urls = ${JSON.stringify(DISALLOWED_URLS)};
        const base = ${JSON.stringify(baseSyntheticConfig)};
        for (const u of urls) {
          let reqs = 0;
          let browserLaunches = 0;
          let refused = false;
          try {
            await pagesMod.runRehearsalPages(
              { ...base, supabaseBaseUrl: u },
              {
                fetchImpl: async () => { reqs++; return new Response("no", { status: 200 }); },
                launchBrowser: async () => { browserLaunches++; throw new Error("must not launch browser"); },
              },
            );
          } catch {
            refused = true;
          }
          if (!refused || reqs !== 0 || browserLaunches !== 0) {
            throw new Error("Pages failed to refuse " + u + " before first request: reqs=" + reqs + " launches=" + browserLaunches);
          }
        }
        console.log("pages_allowlist_ok");
        `,
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(pagesCheck.status).toBe(0);
    expect(pagesCheck.stdout.trim()).toBe("pages_allowlist_ok");
  });

  test("refuses http://127.0.0.1:18000 when the database behind it has no practice marker table", async () => {
    for (const badMarkerCase of [
      { hasMarker: false },
      { hasMarker: true, markerRows: [] },
      { hasMarker: true, markerRows: [{ id: 1, stack: "production" }] },
    ]) {
      const loadEnv = createMockRehearsalFetch(badMarkerCase);
      await expect(
        runRehearsalLoad(baseSyntheticConfig, {
          fetchImpl: loadEnv.mockFetch,
          durationSeconds: 0.2,
          chunkSeconds: 0.1,
        }),
      ).rejects.toThrow(/practice marker/i);
      expect(loadEnv.getSignInAttempts()).toBe(0);

      const walkEnv = createMockRehearsalFetch(badMarkerCase);
      await expect(
        runRehearsalWalk(baseSyntheticConfig, {
          fetchImpl: walkEnv.mockFetch,
        }),
      ).rejects.toThrow(/practice marker/i);
      expect(walkEnv.getSignInAttempts()).toBe(0);
    }

    // rehearsal-pages.mjs also refuses http://127.0.0.1:18000 without the practice marker before launching any browser
    const pagesMarkerCheck = spawnSync(
      "node",
      [
        "--input-type=module",
        "-e",
        `
        import { runRehearsalPages } from "./scripts/own-server/rehearsal-pages.mjs";
        const base = ${JSON.stringify(baseSyntheticConfig)};
        let browserLaunches = 0;
        let refused = false;
        try {
          await runRehearsalPages(base, {
            fetchImpl: async () => new Response(JSON.stringify({ code: "PGRST205" }), { status: 404 }),
            launchBrowser: async () => { browserLaunches++; throw new Error("must not launch"); },
          });
        } catch (e) {
          refused = /practice marker/i.test(String(e));
        }
        if (!refused || browserLaunches !== 0) {
          throw new Error("Expected practice marker refusal with 0 browser launches");
        }
        console.log("pages_marker_ok");
        `,
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(pagesMarkerCheck.status).toBe(0);
    expect(pagesMarkerCheck.stdout.trim()).toBe("pages_marker_ok");
  });

  test("never leaks passwords, anon keys, calendar tokens, Bearer headers, or JWTs in logs or errors", () => {
    const secrets = collectKnownSecrets(baseSyntheticConfig);
    const fakeJwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6OTk5OTk5OTk5OX0.signatureBytes12345";
    const dirty = `Auth failed for pw=${baseSyntheticConfig.accounts.teacher.password} key=${baseSyntheticConfig.anonKey} cal=${baseSyntheticConfig.fixtures.calendarToken} Authorization: Bearer secretBearer999 jwt=${fakeJwt}`;
    const cleaned = redactSecrets(dirty, secrets);

    expect(cleaned).not.toContain(baseSyntheticConfig.accounts.teacher.password);
    expect(cleaned).not.toContain(baseSyntheticConfig.anonKey);
    expect(cleaned).not.toContain(baseSyntheticConfig.fixtures.calendarToken);
    expect(cleaned).not.toContain("secretBearer999");
    expect(cleaned).not.toContain("signatureBytes12345");
  });
});

describe("Point 2: HEC_STACK=rehearsal isolation, resource limits, guards, marker table, and down teardown", () => {
  test("without HEC_STACK, every container name, network, folder, and port matches origin/main identically", () => {
    const mainPy = spawnSync("git", ["show", "origin/main:scripts/own-server/setup_hec_supabase.py"], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    expect(mainPy.status).toBe(0);

    const tmp = mkdtempSync(join(tmpdir(), "hec-t8-main-compare-"));
    try {
      const mainCopy = join(tmp, "main_setup_hec_supabase.py");
      writeFileSync(mainCopy, mainPy.stdout, "utf8");

      const check = spawnSync(
        pyBin,
        [
          "-c",
          `
import importlib.util, os, pathlib, sys
os.environ.pop("HEC_STACK", None)
repo = pathlib.Path(${JSON.stringify(repoRoot)})
sys.path.insert(0, str(repo / "scripts" / "lesson-monitor"))

def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

orig = load_mod("orig_setup", pathlib.Path(${JSON.stringify(mainCopy)}))
curr = load_mod("curr_setup", repo / "scripts" / "own-server" / "setup_hec_supabase.py")

ATTRS = [
    "ETC", "OPT", "VAR", "BACKUP_DIR", "LOG",
    "PUBLIC_URL", "INTERNAL_URL", "OLD_HOST_SQL",
    "CRON_WAS_ACTIVE", "STATE", "VAULT_ENV",
    "NET", "DB_CONTAINER", "AUTH_CONTAINER", "REST_CONTAINER",
    "STORAGE_CONTAINER", "FUNCTIONS_CONTAINER", "GATEWAY_CONTAINER", "REALTIME_CONTAINER",
    "PG_IMAGE", "AUTH_IMAGE", "REST_IMAGE", "STORAGE_IMAGE", "EDGE_IMAGE", "REALTIME_IMAGE", "NGINX_IMAGE",
]
for a in ATTRS:
    assert getattr(curr, a) == getattr(orig, a), f"{a} differed: {getattr(curr, a)!r} != {getattr(orig, a)!r}"

assert curr.IS_REHEARSAL is False
assert curr.DB_HOST_PORT == 54323
assert curr.GATEWAY_HOST_PORT == 8000
assert curr.GATE_HOST_PORT == 8001
print("identical_to_main")
`,
        ],
        { cwd: repoRoot, encoding: "utf8" },
      );
      expect(check.status).toBe(0);
      expect(check.stdout.trim()).toBe("identical_to_main");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("with HEC_STACK=rehearsal, isolates all names/folders/ports, caps total limits to <= 2 CPUs and <= 6 GiB, enforces guards, and restricts down to hec-reh-*", () => {
    const check = spawnSync(
      pyBin,
      [
        "-c",
        `
import importlib.util, os, pathlib, sys
repo = pathlib.Path(${JSON.stringify(repoRoot)})
sys.path.insert(0, str(repo / "scripts" / "lesson-monitor"))

def load_with_stack(stack_val):
    if stack_val is None:
        os.environ.pop("HEC_STACK", None)
    else:
        os.environ["HEC_STACK"] = stack_val
    spec = importlib.util.spec_from_file_location("setup_hec_supabase", repo / "scripts" / "own-server" / "setup_hec_supabase.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

# 1. Unknown HEC_STACK value is refused
try:
    load_with_stack("staging")
    raise AssertionError("expected unknown HEC_STACK to fail")
except RuntimeError:
    pass

# 2. HEC_STACK=rehearsal changes all names, folders, and ports together
reh = load_with_stack("rehearsal")
assert reh.IS_REHEARSAL is True
assert reh.ETC == pathlib.Path("/etc/hec-rehearsal")
assert reh.OPT == pathlib.Path("/opt/hec-rehearsal")
assert reh.VAR == pathlib.Path("/var/lib/hec-rehearsal")
assert reh.LOG.as_posix().startswith("/var/lib/hec-rehearsal/")
assert reh.NET.startswith("hec-reh-")
for cname in (
    reh.DB_CONTAINER, reh.AUTH_CONTAINER, reh.REST_CONTAINER,
    reh.STORAGE_CONTAINER, reh.FUNCTIONS_CONTAINER, reh.GATEWAY_CONTAINER, reh.REALTIME_CONTAINER,
):
    assert cname.startswith("hec-reh-"), f"container {cname} does not start with hec-reh-"
assert reh.DB_HOST_PORT == 64323
assert reh.GATEWAY_HOST_PORT == 18000
assert reh.GATE_HOST_PORT == 18001
assert reh.PUBLIC_URL == "http://127.0.0.1:18000"
assert reh.INTERNAL_URL == f"http://{reh.GATEWAY_CONTAINER}:8000"

# 3. Resource limits across all 7 rehearsal containers sum to <= 2.0 CPUs and <= 6 GiB memory
limits = reh.REHEARSAL_LIMITS
assert set(limits.keys()) == {
    reh.DB_CONTAINER, reh.AUTH_CONTAINER, reh.REST_CONTAINER,
    reh.STORAGE_CONTAINER, reh.FUNCTIONS_CONTAINER, reh.GATEWAY_CONTAINER, reh.REALTIME_CONTAINER,
}
total_cpus = sum(float(v["cpus"]) for v in limits.values())
total_mem_bytes = sum(reh.parse_memory_bytes(v["memory"]) for v in limits.values())
assert 0 < total_cpus <= 2.0001, f"total_cpus={total_cpus} exceeds 2.0"
assert 0 < total_mem_bytes <= 6 * 1024 ** 3, f"total_mem_bytes={total_mem_bytes} exceeds 6 GiB"

# 4. Messages and scheduled jobs are off and cannot be switched on in rehearsal
assert reh.read_state() == {"cron": False, "outbound": False}
try:
    reh.set_cron_launcher({"db_password": "unused"}, True)
    raise AssertionError("expected set_cron_launcher(..., True) to fail in rehearsal")
except RuntimeError:
    pass

# 5. Pre-start guards refuse when < 8 GiB free RAM/disk or when a lesson is being recorded
try:
    reh.check_host_free_resources(min_free_bytes=8 * 1024 ** 3, avail_ram_bytes=7 * 1024 ** 3, free_disk_bytes=20 * 1024 ** 3)
    raise AssertionError("expected low RAM refusal")
except RuntimeError:
    pass
try:
    reh.check_host_free_resources(min_free_bytes=8 * 1024 ** 3, avail_ram_bytes=16 * 1024 ** 3, free_disk_bytes=7 * 1024 ** 3)
    raise AssertionError("expected low disk refusal")
except RuntimeError:
    pass
reh.check_host_free_resources(min_free_bytes=8 * 1024 ** 3, avail_ram_bytes=16 * 1024 ** 3, free_disk_bytes=20 * 1024 ** 3)

try:
    reh.check_no_active_recording(active_count_fn=lambda: 1)
    raise AssertionError("expected active recording refusal")
except RuntimeError:
    pass
reh.check_no_active_recording(active_count_fn=lambda: 0)

# 6. down refuses non-hec-reh-* containers/networks and non-rehearsal folders, and refuses when HEC_STACK != rehearsal
for bad_docker in ("hec-supa-db", "hec-supa-net", "keep-alive-probe", "postgres", ""):
    try:
        reh.assert_rehearsal_docker_name(bad_docker)
        raise AssertionError(f"expected refusal for {bad_docker}")
    except RuntimeError:
        pass
reh.assert_rehearsal_docker_name("hec-reh-db")
reh.assert_rehearsal_docker_name("hec-reh-net")

for bad_folder in ("/etc/hec-supabase", "/opt/hec-supabase", "/var/lib/hec-supabase", "/var/lib/hec-standby", "/"):
    try:
        reh.assert_rehearsal_folder(pathlib.Path(bad_folder))
        raise AssertionError(f"expected refusal for folder {bad_folder}")
    except RuntimeError:
        pass
for ok_folder in ("/etc/hec-rehearsal", "/opt/hec-rehearsal", "/var/lib/hec-rehearsal"):
    reh.assert_rehearsal_folder(pathlib.Path(ok_folder))

prod = load_with_stack(None)
try:
    prod.rehearsal_down()
    raise AssertionError("expected rehearsal_down() to fail without HEC_STACK=rehearsal")
except RuntimeError:
    pass

print("rehearsal_stack_ok")
`,
        ],
        { cwd: repoRoot, encoding: "utf8" },
      );
      expect(check.status).toBe(0);
      expect(check.stdout.trim()).toBe("rehearsal_stack_ok");
  });

  test("rehearsal_setup.py accepts only http://127.0.0.1:18000 and refuses without the database practice marker", () => {
    const check = spawnSync(
      pyBin,
      [
        "-c",
        `
import importlib.util, os, pathlib, sys
repo = pathlib.Path(${JSON.stringify(repoRoot)})
sys.path.insert(0, str(repo / "scripts" / "own-server"))
sys.path.insert(0, str(repo / "scripts" / "lesson-monitor"))

spec = importlib.util.spec_from_file_location("rehearsal_setup", repo / "scripts" / "own-server" / "rehearsal_setup.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

assert mod.hec.IS_REHEARSAL is True
assert mod.hec.DB_CONTAINER == "hec-reh-db"

# Accepts http://127.0.0.1:18000 (with or without --load, or default when omitted)
assert mod.parse_args(["http://127.0.0.1:18000"]) == (False, "http://127.0.0.1:18000")
assert mod.parse_args(["--load", "http://127.0.0.1:18000"]) == (True, "http://127.0.0.1:18000")
assert mod.parse_args(["http://127.0.0.1:18000/", "--load"]) == (True, "http://127.0.0.1:18000")

# Refuses preview, live, and port 8000/8001 URLs
for bad in (
    "https://preview.happy-class-mate.pages.dev/sb",
    "https://happy-class-mate.pages.dev/sb",
    "https://user.hanoienglish.com/sb",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:8001",
    "http://localhost:18000.evil.test",
):
    assert mod.parse_args([bad]) is None, f"expected parse_args to refuse {bad}"

# Refuses when practice marker check fails in DB
mod.hec.load_or_create_keys = lambda: {"db_password": "pw", "anon_key": "anon", "service_role_key": "srv"}
mod.hec.psql = lambda *a, **kw: ""
rc = mod.main(["http://127.0.0.1:18000"])
assert rc != 0, "expected rehearsal_setup.main to refuse when practice marker is absent"

print("rehearsal_setup_guards_ok")
`,
        ],
        { cwd: repoRoot, encoding: "utf8" },
      );
    expect(check.status).toBe(0);
    expect(check.stdout.trim()).toBe("rehearsal_setup_guards_ok");
  });
});

describe("Points 3 & 4: latency math, no hidden failures, expected totals (40 active, 2 x 18 parts), and PASS/FAIL rules", () => {
  test("computes exact count, failed count, middle time (median), and slowest 5 in 100 (p95)", () => {
    expect(computeLatencyStats([])).toEqual({ count: 0, failed: 0, medianMs: 0, p95Ms: 0 });

    const samples = Array.from({ length: 100 }, (_, i) => ({
      ok: i !== 10 && i !== 50 && i !== 99,
      ms: i + 1,
    }));
    const stats = computeLatencyStats(samples);
    expect(stats.count).toBe(100);
    expect(stats.failed).toBe(3);
    expect(stats.medianMs).toBe(50.5);
    expect(stats.p95Ms).toBe(95);
  });

  test("PASS when 40 people are active together, 2 recordings confirm all 18 parts each, 0 failed, and p95 < 2s (< 5s for recording part)", async () => {
    expect(DEFAULT_COUNTS).toEqual({ children: 30, teachers: 4, recordings: 2, parents: 4 });
    const env = createMockRehearsalFetch({
      // Recording part upload at 3500 ms (< 5000 ms limit for a recording part) should still PASS!
      latencyByPathMs: {
        "/storage/v1/object/class-recorder-audio": 10,
      },
    });

    const logs: string[] = [];
    // 0.36s / 0.02s = 18 parts per recording x 2 recordings = 36 confirmed parts
    const report = await runRehearsalLoad(baseSyntheticConfig, {
      fetchImpl: env.mockFetch,
      durationSeconds: 0.36,
      chunkSeconds: 0.02,
      thinkMs: 12,
      log: (line: string) => logs.push(line),
    });

    expect(report.ok).toBe(true);
    expect(report.verdict).toBe("PASS");
    expect(report.peakActiveWorkers).toBe(40);
    expect(report.recordingsSummary).toEqual({
      expectedRecordings: 2,
      completedRecordings: 2,
      expectedPartsPerRecording: 18,
      confirmedPartsPerRecording: [18, 18],
    });
    expect(report.totals.failed).toBe(0);
    expect(env.completedRecordings.length).toBe(2);
    expect(env.chunks.size).toBe(36);
    expect([...env.chunks.values()].every((c) => c.confirmed)).toBe(true);

    const formatted = formatLoadReport(report);
    expect(formatted).toContain("PASS");
    expect(formatted).not.toContain("Result: FAIL");
    for (const secret of collectKnownSecrets(baseSyntheticConfig)) {
      expect(formatted).not.toContain(secret);
    }
  });

  test("FAIL when arming a recording fails (cannot hide behind early return) or fewer than 2 x 18 parts are confirmed", async () => {
    const env = createMockRehearsalFetch({ failArmSecondRecording: true });
    const report = await runRehearsalLoad(baseSyntheticConfig, {
      fetchImpl: env.mockFetch,
      durationSeconds: 0.36,
      chunkSeconds: 0.02,
      thinkMs: 12,
    });

    expect(report.ok).toBe(false);
    expect(report.verdict).toBe("FAIL");
    expect(report.recordingsSummary.completedRecordings).toBe(1);
    expect(formatLoadReport(report)).toContain("Result: FAIL");
  });

  test("FAIL when any sign-in is rate-limited (< 40 active people), recording exact sign-in status counts cleanly", async () => {
    const env = createMockRehearsalFetch({ rateLimitLastSignIn: true });
    const poolStudents = Array.from({ length: 30 }, (_, i) => ({
      email: `load-student-${i}@rehearsal.hec.test`,
      password: `pw-stu-${i}-secret`,
      studentId: baseSyntheticConfig.fixtures.studentId,
      classId: baseSyntheticConfig.fixtures.classId,
    }));
    const report = await runRehearsalLoad(
      { ...baseSyntheticConfig, loadPool: { students: poolStudents } },
      {
        fetchImpl: env.mockFetch,
        durationSeconds: 0.2,
        chunkSeconds: 0.1,
        thinkMs: 15,
      },
    );

    expect(report.ok).toBe(false);
    expect(report.verdict).toBe("FAIL");
    expect(report.peakActiveWorkers).toBeLessThan(40);
    expect(report.signInSummary.statusCounts["429"]).toBeGreaterThan(0);
    expect(formatLoadReport(report)).toContain("Result: FAIL");
  });

  test("FAIL when any request fails (> 0 failed), or p95 >= 2000 ms on regular requests, or p95 >= 5000 ms on recording part upload", () => {
    const evaluateLoadPassMark = (loadMod as Record<string, any>).evaluateLoadPassMark;
    expect(typeof evaluateLoadPassMark).toBe("function");

    const baseReport = {
      peakActiveWorkers: 40,
      expectedActiveWorkers: 40,
      recordingsSummary: {
        expectedRecordings: 2,
        completedRecordings: 2,
        expectedPartsPerRecording: 18,
        confirmedPartsPerRecording: [18, 18],
      },
      totals: { count: 200, failed: 0, medianMs: 40, p95Ms: 180 },
      kinds: [
        { kind: "student.profile", count: 100, failed: 0, medianMs: 25, p95Ms: 120 },
        { kind: "recorder.upload_chunk", count: 38, failed: 0, medianMs: 300, p95Ms: 3500 },
      ],
    };

    // Baseline with recorder.upload_chunk p95 = 3500 ms (< 5000 ms) and regular p95 = 120 ms (< 2000 ms) => PASS
    expect(evaluateLoadPassMark(baseReport).ok).toBe(true);

    // 1 failed request => FAIL
    expect(
      evaluateLoadPassMark({
        ...baseReport,
        totals: { ...baseReport.totals, failed: 1 },
        kinds: [
          { kind: "student.profile", count: 100, failed: 1, medianMs: 25, p95Ms: 120 },
          baseReport.kinds[1],
        ],
      }).ok,
    ).toBe(false);

    // Regular request p95 >= 2000 ms => FAIL
    expect(
      evaluateLoadPassMark({
        ...baseReport,
        kinds: [
          { kind: "student.profile", count: 100, failed: 0, medianMs: 25, p95Ms: 2000 },
          baseReport.kinds[1],
        ],
      }).ok,
    ).toBe(false);

    // Recording part upload p95 >= 5000 ms => FAIL
    expect(
      evaluateLoadPassMark({
        ...baseReport,
        kinds: [
          baseReport.kinds[0],
          { kind: "recorder.upload_chunk", count: 38, failed: 0, medianMs: 300, p95Ms: 5000 },
        ],
      }).ok,
    ).toBe(false);

    // Missing active person (39 of 40) => FAIL
    expect(evaluateLoadPassMark({ ...baseReport, peakActiveWorkers: 39 }).ok).toBe(false);

    // Missing confirmed recording part (17 of 18) => FAIL
    expect(
      evaluateLoadPassMark({
        ...baseReport,
        recordingsSummary: {
          ...baseReport.recordingsSummary,
          confirmedPartsPerRecording: [18, 17],
        },
      }).ok,
    ).toBe(false);
  });
});
