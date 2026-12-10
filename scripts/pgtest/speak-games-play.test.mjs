// Speaking games (owner, 10 Dec 2026): the two home games' rules, the record the screens read, and the wiring.
//   games.ts   Speak Sprint and Treasure Talk as arithmetic (what counts, chests, what returns, the units in play)
//   api.ts     the record as the database hands it over, and the preview's in-memory record (same arithmetic)
//   copy.ts    every line has both languages and the Vietnamese is marked as a draft
//   source     the page is routed, on the menus and in the breadcrumbs; the preview is public and never asks Azure
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// The browser's Supabase client is not part of these rules: a stub stands in, and nothing here calls it.
const stubClient = {
  name: "stub-supabase-client",
  setup(b) {
    b.onResolve({ filter: /integrations\/supabase\/client$/ }, () => ({ path: "stub-client", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const supabase = { rpc() { throw new Error('no database in this suite'); } };", loader: "js" }));
  },
};
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") }, plugins: [stubClient] });
  return import(pathToFileURL(out).href);
}
const G = await bundle("src/lib/speakGames/games.ts", "sgp-games");
const A = await bundle("src/lib/speakGames/api.ts", "sgp-api");
const L = await bundle("src/lib/speakGames/ladder.ts", "sgp-ladder");
const B = await bundle("src/lib/speakGames/bank.ts", "sgp-bank");
const C = await bundle("src/lib/speakGames/copy.ts", "sgp-copy");
const U = (await bundle("src/content/lessonDecks/od2e-l1-u01.ts", "sgp-unit"));
const unit = Object.values(U).find((v) => v && typeof v === "object" && Array.isArray(v.decks));
const bank = B.unitBank(unit, 2, {});
const one = (kind) => bank.find((i) => i.kind === kind);

console.log("games: what an item asks of the ear");
{
  const name = one("name"), fix = one("fix"), echo = one("echo"), use = one("use");
  ok("the unit gives every kind the games need", !!name && !!fix && !!echo && !!use, Object.entries(B.bankCounts(bank)).map(([k, n]) => `${k} ${n}`).join(", "));
  eq("a word to name may be listened out for", G.phrasesFor(name)[0], name.say);
  eq("a fix is never given to the engine as a phrase to expect", G.phrasesFor(fix), []);
  eq("an echo has no phrase list (it is assessed against its script instead)", G.phrasesFor(echo), []);
  ok("listening stops early once the word is said", G.enoughFor(name, `um ${name.say}`) && !G.enoughFor(name, "banana"));
  ok("a fix stops early only on the right sentence, never on the mistake", G.enoughFor(fix, fix.say) && !G.enoughFor(fix, fix.show));
  ok("an open answer never stops early (the child finishes the thought)", !G.enoughFor(use, `I love my ${use.must[0]} very much every day`));
  ok("a phrase is shown 2.5 to 6 seconds before it is hidden", bank.filter((i) => i.kind === "recall").every((i) => G.lookSeconds(i) >= 2.5 && G.lookSeconds(i) <= 6));
  ok("a fix is not read aloud to a young class (its voice would be the answer's)", G.readAloudText(fix) === null && G.readAloudText(name) === name.show);
  ok("the right words exist for say-it tasks and not for open ones", G.modelAnswer(echo) === echo.say && G.modelAnswer(use) === null);
}

console.log("games: the log of a game");
{
  const echo = one("echo"), name = one("name");
  const right = { ok: true, stars: 3, why: "ok" }, wrong = { ok: false, stars: 0, why: "not-it" };
  let log = G.emptyLog();
  log = G.logAnswer(log, echo, right, { secondsLeft: 4, coins: G.sprintCoins(1) });
  log = G.logAnswer(log, name, right, { secondsLeft: 4, coins: G.sprintCoins(2) });
  const two = log.score;
  log = G.logAnswer(log, echo, right, { secondsLeft: 4, coins: G.sprintCoins(3) });
  eq("three right in a row: run 3, three answers, coins 10 + 10 + 15", [log.run, log.answers.length, log.coins, log.rights], [3, 3, 35, 3]);
  ok("the third in a row scores more than the first did", log.score - two > G.logAnswer(G.emptyLog(), echo, right, { secondsLeft: 4 }).score);
  const missed = G.logAnswer(log, name, wrong, { coins: 99 });
  eq("a miss ends the run, scores nothing and brings no coins", [missed.run, missed.score, missed.coins, missed.bestRun], [0, log.score, log.coins, 3]);
  eq("each answer is filed with the task's id, level, right or not, and stars", missed.answers.at(-1), { id: name.id, level: name.level, ok: false, stars: 0 });
  const flat = G.logAnswer(G.logAnswer(G.emptyLog(), echo, right, { runCounts: false }), echo, right, { runCounts: false });
  ok("Treasure Talk has no run multiplier", flat.score === 2 * G.logAnswer(G.emptyLog(), echo, right, { runCounts: false }).score);
  ok("a Sprint asks only short kinds", !G.SPRINT_KINDS.includes("talk") && !G.SPRINT_KINDS.includes("answer") && G.SPRINT_SECONDS === 90);
}

console.log("games: chests and what comes back");
{
  let empty = 0, same = true, richer = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const h1 = G.chestHand(1, seed), h3 = G.chestHand(3, seed);
    if ([...h1, ...h3].some((c) => !(c >= 10 && c <= 60))) empty++;
    if (JSON.stringify(G.chestHand(2, seed)) !== JSON.stringify(G.chestHand(2, seed))) same = false;
    if (h3.reduce((a, b) => a + b, 0) > h1.reduce((a, b) => a + b, 0)) richer++;
  }
  ok("no chest is ever empty and none holds more than the database allows per right answer", empty === 0 && A.DEFAULT_LIMITS.coinsPerRight >= 60);
  ok("the same seed opens the same hand", same);
  ok("an answer said well draws from richer chests", richer >= 290, `${richer} of 300 hands`);
  const [a, b, c] = bank;
  eq("a right answer leaves the line", G.treasureQueue([a, b, c], a, true, 0).map((i) => i.id), [b.id, c.id]);
  eq("a miss goes to the back of the line", G.treasureQueue([a, b, c], a, false, 0).map((i) => i.id), [b.id, c.id, a.id]);
  eq("after two returns a miss leaves the line (it opens the next game instead)", G.treasureQueue([a, b], a, false, G.TREASURE_RETURNS).map((i) => i.id), [b.id]);
  eq("minutes left never go below zero", [G.minutesLeft(0, 900), G.minutesLeft(870, 900), G.minutesLeft(2000, 900)], [15, 1, 0]);
  eq("the units in play: this one, then 1, 2, 4 and 8 back", [G.unitsInPlay([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 12), G.unitsInPlay([1, 2, 3], 2), G.unitsInPlay([1, 2, 3], 9)], [[12, 11, 10, 8, 4], [2, 1], []]);
}

console.log("api: the record");
{
  const s = A.parseState({ skill: "41.5", coins: 30, streak: 2, best_streak: 4, played_today: true, best: { sprint: 900 }, limits: { seconds_a_day: 600 }, seconds_today: 120, points_today: 15, plays: 3, said_right: 20, mastery: { x: { box: 2, tries: 3, right: 2, due: "2026-12-12T00:00:00Z" } } });
  eq("the database's record is read field by field", [s.skill, s.coins, s.streak, s.bestStreak, s.playedToday, s.best.sprint, s.limits.secondsADay, s.limits.pointsADay, s.mastery.x.box], [41.5, 30, 2, 4, true, 900, 600, 100, 2]);
  const blank = A.parseState(null);
  eq("no record yet: the starting level, nothing else", [blank.skill, blank.coins, blank.streak, Object.keys(blank.mastery).length], [L.START_SKILL, 0, 0, 0]);
  const f = A.parseFinish({ tasks: 8, rights: 6, skill: 44, skill_before: 40, coins_earned: 70, coins: 100, points_awarded: 30, points_today: 45, streak: 3, streak_grew: true, new_best: true, seconds_today: 300 });
  eq("a finished game's reply", [f.rights, f.skill - f.skillBefore, f.pointsAwarded, f.streakGrew, f.newBest, f.secondsToday], [6, 4, 30, true, true, 300]);

  const store = A.memoryStore({ coins: 40 });
  const answers = [{ id: "a", level: 30, ok: true, stars: 3 }, { id: "b", level: 60, ok: false, stars: 0 }, { id: "a", level: 30, ok: true, stars: 2 }];
  const r = await store.finish("treasure", 200, 800, 5000, answers);
  let skill = L.START_SKILL;
  for (const a of answers) skill = L.nextSkill(skill, a.level, a.ok);
  eq("the preview's record runs the ladder's own arithmetic", [r.skill, r.rights, r.tasks], [skill, 2, 3]);
  eq("the preview caps coins as the database does and gives no class points", [r.coinsEarned, r.coins, r.pointsAwarded], [120, 160, 0]);
  const after = await store.load();
  eq("its boxes: said right twice is box 2, a miss is box 0", [after.mastery.a.box, after.mastery.b.box, after.streak, after.best.treasure], [2, 0, 1, 800]);
  eq("spending takes coins", await store.spend(20), 140);
  let refused = false;
  try { await store.spend(1000); } catch { refused = true; }
  ok("and is refused when there are too few", refused && (await store.load()).coins === 140);
  ok("the preview says it saves nothing", store.saves === false);
}

console.log("copy: both languages, drafts marked, nothing a child should not read");
{
  const entries = Object.entries(C.speakCopy);
  ok("every line has English and Vietnamese", entries.every(([, e]) => e.en.trim() && e.vi.trim()), `${entries.length} lines`);
  ok("every Vietnamese line is marked as a draft", entries.every(([, e]) => e.draft === true));
  ok("no emoji and no long dash in any line", entries.every(([, e]) => !/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}—]/u.test(e.en + e.vi)));
  ok("placeholders match in both languages", entries.every(([, e]) => JSON.stringify((e.en.match(/\{\w+\}/g) ?? []).sort()) === JSON.stringify((e.vi.match(/\{\w+\}/g) ?? []).sort())));
  eq("a line is filled in both languages", C.sw("coins", { n: 5 }), { en: "5 coins", vi: "5 xu" });
  const src = ["src/components/speakGames/TaskTurn.tsx", "src/components/speakGames/SpeakGames.tsx", "src/components/speakGames/SpeakSprint.tsx", "src/components/speakGames/TreasureTalk.tsx", "src/components/speakGames/Results.tsx", "src/components/speakGames/Chests.tsx"].map(read).join("\n");
  const used = [...src.matchAll(/\bk=\{?"([a-z0-9.\-]+)"/gi), ...src.matchAll(/\ben\("([a-z0-9.\-]+)"/gi)].map((m) => m[1]);
  ok("every line the screens ask for exists", used.length > 30 && used.every((k) => k in C.speakCopy), used.filter((k) => !(k in C.speakCopy)).join(", "));
  ok("every verdict and every kind of task has its line", ["silent", "not-it", "nearly", "missing-word", "too-short", "read-back"].every((w) => `why.${w}` in C.speakCopy) && ["name", "echo", "recall", "fix", "join", "use", "answer", "talk"].every((k) => `do.${k}` in C.speakCopy));
}

console.log("source: routed, on the menus, and the preview is harmless");
{
  const app = read("src/App.tsx"), nav = read("src/lib/navSections.ts"), crumbs = read("src/lib/breadcrumbs.ts");
  ok("the page and the preview are routed", /path="\/student\/games" element=\{<StudentGames \/>\}/.test(app) && /path="\/games-preview" element=\{<GamesPreview \/>\}/.test(app));
  ok("both are in the breadcrumb route list", crumbs.includes('"/student/games"') && crumbs.includes('"/games-preview"'));
  ok("a child's menu and a parent's menu both lead to the games", /id: "games", copy: "nav\.games", path: "\/student\/games"/.test(nav) && /id: "games", copy: "family\.games", path: "\/student\/games"/.test(nav));
  ok("the family home's child card leads to that child's games", /to=\{`\/student\/games\?student=\$\{child\.id\}`\}/.test(read("src/components/family/portrait/ChildPortrait.tsx")));
  ok("the preview needs no sign-in", read("src/lib/publicPaths.ts").includes('"/games-preview"'));
  const preview = read("src/pages/GamesPreview.tsx");
  ok("the preview keeps its record in the page and plays as a preview", /memoryStore\(/.test(preview) && /\bpreview\b/.test(preview) && !/databaseStore|supabase/.test(preview.replace(/\/\*[\s\S]*?\*\//, "")));
  const listen = read("src/lib/speakGames/listen.ts");
  ok("a preview never asks the school's speech key", /if \(!o\.preview\) \{\s*const azure = await azureEar/.test(listen));
  ok("the ear gives the engine no phrase list for a fix or a join", /o\.kind !== "fix" && o\.kind !== "join"/.test(listen));
  const page = read("src/pages/StudentGames.tsx");
  ok("the page takes its child by the remembered-child rule and saves through the database", /useRememberedChildShown\(\)/.test(page) && /databaseStore\(child, cls\.id\)/.test(page) && /FamilyNoChildShown page="games"/.test(page));
  const api = read("src/lib/speakGames/api.ts"), sql = read("supabase/migrations/20261211100000_speak_games.sql");
  const called = [...api.matchAll(/call\("(speak_\w+)", \{([^}]*)\}/g)].map((m) => [m[1], [...m[2].matchAll(/(p_\w+):/g)].map((x) => x[1])]);
  ok("every database call names a function and arguments the migration defines", called.length === 4 && called.every(([fn, args]) => {
    const def = sql.match(new RegExp(`FUNCTION public\\.${fn}\\(([^)]*)\\)`, "s"));
    return !!def && args.every((a) => new RegExp(`\\b${a}\\b`).test(def[1]));
  }), called.map(([fn, a]) => `${fn}(${a.join(",")})`).join(" "));
  ok("the game stage is the design system's dark palette, not colours of its own", /className="dark"/.test(read("src/components/speakGames/Stage.tsx")) && !/#[0-9a-f]{3,6}\b/i.test(["Stage", "TaskTurn", "Chests", "SpeakSprint", "TreasureTalk", "Results", "SpeakGames", "MicRing"].map((f) => read(`src/components/speakGames/${f}.tsx`)).join("")));
  ok("the win scene is a Remotion composition played by the Player, muted so it starts by itself", /from "remotion"/.test(read("src/components/speakGames/remotion/WinScene.tsx")) && /initiallyMuted/.test(read("src/components/speakGames/remotion/WinPlayer.tsx")));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
