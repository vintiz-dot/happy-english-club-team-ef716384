// The automatic deploy of edge functions (.github/workflows/deploy.yml, 8 Dec 2026): which functions a change
// touches (scripts/ci/function-deploys.mjs), which commit the last deploy that worked was from
// (scripts/ci/deploy-base.mjs), and the deploy loop itself (scripts/ci/deploy-functions.sh) with a fake Supabase CLI
// and a fake functions address.
import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
// @ts-expect-error plain JS module without types
import { affected, emptyEntry, filesOf, functionNames, functionSettings, importsOf, onlyNames } from "./ci/function-deploys.mjs";
// @ts-expect-error plain JS module without types
import { FUNCTIONS_JOB, PLAN_STEP, didFunctionsRun, pickBase, runCommit } from "./ci/deploy-base.mjs";

const repoRoot = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const t of temps) rmSync(t, { recursive: true, force: true }); });

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "hec-fn-deploys-"));
  temps.push(root);
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  }
  return root;
}

const FILES = {
  "supabase/functions/_lib/cors.ts": "export const cors = {};\n",
  "supabase/functions/_lib/ai.ts": 'import { cors } from "./cors.ts";\nexport const ai = cors;\n',
  "supabase/functions/_lib/unused.ts": "export const x = 1;\n",
  "supabase/functions/alpha/index.ts": 'import { ai } from "../_lib/ai.ts";\nimport x from "npm:zod";\nconst y = await import("./later.ts");\n',
  "supabase/functions/alpha/later.ts": "export default 1;\n",
  "supabase/functions/beta/index.ts": 'import { cors } from "../_lib/cors.ts";\n',
  "supabase/functions/gamma/index.ts": "// only a comment\n/* and this */\n",
  "supabase/functions/delta/README.md": "no index here\n",
  "supabase/config.toml": 'project_id = "x"\n\n[functions.alpha]\nverify_jwt = true\n\n[functions.beta]\nverify_jwt = false\n',
};

