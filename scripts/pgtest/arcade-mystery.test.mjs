// The Midnight Guest (the arcade's mystery game; owner, 11 Dec 2026): the pure rules.
//   cast.ts   32 / 64 / 128 guests, one of each kind, so every clue sends exactly half of the room home
//   clues.ts  the clue sentences at four levels, each with its plain reason
//   trap.ts   the wrong answer a guest pushes in the final rounds
//   case.ts   locks, clues, the fright after a wrong reading, the pleas, the accusation, midnight, the podium
// Drives the real files; whole games are played from many seeds.
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const C = await bundle("src/lib/arcade/mystery/cast.ts", "mystery-cast");
const K = await bundle("src/lib/arcade/mystery/clues.ts", "mystery-clues");
const T = await bundle("src/lib/arcade/mystery/trap.ts", "mystery-trap");
const G = await bundle("src/lib/arcade/mystery/case.ts", "mystery-case");
const L = await bundle("src/lib/arcade/levels.ts", "mystery-levels");
const X = await bundle("src/lib/arcade/sample.ts", "mystery-sample");
const J = await bundle("src/lib/arcade/judge.ts", "mystery-judge");

const words = (s) => s.trim().split(/\s+/).length;

console.log("cast: one guest of each kind");
for (const size of [32, 64, 128]) {
  const cast = C.makeCast(size, 7);
  const k = C.cluesFor(size);
  eq(`${size} guests, ${k} clues`, [cast.suspects.length, cast.order.length], [size, k]);
  const combos = new Set(cast.suspects.map((s) => cast.order.map((t) => (s.bits[t] ? 1 : 0)).join("")));
  eq(`${size}: every mix of the clue traits is there once`, combos.size, size);
  eq(`${size}: no two guests share a name`, new Set(cast.suspects.map((s) => s.name)).size, size);
  let still = cast.suspects.map((s) => s.id);
  const sizes = [];
  for (const t of cast.order) { const gone = C.cleared(cast, still, t); still = still.filter((id) => !gone.includes(id)); sizes.push(still.length); }
  eq(`${size}: each clue halves the room, down to one`, sizes, Array.from({ length: k }, (_, i) => size / 2 ** (i + 1)));
  eq(`${size}: the one left is the culprit`, still, [cast.culprit]);
  ok(`${size}: every guest carries all seven traits`, cast.suspects.every((s) => C.TRAITS.every((t) => typeof s.bits[t] === "boolean")));
}
{
  const a = C.makeCast(128, 42), b = C.makeCast(128, 42), c = C.makeCast(128, 43);
  eq("the same seed gives the same hotel", [a.culprit, a.order, a.suspects[5].name], [b.culprit, b.order, b.suspects[5].name]);
  ok("another seed gives another", a.culprit !== c.culprit || a.order.join() !== c.order.join() || a.suspects[5].name !== c.suspects[5].name);
  const culprits = new Set(Array.from({ length: 60 }, (_, i) => C.makeCast(128, i + 1).culprit));
  ok("the culprit moves about from game to game", culprits.size > 40, `${culprits.size} of 60`);
}

console.log("clues: every sentence, at every level");
{
  let lines = 0, long = [], keyless = [], same = [];
  for (const band of [0, 1, 2, 3]) for (const trait of C.TRAITS) for (const value of [true, false]) {
    const got = K.linesFor(trait, value, band);
    if (!got?.length) { ok(`a clue for ${trait} ${value} at band ${band}`, false); continue; }
    for (const l of got) {
      lines++;
      const text = K.withCulprit(l.text, "the thief");
      if (words(K.withCulprit(l.explain, "the thief")) > 20) long.push(l.explain);
      if (!l.key.length || !l.key.every((k) => text.includes(k))) keyless.push(`${l.text} :: ${l.key}`);
      if (/\{[cC]\}/.test(text) || /\{[cC]\}/.test(K.withCulprit(l.explain, "the thief"))) same.push(l.text);
      if (!l.focus) keyless.push(`${l.text} has no focus`);
    }
    // the two truths about one trait never share a sentence
    const other = K.linesFor(trait, !value, band).map((l) => l.text);
    for (const l of got) if (other.includes(l.text)) same.push(l.text);
  }
  ok("there are well over a hundred sentences", lines >= 98, String(lines));
  eq("every reason is twenty words or fewer", long, []);
  eq("the hint words are in their sentence", keyless, []);
  eq("no sentence serves both truths, and no {C} is left in", same, []);
  eq("the culprit's name at the start and inside", [K.withCulprit("{C} has a hat.", "the Cake Snatcher"), K.withCulprit("near {c}'s neck", "the Cake Snatcher")], ["The Cake Snatcher has a hat.", "near the Cake Snatcher's neck"]);
  eq("the youngest say lamp, the oldest lantern", [K.groupName("item", true, 0), K.groupName("item", true, 3)], ["Guests holding a lamp", "Guests holding a lantern"]);
  ok("a guest's fib is never the plain truth", C.TRAITS.every((t) => [true, false].every((v) => K.fib(t, v, 2) !== K.iAm(t, v, 2))));
}

