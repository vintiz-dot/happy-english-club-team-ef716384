import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fetchInvoiceData } from "@/lib/invoice/fetchInvoiceData";
import { InvoicePrintView } from "./InvoicePrintView";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { InvoiceData, BankInfo } from "@/lib/invoice/types";
import { tryMakeDocument, invoiceDocData, downloadBlob } from "@/lib/hecDocs";
import { familyTuitionCopy, type FamilyTuitionCopyKey } from "@/lib/copy/familyTuition";

/** C5 FAM (R8 Minor 6): one key's words, Vietnamese first with the English after it when the family's page asks for both. */
const words = (k: FamilyTuitionCopyKey, bilingual: boolean) =>
  bilingual ? `${familyTuitionCopy[k].vi} · ${familyTuitionCopy[k].en}` : familyTuitionCopy[k].en;

interface InvoiceDownloadButtonProps {
  /** C4 FAM: the family's page says every word in Vietnamese too. Staff screens keep the English. */
  bilingual?: boolean;
  studentId: string;
  month: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg";
}

export function InvoiceDownloadButton({ 
  studentId, 
  month, 
  variant = "outline",
  size = "default",
  bilingual = false,
}: InvoiceDownloadButtonProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
  const [bankInfo, setBankInfo] = useState<BankInfo | null>(null);

  const loadInvoice = async () => {
    setLoading(true);
    try {
      const { invoice, bankInfo } = await fetchInvoiceData(studentId, month);
      setInvoiceData(invoice);
      setBankInfo(bankInfo);

      // The premium invoice PDF from HEC Docs downloads straight away. The
      // old preview + browser print opens only when that cannot be made.
      const doc = await tryMakeDocument("invoice", await invoiceDocData(invoice, bankInfo, month));
      if (doc) {
        downloadBlob(doc.blob, doc.filename);
        toast({ title: words("invoice.downloaded", bilingual), description: doc.filename });
        return;
      }

      toast({
        title: words("invoice.ready", bilingual),
        description: words("invoice.readyBody", bilingual),
      });
      setShowPreview(true);
    } catch (error: any) {
      // A family reads a plain sentence, never the raw error; staff keep the error's own text.
      toast(
        bilingual
          ? { title: words("invoice.failed", true), description: words("invoice.failedBody", true), variant: "destructive" }
          : { title: "Error loading invoice", description: error.message, variant: "destructive" },
      );
    } finally {
      setLoading(false);
    }
  };

  // The premium invoice PDF from HEC Docs; the browser's print stays as the fallback.
  const [making, setMaking] = useState(false);
  const handlePrint = async () => {
    if (!invoiceData) return window.print();
    setMaking(true);
    try {
      const doc = await tryMakeDocument("invoice", await invoiceDocData(invoiceData, bankInfo, month));
      if (doc) downloadBlob(doc.blob, doc.filename);
      else window.print();
    } finally {
      setMaking(false);
    }
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={loadInvoice}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        <span className="ml-2">
          {bilingual ? (
            <>
              <span lang="vi">{familyTuitionCopy["invoice.download"].vi}</span>
              <span> · {familyTuitionCopy["invoice.download"].en}</span>
            </>
          ) : (
            familyTuitionCopy["invoice.download"].en
          )}
        </span>
      </Button>

      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] overflow-auto">
          {invoiceData && (
            <>
              <div className="flex justify-end gap-2 mb-4 no-print">
                <Button onClick={handlePrint} disabled={making}>
                  {making && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {bilingual ? (
                    <>
                      <span lang="vi">{familyTuitionCopy["invoice.print"].vi}</span>
                      <span> · {familyTuitionCopy["invoice.print"].en}</span>
                    </>
                  ) : (
                    familyTuitionCopy["invoice.print"].en
                  )}
                </Button>
                <Button variant="outline" onClick={() => setShowPreview(false)}>
                  {bilingual ? (
                    <>
                      <span lang="vi">{familyTuitionCopy["invoice.close"].vi}</span>
                      <span> · {familyTuitionCopy["invoice.close"].en}</span>
                    </>
                  ) : (
                    familyTuitionCopy["invoice.close"].en
                  )}
                </Button>
              </div>
              <InvoicePrintView invoice={invoiceData} bankInfo={bankInfo} />
            </>
          )}
        </DialogContent>
      </Dialog>

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
