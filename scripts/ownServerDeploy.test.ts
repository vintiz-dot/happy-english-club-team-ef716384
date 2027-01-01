import { afterAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
// @ts-expect-error plain ESM helper
import { LEDGER_FILE, countActiveRecordingJobs } from "./ci/apply-migrations.mjs";
// @ts-expect-error plain ESM helper
import { DEFAULT_SUPABASE_URL, resolveDeployTarget } from "./ci/deploy-target.mjs";
// @ts-expect-error plain ESM helper
import { buildTarGz, ownServerInfraChanges, packFunctionsArchive } from "./ci/own-server-gate.mjs";
import { createEdgeRouter } from "./own-server/edge_main_index";

const repoRoot = join(import.meta.dir, "..");
const gateScript = join(repoRoot, "scripts", "own-server", "hec-deploy-gate");
const sudoersFile = join(repoRoot, "scripts", "own-server", "hec-deploy.sudoers");
const installScript = join(repoRoot, "scripts", "own-server", "install_deploy_gate.sh");
const applyMigrationsScript = join(repoRoot, "scripts", "ci", "apply-migrations.mjs");
const deployOwnServerScript = join(repoRoot, "scripts", "ci", "deploy-own-server.mjs");

const temps: string[] = [];
afterAll(() => {
  for (const t of temps) rmSync(t, { recursive: true, force: true });
});

function makeTempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  temps.push(d);
  return d;
}

function findPython(): string {
  // Prefer `python` first on Windows to avoid the slower Microsoft Store `python3.exe` wrapper.
  const order = process.platform === "win32" ? ["python", "python3"] : ["python3", "python"];
  for (const bin of order) {
    const r = spawnSync(bin, ["-c", "import sys; assert sys.version_info >= (3, 9)"], { encoding: "utf8" });
    if (r.status === 0) return bin;
  }
  throw new Error("Python 3.9+ is required to test hec-deploy-gate");
}

const PYTHON = findPython();

function findBash(): string | null {
  const candidates =
    process.platform === "win32"
      ? ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files\\Git\\usr\\bin\\bash.exe", "bash"]
      : ["bash"];
  for (const b of candidates) {
    const r = spawnSync(b, ["-c", "echo ok"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim() === "ok") return b;
  }
  return null;
}

function hasDockerDaemon(): boolean {
  const r = spawnSync("docker", ["info"], { encoding: "utf8", timeout: 10_000 });
  return r.status === 0;
}

function writeFiles(root: string, files: Record<string, string>) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content, "utf8");
  }
}

function gitIn(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Synthetic Tester",
      GIT_AUTHOR_EMAIL: "tester@synthetic.hec.invalid",
      GIT_COMMITTER_NAME: "Synthetic Tester",
      GIT_COMMITTER_EMAIL: "tester@synthetic.hec.invalid",
    },
  }).trim();
}