console.log("traps: the wrong answer a guest pushes");
{
  const rand = J.rng(5);
  const set = X.SAMPLE_SETS[1].questions;
  const by = (type) => set.find((q) => q.type === type);
  const choose = by("choose");
  const trap = T.trapOf(choose, set, rand);
  ok("Choose: a wrong option", choose.options.includes(trap) && trap !== "have", trap);
  eq("Choose with a gap: shown as the whole sentence", T.inSentence(choose, "has"), "I has never been to Da Nang.");
  eq("Fix it: the sentence left as it was", T.trapOf(by("fix"), set, rand), by("fix").q);
  const order = by("order");
  const swapped = T.trapOf(order, set, rand);
  ok("Put in order: the same words, another order", swapped !== order.answer && swapped.replace(/[.]/g, "").split(" ").sort().join() === order.answer.replace(/[.]/g, "").split(" ").sort().join(), swapped);
  eq("Talk has no wrong answer to push", T.trapOf(by("talk"), set, rand), null);
  eq("the teacher's own trap comes first", T.trapOf({ ...choose, trap: "I am never been" }, set, rand), "I am never been");
  eq("a trap that is really a right answer is not used", T.trapOf({ ...by("fix"), trap: by("fix").answer }, set, rand), by("fix").q);
  eq("the truth of a Choose is its right option", T.truthOf(choose), "have");
}

// ------------------------------------------------------------------ whole games

const players = Array.from({ length: 9 }, (_, i) => ({ id: `p${i + 1}`, name: `Child ${i + 1}` }));
const setFor = (band) => X.sampleFor(band).questions;

/** Play a whole game. `skill` is the chance a lock is answered right; `read` the chance a clue is read right. */
function play(seed, band, { skill = 1, read = 1, size = 128, locks = 2, tone = null, trust = null } = {}) {
  const rand = J.rng(seed * 7919 + 13);
  let s = G.start({ players, crews: 3, questions: setFor(band), plan: L.planFor(band * 2), seed, size, locks, tone });
  const seen = { pleas: 0, scares: [], sizes: [s.still.length], claims: [], heckles: [], phases: new Set(), echoes: 0, doubles: 0 };
  s = G.begin(s);
  for (let i = 0; i < 800 && s.phase !== "podium"; i++) {
    seen.phases.add(s.phase);
    if (s.phase === "lock") {
      const t = s.current;
      if (t.double) seen.doubles++;
      if (t.claim && !t.claim.ruled) {
        seen.claims.push({ trick: t.claim.trick, by: t.claim.by, still: s.still.length });
        const right = t.claim.trick ? "trick" : "trust";
        const wrong = t.claim.trick ? "trust" : "trick";
        s = G.rule(s, trust ?? (rand() < skill ? right : wrong));
      } else {
        const good = rand() < skill;
        s = G.resolve(s, good ? { ok: true, tryNo: rand() < 0.7 ? 1 : 2, together: false, by: "say" } : { ok: false, tryNo: 2, together: false, by: "say" });
      }
    } else if (s.phase === "clue") {
      const c = s.clue;
      if (c.heckle) seen.heckles.push(c.heckle);
      const good = rand() < read;
      if (c.accuse) s = G.accuse(s, good ? s.cast.culprit : s.still.find((id) => id !== s.cast.culprit));
      else s = G.release(s, good ? !c.value : c.value);
    } else {
      if (s.phase === "pleas") seen.pleas++;
      if (s.phase === "scare") seen.scares.push(s.scare.kind);
      if (s.phase === "echo") seen.echoes++;
      if (s.phase === "sweep") seen.sizes.push(s.still.length);
      s = G.proceed(s);
    }
  }
  return { s, seen };
}

