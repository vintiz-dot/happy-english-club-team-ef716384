import { describe, expect, test } from "bun:test";
import { createHash, createHmac } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import {
  CONFIG_TOML_NO_JWT_FUNCTIONS,
  NEVER_FORWARD_ENV,
  collectFunctionReadEnvNames,
  createEdgeRouter,
  diffNoJwtFunctions,
  filterWorkerEnvVars,
  parseNoJwtFunctions,
  rewritePublicStorageUrls,
  stripComments,
  type CreateWorkerOptions,
  type FileScanSummary,
  type FunctionsFs,
} from "./own-server/edge_main_index";
// @ts-expect-error plain ESM helper script
import { runRehearsalWalk, validateRehearsalConfig } from "./own-server/rehearsal-walk.mjs";

const repoRoot = join(import.meta.dir, "..");
const functionsRoot = join(repoRoot, "supabase", "functions");

function makeRepoFunctionsFs(): FunctionsFs {
  return {
    async readTextFile(relPath: string): Promise<string | null> {
      const full = join(functionsRoot, ...relPath.split("/"));
      try {
        return readFileSync(full, "utf8");
      } catch {
        return null;
      }
    },
    async listDirFiles(relDir: string): Promise<string[]> {
      const out: string[] = [];
      const walk = (dirRel: string) => {
        const abs = join(functionsRoot, ...dirRel.split("/"));
        if (!existsSync(abs)) return;
        for (const entry of readdirSync(abs, { withFileTypes: true })) {
          const child = `${dirRel}/${entry.name}`;
          if (entry.isDirectory()) walk(child);
          else if (entry.isFile()) out.push(child);
        }
      };
      walk(relDir);
      return out;
    },
  };
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function mintHs256(secret: string, payload: Record<string, unknown>, header: Record<string, unknown> = { alg: "HS256", typ: "JWT" }): string {
  const h = b64url(JSON.stringify(header));
  const b = b64url(JSON.stringify(payload));
  const sig = b64url(createHmac("sha256", secret).update(`${h}.${b}`).digest());
  return `${h}.${b}.${sig}`;
}

describe("edge_main_index.ts: verify_jwt list from supabase/config.toml", () => {
  const realToml = readFileSync(join(repoRoot, "supabase", "config.toml"), "utf8");

  test("matches supabase/config.toml verify_jwt = false functions with zero differences", () => {
    expect(diffNoJwtFunctions(realToml)).toEqual({ onlyInToml: [], onlyInExpected: [] });
    expect([...parseNoJwtFunctions(realToml)].sort()).toEqual([...CONFIG_TOML_NO_JWT_FUNCTIONS].sort());
  });

  test("fails (reports differences) whenever supabase/config.toml and the expected list diverge", () => {
    const addedToml = `${realToml}\n[functions.new-open-hook]\nverify_jwt = false\n`;
    expect(diffNoJwtFunctions(addedToml)).toEqual({
      onlyInToml: ["new-open-hook"],
      onlyInExpected: [],
    });

    const tightenedToml = realToml.replace(
      "[functions.calendar-feed]\nverify_jwt = false",
      "[functions.calendar-feed]\nverify_jwt = true",
    );
    expect(diffNoJwtFunctions(tightenedToml)).toEqual({
      onlyInToml: [],
      onlyInExpected: ["calendar-feed"],
    });
  });

  test("ignores comments mentioning verify_jwt = false, non-function sections, and defaults omitted verify_jwt to closed", () => {
    const sample = `
project_id = "test"
# [functions.fake]
# verify_jwt = false

[auth]
verify_jwt = false

[functions.closed-default]
import_map = "./deno.json"

[functions."quoted-open"]
verify_jwt = false # comment

[functions.flipped-back]
verify_jwt = false
verify_jwt = true
`;
    expect([...parseNoJwtFunctions(sample)]).toEqual(["quoted-open"]);
  });
});

describe("edge_main_index.ts: least-access worker environment variables", () => {
  const repoFs = makeRepoFunctionsFs();
  const sharedScanCache = new Map<string, FileScanSummary | null>();
  const allFunctionNames = readdirSync(functionsRoot)
    .filter((n) => !n.startsWith("_") && !n.startsWith(".") && statSync(join(functionsRoot, n)).isDirectory())
    .sort();

  const FULL_HOST_ENV: Record<string, string> = {
    PATH: "/usr/bin",
    HOME: "/home/deno",
    JWT_SECRET: "top-secret-jwt-signing-key",
    SUPABASE_JWT_SECRET: "top-secret-jwt-signing-key-2",
    HEC_DISABLE_OUTBOUND: "1",
    BWS_ACCESS_TOKEN: "bws-machine-token",
    SUPABASE_DB_URL: "postgresql://postgres:secret@hec-supa-db:5432/postgres",
    SUPABASE_URL: "http://hec-supa-gateway:8000",
    SUPABASE_PUBLIC_URL: "https://user.hanoienglish.com/sb",
    SUPABASE_ANON_KEY: "anon-jwt",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-jwt",
    HEC_FILES_URL: "https://hec-files.vintizfjes.workers.dev",
    OPENAI_API_KEY: "sk-openai",
    ANTHROPIC_API_KEY: "sk-ant",
    GEMINI_API_KEY: "sk-gem",
    DEEPSEEK_API_KEY: "sk-ds",
    XAI_API_KEY: "sk-xai",
    OPENROUTER_API_KEY: "sk-or",
    GROQ_API_KEY: "sk-groq",
    azure_key: "az-key",
    AZURE_SPEECH_REGION: "southeastasia",
    sapling_api: "sapling-key",
    STARPASSCODE: "pixel-pal-secret",
    starpasscode: "pixel-pal-secret",
    Pexels_API: "pexels-key",
    Pixabay_API: "pixabay-key",
    unsplash_api: "unsplash-key",
    GOOGLE_CSE_API_KEY: "cse-key",
    GOOGLE_CREDENTIALS: '{"private_key":"secret"}',
    GOOGLE_TTS_API_KEY: "gtts-key",
    FIREBASE_DATABASE_SECRET: "fb-secret",
    FIREBASE_DATABASE_URL: "https://example.firebaseio.com",
    HEC_CLOUDFLARE_ZT_TOKEN: "cf-zt",
    CLOUDFLARE_ZERO_TRUST_TOKEN: "cf-zt-2",
    HEC_SUPABASE_MGMT_TOKEN: "mgmt-tok",
    HEC_MGMT_TOKEN: "mgmt-tok-2",
    HEC_WORKER_SECRET: "cr-worker-secret",
    CRON_SECRET_TOKEN: "cron-secret",
  };

  test("never passes JWT_SECRET or internal router secrets to any of the 100 real functions, or even a synthetic requester", async () => {
    for (const fn of allFunctionNames) {
      const readSet = await collectFunctionReadEnvNames(fn, repoFs, sharedScanCache);
      const passed = new Map(filterWorkerEnvVars(FULL_HOST_ENV, readSet));
      for (const forbidden of NEVER_FORWARD_ENV) {
        expect(passed.has(forbidden)).toBe(false);
      }
    }

    // Even if a function explicitly wrote Deno.env.get("JWT_SECRET"), it is blocked.
    const maliciousFs: FunctionsFs = {
      async readTextFile(rel) {
        if (rel === "sneaky/index.ts") {
          return `const a = Deno.env.get("JWT_SECRET"); const b = Deno.env.get("BWS_ACCESS_TOKEN");`;
        }
        return null;
      },
    };
    const sneakyRead = await collectFunctionReadEnvNames("sneaky", maliciousFs);
    const sneakyPassed = new Map(filterWorkerEnvVars(FULL_HOST_ENV, sneakyRead));
    expect(sneakyPassed.has("JWT_SECRET")).toBe(false);
    expect(sneakyPassed.has("BWS_ACCESS_TOKEN")).toBe(false);
  });

  test("passes SUPABASE_DB_URL to 0 live functions today, and only when non-comment code explicitly reads it", async () => {
    const dbReaders: string[] = [];
    for (const fn of allFunctionNames) {
      const readSet = await collectFunctionReadEnvNames(fn, repoFs, sharedScanCache);
      const passed = new Map(filterWorkerEnvVars(FULL_HOST_ENV, readSet));
      if (passed.has("SUPABASE_DB_URL")) dbReaders.push(fn);
    }
    expect(dbReaders).toEqual([]);

    const syntheticFs: FunctionsFs = {
      async readTextFile(rel) {
        if (rel === "needs-db/index.ts") return `const db = Deno.env.get("SUPABASE_DB_URL");`;
        if (rel === "comment-only/index.ts") return `// Deno.env.get("SUPABASE_DB_URL")\n/* Deno.env.get("OPENAI_API_KEY") */\nexport {};`;
        return null;
      },
    };
    const yesPassed = new Map(filterWorkerEnvVars(FULL_HOST_ENV, await collectFunctionReadEnvNames("needs-db", syntheticFs)));
    const noPassed = new Map(filterWorkerEnvVars(FULL_HOST_ENV, await collectFunctionReadEnvNames("comment-only", syntheticFs)));
    expect(yesPassed.get("SUPABASE_DB_URL")).toBe(FULL_HOST_ENV.SUPABASE_DB_URL);
    expect(noPassed.has("SUPABASE_DB_URL")).toBe(false);
    expect(noPassed.has("OPENAI_API_KEY")).toBe(false);
  });

  test("scopes vendor keys strictly to the functions whose code or transitive _lib imports read them", async () => {
    const passedFor = async (fn: string) =>
      new Map(filterWorkerEnvVars(FULL_HOST_ENV, await collectFunctionReadEnvNames(fn, repoFs, sharedScanCache)));

    // Core non-AI school functions get zero vendor keys
    for (const coreFn of ["mark-attendance", "calculate-tuition", "class-leaderboard", "calendar-feed", "bank-inflow"]) {
      const env = await passedFor(coreFn);
      expect(env.get("SUPABASE_URL")).toBe("http://hec-supa-gateway:8000");
      expect(env.has("OPENAI_API_KEY")).toBe(false);
      expect(env.has("ANTHROPIC_API_KEY")).toBe(false);
      expect(env.has("GEMINI_API_KEY")).toBe(false);
      expect(env.has("azure_key")).toBe(false);
      expect(env.has("sapling_api")).toBe(false);
      expect(env.has("STARPASSCODE")).toBe(false);
      expect(env.has("HEC_CLOUDFLARE_ZT_TOKEN")).toBe(false);
      expect(env.has("FIREBASE_DATABASE_SECRET")).toBe(false);
    }

    // Exact single/dual-owner vendor secrets across all 100 functions
    const ownersOf = async (secretKey: string) => {
      const out: string[] = [];
      for (const fn of allFunctionNames) {
        const env = await passedFor(fn);
        if (env.has(secretKey)) out.push(fn);
      }
      return out;
    };

    expect(await ownersOf("sapling_api")).toEqual(["sapling-grammar"]);
    expect(await ownersOf("STARPASSCODE")).toEqual(["stars-roster", "stars-sync"]);
    expect(await ownersOf("HEC_CLOUDFLARE_ZT_TOKEN")).toEqual(["school-wifi"]);
    expect(await ownersOf("GROQ_API_KEY")).toEqual(["pinky-assist"]);
    expect(await ownersOf("FIREBASE_DATABASE_SECRET")).toEqual(["cefr-defense", "cefr-diagnostic", "reception-feed"]);

    // Transitive _lib/llm-router.ts reader gets provider keys; non-LLM speech token function gets azure_key + auth gate only
    const speechEnv = await passedFor("get-speech-token");
    expect(speechEnv.get("azure_key")).toBe("az-key");
    expect(speechEnv.has("OPENAI_API_KEY")).toBe(false);
    expect(speechEnv.has("ANTHROPIC_API_KEY")).toBe(false);
    expect(speechEnv.has("SUPABASE_SERVICE_ROLE_KEY")).toBe(true); // via _lib/ai-gate.ts -> _lib/auth.ts

    // Caller-only function without _lib/auth.ts does not even receive SUPABASE_SERVICE_ROLE_KEY
    const driveImportEnv = await passedFor("reception-drive-import");
    expect(driveImportEnv.get("SUPABASE_ANON_KEY")).toBe("anon-jwt");
    expect(driveImportEnv.has("SUPABASE_SERVICE_ROLE_KEY")).toBe(false);

    const chatEnv = await passedFor("chat");
    expect(chatEnv.get("ANTHROPIC_API_KEY")).toBe("sk-ant");
    expect(chatEnv.get("OPENAI_API_KEY")).toBe("sk-openai");
    expect(chatEnv.has("sapling_api")).toBe(false);
    expect(chatEnv.has("STARPASSCODE")).toBe(false);
  });
});

describe("edge_main_index.ts: HTTP router auth, error sanitization, and public Storage URLs", () => {
  const SECRET = "unit-test-hs256-secret-key-32bytes";
  const NOW = 1_800_000_000_000;
  const VALID_JWT = mintHs256(SECRET, { role: "anon", exp: Math.floor(NOW / 1000) + 3600 });
  const EXPIRED_JWT = mintHs256(SECRET, { role: "anon", exp: Math.floor(NOW / 1000) - 10 });
  const FORGED_JWT = mintHs256("wrong-secret", { role: "anon", exp: Math.floor(NOW / 1000) + 3600 });

  function makeHarness(overrides: {
    workerFetch?: (req: Request, opts: CreateWorkerOptions) => Promise<Response>;
    disableOutbound?: string;
    publicUrl?: string;
  } = {}) {
    const logged: string[] = [];
    let lastWorkerOpts: CreateWorkerOptions | null = null;
    const router = createEdgeRouter({
      getEnvObj: () => ({
        JWT_SECRET: SECRET,
        HEC_DISABLE_OUTBOUND: overrides.disableOutbound ?? "1",
        SUPABASE_URL: "http://hec-supa-gateway:8000",
        SUPABASE_PUBLIC_URL: overrides.publicUrl ?? "https://user.hanoienglish.com/sb",
        SUPABASE_ANON_KEY: "anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
        SUPABASE_DB_URL: "postgresql://postgres:pw@hec-supa-db:5432/postgres",
      }),
      statEntry: async (fn) => ["mark-attendance", "calendar-feed", "reception-feed", "zalo-bot", "lesson-report-file"].includes(fn),
      fs: makeRepoFunctionsFs(),
      readConfigToml: async () => readFileSync(join(repoRoot, "supabase", "config.toml"), "utf8"),
      now: () => NOW,
      logError: (m) => logged.push(m),
      createWorker: async (opts) => {
        lastWorkerOpts = opts;
        return {
          fetch: (req) =>
            overrides.workerFetch
              ? overrides.workerFetch(req, opts)
              : Promise.resolve(new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } })),
        };
      },
    });
    return { router, logged, getLastWorkerOpts: () => lastWorkerOpts };
  }

  test("enforces JWT on verify_jwt=true functions, allows verify_jwt=false functions, and blocks outbound while staged", async () => {
    const { router } = makeHarness();

    // Protected function: refuses missing, forged, and expired tokens; accepts valid token and OPTIONS preflight
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/mark-attendance", { method: "POST" }))).status).toBe(401);
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/mark-attendance", {
      method: "POST",
      headers: { Authorization: `Bearer ${FORGED_JWT}` },
    }))).status).toBe(401);
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/mark-attendance", {
      method: "POST",
      headers: { Authorization: `Bearer ${EXPIRED_JWT}` },
    }))).status).toBe(401);
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/mark-attendance", {
      method: "POST",
      headers: { Authorization: `Bearer ${VALID_JWT}` },
    }))).status).toBe(200);
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/mark-attendance", { method: "OPTIONS" }))).status).toBe(200);

    // Public opted-out function (verify_jwt = false): allowed without Authorization header
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/calendar-feed"))).status).toBe(200);

    // Outbound function while HEC_DISABLE_OUTBOUND=1: POST gets 503, OPTIONS gets 204 for deploy boot checks
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/zalo-bot", { method: "POST" }))).status).toBe(503);
    expect((await router(new Request("http://hec-supa-gateway:8000/functions/v1/zalo-bot", { method: "OPTIONS" }))).status).toBe(204);
  });

  test("never leaks raw error messages, file paths, or connection strings in 500 answers", async () => {
    const { router, logged } = makeHarness({
      workerFetch: async () => {
        throw new Error("FATAL: password authentication failed for postgresql://postgres:superSecret123@hec-supa-db:5432/postgres");
      },
    });
    const res = await router(new Request("http://hec-supa-gateway:8000/functions/v1/calendar-feed"));
    expect(res.status).toBe(500);
    const bodyText = await res.text();
    expect(JSON.parse(bodyText)).toEqual({ message: "Function execution failed" });
    expect(bodyText).not.toContain("detail");
    expect(bodyText).not.toContain("superSecret123");
    expect(bodyText).not.toContain("postgresql://");
    expect(logged).toEqual(["[edge-main] calendar-feed failed (Error)"]);
  });

  test("rewrites internal gateway and retired Supabase Storage URLs in JSON answers to SUPABASE_PUBLIC_URL, leaving binary answers untouched", async () => {
    const payload = {
      signedClip: "http://hec-supa-gateway:8000/storage/v1/object/sign/class-highlights/c1/clip.mp4?token=abc",
      oldAvatar: "https://aswgmbefikhsnhogtryv.supabase.co/storage/v1/object/public/student-avatars/s1/1.jpg",
      olderAvatar: "https://yxdcngazogqmrffllbkl.supabase.co/storage/v1/object/public/teacher-avatars/t1/2.png",
      r2Link: "https://hec-files.vintizfjes.workers.dev/f/class-highlights/c1/r2.mp4?o=r&e=1&s=x",
    };
    const { router } = makeHarness({
      workerFetch: async (req) => {
        expect(req.headers.get("accept-encoding")).toBeNull(); // packed answers came out garbled (1 Jan 2027)
        if (new URL(req.url).pathname.endsWith("/lesson-report-file")) {
          return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), {
            status: 200,
            headers: { "Content-Type": "image/jpeg" },
          });
        }
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      },
    });

    const jsonRes = await router(new Request("http://hec-supa-gateway:8000/functions/v1/reception-feed", { method: "POST", headers: { "Accept-Encoding": "gzip, br" }, body: "{}" }));
    expect(await jsonRes.json()).toEqual({
      signedClip: "https://user.hanoienglish.com/sb/storage/v1/object/sign/class-highlights/c1/clip.mp4?token=abc",
      oldAvatar: "https://user.hanoienglish.com/sb/storage/v1/object/public/student-avatars/s1/1.jpg",
      olderAvatar: "https://user.hanoienglish.com/sb/storage/v1/object/public/teacher-avatars/t1/2.png",
      r2Link: "https://hec-files.vintizfjes.workers.dev/f/class-highlights/c1/r2.mp4?o=r&e=1&s=x",
    });

    const binRes = await router(
      new Request("http://hec-supa-gateway:8000/functions/v1/lesson-report-file", {
        method: "POST",
        headers: { Authorization: `Bearer ${VALID_JWT}` },
      }),
    );
    expect(binRes.headers.get("Content-Type")).toBe("image/jpeg");
    expect([...new Uint8Array(await binRes.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff, 0xe0]);

    expect(rewritePublicStorageUrls(JSON.stringify(payload), "http://hec-supa-gateway:8000", "")).toBe(JSON.stringify(payload));
  });
});

