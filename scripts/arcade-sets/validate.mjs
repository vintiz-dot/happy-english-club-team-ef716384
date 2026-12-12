#!/usr/bin/env node
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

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

const [S, SV, R, IDX] = await Promise.all([
  bundle("src/lib/arcade/sheet.ts", "validate-sheet"),
  bundle("src/lib/arcade/spellVault.ts", "validate-vault"),
  bundle("src/lib/arcade/ready.ts", "validate-ready"),
  bundle("src/content/arcadeSets/index.ts", "validate-index"),
]);

const EMOJI = /\p{Extended_Pictographic}/u;
const PICTURE_RE = /^\/deck-photos\/[\w.-]+$/i;
const EXPECTED_UNITS = { od1: 18, od2: 18, od3: 18, od4: 18, rh3: 8 };

const errors = [];
const fail = (scope, msg) => errors.push(`[${scope}] ${msg}`);

const seenSetIds = new Set();

for (const meta of R.READY_BOOKS) {
  const sets = IDX.READY_SETS_BY_BOOK[meta.key] ?? [];
  if (sets.length !== EXPECTED_UNITS[meta.key]) {
    fail(meta.key, `expected ${EXPECTED_UNITS[meta.key]} units, got ${sets.length}`);
  }

  let vaultWordsTotal = 0;
  let questionsTotal = 0;

  for (const set of sets) {
    questionsTotal += set.questions.length;
    if (seenSetIds.has(set.id)) fail(set.id, "duplicate set id");
    seenSetIds.add(set.id);

    if (EMOJI.test(set.title)) fail(set.id, "emoji in set title");

    const parsed = S.readRows(S.toRows(set.questions));
    for (const p of parsed.problems) {
      fail(set.id, `sheet row ${p.row}: ${p.message}`);
    }
    if (parsed.questions.length !== set.questions.length) {
      fail(set.id, `sheet round-trip kept ${parsed.questions.length} of ${set.questions.length}`);
    }

    const qIds = new Set();
    const chooseVocab = new Set();
    const sayVocab = new Set();
    const vaultWords = new Set();

    for (const q of set.questions) {
      if (qIds.has(q.id)) fail(set.id, `duplicate question id ${q.id}`);
      qIds.add(q.id);

      const texts = [q.q, q.answer, q.explain, q.trap ?? "", q.trapWhy ?? "", ...(q.accept ?? []), ...(q.options ?? [])];
      if (texts.some((t) => EMOJI.test(t))) fail(`${set.id}/${q.id}`, "emoji found in text");

      if (q.type !== "talk" && q.type !== "act") {
        const words = (q.explain ?? "").trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) fail(`${set.id}/${q.id}`, "missing explain");
        if (words.length > 30) fail(`${set.id}/${q.id}`, `explain has ${words.length} words (> 30)`);
        if (q.explain.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
          fail(`${set.id}/${q.id}`, "explain repeats answer");
        }
      }

      if (q.level === 1 && (q.by === "type" || q.by === "build" || q.type === "order")) {
        fail(`${set.id}/${q.id}`, `Phase 1 violation: level 1 has ${q.type} / by=${q.by}`);
      }

      if (q.picture) {
        if (!PICTURE_RE.test(q.picture)) {
          fail(`${set.id}/${q.id}`, `invalid local picture path: ${q.picture}`);
        } else {
          const diskPath = resolve(repo, "public", q.picture.slice(1));
          if (!existsSync(diskPath)) fail(`${set.id}/${q.id}`, `missing file on disk: public${q.picture}`);
        }
      }

      if (q.type === "choose") {
        if (q.options.length < 3 || q.options.length > 4) {
          fail(`${set.id}/${q.id}`, `choose options length ${q.options.length} (want 3-4)`);
        }
        const uniqueOpts = new Set(q.options.map((o) => o.trim().toLowerCase()));
        if (uniqueOpts.size !== q.options.length) fail(`${set.id}/${q.id}`, "duplicate choose options");
        if (!uniqueOpts.has(q.answer.trim().toLowerCase())) fail(`${set.id}/${q.id}`, "answer missing from options");
      }

      if (q.skill === "vocabulary") {
        const mChoose = /^w-([a-z]+)-c$/.exec(q.id);
        const mSay = /^w-([a-z]+)-s$/.exec(q.id);
        if (mChoose) chooseVocab.add(mChoose[1]);
        if (mSay) sayVocab.add(mSay[1]);
        const ow = SV.oneWord(q.answer);
        if (ow) vaultWords.add(ow);
      }
    }

    for (const slug of chooseVocab) {
      if (!sayVocab.has(slug)) fail(set.id, `vocab choose w-${slug}-c missing paired say w-${slug}-s`);
    }
    for (const slug of sayVocab) {
      if (!chooseVocab.has(slug)) fail(set.id, `vocab say w-${slug}-s missing paired choose w-${slug}-c`);
    }
    if (vaultWords.size < 6) {
      fail(set.id, `only ${vaultWords.size} Spell Vault words (want >= 6)`);
    }
    const vaultTargets = SV.wordsFrom(set.questions);
    if (vaultTargets.length < 6) {
      fail(set.id, `wordsFrom() extracted only ${vaultTargets.length} targets (want >= 6)`);
    }
    vaultWordsTotal += vaultWords.size;
  }

  console.log(`ok  ${meta.key.padEnd(4)}  ${sets.length} units  ${questionsTotal} questions  ${vaultWordsTotal} vault words`);
}

if (errors.length > 0) {
  console.error(`\n${errors.length} validation error(s):`);
  for (const e of errors.slice(0, 50)) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`\nAll ${seenSetIds.size} ready-made sets passed validation.`);