async function runNodeAsync(args: string[], env: Record<string, string>, cwd = repoRoot) {
  const proc = Bun.spawn(["node", ...args], {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code, stdout, stderr, combined: stdout + stderr };
}

describe("Single setting routing (HEC_DEPLOY_TARGET) and workflow parity", () => {
  test("defaults to old hosted Supabase project, switches cleanly to own-server, and refuses ambiguous values", () => {
    expect(resolveDeployTarget({})).toEqual({
      target: "supabase",
      upstreamUrl: DEFAULT_SUPABASE_URL,
    });
    expect(resolveDeployTarget({ HEC_DEPLOY_TARGET: "supabase" })).toEqual({
      target: "supabase",
      upstreamUrl: DEFAULT_SUPABASE_URL,
    });
    expect(
      resolveDeployTarget({
        HEC_DEPLOY_TARGET: "own-server",
        SUPABASE_UPSTREAM_URL: "https://rehearsal.happy-class-mate.pages.dev/sb/",
      }),
    ).toEqual({
      target: "own-server",
      upstreamUrl: "https://rehearsal.happy-class-mate.pages.dev/sb",
    });

    expect(() => resolveDeployTarget({ HEC_DEPLOY_TARGET: "both" })).toThrow(/Unknown HEC_DEPLOY_TARGET/);
    expect(() => resolveDeployTarget({ HEC_DEPLOY_TARGET: "supabase,own-server" })).toThrow(/Unknown HEC_DEPLOY_TARGET/);
  });

  test(".github/workflows/deploy.yml and scripts/own-server/deploy.own-server.yml match and never allow both targets", () => {
    const liveYml = readFileSync(join(repoRoot, ".github", "workflows", "deploy.yml"), "utf8");
    const ownYml = readFileSync(join(repoRoot, "scripts", "own-server", "deploy.own-server.yml"), "utf8");
    expect(liveYml).toBe(ownYml);
    expect(liveYml).toContain("node scripts/ci/deploy-target.mjs");
    expect(liveYml).toContain("steps.target.outputs.target == 'supabase'");
    expect(liveYml).toContain("steps.target.outputs.target == 'own-server'");
  });
});

describe("hec-deploy-gate: fixed command allowlist, sudoers rule, and installer", () => {
  test(
    "rejects unauthorized actions, shell metacharacters, path traversal, and malformed arguments",
    () => {
      const forbiddenCommands = [
        "",
        "sh",
        "/bin/bash -i",
        "cat /etc/hec-supabase/keys.json",
        "psql -U postgres -c 'DROP TABLE students'",
        "list-migrations; id",
        "list-migrations && whoami",
        "list-migrations | cat",
        "list-migrations $(id)",
        "list-migrations `id`",
        "ping extra-arg",
        "deploy-functions --force",
        "apply-migration ../evil.sql " + "a".repeat(64),
        "apply-migration 20270101000000_ok.sql not-a-sha256",
        `apply-migration 20270101000000_ok.sql ${"a".repeat(64)} https://evil.example.test/runs/1`,
      ];

      for (const cmd of forbiddenCommands) {
        const r = spawnSync(PYTHON, [gateScript], {
          encoding: "utf8",
          env: {
            ...process.env,
            HEC_GATE_TEST_MODE: "1",
            SSH_ORIGINAL_COMMAND: cmd,
          },
        });
        expect(r.status).toBe(2);
        expect(r.stderr).toContain("hec-deploy-gate:");
      }
    },
    30_000,
  );

  test("ignores HEC_* test overrides when SUDO_USER is present", () => {
    const r = spawnSync(PYTHON, [gateScript, "--", "ping"], {
      encoding: "utf8",
      env: {
        ...process.env,
        SUDO_USER: "hec-deploy",
        HEC_GATE_TEST_MODE: "1",
        HEC_ETC_DIR: makeTempDir("hec-ignored-"),
      },
    });
    expect(r.status).not.toBe(0);
  });

  test("hec-deploy.sudoers grants only fixed hec-deploy-gate actions with env_reset, !requiretty, and !use_pty (and passes visudo when present)", () => {
    const text = readFileSync(sudoersFile, "utf8");
    expect(text).toContain("Defaults:hec-deploy env_reset, !requiretty, !use_pty");
    const ruleLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && !l.startsWith("Defaults"));
    expect(ruleLines.length).toBe(7);
    for (const line of ruleLines) {
      expect(line.startsWith("hec-deploy ALL=(root) NOPASSWD: /usr/local/sbin/hec-deploy-gate -- ")).toBe(true);
    }

    const visudo = existsSync("/usr/sbin/visudo") ? "/usr/sbin/visudo" : null;
    if (visudo) {
      if (process.getuid?.() === 0) {
        const tmpSudo = join(makeTempDir("hec-visudo-"), "hec-deploy");
        writeFileSync(tmpSudo, text, { mode: 0o440 });
        chmodSync(tmpSudo, 0o440);
        const r = spawnSync(visudo, ["-cf", tmpSudo], { encoding: "utf8" });
        expect(r.status).toBe(0);
      } else {
        // Non-root CI runners cannot chown tmpSudo to uid 0; validate sudoers grammar via stdin (`visudo -cf -`).
        const r = spawnSync(visudo, ["-cf", "-"], { input: text, encoding: "utf8" });
        expect(r.status).toBe(0);
      }
    }

    // Also verify countActiveRecordingJobs never queries missing relations on a minimal Postgres database.
    const seenQueries: string[] = [];
    const zero = countActiveRecordingJobs((sql: string) => {
      seenQueries.push(sql);
      return ["f"];
    });
    expect(zero).toBe(0);
    expect(seenQueries.every((q) => !q.includes("FROM public.class_recordings") && !q.includes("FROM public.lark_raw_uploads"))).toBe(true);
  });

  test(
    "install_deploy_gate.sh stages gate script, sudoers rule, and forced-command authorized_keys cleanly",
    () => {
      const bash = findBash();
      if (!bash) return;
      const stageRoot = makeTempDir("hec-gate-install-");
      const fakePubKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILM+syntheticDeployKeyForUnitTestingOnly00000 deploy@synthetic";
      const toPosix = (p: string) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`);
      const scriptArg = process.platform === "win32" ? toPosix(installScript) : installScript;
      const rootArg = process.platform === "win32" ? toPosix(stageRoot) : stageRoot;

      const r = spawnSync(bash, [scriptArg, "--root-dir", rootArg, "--pubkey", fakePubKey], { encoding: "utf8" });
      expect(r.status).toBe(0);
      expect(existsSync(join(stageRoot, "usr", "local", "sbin", "hec-deploy-gate"))).toBe(true);
      expect(existsSync(join(stageRoot, "etc", "sudoers.d", "hec-deploy"))).toBe(true);

      const authKeys = readFileSync(join(stageRoot, "home", "hec-deploy", ".ssh", "authorized_keys"), "utf8").trim();
      expect(authKeys).toBe(
        `command="/usr/local/sbin/hec-deploy-gate",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty,no-user-rc ${fakePubKey}`,
      );

      const badKey = spawnSync(bash, [scriptArg, "--root-dir", rootArg, "--pubkey", "not-an-ssh-key"], { encoding: "utf8" });
      expect(badKey.status).not.toBe(0);
    },
    20_000,
  );
});

describe("edge_main_index.ts: outbound boot check while HEC_DISABLE_OUTBOUND=1", () => {
  test("compiles and boots outbound worker on OPTIONS without running worker.fetch, and returns 500 if worker fails to boot", async () => {
    let fetchCalled = false;
    let bootShouldThrow = false;
    const router = createEdgeRouter({
      getEnvObj: () => ({
        JWT_SECRET: "unit-test-secret",
        HEC_DISABLE_OUTBOUND: "1",
        SUPABASE_URL: "http://hec-supa-gateway:8000",
      }),
      statEntry: async (fn) => fn === "zalo-bot",
      fs: { async readTextFile() { return "export {};"; } },
      createWorker: async () => {
        if (bootShouldThrow) throw new SyntaxError("Unexpected token in zalo-bot");
        return {
          async fetch() {
            fetchCalled = true;
            return new Response("should not execute while outbound disabled", { status: 200 });
          },
        };
      },
    });

    const okBoot = await router(new Request("http://hec-supa-functions:9000/functions/v1/zalo-bot", { method: "OPTIONS" }));
    expect(okBoot.status).toBe(204);
    expect(fetchCalled).toBe(false);

    const blockedPost = await router(new Request("http://hec-supa-functions:9000/functions/v1/zalo-bot", { method: "POST" }));
    expect(blockedPost.status).toBe(503);
    expect(fetchCalled).toBe(false);

    bootShouldThrow = true;
    const failedBoot = await router(new Request("http://hec-supa-functions:9000/functions/v1/zalo-bot", { method: "OPTIONS" }));
    expect(failedBoot.status).toBe(500);
    expect(fetchCalled).toBe(false);
  });
});

describe("Functions and own-server infra deploys via hec-deploy-gate (atomic swap, start check, rollback)", () => {
  async function withRuntimeHarness(
    fn: (ctx: {
      repo: string;
      optDir: string;
      etcDir: string;
      env: Record<string, string>;
      deployAsync: (base: string, target: string, namesFile: string) => Promise<{ code: number; combined: string }>;
      getRestarts: () => number;
      getGatewayReloads: () => number;
      setBusyCount: (n: number) => void;
    }) => Promise<void>,
  ) {
    const root = makeTempDir("hec-deploy-harness-");
    const repo = join(root, "repo");
    const optDir = join(root, "opt");
    const etcDir = join(root, "etc");
    const binDir = join(root, "bin");
    mkdirSync(repo, { recursive: true });
    mkdirSync(join(optDir, "functions", "_main"), { recursive: true });
    mkdirSync(join(optDir, "functions", "_lib"), { recursive: true });
    mkdirSync(etcDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });

    writeFileSync(
      join(etcDir, "keys.json"),
      JSON.stringify({ db_password: "synthetic-db-password", anon_key: "synthetic-anon", gate: "synthetic-gate-secret" }),
      "utf8",
    );

    // Seed initial live /opt/hec-supabase tree (v1)
    writeFileSync(join(optDir, "setup_hec_supabase.py"), "# setup v1\nX = 1\n", "utf8");
    writeFileSync(join(optDir, "nginx.conf"), "# nginx v1\nworker_processes auto;\n", "utf8");
    writeFileSync(join(optDir, "edge_main_index.ts"), "// router v1\nexport const V = 1;\n", "utf8");
    writeFileSync(join(optDir, "functions", "_main", "index.ts"), "// router v1\nexport const V = 1;\n", "utf8");
    writeFileSync(join(optDir, "functions", "config.toml"), 'project_id = "hec"\n', "utf8");
    writeFileSync(join(optDir, "functions", "_lib", "shared.ts"), 'export const tag = "v1";\n', "utf8");
    mkdirSync(join(optDir, "functions", "alpha"), { recursive: true });
    writeFileSync(join(optDir, "functions", "alpha", "index.ts"), 'import { tag } from "../_lib/shared.ts";\nexport default tag; // v1\n', "utf8");
    writeFileSync(join(optDir, "functions", "alpha", "obsolete.ts"), "export const old = true;\n", "utf8");
    mkdirSync(join(optDir, "functions", "beta"), { recursive: true });
    writeFileSync(join(optDir, "functions", "beta", "index.ts"), "export const beta = 'v1';\n", "utf8");

    // Seed git repo matching v1
    writeFiles(repo, {
      "scripts/own-server/setup_hec_supabase.py": "# setup v1\nX = 1\n",
      "scripts/own-server/nginx.conf": "# nginx v1\nworker_processes auto;\n",
      "scripts/own-server/edge_main_index.ts": "// router v1\nexport const V = 1;\n",
      "supabase/config.toml": 'project_id = "hec"\n',
      "supabase/functions/_lib/shared.ts": 'export const tag = "v1";\n',
      "supabase/functions/alpha/index.ts": 'import { tag } from "../_lib/shared.ts";\nexport default tag; // v1\n',
      "supabase/functions/alpha/obsolete.ts": "export const old = true;\n",
      "supabase/functions/beta/index.ts": "export const beta = 'v1';\n",
    });
    gitIn(repo, "init", "-q");
    gitIn(repo, "add", "-A");
    gitIn(repo, "commit", "-qm", "v1 baseline");

    const busyFile = join(root, "busy-count.txt");
    const restartCountFile = join(root, "restarts.txt");
    const reloadCountFile = join(root, "reloads.txt");
    const snapshotDir = join(root, "running-functions");
    writeFileSync(busyFile, "0", "utf8");
    writeFileSync(restartCountFile, "0", "utf8");
    writeFileSync(reloadCountFile, "0", "utf8");

    const fakePsqlPy = join(binDir, "fake_psql.py");
    writeFileSync(
      fakePsqlPy,
      [
        "import pathlib, sys",
        "sql = ' '.join(sys.argv[1:])",
        "if 'to_regclass' in sql:",
        "    print('1,1')",
        "elif 'lark_raw_uploads' in sql:",
        "    print('0')",
        "else:",
        `    print(pathlib.Path(${JSON.stringify(busyFile)}).read_text().strip())`,
      ].join("\n") + "\n",
      "utf8",
    );

    const restartPy = join(binDir, "restart_functions.py");
    writeFileSync(
      restartPy,
      [
        "import pathlib, shutil",
        `cnt_p = pathlib.Path(${JSON.stringify(restartCountFile)})`,
        "cnt_p.write_text(str(int(cnt_p.read_text().strip()) + 1))",
        `snap = pathlib.Path(${JSON.stringify(snapshotDir)})`,
        "shutil.rmtree(snap, ignore_errors=True)",
        `shutil.copytree(pathlib.Path(${JSON.stringify(join(optDir, "functions"))}), snap)`,
      ].join("\n") + "\n",
      "utf8",
    );
    execFileSync(PYTHON, [restartPy]);
    writeFileSync(restartCountFile, "0", "utf8");

    const validateNginxPy = join(binDir, "validate_nginx.py");
    writeFileSync(
      validateNginxPy,
      [
        "import pathlib, sys",
        "txt = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')",
        "if 'INVALID_NGINX_DIRECTIVE' in txt:",
        "    sys.stderr.write('nginx: [emerg] unknown directive INVALID_NGINX_DIRECTIVE\\n')",
        "    sys.exit(1)",
      ].join("\n") + "\n",
      "utf8",
    );

    const reloadGatewayPy = join(binDir, "reload_gateway.py");
    writeFileSync(
      reloadGatewayPy,
      [
        "import pathlib",
        `cnt_p = pathlib.Path(${JSON.stringify(reloadCountFile)})`,
        "cnt_p.write_text(str(int(cnt_p.read_text().strip()) + 1))",
      ].join("\n") + "\n",
      "utf8",
    );

    const fnServer = Bun.serve({
      port: 0,
      fetch(req) {
        const u = new URL(req.url);
        const mainCode = existsSync(join(snapshotDir, "_main", "index.ts"))
          ? readFileSync(join(snapshotDir, "_main", "index.ts"), "utf8")
          : "";
        if (mainCode.includes("BROKEN_ROUTER")) {
          return new Response("router crash", { status: 500 });
        }
        if (u.pathname === "/_internal/health") {
          return new Response('{"ok":true}', { status: 200 });
        }
        const fnName = u.pathname.replace(/^\/functions\/v1\//, "").split("/")[0];
        const fnPath = join(snapshotDir, fnName, "index.ts");
        if (!existsSync(fnPath)) return new Response('{"message":"Function not found"}', { status: 404 });
        const code = readFileSync(fnPath, "utf8");
        const libPath = join(snapshotDir, "_lib", "shared.ts");
        const libCode = existsSync(libPath) ? readFileSync(libPath, "utf8") : "";
        if (code.includes("DOES_NOT_START") || libCode.includes("BROKEN_SHARED")) {
          return new Response('{"code":"BOOT_ERROR","message":"Function execution failed"}', { status: 500 });
        }
        return new Response(null, { status: 204 });
      },
    });

    const gwServer = Bun.serve({
      port: 0,
      fetch(req) {
        const liveNginx = readFileSync(join(optDir, "nginx.conf"), "utf8");
        if (liveNginx.includes("RUNTIME_502")) {
          return new Response("bad gateway", { status: 502 });
        }
        const u = new URL(req.url);
        if (u.pathname === "/healthz") return new Response('{"ok":true}', { status: 200 });
        return new Response('{"code":401,"message":"Invalid JWT"}', { status: 401 });
      },
    });

    const doorServer = Bun.serve({
      port: 0,
      fetch(req) {
        const liveNginx = readFileSync(join(optDir, "nginx.conf"), "utf8");
        if (liveNginx.includes("BROKEN_DOOR_OPEN")) {
          return new Response('{"ok":true}', { status: 200 });
        }
        if (req.headers.get("X-Hec-Gate") !== "synthetic-gate-secret") {
          return new Response("Forbidden", { status: 403 });
        }
        return new Response('{"ok":true}', { status: 200 });
      },
    });

    const q = (s: string) => `"${s}"`;
    const env: Record<string, string> = {
      ...(process.env as Record<string, string>),
      HEC_DEPLOY_TARGET: "own-server",
      HEC_GATE_TEST_MODE: "1",
      HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(gateScript)}`,
      HEC_OPT_DIR: optDir,
      HEC_ETC_DIR: etcDir,
      HEC_LOCK_PATH: join(root, "deploy.lock"),
      HEC_DB_URL: "postgresql://postgres@127.0.0.1:5432/postgres",
      HEC_PSQL_BIN: `${q(PYTHON)} ${q(fakePsqlPy)}`,
      HEC_FUNCTIONS_BOOT_URL: `http://127.0.0.1:${fnServer.port}`,
      HEC_GATEWAY_URL: `http://127.0.0.1:${gwServer.port}`,
      HEC_GATE_DOOR_URL: `http://127.0.0.1:${doorServer.port}`,
      HEC_RESTART_FUNCTIONS_CMD: `${q(PYTHON)} ${q(restartPy)}`,
      HEC_VALIDATE_NGINX_CMD: `${q(PYTHON)} ${q(validateNginxPy)}`,
      HEC_RELOAD_GATEWAY_CMD: `${q(PYTHON)} ${q(reloadGatewayPy)}`,
      HEC_BUSY_POLL_S: "0.08",
      HEC_BUSY_TIMEOUT_S: "5",
      HEC_BOOT_TRIES: "2",
      HEC_BOOT_WAIT_S: "0.05",
    };

    const deployAsync = (base: string, target: string, namesFile: string) =>
      runNodeAsync([deployOwnServerScript, "--base", base, "--target", target, "--names", namesFile], env, repo);

    try {
      await fn({
        repo,
        optDir,
        etcDir,
        env,
        deployAsync,
        getRestarts: () => Number(readFileSync(restartCountFile, "utf8").trim()),
        getGatewayReloads: () => Number(readFileSync(reloadCountFile, "utf8").trim()),
        setBusyCount: (n: number) => writeFileSync(busyFile, String(n), "utf8"),
      });
    } finally {
      fnServer.stop(true);
      gwServer.stop(true);
      doorServer.stop(true);
    }
  }

  test(
    "copies only changed functions + _lib imports, deletes removed files in changed function, restarts once, and verifies start",
    async () => {
      await withRuntimeHarness(async ({ repo, optDir, deployAsync, getRestarts }) => {
        const base = gitIn(repo, "rev-parse", "HEAD");
        writeFileSync(join(repo, "supabase", "functions", "_lib", "shared.ts"), 'export const tag = "v2";\n', "utf8");
        writeFileSync(
          join(repo, "supabase", "functions", "alpha", "index.ts"),
          'import { tag } from "../_lib/shared.ts";\nexport default tag; // v2\n',
          "utf8",
        );
        rmSync(join(repo, "supabase", "functions", "alpha", "obsolete.ts"));
        gitIn(repo, "add", "-A");
        gitIn(repo, "commit", "-qm", "update alpha to v2");
        const target = gitIn(repo, "rev-parse", "HEAD");

        const archiveBytes = packFunctionsArchive(repo, { functions: ["alpha"], commit: target, base });
        expect(archiveBytes.byteLength).toBeGreaterThan(100);
        const namesList = join(repo, "names.txt");
        writeFileSync(namesList, "alpha\n", "utf8");

        const res = await deployAsync(base, target, namesList);
        expect(res.code).toBe(0);
        expect(getRestarts()).toBe(1);
        expect(readFileSync(join(optDir, "functions", "alpha", "index.ts"), "utf8")).toContain("// v2");
        expect(existsSync(join(optDir, "functions", "alpha", "obsolete.ts"))).toBe(false);
        expect(readFileSync(join(optDir, "functions", "beta", "index.ts"), "utf8")).toBe("export const beta = 'v1';\n");
      });
    },
    20_000,
  );

  test(
    "a truncated/corrupt upload leaves /opt/hec-supabase/functions untouched (either whole or not there)",
    async () => {
      await withRuntimeHarness(async ({ optDir, env, getRestarts }) => {
        const corrupt = Buffer.from("not-a-valid-gzip-tar-stream");
        const r = spawnSync(PYTHON, [gateScript], {
          input: corrupt,
          encoding: "utf8",
          env: { ...env, SSH_ORIGINAL_COMMAND: "deploy-functions" },
        });
        expect(r.status).not.toBe(0);
        expect(getRestarts()).toBe(0);
        expect(readFileSync(join(optDir, "functions", "alpha", "index.ts"), "utf8")).toContain("// v1");

        const badTar = gzipSync(Buffer.alloc(1024, 0));
        const rEmpty = spawnSync(PYTHON, [gateScript], {
          input: badTar,
          encoding: "utf8",
          env: { ...env, SSH_ORIGINAL_COMMAND: "deploy-functions" },
        });
        expect(rEmpty.status).not.toBe(0);
        expect(getRestarts()).toBe(0);
      });
    },
    20_000,
  );

  test(
    "when a changed function does not start, puts the entire last good version back and restarts the service",
    async () => {
      await withRuntimeHarness(async ({ repo, optDir, deployAsync, getRestarts }) => {
        const base = gitIn(repo, "rev-parse", "HEAD");
        writeFileSync(join(repo, "supabase", "functions", "_lib", "shared.ts"), 'export const tag = "v2-coupled";\n', "utf8");
        writeFileSync(
          join(repo, "supabase", "functions", "alpha", "index.ts"),
          'import { tag } from "../_lib/shared.ts";\nexport default tag; // v2\n',
          "utf8",
        );
        writeFileSync(join(repo, "supabase", "functions", "beta", "index.ts"), "export const beta = 'DOES_NOT_START';\n", "utf8");
        mkdirSync(join(repo, "supabase", "functions", "newbroken"), { recursive: true });
        writeFileSync(join(repo, "supabase", "functions", "newbroken", "index.ts"), "export const nb = 'DOES_NOT_START';\n", "utf8");
        gitIn(repo, "add", "-A");
        gitIn(repo, "commit", "-qm", "broken beta and newbroken");
        const target = gitIn(repo, "rev-parse", "HEAD");

        const namesList = join(repo, "names.txt");
        writeFileSync(namesList, "alpha\nbeta\nnewbroken\n", "utf8");

        const res = await deployAsync(base, target, namesList);
        expect(res.code).toBe(1);
        expect(res.combined).toContain("::error title=Edge function put back::");
        expect(getRestarts()).toBe(2);

        expect(readFileSync(join(optDir, "functions", "beta", "index.ts"), "utf8")).toBe("export const beta = 'v1';\n");
        expect(readFileSync(join(optDir, "functions", "alpha", "index.ts"), "utf8")).toContain("// v1");
        expect(readFileSync(join(optDir, "functions", "_lib", "shared.ts"), "utf8")).toBe('export const tag = "v1";\n');
        expect(existsSync(join(optDir, "functions", "newbroken"))).toBe(false);
      });
    },
    20_000,
  );

  test(
    "updates edge_main_index.ts, nginx.conf, and setup_hec_supabase.py when they change, and rolls back broken config",
    async () => {
      await withRuntimeHarness(async ({ repo, optDir, env, deployAsync, getRestarts, getGatewayReloads }) => {
        const base = gitIn(repo, "rev-parse", "HEAD");
        writeFileSync(join(repo, "scripts", "own-server", "setup_hec_supabase.py"), "# setup v2\nX = 2\n", "utf8");
        writeFileSync(join(repo, "scripts", "own-server", "nginx.conf"), "# nginx v2\nworker_processes 2;\n", "utf8");
        writeFileSync(join(repo, "scripts", "own-server", "edge_main_index.ts"), "// router v2\nexport const V = 2;\n", "utf8");
        gitIn(repo, "add", "-A");
        gitIn(repo, "commit", "-qm", "update setup, nginx, and edge_main_index");
        const target = gitIn(repo, "rev-parse", "HEAD");

        expect(ownServerInfraChanges(repo, base, target)).toEqual({
          router: true,
          nginx: true,
          setup: true,
          configToml: false,
          deletedFunctions: [],
        });

        const emptyNames = join(repo, "names.txt");
        writeFileSync(emptyNames, "", "utf8");
        const okRes = await deployAsync(base, target, emptyNames);
        expect(okRes.code).toBe(0);
        expect(readFileSync(join(optDir, "setup_hec_supabase.py"), "utf8")).toContain("# setup v2");
        expect(readFileSync(join(optDir, "nginx.conf"), "utf8")).toContain("# nginx v2");
        expect(readFileSync(join(optDir, "edge_main_index.ts"), "utf8")).toContain("// router v2");
        expect(readFileSync(join(optDir, "functions", "_main", "index.ts"), "utf8")).toContain("// router v2");
        expect(getGatewayReloads()).toBe(1);
        expect(getRestarts()).toBe(1);

        // Broken nginx.conf syntax rejected before touching live file
        const base2 = target;
        writeFileSync(join(repo, "scripts", "own-server", "nginx.conf"), "INVALID_NGINX_DIRECTIVE;\n", "utf8");
        gitIn(repo, "commit", "-qam", "invalid nginx directive");
        const target2 = gitIn(repo, "rev-parse", "HEAD");
        expect((await deployAsync(base2, target2, emptyNames)).code).toBe(1);
        expect(readFileSync(join(optDir, "nginx.conf"), "utf8")).toContain("# nginx v2");

        // Broken tunnel gate on port 8001 triggers automatic rollback of nginx.conf
        writeFileSync(join(repo, "scripts", "own-server", "nginx.conf"), "# BROKEN_DOOR_OPEN\n", "utf8");
        gitIn(repo, "commit", "-qam", "broken gate door");
        const target3 = gitIn(repo, "rev-parse", "HEAD");
        expect((await deployAsync(base2, target3, emptyNames)).code).toBe(1);
        expect(readFileSync(join(optDir, "nginx.conf"), "utf8")).toContain("# nginx v2");

        // Invalid Python syntax in setup_hec_supabase.py rejected before touching live file
        const badSetupArchive = buildTarGz([
          { path: "setup_hec_supabase.py", data: "def broken(:\n", mode: 0o755 },
          { path: "manifest.json", data: '{"setup":true}', mode: 0o644 },
        ]);
        const rBadPy = spawnSync(PYTHON, [gateScript], {
          input: badSetupArchive,
          encoding: "utf8",
          env: { ...env, SSH_ORIGINAL_COMMAND: "deploy-infra" },
        });
        expect(rBadPy.status).not.toBe(0);
        expect(readFileSync(join(optDir, "setup_hec_supabase.py"), "utf8")).toContain("# setup v2");
      });
    },
    30_000,
  );

  test(
    "waits while a lesson is being recorded before deploying functions",
    async () => {
      await withRuntimeHarness(async ({ repo, optDir, env, setBusyCount }) => {
        const base = gitIn(repo, "rev-parse", "HEAD");
        writeFileSync(
          join(repo, "supabase", "functions", "beta", "index.ts"),
          "export const beta = 'v2-after-recording';\n",
          "utf8",
        );
        gitIn(repo, "commit", "-qam", "beta v2");
        const target = gitIn(repo, "rev-parse", "HEAD");
        const archive = packFunctionsArchive(repo, { functions: ["beta"], commit: target, base });

        setBusyCount(2);
        const child = spawn(PYTHON, [gateScript], {
          env: { ...env, SSH_ORIGINAL_COMMAND: "deploy-functions" },
          stdio: ["pipe", "pipe", "pipe"],
        });
        child.stdin.write(archive);
        child.stdin.end();

        let stderr = "";
        child.stderr.on("data", (d) => {
          stderr += d.toString();
        });

        const waitDeadline = Date.now() + 5000;
        while (!stderr.includes("Waiting while 2 recording/upload job(s) finish") && Date.now() < waitDeadline) {
          await new Promise((r) => setTimeout(r, 30));
        }
        expect(stderr).toContain("Waiting while 2 recording/upload job(s) finish");
        expect(readFileSync(join(optDir, "functions", "beta", "index.ts"), "utf8")).toBe("export const beta = 'v1';\n");

        setBusyCount(0);
        const exitCode = await new Promise<number>((resolve) => child.on("close", (c) => resolve(c ?? 1)));
        expect(exitCode).toBe(0);
        expect(readFileSync(join(optDir, "functions", "beta", "index.ts"), "utf8")).toBe(
          "export const beta = 'v2-after-recording';\n",
        );
      });
    },
    20_000,
  );
});

