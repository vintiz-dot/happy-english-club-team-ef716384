import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { logPdfEvent, newExportId } from "@/lib/pdfExportLog";
import { cleanRichHtml } from "@/lib/richText";
import { readHomeworkBody } from "@/lib/studentHomework";
import { tryMakeDocument, appendHomeworkAttachments } from "@/lib/hecDocs";
import { useIvory } from "@/hooks/useIvory";

interface HomeworkPdfDownloadProps {
  homework: {
    id: string;
    title: string;
    body?: string | null;
    due_date?: string | null;
    created_at?: string;
    class_id?: string;
    classes?: { name: string } | null;
  };
  /** A homework from a child's list comes without its text: it is read for this child when the button is pressed. */
  studentId?: string;
  className?: string;
  teacherName?: string;
  variant?: "icon" | "button" | "pill" | "pill-compact" | "chunky";
  /**
   * C10 STU (R13-STUDENT A4): the button on a CHILD's screen (the homework sheet, the homework card). No toast is
   * raised: toasts sit at the top of the screen, on an open sheet's close button, and these were English only, the
   * failure a staff sentence ("check Teacher Profile -> PDF Diagnostics"). The button itself says the file is ready
   * ("Open"); a failure is said by `failure`, in the child's words, under the button, with Try again. `label`,
   * `making` and `open` are the pill-compact button's words in the child's copy (English with Vietnamese beneath by
   * the band's rule). Staff screens leave it out and are unchanged.
   */
  child?: {
    label?: ReactNode;
    making?: ReactNode;
    open?: ReactNode;
    failure: (retry: () => void) => ReactNode;
  };
}

// A4 in mm
const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const MARGIN_MM = 15;
const PRINTABLE_W_MM = PAGE_W_MM - MARGIN_MM * 2; // 180
const PRINTABLE_H_MM = PAGE_H_MM - MARGIN_MM * 2; // 267
const CONTAINER_W_PX = 720;
// iOS Safari/WebKit caps canvas total area at ~16.7M px and is sensitive to peak memory.
// Keep peak well under that to leave headroom for slice canvases.
const MAX_CANVAS_PIXELS_MOBILE = 8_000_000;
const MAX_CANVAS_PIXELS_DESKTOP = 24_000_000;

function isMobileWebKit(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  const isAndroid = /Android/i.test(ua);
  return isIOS || isAndroid;
}

function pickRenderScale(measuredHpx: number, isMobile: boolean): number {
  // Start from a conservative scale, then clamp so the rendered canvas
  // stays under the platform pixel budget.
  const base = isMobile ? 1.0 : 1.5;
  const budget = isMobile ? MAX_CANVAS_PIXELS_MOBILE : MAX_CANVAS_PIXELS_DESKTOP;
  const projected = CONTAINER_W_PX * measuredHpx * base * base;
  if (projected <= budget) return base;
  // sqrt scale-down to stay under budget
  return Math.max(0.6, base * Math.sqrt(budget / projected));
}

