// The code fingerprint (scripts/code-hash.mjs; Admin > Fix it, 8 Dec 2026): the website's build makes it for the lesson
// server and the Worker from the repo; the server (checkin.py code_hash) and the Worker's deploy (deploy.mjs) make it
// from what they run. Fix it compares them, so the two sides must agree exactly.
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
// @ts-expect-error plain JS module without types
import { PARTS, fingerprint, lf, partFiles, partHash } from "./code-hash.mjs";

const repo = join(import.meta.dir, "..");
const b = (s: string) => Buffer.from(s, "utf8");

describe("fingerprint", () => {
  test("12 hex characters; the order files come in does not matter", () => {
    const a = fingerprint([{ path: "a/x.py", bytes: b("1\n") }, { path: "a/y.py", bytes: b("2\n") }]);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(fingerprint([{ path: "a/y.py", bytes: b("2\n") }, { path: "a/x.py", bytes: b("1\n") }])).toBe(a);
  });
  test("a Windows copy (CRLF) is the same code; a lone CR is not changed", () => {
    expect(fingerprint([{ path: "x.py", bytes: b("a\r\nb\r\n") }])).toBe(fingerprint([{ path: "x.py", bytes: b("a\nb\n") }]));
    expect(lf(b("a\rb")).toString()).toBe("a\rb");
    expect(lf(b("a\r\n\r\nb\r")).toString()).toBe("a\n\nb\r");
  });
  test("any change to a file, its name, or one more file changes it", () => {
    const base = fingerprint([{ path: "x.py", bytes: b("a\n") }]);
    expect(fingerprint([{ path: "x.py", bytes: b("b\n") }])).not.toBe(base);
    expect(fingerprint([{ path: "y.py", bytes: b("a\n") }])).not.toBe(base);
    expect(fingerprint([{ path: "x.py", bytes: b("a\n") }, { path: "z.py", bytes: b("") }])).not.toBe(base);
  });
});

describe("which files make each part", () => {
  test("server: what push_to_vm sends, less tests, notes, caches, hidden folders and the version stamp", () => {
    const keep = PARTS.server.keep;
    expect(keep("scripts/lesson-monitor/nightly.py")).toBe(true);
    expect(keep("scripts/lesson-monitor/server/setup_oracle_vm.sh")).toBe(true);
    expect(keep("scripts/lesson-monitor/.gitignore")).toBe(true);
    expect(keep("scripts/lesson-eval/common.py")).toBe(true);
    expect(keep("scripts/lesson-monitor/tests/test_checkin.py")).toBe(false);
    expect(keep("scripts/lesson-monitor/README.md")).toBe(false);
    expect(keep("scripts/lesson-monitor/__pycache__/checkin.cpython-312.pyc")).toBe(false);
    expect(keep("scripts/lesson-monitor/.pytest_cache/v/cache/nodeids")).toBe(false);
    expect(keep("scripts/lesson-monitor/CODE_VERSION")).toBe(false);
    const files = partFiles(repo, "server");
    expect(files).toContain("scripts/lesson-monitor/checkin.py");
    expect(files).toContain("scripts/lesson-eval/common.py");
    expect(files.some((f: string) => f.includes("/tests/"))).toBe(false);
  });
  test("worker: its source and wrangler.toml", () => {
    const files = partFiles(repo, "worker");
    expect(files).toContain("hec-files/worker/src/index.ts");
    expect(files).toContain("hec-files/worker/wrangler.toml");
    expect(files).not.toContain("hec-files/worker/package.json");
    expect(partHash(repo, "worker")).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe("the lesson server makes the same fingerprint (checkin.py code_hash)", () => {
  test("from a copy laid out as on the VM: CRLF files, a filled-in stamp, caches and tests beside the code", () => {
    const vm = mkdtempSync(join(tmpdir(), "hec-vm-code-"));
    for (const rel of [...partFiles(repo, "server"), "scripts/lesson-monitor/tests/test_checkin.py"]) {
      const to = join(vm, rel);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, readFileSync(join(repo, rel), "utf8").replace(/\r?\n/g, "\r\n"));
    }
    writeFileSync(join(vm, "scripts/lesson-monitor/CODE_VERSION"), "0123456789abcdef0123456789abcdef01234567 2026-12-08T02:00:00+07:00\n");
    mkdirSync(join(vm, "scripts/lesson-monitor/__pycache__"), { recursive: true });
    writeFileSync(join(vm, "scripts/lesson-monitor/__pycache__/checkin.cpython-312.pyc"), "x");
    mkdirSync(join(vm, "scripts/lesson-monitor/.pytest_cache/v"), { recursive: true });
    writeFileSync(join(vm, "scripts/lesson-monitor/.pytest_cache/v/x"), "y");
    writeFileSync(join(vm, "scripts/lesson-monitor/NOTES.md"), "notes");
    const py = spawnSync("python3", ["-I", "-c",
      "import sys; sys.path.insert(0, sys.argv[1]); import checkin; from pathlib import Path; print(checkin.code_hash(Path(sys.argv[2])))",
      join(repo, "scripts", "lesson-monitor"), join(vm, "scripts", "lesson-monitor")], { encoding: "utf8" });
    expect(py.stderr).toBe("");
    expect(py.stdout.trim()).toBe(partHash(repo, "server"));
  });
});
