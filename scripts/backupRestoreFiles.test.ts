// Fix it's backup line after the outside review (11 Dec 2026): the nightly restore test and the stored files' copy.
import { describe, expect, test } from "bun:test";
import { filesWords, restoreWords, type BackupRow } from "../src/lib/ops/backupCheck";
import { planBatch, storageBackupKey } from "../supabase/functions/_lib/storage-backup";
import { STORAGE_BACKUP_KEY } from "../hec-files/worker/src/index";

const NOW = Date.parse("2026-12-12T02:00:00Z");
const row = (o: Partial<BackupRow>): BackupRow => ({ at: "2026-12-11T20:30:00Z", ok: true, bytes: 21e6, error: null, runUrl: null, ...o });

describe("restore test line", () => {
  test("passed: says what was checked, in plain words", () => {
    const w = restoreWords([row({ restore: { ok: true, tables: 231, rows: 412345, auth_users: 75, strict_ok: true } })], NOW)!;
    expect(w.level).toBe("ok");
    expect(w.why).toContain("231 tables");
    expect(w.why).toContain("75 sign-in accounts");
    expect(w.why).not.toMatch(/pg_|sql|schema|snapshot/i);
  });
  test("failed: named, and the owner told nothing live is lost", () => {
    const w = restoreWords([row({ restore: { ok: false, problems: ["1 tables with other row counts: public.students 94 of 95"] } })], NOW)!;
    expect(w.level).toBe("act");
    expect(w.why).toContain("94 of 95");
    expect(w.fix).toContain("Nothing is lost");
  });
  test("not run yet, and too old", () => {
    expect(restoreWords([row({})], NOW)!.level).toBe("unknown");
    expect(restoreWords([], NOW)).toBeNull();
    expect(restoreWords([row({ at: "2026-12-09T20:30:00Z", restore: { ok: true } })], NOW)!.level).toBe("act");
  });
});

describe("stored files line", () => {
  const base = { files: 139, bytes: 414e6, copied: 139, copied_bytes: 414e6, left: 0 };
  test("all copied", () => {
    const w = filesWords({ ...base, last_run: { at: "2026-12-12T01:41:00Z", copied: 0, bytes: 0 } }, NOW);
    expect(w.level).toBe("ok");
    expect(w.why).toContain("139 files");
  });
  test("still copying, stopped, silent, never ran", () => {
    expect(filesWords({ ...base, copied: 40, left: 99, last_run: { at: "2026-12-12T01:41:00Z", copied: 10, bytes: 1 } }, NOW).level).toBe("unknown");
    expect(filesWords({ ...base, copied: 40, left: 99, last_run: { at: "2026-12-12T01:41:00Z", copied: 0, bytes: 0, error: "storing x: 500" } }, NOW).level).toBe("act");
    expect(filesWords({ ...base, last_run: { at: "2026-12-11T10:41:00Z", copied: 0, bytes: 0 } }, NOW).level).toBe("act");
    expect(filesWords({ ...base, last_run: null }, NOW).level).toBe("unknown");
  });
});

describe("what one hourly run copies", () => {
  test("oldest first within the budget, and a big file alone rather than never", () => {
    const f = (bytes: number) => ({ bytes });
    expect(planBatch([f(10), f(20), f(30)], 35)).toHaveLength(2);
    expect(planBatch([f(100), f(1)], 35)).toHaveLength(1);
    expect(planBatch([], 35)).toEqual([]);
  });
  test("names in the backup bucket: storage/<bucket>/<path>, and the Worker takes only those", () => {
    const k = storageBackupKey("reception-video", "2026/12/clip one.mp4");
    expect(k).toBe("storage/reception-video/2026/12/clip one.mp4");
    expect(STORAGE_BACKUP_KEY.test(k)).toBe(true);
    expect(STORAGE_BACKUP_KEY.test("daily/2026-12-11.tar.gz")).toBe(false);
    expect(STORAGE_BACKUP_KEY.test("storage/x/")).toBe(false);
  });
});

