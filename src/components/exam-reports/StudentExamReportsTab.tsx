import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Download, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { RichTextView } from "@/components/rich-text";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { LkText } from "@/components/student/looking/LkText";
import { useCopy } from "@/lib/copy/useCopy";

interface StudentExamReportsTabProps {
  studentId: string;
}

interface PdfUrlState {
  [reportId: string]: string;
}

const BUTTON = cn(
  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md border px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec disabled:cursor-not-allowed disabled:opacity-60",
  FOCUS,
);
const BUTTON_PRIMARY = cn(BUTTON, "border-hec-action bg-hec-action text-hec-on-action hover:bg-hec-action/90");
const BUTTON_SECONDARY = cn(BUTTON, "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken");

/**
 * The exam reports a teacher posted for this child: a list, newest first, each with its title, class and dates and the
 * existing read-online / preview / download actions. Project Aurelia (STU-LOOKING): the four states (a skeleton, an
 * EmptyState in the child's words, an ErrorState with Retry when the read fails: it used to show the empty sentence,
 * the list), tokens only. The page around it (heading) belongs to the student dashboard. The rows carry no teacher
 * name, so none is shown (status file, "Needs backend").
 */
export function StudentExamReportsTab({ studentId }: StudentExamReportsTabProps) {
  const { toast } = useToast();
  const [pdfUrls, setPdfUrls] = useState<PdfUrlState>({});
  const [downloading, setDownloading] = useState<Record<string, boolean>>({});
  const { en } = useCopy();

  const { data: reports, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-exam-reports", studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_reports")
        .select("id, title, content_html, file_storage_key, file_name, exam_date, classes(name), created_at")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const ensurePdfUrl = async (reportId: string, storageKey: string) => {
    if (pdfUrls[reportId]) return pdfUrls[reportId];
    const { data, error } = await supabase.storage
      .from("exam-reports")
      .createSignedUrl(storageKey, 3600);
    if (error || !data?.signedUrl) {
      toast({ title: "Could not load PDF", description: error?.message, variant: "destructive" });
      return null;
    }
    setPdfUrls((p) => ({ ...p, [reportId]: data.signedUrl }));
    return data.signedUrl;
  };

  const handleDownload = async (reportId: string, storageKey: string, fileName: string) => {
    setDownloading((d) => ({ ...d, [reportId]: true }));
    try {
      const url = await ensurePdfUrl(reportId, storageKey);
      if (!url) return;
      const resp = await fetch(url);
      const blob = await resp.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    } catch (err: any) {
      toast({ title: "Download failed", description: err.message, variant: "destructive" });
    } finally {
      setDownloading((d) => ({ ...d, [reportId]: false }));
    }
  };

  if (isLoading) return <SkeletonRows rows={3} figure={false} label={en("lk.loading")} />;

  if (isError) {
    return (
      <ErrorState
        title={<LkText k="lk.exam.errorTitle" />}
        body={<LkText k="lk.loadFailedBody" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (!reports || reports.length === 0) {
    return (
      <EmptyState
        kind="none"
        title={<LkText k="lk.exam.emptyTitle" />}
        body={<LkText k="lk.exam.emptyBody" />}
      />
    );
  }

  return (
    <div className="min-w-0">
      {reports.map((r: any) => (
        <ExamReportCard
          key={r.id}
          report={r}
          pdfUrl={pdfUrls[r.id] || null}
          onLoadPdf={() => r.file_storage_key && ensurePdfUrl(r.id, r.file_storage_key)}
          onDownload={() => r.file_storage_key && r.file_name && handleDownload(r.id, r.file_storage_key, r.file_name)}
          downloading={!!downloading[r.id]}
        />
      ))}
    </div>
  );
}

function ExamReportCard({
  report, pdfUrl, onLoadPdf, onDownload, downloading,
}: {
  report: any;
  pdfUrl: string | null;
  onLoadPdf: () => void;
  onDownload: () => void;
  downloading: boolean;
}) {
  const [pdfRequested, setPdfRequested] = useState(false);
  // Open, as before: the written report was always shown; the button now lets a reader fold it away.
  const [reading, setReading] = useState(true);
  const bodyId = `exam-${report.id}`;
  const posted = format(new Date(report.created_at), "MMM d, yyyy");
  const examOn = report.exam_date ? format(new Date(report.exam_date), "MMM d, yyyy") : null;
  const hasFile = !!report.file_storage_key;

  return (
    <article className="min-w-0 space-y-4 border-t border-hec-line py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">{report.title}</h2>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-hec-small tabular-nums text-hec-ink-soft">
            {report.classes?.name ? <span>{report.classes.name}</span> : null}
            {examOn ? <span><LkText k="lk.exam.examDate" vars={{ date: examOn }} /></span> : null}
            <span><LkText k="lk.exam.posted" vars={{ date: posted }} /></span>
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:shrink-0 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
          {report.content_html ? (
            <button type="button" className={BUTTON_SECONDARY} aria-expanded={reading} aria-controls={bodyId} onClick={() => setReading((v) => !v)}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              {reading ? <LkText k="lk.exam.hide" /> : <LkText k="lk.exam.read" />}
            </button>
          ) : null}
          {hasFile && report.file_name ? (
            <button type="button" className={BUTTON_PRIMARY} onClick={onDownload} disabled={downloading}>
              {downloading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
              <LkText k="lk.exam.download" />
            </button>
          ) : null}
        </div>
      </div>

      {report.content_html && reading ? (
        <div id={bodyId}>
          <RichTextView
            className="prose prose-sm max-w-none text-hec-ink md:prose-base"
            html={report.content_html}
          />
        </div>
      ) : null}

      {hasFile ? (
        <div className="overflow-hidden rounded-hec-md border border-hec-line bg-hec-sunken">
          {!pdfRequested ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <FileText className="h-8 w-8 text-hec-ink-soft" aria-hidden="true" />
              <p className="break-words text-hec-small text-hec-ink-soft">{report.file_name}</p>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => { setPdfRequested(true); onLoadPdf(); }}>
                <LkText k="lk.exam.preview" />
              </button>
            </div>
          ) : pdfUrl ? (
            <iframe
              src={pdfUrl}
              className="h-[600px] w-full bg-hec-surface"
              title={report.title}
            />
          ) : (
            <div className="flex justify-center p-6" role="status">
              <Loader2 className="h-6 w-6 motion-safe:animate-spin text-hec-ink-faint" aria-hidden="true" />
              <span className="sr-only">Loading the PDF</span>
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
}
