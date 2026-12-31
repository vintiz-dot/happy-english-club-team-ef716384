// Ready-made book sets for Oxford Discover 1-4 and Reach Higher 3.
// Verifies sheet round-trip, picture files on disk, Phase 1 age floor,
// Spell Vault word pairs, no emojis, and ready.ts lookup helpers.
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(
  n,
  JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`,
);

async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({
    entryPoints: [resolve(repo, rel)],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: out,
    logLevel: "silent",
    alias: { "@": resolve(repo, "src") },
  });
  return import(pathToFileURL(out).href);
}

const S = await bundle("src/lib/arcade/sheet.ts", "arcade-ready-sheet");
const SV = await bundle("src/lib/arcade/spellVault.ts", "arcade-ready-vault");
const R = await bundle("src/lib/arcade/ready.ts", "arcade-ready-lib");
const IDX = await bundle("src/content/arcadeSets/index.ts", "arcade-ready-idx");

const EMOJI = /\p{Extended_Pictographic}/u;
const PICTURE_RE = /^\/deck-photos\/[\w.-]+$/i;
const EXPECTED = { od1: 18, od2: 18, od3: 18, od4: 18, rh3: 8 };

console.log("ready sets: counts and unique ids");
{
  const entries = R.listReadySets();
  eq("5 books in metadata", R.READY_BOOKS.map((b) => b.key), ["od1", "od2", "od3", "od4", "rh3"]);
  eq("80 units across OD1-4 and RH3", entries.length, 80);
  for (const [book, count] of Object.entries(EXPECTED)) {
    eq(`${book} has ${count} units`, R.listReadySets(book).length, count);
    eq(`${book} sets match index`, (IDX.READY_SETS_BY_BOOK[book] ?? []).length, count);
  }
  ok("all 80 set ids are unique", new Set(entries.map((e) => e.id)).size === 80);
  ok("no ready set id is a UUID (so plays save setId: null)", entries.every((e) => !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(e.id)));
}

console.log("ready sets: sheet, pictures, Phase 1 floor, Spell Vault pairs, no emoji");
for (const meta of R.READY_BOOKS) {
  const sets = IDX.READY_SETS_BY_BOOK[meta.key];
  const badSheet = [];
  const badIds = [];
  const badPictures = [];
  const badExplain = [];
  const badPhase1 = [];
  const badEmoji = [];
  const badVault = [];

  for (const set of sets) {
    if (EMOJI.test(set.title)) badEmoji.push(set.id);
    const parsed = S.readRows(S.toRows(set.questions));
    if (parsed.problems.length > 0 || parsed.questions.length !== set.questions.length) {
      badSheet.push(`${set.id}: ${parsed.problems.map((p) => `${p.row}:${p.message}`).join("; ")}`);
    }

    const qIds = new Set();
    const chooseVocab = new Set();
    const sayVocab = new Set();
    const vaultWords = new Set();

    for (const q of set.questions) {
      if (qIds.has(q.id)) badIds.push(`${set.id}/${q.id}`);
      qIds.add(q.id);

      const texts = [q.q, q.answer, q.explain, q.trap ?? "", q.trapWhy ?? "", ...(q.accept ?? []), ...(q.options ?? [])];
      if (texts.some((t) => EMOJI.test(t))) badEmoji.push(`${set.id}/${q.id}`);

      if (q.type !== "talk" && q.type !== "act") {
        const wc = (q.explain ?? "").trim().split(/\s+/).filter(Boolean).length;
        if (wc === 0 || wc > 30 || q.explain.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
          badExplain.push(`${set.id}/${q.id}`);
        }
      }

      if (q.level === 1 && (q.by === "type" || q.by === "build" || q.type === "order")) {
        badPhase1.push(`${set.id}/${q.id}`);
      }

      if (q.picture) {
        if (!PICTURE_RE.test(q.picture) || !existsSync(resolve(repo, "public", q.picture.slice(1)))) {
          badPictures.push(`${set.id}/${q.id}:${q.picture}`);
        }
      }

      if (q.skill === "vocabulary") {
        const mc = /^w-([a-z]+)-c$/.exec(q.id);
        const ms = /^w-([a-z]+)-s$/.exec(q.id);
        if (mc) chooseVocab.add(mc[1]);
        if (ms) sayVocab.add(ms[1]);
        const ow = SV.oneWord(q.answer);
        if (ow) vaultWords.add(ow);
      }
    }

    const unpaired = [
      ...[...chooseVocab].filter((s) => !sayVocab.has(s)),
      ...[...sayVocab].filter((s) => !chooseVocab.has(s)),
    ];
    if (unpaired.length > 0 || vaultWords.size < 6 || SV.wordsFrom(set.questions).length < 6) {
      badVault.push(`${set.id}(unpaired=${unpaired.join(",")},words=${vaultWords.size})`);
    }
  }

  eq(`${meta.key}: all units pass sheet reader`, badSheet, []);
  eq(`${meta.key}: unique question ids per unit`, badIds, []);
  eq(`${meta.key}: all picture paths exist on disk`, badPictures, []);
  eq(`${meta.key}: all explanations valid and <= 30 words`, badExplain, []);
  eq(`${meta.key}: level 1 respects Phase 1 age floor`, badPhase1, []);
  eq(`${meta.key}: zero emojis`, badEmoji, []);
  eq(`${meta.key}: Spell Vault word pairs complete`, badVault, []);
}

console.log("ready.ts: lookup and curriculum mapping helpers");
{
  eq("getReadySet finds OD1 U1", R.getReadySet("od1-u01")?.id, "od1-u01");
  eq("getReadySet finds RH3 U8", R.getReadySet("rh3-u08")?.id, "rh3-u08");
  eq("getReadySet returns null for unknown or null", [R.getReadySet("unknown"), R.getReadySet(null)], [null, null]);

  eq("earlierReadyQuestions for unit 1 is empty", R.earlierReadyQuestions("od1-u01"), []);
  const u1Len = R.getReadySet("od2-u01").questions.length;
  const u2Len = R.getReadySet("od2-u02").questions.length;
  eq("earlierReadyQuestions for OD2 U3 combines U1 and U2 only", R.earlierReadyQuestions("od2-u03").length, u1Len + u2Len);
  eq("earlierReadyQuestions for unknown set is empty", R.earlierReadyQuestions("nope"), []);

  const u11 = R.getReadySet("od3-u11");
  eq("sent home the first time, a ready-made set has no copy yet", R.readyCopy(u11, []), null);
  eq("... the second time its copy is used", R.readyCopy(u11, [{ id: "x", title: u11.title, questions: [] }, { id: "mine", title: u11.title, questions: u11.questions }]), "mine");
  eq("... a copy the teacher changed is not", R.readyCopy(u11, [{ id: "mine", title: u11.title, questions: u11.questions.slice(1) }]), null);

  eq("curriculumToBookKey canonical labels", [
    R.curriculumToBookKey("Oxford Discover 2nd edition, Level 1"),
    R.curriculumToBookKey("Oxford Discover 2nd edition, Level 2"),
    R.curriculumToBookKey("Oxford Discover 2nd edition, Level 3"),
    R.curriculumToBookKey("Oxford Discover 2nd edition, Level 4"),
    R.curriculumToBookKey("Reach Higher, Level 3"),
    R.curriculumToBookKey("HEC IELTS Speaking & Listening, Year 1"),
  ], ["od1", "od2", "od3", "od4", "rh3", null]);

  eq("curriculumToBookKey legacy/empty labels", [
    R.curriculumToBookKey("Oxford Discover 2"),
    R.curriculumToBookKey("OD4"),
    R.curriculumToBookKey("Reach Higher 3"),
    R.curriculumToBookKey(null),
    R.curriculumToBookKey(""),
  ], ["od2", "od4", "rh3", null, null]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