describe("the Worker's PUT /v1/storage-backup", async () => {
  const { handle } = await import("../hec-files/worker/src/index");
  const stored = new Map<string, number>();
  const env: any = {
    LINK_SECRET: "x".repeat(40), SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: "", R2_BUCKETS: "",
    BACKUPS: { put: async (k: string, body: any) => { const n = body instanceof Uint8Array ? body.length : (await new Response(body).arrayBuffer()).byteLength; stored.set(k, n); return { size: n }; } },
  };
  const realFetch = globalThis.fetch;
  const put = (key: string, token: string, as = "service", body = "hello") =>
    handle(new Request(`https://w.test/v1/storage-backup?key=${encodeURIComponent(key)}`, {
      method: "PUT", body, headers: { Authorization: `Bearer ${token}`, "x-hec-as": as, "Content-Length": String(body.length) },
    }), env, 1_000_000);
  test("the service key stores a file; anyone else is refused; only storage/ names", async () => {
    globalThis.fetch = (async (url: string, init: any) =>
      new Response("[]", { status: String(init?.headers?.Authorization).includes("service-key") ? 200 : 401 })) as any;
    try {
      expect((await put("storage/photos/a/b.jpg", "service-key")).status).toBe(200);
      expect(stored.get("storage/photos/a/b.jpg")).toBe(5);
      expect((await put("storage/photos/c.jpg", "a-teacher")).status).toBe(401);
      expect((await put("storage/photos/c.jpg", "service-key", "")).status).toBe(401);
      expect((await put("daily/2026-12-11.tar.gz", "service-key")).status).toBe(400);
      expect(stored.has("storage/photos/c.jpg")).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test("the server key reads back a stored file backup; anyone else is refused", async () => {
    const bytes = new Map<string, Uint8Array>([["storage/photos/a/b.jpg", new TextEncoder().encode("hello")]]);
    const readEnv: any = {
      ...env,
      SERVER_KEY: "s".repeat(40),
      BACKUPS: {
        ...env.BACKUPS,
        get: async (k: string) => {
          const b = bytes.get(k);
          return b ? { body: b, size: b.byteLength, httpMetadata: { contentType: "image/jpeg" } } : null;
        },
      },
    };
    const get = (key: string, sk?: string) =>
      handle(new Request(`https://w.test/v1/storage-backup?key=${encodeURIComponent(key)}`, {
        method: "GET", headers: sk ? { "x-hec-server-key": sk } : {},
      }), readEnv, 1_000_000);
    const okRes = await get("storage/photos/a/b.jpg", "s".repeat(40));
    expect(okRes.status).toBe(200);
    expect(await okRes.text()).toBe("hello");
    expect((await get("storage/photos/a/b.jpg")).status).toBe(401);
    expect((await get("storage/photos/a/b.jpg", "wrong")).status).toBe(401);
    expect((await get("daily/2026-12-11.tar.gz", "s".repeat(40))).status).toBe(400);
    expect((await get("storage/photos/missing.jpg", "s".repeat(40))).status).toBe(404);
  });

  test("hourly encrypted copies come in with the server key only, and the newest 48 are kept", async () => {
    const SK = "s".repeat(40);
    const names = new Set<string>(["hourly/keep-me.txt"]);
    for (let i = 0; i < 48; i++) names.add(`hourly/2026-12-${String(10 + Math.floor(i / 24))}T${String(i % 24).padStart(2, "0")}.tar.gz.age`);
    const hourEnv: any = {
      ...env, SERVER_KEY: SK,
      BACKUPS: {
        put: async (k: string, body: any) => { names.add(k); return { size: (await new Response(body).arrayBuffer()).byteLength }; },
        list: async () => ({ objects: [...names].map((key) => ({ key })) }),
        delete: async (ks: string[]) => { for (const k of ks) names.delete(k); },
      },
    };
    const send = (key: string, headers: Record<string, string>, path = "backup") =>
      handle(new Request(`https://w.test/v1/${path}?key=${encodeURIComponent(key)}`, {
        method: "PUT", body: "hello", headers: { "Content-Length": "5", ...headers },
      }), hourEnv, 1_000_000);
    const key = "hourly/2027-01-02T09.tar.gz.age";
    expect((await send(key, {})).status).toBe(401);
    expect((await send(key, { Authorization: "Bearer someone" })).status).toBe(401);
    expect((await send("hourly/2027-01-02T09.tar.gz", { "x-hec-server-key": SK })).status).toBe(401);
    expect((await send("daily/2027-01-02.tar.gz", { "x-hec-server-key": SK })).status).toBe(401);
    expect((await send(key, { "x-hec-server-key": SK })).status).toBe(200);
    expect(names.has(key)).toBe(true);
    expect(names.has("hourly/2026-12-10T00.tar.gz.age")).toBe(false);
    expect(names.size).toBe(49);
    expect((await send("storage/photos/a.jpg", { "x-hec-server-key": SK }, "storage-backup")).status).toBe(200);
  });
});