describe("function-deploys.mjs", () => {
  const root = tree(FILES);

  test("function folders are those with an index.ts, without _lib", () => {
    expect(functionNames(root)).toEqual(["alpha", "beta", "gamma"]);
  });

  test("relative imports only, as repo paths, static and dynamic", () => {
    expect(importsOf(root, "supabase/functions/alpha/index.ts")).toEqual([
      "supabase/functions/_lib/ai.ts",
      "supabase/functions/alpha/later.ts",
    ]);
  });

  test("a function is its folder plus every relative import, followed to the end", () => {
    expect(filesOf(root, "alpha")).toEqual([
      "supabase/functions/_lib/ai.ts",
      "supabase/functions/_lib/cors.ts",
      "supabase/functions/alpha/index.ts",
      "supabase/functions/alpha/later.ts",
    ]);
    expect(filesOf(root, "beta")).toEqual(["supabase/functions/_lib/cors.ts", "supabase/functions/beta/index.ts"]);
  });

  test("a change to a shared file deploys every function that imports it, directly or not", () => {
    expect(affected(root, ["supabase/functions/_lib/cors.ts"]).map((r: { name: string }) => r.name)).toEqual(["alpha", "beta"]);
    expect(affected(root, ["supabase/functions/_lib/ai.ts"]).map((r: { name: string }) => r.name)).toEqual(["alpha"]);
    expect(affected(root, ["supabase/functions/_lib/unused.ts", "src/App.tsx"])).toEqual([]);
  });

  test("a changed verify_jwt deploys that function only", () => {
    const before = readFileSync(join(root, "supabase/config.toml"), "utf8");
    const after = before.replace("[functions.beta]\nverify_jwt = false", "[functions.beta]\nverify_jwt = true");
    expect(affected(root, ["supabase/config.toml"], { configBefore: before, configAfter: after })).toEqual([
      { name: "beta", files: [], settings: true },
    ]);
    expect(affected(root, ["supabase/config.toml"], { configBefore: before, configAfter: `${before}\n# a comment\n` })).toEqual([]);
  });

  test("settings blocks by name, comments and blank lines left out", () => {
    const s = functionSettings('[functions."quoted-name"]\n# x\nverify_jwt = false\n\n[db]\nport = 1\n[functions.b]\n');
    expect([...s.entries()]).toEqual([["quoted-name", "verify_jwt = false\n"], ["b", ""]]);
  });

  test("an index.ts with no code is empty (never deployed)", () => {
    expect(emptyEntry(root, "gamma")).toBe(true);
    expect(emptyEntry(root, "alpha")).toBe(false);
    expect(emptyEntry(root, "nope")).toBe(true);
  });

  test("names typed for a manual run: only real function folders, once each", () => {
    expect(onlyNames(root, " alpha, beta alpha ../x Beta $(rm) ")).toEqual({ names: ["alpha", "beta"], unknown: ["../x", "Beta", "$(rm)"] });
    expect(onlyNames(root, "")).toEqual({ names: [], unknown: [] });
  });

  test("the real repo: every function's imports resolve inside supabase/functions", () => {
    for (const n of functionNames(repoRoot)) {
      for (const f of filesOf(repoRoot, n)) expect(f.startsWith("supabase/functions/")).toBe(true);
    }
  });

  test("the CLI: names on stdout, an empty function refused with exit 3", () => {
    const run = (args: string[]) => {
      try {
        return { out: execFileSync("node", [join(repoRoot, "scripts/ci/function-deploys.mjs"), ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GITHUB_ACTIONS: "" } }), code: 0 };
      } catch (e) {
        const err = e as { stdout: string; status: number };
        return { out: err.stdout, code: err.status };
      }
    };
    expect(run(["--only", "beta alpha"])).toEqual({ out: "beta\nalpha\n", code: 0 });
    expect(run(["--only", "gamma beta"])).toEqual({ out: "beta\n", code: 3 });
    expect(run(["--only", "zzz"]).code).toBe(2);
  });
});

describe("deploy-base.mjs", () => {
  const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

  test("the commit is read from the run's name, else its head", () => {
    expect(runCommit({ display_title: `Deploy ${A}`, head_sha: B })).toBe(A);
    expect(runCommit({ display_title: "Merge pull request #1", head_sha: B })).toBe(B);
    expect(runCommit({ display_title: "x" })).toBe(null);
  });

  test("the newest run whose Edge functions job succeeded, never this run", async () => {
    const runs = [
      { id: 9, display_title: `Deploy ${C}` },
      { id: 8, display_title: `Deploy ${B}` },
      { id: 7, display_title: `Deploy ${A}` },
    ];
    const jobs: Record<number, { name: string; conclusion: string }[]> = {
      9: [{ name: "Edge functions", conclusion: "success" }],
      8: [{ name: "File service", conclusion: "success" }, { name: "Edge functions", conclusion: "failure" }],
      7: [{ name: "File service", conclusion: "failure" }, { name: "Edge functions", conclusion: "success" }],
    };
    const of = async (r: { id: number }) => jobs[r.id];
    expect(await pickBase(runs, of, 9)).toEqual({ sha: A, run: 7 });
    expect(await pickBase(runs, of, 1)).toEqual({ sha: C, run: 9 });
    // A run that skipped the job (not main's newest) is not a deploy.
    expect(await pickBase([{ id: 5, display_title: `Deploy ${A}` }], async () => [{ name: "Edge functions", conclusion: "skipped" }], 1)).toBe(null);
  });

  test("a superseded run whose job concluded success with PLAN_STEP skipped is ignored so its changes are never dropped", async () => {
    const runs = [
      { id: 12, display_title: `Deploy ${C}` },
      { id: 11, display_title: `Deploy ${B}` },
      { id: 10, display_title: `Deploy ${A}` },
    ];
    const jobs: Record<number, { name: string; conclusion: string; steps?: { name: string; conclusion: string }[] }[]> = {
      11: [{ name: "Edge functions", conclusion: "success", steps: [{ name: "Still main's newest commit?", conclusion: "success" }, { name: PLAN_STEP, conclusion: "skipped" }] }],
      10: [{ name: "Edge functions", conclusion: "success", steps: [{ name: "Still main's newest commit?", conclusion: "success" }, { name: PLAN_STEP, conclusion: "success" }] }],
    };
    expect(didFunctionsRun(jobs[11][0])).toBe(false);
    expect(didFunctionsRun(jobs[10][0])).toBe(true);
    expect(didFunctionsRun({ name: "Edge functions", conclusion: "success", steps: [] })).toBe(false);
    expect(await pickBase(runs, async (r) => jobs[r.id], 12)).toEqual({ sha: A, run: 10 });
  });
});

