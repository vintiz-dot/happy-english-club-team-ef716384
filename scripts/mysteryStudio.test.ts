import { describe, expect, it } from "bun:test";
import { checkCase } from "../src/lib/arcade/casefiles/check";
import { ask, available, begin, challenge, evidenceAsk, open, pass, proceed, resolve, said, start, timelineAsk, waiting, write } from "../src/lib/arcade/casefiles/engine";
import { planFor } from "../src/lib/arcade/levels";
import { buildMasterCustomTemplateXlsx, readMasterWorkbookXlsx } from "../src/lib/arcade/customTemplate";
import {
  TOPIC_BLUEPRINTS,
  blueprintFromCaseEntries,
  cloneBlueprint,
  compileBlueprintToCaseFile,
  validateBlueprint,
} from "../src/lib/arcade/mysteryStudio";
import type { Band } from "../src/lib/arcade/levels";

const PLAYERS = [
  { id: "p1", name: "An" },
  { id: "p2", name: "Binh" },
  { id: "p3", name: "Chi" },
  { id: "p4", name: "Dung" },
];

describe("Evidence-backed Customizable Mystery Studio", () => {
  it("compiles all 4 curriculum blueprints cleanly for every age band (0-3) and passes checkCase()", () => {
    for (const bp of TOPIC_BLUEPRINTS) {
      for (const band of [0, 1, 2, 3] as Band[]) {
        const file = compileBlueprintToCaseFile(bp, band, "theft");
        const problems = checkCase(file);
        expect(problems).toEqual([]);
        expect(file.cover).toBe("theft");
        expect(bp.starterQuestions?.length ?? 0).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("strictly gates the optional murder cover to bands 2-3 and only when the blueprint allows it", () => {
    const library = TOPIC_BLUEPRINTS.find((b) => b.id === "ela-story-ending")!;
    const museum = TOPIC_BLUEPRINTS.find((b) => b.id === "upper-museum-blackout")!;

    // Library blueprint disallows murder cover even for band 3
    expect(compileBlueprintToCaseFile(library, 3, "murder").cover).toBe("theft");

    // Museum blueprint allows murder cover ONLY for bands 2 and 3, never bands 0-1
    expect(compileBlueprintToCaseFile(museum, 0, "murder").cover).toBe("theft");
    expect(compileBlueprintToCaseFile(museum, 1, "murder").cover).toBe("theft");
    const m2 = compileBlueprintToCaseFile(museum, 2, "murder");
    const m3 = compileBlueprintToCaseFile(museum, 3, "murder");
    expect(m2.cover).toBe("murder");
    expect(m3.cover).toBe("murder");
    expect(checkCase(m2)).toEqual([]);
    expect(checkCase(m3)).toEqual([]);
  });

  it("validates custom teacher edits and catches unfair mysteries before saving", () => {
    const custom = cloneBlueprint(TOPIC_BLUEPRINTS[0]);
    custom.topic = "Grade 4 Habitats & Food Webs";
    custom.themeId = "science_lab";
    custom.title = "The Missing Pond Frog Model";
    custom.suspects[0].name = "Teacher Minh";
    // Long teacher sentence should auto-split cleanly for primary readability
    custom.suspects[0].publicAlibi =
      "I stayed inside the sunny science greenhouse all afternoon while watering every fern and recording temperatures in my green notebook.";

    expect(validateBlueprint(custom, 1)).toEqual([]);
    expect(validateBlueprint(custom, 0)).toEqual([]);

    // Now break fairness: clear the culprit -> validator must catch it!
    const broken = cloneBlueprint(custom);
    broken.evidence[1].clearsSuspectId = broken.suspects[0].id;
    expect(validateBlueprint(broken, 2).length).toBeGreaterThan(0);
  });

  it("compiles uploaded Master Excel Template Case Files Story sheets into a fair playable CaseFile", async () => {
    const bytes = await buildMasterCustomTemplateXlsx("Case Files");
    const parsed = await readMasterWorkbookXlsx(bytes);
    expect(parsed.custom?.caseEntries?.length).toBeGreaterThan(0);

    const bp = blueprintFromCaseEntries(parsed.custom?.setup, parsed.custom?.caseEntries);
    expect(bp).not.toBeNull();
    const compiled = compileBlueprintToCaseFile(bp!, 2, "theft");
    expect(checkCase(compiled)).toEqual([]);
  });

  it("plays a custom compiled blueprint all the way through engine.ts to podium cleanly", () => {
    const bp = TOPIC_BLUEPRINTS[1]; // Discovery Science Lab
    const file = compileBlueprintToCaseFile(bp, 2, "theft");
    let s = begin(
      start({
        players: PLAYERS,
        crews: 2,
        questions: bp.starterQuestions!,
        plan: planFor(4),
        file,
        gates: 8,
        seed: 42,
      }),
    );

    for (let step = 0; step < 300 && s.phase !== "podium"; step++) {
      if (s.phase === "lock") {
        s = resolve(s, { ok: true, tryNo: 1, together: false, by: "tap" });
      } else if (s.phase === "pick") {
        const w = waiting(s);
        if (w.length && !s.challenged) {
          s = challenge(s, w[0].statement, w[0].evidence);
        } else {
          const av = available(s);
          if (av.evidence.length) s = open(s, av.evidence[0].id);
          else if (av.questions.length) s = ask(s, av.questions[0].id);
          else s = proceed(s);
        }
      } else if (s.phase === "read") {
        const w = waiting(s);
        if (w.length && !s.challenged) s = challenge(s, w[0].statement, w[0].evidence);
        else s = pass(s);
      } else if (s.phase === "report") {
        if (s.step === "culprit") s = write(s, file.culprit);
        else if (s.step === "motive") s = write(s, file.motives.find((m) => m.suspect === file.culprit)!.id);
        else if (s.step === "alibi") s = write(s, file.alibi.right);
        else if (s.step === "evidence") s = write(s, file.supports.slice(0, evidenceAsk(s)));
        else if (s.step === "timeline") s = write(s, timelineAsk(s).map((t) => t.id));
      } else if (s.phase === "say") {
        s = said(s, { ok: true, tryNo: 1 });
      } else {
        s = proceed(s);
      }
    }

    expect(s.phase).toBe("podium");
    expect(s.ending).toBe("caught");
    expect(s.score?.stars).toBe(3);
  });
});
