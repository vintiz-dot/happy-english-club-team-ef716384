import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TRAITS } from "../src/lib/arcade/mystery/cast";
import { traitTag } from "../src/components/arcade/mystery/ClueVisuals";
import {
  CLUE_FRAMES,
  CaseFilesHowToScene,
  CaseFilesProofScene,
  EXPLAIN_FPS,
  EXPLAIN_H,
  EXPLAIN_W,
  HOWTO_FRAMES,
  MidnightClueExplainScene,
  MidnightHowToScene,
  PROOF_FRAMES,
  resolveTrailerCopy,
} from "../src/components/arcade/mystery/ClueVideoScenes";

const ROOT = resolve(import.meta.dir, "..");
const EMOJI_RE = /\p{Extended_Pictographic}/u;
// Graphic violence words are never allowed anywhere (even in the oldest-classes murder cover).
const BANNED_VIOLENCE_RE = /\b(blood|kill|knife|gun|weapon|corpse|stab)\b/i;
// Harmless covers must never say dead or murder.
const HARMLESS_FORBIDDEN_RE = /\b(dead|murder)\b/i;

describe("Midnight Guest & Case Files visual explainers", () => {
  test("every trait provides distinct positive and negative ESL tags across bands 0-3", () => {
    for (const band of [0, 1, 2, 3]) {
      for (const trait of TRAITS) {
        const pos = traitTag(trait, true, band);
        const neg = traitTag(trait, false, band);
        expect(pos.length).toBeGreaterThan(2);
        expect(neg.length).toBeGreaterThan(2);
        expect(pos).not.toBe(neg);
      }
      expect(traitTag("item", true, band)).toBe(band <= 1 ? "LAMP" : "LANTERN");
      expect(traitTag("item", false, band)).toBe("UMBRELLA");
    }
  });

  test("Remotion explainer compositions and player have zero emoji and zero graphic violence words", () => {
    const files = [
      "src/components/arcade/mystery/ClueVisuals.tsx",
      "src/components/arcade/mystery/ClueVideoScenes.tsx",
      "src/components/arcade/mystery/ClueVideoPlayer.tsx",
    ];
    for (const rel of files) {
      const text = readFileSync(resolve(ROOT, rel), "utf8");
      const codeOnly = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(EMOJI_RE.test(text)).toBe(false);
      expect(BANNED_VIOLENCE_RE.test(codeOnly)).toBe(false);
    }
    // Harmless trailer covers for both Midnight Guest and Case Files never mention dead/murder.
    for (const gameKind of ["midnight", "casefiles"] as const) {
      const harmless = resolveTrailerCopy({ solo: false, gameKind, isMurder: false });
      const blob = [harmless.title, harmless.tagline, harmless.blackoutTitle, harmless.blackoutLine, harmless.goalTitle, ...harmless.acts].join(" ");
      expect(HARMLESS_FORBIDDEN_RE.test(blob)).toBe(false);
    }
  });

  test("all four Remotion explainer compositions and dimensions are exported", () => {
    expect(EXPLAIN_W).toBe(840);
    expect(EXPLAIN_H).toBe(440);
    expect(EXPLAIN_FPS).toBe(30);
    expect(HOWTO_FRAMES).toBe(540);
    expect(CLUE_FRAMES).toBeGreaterThan(60);
    expect(PROOF_FRAMES).toBeGreaterThan(60);
    expect(typeof MidnightHowToScene).toBe("function");
    expect(typeof MidnightClueExplainScene).toBe("function");
    expect(typeof CaseFilesHowToScene).toBe("function");
    expect(typeof CaseFilesProofScene).toBe("function");
  });
});