console.log("a perfect game");
{
  const { s, seen } = play(11, 2);
  eq("ends on the podium with the culprit caught", [s.phase, s.ending], ["podium", "caught"]);
  eq("128, 64, 32, 16, 8, 4, 2, 1", seen.sizes, [128, 64, 32, 16, 8, 4, 2, 1]);
  eq("the guest left is the culprit", s.still, [s.cast.culprit]);
  eq("the four pleaded once", seen.pleas, 1);
  eq("no frights, no strikes, three stars", [seen.scares.length, s.strikes, G.classStars(s)], [0, 0, 3]);
  eq("seven clues read on the first try", s.reads.map((r) => [r.tries, r.ok]), Array.from({ length: 7 }, () => [1, true]));
  eq("two locks a clue: fourteen questions", s.asked, 14);
  ok("the guests took over the questions when four were left", seen.claims.length >= 3 && seen.claims.every((c) => c.still <= 4), JSON.stringify(seen.claims));
  ok("some answers were tricks and some true", seen.claims.some((c) => c.trick) && seen.claims.some((c) => !c.trick));
  ok("a guest spoke up at the last clues", seen.heckles.length === 2);
  ok("crews are ranked, with gems", G.standings(s).length === 3 && G.standings(s)[0].crew.gems > 0);
  ok("every crew was paid for the clues the class read together", s.crews.every((c) => c.fromClues === 700));
  const sum = G.summary(s);
  ok("the summary has the arcade's numbers", sum.asked > 0 && sum.right <= sum.asked && sum.crews.length === 3 && sum.crews.every((c) => typeof c.gems === "number") && sum.game === "midnight_guest");
  ok("the summary is small", JSON.stringify(sum).length < 60000, String(JSON.stringify(sum).length));
  ok("minutes to midnight stay at twelve", G.minutesLeft(s) === 12);
}

console.log("many games, every level");
{
  let bad = [], escapes = { 0: 0, 1: 0, 2: 0, 3: 0 }, caught = { 0: 0, 1: 0, 2: 0, 3: 0 }, tricks = 0, truths = 0, speakersOk = true, pleasOk = true;
  for (const band of [0, 1, 2, 3]) for (let seed = 1; seed <= 60; seed++) {
    const size = [32, 64, 128][seed % 3];
    const { s, seen } = play(seed, band, { skill: 0.75, read: 0.8, size, locks: 1 + (seed % 2) });
    if (s.phase !== "podium") bad.push(`band ${band} seed ${seed} stuck in ${s.phase}`);
    if (s.ending === "caught") { caught[band]++; if (s.still.length !== 1 || s.still[0] !== s.cast.culprit) bad.push(`band ${band} seed ${seed}: wrong guest left`); }
    else if (s.ending === "escaped") { escapes[band]++; if (!s.still.includes(s.cast.culprit)) bad.push(`band ${band} seed ${seed}: the culprit was sent home`); }
    else bad.push(`band ${band} seed ${seed}: no ending`);
    // the room only ever halves
    for (let i = 1; i < seen.sizes.length; i++) if (seen.sizes[i] * 2 !== seen.sizes[i - 1]) bad.push(`band ${band} seed ${seed}: ${seen.sizes}`);
    if (s.ending === "caught" && seen.pleas !== 1) pleasOk = false;
    for (const c of seen.claims) { if (c.trick) tricks++; else truths++; if (c.still > 4) speakersOk = false; }
    if (s.limit != null && s.strikes > s.limit) bad.push(`band ${band} seed ${seed}: ${s.strikes} strikes of ${s.limit}`);
    if (G.classStars(s) === 0 && s.ending === "caught") bad.push(`band ${band} seed ${seed}: caught with no stars`);
  }
  eq("240 games all reach an ending, and the right guest is left", bad, []);
  eq("the youngest band never loses the culprit", escapes[0], 0);
  ok("a class at three right in four nearly always catches the culprit", [1, 2, 3].every((b) => caught[b] >= 48), JSON.stringify({ caught, escapes }));
  ok("the four plead in every game that reaches them", pleasOk);
  ok("guests only shout answers in the final rounds", speakersOk);
  ok("tricks and true answers are both common", tricks > 100 && truths > 100, `${tricks} tricks, ${truths} true`);
}

console.log("a class that reads the clues wrong");
{
  const { s, seen } = play(5, 2, { skill: 1, read: 0 });
  eq("the culprit escapes at midnight", [s.ending, s.phase, s.strikes === s.limit], ["escaped", "podium", true]);
  ok("every wrong reading brought a fright", seen.scares.length >= 4 && seen.scares.every((k) => k === "wrong-release" || k === "wrong-accuse"), seen.scares.join());
  ok("the culprit was never sent home", s.still.includes(s.cast.culprit));
  eq("no stars for a culprit who got away", G.classStars(s), 0);
  eq("midnight", G.minutesLeft(s), 0);
}
{
  // the youngest: read wrong every time, and the Inspector reads it for them; nobody is lost
  const { s, seen } = play(9, 0, { skill: 1, read: 0, size: 32 });
  eq("the youngest still catch the Cake Snatcher", [s.ending, s.tone, s.still.length], ["caught", "gentle", 1]);
  ok("the Inspector read every clue for them after two tries", s.reads.every((r) => !r.ok && r.tries === 2));
  ok("nobody was paid for clues they did not read", s.crews.every((c) => c.fromClues === 0));
  ok("the frights were the gentle kind", seen.scares.length > 0 && G.toneOf(s).scare === 1);
}

