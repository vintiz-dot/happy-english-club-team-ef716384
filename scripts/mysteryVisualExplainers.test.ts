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
} from "../src/components/arcade/mystery/ClueVideoScenes";

const ROOT = resolve(import.meta.dir, "..");
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const BANNED_VIOLENCE_RE = /\b(blood|dead|kill|murder|knife|gun|weapon|corpse|stab)\b/i;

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

  test("Remotion explainer compositions and player have zero emoji and zero violence words", () => {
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
  });

  test("all four Remotion explainer compositions and dimensions are exported", () => {
    expect(EXPLAIN_W).toBe(840);
    expect(EXPLAIN_H).toBe(380);
    expect(EXPLAIN_FPS).toBe(30);
    expect(HOWTO_FRAMES).toBeGreaterThan(60);
    expect(CLUE_FRAMES).toBeGreaterThan(60);
    expect(PROOF_FRAMES).toBeGreaterThan(60);
    expect(typeof MidnightHowToScene).toBe("function");
    expect(typeof MidnightClueExplainScene).toBe("function");
    expect(typeof CaseFilesHowToScene).toBe("function");
    expect(typeof CaseFilesProofScene).toBe("function");
  });
});
