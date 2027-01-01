import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
// @ts-expect-error plain ESM helper
import { LEDGER_FILE, countActiveRecordingJobs } from "./ci/apply-migrations.mjs";
// @ts-expect-error plain ESM helper
import { runOwnServerDeploy } from "./ci/deploy-own-server.mjs";
// @ts-expect-error plain ESM helper
import { DEFAULT_SUPABASE_URL, resolveDeployTarget } from "./ci/deploy-target.mjs";
import {
  BWS_DOWNLOAD_URL,
  BWS_SHA256,
  BWS_VERSION,
  CLOUDFLARED_DOWNLOAD_URL,
  CLOUDFLARED_SHA256,
  CLOUDFLARED_VERSION,
  validateClientGateArgs,
  verifyFileSha256,
  // @ts-expect-error plain ESM helper
} from "./ci/own-server-gate.mjs";
import { createEdgeRouter } from "./own-server/edge_main_index";

const repoRoot = join(import.meta.dir, "..");
const gateScript = join(repoRoot, "scripts", "own-server", "hec-deploy-gate");
const sudoersFile = join(repoRoot, "scripts", "own-server", "hec-deploy.sudoers");
const installScript = join(repoRoot, "scripts", "own-server", "install_deploy_gate.sh");
const setupPyFile = join(repoRoot, "scripts", "own-server", "setup_hec_supabase.py");
const edgeMainFile = join(repoRoot, "scripts", "own-server", "edge_main_index.ts");
const nginxConfFile = join(repoRoot, "scripts", "own-server", "nginx.conf");
const deployOwnServerScript = join(repoRoot, "scripts", "ci", "deploy-own-server.mjs");

const temps: string[] = [];
afterAll(() => {
  for (const t of temps) rmSync(t, { recursive: true, force: true });
});

function makeTempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  chmodSync(d, 0o755);
  temps.push(d);
  return d;
}

function findPython(): string {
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
  if (process.platform === "win32") return false;
  const r = spawnSync("docker", ["info"], { encoding: "utf8", timeout: 10_000 });
  return r.status === 0;
}

function reserveEphemeralPort(): number {
  const srv = Bun.serve({ port: 0, fetch: () => new Response("ok") });
  const port = srv.port;
  srv.stop(true);
  if (!port) throw new Error("Could not allocate ephemeral port");
  return port;
}

function writeFiles(root: string, files: Record<string, string | Buffer>) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    if (Buffer.isBuffer(content)) writeFileSync(abs, content);
    else writeFileSync(abs, content, "utf8");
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

/** Computes a deterministic recursive SHA-256 manifest of every file path, mode, and content inside `rootDir`. */
function hashDirectoryTree(rootDir: string): { digest: string; entries: string[] } {
  const entries: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = relative(rootDir, full).replace(/\\/g, "/");
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        entries.push(`L:${rel}->${readlinkSync(full)}`);
      } else if (st.isDirectory()) {
        const mode = (st.mode & 0o777).toString(8);
        entries.push(`D:${rel}:${mode}`);
        walk(full);
      } else if (st.isFile()) {
        const mode = (st.mode & 0o777).toString(8);
        const sha = createHash("sha256").update(readFileSync(full)).digest("hex");
        entries.push(`F:${rel}:${mode}:${sha}`);
      }
    }
  };
  if (existsSync(rootDir)) walk(rootDir);
  const digest = createHash("sha256").update(entries.join("\n")).digest("hex");
  return { digest, entries };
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

