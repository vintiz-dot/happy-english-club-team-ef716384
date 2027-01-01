import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
// @ts-expect-error plain ESM script
import {
  DEFAULT_COUNTS,
  collectKnownSecrets,
  computeLatencyStats,
  formatLoadReport,
  isForbiddenLoadHost,
  redactSecrets,
  runRehearsalLoad,
  validateLoadConfig,
} from "./own-server/rehearsal-load.mjs";

const repoRoot = join(import.meta.dir, "..");

const baseSyntheticConfig = {
  supabaseBaseUrl: "https://rehearsal.happy-class-mate.pages.dev/sb",
  calendarBaseUrl: "https://rehearsal.happy-class-mate.pages.dev",
  filesBaseUrl: "https://rehearsal.happy-class-mate.pages.dev/hec-files",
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
  },
};

describe("rehearsal-load.mjs: safety rails and secret scrubbing", () => {
  test("refuses the live school domains, every hosted Supabase project, and non-synthetic emails", () => {
    for (const host of [
      "user.hanoienglish.com",
      "hanoienglish.com",
      "www.hanoienglish.com",
      "user.hanoienglish.vip",
      "hanoienglish.vip",
      "sub.hanoienglish.com",
      "aswgmbefikhsnhogtryv.supabase.co",
      "yxdcngazogqmrffllbkl.supabase.co",
      "anything.supabase.co",
    ]) {
      expect(isForbiddenLoadHost(host)).toBe(true);
    }
    expect(isForbiddenLoadHost("rehearsal.happy-class-mate.pages.dev")).toBe(false);
    expect(isForbiddenLoadHost("127.0.0.1")).toBe(false);

    expect(() =>
      validateLoadConfig({ ...baseSyntheticConfig, supabaseBaseUrl: "https://user.hanoienglish.com/sb" }),
    ).toThrow(/Refusing to run rehearsal load test against live/);

    expect(() =>
      validateLoadConfig({ ...baseSyntheticConfig, calendarBaseUrl: "https://user.hanoienglish.vip" }),
    ).toThrow(/Refusing to run rehearsal load test against live/);

    expect(() =>
      validateLoadConfig({ ...baseSyntheticConfig, supabaseBaseUrl: "https://aswgmbefikhsnhogtryv.supabase.co" }),
    ).toThrow(/protected host/);

    expect(() =>
      validateLoadConfig({
        ...baseSyntheticConfig,
        loadPool: {
          students: [{ email: "real.child@gmail.com", password: "pw" }],
        },
      }),
    ).toThrow(/Refusing non-synthetic email/);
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

describe("rehearsal-load.mjs: latency statistics (count, failed, median p50, slowest 5 in 100 p95)", () => {
  test("computes exact count, failed count, middle time (median), and slowest 5 in 100 (p95)", () => {
    expect(computeLatencyStats([])).toEqual({ count: 0, failed: 0, medianMs: 0, p95Ms: 0 });

    // 100 samples: 1..100 ms, with 3 failures
    const samples = Array.from({ length: 100 }, (_, i) => ({
      ok: i !== 10 && i !== 50 && i !== 99,
      ms: i + 1,
    }));
    const stats = computeLatencyStats(samples);
    expect(stats.count).toBe(100);
    expect(stats.failed).toBe(3);
    // Median of 1..100 is (50 + 51) / 2 = 50.5 ms
    expect(stats.medianMs).toBe(50.5);
    // 95th percentile of 1..100 is 95 ms (slowest 5 in 100 are 96..100)
    expect(stats.p95Ms).toBe(95);
  });
});

describe("rehearsal-load.mjs: full 40-person concurrent workload (30 children, 4 teachers, 2 recordings, 4 parents)", () => {
  test("runs all 40 concurrent workers simultaneously, enforces one-live-recording-per-session, and reports every request kind without secrets", async () => {
    expect(DEFAULT_COUNTS).toEqual({ children: 30, teachers: 4, recordings: 2, parents: 4 });
    expect(DEFAULT_COUNTS.children + DEFAULT_COUNTS.teachers + DEFAULT_COUNTS.recordings + DEFAULT_COUNTS.parents).toBe(40);

    const fx = baseSyntheticConfig.fixtures;
    const files = new Map<string, Uint8Array>();
    const chunks = new Map<string, { sha: string; confirmed: boolean }>();
    const liveRecordingBySession = new Map<string, string>();
    const completedRecordings: string[] = [];
    const extraSessions = new Set<string>();
    const points = new Map<string, number>();

    const mockJwtFor = (role: string) =>
      `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoi${Buffer.from(role).toString("base64url")}In0.sig_${role}_secret999`;

    const mockFetch = async (rawUrl: string | URL, init: RequestInit = {}): Promise<Response> => {
      const u = new URL(String(rawUrl));
      const method = (init.method || "GET").toUpperCase();
      const json = (b: unknown, s = 200) =>
        new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

      if (u.pathname === `/cal/${fx.calendarToken}.ics`) {
        return new Response("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n", { status: 200 });
      }

      if (u.pathname === "/hec-files/v1/sign") {
        const body = JSON.parse(String(init.body));
        if (body.op === "write") {
          return json({ url: `https://rehearsal.happy-class-mate.pages.dev/hec-files/f/${body.bucket}/${body.path}?o=w` });
        }
        if (body.op === "read") {
          const urls: Record<string, string> = {};
          for (const p of body.paths) {
            urls[p] = `https://rehearsal.happy-class-mate.pages.dev/hec-files/f/${body.bucket}/${p}?o=r`;
          }
          return json({ urls });
        }
      }
      if (u.pathname.startsWith("/hec-files/f/")) {
        const key = u.pathname.slice("/hec-files/f/".length);
        if (method === "PUT") {
          const bytes = new Uint8Array(init.body as Uint8Array);
          const wantSha = u.searchParams.get("sha256");
          const gotSha = createHash("sha256").update(bytes).digest("hex");
          if (wantSha && wantSha !== gotSha) return json({ error: "checksum mismatch" }, 400);
          files.set(key, bytes);
          return json({ stored: true });
        }
        if (method === "GET") {
          const stored = files.get(key);
          return stored ? new Response(stored, { status: 200 }) : new Response("missing", { status: 404 });
        }
      }

      const path = u.pathname.replace(/^\/sb/, "");
      if (path === "/auth/v1/token") {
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

      if (path === "/rest/v1/classes") {
        return json([{ id: fx.classId, default_teacher_id: "00000000-0000-4000-8000-000000000777" }]);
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
          return new Response(null, { status: 204 });
        }
        return json([{ id: fx.sessionId, class_id: fx.classId, date: "2027-01-02", start_time: "00:05:00", end_time: "23:55:00", status: "Scheduled" }]);
      }
      if (path === "/rest/v1/students") {
        return json([{ id: fx.studentId, full_name: "Rehearsal Child", avatar_url: null, is_active: true }]);
      }
      if (path === "/rest/v1/attendance") {
        return json([{ session_id: fx.sessionId, status: "Present", marked_by: "t1", sessions: { date: "2027-01-02", status: "Held" } }]);
      }
      if (path === "/rest/v1/invoices") {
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
        return json({ ok: true });
      }
      if (path === "/rest/v1/point_transactions") {
        if (method === "POST") {
          const rows = JSON.parse(String(init.body));
          for (const r of rows) points.set(r.id, Number(r.points));
          return new Response(null, { status: 201 });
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
          // Enforce real DB constraint class_recordings_one_live_per_session!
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
        return new Response(null, { status: 204 });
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

    const logs: string[] = [];
    // Fast scaled timing (0.36s total, 0.12s chunk interval = 3 chunks x 2 recordings = 6 chunks)
    const report = await runRehearsalLoad(baseSyntheticConfig, {
      fetchImpl: mockFetch as unknown as typeof fetch,
      durationSeconds: 0.36,
      chunkSeconds: 0.12,
      thinkMs: 15,
      log: (line: string) => logs.push(line),
    });

    expect(report.ok).toBe(true);
    expect(report.peakActiveWorkers).toBe(40);
    expect(report.totals.failed).toBe(0);
    expect(completedRecordings.length).toBe(2);
    expect(chunks.size).toBe(6);
    expect([...chunks.values()].every((c) => c.confirmed)).toBe(true);
    expect(extraSessions.size).toBe(0); // extra session cleaned up at the end
    expect(points.size).toBe(0); // every +1 point undone cleanly

    const kindSet = new Set(report.kinds.map((k: { kind: string }) => k.kind));
    for (const expectedKind of [
      "auth.sign_in",
      "student.profile",
      "student.points_summary",
      "student.schedule",
      "student.homework",
      "student.leaderboard",
      "teacher.session",
      "teacher.mark_register",
      "teacher.give_points",
      "teacher.undo_points",
      "recorder.lifecycle",
      "recorder.register_chunk",
      "recorder.upload_chunk",
      "recorder.confirm_chunk",
      "parent.children",
      "parent.attendance",
      "parent.invoices",
      "parent.points_summary",
      "parent.calendar_feed",
    ]) {
      expect(kindSet.has(expectedKind)).toBe(true);
    }

    const formatted = formatLoadReport(report) + "\n" + logs.join("\n");
    for (const secret of collectKnownSecrets(baseSyntheticConfig)) {
      expect(formatted).not.toContain(secret);
    }
    expect(formatted).not.toContain("sig_teacher_secret999");
    expect(formatted).toContain("Middle time (p50)");
    expect(formatted).toContain("Slowest 5 in 100 (p95)");
  });
});

describe("rehearsal_setup.py: default mode unchanged, --load option adds 40-person loadPool", () => {
  test("parse_args keeps default BASE_URL behaviour and accepts optional --load flag", () => {
    const pyBin = process.platform === "win32" ? "python" : "python3";
    const check = spawnSync(
      pyBin,
      [
        "-c",
        [
          "import importlib.util, pathlib, sys, types",
          `own = pathlib.Path(${JSON.stringify(join(repoRoot, "scripts", "own-server"))})`,
          "stub = types.ModuleType('setup_hec_supabase')",
          "sys.modules['setup_hec_supabase'] = stub",
          "spec = importlib.util.spec_from_file_location('rehearsal_setup', own / 'rehearsal_setup.py')",
          "mod = importlib.util.module_from_spec(spec)",
          "spec.loader.exec_module(mod)",
          "assert mod.parse_args(['https://preview.example.test/sb']) == (False, 'https://preview.example.test/sb')",
          "assert mod.parse_args(['--load', 'https://preview.example.test/sb']) == (True, 'https://preview.example.test/sb')",
          "assert mod.parse_args(['https://preview.example.test/sb', '--load']) == (True, 'https://preview.example.test/sb')",
          "assert mod.parse_args(['https://preview.example.test/wrong']) is None",
          "assert mod.parse_args([]) is None",
          "print('ok')",
        ].join("; "),
      ],
      { encoding: "utf8" },
    );
    expect(check.status).toBe(0);
    expect(check.stdout.trim()).toBe("ok");
  });
});