// ---------------------------------------------------------------------------
// Local & CI practice Postgres database (PGlite): runs everywhere (Windows + Linux)
// ---------------------------------------------------------------------------
describe("Practice Postgres database (PGlite): apply-migrations.mjs + hec-deploy-gate end-to-end", () => {
  test(
    "waits for active recording, writes ops_migration_ledger, and rolls back halfway-failed migrations leaving zero partial state",
    async () => {
      const db = new PGlite();
      await db.exec(`
        CREATE ROLE anon;
        CREATE ROLE authenticated;
        CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
          $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
        CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
        CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
        CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
          LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
          $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;

        CREATE TABLE public.students (
          id int PRIMARY KEY,
          full_name text NOT NULL,
          notes text
        );
        INSERT INTO public.students (id, full_name, notes) VALUES
          (1, 'Minh Synthetic', 'baseline'),
          (2, 'Linh Synthetic', 'baseline');

        CREATE TABLE public.class_recordings (
          id int PRIMARY KEY,
          status text NOT NULL,
          started_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE public.lark_raw_uploads (
          id int PRIMARY KEY,
          state text NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      // Serialize PGlite operations over a local HTTP bridge for the psql CLI shim
      let sawBusyCheck = false;
      let queue = Promise.resolve();
      const pgServer = Bun.serve({
        port: 0,
        async fetch(req) {
          const payload = (await req.json()) as { singleTx: boolean; steps: string[] };
          if (payload.steps.some((s) => s.includes("FROM public.class_recordings"))) sawBusyCheck = true;
          const runOp = async () => {
            try {
              if (payload.singleTx) await db.exec("BEGIN");
              const lines: string[] = [];
              for (const sql of payload.steps) {
                const results = await db.exec(sql);
                for (const res of results) {
                  for (const row of res.rows ?? []) {
                    const vals = Object.values(row as Record<string, unknown>).map((v) =>
                      typeof v === "boolean" ? (v ? "t" : "f") : v === null || v === undefined ? "" : String(v),
                    );
                    lines.push(vals.join("|"));
                  }
                }
              }
              if (payload.singleTx) await db.exec("COMMIT");
              return new Response(JSON.stringify({ ok: true, stdout: lines.join("\n") + (lines.length ? "\n" : "") }), {
                status: 200,
              });
            } catch (e) {
              try {
                await db.exec("ROLLBACK");
              } catch {
                // ignore
              }
              const msg = e instanceof Error ? e.message : String(e);
              return new Response(JSON.stringify({ ok: false, stderr: `ERROR:  ${msg}\n` }), { status: 200 });
            }
          };
          const next = queue.then(runOp, runOp);
          queue = next.then(
            () => undefined,
            () => undefined,
          );
          return next;
        },
      });

      const root = makeTempDir("hec-pglite-practice-");
      const etcDir = join(root, "etc");
      const optDir = join(root, "opt");
      const migsDir = join(root, "migrations");
      mkdirSync(etcDir, { recursive: true });
      mkdirSync(optDir, { recursive: true });
      mkdirSync(migsDir, { recursive: true });
      writeFileSync(join(etcDir, "keys.json"), JSON.stringify({ db_password: "synthetic" }), "utf8");

      const psqlBridgePy = join(root, "pglite_psql.py");
      writeFileSync(
        psqlBridgePy,
        [
          "import json, pathlib, sys, urllib.request",
          "args = sys.argv[1:]",
          "single_tx = False",
          "steps = []",
          "i = 0",
          "while i < len(args):",
          "    a = args[i]",
          "    if a == '-1':",
          "        single_tx = True; i += 1",
          "    elif a in ('-c', '--command'):",
          "        steps.append(args[i + 1]); i += 2",
          "    elif a in ('-f', '--file'):",
          "        steps.append(pathlib.Path(args[i + 1]).read_text(encoding='utf-8')); i += 2",
          "    elif a in ('-d', '-v', '-U', '-h', '-p'):",
          "        i += 2",
          "    else:",
          "        i += 1",
          `req = urllib.request.Request('http://127.0.0.1:${pgServer.port}', data=json.dumps({'singleTx': single_tx, 'steps': steps}).encode('utf-8'), headers={'Content-Type': 'application/json'})`,
          "resp = json.loads(urllib.request.urlopen(req, timeout=30).read().decode('utf-8'))",
          "if not resp['ok']:",
          "    sys.stderr.write(resp['stderr'])",
          "    sys.exit(3)",
          "sys.stdout.write(resp['stdout'])",
        ].join("\n") + "\n",
        "utf8",
      );

      writeFileSync(join(migsDir, LEDGER_FILE), readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE)));
      writeFileSync(
        join(migsDir, "20261208160000_ops_server_checkin.sql"),
        "CREATE TABLE public.synthetic_checkin (ran_as text NOT NULL DEFAULT current_user);\nINSERT INTO public.synthetic_checkin DEFAULT VALUES;\n",
      );
      writeFileSync(
        join(migsDir, "20261208180000_ops_schema_check.sql"),
        "CREATE FUNCTION public.ops_schema_check(jsonb) RETURNS jsonb LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;\n",
      );
      writeFileSync(
        join(migsDir, "20261208190000_ops_device_checkin.sql"),
        "CREATE TABLE public.ops_device_checkins (device text);\nCREATE FUNCTION public.ops_device_checkin() RETURNS void LANGUAGE sql AS 'SELECT 1';\n",
      );
      writeFileSync(
        join(migsDir, "20270102010000_own_tx_clean.sql"),
        "BEGIN;\nCREATE TABLE public.practice_clean_own_tx (id int PRIMARY KEY, who text DEFAULT current_user);\nINSERT INTO public.practice_clean_own_tx (id) VALUES (10);\nCOMMIT;\n",
      );
      writeFileSync(
        join(migsDir, "20270102020000_by_hand_skip.sql"),
        "-- deploy: by hand\nCREATE TABLE public.must_stay_skipped (id int);\n",
      );
      writeFileSync(
        join(migsDir, "20270102030000_fails_halfway_plain.sql"),
        [
          "CREATE TABLE public.halfway_ghost_table (id int);",
          "UPDATE public.students SET notes = 'mutated-before-crash' WHERE id = 1;",
          "INSERT INTO public.students (id, full_name, notes) VALUES (1, 'Duplicate PK Crash', 'boom');",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(migsDir, "20270102040000_queued_after_failure.sql"),
        "CREATE TABLE public.after_failure_table (id int);\n",
      );

      const q = (s: string) => `"${s}"`;
      const baseEnv: Record<string, string> = {
        ...(process.env as Record<string, string>),
        HEC_DEPLOY_TARGET: "own-server",
        HEC_GATE_TEST_MODE: "1",
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(gateScript)}`,
        HEC_ETC_DIR: etcDir,
        HEC_OPT_DIR: optDir,
        HEC_LOCK_PATH: join(root, "gate.lock"),
        HEC_DB_URL: "postgresql://postgres@127.0.0.1/postgres",
        HEC_PSQL_BIN: `${q(PYTHON)} ${q(psqlBridgePy)}`,
        HEC_MIGRATIONS_DIR: migsDir,
        HEC_BUSY_POLL_S: "0.1",
        HEC_BUSY_TIMEOUT_S: "8",
        GITHUB_REPOSITORY: "vintiz-dot/happy-english-club-team-ef716384",
        GITHUB_RUN_ID: "902",
        GITHUB_SERVER_URL: "https://github.com",
      };

      try {
        // 1. Active recording blocks deploy until recording finishes
        await db.exec("INSERT INTO public.class_recordings (id, status, started_at, updated_at) VALUES (1, 'recording', now(), now());");
        sawBusyCheck = false;
        const pendingRun = runNodeAsync([applyMigrationsScript], baseEnv);
        const busyDeadline = Date.now() + 5000;
        while (!sawBusyCheck && Date.now() < busyDeadline) {
          await new Promise((r) => setTimeout(r, 30));
        }
        await new Promise((r) => setTimeout(r, 120));
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.ops_migration_ledger') IS NOT NULL AS ok")).rows[0].ok).toBe(false);

        await db.exec("UPDATE public.class_recordings SET status = 'complete', updated_at = now() WHERE id = 1;");
        const first = await pendingRun;
        expect(first.code).toBe(1);
        expect(first.combined).toContain("Waiting while 1 recording/upload job(s) finish");
        expect(first.combined).toContain("::warning title=Database update left for pasting::20270102020000_by_hand_skip.sql");
        expect(first.combined).toContain("::error title=Database update failed::20270102030000_fails_halfway_plain.sql");

        // Halfway failure left ZERO partial table, ZERO mutated student row, ZERO ledger row, and stopped before 040000
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.halfway_ghost_table') IS NULL AS ok")).rows[0].ok).toBe(true);
        expect((await db.query<{ notes: string }>("SELECT notes FROM public.students WHERE id = 1")).rows[0].notes).toBe("baseline");
        expect(
          (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.ops_migration_ledger WHERE file = '20270102030000_fails_halfway_plain.sql'"))
            .rows[0].n,
        ).toBe(0);
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.after_failure_table') IS NULL AS ok")).rows[0].ok).toBe(true);

        // 2. BEGIN...COMMIT migration failing halfway also leaves ZERO partial changes
        writeFileSync(
          join(migsDir, "20270102030000_fails_halfway_plain.sql"),
          [
            "BEGIN;",
            "CREATE TABLE public.halfway_owntx_ghost (id int);",
            "UPDATE public.students SET notes = 'mutated-in-begin' WHERE id = 2;",
            "SELECT 1 / 0;",
            "COMMIT;",
          ].join("\n") + "\n",
        );
        const second = await runNodeAsync([applyMigrationsScript], baseEnv);
        expect(second.code).toBe(1);
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.halfway_owntx_ghost') IS NULL AS ok")).rows[0].ok).toBe(true);
        expect((await db.query<{ notes: string }>("SELECT notes FROM public.students WHERE id = 2")).rows[0].notes).toBe("baseline");

        // 3. Fix migration and record by-hand file -> completes cleanly
        writeFileSync(
          join(migsDir, "20270102030000_fails_halfway_plain.sql"),
          "CREATE TABLE public.repaired_table (id int PRIMARY KEY);\nINSERT INTO public.repaired_table VALUES (42);\n",
        );
        const third = await runNodeAsync([applyMigrationsScript, "--already-in", "20270102020000_by_hand_skip.sql"], baseEnv);
        expect(third.code).toBe(0);
        expect((await db.query<{ id: number }>("SELECT id FROM public.repaired_table")).rows[0].id).toBe(42);
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.after_failure_table') IS NOT NULL AS ok")).rows[0].ok).toBe(true);
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.must_stay_skipped') IS NULL AS ok")).rows[0].ok).toBe(true);

        const fourth = await runNodeAsync([applyMigrationsScript], baseEnv);
        expect(fourth.code).toBe(0);
        expect(fourth.stdout).toContain("Every database update on main is in.");
      } finally {
        pgServer.stop(true);
        await db.close();
      }
    },
    45_000,
  );
});

// ---------------------------------------------------------------------------
// Practice Postgres database in Docker: real container mode (`docker exec ... psql -U postgres`)
// Runs automatically on GitHub Actions ubuntu-24.04 (website.yml) and any host with Docker.
// ---------------------------------------------------------------------------
const dockerReady = hasDockerDaemon();
if (!dockerReady) {
  console.log("ownServerDeploy Docker Postgres practice suite: skipped locally (no Docker daemon on this host)");
}

describe.skipIf(!dockerReady)("Practice database in Docker (hec-deploy-gate + apply-migrations.mjs as postgres)", () => {
  const containerName = `hec-practice-db-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const dbPassword = `pw_${createHash("sha256").update(containerName).digest("hex").slice(0, 24)}`;
  let started = false;

  afterAll(() => {
    if (started) {
      spawnSync("docker", ["rm", "-f", containerName], { stdio: "ignore" });
    }
  });

  function dockerPsql(sql: string, user = "postgres"): string {
    const r = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        "-e",
        `PGPASSWORD=${dbPassword}`,
        containerName,
        "psql",
        "-h",
        "127.0.0.1",
        "-U",
        user,
        "-d",
        "postgres",
        "-X",
        "-q",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      { input: sql, encoding: "utf8" },
    );
    if (r.status !== 0) {
      throw new Error(`docker psql failed: ${r.stderr}`);
    }
    return r.stdout.trim();
  }

  test(
    "applies migrations as postgres in one transaction, waits for active recording, and leaves nothing half-done on halfway failure",
    async () => {
      const run = spawnSync(
        "docker",
        ["run", "-d", "--rm", "--name", containerName, "-e", `POSTGRES_PASSWORD=${dbPassword}`, "postgres:17-alpine"],
        { encoding: "utf8", timeout: 90_000 },
      );
      expect(run.status).toBe(0);
      started = true;

      let ready = false;
      for (let i = 0; i < 40; i++) {
        const chk = spawnSync(
          "docker",
          ["exec", "-e", `PGPASSWORD=${dbPassword}`, containerName, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
          { encoding: "utf8" },
        );
        if (chk.status === 0) {
          try {
            if (dockerPsql("SELECT 1;") === "1") {
              ready = true;
              break;
            }
          } catch {
            // still starting
          }
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      expect(ready).toBe(true);

      dockerPsql(`
        CREATE ROLE anon;
        CREATE ROLE authenticated;
        CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
          $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
        CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
        CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
        CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
          LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
          $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;

        CREATE TABLE public.students (
          id int PRIMARY KEY,
          full_name text NOT NULL,
          notes text
        );
        INSERT INTO public.students (id, full_name, notes) VALUES
          (1, 'Minh Synthetic', 'baseline'),
          (2, 'Linh Synthetic', 'baseline');

        CREATE TABLE public.class_recordings (
          id int PRIMARY KEY,
          status text NOT NULL,
          started_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE public.lark_raw_uploads (
          id int PRIMARY KEY,
          state text NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      const root = makeTempDir("hec-docker-practice-");
      const etcDir = join(root, "etc");
      const optDir = join(root, "opt");
      const migsDir = join(root, "migrations");
      mkdirSync(etcDir, { recursive: true });
      mkdirSync(optDir, { recursive: true });
      mkdirSync(migsDir, { recursive: true });
      writeFileSync(join(etcDir, "keys.json"), JSON.stringify({ db_password: dbPassword }), "utf8");

      writeFileSync(join(migsDir, LEDGER_FILE), readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE)));
      writeFileSync(
        join(migsDir, "20261208160000_ops_server_checkin.sql"),
        "CREATE TABLE public.synthetic_checkin (ran_as text NOT NULL DEFAULT current_user);\nINSERT INTO public.synthetic_checkin DEFAULT VALUES;\n",
      );
      writeFileSync(
        join(migsDir, "20261208180000_ops_schema_check.sql"),
        "CREATE FUNCTION public.ops_schema_check(jsonb) RETURNS jsonb LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;\n",
      );
      writeFileSync(
        join(migsDir, "20261208190000_ops_device_checkin.sql"),
        "CREATE TABLE public.ops_device_checkins (device text);\nCREATE FUNCTION public.ops_device_checkin() RETURNS void LANGUAGE sql AS 'SELECT 1';\n",
      );
      writeFileSync(
        join(migsDir, "20270102010000_own_tx_clean.sql"),
        "BEGIN;\nCREATE TABLE public.practice_clean_own_tx (id int PRIMARY KEY, who text DEFAULT current_user);\nINSERT INTO public.practice_clean_own_tx (id) VALUES (10);\nCOMMIT;\n",
      );
      writeFileSync(
        join(migsDir, "20270102020000_by_hand_skip.sql"),
        "-- deploy: by hand\nCREATE TABLE public.must_stay_skipped (id int);\n",
      );
      writeFileSync(
        join(migsDir, "20270102030000_fails_halfway_plain.sql"),
        [
          "CREATE TABLE public.halfway_ghost_table (id int);",
          "UPDATE public.students SET notes = 'mutated-before-crash' WHERE id = 1;",
          "INSERT INTO public.students (id, full_name, notes) VALUES (1, 'Duplicate PK Crash', 'boom');",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(migsDir, "20270102040000_queued_after_failure.sql"),
        "CREATE TABLE public.after_failure_table (id int);\n",
      );

      const q = (s: string) => `"${s}"`;
      const baseEnv: Record<string, string> = {
        ...(process.env as Record<string, string>),
        HEC_DEPLOY_TARGET: "own-server",
        HEC_GATE_TEST_MODE: "1",
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(gateScript)}`,
        HEC_ETC_DIR: etcDir,
        HEC_OPT_DIR: optDir,
        HEC_LOCK_PATH: join(root, "gate.lock"),
        HEC_DB_CONTAINER: containerName,
        HEC_MIGRATIONS_DIR: migsDir,
        HEC_BUSY_POLL_S: "0.15",
        HEC_BUSY_TIMEOUT_S: "10",
        GITHUB_REPOSITORY: "vintiz-dot/happy-english-club-team-ef716384",
        GITHUB_RUN_ID: "901",
        GITHUB_SERVER_URL: "https://github.com",
      };

      dockerPsql("INSERT INTO public.class_recordings (id, status, started_at, updated_at) VALUES (1, 'recording', now(), now());");

      const migProc = spawn("node", [applyMigrationsScript], { env: baseEnv, stdio: ["ignore", "pipe", "pipe"] });
      let combinedOut = "";
      migProc.stdout.on("data", (d) => {
        combinedOut += d.toString();
      });
      migProc.stderr.on("data", (d) => {
        combinedOut += d.toString();
      });

      await new Promise((r) => setTimeout(r, 500));
      expect(dockerPsql("SELECT to_regclass('public.ops_migration_ledger') IS NOT NULL;")).toBe("f");

      dockerPsql("UPDATE public.class_recordings SET status = 'complete', updated_at = now() WHERE id = 1;");
      const firstCode = await new Promise<number>((resolve) => migProc.on("close", (c) => resolve(c ?? 1)));

      expect(firstCode).toBe(1);
      expect(combinedOut).toContain("Waiting while 1 recording/upload job(s) finish");
      expect(combinedOut).toContain("::warning title=Database update left for pasting::20270102020000_by_hand_skip.sql");
      expect(combinedOut).toContain("::error title=Database update failed::20270102030000_fails_halfway_plain.sql");

      expect(dockerPsql("SELECT ran_as FROM public.synthetic_checkin;")).toBe("postgres");
      expect(dockerPsql("SELECT who FROM public.practice_clean_own_tx WHERE id = 10;")).toBe("postgres");

      expect(dockerPsql("SELECT to_regclass('public.halfway_ghost_table') IS NULL;")).toBe("t");
      expect(dockerPsql("SELECT notes FROM public.students WHERE id = 1;")).toBe("baseline");
      expect(
        dockerPsql("SELECT count(*) FROM public.ops_migration_ledger WHERE file = '20270102030000_fails_halfway_plain.sql';"),
      ).toBe("0");
      expect(dockerPsql("SELECT to_regclass('public.after_failure_table') IS NULL;")).toBe("t");

      writeFileSync(
        join(migsDir, "20270102030000_fails_halfway_plain.sql"),
        [
          "BEGIN;",
          "CREATE TABLE public.halfway_owntx_ghost (id int);",
          "UPDATE public.students SET notes = 'mutated-in-begin' WHERE id = 2;",
          "SELECT 1 / 0;",
          "COMMIT;",
        ].join("\n") + "\n",
      );
      const secondRun = spawnSync("node", [applyMigrationsScript], { encoding: "utf8", env: baseEnv });
      expect(secondRun.status).toBe(1);
      expect(dockerPsql("SELECT to_regclass('public.halfway_owntx_ghost') IS NULL;")).toBe("t");
      expect(dockerPsql("SELECT notes FROM public.students WHERE id = 2;")).toBe("baseline");
      expect(
        dockerPsql("SELECT count(*) FROM public.ops_migration_ledger WHERE file = '20270102030000_fails_halfway_plain.sql';"),
      ).toBe("0");

      writeFileSync(
        join(migsDir, "20270102030000_fails_halfway_plain.sql"),
        "CREATE TABLE public.repaired_table (id int PRIMARY KEY);\nINSERT INTO public.repaired_table VALUES (42);\n",
      );
      const thirdRun = spawnSync("node", [applyMigrationsScript, "--already-in", "20270102020000_by_hand_skip.sql"], {
        encoding: "utf8",
        env: baseEnv,
      });
      expect(thirdRun.status).toBe(0);
      expect(dockerPsql("SELECT id FROM public.repaired_table;")).toBe("42");
      expect(dockerPsql("SELECT to_regclass('public.after_failure_table') IS NOT NULL;")).toBe("t");
      expect(dockerPsql("SELECT to_regclass('public.must_stay_skipped') IS NULL;")).toBe("t");
      expect(
        dockerPsql("SELECT how FROM public.ops_migration_ledger WHERE file = '20270102020000_by_hand_skip.sql';"),
      ).toBe("by hand");
      expect(
        dockerPsql("SELECT how || '|' || run_url FROM public.ops_migration_ledger WHERE file = '20270102030000_fails_halfway_plain.sql';"),
      ).toBe("deploy|https://github.com/vintiz-dot/happy-english-club-team-ef716384/actions/runs/901");

      const fourthRun = spawnSync("node", [applyMigrationsScript], { encoding: "utf8", env: baseEnv });
      expect(fourthRun.status).toBe(0);
      expect(fourthRun.stdout).toContain("Every database update on main is in.");
    },
    120_000,
  );
});
