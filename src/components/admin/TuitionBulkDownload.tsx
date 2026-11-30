"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import JSZip from "jszip";

import type { InvoiceData, BankInfo } from "@/lib/invoice/types";
import { fetchInvoiceData } from "@/lib/invoice/fetchInvoiceData";
import { makeDocument, invoiceDocData, HecDocsUnavailable, type HecDocument } from "@/lib/hecDocs";
import { InvoicePrintView } from "@/components/invoice/InvoicePrintView";
import { ErrorState } from "@/components/aurelia";
import { dayjs } from "@/lib/date";

type Pair = { invoice: InvoiceData; bankInfo: BankInfo | null };
type Scope = "all" | "class" | "family";

// A4 sizing at ~90% of printable content area to avoid cropping
const CONTENT_SCALE = 0.9;
const DPI = 96;
const A4_W_MM = 210;
const A4_H_MM = 297;
const MARGIN_MM = 10; // must match jsPDF margin
const PX_PER_MM = DPI / 25.4;
const CONTENT_W_PX = Math.round((A4_W_MM - 2 * MARGIN_MM) * PX_PER_MM * CONTENT_SCALE); // ≈ 646 px
const CONTENT_H_PX = Math.round((A4_H_MM - 2 * MARGIN_MM) * PX_PER_MM * CONTENT_SCALE); // ≈ 942 px