async function runPyAsync(args: string[], env: Record<string, string>, cwd = repoRoot) {
  const proc = Bun.spawn([PYTHON, ...args], {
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

// ---------------------------------------------------------------------------
// Cross-platform unit & protocol tests (run on both Windows and Linux)
// ---------------------------------------------------------------------------
describe("Single setting routing (HEC_DEPLOY_TARGET), pinned downloads, and pre-install guard", () => {
  test("Test 12: no setting -> own-server, own-server -> own-server, supabase -> supabase, both -> refused", () => {
    expect(resolveDeployTarget({})).toEqual({
      target: "own-server",
      upstreamUrl: "",
    });
    expect(resolveDeployTarget({ HEC_DEPLOY_TARGET: "" })).toEqual({
      target: "own-server",
      upstreamUrl: "",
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
    expect(resolveDeployTarget({ HEC_DEPLOY_TARGET: "supabase" })).toEqual({
      target: "supabase",
      upstreamUrl: DEFAULT_SUPABASE_URL,
    });

    expect(() => resolveDeployTarget({ HEC_DEPLOY_TARGET: "both" })).toThrow(/Unknown HEC_DEPLOY_TARGET/);
    expect(() => resolveDeployTarget({ HEC_DEPLOY_TARGET: "all" })).toThrow(/Unknown HEC_DEPLOY_TARGET/);
    expect(() => resolveDeployTarget({ HEC_DEPLOY_TARGET: "supabase,own-server" })).toThrow(/Unknown HEC_DEPLOY_TARGET/);
  });

  test(".github/workflows/deploy.yml and scripts/own-server/deploy.own-server.yml match, use 315m timeout, and never allow both targets", () => {
    const liveYml = readFileSync(join(repoRoot, ".github", "workflows", "deploy.yml"), "utf8");
    const ownYml = readFileSync(join(repoRoot, "scripts", "own-server", "deploy.own-server.yml"), "utf8");
    expect(liveYml).toBe(ownYml);
    expect(liveYml).toContain("timeout-minutes: 315");
    expect(liveYml).toContain("node scripts/ci/deploy-target.mjs");
    expect(liveYml).toContain("steps.target.outputs.target == 'own-server'");
    expect(liveYml).toContain("steps.target.outputs.target == 'supabase'");
    expect(liveYml).toContain("needs.database.outputs.target == 'supabase'");
  });

  test("Item 8: bws 2.1.0 and cloudflared 2026.12.2 have hardcoded repository SHA-256 digests and verifyFileSha256 rejects tampered downloads", () => {
    expect(BWS_VERSION).toBe("2.1.0");
    expect(BWS_DOWNLOAD_URL).toBe(
      "https://github.com/bitwarden/sdk-sm/releases/download/bws-v2.1.0/bws-x86_64-unknown-linux-gnu-2.1.0.zip",
    );
    expect(BWS_SHA256).toMatch(/^[0-9a-f]{64}$/);

    expect(CLOUDFLARED_VERSION).toBe("2026.12.2");
    expect(CLOUDFLARED_DOWNLOAD_URL).toBe(
      "https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-linux-amd64",
    );
    expect(CLOUDFLARED_SHA256).toMatch(/^[0-9a-f]{64}$/);

    const gateClientSrc = readFileSync(join(repoRoot, "scripts", "ci", "own-server-gate.mjs"), "utf8");
    expect(gateClientSrc).not.toContain("releases/latest");
    expect(gateClientSrc).not.toContain("bws-sha256-checksums");

    const dir = makeTempDir("hec-sha-verify-");
    const samplePath = join(dir, "sample.bin");
    writeFileSync(samplePath, "pinned-binary-payload", "utf8");
    const realSha = createHash("sha256").update("pinned-binary-payload").digest("hex");
    expect(verifyFileSha256(samplePath, realSha, "sample")).toBe(realSha);
    expect(() => verifyFileSha256(samplePath, "0".repeat(64), "sample")).toThrow(/failed SHA-256 verification/);
  });

  test("Item 7: before own-server SSH credentials are installed, website-only commits stay green and server commits turn red", () => {
    const repo = makeTempDir("hec-preinstall-repo-");
    writeFiles(repo, {
      "src/App.tsx": "export const v = 1;\n",
      "supabase/functions/alpha/index.ts": "export const a = 1;\n",
    });
    gitIn(repo, "init", "-q");
    gitIn(repo, "add", "-A");
    gitIn(repo, "commit", "-qm", "baseline");

    // 1. Website-only change -> exit 0 (green)
    writeFileSync(join(repo, "src", "App.tsx"), "export const v = 2;\n", "utf8");
    gitIn(repo, "commit", "-qam", "website only");
    const webSha = gitIn(repo, "rev-parse", "HEAD");

    const emptyEnv = { PATH: process.env.PATH || "" };
    expect(runOwnServerDeploy({ repo, target: webSha, env: emptyEnv })).toBe(0);

    // 2. Server change (migration, function, config.toml, or scripts/own-server) -> exit 1 (red) with "Not on the server yet"
    mkdirSync(join(repo, "supabase", "migrations"), { recursive: true });
    writeFileSync(join(repo, "supabase", "migrations", "20270105000000_test.sql"), "SELECT 1;\n", "utf8");
    gitIn(repo, "add", "-A");
    gitIn(repo, "commit", "-qm", "add migration");
    const migSha = gitIn(repo, "rev-parse", "HEAD");

    const redRun = spawnSync("node", [deployOwnServerScript, "--target", migSha], {
      cwd: repo,
      encoding: "utf8",
      env: emptyEnv,
    });
    expect(redRun.status).toBe(1);
    expect(redRun.stdout).toContain("::error title=Not on the server yet::");

    // 3. Partial credentials (misconfiguration) -> always fails red even on website-only commit
    const partialEnv = { PATH: process.env.PATH || "", OWN_SERVER_SSH_HOST: "example.invalid" };
    expect(runOwnServerDeploy({ repo, target: webSha, env: partialEnv })).toBe(1);
  });

  test("Review 1 & 4b: deploy-own-server.mjs extracts the final hec-deploy-gate: error past long warnings, and warns when workflow_dispatch functions input is set", () => {
    const dir = makeTempDir("hec-pretend-gate-");
    const pretendGate = join(dir, "pretend_gate.py");
    writeFileSync(
      pretendGate,
      [
        "import os, sys",
        "cmd = os.environ.get('SSH_ORIGINAL_COMMAND', '')",
        "if cmd.startswith('deploy '):",
        "    if os.environ.get('PRETEND_OK') == '1':",
        "        print('deployed:' + cmd.split()[1])",
        "        sys.exit(0)",
        "    sys.stderr.write('WARNING: scripts/own-server/hec-deploy-gate in this commit differs from the installed gate; hec-deploy-gate never updates itself. Review and run install_deploy_gate.sh by hand if needed.\\n')",
        "    sys.stderr.write('WARNING: scripts/own-server/hec-deploy.sudoers in this commit differs from the installed gate; hec-deploy-gate never updates itself. Review and run install_deploy_gate.sh by hand if needed.\\n')",
        "    sys.stderr.write('Running pre-migration hourly database backup...\\n')",
        "    sys.stderr.write(\"hec-deploy-gate: Database update 20270105010000_sample.sql failed: ERROR: relation \\\"t1\\\" already exists; full text in the server's deploy log. No database updates from this run were applied.\\n\")",
        "    sys.exit(1)",
        "if cmd.startswith('record-migration '):",
        "    sys.stderr.write('WARNING: noisy preamble before record error ' + ('x' * 450) + '\\n')",
        "    sys.stderr.write('hec-deploy-gate: Migration 20270105010000_missing.sql does not exist in the live commit or origin/main\\n')",
        "    sys.exit(1)",
      ].join("\n") + "\n",
      "utf8",
    );

    const q = (s: string) => `"${s}"`;
    const sha = "b".repeat(40);
    const rFail = spawnSync("node", [deployOwnServerScript, "--target", sha], {
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(pretendGate)}`,
      },
    });
    expect(rFail.status).toBe(1);
    const errLine = rFail.stdout.split(/\r?\n/).find((l) => l.startsWith("::error ")) || "";
    expect(errLine).toContain("::error title=Database update failed::");
    expect(errLine).toContain("20270105010000_sample.sql");
    expect(errLine).toContain("ERROR:");
    expect(errLine).not.toContain("WARNING");

    const rRecFail = spawnSync("node", [deployOwnServerScript, "--target", sha, "--already-in", "20270105010000_missing.sql"], {
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(pretendGate)}`,
      },
    });
    expect(rRecFail.status).toBe(1);
    const recErrLine = rRecFail.stdout.split(/\r?\n/).find((l) => l.startsWith("::error ")) || "";
    expect(recErrLine).toContain("20270105010000_missing.sql does not exist");
    expect(recErrLine).not.toContain("WARNING");

    // 4b: workflow_dispatch `functions` input emits ::warning naming it on own-server, and deploy.yml documents old-project-only scope
    const rWarn = spawnSync("node", [deployOwnServerScript, "--target", sha, "--asked-functions", "mark-attendance"], {
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(pretendGate)}`,
        PRETEND_OK: "1",
      },
    });
    expect(rWarn.status).toBe(0);
    const warnLine = rWarn.stdout.split(/\r?\n/).find((l) => l.startsWith("::warning ")) || "";
    expect(warnLine).toContain("functions");
    expect(warnLine).toContain("mark-attendance");

    const liveYml = readFileSync(join(repoRoot, ".github", "workflows", "deploy.yml"), "utf8");
    expect(liveYml).toMatch(/functions:\s*\n\s*description:.*(?:old|supabase)/i);
  });
});

describe("hec-deploy-gate: commit-only protocol, zero stdin, sudoers, and real folder layout", () => {
  test("Test 6 (argument validation): refuses 39 or 41 chars, '; id', URLs/addresses, uppercase/non-hex, and empty commit arguments", () => {
    const invalidInputs = [
      "",
      "deploy",
      "deploy ",
      `deploy ${"a".repeat(39)}`,
      `deploy ${"a".repeat(41)}`,
      `deploy ${"A".repeat(40)}`,
      `deploy ${"g".repeat(40)}`,
      "deploy ; id",
      `deploy ${"a".repeat(40)}; id`,
      `; id`,
      "deploy https://evil.example.test/repo.git",
      "https://evil.example.test/repo.git",
      `deploy ${"a".repeat(40)} extra`,
      "record-migration",
      "record-migration ../20270101000000_x.sql",
      `record-migration 20270101000000_x.sql ${"a".repeat(64)}`,
      "ping extra",
      "status extra",
    ];

    for (const cmd of invalidInputs) {
      const r = spawnSync(PYTHON, [gateScript], {
        input: "DROP TABLE public.students;\n",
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

    expect(() => validateClientGateArgs(["deploy", "a".repeat(39)])).toThrow();
    expect(() => validateClientGateArgs(["deploy", "https://evil.example.test/repo.git"])).toThrow();
    expect(() => validateClientGateArgs(["record-migration", "20270101000000_x.sql", "a".repeat(64)])).toThrow();
    expect(validateClientGateArgs(["deploy", "a".repeat(40)])).toEqual(["deploy", "a".repeat(40)]);
    expect(validateClientGateArgs(["status"])).toEqual(["status"]);
  });

  test("Test 7: every old action name is refused and data sent on stdin is ignored", () => {
    const oldActions = [
      `apply-migration 20270101000000_x.sql ${"a".repeat(64)}`,
      "deploy-functions",
      "deploy-infra",
      "wait-quiet",
      "list-migrations",
    ];
    for (const cmd of oldActions) {
      const r = spawnSync(PYTHON, [gateScript], {
        input: "SELECT 1;\n",
        encoding: "utf8",
        env: {
          ...process.env,
          HEC_GATE_TEST_MODE: "1",
          SSH_ORIGINAL_COMMAND: cmd,
        },
      });
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("Disallowed deploy action");
      expect(() => validateClientGateArgs(cmd.split(" "))).toThrow(/Disallowed hec-deploy-gate action/);
    }

    // Valid read-only status action with megabytes of arbitrary stdin payload ignores stdin completely
    const stageOpt = makeTempDir("hec-stdin-ignore-");
    const rStatus = spawnSync(PYTHON, [gateScript], {
      input: Buffer.alloc(65536, "X"),
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_TEST_MODE: "1",
        HEC_OPT_DIR: stageOpt,
        HEC_LOCK_PATH: join(stageOpt, "gate.lock"),
        SSH_ORIGINAL_COMMAND: "status",
      },
    });
    expect(rStatus.status).toBe(0);
    expect(JSON.parse(rStatus.stdout.trim()).ok).toBe(true);
  });

  test("ignores HEC_* test overrides when SUDO_USER is present and defaults recording wait timeout to 5 hours (18000s)", () => {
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

    const cfgCheck = spawnSync(
      PYTHON,
      [
        "-c",
        [
          "import importlib.machinery, importlib.util, os",
          "os.environ.pop('HEC_GATE_TEST_MODE', None)",
          "os.environ['HEC_GIT_REPO_URL'] = 'https://evil.example.test/repo.git'",
          `loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', ${JSON.stringify(gateScript)})`,
          "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
          "gate = importlib.util.module_from_spec(spec)",
          "loader.exec_module(gate)",
          "cfg = gate.RuntimeConfig()",
          "assert cfg.busy_timeout_s == 18000.0",
          "assert cfg.repo_url == 'https://github.com/vintiz-dot/happy-english-club-team-ef716384.git'",
          "print('DEFAULTS_OK')",
        ].join("\n"),
      ],
      { encoding: "utf8" },
    );
    expect(cfgCheck.status).toBe(0);
    expect(cfgCheck.stdout.trim()).toBe("DEFAULTS_OK");
  });

  test("hec-deploy.sudoers grants only the 4 commit-only actions (ping, status, deploy, record-migration) and passes visudo", () => {
    const text = readFileSync(sudoersFile, "utf8");
    expect(text).toContain("Defaults:hec-deploy env_reset, !requiretty, !use_pty, umask=0077");
    const ruleLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && !l.startsWith("Defaults"));
    expect(ruleLines).toEqual([
      "hec-deploy ALL=(root) NOPASSWD: /usr/local/sbin/hec-deploy-gate -- ping",
      "hec-deploy ALL=(root) NOPASSWD: /usr/local/sbin/hec-deploy-gate -- status",
      "hec-deploy ALL=(root) NOPASSWD: /usr/local/sbin/hec-deploy-gate -- deploy *",
      "hec-deploy ALL=(root) NOPASSWD: /usr/local/sbin/hec-deploy-gate -- record-migration *",
    ]);

    const visudo = existsSync("/usr/sbin/visudo") ? "/usr/sbin/visudo" : null;
    if (visudo) {
      const r = spawnSync(visudo, ["-cf", "-"], { input: text, encoding: "utf8" });
      expect(r.status).toBe(0);
    }

    const seenQueries: string[] = [];
    const zero = countActiveRecordingJobs((sql: string) => {
      seenQueries.push(sql);
      return ["f"];
    });
    expect(zero).toBe(0);
    expect(seenQueries.every((q) => !q.includes("FROM public.class_recordings") && !q.includes("FROM public.lark_raw_uploads"))).toBe(true);
  });

  test("Test 11: real folder layout (releases/<commit>, code link, standby import in setup_hec_supabase.py) loads cleanly and blocks --rebuild-db / --archive", () => {
    const stage = makeTempDir("hec-real-layout-");
    const optDir = join(stage, "opt");
    const etcDir = join(stage, "etc");
    const commit = "a".repeat(40);
    const relRoot = join(optDir, "releases", commit);
    mkdirSync(join(relRoot, "scripts", "own-server"), { recursive: true });
    mkdirSync(join(relRoot, "scripts", "lesson-monitor", "standby"), { recursive: true });
    mkdirSync(etcDir, { recursive: true });

    writeFileSync(join(relRoot, "scripts", "own-server", "setup_hec_supabase.py"), readFileSync(setupPyFile));
    for (const f of ["__init__.py", "restore_test.py", "standby_sync.py"]) {
      const src = join(repoRoot, "scripts", "lesson-monitor", "standby", f);
      if (existsSync(src)) {
        writeFileSync(join(relRoot, "scripts", "lesson-monitor", "standby", f), readFileSync(src));
      }
    }
    writeFileSync(join(optDir, "live-commit"), `${commit}\n`, "utf8");

    // Flat copy without ../lesson-monitor reproduces ModuleNotFoundError: No module named 'standby'
    const flatStage = makeTempDir("hec-flat-layout-");
    writeFileSync(join(flatStage, "setup_hec_supabase.py"), readFileSync(setupPyFile));
    const flatImport = spawnSync(
      PYTHON,
      ["-I", "-c", `import sys; sys.path.insert(0, ${JSON.stringify(flatStage)}); import setup_hec_supabase`],
      { encoding: "utf8" },
    );
    expect(flatImport.status).not.toBe(0);
    expect(flatImport.stderr).toContain("No module named 'standby'");

    // Gate loads setup_hec_supabase.py from releases/<commit>/scripts/own-server and permanently disables main/rebuild/restore
    const pyCheck = [
      "import importlib.machinery, importlib.util, pathlib",
      `p = pathlib.Path(${JSON.stringify(gateScript)})`,
      "gate_src = p.read_text(encoding='utf-8')",
      "assert '--rebuild-db' not in gate_src",
      "assert '--archive' not in gate_src",
      "assert 'HEC_RESTART_FUNCTIONS_CMD' not in gate_src",
      "loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', str(p))",
      "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
      "gate = importlib.util.module_from_spec(spec)",
      "loader.exec_module(gate)",
      "cfg = gate.RuntimeConfig()",
      `mod = gate.load_release_setup_module(cfg, pathlib.Path(${JSON.stringify(relRoot)}))`,
      "assert callable(mod.install_functions) and callable(mod.start_functions)",
      "for forbidden_fn in (mod.main, mod.start_and_restore_db, mod.restore_archive):",
      "    try:",
      "        forbidden_fn()",
      "        raise AssertionError('expected GateError')",
      "    except gate.GateError:",
      "        pass",
      "print('LOADED_OK')",
    ].join("\n");
    const r = spawnSync(PYTHON, ["-c", pyCheck], {
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_TEST_MODE: "1",
        HEC_OPT_DIR: optDir,
        HEC_ETC_DIR: etcDir,
      },
    });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("LOADED_OK");
  });

  test("Review 2, 3, & 4a: scrubs row values & subprocess output into 0600 deploy.log, catches non-UTF-8 errors without tracebacks, reports interrupted status, and never passes PGPASSWORD value in docker argv", () => {
    const root = makeTempDir("hec-review-checks-");
    const etcDir = join(root, "etc");
    const optDir = join(root, "opt");
    const logDir = join(root, "log");
    const binDir = join(root, "bin");
    const monitorDir = join(root, "monitor");
    const originBare = join(root, "origin.git");
    const authorRepo = join(root, "author");
    for (const d of [etcDir, optDir, logDir, binDir, join(monitorDir, "scripts", "lesson-monitor", "standby"), originBare, authorRepo]) {
      mkdirSync(d, { recursive: true });
    }

    const secretPw = "SYNTHETIC_DB_SECRET_VALUE_99";
    writeFileSync(join(etcDir, "keys.json"), JSON.stringify({ db_password: secretPw }), "utf8");

    // 4a: pretend docker first in PATH records sys.argv[1:] on every invocation
    const argvLog = join(root, "docker-argv.jsonl");
    writeFileSync(argvLog, "", "utf8");
    const fakeDockerPy = join(binDir, "fake_docker.py");
    writeFileSync(
      fakeDockerPy,
      [
        "import json, os, pathlib, sys",
        `with open(${JSON.stringify(argvLog)}, 'a', encoding='utf-8') as f:`,
        "    f.write(json.dumps(sys.argv[1:]) + '\\n')",
        "assert os.environ.get('PGPASSWORD') == 'SYNTHETIC_DB_SECRET_VALUE_99', 'PGPASSWORD missing from docker process env'",
        "print('postgres|off|f')",
      ].join("\n") + "\n",
      "utf8",
    );
    if (process.platform === "win32") {
      writeFileSync(join(binDir, "docker.cmd"), `@"${PYTHON}" "${fakeDockerPy}" %*\r\n`, "utf8");
    } else {
      const shPath = join(binDir, "docker");
      writeFileSync(shPath, `#!/bin/sh\nexec "${PYTHON}" "${fakeDockerPy}" "$@"\n`, { mode: 0o755 });
      chmodSync(shPath, 0o755);
    }

    const pathSep = process.platform === "win32" ? ";" : ":";
    const rPing = spawnSync(PYTHON, [gateScript, "--", "ping"], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${binDir}${pathSep}${process.env.PATH || ""}`,
        HEC_GATE_TEST_MODE: "1",
        HEC_ETC_DIR: etcDir,
        HEC_OPT_DIR: optDir,
        HEC_LOG_DIR: logDir,
        HEC_LOCK_PATH: join(root, "gate.lock"),
      },
    });
    expect(rPing.status).toBe(0);
    const recordedDockerArgv = readFileSync(argvLog, "utf8");
    expect(recordedDockerArgv).toContain('"PGPASSWORD"');
    expect(recordedDockerArgv).not.toContain(secretPw);

    // 2: clean_psql_error scrubs DETAIL/CONTEXT, multiline unclosed quotes, RAISE (P0xxx), and NOTICE/HINT lines, while preserving psql: error: connection failures
    const pyScrub = spawnSync(
      PYTHON,
      [
        "-c",
        [
          "import importlib.machinery, importlib.util",
          `loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', ${JSON.stringify(gateScript)})`,
          "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
          "gate = importlib.util.module_from_spec(spec)",
          "loader.exec_module(gate)",
          "e1 = 'psql:/tmp/m.sql:2: ERROR:  23505: could not create unique index \"students_name_uq\"\\nDETAIL:  Key (full_name)=(Made Up Child) is duplicated.\\nCONTEXT:  SQL statement ...\\n'",
          "e2 = 'psql:/tmp/m.sql:3: ERROR:  22P02: invalid input syntax for type integer: \"Made Up Child\"\\nLINE 3: SELECT \\'Made Up Child\\'::int;\\n'",
          "e_multi = 'ERROR: 22P02: invalid input syntax for type integer: \"Made Up\\nChild\"\\n'",
          "e_raise = 'psql:/tmp/m.sql:4: ERROR:  P0001: Student Made Up Child has 3 open invoices\\nHINT:  connection of Made Up Child\\n'",
          "e_assert = 'ERROR: P0004: assert failed for Made Up Child\\n'",
          "e_notice = 'NOTICE: connection of Made Up Child\\nWARNING: timeout of Made Up Child\\npsql:/tmp/m.sql:5: ERROR:  23505: duplicate key value violates unique constraint \"students_name_uq\"\\n'",
          "e_conn = 'psql: error: connection to server at \"127.0.0.1\" failed\\n'",
          "c1 = gate.clean_psql_error(e1)",
          "c2 = gate.clean_psql_error(e2)",
          "c_multi = gate.clean_psql_error(e_multi)",
          "c_raise = gate.clean_psql_error(e_raise)",
          "c_assert = gate.clean_psql_error(e_assert)",
          "c_notice = gate.clean_psql_error(e_notice)",
          "c_conn = gate.clean_psql_error(e_conn)",
          "assert 'Made Up Child' not in c1 and 'students_name_uq' in c1, c1",
          "assert 'Made Up Child' not in c2 and 'invalid input syntax for type integer' in c2, c2",
          "assert c_multi == 'ERROR: 22P02: invalid input syntax for type integer: \"…\"', c_multi",
          "assert 'Made Up' not in c_multi and 'Child' not in c_multi, c_multi",
          "assert c_raise == 'ERROR: P0001: the update stopped itself (RAISE)', c_raise",
          "assert c_assert == 'ERROR: P0004: the update stopped itself (RAISE)', c_assert",
          "assert c_notice == 'ERROR: 23505: duplicate key value violates unique constraint \"students_name_uq\"', c_notice",
          "assert 'Made Up' not in c_notice, c_notice",
          "assert c_conn == 'psql: error: connection to server at \"…\" failed', c_conn",
          "print('SCRUB_OK')",
        ].join("\n"),
      ],
      { encoding: "utf8" },
    );
    expect(pyScrub.status).toBe(0);
    expect(pyScrub.stdout.trim()).toBe("SCRUB_OK");

    // 3b: deploy-status.json with state="deploying" and no active lock reports state="interrupted"
    writeFileSync(
      join(optDir, "deploy-status.json"),
      JSON.stringify({ state: "deploying", live_commit: "a".repeat(40), last_attempt_commit: "b".repeat(40), last_result: "in_progress" }),
      "utf8",
    );
    const rInterrupted = spawnSync(PYTHON, [gateScript, "--", "status"], {
      encoding: "utf8",
      env: {
        ...process.env,
        HEC_GATE_TEST_MODE: "1",
        HEC_OPT_DIR: optDir,
        HEC_LOG_DIR: logDir,
        HEC_LOCK_PATH: join(root, "unlocked.lock"),
      },
    });
    expect(rInterrupted.status).toBe(0);
    expect(JSON.parse(rInterrupted.stdout.trim()).state).toBe("interrupted");

    // 2c & 3a: failing backup output ('SECRET-LOOKING-TEXT') and non-UTF-8 byte (\xff) go to deploy.log and record status="failed"
    writeFileSync(
      join(monitorDir, "scripts", "lesson-monitor", "standby", "db_backup.py"),
      "import sys\nsys.stderr.write('SECRET-LOOKING-TEXT in backup stderr\\n')\nsys.exit(7)\n",
      "utf8",
    );
    gitIn(originBare, "init", "--bare", "-q", "-b", "main");
    writeFiles(authorRepo, {
      "supabase/config.toml": 'project_id = "hec"\n',
      [`supabase/migrations/${LEDGER_FILE}`]: readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE)),
    });
    gitIn(authorRepo, "init", "-q", "-b", "main");
    gitIn(authorRepo, "remote", "add", "origin", originBare);
    gitIn(authorRepo, "add", "-A");
    gitIn(authorRepo, "commit", "-qm", "c0");
    gitIn(authorRepo, "push", "-q", "origin", "main");
    const c0 = gitIn(authorRepo, "rev-parse", "HEAD");
    writeFileSync(join(optDir, "live-commit"), `${c0}\n`, "utf8");

    const fakePsqlOk = join(binDir, "fake_psql_ok.py");
    writeFileSync(
      fakePsqlOk,
      [
        "import sys",
        "sql = ' '.join(sys.argv[1:])",
        "if 'current_setting' in sql: print('postgres|off|f')",
        "elif 'ops_migration_ledger' in sql and 'IS NOT NULL' in sql: print('t')",
        `elif 'SELECT file FROM public.ops_migration_ledger' in sql: print(${JSON.stringify(LEDGER_FILE)})`,
        "elif 'to_regclass' in sql: print('0,0')",
        "else: print('')",
      ].join("\n") + "\n",
      "utf8",
    );
    mkdirSync(join(optDir, "functions", "_main"), { recursive: true });
    writeFileSync(join(optDir, "functions", "_main", "index.ts"), "export {};\n", "utf8");
    const q = (s: string) => `"${s}"`;
    const gateEnv = {
      ...process.env,
      HEC_GATE_TEST_MODE: "1",
      HEC_GIT_REPO_URL: originBare,
      HEC_ETC_DIR: etcDir,
      HEC_OPT_DIR: optDir,
      HEC_LOG_DIR: logDir,
      HEC_MONITOR_CODE_DIR: monitorDir,
      HEC_LOCK_PATH: join(root, "deploy.lock"),
      HEC_DB_URL: "postgresql://postgres@127.0.0.1/postgres",
      HEC_PSQL_BIN: `${q(PYTHON)} ${q(fakePsqlOk)}`,
    };

    // 2c: backup prints SECRET-LOOKING-TEXT -> must NOT be in stdout/stderr/status, MUST be in deploy.log
    writeFileSync(join(authorRepo, "supabase", "migrations", "20270106010000_plain.sql"), "CREATE TABLE public.x (id int);\n", "utf8");
    gitIn(authorRepo, "add", "-A");
    gitIn(authorRepo, "commit", "-qm", "c1 backup fail");
    gitIn(authorRepo, "push", "-q", "origin", "main");
    const c1 = gitIn(authorRepo, "rev-parse", "HEAD");

    const rBackup = spawnSync(PYTHON, [gateScript, "--", "deploy", c1], { encoding: "utf8", env: gateEnv });
    expect(rBackup.status).toBe(1);
    expect(rBackup.stdout + rBackup.stderr).not.toContain("SECRET-LOOKING-TEXT");
    expect(rBackup.stderr).toContain("full text in the server's deploy log");
    const stAfterBackup = JSON.parse(spawnSync(PYTHON, [gateScript, "--", "status"], { encoding: "utf8", env: gateEnv }).stdout.trim());
    expect(JSON.stringify(stAfterBackup)).not.toContain("SECRET-LOOKING-TEXT");
    expect(readFileSync(join(logDir, "deploy.log"), "utf8")).toContain("SECRET-LOOKING-TEXT");

    // 3a: migration file with non-UTF-8 byte (\xff) -> exit 1, no "Traceback", status last_result="failed" & state="idle", old live-commit
    writeFileSync(
      join(authorRepo, "supabase", "migrations", "20270106020000_bad_utf8.sql"),
      Buffer.from([0x53, 0x45, 0x4c, 0x45, 0x43, 0x54, 0x20, 0xff, 0x3b, 0x0a]),
    );
    gitIn(authorRepo, "add", "-A");
    gitIn(authorRepo, "commit", "-qm", "c2 bad utf8");
    gitIn(authorRepo, "push", "-q", "origin", "main");
    const c2 = gitIn(authorRepo, "rev-parse", "HEAD");

    const rBadUtf8 = spawnSync(PYTHON, [gateScript, "--", "deploy", c2], { encoding: "utf8", env: gateEnv });
    expect(rBadUtf8.status).toBe(1);
    expect(rBadUtf8.stdout + rBadUtf8.stderr).not.toContain("Traceback");
    expect(rBadUtf8.stderr).toContain("UnicodeDecodeError");
    expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c0);
    const stAfterUtf8 = JSON.parse(spawnSync(PYTHON, [gateScript, "--", "status"], { encoding: "utf8", env: gateEnv }).stdout.trim());
    expect(stAfterUtf8.state).toBe("idle");
    expect(stAfterUtf8.last_result).toBe("failed");
    expect(readFileSync(join(logDir, "deploy.log"), "utf8")).toContain("Traceback");

    // 3c: after an interrupted status record, fixing backup and removing the bad file allows the next deploy to succeed
    writeFileSync(
      join(optDir, "deploy-status.json"),
      JSON.stringify({ state: "deploying", live_commit: c0, last_attempt_commit: c2, last_result: "in_progress" }),
      "utf8",
    );
    expect(JSON.parse(spawnSync(PYTHON, [gateScript, "--", "status"], { encoding: "utf8", env: gateEnv }).stdout.trim()).state).toBe("interrupted");
    writeFileSync(join(monitorDir, "scripts", "lesson-monitor", "standby", "db_backup.py"), "import sys\nsys.exit(0)\n", "utf8");
    rmSync(join(authorRepo, "supabase", "migrations", "20270106020000_bad_utf8.sql"), { force: true });
    gitIn(authorRepo, "add", "-A");
    gitIn(authorRepo, "commit", "-qm", "c3 clean after interrupted");
    gitIn(authorRepo, "push", "-q", "origin", "main");
    const c3 = gitIn(authorRepo, "rev-parse", "HEAD");

    const rAfterInt = spawnSync(PYTHON, [gateScript, "--", "deploy", c3], { encoding: "utf8", env: gateEnv });
    expect(rAfterInt.status).toBe(0);
    expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c3);
    const stAfterRecovery = JSON.parse(spawnSync(PYTHON, [gateScript, "--", "status"], { encoding: "utf8", env: gateEnv }).stdout.trim());
    expect(stAfterRecovery.state).toBe("idle");
    expect(stAfterRecovery.last_result).toBe("ok");
  }, 30_000);

  test(
    "install_deploy_gate.sh migrates a real /opt/hec-supabase/code folder once into releases/<commit> + code link, keeping nginx.conf and bin outside releases/",
    () => {
      const bash = findBash();
      if (!bash) return;
      const stageRoot = makeTempDir("hec-gate-install-");
      const optSupabase = join(stageRoot, "opt", "hec-supabase");
      const codeDir = join(optSupabase, "code");
      mkdirSync(join(optSupabase, "bin"), { recursive: true });
      mkdirSync(codeDir, { recursive: true });
      writeFileSync(join(optSupabase, "nginx.conf"), "# existing nginx.conf outside releases\n", "utf8");
      writeFileSync(join(optSupabase, "bin", "read-key"), "#!/bin/sh\necho ok\n", "utf8");

      writeFiles(codeDir, {
        "scripts/own-server/hec-deploy-gate": readFileSync(gateScript),
        "scripts/own-server/hec-deploy.sudoers": readFileSync(sudoersFile),
        "scripts/own-server/install_deploy_gate.sh": readFileSync(installScript),
        "README.md": "initial checkout\n",
      });
      gitIn(codeDir, "init", "-q");
      gitIn(codeDir, "add", "-A");
      gitIn(codeDir, "commit", "-qm", "initial live checkout");
      const initialSha = gitIn(codeDir, "rev-parse", "HEAD");

      const fakePubKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILM+syntheticDeployKeyForUnitTestingOnly00000 deploy@synthetic";
      const toPosix = (p: string) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`);
      const inPlaceInstaller = process.platform === "win32" ? installScript : join(codeDir, "scripts", "own-server", "install_deploy_gate.sh");
      const scriptArg = process.platform === "win32" ? toPosix(inPlaceInstaller) : inPlaceInstaller;
      const rootArg = process.platform === "win32" ? toPosix(stageRoot) : stageRoot;

      const r = spawnSync(bash, [scriptArg, "--root-dir", rootArg, "--pubkey", fakePubKey], { encoding: "utf8" });
      expect(r.status).toBe(0);

      expect(existsSync(join(stageRoot, "usr", "local", "sbin", "hec-deploy-gate"))).toBe(true);
      expect(existsSync(join(stageRoot, "etc", "sudoers.d", "hec-deploy"))).toBe(true);
      expect(existsSync(join(optSupabase, "releases", initialSha, "README.md"))).toBe(true);
      expect(readFileSync(join(optSupabase, "live-commit"), "utf8").trim()).toBe(initialSha);
      expect(readFileSync(join(optSupabase, "nginx.conf"), "utf8")).toBe("# existing nginx.conf outside releases\n");
      expect(existsSync(join(optSupabase, "bin", "read-key"))).toBe(true);
      if (process.platform !== "win32") {
        expect(lstatSync(codeDir).isSymbolicLink()).toBe(true);
        expect(readlinkSync(codeDir)).toBe(`releases/${initialSha}`);
      }

      const authKeys = readFileSync(join(stageRoot, "home", "hec-deploy", ".ssh", "authorized_keys"), "utf8").trim();
      expect(authKeys).toBe(
        `command="/usr/local/sbin/hec-deploy-gate",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty,no-user-rc ${fakePubKey}`,
      );

      // Re-running installer is idempotent
      const secondInstaller =
        process.platform === "win32"
          ? installScript
          : join(optSupabase, "releases", initialSha, "scripts", "own-server", "install_deploy_gate.sh");
      const r2 = spawnSync(
        bash,
        [process.platform === "win32" ? toPosix(secondInstaller) : secondInstaller, "--root-dir", rootArg, "--pubkey", fakePubKey],
        { encoding: "utf8" },
      );
      expect(r2.status).toBe(0);
      expect(readFileSync(join(optSupabase, "live-commit"), "utf8").trim()).toBe(initialSha);
    },
    25_000,
  );
});

describe("Item 5: PostgreSQL lexical SQL statement splitter and PR check for migrations > 20270101020000", () => {
  test("supports pre-BEGIN DO/SELECT checks, post-COMMIT SELECT checks, comments with COMMIT after COMMIT, and refuses unsafe statements", () => {
    const pyCheck = [
      "import importlib.machinery, importlib.util, pathlib",
      `p = pathlib.Path(${JSON.stringify(gateScript)})`,
      "loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', str(p))",
      "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
      "gate = importlib.util.module_from_spec(spec)",
      "loader.exec_module(gate)",
      // 1. Pre-BEGIN DO $pre$ and post-COMMIT SELECT historical migrations now classify as own_clean
      `m1 = pathlib.Path(${JSON.stringify(join(repoRoot, "supabase", "migrations", "20261208160000_ops_server_checkin.sql"))}).read_text(encoding='utf-8')`,
      `m2 = pathlib.Path(${JSON.stringify(join(repoRoot, "supabase", "migrations", "20261221163000_llm_api_control_center.sql"))}).read_text(encoding='utf-8')`,
      `m3 = pathlib.Path(${JSON.stringify(join(repoRoot, "supabase", "migrations", "20261023090000_homework_grading_integrity.sql"))}).read_text(encoding='utf-8')`,
      "assert gate.inspect_transaction_mode(m1) == 'own_clean'",
      "assert gate.inspect_transaction_mode(m2) == 'own_clean'",
      "assert gate.inspect_transaction_mode(m3) == 'own_clean'",
      // 2. Post-COMMIT DO block is refused
      `m_bad = pathlib.Path(${JSON.stringify(join(repoRoot, "supabase", "migrations", "20261210140000_ops_db_memory_samples.sql"))}).read_text(encoding='utf-8')`,
      "try:",
      "    gate.inspect_transaction_mode(m_bad)",
      "    raise AssertionError('expected post-COMMIT DO block to be refused')",
      "except gate.GateError:",
      "    pass",
      // 3. Trailing '-- COMMIT' comment and 'SELECT \"COMMIT\", \\'COMMIT\\'' after real COMMIT; never fool build_own_clean_sql
      "tricky = \"DO $pre$ BEGIN PERFORM 1; -- COMMIT;\\nEND $pre$;\\nBEGIN;\\nCREATE TABLE public.t (x text DEFAULT 'COMMIT;');\\nCOMMIT; -- real commit\\n-- COMMIT in trailing comment\\nSELECT 'COMMIT' AS word;\\n\"",
      "plan = gate.inspect_transaction_plan(tricky)",
      "assert plan['mode'] == 'own_clean'",
      "insert_sql = \"INSERT INTO public.ops_migration_ledger (file, sha256, how, run_url) VALUES ('20270105000000_x.sql', '\" + ('a'*64) + \"', 'deploy', NULL) ON CONFLICT (file) DO NOTHING\"",
      "rewritten = gate.build_own_clean_sql(tricky, plan, insert_sql)",
      "assert f'\\n{insert_sql};\\nCOMMIT;\\n' in rewritten",
      "assert rewritten.index(insert_sql) < rewritten.index('-- real commit')",
      "assert rewritten.count('BEGIN READ ONLY;') == 2",
      // 4. VACUUM and CREATE INDEX CONCURRENTLY are refused
      "for bad_sql in ('VACUUM public.t;', 'CREATE INDEX CONCURRENTLY idx_x ON public.t (x);', 'BEGIN; CREATE TABLE public.t(id int); COMMIT; INSERT INTO public.t VALUES (1);'):",
      "    try:",
      "        gate.inspect_transaction_plan(bad_sql)",
      "        raise AssertionError(f'expected {bad_sql} to be refused')",
      "    except gate.GateError:",
      "        pass",
      "print('LEXER_OK')",
    ].join("\n");
    const r = spawnSync(PYTHON, ["-c", pyCheck], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("LEXER_OK");
  });

  test("every migration in supabase/migrations newer than 20270101020000 passes hec-deploy-gate's transaction check on the pull request", () => {
    const migsDir = join(repoRoot, "supabase", "migrations");
    const newerFiles = readdirSync(migsDir)
      .filter((f) => f.endsWith(".sql") && f.slice(0, 14) > "20270101020000")
      .sort();

    const pyCheck = [
      "import importlib.machinery, importlib.util, json, pathlib, sys",
      `p = pathlib.Path(${JSON.stringify(gateScript)})`,
      "loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', str(p))",
      "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
      "gate = importlib.util.module_from_spec(spec)",
      "loader.exec_module(gate)",
      `migs_dir = pathlib.Path(${JSON.stringify(migsDir)})`,
      `files = json.loads(${JSON.stringify(JSON.stringify(newerFiles))})`,
      "for name in files:",
      "    txt = (migs_dir / name).read_text(encoding='utf-8')",
      "    if not gate.is_by_hand_migration(txt):",
      "        gate.inspect_transaction_plan(txt)",
      "print(f'CHECKED:{len(files)}')",
    ].join("\n");
    const r = spawnSync(PYTHON, ["-c", pyCheck], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe(`CHECKED:${newerFiles.length}`);
  });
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

// ---------------------------------------------------------------------------
// Cross-platform end-to-end database & git release test using PGlite (runs on Windows + Linux)
// ---------------------------------------------------------------------------
describe("Practice Postgres database (PGlite): commit-only hec-deploy-gate deploy + record-migration + backup + role check", () => {
  test(
    "verifies non-superuser postgres role, runs hourly backup before DB updates, waits for active recording, rolls back halfway failures, and records by-hand files from origin/main",
    async () => {
      const db = new PGlite();
      await db.exec(`
        CREATE ROLE supabase_admin SUPERUSER LOGIN;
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
      await db.exec(readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE), "utf8"));
      await db.exec("INSERT INTO public.ops_migration_ledger (file, how) VALUES ('20261208160000_ops_server_checkin.sql', 'catch-up'), ('20261208180000_ops_schema_check.sql', 'catch-up'), ('20261208190000_ops_device_checkin.sql', 'catch-up'), ('20261208200000_ops_migration_ledger.sql', 'deploy') ON CONFLICT (file) DO NOTHING;");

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

      const root = makeTempDir("hec-pglite-commit-gate-");
      const etcDir = join(root, "etc");
      const optDir = join(root, "opt");
      const monitorCodeDir = join(root, "monitor-code");
      const originBare = join(root, "origin.git");
      const authorRepo = join(root, "author");
      mkdirSync(etcDir, { recursive: true });
      mkdirSync(optDir, { recursive: true });
      mkdirSync(join(monitorCodeDir, "scripts", "lesson-monitor", "standby"), { recursive: true });
      mkdirSync(originBare, { recursive: true });
      mkdirSync(authorRepo, { recursive: true });

      writeFileSync(join(etcDir, "keys.json"), JSON.stringify({ db_password: "synthetic" }), "utf8");
      const backupStateFile = join(root, "backup-mode.txt");
      const backupCountFile = join(root, "backup-count.txt");
      writeFileSync(backupStateFile, "ok", "utf8");
      writeFileSync(backupCountFile, "0", "utf8");
      writeFileSync(
        join(monitorCodeDir, "scripts", "lesson-monitor", "standby", "db_backup.py"),
        [
          "import pathlib, sys",
          "assert '--hourly' in sys.argv",
          `cnt = pathlib.Path(${JSON.stringify(backupCountFile)})`,
          "cnt.write_text(str(int(cnt.read_text().strip()) + 1), encoding='utf-8')",
          `mode = pathlib.Path(${JSON.stringify(backupStateFile)}).read_text(encoding='utf-8').strip()`,
          "if mode != 'ok':",
          "    sys.stderr.write('simulated R2 hourly upload failure\\n')",
          "    sys.exit(1)",
        ].join("\n") + "\n",
        "utf8",
      );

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

      gitIn(originBare, "init", "--bare", "-q");
      writeFiles(authorRepo, {
        "scripts/own-server/setup_hec_supabase.py": readFileSync(setupPyFile),
        "scripts/own-server/edge_main_index.ts": readFileSync(edgeMainFile),
        "scripts/own-server/nginx.conf": readFileSync(nginxConfFile),
        "supabase/config.toml": 'project_id = "hec"\n',
        [`supabase/migrations/${LEDGER_FILE}`]: readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE)),
      });
      gitIn(authorRepo, "init", "-q", "-b", "main");
      gitIn(authorRepo, "remote", "add", "origin", originBare);
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c0 baseline");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c0 = gitIn(authorRepo, "rev-parse", "HEAD");
      mkdirSync(join(optDir, "functions", "_main"), { recursive: true });
      writeFileSync(join(optDir, "functions", "_main", "index.ts"), "export {};\n", "utf8");
      writeFileSync(join(optDir, "nginx.conf"), readFileSync(nginxConfFile), "utf8");
      writeFileSync(join(optDir, "live-commit"), `${c0}\n`, "utf8");

      const q = (s: string) => `"${s}"`;
      const baseEnv: Record<string, string> = {
        ...(process.env as Record<string, string>),
        HEC_DEPLOY_TARGET: "own-server",
        HEC_GATE_TEST_MODE: "1",
        HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(gateScript)}`,
        HEC_GIT_REPO_URL: originBare,
        HEC_ETC_DIR: etcDir,
        HEC_OPT_DIR: optDir,
        HEC_MONITOR_CODE_DIR: monitorCodeDir,
        HEC_LOCK_PATH: join(root, "gate.lock"),
        HEC_DB_URL: "postgresql://postgres@127.0.0.1/postgres",
        HEC_PSQL_BIN: `${q(PYTHON)} ${q(psqlBridgePy)}`,
        HEC_BUSY_POLL_S: "0.08",
        HEC_BUSY_TIMEOUT_S: "8",
      };

      try {
        // 1. Item 4: while postgres is still a superuser, ping and deploy are REFUSED immediately
        const supPing = await runPyAsync([gateScript, "--", "ping"], baseEnv);
        expect(supPing.code).toBe(1);
        expect(supPing.stderr).toContain("must not be a superuser");

        // Switch postgres to non-superuser (matching supabase/postgres on the real server)
        await db.exec("UPDATE pg_authid SET rolsuper = false, rolcreatedb = true, rolcreaterole = true WHERE rolname = 'postgres'; SET SESSION AUTHORIZATION postgres;");
        const okPing = await runPyAsync([gateScript, "--", "ping"], baseEnv);
        expect(okPing.code).toBe(0);
        expect(okPing.stdout.trim()).toBe("ok");

        // 2. Commit c1 with a good own_clean migration (DO $pre$ + BEGIN..COMMIT + post-COMMIT SELECT) and a halfway-failing second migration
        writeFiles(authorRepo, {
          "supabase/migrations/20270102010000_pre_and_post.sql": [
            "DO $pre$ BEGIN IF to_regclass('public.students') IS NULL THEN RAISE EXCEPTION 'missing students'; END IF; END $pre$;",
            "BEGIN;",
            "CREATE TABLE public.pglite_good_one (id int PRIMARY KEY, who text NOT NULL DEFAULT current_user);",
            "INSERT INTO public.pglite_good_one (id) VALUES (7);",
            "COMMIT; -- real commit",
            "-- COMMIT in trailing comment",
            "SELECT count(*) FROM public.pglite_good_one;",
          ].join("\n") + "\n",
          "supabase/migrations/20270102020000_by_hand_note.sql": "-- deploy: by hand\nCREATE TABLE public.never_auto (id int);\n",
          "supabase/migrations/20270102030000_halfway_crash.sql": [
            "CREATE TABLE public.ghost_table (id int);",
            "UPDATE public.students SET notes = 'mutated' WHERE id = 1;",
            "SELECT 1 / 0;",
          ].join("\n") + "\n",
        });
        gitIn(authorRepo, "add", "-A");
        gitIn(authorRepo, "commit", "-qm", "c1 two updates second fails");
        gitIn(authorRepo, "push", "-q", "origin", "main");
        const c1 = gitIn(authorRepo, "rev-parse", "HEAD");

        // Test 4 check: if hourly backup fails, 0 migrations apply
        writeFileSync(backupStateFile, "fail", "utf8");
        const failBackup = await runNodeAsync([deployOwnServerScript, "--target", c1], baseEnv, authorRepo);
        expect(failBackup.code).toBe(1);
        expect(failBackup.combined).toContain("Hourly backup failed");
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.pglite_good_one') IS NULL AS ok")).rows[0].ok).toBe(true);
        writeFileSync(backupStateFile, "ok", "utf8");

        // Test 5 + Test 2 check: active recording blocks deploy until finished; first migration commits, second rolls back completely
        await db.exec("INSERT INTO public.class_recordings (id, status, started_at, updated_at) VALUES (1, 'recording', now(), now());");
        sawBusyCheck = false;
        const pendingDeploy = runNodeAsync([deployOwnServerScript, "--target", c1], baseEnv, authorRepo);
        const waitStart = Date.now();
        while (!sawBusyCheck && Date.now() - waitStart < 4000) {
          await new Promise((r) => setTimeout(r, 30));
        }
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.pglite_good_one') IS NULL AS ok")).rows[0].ok).toBe(true);
        await db.exec("UPDATE public.class_recordings SET status = 'complete', updated_at = now() WHERE id = 1;");

        const halfRes = await pendingDeploy;
        expect(halfRes.code).toBe(1);
        expect(halfRes.combined).toContain("Earlier updates already applied and kept: 20270102010000_pre_and_post.sql");
        expect((await db.query<{ who: string }>("SELECT who FROM public.pglite_good_one WHERE id = 7")).rows[0].who).toBe("postgres");
        expect((await db.query<{ ok: boolean }>("SELECT to_regclass('public.ghost_table') IS NULL AS ok")).rows[0].ok).toBe(true);
        expect((await db.query<{ notes: string }>("SELECT notes FROM public.students WHERE id = 1")).rows[0].notes).toBe("baseline");
        expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c0);

        // Fix second migration in c2, record by-hand file, and deploy c2 -> succeeds, then second run of c2 answers ok
        writeFileSync(
          join(authorRepo, "supabase", "migrations", "20270102030000_halfway_crash.sql"),
          "CREATE TABLE public.repaired_two (id int PRIMARY KEY);\nINSERT INTO public.repaired_two VALUES (99);\n",
          "utf8",
        );
        gitIn(authorRepo, "commit", "-qam", "c2 repaired migration");
        gitIn(authorRepo, "push", "-q", "origin", "main");
        const c2 = gitIn(authorRepo, "rev-parse", "HEAD");

        // Refuses recording a file name that is not in live-commit or origin/main
        const badRec = await runNodeAsync(
          [deployOwnServerScript, "--target", c2, "--already-in", "20270199000000_not_in_repo.sql"],
          baseEnv,
          authorRepo,
        );
        expect(badRec.code).toBe(1);
        expect(badRec.combined).toContain("does not exist in the live commit or origin/main");

        const okDeploy = await runNodeAsync(
          [deployOwnServerScript, "--target", c2, "--already-in", "20270102020000_by_hand_note.sql"],
          baseEnv,
          authorRepo,
        );
        expect(okDeploy.code).toBe(0);
        expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c2);
        expect((await db.query<{ id: number }>("SELECT id FROM public.repaired_two")).rows[0].id).toBe(99);
        expect(
          (await db.query<{ how: string }>("SELECT how FROM public.ops_migration_ledger WHERE file = '20270102020000_by_hand_note.sql'"))
            .rows[0].how,
        ).toBe("by hand");

        // Test 8 check: same commit twice -> answers ok and runs 0 additional backups
        const backupsBeforeRepeat = Number(readFileSync(backupCountFile, "utf8").trim());
        const repeat = await runPyAsync([gateScript, "--", "deploy", c2], baseEnv);
        expect(repeat.code).toBe(0);
        expect(repeat.stdout.trim()).toBe("ok");
        expect(Number(readFileSync(backupCountFile, "utf8").trim())).toBe(backupsBeforeRepeat);
      } finally {
        pgServer.stop(true);
        await db.close();
      }
    },
    45_000,
  );
});

// ---------------------------------------------------------------------------
// Real Docker Stack Suite (Tests 1–12): runs automatically on GitHub Actions ubuntu-24.04
// Uses real postgres:17-alpine, real nginx:1.27-alpine, real setup_hec_supabase.py, and NO pretend restart command.
// ---------------------------------------------------------------------------
const dockerReady = hasDockerDaemon();
if (!dockerReady) {
  console.log("ownServerDeploy Real Docker stack suite: skipped locally (requires Linux Docker daemon; runs in GitHub Actions)");
}

describe.skipIf(!dockerReady)("Real Docker stack: all 12 mandatory tests with real setup_hec_supabase.py (no pretend restart)", () => {
  const runTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const dockerNet = `hec-gate-net-${runTag}`;
  const dbContainer = `hec-gate-db-${runTag}`;
  const fnContainer = `hec-gate-fn-${runTag}`;
  const gwContainer = `hec-gate-gw-${runTag}`;
  const edgeImage = `hec-standin-edge-runtime:${runTag}`;
  const dbPassword = `pw_${createHash("sha256").update(runTag).digest("hex").slice(0, 24)}`;
  const gateSecret = `gate_${createHash("sha256").update(`gate:${runTag}`).digest("hex")}`;
  const anonKey = "synthetic-anon-jwt";
  const serviceKey = "synthetic-service-jwt";
  const jwtSecret = "synthetic-jwt-secret-32-characters";

  let rootDir = "";
  let etcDir = "";
  let optDir = "";
  let varDir = "";
  let logDir = "";
  let monitorCodeDir = "";
  let originBare = "";
  let authorRepo = "";
  let backupModeFile = "";
  let backupLogFile = "";
  let backupMarkerFile = "";
  let gwPort = 0;
  let doorPort = 0;
  let baseEnv: Record<string, string> = {};
  let c0Baseline = "";
  let c1Deployed = "";

  function dockerExecSql(sql: string, user = "postgres"): string {
    const r = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        "-e",
        `PGPASSWORD=${dbPassword}`,
        dbContainer,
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
      throw new Error(`psql (${user}) failed: ${r.stderr}`);
    }
    return r.stdout.trim();
  }

  function makeTestNginxConf(extraComment = ""): string {
    return (
      readFileSync(nginxConfFile, "utf8")
        .replace("server hec-supa-functions:9000 resolve;", `server ${fnContainer}:9000 resolve;`)
        .replace("resolver 127.0.0.11 valid=10s;", "resolver 127.0.0.11 valid=1s;") +
      (extraComment ? `\n${extraComment}\n` : "")
    );
  }

  beforeAll(async () => {
    rootDir = makeTempDir("hec-real-docker-stack-");
    etcDir = join(rootDir, "etc", "hec-supabase");
    optDir = join(rootDir, "opt", "hec-supabase");
    varDir = join(rootDir, "var", "lib", "hec-supabase");
    logDir = join(rootDir, "var", "log", "hec-supabase");
    monitorCodeDir = join(rootDir, "opt", "hec-monitor", "code");
    originBare = join(rootDir, "origin.git");
    authorRepo = join(rootDir, "author");

    for (const d of [
      rootDir,
      join(rootDir, "etc"),
      etcDir,
      join(rootDir, "opt"),
      optDir,
      join(optDir, "bin"),
      join(rootDir, "var"),
      join(rootDir, "var", "lib"),
      varDir,
      join(rootDir, "var", "log"),
      logDir,
      join(logDir, "nginx"),
      join(monitorCodeDir, "scripts", "lesson-monitor", "standby"),
      originBare,
      authorRepo,
    ]) {
      mkdirSync(d, { recursive: true });
      chmodSync(d, 0o755);
    }
    chmodSync(join(logDir, "nginx"), 0o777);

    gwPort = reserveEphemeralPort();
    doorPort = reserveEphemeralPort();

    // 1. Build small Python stand-in container image for the function runtime (running as non-root USER deno on port 9000)
    const imgBuildDir = join(rootDir, "edge-image");
    mkdirSync(imgBuildDir, { recursive: true });
    writeFileSync(
      join(imgBuildDir, "server.py"),
      [
        "import http.server, json, pathlib, re, socketserver, sys",
        "assert sys.argv[1:] == ['start', '--main-service', '/home/deno/functions/_main', '--port', '9000'], f'unexpected args: {sys.argv}'",
        "ROOT = pathlib.Path('/home/deno/functions')",
        "main_ts = ROOT / '_main' / 'index.ts'",
        "if not main_ts.is_file() or main_ts.stat().st_size == 0 or 'BROKEN_ROUTER' in main_ts.read_text(encoding='utf-8'):",
        "    sys.stderr.write('router failed to boot\\n')",
        "    sys.exit(1)",
        "",
        "def no_jwt_fns():",
        "    out = set()",
        "    cur = None",
        "    toml_p = ROOT / 'config.toml'",
        "    if not toml_p.is_file():",
        "        return out",
        "    for raw in toml_p.read_text(encoding='utf-8').splitlines():",
        "        line = raw.split('#', 1)[0].strip()",
        "        m = re.match(r'^\\[functions\\.\"?([a-z0-9][a-z0-9_-]*)\"?\\]$', line)",
        "        if m:",
        "            cur = m.group(1); continue",
        "        if cur and re.match(r'^verify_jwt\\s*=\\s*false$', line):",
        "            out.add(cur)",
        "    return out",
        "",
        "class ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):",
        "    daemon_threads = True",
        "",
        "class Handler(http.server.BaseHTTPRequestHandler):",
        "    def log_message(self, fmt, *args):",
        "        pass",
        "    def _reply(self, code, payload=None):",
        "        body = b'' if payload is None else json.dumps(payload).encode('utf-8')",
        "        self.send_response(code)",
        "        if payload is not None:",
        "            self.send_header('Content-Type', 'application/json')",
        "        self.send_header('Content-Length', str(len(body)))",
        "        self.end_headers()",
        "        if body:",
        "            self.wfile.write(body)",
        "    def _handle(self, method):",
        "        path = self.path.split('?', 1)[0]",
        "        if path in ('/_internal/health', '/health'):",
        "            _ = (ROOT / '_main' / 'index.ts').read_text(encoding='utf-8')",
        "            return self._reply(200, {'ok': True})",
        "        clean = path.lstrip('/')",
        "        parts = clean.split('/')",
        "        fn = parts[2] if len(parts) >= 3 and parts[0] == 'functions' and parts[1] == 'v1' else parts[0]",
        "        fn_file = ROOT / fn / 'index.ts'",
        "        if not fn or fn.startswith('_') or not fn_file.is_file() or fn_file.stat().st_size == 0:",
        "            return self._reply(404, {'message': 'Function not found'})",
        "        code_txt = fn_file.read_text(encoding='utf-8')",
        "        lib_tag = ''",
        '        for imp in re.findall(r"""from\\s+["\'](\\.\\./[^"\']+)["\']""", code_txt):',
        "            imp_p = (fn_file.parent / imp).resolve()",
        "            if imp_p.is_file():",
        "                lt = imp_p.read_text(encoding='utf-8')",
        "                if 'DOES_NOT_START' in lt:",
        "                    return self._reply(500, {'code': 'BOOT_ERROR', 'message': 'Function execution failed'})",
        "                m_lib = re.search(r'LIB_TAG:\\s*(\\S+)', lt)",
        "                if m_lib:",
        "                    lib_tag = m_lib.group(1)",
        "        if 'DOES_NOT_START' in code_txt:",
        "            return self._reply(500, {'code': 'BOOT_ERROR', 'message': 'Function execution failed'})",
        "        if method == 'OPTIONS':",
        "            return self._reply(204, None)",
        "        if fn not in no_jwt_fns() and not self.headers.get('Authorization'):",
        "            return self._reply(401, {'code': 401, 'message': 'Invalid JWT'})",
        "        m_ans = re.search(r'ANSWER:\\s*(\\S+)', code_txt)",
        "        ans = m_ans.group(1) if m_ans else 'ok'",
        "        return self._reply(200, {'fn': fn, 'answer': ans, 'lib': lib_tag})",
        "    def do_GET(self): self._handle('GET')",
        "    def do_POST(self): self._handle('POST')",
        "    def do_OPTIONS(self): self._handle('OPTIONS')",
        "",
        "ThreadedServer(('0.0.0.0', 9000), Handler).serve_forever()",
      ].join("\n") + "\n",
      "utf8",
    );
    writeFileSync(
      join(imgBuildDir, "Dockerfile"),
      [
        "FROM python:3.12-alpine",
        "RUN adduser -D -u 1000 deno",
        "COPY server.py /usr/local/bin/edge-server.py",
        "RUN chmod 0755 /usr/local/bin/edge-server.py",
        "USER deno",
        'ENTRYPOINT ["python3", "-u", "/usr/local/bin/edge-server.py"]',
      ].join("\n") + "\n",
      "utf8",
    );
    const buildImg = spawnSync("docker", ["build", "-q", "-t", edgeImage, imgBuildDir], { encoding: "utf8", timeout: 120_000 });
    expect(buildImg.status).toBe(0);

    // 2. Create isolated Docker network and start real postgres:17-alpine with bootstrap superuser supabase_admin
    expect(spawnSync("docker", ["network", "create", dockerNet], { encoding: "utf8" }).status).toBe(0);
    const runDb = spawnSync(
      "docker",
      [
        "run",
        "-d",
        "--rm",
        "--name",
        dbContainer,
        "--network",
        dockerNet,
        "-e",
        "POSTGRES_USER=supabase_admin",
        "-e",
        `POSTGRES_PASSWORD=${dbPassword}`,
        "-e",
        "POSTGRES_DB=postgres",
        "postgres:17-alpine",
      ],
      { encoding: "utf8", timeout: 90_000 },
    );
    expect(runDb.status).toBe(0);

    let dbReady = false;
    for (let i = 0; i < 50; i++) {
      const r = spawnSync(
        "docker",
        ["exec", "-e", `PGPASSWORD=${dbPassword}`, dbContainer, "pg_isready", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres"],
        { encoding: "utf8" },
      );
      if (r.status === 0) {
        try {
          if (dockerExecSql("SELECT 1;", "supabase_admin") === "1") {
            dbReady = true;
            break;
          }
        } catch {
          // starting
        }
      }
      await new Promise((res) => setTimeout(res, 400));
    }
    expect(dbReady).toBe(true);

    // Create NON-SUPERUSER role `postgres` and `ensure_rls` event trigger (matching production server)
    dockerExecSql(
      `
      CREATE ROLE postgres WITH LOGIN NOSUPERUSER CREATEDB CREATEROLE PASSWORD '${dbPassword}';
      ALTER DATABASE postgres OWNER TO postgres;
      ALTER SCHEMA public OWNER TO postgres;
      GRANT ALL ON SCHEMA public TO postgres;

      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth AUTHORIZATION postgres;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
        $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, postgres;

      CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql AS $$
      DECLARE cmd record;
      BEGIN
        IF current_setting('is_superuser') = 'on' THEN
          RETURN;
        END IF;
        FOR cmd IN SELECT * FROM pg_event_trigger_ddl_commands()
                    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
                      AND schema_name = 'public'
        LOOP
          EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', cmd.object_identity);
        END LOOP;
      END $$;

      CREATE EVENT TRIGGER ensure_rls ON ddl_command_end
        WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
        EXECUTE FUNCTION public.rls_auto_enable();
      `,
      "supabase_admin",
    );

    // Seed baseline app tables as non-superuser `postgres`
    dockerExecSql(
      `
      CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
      CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
      CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
        $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
      CREATE TABLE public.students (id int PRIMARY KEY, full_name text NOT NULL, notes text);
      INSERT INTO public.students VALUES (1, 'Minh Synthetic', 'baseline'), (2, 'Linh Synthetic', 'baseline');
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
      `,
      "postgres",
    );
    dockerExecSql(readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE), "utf8"), "postgres");
    dockerExecSql(
      `INSERT INTO public.ops_migration_ledger (file, how) VALUES
        ('20261208160000_ops_server_checkin.sql', 'catch-up'),
        ('20261208180000_ops_schema_check.sql', 'catch-up'),
        ('20261208190000_ops_device_checkin.sql', 'catch-up'),
        ('${LEDGER_FILE}', 'deploy')
       ON CONFLICT (file) DO NOTHING;`,
      "postgres",
    );

    // 3. Write /etc/hec-supabase/keys.json and gate.conf, plus controllable db_backup.py --hourly in /opt/hec-monitor/code
    writeFileSync(
      join(etcDir, "keys.json"),
      JSON.stringify(
        {
          db_password: dbPassword,
          jwt_secret: jwtSecret,
          anon_key: anonKey,
          service_role_key: serviceKey,
          gate: gateSecret,
        },
        null,
        2,
      ) + "\n",
      { mode: 0o600 },
    );
    writeFileSync(join(etcDir, "gate.conf"), `map $http_x_hec_gate $gate_ok { default 0; "${gateSecret}" 1; }\n`, { mode: 0o644 });

    backupModeFile = join(rootDir, "backup-mode.txt");
    backupLogFile = join(rootDir, "backup-log.txt");
    backupMarkerFile = join(rootDir, "backup-in-progress.txt");
    writeFileSync(backupModeFile, "ok", "utf8");
    writeFileSync(backupLogFile, "", "utf8");
    writeFileSync(
      join(monitorCodeDir, "scripts", "lesson-monitor", "standby", "db_backup.py"),
      [
        "import os, pathlib, sys, time",
        "assert '--hourly' in sys.argv",
        `mode = pathlib.Path(${JSON.stringify(backupModeFile)}).read_text(encoding='utf-8').strip()`,
        `log_p = pathlib.Path(${JSON.stringify(backupLogFile)})`,
        `marker_p = pathlib.Path(${JSON.stringify(backupMarkerFile)})`,
        "t0 = int(time.monotonic() * 1000)",
        "with open(log_p, 'a', encoding='utf-8') as f:",
        "    f.write(f'START {os.getpid()} {t0}\\n')",
        "if mode == 'fail':",
        "    sys.stderr.write('simulated hourly R2 backup error\\n')",
        "    sys.exit(1)",
        "if mode.startswith('sleep:'):",
        "    marker_p.write_text(str(os.getpid()), encoding='utf-8')",
        "    time.sleep(float(mode.split(':', 1)[1]))",
        "t1 = int(time.monotonic() * 1000)",
        "with open(log_p, 'a', encoding='utf-8') as f:",
        "    f.write(f'END {os.getpid()} {t1}\\n')",
      ].join("\n") + "\n",
      "utf8",
    );

    // 4. Seed origin.git bare repo and initial live checkout at /opt/hec-supabase/code, then run install_deploy_gate.sh!
    gitIn(originBare, "init", "--bare", "-q", "-b", "main");
    const standbyFiles: Record<string, Buffer> = {};
    for (const f of ["__init__.py", "restore_test.py", "standby_sync.py"]) {
      const p = join(repoRoot, "scripts", "lesson-monitor", "standby", f);
      if (existsSync(p)) standbyFiles[`scripts/lesson-monitor/standby/${f}`] = readFileSync(p);
    }
    writeFiles(authorRepo, {
      ...standbyFiles,
      "scripts/own-server/setup_hec_supabase.py": readFileSync(setupPyFile),
      "scripts/own-server/edge_main_index.ts": readFileSync(edgeMainFile),
      "scripts/own-server/hec-deploy-gate": readFileSync(gateScript),
      "scripts/own-server/hec-deploy.sudoers": readFileSync(sudoersFile),
      "scripts/own-server/install_deploy_gate.sh": readFileSync(installScript),
      "scripts/own-server/nginx.conf": makeTestNginxConf("# baseline v0"),
      "supabase/config.toml": 'project_id = "hec"\n\n[functions.alpha]\nverify_jwt = false\n',
      [`supabase/migrations/${LEDGER_FILE}`]: readFileSync(join(repoRoot, "supabase", "migrations", LEDGER_FILE)),
      "supabase/functions/_lib/shared.ts": "// LIB_TAG: lib-v0\nexport const libTag = 'lib-v0';\n",
      "supabase/functions/alpha/index.ts": 'import { libTag } from "../_lib/shared.ts";\n// ANSWER: alpha-v0\nexport default libTag;\n',
      "supabase/functions/beta/index.ts": "// ANSWER: beta-v0\nexport const beta = true;\n",
    });
    gitIn(authorRepo, "init", "-q", "-b", "main");
    gitIn(authorRepo, "remote", "add", "origin", originBare);
    gitIn(authorRepo, "add", "-A");
    gitIn(authorRepo, "commit", "-qm", "c0 initial live release");
    gitIn(authorRepo, "push", "-q", "origin", "main");
    c0Baseline = gitIn(authorRepo, "rev-parse", "HEAD");

    // Clone into /opt/hec-supabase/code as a real folder (matching today's live server before installer runs!)
    gitIn(rootDir, "clone", "-q", "-b", "main", originBare, join(optDir, "code"));
    writeFileSync(join(optDir, "nginx.conf"), makeTestNginxConf("# baseline v0"), "utf8");
    writeFileSync(join(optDir, "bin", "key-reader"), "#!/bin/sh\necho keep\n", { mode: 0o755 });

    const fakePubKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILM+syntheticDeployKeyForDockerSuite0000000 deploy@synthetic";
    const inst = spawnSync(
      "bash",
      [join(optDir, "code", "scripts", "own-server", "install_deploy_gate.sh"), "--root-dir", rootDir, "--pubkey", fakePubKey],
      { encoding: "utf8" },
    );
    expect(inst.status).toBe(0);
    expect(lstatSync(join(optDir, "code")).isSymbolicLink()).toBe(true);
    expect(readlinkSync(join(optDir, "code"))).toBe(`releases/${c0Baseline}`);
    expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c0Baseline);

    const installedGate = join(rootDir, "usr", "local", "sbin", "hec-deploy-gate");
    const installedSudoers = join(rootDir, "etc", "sudoers.d", "hec-deploy");
    const q = (s: string) => `"${s}"`;
    baseEnv = {
      ...(process.env as Record<string, string>),
      HEC_DEPLOY_TARGET: "own-server",
      HEC_GATE_TEST_MODE: "1",
      HEC_GATE_LOCAL_CMD: `${q(PYTHON)} ${q(installedGate)}`,
      HEC_GIT_REPO_URL: originBare,
      HEC_ETC_DIR: etcDir,
      HEC_OPT_DIR: optDir,
      HEC_VAR_DIR: varDir,
      HEC_LOG_DIR: logDir,
      HEC_MONITOR_CODE_DIR: monitorCodeDir,
      HEC_INSTALLED_GATE_PATH: installedGate,
      HEC_INSTALLED_SUDOERS_PATH: installedSudoers,
      HEC_LOCK_PATH: join(rootDir, "run", "lock", "hec-deploy-gate.lock"),
      HEC_DOCKER_NET: dockerNet,
      HEC_DB_CONTAINER: dbContainer,
      HEC_FUNCTIONS_CONTAINER: fnContainer,
      HEC_GATEWAY_CONTAINER: gwContainer,
      HEC_EDGE_IMAGE: edgeImage,
      HEC_NGINX_IMAGE: "nginx:1.27-alpine",
      HEC_GATEWAY_PORT: String(gwPort),
      HEC_GATE_DOOR_PORT: String(doorPort),
      HEC_BUSY_POLL_S: "0.15",
      HEC_BUSY_TIMEOUT_S: "15",
      HEC_BOOT_TRIES: "12",
      HEC_BOOT_WAIT_S: "1.0",
    };

    // Start initial baseline functions and gateway containers using the real setup_hec_supabase.py and gate helpers!
    const bootBaseline = spawnSync(
      PYTHON,
      [
        "-c",
        [
          "import importlib.machinery, importlib.util, pathlib",
          `p = pathlib.Path(${JSON.stringify(installedGate)})`,
          "loader = importlib.machinery.SourceFileLoader('hec_deploy_gate', str(p))",
          "spec = importlib.util.spec_from_loader('hec_deploy_gate', loader)",
          "gate = importlib.util.module_from_spec(spec)",
          "loader.exec_module(gate)",
          "cfg = gate.RuntimeConfig()",
          `mod = gate.load_release_setup_module(cfg, pathlib.Path(${JSON.stringify(join(optDir, "releases", c0Baseline))}))`,
          "mod.install_functions(cfg.opt_dir / 'functions')",
          "gate.make_tree_world_readable(cfg.opt_dir / 'functions')",
          "mod.start_functions(gate.read_keys(cfg))",
          "gate.reload_gateway_service(cfg, cfg.opt_dir / 'nginx.conf')",
          "gate.verify_gateway_and_door(cfg)",
          "ok, fail = gate.verify_functions_started(cfg, ['alpha', 'beta'])",
          "assert ok, fail",
          "print('BASELINE_UP')",
        ].join("\n"),
      ],
      { encoding: "utf8", env: baseEnv, timeout: 90_000 },
    );
    expect(bootBaseline.status).toBe(0);
    expect(bootBaseline.stdout).toContain("BASELINE_UP");
  }, 180_000);

  afterAll(() => {
    for (const c of [gwContainer, fnContainer, dbContainer]) {
      spawnSync("docker", ["rm", "-f", c], { stdio: "ignore" });
    }
    spawnSync("docker", ["network", "rm", dockerNet], { stdio: "ignore" });
    spawnSync("docker", ["rmi", "-f", edgeImage], { stdio: "ignore" });
  });

  test(
    "Test 1: deploy a commit with 2 database updates and 1 changed function (both in ledger as non-superuser postgres, RLS event trigger fires, function answers new response, live-commit changed, superuser refused)",
    async () => {
      // First verify Item 4 on real Postgres: if `postgres` is temporarily granted SUPERUSER, gate refuses before doing anything
      dockerExecSql("ALTER ROLE postgres WITH SUPERUSER;", "supabase_admin");
      try {
        const refusedSuper = spawnSync(PYTHON, [gateScript, "--", "ping"], { encoding: "utf8", env: baseEnv });
        expect(refusedSuper.status).toBe(1);
        expect(refusedSuper.stderr).toContain("must not be a superuser");
      } finally {
        dockerExecSql("ALTER ROLE postgres WITH NOSUPERUSER;", "supabase_admin");
      }

      writeFiles(authorRepo, {
        "supabase/migrations/20270102010000_plain_table.sql": [
          "CREATE TABLE public.docker_t1_a (id int PRIMARY KEY, ran_as text NOT NULL DEFAULT current_user);",
          "INSERT INTO public.docker_t1_a (id) VALUES (1);",
        ].join("\n") + "\n",
        "supabase/migrations/20270102010100_owntx_table.sql": [
          "DO $pre$ BEGIN IF to_regclass('public.docker_t1_a') IS NULL THEN RAISE EXCEPTION 'missing t1_a'; END IF; END $pre$;",
          "BEGIN;",
          "CREATE TABLE public.docker_t1_b (id int PRIMARY KEY, ran_as text NOT NULL DEFAULT current_user);",
          "INSERT INTO public.docker_t1_b (id) VALUES (2);",
          "COMMIT;",
          "SELECT count(*) FROM public.docker_t1_b;",
        ].join("\n") + "\n",
        "supabase/functions/_lib/shared.ts": "// LIB_TAG: lib-v1\nexport const libTag = 'lib-v1';\n",
        "supabase/functions/alpha/index.ts": 'import { libTag } from "../_lib/shared.ts";\n// ANSWER: alpha-v1\nexport default libTag;\n',
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c1: 2 migrations and 1 changed function");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      c1Deployed = gitIn(authorRepo, "rev-parse", "HEAD");

      const res = await runNodeAsync([deployOwnServerScript, "--target", c1Deployed], baseEnv, authorRepo);
      expect(res.code).toBe(0);

      // Both migrations recorded in ledger and ran as non-superuser `postgres` (with RLS auto-enabled by event trigger!)
      expect(
        dockerExecSql(
          "SELECT string_agg(file || ':' || how, ',' ORDER BY file) FROM public.ops_migration_ledger WHERE file >= '20270102010000';",
        ),
      ).toBe("20270102010000_plain_table.sql:deploy,20270102010100_owntx_table.sql:deploy");
      expect(dockerExecSql("SELECT ran_as FROM public.docker_t1_a WHERE id = 1;")).toBe("postgres");
      expect(dockerExecSql("SELECT ran_as FROM public.docker_t1_b WHERE id = 2;")).toBe("postgres");
      expect(
        dockerExecSql("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.docker_t1_a'::regclass;"),
      ).toBe("t");
      expect(
        dockerExecSql("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.docker_t1_b'::regclass;"),
      ).toBe("t");

      // Function answers v1 through the real Nginx gateway container!
      const fnResp = await fetch(`http://127.0.0.1:${gwPort}/functions/v1/alpha`);
      expect(fnResp.status).toBe(200);
      expect(await fnResp.json()).toEqual({ fn: "alpha", answer: "alpha-v1", lib: "lib-v1" });

      // live-commit and /opt/hec-supabase/code symlink moved to c1
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c1Deployed);
      expect(readlinkSync(join(optDir, "code"))).toBe(`releases/${c1Deployed}`);
    },
    90_000,
  );

  test("Test 8: deploying the same commit twice changes nothing and answers ok", () => {
    const fnContainerIdBefore = execFileSync("docker", ["inspect", "-f", "{{.Id}}", fnContainer], { encoding: "utf8" }).trim();
    const backupLinesBefore = readFileSync(backupLogFile, "utf8").trim().split("\n").filter(Boolean).length;

    const r = spawnSync(PYTHON, [gateScript, "--", "deploy", c1Deployed], { encoding: "utf8", env: baseEnv });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("ok");

    const fnContainerIdAfter = execFileSync("docker", ["inspect", "-f", "{{.Id}}", fnContainer], { encoding: "utf8" }).trim();
    const backupLinesAfter = readFileSync(backupLogFile, "utf8").trim().split("\n").filter(Boolean).length;
    expect(fnContainerIdAfter).toBe(fnContainerIdBefore);
    expect(backupLinesAfter).toBe(backupLinesBefore);
  });

  test(
    "Test 2: second database update fails halfway (first in ledger, second leaves zero partial state, functions untouched, live-commit unchanged)",
    async () => {
      const fnTreeBefore = hashDirectoryTree(join(optDir, "functions"));
      writeFiles(authorRepo, {
        "supabase/migrations/20270102020000_t2_first_ok.sql": "CREATE TABLE public.docker_t2_first (id int PRIMARY KEY);\nINSERT INTO public.docker_t2_first VALUES (11);\n",
        "supabase/migrations/20270102020100_t2_second_halfway.sql": [
          "CREATE TABLE public.docker_t2_ghost (id int);",
          "UPDATE public.students SET notes = 'mutated-halfway' WHERE id = 1;",
          "INSERT INTO public.students (id, full_name, notes) VALUES (1, 'Duplicate PK', 'crash');",
        ].join("\n") + "\n",
        "supabase/functions/alpha/index.ts": 'import { libTag } from "../_lib/shared.ts";\n// ANSWER: alpha-must-not-deploy\nexport default libTag;\n',
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c2_bad: second migration fails halfway");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c2Bad = gitIn(authorRepo, "rev-parse", "HEAD");

      const res = await runNodeAsync([deployOwnServerScript, "--target", c2Bad], baseEnv, authorRepo);
      expect(res.code).toBe(1);
      expect(res.combined).toContain("Earlier updates already applied and kept: 20270102020000_t2_first_ok.sql");

      // First migration is in; second migration left nothing at all
      expect(dockerExecSql("SELECT id FROM public.docker_t2_first;")).toBe("11");
      expect(
        dockerExecSql("SELECT count(*) FROM public.ops_migration_ledger WHERE file = '20270102020000_t2_first_ok.sql';"),
      ).toBe("1");
      expect(dockerExecSql("SELECT to_regclass('public.docker_t2_ghost') IS NULL;")).toBe("t");
      expect(dockerExecSql("SELECT notes FROM public.students WHERE id = 1;")).toBe("baseline");
      expect(
        dockerExecSql("SELECT count(*) FROM public.ops_migration_ledger WHERE file = '20270102020100_t2_second_halfway.sql';"),
      ).toBe("0");

      // Functions untouched and live-commit unchanged
      expect(hashDirectoryTree(join(optDir, "functions")).digest).toBe(fnTreeBefore.digest);
      expect(await (await fetch(`http://127.0.0.1:${gwPort}/functions/v1/alpha`)).json()).toEqual({
        fn: "alpha",
        answer: "alpha-v1",
        lib: "lib-v1",
      });
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c1Deployed);
      expect(readlinkSync(join(optDir, "code"))).toBe(`releases/${c1Deployed}`);
    },
    60_000,
  );

  test(
    "Test 3: a function that does not start restores /opt/hec-supabase/functions byte for byte and old function answers (DB update stays in, live-commit stays old)",
    async () => {
      const fnManifestBefore = hashDirectoryTree(join(optDir, "functions"));

      // Repair 20270102020100_t2_second_halfway.sql so Step 4 applies it, while breaking alpha/index.ts in Step 5
      writeFiles(authorRepo, {
        "supabase/migrations/20270102020100_t2_second_halfway.sql": "CREATE TABLE public.docker_t3_kept (id int PRIMARY KEY);\nINSERT INTO public.docker_t3_kept VALUES (33);\n",
        "supabase/functions/_lib/shared.ts": "// LIB_TAG: lib-broken\nexport const libTag = 'lib-broken';\n",
        "supabase/functions/alpha/index.ts": "// DOES_NOT_START\nexport const broken = true;\n",
        "supabase/functions/newbroken/index.ts": "// DOES_NOT_START\nexport const extra = true;\n",
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c3_bad_fn: repaired DB update + broken function");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c3BadFn = gitIn(authorRepo, "rev-parse", "HEAD");

      const res = await runNodeAsync([deployOwnServerScript, "--target", c3BadFn], baseEnv, authorRepo);
      expect(res.code).toBe(1);
      expect(res.combined).toContain("::error title=Edge function put back::");
      expect(res.combined).toContain("Database updates in: 20270102020100_t2_second_halfway.sql");

      // Entire /opt/hec-supabase/functions folder is back BYTE FOR BYTE (exact tree checksum + entries match!)
      const fnManifestAfter = hashDirectoryTree(join(optDir, "functions"));
      expect(fnManifestAfter.entries).toEqual(fnManifestBefore.entries);
      expect(fnManifestAfter.digest).toBe(fnManifestBefore.digest);

      // Old function answers through the real Nginx gateway!
      const fnResp = await fetch(`http://127.0.0.1:${gwPort}/functions/v1/alpha`);
      expect(fnResp.status).toBe(200);
      expect(await fnResp.json()).toEqual({ fn: "alpha", answer: "alpha-v1", lib: "lib-v1" });

      // Step 4 database update stayed in, while live-commit stayed on c1Deployed
      expect(dockerExecSql("SELECT id FROM public.docker_t3_kept;")).toBe("33");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c1Deployed);
      expect(readlinkSync(join(optDir, "code"))).toBe(`releases/${c1Deployed}`);

      // Clean up broken function on authorRepo for subsequent tests
      rmSync(join(authorRepo, "supabase", "functions", "newbroken"), { recursive: true, force: true });
      writeFiles(authorRepo, {
        "supabase/functions/_lib/shared.ts": "// LIB_TAG: lib-v1\nexport const libTag = 'lib-v1';\n",
        "supabase/functions/alpha/index.ts": 'import { libTag } from "../_lib/shared.ts";\n// ANSWER: alpha-v1\nexport default libTag;\n',
      });
    },
    90_000,
  );

  test(
    "Test 4: when db_backup.py --hourly fails, zero database updates are applied and live-commit stays unchanged",
    async () => {
      writeFiles(authorRepo, {
        "supabase/migrations/20270102040000_t4_after_backup.sql": "CREATE TABLE public.docker_t4 (id int PRIMARY KEY);\n",
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c4: migration gated on hourly backup");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c4 = gitIn(authorRepo, "rev-parse", "HEAD");

      writeFileSync(backupModeFile, "fail", "utf8");
      try {
        const res = await runNodeAsync([deployOwnServerScript, "--target", c4], baseEnv, authorRepo);
        expect(res.code).toBe(1);
        expect(res.combined).toContain("Hourly backup failed");
        expect(dockerExecSql("SELECT to_regclass('public.docker_t4') IS NULL;")).toBe("t");
        expect(
          dockerExecSql("SELECT count(*) FROM public.ops_migration_ledger WHERE file = '20270102040000_t4_after_backup.sql';"),
        ).toBe("0");
        expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c1Deployed);
      } finally {
        writeFileSync(backupModeFile, "ok", "utf8");
      }
    },
    45_000,
  );

  test(
    "Test 5: while a lesson is on, nothing changes until it ends (and busy timeout says 'a lesson is on, run again later')",
    async () => {
      const c4 = gitIn(authorRepo, "rev-parse", "HEAD");
      dockerExecSql("INSERT INTO public.class_recordings (id, status, started_at, updated_at) VALUES (5, 'recording', now(), now());");

      // First verify timeout message & zero changes when lesson stays active past busy_timeout_s
      const shortTimeoutRes = await runNodeAsync(
        [deployOwnServerScript, "--target", c4],
        { ...baseEnv, HEC_BUSY_TIMEOUT_S: "0.35" },
        authorRepo,
      );
      expect(shortTimeoutRes.code).toBe(1);
      expect(shortTimeoutRes.combined).toContain("a lesson is on, run again later");
      expect(dockerExecSql("SELECT to_regclass('public.docker_t4') IS NULL;")).toBe("t");

      // Now start deploy with normal wait budget while lesson is still recording -> waits, then completes once lesson finishes
      const running = runNodeAsync([deployOwnServerScript, "--target", c4], baseEnv, authorRepo);
      await new Promise((r) => setTimeout(r, 600));
      expect(dockerExecSql("SELECT to_regclass('public.docker_t4') IS NULL;")).toBe("t");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c1Deployed);

      dockerExecSql("UPDATE public.class_recordings SET status = 'complete', updated_at = now() WHERE id = 5;");
      const done = await running;
      expect(done.code).toBe(0);
      expect(dockerExecSql("SELECT to_regclass('public.docker_t4') IS NOT NULL;")).toBe("t");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c4);
    },
    60_000,
  );

  test(
    "Test 6 & Test 7 (live stack): commit not on main, older commit, malformed commits, old actions, and stdin data are all refused or ignored",
    () => {
      const currentLive = readFileSync(join(optDir, "live-commit"), "utf8").trim();

      // Create a side-branch commit pushed to origin/refs/heads/feature (NOT on origin/main)
      gitIn(authorRepo, "checkout", "-qb", "side-branch");
      writeFileSync(join(authorRepo, "supabase", "migrations", "20270102060000_not_on_main.sql"), "CREATE TABLE public.never_on_main(id int);\n", "utf8");
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "side branch commit");
      const sideSha = gitIn(authorRepo, "rev-parse", "HEAD");
      gitIn(authorRepo, "push", "-q", "origin", "side-branch");
      gitIn(authorRepo, "checkout", "-q", "main");

      // 1. Commit not on main -> refused (both when absent from origin/main and when present in repo.git outside origin/main)
      const rNotMain = spawnSync(PYTHON, [gateScript, "--", "deploy", sideSha], { encoding: "utf8", env: baseEnv });
      expect(rNotMain.status).toBe(1);
      expect(rNotMain.stderr).toMatch(/(?:not on|does not exist on) origin\/main/);

      gitIn(join(optDir, "repo.git"), "fetch", "-q", "origin", "+refs/heads/side-branch:refs/remotes/origin/side-branch");
      const rFetchedNotMain = spawnSync(PYTHON, [gateScript, "--", "deploy", sideSha], { encoding: "utf8", env: baseEnv });
      expect(rFetchedNotMain.status).toBe(1);
      expect(rFetchedNotMain.stderr).toContain("commit is not on origin/main");

      // 2. Older commit (c0Baseline < currentLive) -> refused
      const rOlder = spawnSync(PYTHON, [gateScript, "--", "deploy", c0Baseline], { encoding: "utf8", env: baseEnv });
      expect(rOlder.status).toBe(1);
      expect(rOlder.stderr).toContain("older than or diverged from live commit");

      // 3. 39 chars, 41 chars, '; id', address, empty -> refused with exit 2
      for (const bad of ["a".repeat(39), "a".repeat(41), "; id", "https://evil.example.test/repo.git", ""]) {
        const r = spawnSync(PYTHON, [gateScript], {
          encoding: "utf8",
          env: { ...baseEnv, SSH_ORIGINAL_COMMAND: bad ? `deploy ${bad}` : "" },
        });
        expect(r.status).toBe(2);
      }

      // 4. Old actions + hostile SQL on stdin -> refused / stdin ignored
      for (const oldCmd of ["apply-migration 20270102060000_x.sql " + "a".repeat(64), "deploy-functions", "deploy-infra"]) {
        const r = spawnSync(PYTHON, [gateScript], {
          input: "DROP TABLE public.students;\n",
          encoding: "utf8",
          env: { ...baseEnv, SSH_ORIGINAL_COMMAND: oldCmd },
        });
        expect(r.status).toBe(2);
      }
      const rPingStdin = spawnSync(PYTHON, [gateScript], {
        input: "DROP TABLE public.students;\n",
        encoding: "utf8",
        env: { ...baseEnv, SSH_ORIGINAL_COMMAND: "ping" },
      });
      expect(rPingStdin.status).toBe(0);
      expect(dockerExecSql("SELECT count(*) FROM public.students;")).toBe("2");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(currentLive);
    },
    45_000,
  );

  test(
    "Test 9: two deploys at once run strictly one after the other under the gate lock",
    async () => {
      writeFileSync(join(authorRepo, "supabase", "migrations", "20270102090000_t9_one.sql"), "CREATE TABLE public.docker_t9_one (id int);\n", "utf8");
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c9_1");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c9One = gitIn(authorRepo, "rev-parse", "HEAD");

      writeFileSync(join(authorRepo, "supabase", "migrations", "20270102090100_t9_two.sql"), "CREATE TABLE public.docker_t9_two (id int);\n", "utf8");
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c9_2");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c9Two = gitIn(authorRepo, "rev-parse", "HEAD");

      writeFileSync(backupLogFile, "", "utf8");
      writeFileSync(backupModeFile, "sleep:0.65", "utf8");
      rmSync(backupMarkerFile, { force: true });

      try {
        const firstRun = runNodeAsync([deployOwnServerScript, "--target", c9One], baseEnv, authorRepo);
        // Wait until first deploy is inside Step 3 (holding the lock), then launch second deploy concurrently
        const t0 = Date.now();
        while (!existsSync(backupMarkerFile) && Date.now() - t0 < 10_000) {
          await new Promise((r) => setTimeout(r, 30));
        }
        expect(existsSync(backupMarkerFile)).toBe(true);

        const secondRun = runNodeAsync([deployOwnServerScript, "--target", c9Two], baseEnv, authorRepo);
        const [r1, r2] = await Promise.all([firstRun, secondRun]);
        expect(r1.code).toBe(0);
        expect(r2.code).toBe(0);

        // Verify backup execution intervals did NOT overlap: END_1 <= START_2
        const logLines = readFileSync(backupLogFile, "utf8").trim().split("\n").filter(Boolean);
        expect(logLines.length).toBe(4);
        const end1 = Number(logLines[1].split(" ")[2]);
        const start2 = Number(logLines[2].split(" ")[2]);
        expect(logLines[0].startsWith("START ")).toBe(true);
        expect(logLines[1].startsWith("END ")).toBe(true);
        expect(logLines[2].startsWith("START ")).toBe(true);
        expect(logLines[3].startsWith("END ")).toBe(true);
        expect(end1).toBeLessThanOrEqual(start2);

        expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c9Two);
      } finally {
        writeFileSync(backupModeFile, "ok", "utf8");
        rmSync(backupMarkerFile, { force: true });
      }
    },
    60_000,
  );

  test(
    "Test 10: connection cut in the middle of a deploy (closed pipes + SIGHUP) finishes cleanly on the server and status tells the truth",
    async () => {
      writeFiles(authorRepo, {
        "supabase/migrations/20270102100000_t10_cut.sql": "CREATE TABLE public.docker_t10_cut (id int PRIMARY KEY);\nINSERT INTO public.docker_t10_cut VALUES (10);\n",
        "supabase/functions/alpha/index.ts": 'import { libTag } from "../_lib/shared.ts";\n// ANSWER: alpha-v10-after-cut\nexport default libTag;\n',
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c10: cut mid-deploy");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c10 = gitIn(authorRepo, "rev-parse", "HEAD");

      writeFileSync(backupModeFile, "sleep:1.1", "utf8");
      rmSync(backupMarkerFile, { force: true });

      try {
        const installedGate = baseEnv.HEC_INSTALLED_GATE_PATH;
        const child = spawn(PYTHON, [installedGate, "--", "deploy", c10], {
          env: baseEnv,
          stdio: ["pipe", "pipe", "pipe"],
        });

        const t0 = Date.now();
        while (!existsSync(backupMarkerFile) && Date.now() - t0 < 10_000) {
          await new Promise((r) => setTimeout(r, 30));
        }
        expect(existsSync(backupMarkerFile)).toBe(true);

        // Probe `status` WHILE deploy holds the lock -> non-blocking, reports state="deploying"
        const midStatus = spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv });
        expect(midStatus.status).toBe(0);
        const midJson = JSON.parse(midStatus.stdout.trim());
        expect(midJson.state).toBe("deploying");

        // Cut the connection mid-deploy: destroy stdout/stderr pipes AND send SIGHUP!
        child.stdin?.destroy();
        child.stdout?.destroy();
        child.stderr?.destroy();
        if (child.pid) {
          try {
            process.kill(child.pid, "SIGHUP");
          } catch {
            // ignore if already exited
          }
        }

        const code = await new Promise<number>((resolve) => child.on("close", (c) => resolve(c ?? 1)));
        expect(code).toBe(0);

        // `status` afterwards tells the complete truth!
        const endStatus = spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv });
        expect(endStatus.status).toBe(0);
        const endJson = JSON.parse(endStatus.stdout.trim());
        expect(endJson.state).toBe("idle");
        expect(endJson.live_commit).toBe(c10);
        expect(endJson.code_target).toBe(`releases/${c10}`);
        expect(endJson.last_result).toBe("ok");
        expect(endJson.applied_migrations).toEqual(["20270102100000_t10_cut.sql"]);

        const fnResp = await fetch(`http://127.0.0.1:${gwPort}/functions/v1/alpha`);
        expect(await fnResp.json()).toEqual({ fn: "alpha", answer: "alpha-v10-after-cut", lib: "lib-v1" });
      } finally {
        writeFileSync(backupModeFile, "ok", "utf8");
        rmSync(backupMarkerFile, { force: true });
      }
    },
    90_000,
  );

  test(
    "Test 11 (live stack): nginx.conf validation & rollback, gate self-update immutability warning, record-migration check, and keeping last 3 releases",
    async () => {
      const installedGate = baseEnv.HEC_INSTALLED_GATE_PATH;
      const installedSudoers = baseEnv.HEC_INSTALLED_SUDOERS_PATH;
      const gateBytesBefore = readFileSync(installedGate);
      const sudoersBytesBefore = readFileSync(installedSudoers);
      const prevLive = readFileSync(join(optDir, "live-commit"), "utf8").trim();

      // 1. Broken nginx.conf syntax is rejected by real `nginx -t` in Docker and leaves live nginx.conf + live-commit untouched
      writeFileSync(join(authorRepo, "scripts", "own-server", "nginx.conf"), "INVALID_DIRECTIVE_XYZ;\n", "utf8");
      gitIn(authorRepo, "commit", "-qam", "c11_bad_nginx");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const cBadNginx = gitIn(authorRepo, "rev-parse", "HEAD");

      const badNginxRes = await runNodeAsync([deployOwnServerScript, "--target", cBadNginx], baseEnv, authorRepo);
      expect(badNginxRes.code).toBe(1);
      expect(badNginxRes.combined).toContain("nginx -t");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(prevLive);

      // Verify gateway and tunnel door on :8001 still answer [403, 403, 200]
      expect((await fetch(`http://127.0.0.1:${doorPort}/healthz`)).status).toBe(403);
      expect((await fetch(`http://127.0.0.1:${doorPort}/healthz`, { headers: { "X-Hec-Gate": "wrong" } })).status).toBe(403);
      expect((await fetch(`http://127.0.0.1:${doorPort}/healthz`, { headers: { "X-Hec-Gate": gateSecret } })).status).toBe(200);

      // 2. Valid nginx.conf change + modified gate/sudoers + by-hand migration in repo -> warns and never self-updates gate/sudoers
      writeFiles(authorRepo, {
        "scripts/own-server/nginx.conf": makeTestNginxConf("# valid updated nginx v11"),
        "scripts/own-server/hec-deploy-gate": `${readFileSync(gateScript, "utf8")}\n# changed in commit\n`,
        "scripts/own-server/hec-deploy.sudoers": `${readFileSync(sudoersFile, "utf8")}\n# changed in commit\n`,
        "supabase/migrations/20270102110000_by_hand_timed.sql": "-- deploy: by hand\nCREATE TABLE public.timed_only (id int);\n",
      });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c11_good_nginx_and_gate_diff");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c11Good = gitIn(authorRepo, "rev-parse", "HEAD");

      const okRes = spawnSync(PYTHON, [installedGate, "--", "deploy", c11Good], { encoding: "utf8", env: baseEnv });
      expect(okRes.status).toBe(0);
      expect(okRes.stderr).toContain("WARNING: scripts/own-server/hec-deploy-gate in this commit differs from the installed gate");
      expect(okRes.stderr).toContain("WARNING: scripts/own-server/hec-deploy.sudoers in this commit differs from the installed gate");

      // Installed gate and sudoers were NEVER modified!
      expect(readFileSync(installedGate).equals(gateBytesBefore)).toBe(true);
      expect(readFileSync(installedSudoers).equals(sudoersBytesBefore)).toBe(true);
      expect(readFileSync(join(optDir, "nginx.conf"), "utf8")).toContain("# valid updated nginx v11");
      expect(existsSync(join(optDir, "bin", "key-reader"))).toBe(true);

      // record-migration accepts 20270102110000_by_hand_timed.sql (present in release) and refuses unknown file
      const recOk = spawnSync(PYTHON, [installedGate, "--", "record-migration", "20270102110000_by_hand_timed.sql"], {
        encoding: "utf8",
        env: baseEnv,
      });
      expect(recOk.status).toBe(0);
      expect(
        dockerExecSql("SELECT how FROM public.ops_migration_ledger WHERE file = '20270102110000_by_hand_timed.sql';"),
      ).toBe("by hand");

      const recRefused = spawnSync(PYTHON, [installedGate, "--", "record-migration", "20270199999999_unknown.sql"], {
        encoding: "utf8",
        env: baseEnv,
      });
      expect(recRefused.status).toBe(1);

      // Keep last 3 releases in /opt/hec-supabase/releases/
      const releaseDirs = readdirSync(join(optDir, "releases")).filter(
        (n) => /^[0-9a-f]{40}$/.test(n) && statSync(join(optDir, "releases", n)).isDirectory(),
      );
      expect(releaseDirs.length).toBeLessThanOrEqual(3);
      expect(releaseDirs).toContain(c11Good);
    },
    90_000,
  );

  test(
    "Review 2 & 3 (Docker stack): scrubs duplicate-key & cast-to-int row values ('Made Up Child') and backup stderr ('SECRET-LOOKING-TEXT') into 0600 deploy.log, handles non-UTF-8 bytes without tracebacks, and recovers from interrupted status",
    async () => {
      const installedGate = baseEnv.HEC_INSTALLED_GATE_PATH;
      const deployLogPath = join(logDir, "deploy.log");
      const prevLive = readFileSync(join(optDir, "live-commit"), "utf8").trim();

      // Seed two rows with 'Made Up Child' in public.students
      dockerExecSql(
        "INSERT INTO public.students (id, full_name, notes) VALUES (101, 'Made Up Child', 'dup-1'), (102, 'Made Up Child', 'dup-2') ON CONFLICT (id) DO NOTHING;",
      );

      // 2(a): Unique index on a column containing 'Made Up Child' twice
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120000_dup_unique_idx.sql"),
        "CREATE UNIQUE INDEX students_full_name_dup_uq ON public.students (full_name);\n",
        "utf8",
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12a: duplicate unique index");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12a = gitIn(authorRepo, "rev-parse", "HEAD");

      const res2a = await runNodeAsync([deployOwnServerScript, "--target", c12a], baseEnv, authorRepo);
      expect(res2a.code).toBe(1);
      expect(res2a.combined).toContain("20270102120000_dup_unique_idx.sql");
      expect(res2a.combined).not.toContain("Made Up Child");
      const st2a = spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim();
      expect(st2a).not.toContain("Made Up Child");
      expect(statSync(deployLogPath).mode & 0o777).toBe(0o600);
      expect(readFileSync(deployLogPath, "utf8")).toContain("Made Up Child");

      // 2(b): Migration casting 'Made Up Child' from a row to int
      rmSync(join(authorRepo, "supabase", "migrations", "20270102120000_dup_unique_idx.sql"), { force: true });
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120100_cast_row_to_int.sql"),
        "SELECT full_name::int FROM public.students WHERE id = 101;\n",
        "utf8",
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12b: cast row text to int");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12b = gitIn(authorRepo, "rev-parse", "HEAD");

      // Clear deploy.log first so we verify 2(b) itself writes 'Made Up Child' to deploy.log with 0600
      rmSync(deployLogPath, { force: true });
      const res2b = await runNodeAsync([deployOwnServerScript, "--target", c12b], baseEnv, authorRepo);
      expect(res2b.code).toBe(1);
      expect(res2b.combined).toContain("20270102120100_cast_row_to_int.sql");
      expect(res2b.combined).not.toContain("Made Up Child");
      const st2b = spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim();
      expect(st2b).not.toContain("Made Up Child");
      expect(statSync(deployLogPath).mode & 0o777).toBe(0o600);
      expect(readFileSync(deployLogPath, "utf8")).toContain("Made Up Child");

      // 2(b-ii): Multiline row value cast to int + NOTICE connection + RAISE P0001 on real Postgres
      rmSync(join(authorRepo, "supabase", "migrations", "20270102120100_cast_row_to_int.sql"), { force: true });
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120150_raise_and_multiline.sql"),
        [
          "DO $$ BEGIN",
          "  RAISE NOTICE 'connection of Made Up Child';",
          "  RAISE EXCEPTION 'Student Made Up Child has 3 open invoices' USING HINT = 'connection of Made Up Child';",
          "END $$;",
        ].join("\n") + "\n",
        "utf8",
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12b_raise: raise with notice and hint");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12bRaise = gitIn(authorRepo, "rev-parse", "HEAD");

      rmSync(deployLogPath, { force: true });
      const res2bRaise = await runNodeAsync([deployOwnServerScript, "--target", c12bRaise], baseEnv, authorRepo);
      expect(res2bRaise.code).toBe(1);
      expect(res2bRaise.combined).toContain("ERROR: P0001: the update stopped itself (RAISE)");
      expect(res2bRaise.combined).not.toContain("Made Up");
      expect(res2bRaise.combined).not.toContain("invoices");
      expect(spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout).not.toContain("Made Up");
      expect(readFileSync(deployLogPath, "utf8")).toContain("Student Made Up Child has 3 open invoices");

      rmSync(join(authorRepo, "supabase", "migrations", "20270102120150_raise_and_multiline.sql"), { force: true });
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120160_multiline_cast.sql"),
        "SELECT (E'Made Up\\nChild')::int;\n",
        "utf8",
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12b_multi: multiline value cast to int");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12bMulti = gitIn(authorRepo, "rev-parse", "HEAD");

      rmSync(deployLogPath, { force: true });
      const res2bMulti = await runNodeAsync([deployOwnServerScript, "--target", c12bMulti], baseEnv, authorRepo);
      expect(res2bMulti.code).toBe(1);
      expect(res2bMulti.combined).not.toContain("Made Up");
      expect(res2bMulti.combined).not.toContain("Child");
      expect(spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout).not.toContain("Made Up");
      expect(readFileSync(deployLogPath, "utf8")).toContain("Made Up");

      // 2(c): Failing backup prints 'SECRET-LOOKING-TEXT' -> in 0600 deploy.log and nowhere else
      rmSync(join(authorRepo, "supabase", "migrations", "20270102120160_multiline_cast.sql"), { force: true });
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120200_clean_after_checks.sql"),
        "CREATE TABLE public.docker_t12_ok (id int PRIMARY KEY);\nINSERT INTO public.docker_t12_ok VALUES (12);\n",
        "utf8",
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12c: clean migration");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12c = gitIn(authorRepo, "rev-parse", "HEAD");

      const origBackupScript = readFileSync(join(monitorCodeDir, "scripts", "lesson-monitor", "standby", "db_backup.py"), "utf8");
      writeFileSync(
        join(monitorCodeDir, "scripts", "lesson-monitor", "standby", "db_backup.py"),
        "import sys\nsys.stderr.write('SECRET-LOOKING-TEXT from hourly backup\\n')\nsys.exit(9)\n",
        "utf8",
      );
      try {
        const res2c = await runNodeAsync([deployOwnServerScript, "--target", c12c], baseEnv, authorRepo);
        expect(res2c.code).toBe(1);
        expect(res2c.combined).not.toContain("SECRET-LOOKING-TEXT");
        const st2c = spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim();
        expect(st2c).not.toContain("SECRET-LOOKING-TEXT");
        expect(statSync(deployLogPath).mode & 0o777).toBe(0o600);
        expect(readFileSync(deployLogPath, "utf8")).toContain("SECRET-LOOKING-TEXT");
      } finally {
        writeFileSync(join(monitorCodeDir, "scripts", "lesson-monitor", "standby", "db_backup.py"), origBackupScript, "utf8");
      }

      // 3(a): Migration file with non-UTF-8 byte (\xff) -> exit 1, no "Traceback", status failed, old live-commit
      writeFileSync(
        join(authorRepo, "supabase", "migrations", "20270102120300_non_utf8.sql"),
        Buffer.from([0x2d, 0x2d, 0x20, 0xff, 0x0a, 0x53, 0x45, 0x4c, 0x45, 0x43, 0x54, 0x20, 0x31, 0x3b, 0x0a]),
      );
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12d: non-utf8 migration");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12d = gitIn(authorRepo, "rev-parse", "HEAD");

      const res3a = await runNodeAsync([deployOwnServerScript, "--target", c12d], baseEnv, authorRepo);
      expect(res3a.code).toBe(1);
      expect(res3a.combined).not.toContain("Traceback");
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(prevLive);
      const st3a = JSON.parse(spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim());
      expect(st3a.state).toBe("idle");
      expect(st3a.last_result).toBe("failed");

      // 3(b): Record with state="deploying" and no lock held -> status reports state="interrupted"
      writeFileSync(
        join(optDir, "deploy-status.json"),
        JSON.stringify({ state: "deploying", live_commit: prevLive, last_attempt_commit: c12d, last_result: "in_progress" }),
        "utf8",
      );
      const st3b = JSON.parse(spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim());
      expect(st3b.state).toBe("interrupted");

      // 3(c): After interrupted record, removing the bad non-UTF-8 file and deploying next commit succeeds cleanly
      rmSync(join(authorRepo, "supabase", "migrations", "20270102120300_non_utf8.sql"), { force: true });
      gitIn(authorRepo, "add", "-A");
      gitIn(authorRepo, "commit", "-qm", "c12e: clean deploy after interrupted state");
      gitIn(authorRepo, "push", "-q", "origin", "main");
      const c12e = gitIn(authorRepo, "rev-parse", "HEAD");

      const res3c = await runNodeAsync([deployOwnServerScript, "--target", c12e], baseEnv, authorRepo);
      expect(res3c.code).toBe(0);
      expect(readFileSync(join(optDir, "live-commit"), "utf8").trim()).toBe(c12e);
      const st3c = JSON.parse(spawnSync(PYTHON, [installedGate, "--", "status"], { encoding: "utf8", env: baseEnv }).stdout.trim());
      expect(st3c.state).toBe("idle");
      expect(st3c.last_result).toBe("ok");
      expect(dockerExecSql("SELECT id FROM public.docker_t12_ok;")).toBe("12");
    },
    90_000,
  );
});
