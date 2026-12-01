// The family shell's remembered child (src/lib/rememberedChild.ts; R11-FAMILY Major 1). Bundled with esbuild, run in node.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const src = (p) => readFileSync(resolve(repo, p), "utf8");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};
const out = await build({ entryPoints: [resolve(repo, "src/lib/rememberedChild.ts")], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent" });
const f = join(tmpdir(), `remembered-child-${process.pid}.mjs`);
writeFileSync(f, out.outputFiles[0].text);
const { keepRememberedChild } = await import(pathToFileURL(f).href);

const A = { id: "a" }, B = { id: "b" };
ok("nothing remembered: nothing", keepRememberedChild(undefined, { students: [A], complete: true }) === undefined);
ok("a child still studying is kept", keepRememberedChild("a", { students: [A, B], complete: true }) === "a");
ok("a child the complete list no longer holds is forgotten", keepRememberedChild("c", { students: [A, B], complete: true }) === undefined);
ok("every child has left (a complete, EMPTY list): forgotten (the bug)", keepRememberedChild("a", { students: [], complete: true }) === undefined);
ok("a failed read keeps it (proves nothing)", keepRememberedChild("a", { students: [], complete: false }) === "a");
ok("a missing list keeps it", keepRememberedChild("a", { students: null, complete: true }) === "a");
ok("a partial list without the child keeps it", keepRememberedChild("a", { students: [B], complete: false }) === "a");

const picker = src("src/components/ProfilePicker.tsx");
ok("ProfilePicker reads the answer with its completeness", /loadMyStudentsAnswer\(queryClient, user\.id\)/.test(picker));
ok("ProfilePicker clears through the rule, also when the list is empty", /keepRememberedChild\(studentId, answer\) === undefined/.test(picker) && !/studentData\.length > 0\) \{\s*\/\/ Check if current studentId is valid/.test(picker));

console.log(`\nremembered-child: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