export function HomeworkPdfDownload({ homework, studentId, className: classNameProp, teacherName, variant = "button", child }: HomeworkPdfDownloadProps) {
  const [generating, setGenerating] = useState(false);
  /** A4 (C10 STU): on a child's screen no toast is raised (see `child`) */
  const quiet = !!child;
  /** A4: the last try failed (a child's screen says so under the button, with Try again) */
  const [failed, setFailed] = useState(false);
  // Only the button's height follows the design system (44 px target); the
  // dialog that uses it is also opened from a teacher tool, which keeps 40 px.
  const ivory = useIvory();
  // On phones the finished PDF waits here for a SECOND tap. iOS Safari only
  // lets a page open a file, a new tab or the share sheet straight from a
  // tap; by the time the PDF is built (network, html2canvas) that tap has
  // expired, so opening it automatically is blocked or navigates the whole
  // app away to a blob with no way back in the installed app.
  const [ready, setReady] = useState<{ url: string; blob: Blob; fileName: string } | null>(null);
  const readyRef = useRef<typeof ready>(null);
  readyRef.current = ready;
  useEffect(() => () => {
    if (readyRef.current) URL.revokeObjectURL(readyRef.current.url);
  }, []);

  // Runs synchronously inside the tap, so the browser allows it.
  const openReady = () => {
    const r = readyRef.current;
    if (!r) return;
    try {
      const file = new File([r.blob], r.fileName, { type: "application/pdf" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
        // The share sheet has "Save to Files" and "Print"; works in Safari,
        // in the installed app and in in-app browsers that support it.
        nav.share({ files: [file], title: homework.title }).catch((err: any) => {
          if (err?.name === "AbortError") return; // closed the sheet: keep the button
          openInTab(r);
        });
        return;
      }
    } catch {
      /* File or share not available: fall through */
    }
    openInTab(r);
  };

  const openInTab = (r: { url: string; fileName: string }) => {
    const opened = window.open(r.url, "_blank");
    if (opened) return;
    const a = document.createElement("a");
    a.href = r.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.download = r.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const generate = async () => {
    setGenerating(true);
    setFailed(false);
    const exportId = newExportId();
    const t0 = performance.now();
    const log = (level: "info" | "warn" | "error", step: string, data?: any) =>
      logPdfEvent({
        level,
        step,
        exportId,
        homeworkId: homework.id,
        homeworkTitle: homework.title,
        data,
      });

    let container: HTMLDivElement | null = null;
    try {
      const text = homework.body === undefined && studentId ? (await readHomeworkBody(supabase, studentId, homework.id)).body : homework.body;
      log("info", "export.start", { variant, hasBody: !!text, bodyLen: (text || "").length });

      // Resolve teacher / class name if missing
      let resolvedTeacher = teacherName || "";
      let resolvedClass = classNameProp || homework.classes?.name || "";

      if ((!resolvedTeacher || resolvedTeacher === "—") && homework.class_id) {
        const { data } = await supabase
          .from("classes")
          .select("name, default_teacher_id, teachers(full_name)")
          .eq("id", homework.class_id)
          .single();
        if (data) {
          if (!resolvedClass) resolvedClass = data.name || "";
          resolvedTeacher = (data.teachers as any)?.full_name || "—";
        }
      }

      // HEC Docs first: the premium, text-based PDF from the shared templates.
      // If it is unavailable for any reason, the generator below runs as before.
      const doc = await tryMakeDocument("homework", {
        homework: {
          id: homework.id,
          title: homework.title,
          body: text ?? null,
          due_date: homework.due_date ?? null,
          created_at: homework.created_at ?? null,
        },
        className: resolvedClass || "",
        teacherName: resolvedTeacher || "",
      });
      if (doc) {
        log("info", "hecdocs.done", { pages: doc.pages, sizeBytes: doc.blob.size });
        await deliver(doc.blob, doc.filename, doc.pages);
        return;
      }

      const transformedBody = transformLinks(cleanRichHtml(text || ""));

      // Build an offscreen container with all content.
      // IMPORTANT: do NOT use opacity:0 or display:none — html2canvas inherits
      // computed opacity and renders a blank canvas. We park the node far
      // off-screen instead so it's invisible but fully painted.
      container = document.createElement("div");
      container.setAttribute("aria-hidden", "true");
      container.setAttribute("data-hec-document", ""); // paper: the old light tokens in both themes (index.css)
      container.style.position = "absolute";
      container.style.left = "-10000px";
      container.style.top = "0";
      container.style.width = `${CONTAINER_W_PX}px`;
      container.style.padding = "0";
      container.style.background = "#ffffff";
      container.style.color = "#1a1a1a";
      container.style.fontFamily = "Helvetica, Arial, sans-serif";
      container.style.boxSizing = "border-box";
      container.style.fontSize = "13px";
      container.style.lineHeight = "1.6";
      container.style.pointerEvents = "none";

      const dueDateStr = homework.due_date
        ? new Date(homework.due_date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
        : "No due date";
      const postedStr = homework.created_at
        ? new Date(homework.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
        : "—";

      container.innerHTML = `
        <div style="text-align: center; padding-bottom: 8px;">
          <img src="/images/hec_logo.png" crossorigin="anonymous" style="width: 80px; height: auto; margin: 0 auto 8px; display: block;" onerror="this.style.display='none'" />
          <h1 style="font-size: 20px; font-weight: bold; color: #d4a017; margin: 0;">Happy English Club</h1>
          <p style="font-size: 11px; color: #666; margin: 4px 0 0;">Learning, an endless journey to perfection</p>
          <hr style="border: none; border-top: 2px solid #d4a017; margin: 10px 0 0;" />
        </div>
        <div style="padding-top: 10px;">
          <h2 style="font-size: 18px; font-weight: bold; margin: 0 0 12px; color: #111; word-wrap: break-word; overflow-wrap: anywhere;">${escapeHtml(homework.title)}</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed;">
            <tr>
              <td style="padding: 6px 8px; background: #f5f5f5; border: 1px solid #ddd; font-weight: bold; width: 110px;">Class</td>
              <td style="padding: 6px 8px; border: 1px solid #ddd; word-wrap: break-word; overflow-wrap: anywhere;">${escapeHtml(resolvedClass || "—")}</td>
            </tr>
            <tr>
              <td style="padding: 6px 8px; background: #f5f5f5; border: 1px solid #ddd; font-weight: bold;">Teacher</td>
              <td style="padding: 6px 8px; border: 1px solid #ddd; word-wrap: break-word; overflow-wrap: anywhere;">${escapeHtml(resolvedTeacher || "—")}</td>
            </tr>
            <tr>
              <td style="padding: 6px 8px; background: #f5f5f5; border: 1px solid #ddd; font-weight: bold;">Due Date</td>
              <td style="padding: 6px 8px; border: 1px solid #ddd;">${dueDateStr}</td>
            </tr>
            <tr>
              <td style="padding: 6px 8px; background: #f5f5f5; border: 1px solid #ddd; font-weight: bold;">Posted</td>
              <td style="padding: 6px 8px; border: 1px solid #ddd;">${postedStr}</td>
            </tr>
          </table>
        </div>
        ${transformedBody ? `
          <div style="padding-top: 14px;">
            <h3 style="font-size: 14px; font-weight: bold; margin: 0 0 8px; color: #333;">Instructions</h3>
            <div class="hw-body" style="font-size: 13px; line-height: 1.7; color: #333;">
              ${transformedBody}
            </div>
          </div>
        ` : ""}
        <div style="margin-top: 18px; padding-top: 10px; border-top: 1px solid #ddd; text-align: center; font-size: 10px; color: #999;">
          Happy English Club &bull; Generated on ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
        </div>
        <style>
          .hw-body { word-wrap: break-word; overflow-wrap: anywhere; }
          .hw-body * { max-width: 100% !important; overflow-wrap: break-word !important; word-break: normal !important; box-sizing: border-box; }
          .hw-body a { color: #2563eb !important; text-decoration: underline !important; font-weight: 600 !important; }
          .hw-body img { max-width: 100% !important; height: auto !important; display: block; margin: 8px 0; }
          .hw-body p { margin: 0 0 10px !important; }
          .hw-body h1, .hw-body h2, .hw-body h3, .hw-body h4 { margin: 12px 0 8px !important; line-height: 1.3 !important; }
          .hw-body ul, .hw-body ol { padding-left: 22px !important; margin: 0 0 10px !important; }
          .hw-body li { margin-bottom: 4px !important; } .hw-body li[data-list="bullet"] { list-style-type: disc; } .hw-body .ql-indent-1 { margin-left: 1.5em; } .hw-body .ql-indent-2 { margin-left: 3em; } .hw-body .ql-indent-3 { margin-left: 4.5em; } .hw-body .ql-align-center { text-align: center; } .hw-body .ql-align-right { text-align: right; }
          .hw-body blockquote { border-left: 3px solid #d4a017; padding-left: 10px; margin: 8px 0; color: #555; }
          .hw-body pre, .hw-body code { white-space: pre-wrap !important; background: #f5f5f5; padding: 6px; border-radius: 4px; font-family: monospace; font-size: 12px; }
          .hw-body table { width: 100% !important; table-layout: fixed !important; border-collapse: collapse !important; margin: 8px 0 !important; }
          .hw-body td, .hw-body th { padding: 6px 8px !important; border: 1px solid #ddd !important; word-wrap: break-word !important; font-size: 12px !important; vertical-align: top; }
        </style>
      `;

      document.body.appendChild(container);

      const fileName = `${homework.title.replace(/[^a-zA-Z0-9]/g, "_")}_homework.pdf`;
      const { jsPDF } = await import("jspdf");
      const { default: html2canvas } = await import("html2canvas");
      const pdf = new jsPDF("p", "mm", "a4");

      // Wait for fonts (cheap when already loaded).
      if ((document as any).fonts?.ready) {
        try { await (document as any).fonts.ready; } catch {}
      }

      // Wait for images, but cap aggressively — 700ms is plenty for cached/local assets.
      const imgs = Array.from(container.querySelectorAll("img")) as HTMLImageElement[];
      if (imgs.length > 0) {
        await Promise.race([
          Promise.all(
            imgs.map(
              (img) =>
                new Promise<void>((resolve) => {
                  if (img.complete && img.naturalHeight > 0) return resolve();
                  img.onload = () => resolve();
                  img.onerror = () => resolve();
                })
            )
          ),
          new Promise<void>((resolve) => setTimeout(resolve, 700)),
        ]);
      }
      await new Promise((r) => requestAnimationFrame(() => r(null)));

      const t1 = performance.now();
      const measuredW = container.offsetWidth;
      const measuredH = container.offsetHeight;
      const mobile = isMobileWebKit();
      const renderScale = pickRenderScale(measuredH, mobile);
      log("info", "render.start", { measuredW, measuredH, mobile, renderScale });

      if (measuredH === 0) {
        throw new Error(`Container has zero height (w=${measuredW}). Layout did not paint.`);
      }

      // ONE html2canvas call for the whole document.
      const canvas = await html2canvas(container, {
        backgroundColor: "#ffffff",
        scale: renderScale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        foreignObjectRendering: false,
        width: CONTAINER_W_PX,
        height: measuredH,
        windowWidth: CONTAINER_W_PX,
        windowHeight: measuredH,
      });

      const t2 = performance.now();
      log("info", "render.done", { canvasW: canvas.width, canvasH: canvas.height, ms: Math.round(t2 - t1) });

      if (canvas.width === 0 || canvas.height === 0) {
        throw new Error(`Empty canvas (w=${canvas.width}, h=${canvas.height})`);
      }

      // Slice the single canvas into A4-page-sized strips.
      // jsPDF v4 accepts an HTMLCanvasElement directly to addImage — this
      // avoids allocating a giant base64 dataURL in memory (the main mobile
      // OOM culprit). We yield to the event loop between slices so iOS
      // Safari can reclaim memory and not freeze the UI.
      const pxPerMm = canvas.width / PRINTABLE_W_MM;
      const pageHeightPx = Math.floor(PRINTABLE_H_MM * pxPerMm);
      const totalHeightPx = canvas.height;

      let offsetPx = 0;
      let pageIndex = 0;
      let sliceCanvas: HTMLCanvasElement | null = null;
      while (offsetPx < totalHeightPx) {
        const sliceHpx = Math.min(pageHeightPx, totalHeightPx - offsetPx);

        sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceHpx;
        const ctx = sliceCanvas.getContext("2d");
        if (!ctx) break;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(canvas, 0, offsetPx, canvas.width, sliceHpx, 0, 0, canvas.width, sliceHpx);

        const sliceHmm = sliceHpx / pxPerMm;

        if (pageIndex > 0) pdf.addPage();
        // Pass the canvas element directly. jsPDF will encode internally and
        // we can drop our reference immediately on next iteration.
        pdf.addImage(sliceCanvas, "JPEG", MARGIN_MM, MARGIN_MM, PRINTABLE_W_MM, sliceHmm, undefined, "FAST");

        // Free pixel memory before the next iteration.
        sliceCanvas.width = 0;
        sliceCanvas.height = 0;
        sliceCanvas = null;

        offsetPx += sliceHpx;
        pageIndex += 1;

        // Yield so WebKit can GC between slices on long docs.
        if (mobile && pageIndex % 2 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      // Build a Blob and route the save in a way that works on iOS Safari,
      // where pdf.save() can silently fail if the user gesture has been
      // consumed by upstream awaits (Supabase fetch, html2canvas, etc.).
      await deliver(pdf.output("blob") as Blob, fileName, pageIndex);
    } catch (err: any) {
      console.error("PDF generation error:", err);
      log("error", "export.fatal", { message: err?.message, stack: err?.stack });
      // A4 (C10 STU): a child's screen says it under the button, in the child's words (never this staff sentence)
      if (quiet) setFailed(true);
      else toast.error("Failed to generate PDF — check Teacher Profile → PDF Diagnostics for details");
    } finally {
      if (container && container.parentNode) document.body.removeChild(container);
      setGenerating(false);
    }

    // Hand the finished PDF to the user: one more tap on phones, a download elsewhere.
    async function deliver(blob: Blob, fileName: string, pageIndex: number) {
      // The homework's attached PDFs go after the instructions, in one file.
      // If that fails, the instructions alone still download.
      try {
        const merged = await appendHomeworkAttachments(blob, homework.id);
        if (merged.appended.length && merged.pages) {
          blob = merged.blob;
          pageIndex = merged.pages;
        }
        if (merged.appended.length || merged.skipped.length) log("info", "attachments.appended", merged.appended.length ? { appended: merged.appended, skipped: merged.skipped } : { skipped: merged.skipped });
        // (A4: on a child's screen the sheet lists the attached files itself, each with its own Open: no toast)
        if (merged.skipped.length && !quiet) toast.warning(`Could not add ${merged.skipped.join(", ")} to the PDF`);
      } catch (e: any) {
        log("warn", "attachments.failed", { message: e?.message });
        if (!quiet) toast.warning("Could not add the attached PDFs to this file");
      }
      const mobile = isMobileWebKit();
      const blobUrl = URL.createObjectURL(blob);
      const total = Math.round(performance.now() - t0);
      log("info", "export.saved", { fileName, totalMs: total, pages: pageIndex, sizeBytes: blob.size, mobile });

      if (mobile) {
        // Keep the PDF and ask for one more tap (see `ready` above). Never
        // navigate this tab to the blob: in the installed app that leaves
        // the child on a PDF with no way back.
        if (readyRef.current) URL.revokeObjectURL(readyRef.current.url);
        setReady({ url: blobUrl, blob, fileName });
        // (A4: on a child's screen the button's own "Open" says it is ready)
        if (!quiet) toast.success(`PDF ready (${pageIndex} ${pageIndex === 1 ? "page" : "pages"}) - tap Open PDF`);
        // Forget it after a while so the memory is freed.
        setTimeout(() => {
          if (readyRef.current?.url === blobUrl) {
            URL.revokeObjectURL(blobUrl);
            setReady(null);
          }
        }, 5 * 60_000);
      } else {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000);
        // (A4: on a child's screen the browser's own download is the answer)
        if (!quiet) toast.success(`PDF downloaded (${pageIndex} ${pageIndex === 1 ? "page" : "pages"})`);
      }
    }
  };

  const onPress = ready ? openReady : generate;
  /** A4 (C10 STU): on a child's screen, the caller's failure line under the button after a try that failed */
  const failure = child && failed && !generating ? child.failure(() => void generate()) : null;

  if (variant === "icon") {
    return (
      <Button variant="ghost" size="icon" onClick={onPress} disabled={generating} title={ready ? "Open PDF" : "Download as PDF"} aria-label={ready ? "Open PDF" : "Download as PDF"}>
        {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      </Button>
    );
  }

  if (variant === "chunky") {
    // Sits beside a student card's main button: same height, quieter colour. A4 (C10 STU): the failure line follows
    // it (the card lays it out on a row of its own). C11 STU (R14 B6): on a child's card (`child`) the button says the
    // caller's words in both languages, and is named by them (no English-only aria-label), as the pill is
    return (
      <>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onPress(); }}
          disabled={generating}
          aria-label={child ? undefined : ready ? "Open PDF" : "Download as PDF"}
          aria-busy={child && generating ? true : undefined}
          className={ivory
            // Ivory: the same quiet outline as the card's Start button beside it (DS s.15), no 3D edge.
            ? "flex min-h-hec-target min-w-hec-target items-center justify-center gap-1.5 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring disabled:opacity-60"
            : "flex h-12 min-w-[3rem] items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 border-border bg-card px-3 text-sm font-extrabold text-foreground active:translate-y-[2px] active:border-b-2 transition-[transform] duration-100 disabled:opacity-60"}
        >
          {generating ? (
            <Loader2 className="h-5 w-5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          {child ? (
            <span className="text-left">{generating ? (child.making ?? "PDF") : ready ? (child.open ?? "Open") : (child.label ?? "PDF")}</span>
          ) : (
            <span>{ready ? "Open" : "PDF"}</span>
          )}
        </button>
        {failure}
      </>
    );
  }

  if (variant === "pill-compact") {
    return (
      // Staff lists only (assignments, grading): a quiet 44 px outline button, so the PDF never
      // competes with the row's own primary action (DESIGN_SYSTEM s.11, s.15).
      // A4 (C10 STU): also the child's homework sheet, in the child's words (`child`), its failure under it.
      <>
        <Button
          onClick={onPress}
          disabled={generating}
          size="sm"
          variant="outline"
          // a child's button is named by its own words (English with the Vietnamese beneath)
          aria-label={child ? undefined : ready ? "Open the homework sheet (PDF)" : "Download the homework sheet as a PDF"}
          aria-busy={child && generating ? true : undefined}
          className={cn("min-h-hec-target gap-1.5 px-3", child && "h-auto py-1.5 text-left")}
        >
          {generating ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          {/* "Homework sheet", so it is not taken for the child's own work (R1 m8). */}
          {generating
            ? (child?.making ?? "Making PDF...")
            : ready
              ? (child?.open ?? "Open homework sheet")
              : (child?.label ?? "Homework sheet (PDF)")}
        </Button>
        {failure}
      </>
    );
  }

  if (variant === "pill") {
    return (
      <Button
        onClick={onPress}
        disabled={generating}
        className={ivory
          ? "min-h-hec-target h-11 rounded-full gap-2 px-4 bg-primary text-primary-foreground hover:bg-primary/90 shadow-md font-semibold"
          : "h-10 min-h-[40px] rounded-full gap-2 px-4 bg-primary text-primary-foreground hover:bg-primary/90 shadow-md font-semibold"}
      >
        {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {generating ? "Generating..." : ready ? "Open PDF" : "Download PDF"}
      </Button>
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={onPress} disabled={generating} className="gap-2">
      {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {generating ? "Generating..." : ready ? "Open PDF" : "Download PDF"}
    </Button>
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function transformLinks(html: string): string {
  if (!html) return "";
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const anchors = tmp.querySelectorAll("a");
  anchors.forEach((a) => {
    const href = (a.getAttribute("href") || "").trim();
    if (!href) return;
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    const visible = (a.textContent || "").trim();
    if (visible && visible !== href && !visible.includes(href)) {
      const span = document.createElement("span");
      span.style.color = "#666";
      span.style.fontSize = "0.9em";
      span.textContent = ` (${href})`;
      a.after(span);
    }
  });
  return tmp.innerHTML;
}
