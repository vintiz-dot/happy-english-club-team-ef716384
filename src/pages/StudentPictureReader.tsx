import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useSetsForStudent, type ChildSet } from "@/hooks/useLanguageSupport";
import { PictureStrip } from "@/components/language-support/PictureStrip";
import { ATTRIBUTION } from "@/lib/languageSupport/strip";
import { speak } from "@/lib/video/kidVideo";
import { pressable } from "@/components/fx/PaperPress";
import { EmptyState, Page, PageHeader, SkeletonRows, Surface } from "@/components/aurelia";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { readingLine, useReadingCopy } from "@/lib/copy/studentReading";
import { PageError } from "@/components/student/looking/PageError";

/**
 * "Picture Reader": the sets a teacher has switched on for the child's
 * classes, read one sentence at a time. Read only. Big pictures, big words,
 * a Listen button, and a tap on any picture says its word.
 *
 * Project Aurelia (STU-LOOKING): the frame only (Page + PageHeader, a reading-width column, the four states). The
 * strips render exactly as before through PictureStrip, and the ARASAAC attribution line stays visible on both the
 * list and the reader (CC BY-NC-SA: AGENTS.md, "Language Support").
 */
export default function StudentPictureReader() {
  const { studentId } = useStudentProfile();
  const t = useReadingCopy();
  const { data: sets = [], isLoading, isError, refetch, isFetching } = useSetsForStudent(studentId);
  const [open, setOpen] = useState<ChildSet | null>(null);

  return (
    <Layout title="Picture reader">
      <Page variant="reading" className={LOOK_FIT}>
        <PageHeader
          title={readingLine(t.en("pr.title"), t.vi("pr.title"), t.beneath)}
          description={
            t.beneath
              ? readingLine(t.en("pr.sub"), t.vi("pr.sub"), true)
              : `${t.en("pr.sub")} · ${t.vi("pr.sub")}`
          }
        />

        {open ? (
          <Reader set={open} onBack={() => setOpen(null)} />
        ) : isLoading ? (
          <SkeletonRows rows={3} figure={false} label={`${t.en("pr.loading")}…`} />
        ) : isError ? (
          <PageError
            title={<LkText k="lk.loadFailed" />}
            body={<LkText k="lk.loadFailedBody" />}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : sets.length === 0 ? (
          <EmptyState kind="none" title={readingLine(t.en("pr.empty"), t.vi("pr.empty"), t.beneath)} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {sets.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setOpen(s)}
                  className={`${pressable} min-h-[5.5rem] w-full rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left shadow-hec-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring`}
                >
                  <div className="break-words text-hec-h3 font-medium text-hec-ink">{s.title}</div>
                  <div className="text-hec-small text-hec-ink-soft">
                    {readingLine(
                      `${t.en(s.sentences.length === 1 ? "pr.sentenceOne" : "pr.sentenceMany", { n: s.sentences.length })} · ${s.class_names.join(", ")}`,
                      t.vi(s.sentences.length === 1 ? "pr.sentenceOne" : "pr.sentenceMany", { n: s.sentences.length }),
                      t.beneath,
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-center text-hec-caption text-hec-ink-soft">{ATTRIBUTION}</p>
      </Page>
    </Layout>
  );
}

function Reader({ set, onBack }: { set: ChildSet; onBack: () => void }) {
  const t = useReadingCopy();
  const [i, setI] = useState(0);
  const total = set.sentences.length;
  const sentence = set.sentences[i];
  useEffect(() => () => { if (typeof window !== "undefined") window.speechSynthesis?.cancel(); }, []);

  if (!sentence) {
    return <Button variant="secondary" onClick={onBack}>← {t.en("pr.back")}</Button>;
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="quiet" className="h-auto min-h-hec-target whitespace-normal py-2 text-left" onClick={onBack}>← {readingLine(t.en("pr.allStories"), t.vi("pr.allStories"), t.beneath)}</Button>
        <span className="text-hec-small tabular-nums text-hec-ink-soft">{i + 1} / {total}</span>
      </div>
      {set.description && <p className="text-hec-body text-hec-ink-soft">{set.description}</p>}
      <Surface tone="plain" padding="lg" className="flex min-h-[14rem] items-center">
        <PictureStrip cells={sentence.cells} mode="reader" onCellClick={(cell) => speak(cell.text)} />
      </Surface>
      <p className="text-center text-hec-caption text-hec-ink-soft"><LkText k="lk.reader.safe" /></p>
      <div className="flex gap-2">
        <Button size="lg" variant="secondary" className="h-auto min-h-[3.5rem] flex-1 whitespace-normal py-2 text-base" disabled={i === 0} onClick={() => setI(i - 1)}>
          <ChevronLeft className="mr-1 h-5 w-5" aria-hidden="true" /> {readingLine(t.en("pr.back"), t.vi("pr.back"), t.beneath)}
        </Button>
        <Button size="lg" variant="secondary" className="h-auto min-h-[3.5rem] flex-1 whitespace-normal py-2 text-base" onClick={() => speak(sentence.text)}>
          <Volume2 className="mr-1.5 h-5 w-5" aria-hidden="true" /> {readingLine(t.en("pr.listen"), t.vi("pr.listen"), t.beneath)}
        </Button>
        <Button size="lg" className="h-auto min-h-[3.5rem] flex-1 whitespace-normal py-2 text-base" disabled={i >= total - 1} onClick={() => setI(i + 1)}>
          {readingLine(t.en("pr.next"), t.vi("pr.next"), t.beneath)} <ChevronRight className="ml-1 h-5 w-5" aria-hidden="true" />
        </Button>
      </div>
      {i >= total - 1 && <p className="text-center text-hec-h3 text-hec-ink">{readingLine(t.en("pr.end"), t.vi("pr.end"), t.beneath)}</p>}
    </div>
  );
}
