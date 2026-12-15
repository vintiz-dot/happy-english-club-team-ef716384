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

  // Open the window synchronously while inside the user's click gesture so pop-up blockers never block it.
  const win = window.open("", "_blank");
  if (!win) {
    throw new Error("Your browser blocked the print window. Allow pop-ups for this site and press Print again.");
  }
  win.document.open();
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>Preparing ${pack.sheet.className} pack...</title>` +
    `<style>body{font-family:system-ui,sans-serif;padding:32px;color:#1b263b;}</style></head>` +
    `<body><p>Preparing all ${pile.docs.length} documents for ${pack.sheet.className}...</p></body></html>`
  );
  win.document.close();

  try {
    const rendered = [];
    for (const d of pile.docs) rendered.push(await asHtml(d));

    // Extract styles from the first HEC Docs document and body content from each document so every sheet keeps
    // identical HEC Docs typography while starting cleanly on a new printed page.
    const first = rendered[0].html;
    const headMatch = first.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    const headInner = headMatch ? headMatch[1] : "";
    const bodies = rendered.map((r, idx) => {
      const m = r.html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const inner = m ? m[1] : r.html;
      return `<section class="hec-pack-doc${idx > 0 ? " hec-pack-break" : ""}">${inner}</section>`;
    }).join("\n");

    const combined =
      `<!doctype html><html lang="en"><head>${headInner}` +
      `<title>${pack.sheet.className} · ${pack.sheet.day} — Full Class Pack</title>` +
      `<style>` +
      `.hec-pack-toolbar{position:sticky;top:0;z-index:999;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 20px;background:#1b263b;color:#fff;font-family:system-ui,sans-serif;font-size:14px;}` +
      `.hec-pack-toolbar button{background:#fff;color:#1b263b;border:0;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer;}` +
      `.hec-pack-break{break-before:page;page-break-before:always;}` +
      `@media screen{.hec-pack-doc{border-bottom:2px dashed #cbd5e1;padding-bottom:24px;margin-bottom:24px;}}` +
      `@media print{.hec-pack-toolbar{display:none !important;}.hec-pack-doc{border:0;margin:0;padding:0;}}` +
      `</style></head><body>` +
      `<div class="hec-pack-toolbar"><span><strong>${pack.sheet.className}</strong> · ${pile.docs.length} documents (cover, answer key, and all named student sheets)</span><button type="button" onclick="window.print()">Print / Save as PDF</button></div>` +
      `${bodies}` +
      `<script>window.addEventListener("load",function(){setTimeout(function(){window.focus();window.print();},400);});</script>` +
      `</body></html>`;

    win.document.open();
    win.document.write(combined);
    win.document.close();
    return `Opened the full class pack (${pile.docs.length} documents: cover, answer key, and all named student sheets). Choose any printer or Save as PDF.`;
  } catch (e) {
    win.close();
    throw e;
  }
}
