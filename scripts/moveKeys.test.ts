import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain JS module
import { connect, failed, GITHUB_KEYS, laptopKeys, makeBws, store, supabaseKeys } from "./keys/move-keys.mjs";

const yml = readFileSync(join(import.meta.dir, "..", ".github", "workflows", "move-keys.yml"), "utf8");

/** A vault in memory that answers like bws. */
function fakeVault(start: { key: string; value: string; project: string }[] = [], breakOn = "") {
  const secrets = [...start];
  const calls: string[][] = [];
  const bws = async (_doing: string, args: string[]) => {
    calls.push(args);
    if (args[0] === "project") return [{ id: "A", name: "hec-app" }, { id: "D", name: "hec-deploy" }];
    if (args[1] === "list") return secrets.filter((s) => s.project === args[2]);
    const [key, value, project] = args.slice(args.indexOf("--") + 1);
    if (key === breakOn) throw new Error(`failed: bws secret create ${key} ${value}`);
    secrets.push({ key, value, project });
    return {};
  };
  return { secrets, calls, bws, vault: { bws, id: { "hec-app": "A", "hec-deploy": "D" } } };
}

test("a key is saved once, read back, and never overwritten", async () => {
  const f = fakeVault([{ key: "SAME", value: "s", project: "D" }, { key: "OTHER", value: "old", project: "D" }]);
  const rows = await store(f.vault, [
    { project: "hec-app", name: "NEW", value: '-{"a":"b c"}\nline' },
    { project: "hec-deploy", name: "SAME", value: "s" },
    { project: "hec-deploy", name: "OTHER", value: "new" },
    { project: "hec-deploy", name: "NONE", value: "" },
  ]);
  expect(rows.map((r: { state: string }) => r.state)).toEqual(["moved", "already there", "different value there, left alone", "not found"]);
  expect(f.secrets.find((s) => s.key === "NEW")).toEqual({ key: "NEW", value: '-{"a":"b c"}\nline', project: "A" });
  expect(f.secrets.find((s) => s.key === "OTHER")?.value).toBe("old");
  expect(failed(rows).length).toBe(1);
});

test("the result never holds a value, also when saving fails", async () => {
  const f = fakeVault([], "BAD");
  const rows = await store(f.vault, [{ project: "hec-app", name: "BAD", value: "topsecret" }, { project: "hec-app", name: "OK", value: "alsosecret" }]);
  expect(rows[0].state).toBe("could not save");
  expect(rows[1].state).toBe("moved");
  expect(JSON.stringify(rows)).not.toContain("secret");
});

test("a bws failure says what was being done, not the command line", async () => {
  const run = (_b: string, a: string[], _o: unknown, cb: (e: Error, out: string) => void) => cb(new Error(`Command failed: bws ${a.join(" ")}`), "");
  const err = await makeBws({ server: "x", run })("saving K", ["secret", "create", "--", "K", "topsecret", "P"]).catch((e: Error) => e);
  expect(String(err)).toContain("saving K");
  expect(String(err)).not.toContain("topsecret");
});

test("finds the account on the EU server too, and wants both projects", async () => {
  const f = fakeVault();
  const ok = await connect({ bwsFor: (s: string) => (s.endsWith(".eu") ? f.bws : async () => { throw new Error("no"); }) });
  expect(ok.id).toEqual({ "hec-app": "A", "hec-deploy": "D" });
  await expect(connect({ bwsFor: () => async () => [{ id: "A", name: "hec-app" }] })).rejects.toThrow("hec-deploy");
});

test("the workflow passes every repository secret the other workflows use, and only runs by hand on main", () => {
  for (const k of GITHUB_KEYS) expect(yml).toContain(`${k}: \${{ secrets.${k} }}`);
  expect(yml).toMatch(/^on:\n {2}workflow_dispatch:\n\n/m);
  expect(yml).toContain("if: github.ref == 'refs/heads/main'");
});

test("reads the old project's keys, masks them, and only asks (GET)", async () => {
  const masked: string[] = [];
  const get = async (url: string, o: { method?: string }) => {
    expect(o.method).toBeUndefined();
    return { ok: true, json: async () => (url.endsWith("postgrest") ? { jwt_secret: "j" } : [{ name: "anon", api_key: "a" }, { name: "service_role", api_key: "s" }]) };
  };
  const keys = await supabaseKeys("t", { get, mask: (v: string) => masked.push(v) });
  expect(keys.map((k: { value: string }) => k.value)).toEqual(["j", "a", "s"]);
  expect(masked).toEqual(["j", "a", "s"]);
});

test("laptop files: read without the byte mark, a missing one is not an error", () => {
  const home = mkdtempSync(join(tmpdir(), "keys-"));
  mkdirSync(join(home, ".hec-files"));
  writeFileSync(join(home, ".hec-files", "server-key.txt"), "\uFEFFabc\r\n");
  const keys = laptopKeys({ home });
  expect(keys[0]).toEqual({ project: "hec-app", name: "HEC_FILES_SERVER_KEY", value: "abc" });
  expect(keys[1].value).toBeFalsy();
});
