import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { readRows, readXlsx, sheetXmlRows, xlsxRows } from "../src/lib/arcade/sheet";
import { buildModeTemplateXlsx, modeTemplateFit, templateSpecFor } from "../src/lib/arcade/templates";

const MODE_IDS = [
  "crew_run",
  "lane_dash",
  "boom_shot",
  "keep",
  "arena",
  "spell_vault",
  "midnight_guest",
  "case_files",
];

describe("mode-specific spreadsheet templates", () => {
  test("every game mode generates a valid .xlsx with tailored columns and zero-error Examples sheet", async () => {
    for (const id of MODE_IDS) {
      const spec = templateSpecFor(id);
      const bytes = await buildModeTemplateXlsx(id);

      const sheet1Rows = await xlsxRows(bytes);
      expect(sheet1Rows[0]).toEqual([...spec.columns]);
      expect(sheet1Rows[1]).toEqual([...spec.notesRow]);

      const blankResult = await readXlsx(bytes);
      expect(blankResult.questions).toEqual([]);
      expect(blankResult.problems[0]?.message).toMatch(/no questions under the header/i);

      const zip = await JSZip.loadAsync(bytes);
      const sheet2Xml = await zip.file("xl/worksheets/sheet2.xml")!.async("string");
      const sheet2Rows = sheetXmlRows(sheet2Xml, []);
      const parsed = readRows(sheet2Rows);

      expect(parsed.problems).toEqual([]);
      expect(parsed.questions.length).toBe(spec.examples.length);

      const fit = modeTemplateFit(id, parsed.questions);
      expect(fit.total).toBe(spec.examples.length);
      expect(fit.ready).toBeGreaterThan(0);
    }
  });

  test("Spell Vault template examples all become valid 3-10 letter hidden words", async () => {
    const bytes = await buildModeTemplateXlsx("spell_vault");
    const zip = await JSZip.loadAsync(bytes);
    const sheet2Xml = await zip.file("xl/worksheets/sheet2.xml")!.async("string");
    const parsed = readRows(sheetXmlRows(sheet2Xml, []));
    const fit = modeTemplateFit("spell_vault", parsed.questions);
    expect(fit.ready).toBe(parsed.questions.length);
    expect(fit.note).toContain("ready for Spell Vault");
  });

  test("Midnight Guest template examples all carry Trap answers and explanations", async () => {
    const bytes = await buildModeTemplateXlsx("midnight_guest");
    const zip = await JSZip.loadAsync(bytes);
    const sheet2Xml = await zip.file("xl/worksheets/sheet2.xml")!.async("string");
    const parsed = readRows(sheetXmlRows(sheet2Xml, []));
    expect(parsed.questions.every((q) => !!q.trap && !!q.trapWhy)).toBe(true);
  });
});