describe("Callers: reception-tv/config.js, index.html, public/_headers, and draft deploy.yml", () => {
  test("public/reception-tv/config.js is strict ES5, preserves reception-tv.mjs packaging patterns, and follows /sb or HEC_SUPABASE_URL", () => {
    const code = readFileSync(join(repoRoot, "public", "reception-tv", "config.js"), "utf8");
    // Must contain no ES6+ constructs that fail on Chromium 38 (webOS 3.0)
    expect(code).not.toMatch(/=>|\blet\b|\bconst\b|`/);
    // Must preserve scripts/reception-tv.mjs regexes for publicConfig() and pkg()
    expect(code.match(/feedUrl:\s*"([^"]+)"/)?.[1]).toBe("https://user.hanoienglish.com/sb/functions/v1/reception-feed");
    expect(/token:\s*""/.test(code)).toBe(true);
    expect(/screen:\s*""/.test(code)).toBe(true);

    const evalConfig = (location?: { origin: string; hostname: string }, preUrl?: string) => {
      const box: Record<string, any> = { window: preUrl ? { HEC_SUPABASE_URL: preUrl } : {} };
      if (location) box.location = location;
      vm.runInNewContext(code, box);
      return box.window.HEC_RECEPTION;
    };

    // Packaged LG TV app (file:// protocol, no hostname): the same door as the website (since the switch of 1 Jan 2027)
    expect(evalConfig({ origin: "", hostname: "" }).feedUrl).toBe(
      "https://user.hanoienglish.com/sb/functions/v1/reception-feed",
    );
    // Browser preview on production or Cloudflare Pages preview: routes through /sb (follows SUPABASE_UPSTREAM_URL)
    expect(evalConfig({ origin: "https://user.hanoienglish.com", hostname: "user.hanoienglish.com" }).feedUrl).toBe(
      "https://user.hanoienglish.com/sb/functions/v1/reception-feed",
    );
    expect(evalConfig({ origin: "https://rehearsal.happy-class-mate.pages.dev", hostname: "rehearsal.happy-class-mate.pages.dev" }).feedUrl).toBe(
      "https://rehearsal.happy-class-mate.pages.dev/sb/functions/v1/reception-feed",
    );
    // Explicit window.HEC_SUPABASE_URL override
    expect(evalConfig({ origin: "http://localhost:8080", hostname: "localhost" }, "https://custom.example.test/sb/").feedUrl).toBe(
      "https://custom.example.test/sb/functions/v1/reception-feed",
    );
  });

  test("index.html and public/_headers follow VITE_SUPABASE_URL and allow same-origin WebSocket realtime under 2,000 chars", () => {
    const html = readFileSync(join(repoRoot, "index.html"), "utf8");
    expect(html).toContain('href="%VITE_SUPABASE_URL%"');
    expect(html).not.toContain("aswgmbefikhsnhogtryv");

    const headers = readFileSync(join(repoRoot, "public", "_headers"), "utf8");
    const policy = headers.split(/\r?\n/).find((l) => /^\s*Content-Security-Policy(-Report-Only)?:/.test(l)) ?? "";
    expect(policy.length).toBeGreaterThan(100);
    expect(policy.length).toBeLessThan(2000);
    expect(policy).toContain("wss://user.hanoienglish.com");
    expect(policy).toContain("wss://*.happy-class-mate.pages.dev");
  });

  test("deploy workflow uses pinned-host-key SSH via hec-deploy-gate without port forwarding and preserves wrangler.toml SUPABASE_URL", () => {
    const yml = readFileSync(join(repoRoot, "scripts", "own-server", "deploy.own-server.yml"), "utf8");
    const gateJs = readFileSync(join(repoRoot, "scripts", "ci", "own-server-gate.mjs"), "utf8");
    expect(yml).toContain("HEC_DEPLOY_TARGET");
    expect(yml).not.toContain("SUPABASE_URL:");
    expect(yml).toContain("deploy-own-server.mjs");
    expect(yml).not.toContain("-L 127.0.0.1:");
    expect(gateJs).toContain("StrictHostKeyChecking=yes");
    expect(gateJs).not.toContain("StrictHostKeyChecking=no");
    expect(gateJs).toContain("ClearAllForwardings=yes");
    expect(gateJs).toContain("cloudflared access ssh");
    expect(gateJs).toContain("::add-mask::");
  });
});

describe("rehearsal-walk.mjs: safety rails and full 4-role synthetic walk", () => {
  const baseSyntheticConfig = {
    supabaseBaseUrl: "http://127.0.0.1:18000",
    calendarBaseUrl: "http://127.0.0.1:18000",
    filesBaseUrl: "http://127.0.0.1:18000/hec-files",
    anonKey: "synthetic-anon-key",
    accounts: {
      admin: { email: "rehearsal-admin@synthetic.hec.invalid", password: "synthetic-pw-admin" },
      teacher: { email: "rehearsal-teacher@synthetic.hec.invalid", password: "synthetic-pw-teacher" },
      family: { email: "rehearsal-family@synthetic.hec.invalid", password: "synthetic-pw-family" },
      student: { email: "rehearsal-student@synthetic.hec.invalid", password: "synthetic-pw-student" },
    },
    fixtures: {
      classId: "00000000-0000-4000-8000-000000000101",
      sessionId: "00000000-0000-4000-8000-000000000102",
      studentId: "00000000-0000-4000-8000-000000000103",
      otherStudentId: "00000000-0000-4000-8000-000000000104",
      invoiceId: "00000000-0000-4000-8000-000000000105",
      expectedInvoiceTotalVnd: 2_400_000,
      calendarToken: "0123456789abcdef0123456789abcdef",
      recordingSeconds: 180,
      chunkSeconds: 10,
    },
  };

  test("refuses live/old Supabase domains, preview domains, and any non-synthetic email address", () => {
    expect(() =>
      validateRehearsalConfig({ ...baseSyntheticConfig, supabaseBaseUrl: "https://aswgmbefikhsnhogtryv.supabase.co" }),
    ).toThrow(/127\.0\.0\.1:18000|Refusing/i);

    expect(() =>
      validateRehearsalConfig({ ...baseSyntheticConfig, supabaseBaseUrl: "https://rehearsal.happy-class-mate.pages.dev/sb" }),
    ).toThrow(/127\.0\.0\.1:18000|Refusing/i);

    expect(() =>
      validateRehearsalConfig({
        ...baseSyntheticConfig,
        accounts: {
          ...baseSyntheticConfig.accounts,
          family: { email: "parent@gmail.com", password: "pw" },
        },
      }),
    ).toThrow(/non-synthetic email/);
  });

  test("completes the 8-step admin/teacher/family/student walk including 3-minute (18-chunk) recording and SHA-256 file check", async () => {
    const fx = baseSyntheticConfig.fixtures;
    let attendanceStatus = "Scheduled";
    const points: Array<{ id: string; points: number }> = [{ id: "initial", points: 10 }];
    const files = new Map<string, Uint8Array>();
    const chunks = new Map<string, { sha: string; confirmed: boolean }>();
    let recordingStatus = "none";
    let recordedMs = 0;

    const roleByToken: Record<string, string> = {
      "tok-admin": "admin",
      "tok-teacher": "teacher",
      "tok-family": "family",
      "tok-student": "student",
    };

    const mockFetch = async (rawUrl: string | URL, init: RequestInit = {}): Promise<Response> => {
      const u = new URL(String(rawUrl));
      const method = (init.method || "GET").toUpperCase();
      const auth = new Headers(init.headers || {}).get("Authorization") || "";
      const bearer = auth.replace(/^Bearer\s+/i, "");
      const role = roleByToken[bearer] || "anon";
      const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

      if (u.pathname === "/rest/v1/hec_rehearsal_marker") {
        return json([{ id: 1, stack: "rehearsal" }], 200);
      }

      // Calendar .ics
      if (u.pathname === "/functions/v1/calendar-feed" || u.pathname === `/cal/${fx.calendarToken}.ics`) {
        return new Response("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n", { status: 200 });
      }

      // Mock R2 file service (/hec-files) on allowed local rehearsal origin
      if (u.pathname === "/hec-files/v1/sign") {
        const body = JSON.parse(String(init.body));
        if (body.op === "write") {
          return json({ url: `http://127.0.0.1:18000/hec-files/f/${body.bucket}/${body.path}?o=w` });
        }
        if (body.op === "read") {
          const urls: Record<string, string> = {};
          for (const p of body.paths) urls[p] = `http://127.0.0.1:18000/hec-files/f/${body.bucket}/${p}?o=r`;
          return json({ urls });
        }
        if (body.op === "delete") {
          files.delete(`${body.bucket}/${body.path}`);
          return json({ deleted: true });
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
          return json({ stored: true, size: bytes.byteLength, sha256: gotSha });
        }
        if (method === "GET") {
          const stored = files.get(key);
          return stored ? new Response(stored, { status: 200 }) : new Response("missing", { status: 404 });
        }
      }

      const path = u.pathname.replace(/^\/sb/, "");
      if (path === "/auth/v1/token") {
        const { email } = JSON.parse(String(init.body));
        const r = String(email).includes("admin")
          ? "admin"
          : String(email).includes("teacher")
            ? "teacher"
            : String(email).includes("family")
              ? "family"
              : "student";
        return json({ access_token: `tok-${r}`, user: { id: `uid-${r}` } });
      }
      if (path === "/auth/v1/user") {
        return role !== "anon" ? json({ id: `uid-${role}` }) : json({ error: "unauthorized" }, 401);
      }

      if (path === "/rest/v1/students") {
        if (role === "anon") return json([]);
        if (role === "family" || role === "student") return json([{ id: fx.studentId }]);
        return json([{ id: fx.studentId }, { id: fx.otherStudentId }]);
      }
      if (path === "/rest/v1/classes") return json([{ id: fx.classId, name: "Synthetic Class", is_active: true }]);
      if (path === "/rest/v1/sessions") return json([{ id: fx.sessionId, class_id: fx.classId, date: "2027-01-04", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled" }]);
      if (path === "/functions/v1/class-leaderboard") return json({ rows: [] });
      if (path === "/functions/v1/mark-attendance") {
        attendanceStatus = "Present";
        return json({ ok: true });
      }
      if (path === "/rest/v1/attendance") {
        return role === "anon" ? json([]) : json([{ status: attendanceStatus }]);
      }
      if (path === "/rest/v1/point_transactions") {
        if (method === "GET") return json(points);
        if (method === "POST") {
          const rows = JSON.parse(String(init.body));
          for (const r of rows) points.push({ id: r.id, points: r.points });
          return json(rows, 201);
        }
        if (method === "DELETE") {
          const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
          const idx = points.findIndex((p) => p.id === id);
          const removed = idx >= 0 ? points.splice(idx, 1) : [];
          return json(removed, 200);
        }
      }
      if (path === "/rest/v1/invoices") {
        if (role === "anon") return json([]);
        return json([{ id: fx.invoiceId, student_id: fx.studentId, month: "2026-12", total_amount: fx.expectedInvoiceTotalVnd, recorded_payment: 0, status: "Unpaid" }]);
      }
      if (path === "/rest/v1/rpc/recorder_server_time") return json("2027-01-04T10:30:00.000Z");
      if (path === "/rest/v1/class_recordings") {
        const body = JSON.parse(String(init.body));
        recordingStatus = body.status || "armed";
        return json([{ id: body.id || "rec-1", status: recordingStatus }], method === "POST" ? 201 : 200);
      }
      if (path === "/rest/v1/class_recording_tracks") {
        const body = JSON.parse(String(init.body));
        if (typeof body.total_ms === "number") recordedMs = body.total_ms;
        return new Response(null, { status: 204 });
      }
      if (path === "/rest/v1/rpc/recorder_register_chunk") {
        const body = JSON.parse(String(init.body));
        const cid = `chunk-${body.p_seq}`;
        chunks.set(cid, { sha: body.p_sha256, confirmed: false });
        return json({ chunk_id: cid, storage_path: `${fx.classId}/${body.p_recording}/teacher/${body.p_seq}.ogg`, already_registered: false, confirmed: false });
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

    const res = await runRehearsalWalk(baseSyntheticConfig, { fetchImpl: mockFetch as unknown as typeof fetch });
    expect(res.ok).toBe(true);
    expect(res.steps.length).toBe(12);
    expect(recordingStatus).toBe("complete");
    expect(recordedMs).toBe(180_000);
    expect(chunks.size).toBe(18);
    expect([...chunks.values()].every((c) => c.confirmed)).toBe(true);
  });
});

test("reading a function's code for its keys finishes at once on every file (1 Jan 2027: one file froze the server)", () => {
  const files = (readdirSync(functionsRoot, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts"));
  expect(files.length).toBeGreaterThan(200);
  // In Node, whose engine is the one Deno uses on the server (Bun's finishes where that one hangs), and in a process of
  // its own: a pattern that never ends cannot be stopped from inside.
  const code = `
    const { readFileSync } = require("node:fs");
    const strip = ${stripComments.toString()};
    for (const f of ${JSON.stringify(files)}) strip(readFileSync(${JSON.stringify(functionsRoot)} + "/" + f, "utf8"));
    console.log("done");`;
  const r = Bun.spawnSync(["node", "-e", code], { timeout: 20_000 });
  expect(r.stdout.toString().trim()).toBe("done");
  expect(stripComments(`a("x\\"//y") // Deno.env.get("NO")\n/* b */'c'`)).toBe(`a("x\\"//y")  \n 'c'`);
}, 30_000);
