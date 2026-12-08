// `npm run deploy` in hec-files/worker (hec-files/worker/deploy.mjs, 8 Dec 2026): wrangler deploy, tagged with the
// fingerprint of the Worker's files and the commit, so the Worker's /healthz can say them and Admin > Fix it can
// compare the fingerprint with the one main's build carries (scripts/code-hash.mjs).
// A fake wrangler (HEC_WRANGLER) prints the arguments it was given.
import { describe, expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
// @ts-expect-error plain JS module without types
import { partHash } from "./code-hash.mjs";

const repo = join(import.meta.dir, "..");
const fakeDir = mkdtempSync(join(tmpdir(), "hec-fake-wrangler-"));
const fake = join(fakeDir, "wrangler.js");
writeFileSync(fake, "console.log('ARGS ' + JSON.stringify(process.argv.slice(2)));\nprocess.exit(Number(process.env.FAKE_EXIT || 0));\n");

function deploy(script: string, args: string[] = [], exit = 0) {
  const r = spawnSync(process.execPath.includes("bun") ? "node" : process.execPath, [script, ...args], {
    encoding: "utf8", env: { ...process.env, HEC_WRANGLER: fake, FAKE_EXIT: String(exit) },
  });
  const line = (r.stdout || "").split("\n").find((l) => l.startsWith("ARGS ")) ?? "ARGS null";
  return { status: r.status, out: r.stdout, args: JSON.parse(line.slice(5)) as string[] | null };
}

describe("hec-files deploy.mjs", () => {
  test("in the repo: deploy, tagged <fingerprint of the folder's Worker files>-<commit>", () => {
    const r = deploy(join(repo, "hec-files", "worker", "deploy.mjs"), ["--dry-run"]);
    expect(r.status).toBe(0);
    expect(r.args?.[0]).toBe("deploy");
    expect(r.args?.[1]).toBe("--tag");
    expect(r.args?.[2]).toMatch(/^[0-9a-f]{12}-[0-9a-f]{7}$/);
    expect(r.args?.[2].slice(0, 12)).toBe(partHash(repo, "worker", { useGit: false }));
    expect(r.args?.[2].length).toBeLessThanOrEqual(25);
    expect(r.args?.slice(3)).toEqual(["--dry-run"]);
    expect(r.out).toContain("Deploying the file service: code ");
  });

  test("outside a git checkout: deploys untagged, as before", () => {
    const dir = mkdtempSync(join(tmpdir(), "hec-no-git-"));
    copyFileSync(join(repo, "hec-files", "worker", "deploy.mjs"), join(dir, "deploy.mjs"));
    const r = deploy(join(dir, "deploy.mjs"));
    expect(r.status).toBe(0);
    expect(r.args).toEqual(["deploy"]);
    expect(r.out).toContain("without a version tag");
  });

  test("a failed wrangler fails the command", () => {
    expect(deploy(join(repo, "hec-files", "worker", "deploy.mjs"), [], 3).status).toBe(3);
  });
});