describe("deploy-functions.sh", () => {
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();

  async function run(names: string[], opts: { failDeploy?: string[]; bootFail?: string[]; healOnPutBack?: boolean } = {}) {
    const root = tree({
      "supabase/functions/good/index.ts": "export {} // v1\n",
      "supabase/functions/broken/index.ts": "export {} // v1\n",
      "supabase/functions/refused/index.ts": "export {} // v1\n",
      "supabase/functions/empty/index.ts": "",
    });
    git(root, "init", "-q");
    git(root, "add", "-A");
    git(root, "commit", "-qm", "base");
    const base = git(root, "rev-parse", "HEAD");
    writeFileSync(join(root, "supabase/functions/broken/index.ts"), "export {} // v2\n");
    git(root, "commit", "-qam", "change");

    const log = join(root, "cli.log");
    const fake = join(root, "fake-supabase.sh");
    // Logs "<name> <version in the folder it ran from>"; refuses the names in FAIL_DEPLOY.
    writeFileSync(fake, `#!/usr/bin/env bash
n="$3"
v=$(grep -o 'v[0-9]' "supabase/functions/$n/index.ts")
echo "$* | $v" >> "${log}"
case " $FAIL_DEPLOY " in *" $n "*) exit 1;; esac
exit 0
`);
    chmodSync(fake, 0o755);
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        const n = new URL(req.url).pathname.split("/").pop() ?? "";
        const lastDeploy = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter((l) => l.includes(` ${n} `)).pop() ?? "" : "";
        const healed = opts.healOnPutBack && lastDeploy.endsWith("| v1");
        if ((opts.bootFail ?? []).includes(n) && !healed) return new Response('{"code":"BOOT_ERROR"}', { status: 503 });
        return new Response("ok", { status: 200 });
      },
    });
    const list = join(root, "names.txt");
    writeFileSync(list, names.join("\n") + "\n");
    const summary = join(root, "summary.md");
    const proc = Bun.spawn(["bash", join(repoRoot, "scripts/ci/deploy-functions.sh"), list], {
      cwd: root, stdout: "pipe", stderr: "pipe",
      env: {
        ...process.env, HEC_SUPABASE: fake, HEC_FUNCTIONS_URL: `http://127.0.0.1:${server.port}/functions/v1`, HEC_BOOT_WAIT: "0",
        SUPABASE_PROJECT_REF: "testref", BASE: base, FAIL_DEPLOY: (opts.failDeploy ?? []).join(" "), GITHUB_STEP_SUMMARY: summary,
      },
    });
    const code = await proc.exited;
    const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
    server.stop(true);
    const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
    return { code, out, calls, summary: existsSync(summary) ? readFileSync(summary, "utf8") : "" };
  }

  test("deploys each named function with the project and the API bundler, and checks it starts", async () => {
    const r = await run(["good", "broken"]);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([
      "functions deploy good --project-ref testref --use-api --yes | v1",
      "functions deploy broken --project-ref testref --use-api --yes | v2",
    ]);
    expect(r.out).toContain("good starts (HTTP 200).");
    expect(r.summary).toContain("Deployed and started: good broken");
  });

  test("a refused deploy is named, the others still go, and the run fails", async () => {
    const r = await run(["refused", "good"], { failDeploy: ["refused"] });
    expect(r.code).toBe(1);
    expect(r.out).toContain("::error title=Edge function deploy failed::refused: Supabase refused the deploy");
    expect(r.calls.map((c) => c.split(" ")[2])).toEqual(["refused", "good"]);
  });

  test("a function that does not start is put back to the last deployed code", async () => {
    const r = await run(["broken"], { bootFail: ["broken"], healOnPutBack: true });
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([
      "functions deploy broken --project-ref testref --use-api --yes | v2",
      "functions deploy broken --project-ref testref --use-api --yes | v1",
    ]);
    expect(r.out).toContain("::error title=Edge function put back::broken was deployed from main but did not start, so it was put back");
  });

  test("one that cannot be put back says so", async () => {
    const r = await run(["broken"], { bootFail: ["broken"] });
    expect(r.code).toBe(1);
    expect(r.out).toContain("::error title=Edge function does not start::broken");
  });

  test("an empty function or a name that is not a folder is never deployed", async () => {
    const r = await run(["empty", "../etc", "good"]);
    expect(r.code).toBe(1);
    expect(r.calls).toEqual(["functions deploy good --project-ref testref --use-api --yes | v1"]);
    expect(r.out).toContain("empty is not a function folder with code");
  });
});