console.log("one wrong reading, then right");
{
  let s = G.begin(G.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), seed: 21, size: 32, locks: 1 }));
  s = G.resolve(s, { ok: true, tryNo: 1, together: false });
  eq("after the lock, the clue", s.phase, "clue");
  const c = s.clue;
  ok("the clue names both halves of the room", c.groups[0].ids.length === 16 && c.groups[1].ids.length === 16 && c.groups[0].value !== c.groups[1].value);
  ok("the culprit is in the half that fits the clue", c.groups.find((g) => g.value === c.value).ids.includes(s.cast.culprit));
  const wrong = G.release(s, c.value);
  eq("sending the culprit's half home: a fright, a strike, nobody gone", [wrong.phase, wrong.scare.kind, wrong.strikes, wrong.still.length], ["scare", "wrong-release", 1, 32]);
  const again = G.proceed(wrong);
  eq("then the class reads again", [again.phase, again.clueTries], ["clue", 1]);
  const right = G.release(again, !c.value);
  eq("right on the second try: half go home, and the crews get the smaller pay", [right.phase, right.still.length, right.crews[0].fromClues, right.reads[0].tries], ["sweep", 16, G.BONUS.clueRetry, 2]);
  const twice = G.proceed(G.release(again, c.value));
  eq("wrong twice: the Inspector reads it, half go home, no pay", [twice.phase, twice.still.length, twice.sweep.forced, twice.crews[0].fromClues, twice.strikes], ["sweep", 16, true, 0, 2]);
  ok("the culprit is still in the room either way", right.still.includes(s.cast.culprit) && twice.still.includes(s.cast.culprit));
}

console.log("the locks");
{
  let s = G.begin(G.start({ players, crews: 3, questions: setFor(2), plan: L.planFor(4), seed: 3, size: 64, locks: 2 }));
  const first = s.current;
  eq("the first lock: round 1, a crew and a detective named", [s.phase, first.round, first.lock, typeof first.rider], ["lock", 1, 0, "string"]);
  const a = G.resolve(s, { ok: true, tryNo: 1, together: false });
  eq("a right answer: the arcade's price, and the next crew's lock", [a.phase, a.current.lock, a.current.crew !== first.crew, a.crews[first.crew].gems], ["lock", 1, true, 100 * first.q.level]);
  const b = G.resolve(a, { ok: false, tryNo: 2, together: false });
  eq("a lock nobody opened: a strike, no gems, and on to the clue", [b.phase, b.strikes, b.last.forced, b.missed.length], ["clue", 1, true, 1]);
  const k = G.resolve(s, { ok: false, tryNo: 1, together: false, skipped: true });
  eq("a question the teacher skipped costs nothing", [k.strikes, k.log.length, k.last.skipped], [0, 0, true]);
  const t = G.resolve(s, { ok: true, tryNo: 2, together: true });
  eq("said together: a few gems", t.crews[first.crew].gems, 25);
  eq("a clue is not released while its lock is shut", G.release(s, true), s);
  eq("nor may the game go on from a lock", G.proceed(s), s);
}