export function TuitionBulkDownload({ month }: { month: string }) {
  const { toast } = useToast();
  const [loadingIds, setLoadingIds] = useState(false);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [scope, setScope] = useState<Scope>("all");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>("");
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  // Why the last "Load & Preview" stopped, said in the card as well as the toast (C1). Display only.
  const [loadError, setLoadError] = useState<string | null>(null);

  // PDF build state
  const [building, setBuilding] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [ready, setReady] = useState(false);
  const pdfMapRef = useRef<Map<string, Blob>>(new Map());
  // Which generator made each student's PDF, and why the old one was used.
  const [madeWith, setMadeWith] = useState<Record<string, "new" | "old">>({});
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const pageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Pickers
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", "bulk-download"], // every class, archived too; ["classes"] invalidations still reach it by prefix
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id,name").order("name", { ascending: true });
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
  });

  const { data: families = [] } = useQuery({
    queryKey: ["families"],
    queryFn: async () => {
      const { data, error } = await supabase.from("families").select("id,name").order("name", { ascending: true });
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
  });

  // Resolve student IDs for the chosen scope
  const {
    data: scopedIds = [],
    isLoading: idsLoading,
    isError: idsFailed,
    error: idsError,
    isFetching: idsFetching,
    refetch: refetchIds,
  } = useQuery({
    queryKey: ["bulk-scope-ids", scope, selectedClassId, selectedFamilyId, includeInactive],
    enabled: scope !== undefined,
    queryFn: async () => {
      setLoadingIds(true);
      try {
        if (scope === "all") {
          let q = supabase.from("students").select("id");
          if (!includeInactive) q = q.eq("is_active", true);
          const { data, error } = await q;
          if (error) throw error;
          return (data ?? []).map((r: any) => r.id as string);
        }

        if (scope === "class") {
          if (!selectedClassId) return [];
          // Use enrollments(student_id, class_id)
          const { data: enrollments, error: enrollErr } = await supabase
            .from("enrollments")
            .select("student_id")
            .eq("class_id", selectedClassId);
          if (enrollErr) throw enrollErr;
          const enrolled = (enrollments ?? []).map((e: any) => e.student_id as string);
          if (enrolled.length === 0) return [];
          if (!includeInactive) {
            const { data: active, error } = await supabase
              .from("students")
              .select("id")
              .in("id", enrolled)
              .eq("is_active", true);
            if (error) throw error;
            return (active ?? []).map((r: any) => r.id as string);
          }
          return enrolled;
        }

        if (scope === "family") {
          if (!selectedFamilyId) return [];
          let q = supabase.from("students").select("id").eq("family_id", selectedFamilyId);
          if (!includeInactive) q = q.eq("is_active", true);
          const { data, error } = await q;
          if (error) throw error;
          return (data ?? []).map((r: any) => r.id as string);
        }

        return [];
      } finally {
        setLoadingIds(false);
      }
    },
  });

  const sortedPairs = useMemo(() => {
    return [...pairs].sort((a, b) =>
      a.invoice.student.full_name.localeCompare(b.invoice.student.full_name, undefined, { sensitivity: "base" }),
    );
  }, [pairs]);

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    // @ts-ignore Safari fallback
    if (!("download" in HTMLAnchorElement.prototype)) window.open(url, "_blank");
    setTimeout(() => {
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    }, 1000);
  }

  function sanitizeFilename(name: string) {
    return name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/gi, "_");
  }

  async function waitForImages(root: HTMLElement) {
    const imgs = Array.from(root.querySelectorAll("img"));
    for (const img of imgs) {
      const el = img as HTMLImageElement;
      try {
        (el as any).loading = "eager";
        el.decoding = "sync";
        el.crossOrigin = "anonymous";
      } catch {}
    }
    await Promise.all(
      imgs.map((img) => {
        const el = img as HTMLImageElement;
        if (el.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          el.onload = () => resolve();
          el.onerror = () => resolve();
        });
      }),
    );
    await Promise.all(
      imgs.map((img) => {
        const el = img as HTMLImageElement;
        return typeof el.decode === "function" ? el.decode().catch(() => {}) : Promise.resolve();
      }),
    );
  }

  function nextFrame() {
    return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  async function waitForFonts() {
    try {
      // @ts-ignore
      if (document.fonts && typeof document.fonts.ready?.then === "function") {
        // @ts-ignore
        await document.fonts.ready;
      }
    } catch {}
  }

  async function ensureLaidOut(el: HTMLElement) {
    await nextFrame();
    await new Promise((r) => setTimeout(r, 40));
    // force reflow
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    el.offsetHeight;
    await nextFrame();
  }

  // Load invoice pairs then open preview
  const loadInvoices = async () => {
    if (!month) {
      toast({ title: "Month required", variant: "destructive" });
      return;
    }
    if (scope === "class" && !selectedClassId) {
      toast({ title: "Select a class", variant: "destructive" });
      return;
    }
    if (scope === "family" && !selectedFamilyId) {
      toast({ title: "Select a family", variant: "destructive" });
      return;
    }
    if (scopedIds.length === 0) {
      toast({ title: "No students found for this scope" });
      return;
    }

    setLoadingInvoices(true);
    setLoadError(null);
    setPairs([]);
    pdfMapRef.current = new Map();
    setReady(false);
    setProgress({ done: 0, total: 0 });

    try {
      const results: Pair[] = [];
      for (let i = 0; i < scopedIds.length; i++) {
        const sid = scopedIds[i];
        const { invoice, bankInfo } = await fetchInvoiceData(sid, month);
        results.push({ invoice, bankInfo });
        if ((i + 1) % 5 === 0 || i === scopedIds.length - 1) {
          toast({ title: "Loaded invoices", description: `${i + 1}/${scopedIds.length}` });
        }
      }
      setPairs(results);
      setShowPreview(true);
    } catch (e: any) {
      toast({ title: "Load failed", description: e?.message ?? "Unknown error", variant: "destructive" });
      setLoadError(e?.message ?? "Unknown error");
    } finally {
      setLoadingInvoices(false);
    }
  };

  // Build PDFs after the preview is shown and DOM is rendered
  useEffect(() => {
    if (!showPreview || pairs.length === 0) return;

    const build = async () => {
      setBuilding(true);
      setProgress({ done: 0, total: pairs.length });

      setMadeWith({});
      setFallbackReason(null);

      // HEC Docs first (premium, text-based, paginated invoices), each invoice
      // tried twice: the free printer is sometimes briefly busy. An invoice
      // that still fails uses the previous generator. Only when the printer
      // itself fails for 3 invoices in a row does the rest of the run skip it.
      let useHecDocs = true;
      let printerFailures = 0;
      let oldCount = 0;
      const makeNew = async (pair: Pair): Promise<HecDocument> => {
        const data = await invoiceDocData(pair.invoice, pair.bankInfo, month);
        try {
          return await makeDocument("invoice", data, { bulk: true });
        } catch (e) {
          if (!(e instanceof HecDocsUnavailable) || e.status === 401) throw e;
          await new Promise((r) => setTimeout(r, 5_000));
          return await makeDocument("invoice", data, { bulk: true });
        }
      };
      for (const pair of pairs) {
        const sid = pair.invoice.student.id;
        if (useHecDocs) {
          try {
            const doc = await makeNew(pair);
            pdfMapRef.current.set(sid, doc.blob);
            setMadeWith((m) => ({ ...m, [sid]: "new" }));
            printerFailures = 0;
            setProgress((p) => ({ done: Math.min(p.done + 1, p.total), total: p.total }));
            continue;
          } catch (e) {
            const why = (e as Error)?.message ?? String(e);
            console.warn(`[hec-docs] invoice ${pair.invoice.student.full_name}: using the previous generator (${why})`);
            setFallbackReason((r) => r ?? why);
            if (e instanceof HecDocsUnavailable && ++printerFailures >= 3) useHecDocs = false;
          }
        }
        setMadeWith((m) => ({ ...m, [sid]: "old" }));
        oldCount += 1;
        const node = pageRefs.current[sid];
        if (!node) {
          setProgress((p) => ({ done: Math.min(p.done + 1, p.total), total: p.total }));
          continue;
        }

        // Ensure node matches content area
        node.style.width = `${CONTENT_W_PX}px`;
        node.style.minHeight = `${CONTENT_H_PX}px`;
        node.style.background = "#ffffff";

        await ensureLaidOut(node);
        await waitForFonts();
        await waitForImages(node);
        await ensureLaidOut(node);

        try {
          // Use html2canvas + jsPDF directly (safer than html2pdf.js)
          const { default: html2canvas } = await import("html2canvas");
          const { jsPDF } = await import("jspdf");
          const canvas = await html2canvas(node, {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            logging: false,
            windowWidth: CONTENT_W_PX,
          });

          const imgData = canvas.toDataURL("image/jpeg", 0.95);
          const pdf = new jsPDF({
            unit: "mm",
            format: "a4",
            orientation: "portrait",
          });

          const pdfWidth = pdf.internal.pageSize.getWidth();
          const pdfHeight = pdf.internal.pageSize.getHeight();
          const imgWidth = pdfWidth - 2 * MARGIN_MM;
          const imgHeight = (canvas.height * imgWidth) / canvas.width;

          pdf.addImage(imgData, "JPEG", MARGIN_MM, MARGIN_MM, imgWidth, Math.min(imgHeight, pdfHeight - 2 * MARGIN_MM));

          const blob = pdf.output("blob");
          pdfMapRef.current.set(sid, blob);
        } catch (err) {
          console.warn("PDF generation failed for", sid, err);
        } finally {
          setProgress((p) => ({ done: Math.min(p.done + 1, p.total), total: p.total }));
        }
      }

      setBuilding(false);
      setReady(pdfMapRef.current.size === pairs.length);
      if (pdfMapRef.current.size !== pairs.length) {
        toast({ title: "Some PDFs failed", description: `${pdfMapRef.current.size}/${pairs.length} ready` });
      } else {
        toast({ title: "PDFs ready", description: `${pairs.length} generated` });
      }
      if (oldCount) {
        toast({ title: "Some invoices use the old design", description: `${oldCount} of ${pairs.length}: the new design could not be made. The reason is shown in the window.` });
      }
    };

    const t = setTimeout(build, 50);
    return () => clearTimeout(t);
  }, [showPreview, pairs]);

  const handleZipDownload = async () => {
    if (!ready || pdfMapRef.current.size === 0) return;
    const zip = new JSZip();
    for (const pair of pairs) {
      const sid = pair.invoice.student.id;
      const blob = pdfMapRef.current.get(sid);
      if (!blob) continue;
      const fileName = `${sanitizeFilename(pair.invoice.student.full_name)}_${month}.pdf`;
      zip.file(fileName, blob);
    }
    const zipBlob = await zip.generateAsync({ type: "blob" });
    triggerDownload(zipBlob, `invoices-${month}-${pdfMapRef.current.size}.zip`);
  };

  const regenerate = () => {
    if (!showPreview || pairs.length === 0) return;
    setReady(false);
    setProgress({ done: 0, total: pairs.length });
    pdfMapRef.current = new Map();
    setBuilding(true);
    setShowPreview(false);
    setTimeout(() => setShowPreview(true), 0);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Bulk Invoice Download</CardTitle>
          <CardDescription>Preview invoices, then generate PDFs and ZIP</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="bulk-dl-scope" className="text-hec-small font-medium text-hec-ink">Scope</label>
              <Select value={scope} onValueChange={(v: Scope) => setScope(v)}>
                <SelectTrigger id="bulk-dl-scope">
                  <SelectValue placeholder="Select scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All students</SelectItem>
                  <SelectItem value="class">By class</SelectItem>
                  <SelectItem value="family">By family</SelectItem>
                </SelectContent>
              </Select>
              <label className="mt-2 flex min-h-hec-target select-none items-center gap-3 text-hec-small text-hec-ink">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-hec-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                />
                Include inactive students
              </label>
            </div>

            {scope === "class" && (
              <div className="space-y-2">
                <label htmlFor="bulk-dl-class" className="text-hec-small font-medium text-hec-ink">Class</label>
                <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                  <SelectTrigger id="bulk-dl-class">
                    <SelectValue placeholder="Choose a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === "family" && (
              <div className="space-y-2">
                <label htmlFor="bulk-dl-family" className="text-hec-small font-medium text-hec-ink">Family</label>
                <Select value={selectedFamilyId} onValueChange={setSelectedFamilyId}>
                  <SelectTrigger id="bulk-dl-family">
                    <SelectValue placeholder="Choose a family" />
                  </SelectTrigger>
                  <SelectContent>
                    {families.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Which students to load could not be read: not "no students" (C1). */}
          {idsFailed && (
            <ErrorState
              title="The students for this scope could not be loaded"
              body={`No invoice can be loaded until they are, so this does not mean there are none. Nothing was changed. ${(idsError as Error | null)?.message ?? ""}`}
              onRetry={() => { void refetchIds(); }}
              retrying={idsFetching}
            />
          )}

          <div className="flex flex-wrap items-center gap-3">
            {/* Outline: the Finance header's "Record a family payment" is the page's one filled primary (R6 Minor 11). */}
            <Button variant="outline" className="min-h-hec-target" onClick={loadInvoices} disabled={loadingInvoices || loadingIds || idsLoading || idsFailed}>
              {loadingInvoices ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />
                  Loading…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                  Load & Preview ({scopedIds.length})
                </>
              )}
            </Button>
            {/* The period in words; the YYYY-MM is what the PDF and ZIP file names carry. */}
            <div className="text-hec-small text-hec-ink-soft">
              Invoices for <span className="font-medium text-hec-ink">{dayjs(`${month}-01`).format("MMMM YYYY")}</span>
              {" · "}files named <span className="tabular-nums">{month}</span>
            </div>
          </div>

          {loadError && !loadingInvoices && (
            <div role="alert" className="break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
              <p className="font-medium text-hec-danger">The invoices could not be loaded.</p>
              <p className="mt-1 text-hec-ink-soft">Nothing was downloaded. {loadError}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] overflow-auto grid-cols-[minmax(0,1fr)]">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-hec-small tabular-nums text-hec-ink">
              {building ? (
                <>
                  Rendering PDFs… {progress.done}/{progress.total}
                </>
              ) : ready ? (
                <>PDFs ready: {pairs.length}</>
              ) : pairs.length ? (
                <>Preview ready. Click “Regenerate PDFs” if needed.</>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={regenerate} disabled={building || pairs.length === 0}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Regenerate PDFs
              </Button>
              <Button onClick={handleZipDownload} disabled={!ready}>
                <Download className="h-4 w-4 mr-2" />
                Download ZIP
              </Button>
            </div>
          </div>

          {fallbackReason && !building && (
            <div className="no-print mb-3 rounded-hec-md border border-hec-line-strong bg-hec-sunken p-3 text-hec-small text-hec-ink">
              {Object.values(madeWith).filter((v) => v === "old").length} invoice(s) used the old design because the new one could not be made: {fallbackReason}
            </div>
          )}

          {pairs.length === 0 ? (
            <div className="text-hec-small text-hec-ink-soft">No invoices loaded</div>
          ) : (
            <ul className="no-print divide-y divide-hec-line rounded-hec-md border border-hec-line">
              {sortedPairs.map((p) => {
                const sid = p.invoice.student.id;
                const how = madeWith[sid];
                return (
                  <li key={sid} className="flex items-center justify-between gap-3 px-3 py-2 text-hec-small">
                    <span className="text-hec-ink">{p.invoice.student.full_name}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-hec-ink-soft">
                        {how === "new" ? "New design" : how === "old" ? "Old design" : building ? "Waiting…" : "Not made"}
                      </span>
                      {pdfMapRef.current.get(sid) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const blob = pdfMapRef.current.get(sid);
                            if (!blob) return;
                            const url = URL.createObjectURL(blob);
                            window.open(url, "_blank", "noopener");
                            setTimeout(() => URL.revokeObjectURL(url), 60_000);
                          }}
                        >
                          Open
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {/* The old generator photographs these pages, so they stay laid out,
              off screen, for any invoice the new design could not make. */}
          {pairs.length > 0 && (
            <div aria-hidden="true" style={{ position: "fixed", left: "-10000px", top: 0 }}>
              {pairs.map((p) => (
                <div
                  key={p.invoice.student.id}
                  ref={(el) => {
                    pageRefs.current[p.invoice.student.id] = el;
                  }}
                  className="bulk-invoice-page bg-white p-0 border border-gray-200 shadow-sm"
                  style={{ width: `${CONTENT_W_PX}px`, minHeight: `${CONTENT_H_PX}px`, margin: "0 auto" }}
                >
                  <InvoicePrintView invoice={p.invoice} bankInfo={p.bankInfo} />
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <style>{`
        .page-break { break-after: page; }
        @media print {
          .no-print { display: none !important; }
          .page-break { display: block; page-break-after: always; }
          .print-page { page-break-inside: avoid; }
          @page { size: A4; margin: 0; }
        }
      `}</style>
    </>
  );
}
