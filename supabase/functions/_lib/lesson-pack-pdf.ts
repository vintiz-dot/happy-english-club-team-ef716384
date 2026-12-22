// Eco-friendly, duplex-ready A4 PDF generator for lesson packs sent directly to teachers on Zalo (owner, 22 Dec 2026).
//
// Design guarantees:
//   1. Eco-friendly: pure white paper (no toner-wasting tint), compact typography and margins so every child's Recall
//      check fits on ONE physical sheet of A4 (front & back = 2 PDF pages max).
//   2. Maximum 2 physical papers per child: Paper 1 = Recall check, Paper 2 = Optional unsubmitted Homework sheet (also
//      capped at 1 physical sheet = 2 PDF pages max, and only included when not submitted on the app).
//   3. Duplex-safe (`twoSided !== false`): every standalone document (cover, run sheet, answer key, each child's recall
//      sheet, each child's optional homework sheet, each spare) occupies an even number of PDF pages (inserting a clean
//      blank verso page after a 1-page document) so 2-sided printing NEVER prints Student B on the back of Student A.
//   4. Full Vietnamese typography: embeds Be Vietnam Pro Regular & Bold (.ttf from the site's /lesson-pack/fonts/, with
//      fallback to Google Fonts CDN and offline fallback to StandardFonts.Helvetica so rendering never fails).
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "https://esm.sh/pdf-lib@1.17.1";
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1";
import type { PaperDoc, PdfDocBlock, PdfDocItem } from "./lesson-pack-paper.ts";

const PAGE_W = 595.28; // A4 width in pt (210 mm)
const PAGE_H = 841.89; // A4 height in pt (297 mm)
const MARGIN_X = 32;
const MARGIN_TOP = 28;
const MARGIN_BOTTOM = 30;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const INK = rgb(0.08, 0.13, 0.24);
const SOFT = rgb(0.24, 0.29, 0.40);
const MUTED = rgb(0.42, 0.46, 0.56);
const GOLD = rgb(0.55, 0.43, 0.18);
const RULE = rgb(0.78, 0.80, 0.85);
const TRACE_GREY = rgb(0.70, 0.72, 0.76);
const ZEBRA = rgb(0.965, 0.97, 0.98);
const PAPER = rgb(1, 1, 1);

const CDN_FONT_BASE = "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro";

let cachedRegular: Uint8Array | null = null;
let cachedBold: Uint8Array | null = null;

async function fetchBytes(url: string, timeoutMs = 6000): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    return buf.byteLength > 1000 ? buf : null;
  } catch {
    return null;
  }
}

async function loadVietnameseFonts(siteBase?: string | null): Promise<{ regular: Uint8Array | null; bold: Uint8Array | null }> {
  if (cachedRegular && cachedBold) return { regular: cachedRegular, bold: cachedBold };
  const base = siteBase && /^https:\/\/[a-z0-9.-]+$/i.test(siteBase) ? siteBase.replace(/\/+$/, "") : "";
  const [reg, bld] = await Promise.all([
    cachedRegular ?? (base ? fetchBytes(`${base}/lesson-pack/fonts/BeVietnamPro-Regular.ttf`) : Promise.resolve(null))
      .then((b) => b ?? fetchBytes(`${CDN_FONT_BASE}/BeVietnamPro-Regular.ttf`)),
    cachedBold ?? (base ? fetchBytes(`${base}/lesson-pack/fonts/BeVietnamPro-Bold.ttf`) : Promise.resolve(null))
      .then((b) => b ?? fetchBytes(`${CDN_FONT_BASE}/BeVietnamPro-Bold.ttf`)),
  ]);
  if (reg) cachedRegular = reg;
  if (bld) cachedBold = bld;
  return { regular: reg, bold: bld };
}