console.log("the final rounds: trust or trick");
{
  // find a game whose first shouted answer is a trick, and one where it is true
  const reach = (want) => {
    for (let seed = 1; seed < 80; seed++) {
      let s = G.begin(G.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), seed, size: 32, locks: 1 }));
      for (let i = 0; i < 200 && !(s.phase === "lock" && s.current.claim); i++) {
        if (s.phase === "lock") s = G.resolve(s, { ok: true, tryNo: 1, together: false });
        else if (s.phase === "clue") s = G.release(s, !s.clue.value);
        else s = G.proceed(s);
      }
      if (s.current?.claim?.trick === want) return s;
    }
    return null;
  };
  const trick = reach(true), truth = reach(false);
  ok("found a trick and a true answer", !!trick && !!truth);
  eq("four guests are left when the guests take over", [trick.still.length, trick.pleasDone, trick.pleas.length], [4, true, 4]);
  ok("the guest who shouts is still in the room", trick.still.includes(trick.current.claim.by));
  ok("a trick is not the right answer", trick.current.claim.text !== T.inSentence(trick.current.q, T.truthOf(trick.current.q)));
  ok("a true answer is", truth.current.claim.text === T.inSentence(truth.current.q, T.truthOf(truth.current.q)));
  eq("the question card stays shut until the crew has decided", G.resolve(trick, { ok: true, tryNo: 1, together: false }), trick);

  const caught = G.rule(trick, "trick");
  const crew = trick.current.crew;
  const mult = trick.current.double ? 2 : 1;
  eq("a trick caught: paid, and now the crew must set it right", [caught.phase, caught.current.claim.ruled, caught.crews[crew].gems - trick.crews[crew].gems, caught.strikes], ["lock", "trick", G.BONUS.caught * mult, trick.strikes]);
  const fixed = G.resolve(caught, { ok: true, tryNo: 1, together: false });
  ok("and paid again for the right answer", fixed.crews[crew].gems > caught.crews[crew].gems && fixed.last.caught);

  const fooled = G.rule(trick, "trust");
  eq("a trick believed: a fright and a strike", [fooled.phase, fooled.scare.kind, fooled.strikes - trick.strikes, fooled.scare.by], ["scare", "fooled", 1, trick.current.claim.by]);
  const after = G.proceed(fooled);
  eq("then the right answer and its reason, always", [after.phase, after.last.fooled], ["echo", true]);
  ok("and the game goes on", ["lock", "clue", "escape"].includes(G.proceed(after).phase));

  const trusted = G.rule(truth, "trust");
  eq("a true answer trusted: the arcade's price, and the answer shown", [trusted.phase, trusted.last.ok, trusted.last.gems > 0, trusted.strikes], ["echo", true, true, truth.strikes]);
  const alarm = G.rule(truth, "trick");
  eq("a true answer called a trick: a small fright, a strike", [alarm.phase, alarm.scare.kind, alarm.scare.level, alarm.strikes - truth.strikes], ["scare", "false-alarm", 1, 1]);
}

console.log("the accusation");
{
  let s = G.begin(G.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), seed: 17, size: 32, locks: 1 }));
  for (let i = 0; i < 300 && !(s.phase === "clue" && s.clue.accuse); i++) {
    if (s.phase === "lock") s = s.current.claim && !s.current.claim.ruled ? G.rule(s, s.current.claim.trick ? "trick" : "trust") : G.resolve(s, { ok: true, tryNo: 1, together: false });
    else if (s.phase === "clue") s = G.release(s, !s.clue.value);
    else s = G.proceed(s);
  }
  eq("two guests left: the class points at one", [s.still.length, s.clue.accuse], [2, true]);
  const innocent = s.still.find((id) => id !== s.cast.culprit);
  eq("a half cannot be sent home now", G.release(s, true), s);
  const wrong = G.accuse(s, innocent);
  eq("the wrong guest: the biggest fright, and both are still here", [wrong.phase, wrong.scare.kind, wrong.scare.by, wrong.still.length], ["scare", "wrong-accuse", innocent, 2]);
  const right = G.accuse(s, s.cast.culprit);
  eq("the right guest: the innocent one walks free", [right.phase, right.still, right.sweep.gone], ["sweep", [s.cast.culprit], [innocent]]);
  const end = G.proceed(right);
  eq("unmasked", [end.phase, end.ending], ["unmask", "caught"]);
  eq("then the podium", G.proceed(end).phase, "podium");
  eq("a guest who has gone home cannot be accused", G.accuse(s, 9999), s);
}

