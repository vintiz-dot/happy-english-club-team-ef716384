// Suggested mic board (src/lib/micBoardSuggest.ts): last lesson's seats, corrected by where the engine heard
// each child's voice, else an earlier lesson's seat. Guesses are marked. Pure; no database.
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

const row = (id, mic, at = "2026-12-02T10:00:00Z") => ({ student_id: id, mic, at });
const dec2 = { sessionId: "L2", date: "2026-12-02", rows: [row("a", 1), row("b", 2), row("c", 3)] };
const nov28 = { sessionId: "L1", date: "2026-11-28", rows: [row("a", 4, "2026-11-28T10:00:00Z"), row("d", 4, "2026-11-28T10:00:00Z")] };
const pick = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [v.mic, v.source, v.guess]]));

eq("mic numbers from the report's track names", [S.micNumber("mic3"), S.micNumber(2), S.micNumber("room"), S.micNumber("mic5"), S.micNumber(null)], [3, 2, null, null, null]);
eq("short date", S.shortDate("2026-12-02"), "2 Dec");

eq("nothing before: no seat, no guess", pick(S.suggestBoard(["a"], [])), { a: [null, null, false] });
eq("last lesson's board wins over an earlier one; a child who missed it gets the earlier seat as a guess; a new child none",
  pick(S.suggestBoard(["a", "d", "e"], [nov28, dec2])), { a: [1, "last_lesson", false], d: [4, "earlier", true], e: [null, null, false] });
eq("latest row of a lesson wins (moved during class)",
  pick(S.suggestBoard(["a"], [{ ...dec2, rows: [row("a", 1), row("a", 3, "2026-12-02T10:30:00Z")] }])), { a: [3, "last_lesson", false] });
eq("an empty board is not 'last lesson'",
  pick(S.suggestBoard(["d"], [{ sessionId: "L3", date: "2026-12-04", rows: [] }, nov28])), { d: [4, "last_lesson", false] });

const rep = (date, hints, sessionId = "L2") => ({ sessionId, date, hints });
const voice = S.suggestBoard(["a", "b", "c"], [dec2], [rep("2026-12-02", [
  { suggested: "b", mic: "mic3", seconds: 40, share: 0.8, board_mic: "mic2", from_s: 10 },
  { suggested: "b", mic: "mic4", seconds: 5, share: 0.1, board_mic: "mic2", from_s: 10 },
  { suggested: "c", mic: "mic3", seconds: 30, share: 0.9, board_mic: "mic1", from_s: 0 },
])]);
eq("voice heard elsewhere than the board: that mic, marked a guess (strongest hint wins); a hint matching the board as it stands now is ignored",
  pick(voice), { a: [1, "last_lesson", false], b: [3, "voice", true], c: [3, "last_lesson", false] });
eq("the voice guess says why", voice.b.why, "Voice heard mostly at mic 3 on 2 Dec (board said mic 2)");
eq("a voice hint for a child with no seat on that board",
  pick(S.suggestBoard(["e"], [dec2], [rep("2026-12-02", [{ suggested: "e", mic: "mic2", seconds: 20, board_mic: null }])])), { e: [2, "voice", true] });
eq("an older report never overrides a newer board",
  pick(S.suggestBoard(["a"], [dec2], [rep("2026-11-28", [{ suggested: "a", mic: "mic4", seconds: 50, board_mic: "mic2" }], "L1")])), { a: [1, "last_lesson", false] });
eq("a report newer than the child's seat (no board that day) is used",
  pick(S.suggestBoard(["a"], [nov28], [rep("2026-12-02", [{ suggested: "a", mic: "mic2", seconds: 50, board_mic: null }])])), { a: [2, "voice", true] });
eq("junk hints are ignored", pick(S.suggestBoard(["a"], [dec2], [rep("2026-12-02", [null, 3, { suggested: "a", mic: "room", seconds: 9 }, { suggested: "a", mic: "mic2" }])])), { a: [1, "last_lesson", false] });
eq("hints that are not a list are ignored", pick(S.suggestBoard(["a"], [dec2], [rep("2026-12-02", { a: 1 })])), { a: [1, "last_lesson", false] });
eq("summary counts", S.suggestionSummary(S.suggestBoard(["a", "b", "d", "e"], [nov28, dec2], [rep("2026-12-02", [{ suggested: "b", mic: "mic4", seconds: 9, board_mic: "mic2" }])])), { same: 1, guesses: 2, none: 1 });

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
