import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import type { LinkRow } from "../src/lib/parentLinkGroups";
import { buildParentLinksWorkbookRows, buildParentLinksXlsx } from "../src/lib/parentLinksExport";

const SAMPLE: LinkRow[] = [
  {
    student_id: "s1",
    full_name: "Minh An",
    family_id: "fam-nguyen",
    family_name: "Gia đình Minh An & Bảo Nam",
    classes: [{ id: "c1", name: "Jupiter" }, { id: "c2", name: "Speaking Club" }],
    class_names: "Jupiter, Speaking Club",
    token: "tok-an",
    last_seen_at: "2026-12-11T09:00:00Z",
    phones: 1,
    last_alert_at: null,
    signed_phones: 1,
  },
  {
    student_id: "s2",
    full_name: "Bảo Nam",
    family_id: "fam-nguyen",
    family_name: "Gia đình Minh An & Bảo Nam",
    classes: [{ id: "c3", name: "Mercury" }],
    class_names: "Mercury",
    token: null,
    last_seen_at: null,
    phones: 0,
    last_alert_at: null,
    signed_phones: 0,
  },
  {
    student_id: "s3",
    full_name: "Chi Lan",
    family_id: "fam-tran",
    family_name: "Gia đình Chi Lan",
    classes: [{ id: "c1", name: "Jupiter" }],
    class_names: "Jupiter",
    token: "tok-lan",
    last_seen_at: "2026-12-12T08:00:00Z",
    phones: 0,
    last_alert_at: null,
    signed_phones: 0,
  },
  {
    student_id: "s4",
    full_name: "Đức Anh",
    family_id: null,
    family_name: null,
    classes: [],
    class_names: "",
    token: "tok-duc",
    last_seen_at: null,
    phones: 0,
    last_alert_at: null,
    signed_phones: 0,
  },
];

describe("parentLinksExport", () => {
  test("groups siblings into one family row with combined links & Zalo text, and lists every child on By child", () => {
    const links = new Map<string, string>([
      ["s1", "tok-an"],
      ["s2", "tok-nam"],
      ["s3", "tok-lan"],
      ["s4", "tok-duc"],
    ]);
    const { familyRows, childRows } = buildParentLinksWorkbookRows(SAMPLE, links, "https://app.hec.test/", "pin");

    expect(familyRows.length).toBe(4); // header + 3 batches
    const fam1 = familyRows[1];
    expect(fam1[0]).toBe("Gia đình Minh An & Bảo Nam");
    expect(fam1[1]).toBe("Minh An and Bảo Nam");
    expect(fam1[2]).toBe("Jupiter, Mercury, Speaking Club");
    expect(fam1[3]).toContain("Minh An: https://app.hec.test/r/tok-an");
    expect(fam1[3]).toContain("Bảo Nam: https://app.hec.test/r/tok-nam");
    expect(fam1[4]).toBe("Alerts on");
    expect(fam1[5]).toContain("https://app.hec.test/r/tok-an");
    expect(fam1[5]).toContain("mã PIN 4 số");

    const fam2 = familyRows[2];
    expect(fam2[3]).toBe("https://app.hec.test/r/tok-lan");
    expect(fam2[4]).toBe("Opened");

    const fam3 = familyRows[3];
    expect(fam3[0]).toBe("No family on record");
    expect(fam3[4]).toBe("Not opened yet");

    expect(childRows.length).toBe(5); // header + 4 children
    expect(childRows.slice(1).map((r) => r[0]).sort()).toEqual(["Bảo Nam", "Chi Lan", "Minh An", "Đức Anh"]);
  });

  test("generates a valid two-sheet .xlsx archive with properly escaped XML", async () => {
    const links = new Map<string, string>([
      ["s1", "tok-an"],
      ["s2", "tok-nam"],
      ["s3", "tok-lan"],
      ["s4", "tok-duc"],
    ]);
    const bytes = await buildParentLinksXlsx(SAMPLE, links, "https://app.hec.test", "link");
    const zip = await JSZip.loadAsync(bytes);

    const wb = await zip.file("xl/workbook.xml")?.async("string");
    expect(wb).toContain('name="By family"');
    expect(wb).toContain('name="By child"');

    const sheet1 = await zip.file("xl/worksheets/sheet1.xml")?.async("string");
    const sheet2 = await zip.file("xl/worksheets/sheet2.xml")?.async("string");
    expect(sheet1).toContain("Gia đình Minh An &amp; Bảo Nam");
    expect(sheet1).toContain("https://app.hec.test/r/tok-nam");
    expect(sheet2).toContain("https://app.hec.test/r/tok-lan");
  });
});