console.log("tone and size");
{
  eq("each level's own story", [0, 1, 2, 3].map((b) => G.toneFor(b)), ["gentle", "spooky", "thriller", "thriller"]);
  eq("the youngest are always gentle", G.toneAllowed(0, "thriller"), "gentle");
  eq("seven to nine never get the full storm", G.toneAllowed(1, "thriller"), "spooky");
  eq("a teacher may ask for softer", [G.toneAllowed(3, "gentle"), G.toneAllowed(2, "spooky"), G.toneAllowed(2, null)], ["gentle", "spooky", "thriller"]);
  eq("frights by tone", [G.TONES.gentle.scare, G.TONES.spooky.scare, G.TONES.thriller.scare], [1, 2, 3]);
  // owner, 11 Dec 2026: "Real murder, oldest classes only"
  eq("the murder story is never a class's default", [0, 1, 2, 3].map((b) => G.toneFor(b)).includes("murder"), false);
  eq("only the two top bands may be given the murder story", [0, 1, 2, 3].map((b) => G.toneAllowed(b, "murder")), ["gentle", "spooky", "murder", "murder"]);
  eq("the murder story needs the class's OWN level to be high", [G.storyFor(2, 2), G.storyFor(3, 3), G.storyFor(3, 2)], ["murder", "murder", "murder"]);
  eq("a younger class set to Harder keeps the harmless story", [G.storyFor(2, 1), G.storyFor(3, 1), G.storyFor(2, 0)], ["thriller", "thriller", "thriller"]);
  eq("a class whose level is not known keeps the harmless story", [G.storyFor(2, null), G.storyFor(3, null)], ["thriller", "thriller"]);
  eq("an older class set to Easier plays the younger story", [G.storyFor(1, 2), G.storyFor(0, 3)], ["spooky", "gentle"]);
  {
    let s = G.begin(G.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(5), seed: 9, tone: "murder" }));
    const told = [s.tone];
    for (let i = 0; i < 600 && s.phase !== "podium"; i++) {
      if (s.phase === "lock") s = s.current.claim && !s.current.claim.ruled ? G.rule(s, s.current.claim.trick ? "trick" : "trust") : G.resolve(s, { ok: true, tryNo: 1, together: false });
      else if (s.phase === "clue") { told.push(s.clue.text); s = s.clue.accuse ? G.accuse(s, s.cast.culprit) : G.release(s, !s.clue.value); }
      else s = G.proceed(s);
    }
    eq("a murder case plays to the end and is kept as one", [s.phase, s.ending, G.summary(s).tone], ["podium", "caught", "murder"]);
    ok("its clues name the murderer", told.slice(1).some((t) => /murderer/i.test(t)), told.slice(1, 3).join(" | "));
  }
  eq("a short set gets a smaller hotel", [G.fit(6, 128, 2), G.fit(7, 128, 2), G.fit(14, 128, 2), G.fit(40, 64, 3)], [{ size: 64, rounds: 6, locks: 1 }, { size: 128, rounds: 7, locks: 1 }, { size: 128, rounds: 7, locks: 2 }, { size: 64, rounds: 6, locks: 3 }]);
  eq("the arcade's one length setting", [G.fitGates(30, 6), G.fitGates(30, 10), G.fitGates(30, 14), G.fitGates(30, 21)].map((f) => [f.size, f.locks]), [[32, 1], [64, 2], [128, 2], [128, 3]]);
  eq("the youngest classes always get the small hotel", [G.fitGates(30, 6, 0), G.fitGates(30, 14, 0), G.fitGates(30, 21, 0)].map((f) => [f.size, f.rounds, f.locks]), [[32, 5, 1], [32, 5, 3], [32, 5, 3]]);
  const tiny = play(2, 1, { size: 128, locks: 3 });
  ok("three questions still make a game (they come round again)", (() => {
    let s = G.begin(G.start({ players, crews: 2, questions: setFor(2).slice(0, 3), plan: L.planFor(4), seed: 4 }));
    for (let i = 0; i < 400 && s.phase !== "podium"; i++) {
      if (s.phase === "lock") s = s.current.claim && !s.current.claim.ruled ? G.rule(s, s.current.claim.trick ? "trick" : "trust") : G.resolve(s, { ok: true, tryNo: 1, together: false });
      else if (s.phase === "clue") s = s.clue.accuse ? G.accuse(s, s.cast.culprit) : G.release(s, !s.clue.value);
      else s = G.proceed(s);
    }
    return s.phase === "podium" && s.ending === "caught" && s.size === 32;
  })());
  ok("every plea is short enough to say in five seconds", Object.values(G.PLEAS).every((p) => words(p) <= 12));
  {
    // every word a child can meet: the stories and frights, the pleas, every clue with its explanation, every fib
    const { murder, ...harmless } = G.TONES;
    const said = [JSON.stringify(harmless), JSON.stringify(G.PLEAS)];
    for (const band of [0, 1, 2, 3]) for (const trait of C.TRAITS) for (const v of [true, false]) {
      said.push(JSON.stringify(K.linesFor(trait, v, band)), K.fib(trait, v, band), K.iAm(trait, v, band), K.groupName(trait, v, band));
    }
    const bad = said.join(" ").match(/\b(kill|murder|dead|death|die[sd]?|blood|stab|shot|shoot|gun|knife|poison|corpse|body|ghost|monster)\w*/gi);
    eq("no story hurts anybody", bad, null);
    // the murder story says that a guest is dead and no more: no weapon, no wound, no method, nothing to picture
    const grim = JSON.stringify(murder).match(/\b(kill|blood|stab|shot|shoot|gun|knife|poison|corpse|body|strangl|throat|wound|bleed|gore|scream)\w*/gi);
    eq("the murder story shows and describes nothing", grim, null);
    eq("the murder story says dead once, in the case", JSON.stringify(murder).match(/\bdead\b/gi)?.length, 1);
  }
  void tiny;
}

