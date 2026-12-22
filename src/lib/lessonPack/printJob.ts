// One lesson's papers, from the pack to the printer (owner, 10 Dec 2026). Used by the laptop's own timer
// (DesktopPrintAutopilot) and by "Print now" on the lesson's pack page; both end in the same record.
//
// Every page is an HEC Docs `lesson-material` document (docs/agents/files-docs-reception.md: every document the app
// makes goes through src/lib/hecDocs): made in this browser, printed by the HEC Classroom app on the printer chosen
// there. In a plain browser there is no silent printing: the page offers the same documents as PDFs instead.
import { downloadBlob, makeDocument, prepareHtml } from "@/lib/hecDocs";
import { desktopPrint, type PrintBridge } from "@/lib/desktop";
import { claimPrint, printDone, type Pack } from "./api";
import { buildPile, type PaperDoc } from "./paper";
import type { PrintDetail } from "./runSheet";

export interface PrintOutcome {
  state: "printed" | "nothing" | "failed" | "busy";
  detail: PrintDetail;
  /** One line a person can read. */
  said: string;
}

async function asHtml(doc: PaperDoc): Promise<{ title: string; html: string }> {
  const p = await prepareHtml("lesson-material", doc.material as unknown as Record<string, unknown>, { variant: doc.variant });
  return { title: doc.title, html: p.html };
}

/**
 * Claim the lesson for this laptop, print its pile, write down what happened. `force` is a person pressing Print now
 * (it may print a lesson again). Never throws for a printer's failure: that is an outcome.
 */
export async function printPack(pack: Pack, device: string, opts: { force?: boolean; byHand?: boolean; bridge?: PrintBridge | null } = {}): Promise<PrintOutcome> {
  const bridge = opts.bridge === undefined ? desktopPrint() : opts.bridge;
  const id = pack.data.session.id;
  if (!bridge) return { state: "failed", detail: {}, said: "This is not the HEC Classroom app, so it cannot print by itself." };
  const claim = await claimPrint(id, device, !!opts.force);
  if (!claim.ok) {
    const said = claim.why === "another_laptop" ? "Another laptop is printing this lesson now."
      : claim.why === "canceled" ? "This lesson is cancelled." : "This lesson's papers are already dealt with.";
    return { state: "busy", detail: {}, said };
  }
  const s = pack.data.settings;
  const pile = buildPile(pack.data, pack.sheet, { spare: s.spare_copies, runSheetOnPaper: s.run_sheet_on_paper });
  const hand = opts.byHand ? { by_hand: true } : {};
  if (!pile) {
    const why = pack.data.roster.length ? pack.data.prev.why ?? "no_quiz" : "no_children";
    const detail: PrintDetail = { why, ...hand };
    await printDone(id, device, "nothing", detail);
    return { state: "nothing", detail, said: pack.sheet.recall.why || "There is nothing to print for this lesson." };
  }
  let result;
  try {
    const docs = [];
    for (const d of pile.docs) docs.push(await asHtml(d));
    result = await bridge.run({ label: `${pack.sheet.className} ${pack.sheet.time}`, twoSided: s.two_sided, docs });
  } catch (e) {
    result = { ok: false, error: String((e as Error)?.message ?? e) };
  }
  if (result.ok) {
    const detail: PrintDetail = { ...pile.detail, printer: result.printer, jobs: result.printed, ...hand };
    await printDone(id, device, "printed", detail);
    return { state: "printed", detail, said: `Printed on ${result.printer}.` };
  }
  const detail: PrintDetail = { why: "printer", error: (result.error ?? "The printer did not take the pages").slice(0, 300), printer: result.printer, jobs: result.printed ?? 0, ...hand };
  await printDone(id, device, "failed", detail);
  return { state: "failed", detail, said: detail.error! };
}

/** In a browser: one of the pile's documents as a PDF (the cloud printer makes it, as for every other document). */
export async function downloadPaper(doc: PaperDoc): Promise<void> {
  const made = await makeDocument("lesson-material", doc.material as unknown as Record<string, unknown>, { variant: doc.variant });
  downloadBlob(made.blob, `${doc.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "lesson-pack"}.pdf`);
}

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ROLE_LABEL: Record<PaperDoc["role"], string> = {
  cover: "Cover sheet",
  "run-sheet": "Teacher run sheet",
  key: "Answer key (teacher)",
  sheet: "Student recall sheet",
  homework: "Unsubmitted homework sheet",
  spare: "Spare recall sheet",
};

