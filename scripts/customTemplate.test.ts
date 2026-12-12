import { describe, expect, test } from "bun:test";
import {
  buildMasterCustomTemplateXlsx,
  parseCustomConfig,
  readMasterWorkbookXlsx,
  summarizeCustomConfig,
} from "../src/lib/arcade/customTemplate";
import { resolveTrailerCopy } from "../src/components/arcade/mystery/ClueVideoScenes";

describe("Master Custom Game Template (.xlsx)", () => {
  test("builds one pre-filled 6-sheet workbook and round-trips every game aspect", async () => {
    const bytes = await buildMasterCustomTemplateXlsx();
    expect(bytes.byteLength).toBeGreaterThan(2500);

    const parsed = await readMasterWorkbookXlsx(bytes);
    expect(parsed.questions.length).toBeGreaterThanOrEqual(8);
    expect(parsed.custom).not.toBeNull();
    expect(parsed.suggestedTitle).toBe("Hotel Midnight: The Missing Moon Diamond");

    const cfg = parsed.custom!;
    expect(cfg.version).toBe(1);
    expect(cfg.setup.modeId).toBe("midnight_guest");
    expect(cfg.setup.storyTone).toBe("thriller");
    expect(cfg.setup.cityTheme).toBe("midnight");
    expect(cfg.setup.crewCount).toBe(3);
    expect(cfg.setup.crewNames?.length).toBe(4);
    expect(cfg.setup.thinkSeconds).toBe(4);
    expect(cfg.setup.questionSeconds).toBe(25);
    expect(cfg.setup.rounds).toBe(12);
    expect(cfg.setup.pointsPerRight).toBe(100);
    expect(cfg.setup.bonusPoints).toBe(50);
    expect(cfg.setup.readAloud).toBe(true);
    expect(cfg.setup.introActs?.length).toBe(4);
    expect(cfg.setup.introActs?.[0]).toContain("11:45 PM");

    // Midnight Guest cast & clues
    expect(cfg.mysterySuspects?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(cfg.mysteryClues?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(cfg.mysterySuspects?.[0].name).toBe("Lady Evelyn");

    // Case Files entries
    expect(cfg.caseEntries?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(cfg.caseEntries?.some((e) => e.recordType === "suspect" && e.isCulprit)).toBe(true);
    expect(cfg.caseEntries?.some((e) => e.recordType === "evidence")).toBe(true);
    expect(cfg.caseEntries?.some((e) => e.recordType === "contradiction")).toBe(true);

    // Spell Vault words
    expect(cfg.vaultWords?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(cfg.vaultWords?.[0].word).toBe("umbrella");

    // Action & Monsters
    expect(cfg.actionEntries?.length ?? 0).toBeGreaterThanOrEqual(4);

    // Summary & persistence round-trip
    const reparsed = parseCustomConfig(JSON.parse(JSON.stringify(cfg)));
    expect(reparsed).not.toBeNull();
    const summary = summarizeCustomConfig(reparsed);
    expect(summary.length).toBeGreaterThanOrEqual(5);
    expect(summary.some((s) => s.includes("GTA intro"))).toBe(true);
    expect(summary.some((s) => s.includes("Midnight Guest"))).toBe(true);
    expect(summary.some((s) => s.includes("Case Files"))).toBe(true);
    expect(summary.some((s) => s.includes("Spell Vault"))).toBe(true);
  });

  test("rejects invalid custom config shapes cleanly", () => {
    expect(parseCustomConfig(null)).toBeNull();
    expect(parseCustomConfig({})).toBeNull();
    expect(parseCustomConfig({ version: 2, setup: {} })).toBeNull();
  });

  test("GTA mystery trailer resolves custom story acts and respects murder vs harmless cover", () => {
    const harmless = resolveTrailerCopy({ solo: false, gameKind: "midnight", isMurder: false });
    expect(harmless.acts.join(" ").toLowerCase()).not.toContain("dead");
    expect(harmless.acts.length).toBe(4);

    const murder = resolveTrailerCopy({ solo: false, gameKind: "midnight", isMurder: true });
    expect(murder.acts[1].toLowerCase()).toContain("dead");

    const custom = resolveTrailerCopy({
      solo: false,
      gameKind: "casefiles",
      isMurder: false,
      storyTitle: "MYSTERY ON THE EXPRESS",
      introActs: ["Act 1 custom", "Act 2 custom", "Act 3 custom", "Act 4 custom"],
    });
    expect(custom.title).toBe("MYSTERY ON THE EXPRESS");
    expect(custom.acts[2]).toBe("Act 3 custom");
  });
});
