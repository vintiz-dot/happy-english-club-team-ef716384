// Suggested mic board (src/lib/micBoardSuggest.ts): only THIS lesson's voices (owner, 5 Dec 2026: children never
// sit in the same place two lessons running, so nothing from an earlier lesson). Pure; no database.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const here = dirname(fileURLToPath(import.meta.url));
const srcTs = readFileSync(resolve(here, "..", "..", "src/lib/micBoardSuggest.ts"), "utf8");
const tmp = join(mkdtempSync(join(tmpdir(), "micboard-suggest-")), "micBoardSuggest.mjs");
writeFileSync(tmp, (await transform(srcTs, { loader: "ts" })).code);
const S = await import(pathToFileURL(tmp).href);
ok("micBoardSuggest imports nothing", !/^\s*import\s/m.test(srcTs));
const pick = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [v.mic, v.source, v.guess]]));

eq("mic numbers from the report's track names", [S.micNumber("mic3"), S.micNumber(2), S.micNumber("room"), S.micNumber("mic5"), S.micNumber(null)], [3, 2, null, null, null]);
eq("no report yet (in class): nobody suggested", pick(S.suggestBoard(["a", "b"], null)), { a: [null, null, false], b: [null, null, false] });
ok("takes no earlier lessons at all", S.suggestBoard.length === 2);
const r = S.suggestBoard(["a", "b", "c"], [
  { suggested: "a", mic: "mic3", seconds: 40, share: 0.8, board_mic: null, from_s: 10 },
  { suggested: "a", mic: "mic4", seconds: 5, share: 0.1, board_mic: null, from_s: 10 },
  { suggested: "b", mic: "mic1", seconds: 12, board_mic: null },
]);
eq("this lesson's voices: strongest mic per child, each a guess; a child not heard gets none", pick(r), { a: [3, "voice", true], b: [1, "voice", true], c: [null, null, false] });
eq("the guess says why", r.a.why, "Voice heard mostly at mic 3 in this lesson");
eq("junk hints are ignored", pick(S.suggestBoard(["a"], [null, 3, { suggested: "a", mic: "room", seconds: 9 }, { suggested: "a", mic: "mic2" }])), { a: [null, null, false] });
eq("hints that are not a list are ignored", pick(S.suggestBoard(["a"], { a: 1 })), { a: [null, null, false] });
eq("summary counts", S.suggestionSummary(r), { guesses: 2, none: 1 });
eq("MAX_PER_MIC is 2", S.MAX_PER_MIC, 2);

const capped = S.suggestBoard(["a", "b", "c", "d"], [
  { suggested: "c", mic: "mic2", seconds: 10 },
  { suggested: "a", mic: "mic2", seconds: 50 },
  { suggested: "d", mic: "mic2", seconds: 5 },
  { suggested: "b", mic: "mic2", seconds: 30 },
  { suggested: "z-absent", mic: "mic2", seconds: 99 },
]);
eq("at most 2 strongest candidates placed per mic; absent child does not consume a slot; extras left unseated",
  pick(capped),
  { a: [2, "voice", true], b: [2, "voice", true], c: [null, null, false], d: [null, null, false] });
eq("capped summary counts", S.suggestionSummary(capped), { guesses: 2, none: 2 });

const tied = S.suggestBoard(["first", "second", "third"], [
  { suggested: "third", mic: "mic1", seconds: 20 },
  { suggested: "second", mic: "mic1", seconds: 20 },
  { suggested: "first", mic: "mic1", seconds: 20 },
]);
eq("ties break deterministically by childIds order within the 2-child cap",
  pick(tied),
  { first: [1, "voice", true], second: [1, "voice", true], third: [null, null, false] });

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
