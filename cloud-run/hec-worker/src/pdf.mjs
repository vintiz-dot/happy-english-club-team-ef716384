/**
 * Pure minimal A4 PDF writer (zero external npm dependencies, instant Cloud Run execution).
 * Renders clean multi-page PDF documents for lesson packs, vocabulary lists, reports, and
 * parent access cards without launching headless Chromium or touching Supabase.
 */

function escapePdfText(s) {
  return String(s ?? "")
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(text, maxChars = 84) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Builds a valid multi-page A4 PDF Buffer from `{ title, subtitle, sections }`.
 * Each section: `{ heading?: string, paragraphs?: string[], bullets?: string[] }`.
 */
export function buildSimplePdfBuffer(doc) {
  const title = String(doc?.title || "Happy English Club").slice(0, 120);
  const subtitle = String(doc?.subtitle || "").slice(0, 160);
  const sections = Array.isArray(doc?.sections) ? doc.sections : [];

  // Flatten into styled rows: { text, size, bold, gap }
  const rows = [{ text: title, size: 18, bold: true, gap: 24 }];
  if (subtitle) rows.push({ text: subtitle, size: 11, bold: false, gap: 18 });
  rows.push({ text: "", size: 10, bold: false, gap: 10 });

  for (const sec of sections) {
    if (sec?.heading) {
      for (const l of wrapLine(sec.heading, 72)) {
        rows.push({ text: l, size: 13, bold: true, gap: 18 });
      }
    }
    for (const p of Array.isArray(sec?.paragraphs) ? sec.paragraphs : []) {
      for (const l of wrapLine(p, 86)) {
        rows.push({ text: l, size: 10.5, bold: false, gap: 14 });
      }
      rows.push({ text: "", size: 8, bold: false, gap: 6 });
    }
    for (const b of Array.isArray(sec?.bullets) ? sec.bullets : []) {
      const wrapped = wrapLine(`- ${b}`, 84);
      for (const l of wrapped) {
        rows.push({ text: l, size: 10.5, bold: false, gap: 14 });
      }
    }
    rows.push({ text: "", size: 8, bold: false, gap: 8 });
  }

  // Paginate onto A4 (595 x 842 pt, 50pt margins)
  const pages = [];
  let curPage = [];
  let y = 785;
  for (const r of rows) {
    if (y - r.gap < 55) {
      pages.push(curPage);
      curPage = [];
      y = 785;
    }
    if (r.text) curPage.push({ ...r, y });
    y -= r.gap;
  }
  if (curPage.length || !pages.length) pages.push(curPage);

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs of (Page, Content)
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  addObj("<< /Type /Catalog /Pages 2 0 R >>"); // 1
  addObj(""); // 2 placeholder for Pages
  addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); // 3
  addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); // 4

  const pageIds = [];
  for (let pi = 0; pi < pages.length; pi++) {
    const ops = ["BT"];
    for (const item of pages[pi]) {
      const font = item.bold ? "/F2" : "/F1";
      ops.push(`${font} ${item.size} Tf`);
      ops.push(`1 0 0 1 50 ${item.y} Tm`);
      ops.push(`(${escapePdfText(item.text)}) Tj`);
    }
    ops.push("/F1 9 Tf");
    ops.push(`1 0 0 1 50 28 Tm`);
    ops.push(`(${escapePdfText(`Happy English Club  |  Page ${pi + 1} of ${pages.length}`)}) Tj`);
    ops.push("ET");
    const stream = ops.join("\n");
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  // Serialize PDF with accurate xref table
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}
