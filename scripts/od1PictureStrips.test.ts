import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { UNITS } from "../src/content/lessonDecks/index";
import { isOd1TimedTalk, talkPictureStrip } from "../src/lib/lessonDecks/pictures";

const ROOT = resolve(import.meta.dir, "..");

describe("Phase 2 item 2.3: OD1 60/45/30 s talks use a 3–4 picture strip", () => {
  test("every single OD1 timed talk across Units 1–18 has a numbered 3–4 verified real-photo strip", () => {
    const od1 = UNITS.filter((u) => u.curriculum === "oxford-discover-2e" && u.level === 1);
    expect(od1.length).toBe(18);

    let checkedTalks = 0;
    const problems: string[] = [];

    for (const u of od1) {
      const unitWords = [
        ...new Set(
          u.decks.flatMap((d) =>
            d.slides.flatMap((s) => (s.kind === "vocab" ? s.words.map((w) => w.word) : [])),
          ),
        ),
      ];
      for (const d of u.decks) {
        for (const s of d.slides) {
          if (s.kind !== "fluency") continue;
          if (!isOd1TimedTalk(s, u)) continue;
          checkedTalks++;
          const strip = talkPictureStrip(s, unitWords, u);
          if (strip.length < 3 || strip.length > 4) {
            problems.push(`${d.id} "${s.title}": got ${strip.length} pictures`);
          }
          const seen = new Set<string>();
          strip.forEach((item, idx) => {
            if (item.step !== idx + 1) problems.push(`${d.id}: bad step ${item.step}`);
            const key = item.word.toLowerCase();
            if (seen.has(key)) problems.push(`${d.id}: duplicate word ${item.word}`);
            seen.add(key);
            const diskPath = resolve(ROOT, "public", item.src.replace(/^\//, ""));
            if (!existsSync(diskPath)) problems.push(`${d.id}: missing photo ${item.src}`);
          });
        }
      }
    }

    expect(checkedTalks).toBeGreaterThanOrEqual(90);
    expect(problems).toEqual([]);
  });

  test("non-OD1 decks are not treated as OD1 timed talks", () => {
    const od2 = UNITS.find((u) => u.curriculum === "oxford-discover-2e" && u.level === 2);
    expect(od2).toBeDefined();
    expect(isOd1TimedTalk({ kind: "fluency", routine: "4-3-2" }, od2)).toBe(false);
  });
});
