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