describe("main-newest.sh", () => {
  async function ask(target: string, main: string) {
    const dir = tree({ "bin/gh": `#!/usr/bin/env bash\necho "${main}"\n` });
    chmodSync(join(dir, "bin/gh"), 0o755);
    const proc = Bun.spawn(["bash", join(repoRoot, "scripts/ci/main-newest.sh")], {
      stdout: "pipe", stderr: "pipe", env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, TARGET: target, GITHUB_REPOSITORY: "o/r", GH_TOKEN: "x" },
    });
    await proc.exited;
    return { out: (await new Response(proc.stdout).text()).trim(), err: await new Response(proc.stderr).text() };
  }
  test("deploys only main's newest commit; an older one is left to the newer run", async () => {
    const A = "a".repeat(40), B = "b".repeat(40);
    expect((await ask(A, A)).out).toBe("go=yes");
    const older = await ask(A, B);
    expect(older.out).toBe("go=no");
    expect(older.err).toContain("::notice title=Not deployed::aaaaaaa is no longer main's newest (main is bbbbbbb)");
  });
});

describe("deploy.yml", () => {
  const yml = readFileSync(join(repoRoot, ".github/workflows/deploy.yml"), "utf8");
  test("the job names and the run name the page and deploy-base.mjs read", () => {
    expect(yml).toContain(`name: ${FUNCTIONS_JOB}\n`);
    expect(yml).toContain(`name: ${PLAN_STEP}\n`);
    expect(yml).toContain("name: File service\n");
    expect(yml).toContain("run-name: Deploy ${{ github.event.workflow_run.head_sha || github.sha }}");
  });
  test("starts after main's checks pass, never for pull requests, one run at a time", () => {
    expect(yml).toContain("workflows: [website]");
    expect(yml).toContain("github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push'");
    expect(yml).not.toMatch(/^\s*pull_request/m);
    expect(yml).toContain("cancel-in-progress: false");
  });
  test("every script it runs is in the repo", () => {
    for (const m of yml.matchAll(/(scripts\/ci\/[\w.-]+)/g)) expect(existsSync(join(repoRoot, m[1]))).toBe(true);
  });
  test("database updates go only through apply-migrations.mjs, before the functions; never supabase db push", () => {
    expect(yml).not.toMatch(/supabase (db|migration)/);
    expect(yml).toContain("name: Database updates\n");
    expect(yml).toContain('node scripts/ci/apply-migrations.mjs --already-in "$ALREADY_IN"');
    expect(yml).toMatch(/name: Edge functions\n(?:\s*#.*\n)*\s*needs: database\n/);
  });
});