// ------------------------------------------------------------------ one child at home

console.log("solo: one child at home (a Home Mission)");
{
  const { readFileSync } = await import("node:fs");
  const M = await bundle("src/lib/arcade/mission.ts", "mystery-mission");
  const src = (rel) => readFileSync(resolve(repo, rel), "utf8");
  const kid = [{ id: "kid", name: "Linh" }];
  const choices = { shift: 0, answers: "quiet", clock: "auto" };

  eq("ten questions: the small hotel, two locks a clue", G.fitGates(10, 10, 2, true), { size: 32, rounds: 5, locks: 2 });
  eq("fewer than ten: one lock a clue", [5, 6, 7, 8, 9].map((g) => G.fitGates(10, g, 2, true).locks), [1, 1, 1, 1, 1]);
  eq("three questions still make a solo game", G.fitGates(3, 5, 1, true), { size: 32, rounds: 5, locks: 1 });
  ok("a solo game never asks more questions than the mission gave it", [0, 1, 2, 3].every((band) => [3, 4, 5, 7, 10, 30].every((n) => [1, 3, 5, 8, 10].every((g) => {
    const f = G.fitGates(n, g, band, true);
    return f.size === 32 && f.rounds * f.locks <= Math.max(g, 5);
  }))));
  eq("the class screen is sized as before", [G.fitGates(30, 8, 2).size, G.fitGates(30, 12, 2).size, G.fitGates(30, 8, 0).size], [64, 128, 32]);

  /** A whole game as the child's page starts it (Missions.tsx): one player, one crew, the mission's plan and questions. */
  function solo(seed, level, { skill = 1, read = 1, set = null } = {}) {
    const m = M.missionSetup(level, choices, set ?? setFor(L.bandFor(level)), false);
    const f = G.fitGates(m.questions.length, m.gates, m.plan.band, true);
    const rand = J.rng(seed * 104729 + 7);
    let s = G.begin(G.start({ players: kid, crews: 1, questions: m.questions, plan: m.plan, seed, size: f.size, locks: f.locks }));
    let doubles = 0, most = 0;
    for (let i = 0; i < 600 && s.phase !== "podium"; i++) {
      if (s.phase === "lock") {
        const t = s.current;
        if (t.double) doubles++;
        if (t.claim && !t.claim.ruled) { const right = t.claim.trick ? "trick" : "trust"; s = G.rule(s, rand() < skill ? right : right === "trick" ? "trust" : "trick"); }
        else s = G.resolve(s, rand() < skill ? { ok: true, tryNo: rand() < 0.8 ? 1 : 2, together: false, by: "tap" } : { ok: false, tryNo: 2, together: false, by: "tap" });
      } else if (s.phase === "clue") {
        const good = rand() < read;
        s = s.clue.accuse ? G.accuse(s, good ? s.cast.culprit : s.still.find((id) => id !== s.cast.culprit)) : G.release(s, good ? !s.clue.value : s.clue.value);
      } else s = G.proceed(s);
      most = Math.max(most, s.crews[0].gems - G.HOME.gemsPerQuestion * Math.max(1, new Set(s.log.map((l) => l.q)).size));
    }
    return { s, m, f, doubles, over: most };
  }

  {
    const { s, m } = solo(3, 5);
    const sum = G.summary(s);
    ok("the mission's plan is a solo plan, and its questions are ones a child can be asked alone", m.plan.solo === true && m.questions.length >= 3);
    eq("a perfect solo game: caught, three stars", [s.phase, s.ending, G.classStars(s)], ["podium", "caught", 3]);
    eq("one crew, and its one detective is the child", [s.crews.length, s.crews[0].riders.map((r) => r.id)], [1, ["kid"]]);
    eq("what the page saves: every question asked once, all right", [sum.asked, sum.right, sum.crews.length], [s.asked, s.asked, 1]);
  }
  {
    let games = 0, bad = "";
    for (const level of [0, 1, 3, 5, 7, 9]) for (let seed = 1; seed <= 25; seed++) for (const [skill, read] of [[1, 1], [0.7, 0.7], [0.3, 0.4]]) {
      const { s, m, f, doubles, over } = solo(seed, level, { skill, read });
      const sum = G.summary(s);
      const gems = sum.crews.reduce((n, c) => n + c.gems, 0);
      games++;
      if (s.phase !== "podium") bad ||= `level ${level} seed ${seed}: stuck in ${s.phase}`;
      else if (s.size !== 32 || s.crews.length !== 1) bad ||= `level ${level} seed ${seed}: ${s.size} guests, ${s.crews.length} crews`;
      else if (s.asked > Math.max(m.gates, 5) || s.asked !== f.rounds * f.locks && s.ending === "caught") bad ||= `level ${level} seed ${seed}: asked ${s.asked} of ${m.gates}`;
      else if (sum.asked < 1 || sum.right > sum.asked) bad ||= `level ${level} seed ${seed}: asked ${sum.asked}, right ${sum.right}`;
      else if (gems > G.HOME.gemsPerQuestion * sum.asked || over > 0) bad ||= `level ${level} seed ${seed}: ${gems} gems for ${sum.asked} questions`;
      else if (doubles) bad ||= `level ${level} seed ${seed}: a double with nobody to catch up with`;
      else if (L.bandFor(level) === 0 && s.ending !== "caught") bad ||= `level ${level} seed ${seed}: the youngest lost the culprit`;
      else if (s.tone === "murder") bad ||= `level ${level} seed ${seed}: the murder story without being asked for`;
    }
    ok(`${games} solo games at every level end on the podium, within the mission and within what the database keeps`, !bad, bad);
  }
  {
    // three hard questions and five clues: more gems than the database keeps for three questions, so the screen holds them
    const hard = setFor(3).slice(0, 3).map((q) => ({ ...q, level: 3 }));
    const { s } = solo(5, 9, { set: hard });
    const sum = G.summary(s);
    ok("the screen never shows a child more gems than are kept", s.ending === "caught" && sum.crews[0].gems <= G.HOME.gemsPerQuestion * sum.asked, `${sum.crews[0].gems} for ${sum.asked}`);
    let c = G.begin(G.start({ players, crews: 1, questions: hard, plan: L.planFor(9), seed: 5, size: 32, locks: 1 }));
    for (let i = 0; i < 400 && c.phase !== "podium"; i++) {
      if (c.phase === "lock") c = c.current.claim && !c.current.claim.ruled ? G.rule(c, c.current.claim.trick ? "trick" : "trust") : G.resolve(c, { ok: true, tryNo: 1, together: false });
      else if (c.phase === "clue") c = c.clue.accuse ? G.accuse(c, c.cast.culprit) : G.release(c, !c.clue.value);
      else c = G.proceed(c);
    }
    ok("on the class screen the same game is not held back", c.crews[0].gems > sum.crews[0].gems, `${c.crews[0].gems} against ${sum.crews[0].gems}`);
  }
  {
    eq("the murder story follows the same rule at home: only a class whose own level is in the two top bands", [G.storyFor(2, 2), G.storyFor(3, 3), G.storyFor(2, 1), G.storyFor(2, null), G.storyFor(1, 3)], ["murder", "murder", "thriller", "thriller", "spooky"]);
    const mode = src("src/components/arcade/modes/midnight_guest.mode.ts");
    ok("the mode says it plays at home, so only a teacher's mission puts it on a child's page", /places: \["class", "home"\]/.test(mode));
    const screen = src("src/components/arcade/mystery/MidnightGuest.tsx");
    ok("every question still goes through the arcade's own card", /<QuestionGate/.test(screen));
    const hints = screen.split("\n").filter((l) => /Teacher:/.test(l) && !/^\s*(\*|\/\/)/.test(l));
    ok("every teacher's hint is taken away when a child plays alone", hints.length >= 6 && hints.every((l) => /solo/.test(l)), hints.filter((l) => !/solo/.test(l)).join(" | ").slice(0, 300));
    ok("no line names a crew to a child alone", screen.split("\n").filter((l) => /crew\??\.name|c\.name/.test(l)).every((l) => /solo/.test(l)));
    ok("the clue can be heard with a button, not only the teacher's H key", /data-solo="hear"/.test(screen) && /onClick=\{hear\}/.test(screen));
    ok("the solo game is the small hotel", /fitGates\(p\.questions\.length, p\.gates, p\.plan\.band, !!p\.plan\.solo\)/.test(screen));
    ok("an upright phone gets its own hall", /data-tall=/.test(screen) && /\.mg-root\[data-tall="true"\] \.hb-panel/.test(src("src/components/arcade/mystery/midnight.css")));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