/** Transliterates characters outside WinAnsi when running completely offline with StandardFonts.Helvetica. */
function toWinAnsiSafe(input: string): string {
  return input
    .replace(/[đ]/g, "d")
    .replace(/[Đ]/g, "D")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/•/g, "·")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function safeText(text: string, unicodeCapable: boolean): string {
  const singleLine = String(text ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!unicodeCapable) return toWinAnsiSafe(singleLine);
  // Strip control chars and surrogate emoji that Be Vietnam Pro does not carry so fontkit never throws.
  return singleLine.replace(/[\u0000-\u001F\u007F-\u009F\uD800-\uDFFF]/g, "");
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number, unicodeCapable: boolean): string[] {
  const clean = safeText(text, unicodeCapable);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let cur = "";
  const measure = (s: string) => {
    try { return font.widthOfTextAtSize(s, size); } catch { return s.length * size * 0.52; }
  };
  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (!cur || measure(candidate) <= maxWidth) {
      cur = candidate;
      if (measure(cur) > maxWidth) {
        // Oversized unbroken token (e.g. long URL): split by character budget.
        let chunk = "";
        for (const ch of cur) {
          if (chunk && measure(chunk + ch) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        cur = chunk;
      }
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export interface BuildPackPdfOptions {
  twoSided?: boolean;
  siteBase?: string | null;
  /** Optional pre-loaded TTF bytes (for offline tests without network). */
  fontRegular?: Uint8Array | null;
  fontBold?: Uint8Array | null;
  /** Skip network font fetch (e.g. fast offline unit tests). */
  offline?: boolean;
}

export interface BuiltPackPdf {
  bytes: Uint8Array;
  pages: number;
  physicalSheets: number;
  fileName: string;
}

export function packPdfFileName(className: string, isoDate: string, kind: "pack" | "run-sheet" = "pack"): string {
  const cls = String(className || "HEC").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "Class";
  const date = /^\d{4}-\d{2}-\d{2}/.test(String(isoDate || "")) ? String(isoDate).slice(0, 10) : "lesson";
  return `HEC-${cls}-${date}-${kind}.pdf`;
}

const KIND_LABEL: Record<PaperDoc["material"]["kind"], { teacher: string; student: string }> = {
  lesson: { teacher: "Lesson plan", student: "Lesson handout" },
  worksheet: { teacher: "Worksheet", student: "Worksheet" },
  assessment: { teacher: "Assessment", student: "Assessment" },
  homework: { teacher: "Homework", student: "Homework" },
};

export async function buildLessonPackPdf(
  docs: PaperDoc[],
  meta: { className: string; date: string; kind?: "pack" | "run-sheet" },
  opts: BuildPackPdfOptions = {},
): Promise<BuiltPackPdf> {
  if (!docs.length) throw new Error("No documents to render into PDF");

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${meta.className} · ${meta.date} — Happy English Club`);
  pdf.setProducer("Happy English Club");
  pdf.setCreator("Happy English Club Lesson Pack");

  let fontReg: PDFFont;
  let fontBold: PDFFont;
  let unicode = false;

  let regBytes = opts.fontRegular ?? null;
  let boldBytes = opts.fontBold ?? null;
  if (!regBytes && !boldBytes && !opts.offline) {
    const loaded = await loadVietnameseFonts(opts.siteBase);
    regBytes = loaded.regular;
    boldBytes = loaded.bold;
  }
  if (regBytes) {
    try {
      pdf.registerFontkit(fontkit);
      fontReg = await pdf.embedFont(regBytes, { subset: true });
      fontBold = boldBytes ? await pdf.embedFont(boldBytes, { subset: true }) : fontReg;
      unicode = true;
    } catch {
      fontReg = await pdf.embedFont(StandardFonts.Helvetica);
      fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
      unicode = false;
    }
  } else {
    fontReg = await pdf.embedFont(StandardFonts.Helvetica);
    fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  }

  // Cache embedded /deck-photos/ images across student sheets so 12 children's sheets fetch & embed each photo ONCE.
  const photoCache = new Map<string, PDFImage | null>();
  const siteOrigin = opts.siteBase && /^https:\/\/[a-z0-9.-]+$/i.test(opts.siteBase) ? opts.siteBase.replace(/\/+$/, "") : "";
  async function getPhoto(src: string): Promise<PDFImage | null> {
    if (opts.offline || !siteOrigin || !src.startsWith("/deck-photos/")) return null;
    if (photoCache.has(src)) return photoCache.get(src)!;
    const bytes = await fetchBytes(`${siteOrigin}${src}`, 4000);
    let img: PDFImage | null = null;
    if (bytes) {
      try {
        img = /\.png$/i.test(src) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      } catch {
        img = null;
      }
    }
    photoCache.set(src, img);
    return img;
  }

  const twoSided = opts.twoSided !== false;

  for (let docIdx = 0; docIdx < docs.length; docIdx++) {
    const doc = docs[docIdx];
    const teacher = doc.variant === "teacher";
    const isStudentSheet = doc.role === "sheet" || doc.role === "spare" || doc.role === "homework";
    // Strict eco cap: every student sheet (recall check or optional unsubmitted homework) fits on at most 1 physical
    // sheet of paper (2 A4 sides front & back).
    const maxPagesForDoc = isStudentSheet ? 2 : 4;
    const docPages: PDFPage[] = [];

    let page = pdf.addPage([PAGE_W, PAGE_H]);
    docPages.push(page);
    let y = PAGE_H - MARGIN_TOP;
    let capped = false;

    const textW = (t: string, f: PDFFont, sz: number) => {
      const s = safeText(t, unicode);
      if (!s) return 0;
      try { return f.widthOfTextAtSize(s, sz); } catch { return s.length * sz * 0.52; }
    };
    const drawStr = (t: string, x: number, py: number, f: PDFFont, sz: number, color = INK) => {
      const s = safeText(t, unicode);
      if (!s) return;
      try { page.drawText(s, { x, y: py, size: sz, font: f, color }); } catch {
        try { page.drawText(toWinAnsiSafe(s), { x, y: py, size: sz, font: f, color }); } catch { /* skip unencodable glyph */ }
      }
    };

    const nextPage = (): boolean => {
      if (docPages.length >= maxPagesForDoc) {
        capped = true;
        return false;
      }
      page = pdf.addPage([PAGE_W, PAGE_H]);
      docPages.push(page);
      y = PAGE_H - MARGIN_TOP - 10;
      // Running mini-header on page 2+
      drawStr("Happy English Club", MARGIN_X, PAGE_H - MARGIN_TOP + 2, fontBold, 7.5, MUTED);
      const rt = `${doc.material.title}${doc.material.studentName ? ` · ${doc.material.studentName}` : ""} · ${teacher ? "Teacher copy" : "Student copy"}`;
      const rtw = textW(rt, fontReg, 7.5);
      drawStr(rt, Math.max(MARGIN_X + 110, PAGE_W - MARGIN_X - rtw), PAGE_H - MARGIN_TOP + 2, fontReg, 7.5, MUTED);
      page.drawLine({ start: { x: MARGIN_X, y: PAGE_H - MARGIN_TOP - 2 }, end: { x: PAGE_W - MARGIN_X, y: PAGE_H - MARGIN_TOP - 2 }, thickness: 0.4, color: RULE });
      return true;
    };

    const ensure = (neededHeight: number): boolean => {
      if (capped) return false;
      if (y - neededHeight >= MARGIN_BOTTOM) return true;
      return nextPage();
    };

    // ---- Compact Document Header (Page 1) ----
    const copyLabel = teacher ? "TEACHER COPY" : "STUDENT COPY";
    const kindLabel = KIND_LABEL[doc.material.kind]?.[teacher ? "teacher" : "student"] ?? "Worksheet";
    drawStr("HAPPY ENGLISH CLUB", MARGIN_X, y - 9, fontBold, 9.5, INK);
    drawStr(doc.material.course, MARGIN_X, y - 20, fontReg, 8, SOFT);

    const badgeW = textW(copyLabel, fontBold, 7) + 12;
    const badgeX = PAGE_W - MARGIN_X - badgeW;
    if (teacher) {
      page.drawRectangle({ x: badgeX, y: y - 12, width: badgeW, height: 12, color: INK });
      drawStr(copyLabel, badgeX + 6, y - 9, fontBold, 7, PAPER);
    } else {
      page.drawRectangle({ x: badgeX, y: y - 12, width: badgeW, height: 12, borderColor: GOLD, borderWidth: 0.7, color: PAPER });
      drawStr(copyLabel, badgeX + 6, y - 9, fontBold, 7, GOLD);
    }
    const kindW = textW(kindLabel, fontBold, 9);
    drawStr(kindLabel, PAGE_W - MARGIN_X - kindW, y - 23, fontBold, 9, SOFT);
    y -= 28;

    page.drawLine({ start: { x: MARGIN_X, y }, end: { x: PAGE_W - MARGIN_X, y }, thickness: 0.75, color: GOLD });
    page.drawLine({ start: { x: MARGIN_X, y }, end: { x: MARGIN_X + 44, y }, thickness: 1.8, color: INK });
    y -= 15;

    // Document Title + Subtitle
    const titleLines = wrapLines(doc.material.title, fontBold, 14.5, CONTENT_W, unicode);
    for (const tl of titleLines.slice(0, 2)) {
      drawStr(tl, MARGIN_X, y, fontBold, 14.5, INK);
      y -= 17;
    }
    const subParts = [doc.material.subtitle, teacher && doc.material.scoreOutOf ? `Marked out of ${doc.material.scoreOutOf}` : ""].filter(Boolean).join(" · ");
    if (subParts) {
      for (const sl of wrapLines(subParts, fontReg, 8, CONTENT_W, unicode).slice(0, 2)) {
        drawStr(sl, MARGIN_X, y + 2, fontReg, 8, MUTED);
        y -= 11;
      }
    }
    y -= 3;

    // Student Name / Date / Score single-row bar
    if (!teacher && (doc.material.studentName || doc.material.nameLine || doc.material.scoreOutOf)) {
      const scoreBoxW = doc.material.scoreOutOf ? 76 : 0;
      const availW = CONTENT_W - (scoreBoxW ? scoreBoxW + 12 : 0);
      const dateW = 105;
      const nameW = availW - dateW - 14;

      drawStr("NAME", MARGIN_X, y - 8, fontBold, 6.8, MUTED);
      const nameValX = MARGIN_X + 28;
      if (doc.material.studentName) {
        drawStr(doc.material.studentName, nameValX + 2, y - 8, fontBold, 10.5, INK);
      }
      page.drawLine({ start: { x: nameValX, y: y - 11 }, end: { x: MARGIN_X + nameW, y: y - 11 }, thickness: 0.6, color: SOFT });

      const dateX = MARGIN_X + nameW + 14;
      drawStr("DATE", dateX, y - 8, fontBold, 6.8, MUTED);
      page.drawLine({ start: { x: dateX + 24, y: y - 11 }, end: { x: dateX + dateW, y: y - 11 }, thickness: 0.6, color: SOFT });

      if (doc.material.scoreOutOf) {
        const sx = PAGE_W - MARGIN_X - scoreBoxW;
        page.drawRectangle({ x: sx, y: y - 13, width: scoreBoxW, height: 17, borderColor: INK, borderWidth: 0.8, color: PAPER });
        drawStr("SCORE", sx + 5, y - 8, fontBold, 6.5, MUTED);
        drawStr(`/ ${doc.material.scoreOutOf}`, sx + scoreBoxW - textW(`/ ${doc.material.scoreOutOf}`, fontBold, 9.5) - 5, y - 8.5, fontBold, 9.5, INK);
      }
      y -= 20;
    }

    // ---- Content Blocks ----
    const renderQuestion = async (q: PdfDocItem, num: number, space: "line" | "box" | "none", indentX: number, availW: number) => {
      if (!ensure(22)) return;
      const numLabel = `${num}.`;
      drawStr(numLabel, indentX, y - 9, fontBold, 9, GOLD);
      const bodyX = indentX + 16;
      const bodyW = availW - 16;
      const qLines = wrapLines(q.q, fontReg, 9, bodyW, unicode);
      for (const ql of qLines) {
        if (!ensure(12)) return;
        drawStr(ql, bodyX, y - 9, fontReg, 9, INK);
        y -= 12;
      }

      // Pre-reader layouts
      if (q.layout === "trace" && q.model) {
        if (ensure(24)) {
          drawStr(q.model.split("").join(" "), bodyX + 4, y - 17, fontBold, 20, TRACE_GREY);
          y -= 23;
        }
      } else if (q.layout === "copy" && q.model) {
        if (ensure(20)) {
          drawStr(q.model, bodyX + 2, y - 13, fontBold, 14.5, INK);
          const mw = textW(q.model, fontBold, 14.5);
          page.drawLine({ start: { x: bodyX + mw + 18, y: y - 15 }, end: { x: bodyX + Math.min(bodyW, mw + 185), y: y - 15 }, thickness: 0.7, color: SOFT });
          y -= 20;
        }
      } else if (q.layout === "match" && (q.words ?? []).length) {
        const words = q.words ?? [];
        const pics = q.pictures ?? [];
        for (let i = 0; i < words.length; i++) {
          const pic = pics[i];
          const embedded = pic ? await getPhoto(pic.src) : null;
          const rowH = embedded ? 34 : 15;
          if (!ensure(rowH)) return;
          if (embedded) {
            page.drawImage(embedded, { x: bodyX, y: y - 31, width: 38, height: 28 });
          } else {
            const leftLabel = pic?.label ? (teacher ? `[${pic.label}]` : `Picture ${i + 1}`) : `Item ${i + 1}`;
            drawStr(leftLabel, bodyX, y - 10, fontReg, 8.5, SOFT);
          }
          page.drawCircle({ x: bodyX + 74, y: y - (embedded ? 17 : 7), size: 2, color: INK });
          page.drawCircle({ x: bodyX + 160, y: y - (embedded ? 17 : 7), size: 2, color: INK });
          drawStr(words[i], bodyX + 168, y - (embedded ? 20 : 10), fontBold, 10.5, INK);
          y -= rowH;
        }
      } else if (q.layout === "circle" && ((q.pictures ?? []).length || (q.words ?? []).length)) {
        if ((q.pictures ?? []).length) {
          const pics = q.pictures!;
          const imgs = await Promise.all(pics.map((p) => getPhoto(p.src)));
          const anyImg = imgs.some(Boolean);
          const rowH = anyImg ? 42 : 18;
          if (ensure(rowH)) {
            let cx = bodyX;
            for (let i = 0; i < pics.length; i++) {
              const im = imgs[i];
              const isKey = teacher && q.key && pics[i].label?.toLowerCase() === q.key.toLowerCase();
              if (im) {
                if (isKey) page.drawRectangle({ x: cx - 2, y: y - 37, width: 48, height: 36, borderColor: INK, borderWidth: 1.1 });
                page.drawImage(im, { x: cx, y: y - 35, width: 44, height: 32 });
                if (teacher && pics[i].label) drawStr(pics[i].label!, cx, y - 43, fontReg, 7, SOFT);
                cx += 64;
              } else {
                const lbl = pics[i].label || `Option ${i + 1}`;
                const w = textW(lbl, isKey ? fontBold : fontReg, 10.5) + 14;
                page.drawRectangle({ x: cx, y: y - 14, width: w, height: 15, borderColor: isKey ? INK : RULE, borderWidth: isKey ? 1.1 : 0.6 });
                drawStr(lbl, cx + 7, y - 10, isKey ? fontBold : fontReg, 10.5, INK);
                cx += w + 12;
              }
            }
            y -= anyImg && teacher ? 46 : rowH;
          }
        } else if ((q.words ?? []).length && ensure(18)) {
          let cx = bodyX;
          for (const w of q.words!) {
            const isKey = teacher && q.key && w.toLowerCase() === q.key.toLowerCase();
            const bw = textW(w, isKey ? fontBold : fontReg, 11) + 14;
            if (cx + bw > bodyX + bodyW && cx > bodyX) {
              y -= 18;
              if (!ensure(18)) return;
              cx = bodyX;
            }
            page.drawRectangle({ x: cx, y: y - 13, width: bw, height: 15, borderColor: isKey ? INK : RULE, borderWidth: isKey ? 1.2 : 0.5 });
            drawStr(w, cx + 7, y - 9.5, isKey ? fontBold : fontReg, 11, INK);
            cx += bw + 10;
          }
          y -= 17;
        }
      }

      // Tick-box options (choice / say / sentence listen)
      if ((q.options ?? []).length) {
        let cx = bodyX;
        let rowOpen = false;
        for (const opt of q.options!) {
          const optLines = wrapLines(opt, fontReg, 8.75, bodyW - 16, unicode);
          const firstLine = optLines[0] ?? "";
          const itemW = 12 + textW(firstLine, fontReg, 8.75) + 16;
          if (optLines.length > 1 || (rowOpen && cx + itemW > bodyX + bodyW)) {
            if (rowOpen) { y -= 13; rowOpen = false; }
            cx = bodyX;
          }
          if (!ensure(13)) return;
          page.drawRectangle({ x: cx, y: y - 8.5, width: 7.5, height: 7.5, borderColor: SOFT, borderWidth: 0.7, color: PAPER });
          if (optLines.length <= 1) {
            drawStr(firstLine, cx + 11, y - 8, fontReg, 8.75, SOFT);
            cx += itemW;
            rowOpen = true;
          } else {
            for (let li = 0; li < optLines.length; li++) {
              if (li > 0 && !ensure(11.5)) return;
              drawStr(optLines[li], cx + 11, y - 8, fontReg, 8.75, SOFT);
              y -= 11.5;
            }
            cx = bodyX;
            rowOpen = false;
          }
        }
        if (rowOpen) y -= 13;
      }

      // Student write-in space vs Teacher answer
      if (teacher && q.answer) {
        const ansLines = wrapLines(`Answer: ${q.answer}`, fontBold, 8.5, bodyW, unicode);
        for (const al of ansLines) {
          if (!ensure(11.5)) return;
          drawStr(al, bodyX, y - 8, fontBold, 8.5, GOLD);
          y -= 11.5;
        }
      } else if (!teacher && space === "line") {
        if (ensure(15)) {
          page.drawLine({ start: { x: bodyX, y: y - 12 }, end: { x: bodyX + bodyW, y: y - 12 }, thickness: 0.55, color: SOFT });
          y -= 15.5;
        }
      } else if (!teacher && space === "box") {
        if (ensure(36)) {
          page.drawRectangle({ x: bodyX, y: y - 34, width: bodyW, height: 32, borderColor: RULE, borderWidth: 0.6 });
          y -= 37;
        }
      }
      y -= 2.5;
    };

    const renderBlock = async (b: PdfDocBlock, idx: number) => {
      if (!ensure(28)) return;
      y -= 4;
      const numStr = String(idx + 1).padStart(2, "0");
      drawStr(numStr, MARGIN_X, y - 11, fontBold, 13, GOLD);
      const headX = MARGIN_X + 22;
      if (b.eyebrow) {
        drawStr(b.eyebrow.toUpperCase(), headX, y - 2, fontBold, 6.8, GOLD);
        y -= 9;
      }
      drawStr(b.heading, headX, y - 10, fontBold, 11, INK);

      if ((b.chips ?? []).length) {
        let chipRight = PAGE_W - MARGIN_X;
        for (const chip of [...(b.chips ?? [])].reverse()) {
          const cw = textW(chip, fontBold, 7) + 10;
          chipRight -= cw;
          if (chipRight > headX + textW(b.heading, fontBold, 11) + 8) {
            page.drawRectangle({ x: chipRight, y: y - 11.5, width: cw, height: 11, borderColor: GOLD, borderWidth: 0.5, color: PAPER });
            drawStr(chip, chipRight + 5, y - 8.5, fontBold, 7, SOFT);
            chipRight -= 4;
          }
        }
      }
      y -= 14;
      page.drawLine({ start: { x: MARGIN_X, y }, end: { x: PAGE_W - MARGIN_X, y }, thickness: 0.45, color: GOLD });
      y -= 6;

      const bodyX = MARGIN_X + 12;
      const bodyW = CONTENT_W - 12;

      for (const p of b.paragraphs ?? []) {
        for (const line of wrapLines(p, fontReg, 8.8, bodyW, unicode)) {
          if (!ensure(12)) return;
          drawStr(line, bodyX, y - 8.5, fontReg, 8.8, INK);
          y -= 12;
        }
        y -= 2;
      }

      for (const l of b.lists ?? []) {
        if (l.title) {
          if (!ensure(13)) return;
          drawStr(l.title, bodyX, y - 8.5, fontBold, 8.5, SOFT);
          y -= 12;
        }
        for (let li = 0; li < l.items.length; li++) {
          const itemLines = wrapLines(l.items[li], fontReg, 8.6, bodyW - 14, unicode);
          if (!itemLines.length) continue;
          if (!ensure(12)) return;
          if (l.style === "checks") {
            page.drawRectangle({ x: bodyX, y: y - 8.5, width: 7, height: 7, borderColor: SOFT, borderWidth: 0.65 });
          } else {
            const marker = l.style === "steps" ? `${li + 1}.` : "·";
            drawStr(marker, bodyX, y - 8.5, fontBold, 8.6, GOLD);
          }
          for (const il of itemLines) {
            if (!ensure(11.5)) return;
            drawStr(il, bodyX + 12, y - 8.5, fontReg, 8.6, INK);
            y -= 11.5;
          }
        }
        y -= 2;
      }

      if (b.table && b.table.head.length) {
        const cols = b.table.head.length;
        // Smart column widths for Run Sheet timeline vs Cover 4-col tick list vs generic tables
        const weights = cols === 4 && b.table.head[0] === "Time"
          ? [0.11, 0.08, 0.49, 0.32]
          : cols === 4 && b.table.head[1] === "Here"
            ? [0.36, 0.14, 0.36, 0.14]
            : Array.from({ length: cols }, () => 1 / cols);
        const colW = weights.map((w) => w * bodyW);
        if (!ensure(16)) return;
        let cx = bodyX;
        for (let ci = 0; ci < cols; ci++) {
          drawStr(b.table.head[ci].toUpperCase(), cx + 3, y - 8.5, fontBold, 7, MUTED);
          cx += colW[ci];
        }
        y -= 12;
        page.drawLine({ start: { x: bodyX, y }, end: { x: bodyX + bodyW, y }, thickness: 0.7, color: INK });

        for (let ri = 0; ri < b.table.rows.length; ri++) {
          const row = b.table.rows[ri];
          const wrappedCols = colW.map((w, ci) => wrapLines(row[ci] ?? "", fontReg, 8.3, w - 6, unicode));
          const maxLines = Math.max(1, ...wrappedCols.map((c) => c.length));
          const rowH = maxLines * 10.8 + 4;
          if (!ensure(rowH)) return;
          if (ri % 2 === 1) {
            page.drawRectangle({ x: bodyX, y: y - rowH, width: bodyW, height: rowH, color: ZEBRA });
          }
          let rcx = bodyX;
          for (let ci = 0; ci < cols; ci++) {
            const lines = wrappedCols[ci];
            for (let li = 0; li < lines.length; li++) {
              drawStr(lines[li], rcx + 3, y - 9.5 - li * 10.8, fontReg, 8.3, INK);
            }
            rcx += colW[ci];
          }
          y -= rowH;
          page.drawLine({ start: { x: bodyX, y }, end: { x: bodyX + bodyW, y }, thickness: 0.35, color: RULE });
        }
        y -= 3;
      }

      if (b.questions) {
        if (b.questions.instructions) {
          for (const il of wrapLines(b.questions.instructions, fontReg, 8, bodyW, unicode)) {
            if (!ensure(11)) return;
            drawStr(il, bodyX, y - 8, fontReg, 8, SOFT);
            y -= 11;
          }
          y -= 2;
        }
        for (let qi = 0; qi < b.questions.items.length; qi++) {
          await renderQuestion(b.questions.items[qi], qi + 1, b.questions.space, bodyX, bodyW);
          if (capped) return;
        }
      }

      if (b.writingLines && b.writingLines > 0) {
        if (teacher) {
          if (ensure(13)) {
            drawStr(`Writing space · ${b.writingLines} ruled lines on student copy`, bodyX, y - 9, fontReg, 8, MUTED);
            y -= 13;
          }
        } else {
          const lineStep = 17.5;
          for (let li = 0; li < b.writingLines; li++) {
            // On student sheets, stop gracefully at bottom of page 2 rather than overflowing to a 3rd page!
            if (docPages.length >= maxPagesForDoc && y - lineStep < MARGIN_BOTTOM) break;
            if (!ensure(lineStep)) break;
            page.drawLine({ start: { x: bodyX, y: y - 14 }, end: { x: bodyX + bodyW, y: y - 14 }, thickness: 0.5, color: RULE });
            y -= lineStep;
          }
        }
      }

      if (teacher && (b.teacher ?? []).length) {
        for (const tn of b.teacher!) {
          if (!ensure(22)) return;
          y -= 2;
          drawStr(`For the teacher — ${tn.title}`, bodyX + 6, y - 9, fontBold, 8.3, GOLD);
          y -= 12;
          for (const tl of tn.lines) {
            for (const wl of wrapLines(tl, fontReg, 8.3, bodyW - 12, unicode)) {
              if (!ensure(11)) return;
              drawStr(wl, bodyX + 6, y - 8, fontReg, 8.3, SOFT);
              y -= 11;
            }
          }
        }
      }
    };

    for (let bi = 0; bi < doc.material.blocks.length; bi++) {
      await renderBlock(doc.material.blocks[bi], bi);
      if (capped) break;
    }

    // Add page footers for every rendered page of this document
    for (let pi = 0; pi < docPages.length; pi++) {
      const p = docPages[pi];
      const footLeft = safeText(`Happy English Club · ${doc.material.course}`, unicode);
      const footRight = `${pi + 1} / ${docPages.length}`;
      p.drawLine({ start: { x: MARGIN_X, y: MARGIN_BOTTOM - 6 }, end: { x: PAGE_W - MARGIN_X, y: MARGIN_BOTTOM - 6 }, thickness: 0.35, color: RULE });
      try {
        p.drawText(footLeft, { x: MARGIN_X, y: MARGIN_BOTTOM - 16, size: 7.2, font: fontReg, color: MUTED });
        const rw = fontReg.widthOfTextAtSize(footRight, 7.2);
        p.drawText(footRight, { x: PAGE_W - MARGIN_X - rw, y: MARGIN_BOTTOM - 16, size: 7.2, font: fontReg, color: MUTED });
      } catch { /* ignore footer glyph fallback */ }
    }

    // Duplex padding: if 2-sided printing is on and this document ended on an odd page count (1 or 3), add a clean
    // blank back page before the next document so the next child/document starts on a brand-new physical sheet!
    if (twoSided && docPages.length % 2 === 1 && docIdx < docs.length - 1) {
      pdf.addPage([PAGE_W, PAGE_H]);
    }
  }

  const bytes = await pdf.save();
  const totalPages = pdf.getPageCount();
  const physicalSheets = twoSided ? Math.ceil(totalPages / 2) : totalPages;
  return {
    bytes,
    pages: totalPages,
    physicalSheets,
    fileName: packPdfFileName(meta.className, meta.date, meta.kind ?? "pack"),
  };
}
