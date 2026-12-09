// Owner, 9 Dec 2026 (Mars): "i only have 5 mics not 8", and the seating chart set during the daily reading must not
// be asked for again at the Lark upload. Pure rules of src/lib/micMap.ts, plus where the board is shown.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transform } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}`);
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");

const tmp = join(mkdtempSync(join(tmpdir(), "micfive-")), "micMap.mjs");
writeFileSync(tmp, (await transform(read("src/lib/micMap.ts"), { loader: "ts" })).code);
const M = await import(pathToFileURL(tmp).href);
eq("the teacher picks from 5 mics", M.shownMics(), [1, 2, 3, 4, 5]);
eq("a higher mic already in use still shows", M.shownMics([2, 7, null, 7]), [1, 2, 3, 4, 5, 7]);
ok("mics 6-8 stay valid in the data", M.isMic(8) && !M.isMic(9));

const board = read("src/components/recorder/MicMapBoard.tsx");
ok("the board shows 5 mics, not the full list", !/\bMICS\.map/.test(board) && /shownMics\(/.test(board));
ok("taps not yet confirmed are kept on this device for the lesson", /hec-mic-draft:/.test(board) && /readDraft\(sessionId\)/.test(board));
ok("confirming with no mic tapped says so instead of doing nothing", /Tap a mic for at least one child first/.test(board));
ok("a save says it was saved", /saved for this lesson/.test(board));
const vrc = read("src/pages/VoiceRollCall.tsx");
ok("the daily reading page has the seating chart", /<MicMapBoard sessionId=\{sessionId\}/.test(vrc));
for (const f of ["src/components/recorder/LarkImport.tsx", "src/components/recorder/LarkAutoImport.tsx", "src/components/recorder/DesktopLarkAutopilot.tsx"]) {
  ok(`${f.split("/").pop()}: number pickers offer 1-5`, !/\[1, 2, 3, 4, 5, 6, 7, 8\]\.map\(\(n\) => (<option|\()/.test(read(f)));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
