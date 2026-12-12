/**
 * Pure Excel (.xlsx) workbook builder for Admin > Fix it > Parent report pages.
 * Generates two sheets:
 *   1. "By family": one row per family (siblings combined) with their private links, status, and ready-to-paste Zalo message.
 *   2. "By child":  one row per student with their individual report link and connection counts.
 */
import { familyShareText } from "./parentAlerts";
import { batchOpened, namesList, sendBatches, type LinkRow } from "./parentLinkGroups";

export type SignupMode = "pin" | "link" | "off" | null;

export interface ParentLinksWorkbookData {
  familyRows: string[][];
  childRows: string[][];
}

function classListOf(r: LinkRow): string[] {
  if (Array.isArray(r.classes) && r.classes.length) {
    return r.classes.map((c) => c.name.trim()).filter(Boolean);
  }
  return String(r.class_names ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function uniqueClasses(rows: LinkRow[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    for (const name of classListOf(r)) {
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(name);
    }
  }
  return out.sort((a, b) => a.localeCompare(b, "vi", { sensitivity: "base", numeric: true })).join(", ");
}

function familyStatus(batch: LinkRow[]): string {
  if (batch.some((r) => (r.phones ?? 0) > 0)) return "Alerts on";
  if (batchOpened(batch)) return "Opened";
  if (batch.some((r) => !!r.last_seen_at)) return "Partly opened";
  return "Not opened yet";
}

function stripTrailingSlash(origin: string): string {
  return origin.replace(/\/+$/, "");
}

/** Build the table rows for both "By family" and "By child" sheets. */
export function buildParentLinksWorkbookRows(
  rows: LinkRow[],
  links: Map<string, string>,
  origin: string,
  signupMode: SignupMode = null,
): ParentLinksWorkbookData {
  const base = stripTrailingSlash(origin);
  const urlFor = (studentId: string, fallbackToken: string | null) => {
    const token = links.get(studentId) ?? fallbackToken ?? "";
    return token ? `${base}/r/${token}` : "";
  };

  const familyHeader = ["Family", "Children", "Classes", "Report link(s)", "Status", "Ready-to-send Zalo message"];
  const familyRows: string[][] = [familyHeader];

  for (const batch of sendBatches(rows)) {
    const familyLabel = batch.map((r) => (r.family_name ?? "").trim()).find(Boolean) || "No family on record";
    const children = namesList(batch.map((r) => r.full_name));
    const classes = uniqueClasses(batch);
    const kids = batch
      .map((r) => ({ name: r.full_name, url: urlFor(r.student_id, r.token) }))
      .filter((k) => k.name && k.url);

    const linksCell = kids.length > 1
      ? kids.map((k) => `${k.name}: ${k.url}`).join("\n")
      : kids[0]?.url ?? "";
    const shareMessage = kids.length ? familyShareText(kids, undefined, { signup: signupMode }) : "";

    familyRows.push([
      familyLabel,
      children,
      classes,
      linksCell,
      familyStatus(batch),
      shareMessage,
    ]);
  }

  const childHeader = ["Child", "Family", "Classes", "Report link", "Opened", "Phone alerts", "Signed in phones"];
  const sortedChildren = [...rows].sort((a, b) => {
    const fa = (a.family_name ?? "").trim() || "\uffff";
    const fb = (b.family_name ?? "").trim() || "\uffff";
    const byFam = fa.localeCompare(fb, "vi", { sensitivity: "base", numeric: true });
    if (byFam !== 0) return byFam;
    return a.full_name.localeCompare(b.full_name, "vi", { sensitivity: "base", numeric: true });
  });

  const childRows: string[][] = [childHeader];
  for (const r of sortedChildren) {
    childRows.push([
      r.full_name,
      (r.family_name ?? "").trim() || "No family on record",
      uniqueClasses([r]),
      urlFor(r.student_id, r.token),
      r.last_seen_at ? "Yes" : "No",
      String(r.phones ?? 0),
      String(r.signed_phones ?? 0),
    ]);
  }

  return { familyRows, childRows };
}

const xmlEsc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const colName = (idx: number): string => {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

function worksheetXml(rows: readonly (readonly string[])[], widths: readonly number[]): string {
  const cols = widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");
  const body = rows
    .map((row, ri) => {
      const cells = row
        .map((val, ci) => {
          if (!val) return "";
          return `<c r="${colName(ci)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
        })
        .filter(Boolean)
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<cols>${cols}</cols>` +
    `<sheetData>${body}</sheetData>` +
    `</worksheet>`
  );
}

/** Generate a formatted `.xlsx` workbook listing every family and their private report link(s). */
export async function buildParentLinksXlsx(
  rows: LinkRow[],
  links: Map<string, string>,
  origin: string,
  signupMode: SignupMode = null,
): Promise<Uint8Array> {
  const { familyRows, childRows } = buildParentLinksWorkbookRows(rows, links, origin, signupMode);
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `</Types>`,
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
      `</Relationships>`,
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>` +
      `<sheet name="By family" sheetId="1" r:id="rId1"/>` +
      `<sheet name="By child" sheetId="2" r:id="rId2"/>` +
      `</sheets></workbook>`,
  );

  zip.file("xl/worksheets/sheet1.xml", worksheetXml(familyRows, [24, 28, 22, 54, 16, 68]));
  zip.file("xl/worksheets/sheet2.xml", worksheetXml(childRows, [24, 24, 22, 48, 10, 14, 16]));

  return zip.generateAsync({ type: "uint8array" });
}