/**
 * Combine the entire lesson pile (cover page, run sheet if enabled, answer key, every enrolled child's named quiz
 * sheet, and spare sheets) into one browser print window so any teacher or TA can print all student packs on any
 * printer (or Save as PDF) if the classroom laptop's automatic printer fails.
 *
 * Uses the exact same buildPile() + prepareHtml("lesson-material") path, so student sheets never carry answers.
 */
export async function printFullClassPackInBrowser(pack: Pack): Promise<string> {
  const s = pack.data.settings;
  const pile = buildPile(pack.data, pack.sheet, { spare: s.spare_copies, runSheetOnPaper: s.run_sheet_on_paper });
  if (!pile || !pile.docs.length) {
    throw new Error(pack.sheet.recall.why || "There is nothing to print for this lesson.");
  }

  const className = escapeHtml(pack.sheet.className);
  const day = escapeHtml(pack.sheet.day);
  const origin = escapeHtml(window.location.origin);

  // Open the window synchronously while inside the user's click gesture so pop-up blockers never block it.
  const win = window.open("", "_blank");
  if (!win) {
    throw new Error("Your browser blocked the print window. Allow pop-ups for this site and press Print again.");
  }
  win.document.open();
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>Preparing ${className} pack...</title>` +
    `<style>body{font-family:system-ui,-apple-system,sans-serif;padding:40px;color:#14213d;background:#e7e9ee;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;}` +
    `.card{background:#fff;padding:24px 32px;border-radius:10px;box-shadow:0 2px 12px rgba(20,33,61,.1);text-align:center;}</style></head>` +
    `<body><div class="card"><p style="margin:0;font-weight:600;">Preparing ${pile.docs.length} documents for ${className}…</p><p style="margin:6px 0 0;font-size:13px;color:#59617a;">Formatting for compact A4 duplex printing.</p></div></body></html>`
  );
  win.document.close();

  try {
    const rendered = [];
    for (const d of pile.docs) rendered.push({ doc: d, ...(await asHtml(d)) });

    // Track who has unsubmitted written homework or review quiz so the teacher can spot missing work right in the
    // pack preview.
    const assignedHw = pack.data.prev.assigned_homeworks ?? [];
    const hasReviewHw = !!pack.data.prev.homework;
    const reviewDoneIds = new Set(pack.data.prev.done ?? []);
    const hwSheetsCount = Number(pile.detail.homework_sheets ?? 0);
    const reviewNotDoneNames = new Set(
      pack.data.roster.filter((r) => !reviewDoneIds.has(r.id)).map((r) => r.name)
    );
    const missingCount = assignedHw.length > 0 ? hwSheetsCount : hasReviewHw ? reviewNotDoneNames.size : 0;

    // Extract styles from the first HEC Docs document, remove its CSP meta tag (which would block interactive controls
    // in the combined preview window), strip the cover page's running-header text so student sheets don't inherit
    // "Teacher copy", and add <base> so all relative /hec-docs/ assets resolve properly.
    const first = rendered[0].html;
    const headMatch = first.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    const headInner = (headMatch ? headMatch[1] : "")
      .replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, "")
      .replace(/@top-right\s*\{[^}]*\}/gi, "");

    const articles = rendered.map(({ doc, html }, idx) => {
      const bodyMatch = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
      const classMatch = bodyMatch?.[1]?.match(/class="([^"]*)"/i);
      const bodyClasses = classMatch ? classMatch[1] : `doc doc--lesson-material variant--${doc.variant}`;
      const inner = bodyMatch ? bodyMatch[2] : html;
      const studentName = doc.material.studentName;
      const label = studentName ? `${ROLE_LABEL[doc.role]} — ${escapeHtml(studentName)}` : ROLE_LABEL[doc.role];
      const hwTag =
        doc.role === "homework"
          ? `<span class="hec-pack-badge hec-pack-badge--warn">App homework not submitted · Optional 2nd sheet</span>`
          : assignedHw.length > 0 && doc.role === "sheet" && studentName
            ? pack.data.roster.some((r) => r.name === studentName && assignedHw.some((hw) => (!hw.student_ids || hw.student_ids.includes(r.id)) && !(hw.done ?? []).includes(r.id)))
              ? `<span class="hec-pack-badge hec-pack-badge--warn">Homework sheet attached next</span>`
              : `<span class="hec-pack-badge hec-pack-badge--ok">App homework done (1 sheet only)</span>`
            : hasReviewHw && doc.role === "sheet" && studentName
              ? reviewNotDoneNames.has(studentName)
                ? `<span class="hec-pack-badge hec-pack-badge--warn">Review quiz not done in app</span>`
                : `<span class="hec-pack-badge hec-pack-badge--ok">Review quiz done in app</span>`
              : "";
      const breakClass = idx > 0 ? (s.two_sided ? " hec-pack-break-duplex" : " hec-pack-break") : "";
      return (
        `<div class="hec-pack-item${breakClass}">` +
        `<div class="hec-pack-label"><span>${idx + 1} / ${rendered.length} · ${label}</span>${hwTag}</div>` +
        `<article class="hec-pack-doc ${escapeHtml(bodyClasses)}">${inner}</article>` +
        `</div>`
      );
    }).join("\n");

    const hwSummary = assignedHw.length > 0
      ? hwSheetsCount === 0
        ? " · All app homework submitted (1 paper/student)"
        : ` · ${hwSheetsCount} unsubmitted homework ${hwSheetsCount === 1 ? "sheet" : "sheets"} included (max 2 papers/student)`
      : hasReviewHw
        ? ` · ${missingCount === 0 ? "All review quizzes done" : `${missingCount} pending review quiz`}`
        : "";

    const combined =
      `<!doctype html><html lang="en"><head>` +
      `<base href="${origin}/">` +
      `${headInner}` +
      `<title>${className} · ${day} — Full Class Pack</title>` +
      `<style>` +
      `/* Toolbar (screen only) */` +
      `.hec-pack-toolbar{position:sticky;top:0;z-index:999;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:12px 24px;background:#14213d;color:#fff;font-family:"Be Vietnam Pro",system-ui,-apple-system,sans-serif;font-size:13.5px;box-shadow:0 2px 10px rgba(0,0,0,.18);}` +
      `.hec-pack-toolbar-meta{display:flex;flex-direction:column;gap:2px;}` +
      `.hec-pack-toolbar-sub{font-size:12px;color:#cbd5e1;}` +
      `.hec-pack-toolbar-actions{display:flex;gap:8px;align-items:center;}` +
      `.hec-pack-toolbar button{background:#fff;color:#14213d;border:0;border-radius:7px;padding:8px 16px;font-weight:600;font-size:13px;cursor:pointer;}` +
      `.hec-pack-toolbar button:hover{background:#f1f5f9;}` +
      `.hec-pack-toolbar .hec-pack-btn-ghost{background:transparent;color:#e2e8f0;border:1px solid rgba(255,255,255,.3);}` +
      `.hec-pack-toolbar .hec-pack-btn-ghost:hover{background:rgba(255,255,255,.1);}` +
      `/* Document framing (screen preview) */` +
      `html,body{margin:0;padding:0;}` +
      `@media screen{` +
      `  html,body{background:#e7e9ee !important;}` +
      `  .hec-pack-canvas{padding:20px 16px 48px;}` +
      `  .hec-pack-item{max-width:210mm;margin:0 auto 28px;}` +
      `  .hec-pack-label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 6px;padding:0 2px;font-family:"Be Vietnam Pro",system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;color:#475569;}` +
      `  .hec-pack-badge{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;}` +
      `  .hec-pack-badge--warn{background:#fef3c7;color:#92400e;border:1px solid #fcd34d;}` +
      `  .hec-pack-badge--ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}` +
      `  .hec-pack-doc{width:210mm;min-height:297mm;padding:12mm 13mm;background:#fff;box-shadow:0 2px 14px rgba(20,33,61,.12);border-radius:3px;box-sizing:border-box;}` +
      `}` +
      `/* Eco-friendly compact A4 layout (screen + print) so recall checks fit 1 sheet front & back */` +
      `.hec-pack-doc{background:#fff !important;color:#14213d;}` +
      `.hec-pack-doc .hdr{padding-bottom:5pt !important;}` +
      `.hec-pack-doc .hdr__logo{width:14mm !important;}` +
      `.hec-pack-doc .hdr__name{font-size:14pt !important;}` +
      `.hec-pack-doc .hdr__title{font-size:16pt !important;}` +
      `.hec-pack-doc .hdr__rule{margin-bottom:10pt !important;}` +
      `.hec-pack-doc .tblock,.hec-pack-doc .ident{margin-bottom:10pt !important;padding-bottom:6pt !important;}` +
      `.hec-pack-doc .doc-title{font-size:20pt !important;margin-bottom:6pt !important;}` +
      `.hec-pack-doc .nline{margin:0 0 10pt !important;gap:12pt !important;}` +
      `.hec-pack-doc .nline__value{min-height:5.5mm !important;font-size:11.5pt !important;}` +
      `.hec-pack-doc .nline__score{padding:3pt 8pt !important;}` +
      `.hec-pack-doc .blk{margin:11pt 0 0 !important;}` +
      `.hec-pack-doc .bhead{gap:8pt !important;padding-bottom:3pt !important;margin-bottom:6pt !important;}` +
      `.hec-pack-doc .bhead__n{width:8.5mm !important;font-size:17pt !important;}` +
      `.hec-pack-doc .bhead__title{font-size:13pt !important;}` +
      `.hec-pack-doc .bhead__chip{font-size:7.5pt !important;padding:0.5pt 5pt 1pt !important;}` +
      `.hec-pack-doc .blk__body{padding-left:10.5mm !important;}` +
      `.hec-pack-doc .blk__body > * + *{margin-top:6pt !important;}` +
      `.hec-pack-doc .qset__instr{margin-bottom:4pt !important;font-size:8pt !important;}` +
      `.hec-pack-doc .q{padding:3pt 0 !important;gap:6pt !important;}` +
      `.hec-pack-doc .q__text{font-size:9pt !important;line-height:1.35 !important;}` +
      `.hec-pack-doc .q__opts{margin-top:2pt !important;gap:2pt 14pt !important;}` +
      `.hec-pack-doc .q__opt{font-size:8.75pt !important;}` +
      `.hec-pack-doc .q__line{height:6.5mm !important;}` +
      `.hec-pack-doc .q__space{height:17mm !important;}` +
      `.hec-pack-doc .lines{margin:6pt 0 !important;}` +
      `.hec-pack-doc .lines__line{height:7.5mm !important;}` +
      `.hec-pack-doc .t td{padding:3.5pt 6pt !important;}` +
      `.hec-pack-doc .encourage{margin-top:10pt !important;font-size:9.5pt !important;}` +
      `.hec-pack-doc .colophon{margin-top:6pt !important;font-size:7pt !important;}` +
      `/* Print rules */` +
      `@page{size:A4;margin:10mm 11mm 11mm 11mm;background:#fff;}` +
      `@media print{` +
      `  html,body{background:#fff !important;}` +
      `  .hec-pack-toolbar,.hec-pack-label{display:none !important;}` +
      `  .hec-pack-canvas{padding:0 !important;}` +
      `  .hec-pack-item{margin:0 !important;max-width:none !important;}` +
      `  .hec-pack-break{break-before:page;page-break-before:always;}` +
      `  .hec-pack-break-duplex{break-before:right;page-break-before:right;}` +
      `  .hec-pack-doc{width:auto !important;min-height:0 !important;padding:0 !important;margin:0 !important;border:0 !important;box-shadow:none !important;border-radius:0 !important;}` +
      `}` +
      `</style></head><body>` +
      `<div class="hec-pack-toolbar">` +
      `<div class="hec-pack-toolbar-meta">` +
      `<strong>${className} · ${day} — Student Pack</strong>` +
      `<span class="hec-pack-toolbar-sub">${pile.docs.length} documents · Eco A4 layout (set printer to 2-sided / flip on long edge)${hwSummary}</span>` +
      `</div>` +
      `<div class="hec-pack-toolbar-actions">` +
      `<button type="button" id="hec-pack-print-btn">Print / Save as PDF</button>` +
      `<button type="button" id="hec-pack-close-btn" class="hec-pack-btn-ghost">Close</button>` +
      `</div>` +
      `</div>` +
      `<main class="hec-pack-canvas">${articles}</main>` +
      `</body></html>`;

    win.document.open();
    win.document.write(combined);
    win.document.close();

    // Wire buttons from the parent window so CSP rules never block clicks or auto-print.
    win.document.getElementById("hec-pack-print-btn")?.addEventListener("click", () => {
      win.focus();
      win.print();
    });
    win.document.getElementById("hec-pack-close-btn")?.addEventListener("click", () => {
      win.close();
    });
    win.addEventListener("load", () => {
      setTimeout(() => {
        win.focus();
        win.print();
      }, 350);
    });

    return `Opened the full class pack (${pile.docs.length} documents, compact A4 duplex layout${hwSummary}). Choose any printer (2-sided) or Save as PDF.`;
  } catch (e) {
    win.close();
    throw e;
  }
}
