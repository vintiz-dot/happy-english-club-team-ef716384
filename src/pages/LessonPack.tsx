/**
 * /lesson-pack/:sessionId - one lesson's pack (owner, 10 Dec 2026; TA 48h expiry, 26 Dec 2026): what the lesson is,
 * its run sheet, the teacher's copy, and the paper for the recall check at the start of class.
 *
 * Who may open it is decided by the database (lesson_pack_data):
 *   - Admins and the class's lead teachers: any date, and may choose which deck the lesson uses.
 *   - The school laptop's printing account: on the lesson's own day only, read/print only.
 *   - Teaching assistants assigned to the lesson: ONLY from 00:00 on the lesson's own day until 48 hours after the
 *     lesson ends, read/print only (no book-wide deck switcher), and wiped immediately once the 48 hours expire.
 */
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, FileDown, FolderOpen, Loader2, Presentation, Printer } from "lucide-react";
import Layout from "@/components/Layout";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonCard, SkeletonText, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RunSheetView } from "@/components/lessonPack/RunSheetView";
import { useAuth } from "@/hooks/useAuth";
import { useTaMaterialAccess } from "@/hooks/useTaMaterialAccess";
import { desktopPrint } from "@/lib/desktop";
import { deviceId } from "@/lib/desktopCheckin";
import { classBook } from "@/lib/lessonDecks/views";
import { bookFor, loadPack, packError, packMissing, setDeck, type Pack } from "@/lib/lessonPack/api";
import { answerKey, buildPile, quizSheet, runSheetDoc } from "@/lib/lessonPack/paper";
import { downloadPaper, printFullClassPackInBrowser, printPack } from "@/lib/lessonPack/printJob";
import { courseLabel, pileWords, printStateWords, type PrintState } from "@/lib/lessonPack/runSheet";
import { taExpiryLabel, taLessonWindow } from "@/lib/taLessonWindow";

const TONE: Record<PrintState, "neutral" | "success" | "warn" | "danger" | "brass"> = {
  none: "neutral", claimed: "brass", printed: "success", nothing: "neutral", skipped: "neutral", failed: "danger", missed: "danger",
};
const select = "mt-1 block min-h-hec-target w-full max-w-xl rounded-hec-md border border-hec-line bg-hec-surface px-3 text-hec-body text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export default function LessonPack() {
  const { sessionId = "" } = useParams();
  const { role } = useAuth();
  const taAccess = useTaMaterialAccess();
  const qc = useQueryClient();
  const key = useMemo(() => ["lesson-pack", "one", sessionId] as const, [sessionId]);
  const pack = useQuery({
    queryKey: key,
    queryFn: () => loadPack(sessionId),
    enabled: !!sessionId && !taAccess.checkingStaff,
    retry: false,
    staleTime: 30_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [askAgain, setAskAgain] = useState(false);
  const bridge = desktopPrint();

  const body = () => {
    if (taAccess.checkingStaff || pack.isLoading) return <div className="space-y-4"><SkeletonCard /><SkeletonText lines={6} /></div>;
    if (pack.isError) {
      const e = pack.error;
      const msg = packError(e);
      if (packMissing(e)) return <EmptyState kind="processing" title="Lesson packs are not switched on yet" body="This part of the app arrives with the next update. Open the page again in a few minutes." />;
      if (/opens on the day of the lesson/i.test(msg)) {
        return (
          <EmptyState
            kind="forbidden"
            title="Not open yet"
            body="For teaching assistants, a lesson pack opens on the morning of the lesson day so future lessons stay out of view until today."
            action={<Button asChild variant="outline" className="min-h-hec-target"><Link to="/lesson-packs">Back to today's lesson packs</Link></Button>}
          />
        );
      }
      if (/expired 48 hours after/i.test(msg)) {
        return (
          <EmptyState
            kind="forbidden"
            title="This lesson pack has expired"
            body="Lesson packs and resources for teaching assistants remain available for 48 hours after class ends and are then wiped automatically."
            action={<Button asChild variant="outline" className="min-h-hec-target"><Link to="/lesson-packs">Back to today's lesson packs</Link></Button>}
          />
        );
      }
      if (/for its teachers/i.test(msg)) return <EmptyState kind="forbidden" title="This lesson's pack is for its teachers" body="Open it signed in as the lesson's teacher or assistant, or ask an admin." />;
      return <ErrorState title="The lesson pack could not be loaded" body={msg} onRetry={() => void pack.refetch()} retrying={pack.isFetching} />;
    }
    const p = pack.data as Pack | null;
    if (!p?.data) return <EmptyState kind="none" title="No such lesson" body="This lesson is not in the timetable any more." />;

    const isTaRestricted = taAccess.isTaOnly || Boolean(p.data.ta_only) || (role !== "admin" && Boolean(p.data.ta_window));
    if (taAccess.isTaOnly || p.data.ta_only) {
      const liveWin = taLessonWindow(p.data.session, taAccess.nowUtcMs);
      if (liveWin && !liveWin.open) {
        return (
          <EmptyState
            kind="forbidden"
            title={liveWin.state === "upcoming" ? "Not open yet" : "This lesson pack has expired"}
            body={
              liveWin.state === "upcoming"
                ? "For teaching assistants, a lesson pack opens on the morning of the lesson day."
                : "Lesson packs and resources for teaching assistants remain available for 48 hours after class ends and are then wiped automatically."
            }
            action={<Button asChild variant="outline" className="min-h-hec-target"><Link to="/lesson-packs">Back to today's lesson packs</Link></Button>}
          />
        );
      }
    }

    return loaded(p, isTaRestricted);
  };

  function loaded(p: Pack, isTaRestricted: boolean) {
    const d = p.data, sheet = p.sheet;
    const book = isTaRestricted ? null : bookFor(p, classBook(d.session.curriculum));
    const pile = buildPile(d, sheet, { spare: d.settings.spare_copies, runSheetOnPaper: d.settings.run_sheet_on_paper });
    const state = d.print.state;
    const taWin = taAccess.isTaOnly || d.ta_only ? taLessonWindow(d.session, taAccess.nowUtcMs) : null;
    const refresh = () => qc.invalidateQueries({ queryKey: ["lesson-pack"] });
    const act = async (name: string, fn: () => Promise<string | void>) => {
      setBusy(name); setNote(null);
      try { const said = await fn(); if (said) setNote({ ok: true, text: said }); } catch (e) { setNote({ ok: false, text: packError(e) }); }
      await refresh();
      setBusy(null);
    };
    const printNow = () => act("print", async () => {
      const device = deviceId(window.localStorage) ?? "page";
      const out = await printPack(p, device, { force: true, byHand: true });
      if (out.state === "failed" || out.state === "busy") throw new Error(out.said);
      return out.said;
    });
    const units = book ? [...new Set(book.decks.map((x) => x.unit))] : [];
    const slidesHref = `/teacher/books?view=decks&class=${encodeURIComponent(d.session.class_id)}&session=${encodeURIComponent(d.session.id)}`;
    const resourcesHref = `/teacher/resources?class=${encodeURIComponent(d.session.class_id)}&session=${encodeURIComponent(d.session.id)}`;

    return (
      <div className="space-y-10">
        <Surface padding="md" className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-hec-caption font-medium uppercase tracking-wide text-hec-ink-soft">This lesson</p>
              {sheet.lesson ? (
                <>
                  <h2 className="font-display text-hec-h2 font-medium text-hec-ink">{sheet.lesson.title}</h2>
                  <p className="text-hec-body text-hec-ink-soft">{sheet.lesson.course}{sheet.lesson.pages ? ` · ${sheet.lesson.pages}` : ""}</p>
                  <p className="text-hec-small text-hec-ink-soft">{sheet.lesson.why}</p>
                </>
              ) : (
                <p className="text-hec-body text-hec-ink">{sheet.lessonNote}</p>
              )}
            </div>
            {taWin?.open ? (
              <StatusBadge tone="neutral" icon={Clock} nowrap={false}>
                {taExpiryLabel(taWin.expiresAtUtcMs, taAccess.nowUtcMs)}
              </StatusBadge>
            ) : null}
          </div>
          {sheet.lesson && (sheet.lesson.objectives.length || sheet.lesson.focus.length) ? (
            <ul className="list-disc space-y-1 pl-5 text-hec-body text-hec-ink">
              {[...sheet.lesson.objectives, ...sheet.lesson.focus].map((o) => <li key={o}>{o}</li>)}
            </ul>
          ) : null}
          {isTaRestricted ? (
            !sheet.lesson ? (
              <p className="text-hec-small text-hec-ink-soft">The class's teacher chooses which lesson deck is taught here.</p>
            ) : null
          ) : book ? (
            <div>
              <Label htmlFor="lesson-pack-deck" className="text-hec-caption text-hec-ink-soft">Not the right lesson? Choose it</Label>
              <select id="lesson-pack-deck" className={select} disabled={!!busy} value={d.deck.chosen ?? ""}
                onChange={(e) => void act("deck", async () => { await setDeck(d.session.id, e.target.value || null); return e.target.value ? "Lesson changed. The run sheet below is the new one." : "Back to the app's own suggestion."; })}>
                <option value="">The app's suggestion</option>
                {units.map((u) => {
                  const decks = book.decks.filter((x) => x.unit === u);
                  return (
                    <optgroup key={u} label={courseLabel({ curriculum: book.curriculum, level: book.level, unit: u, title: decks[0]?.unitTitle })}>
                      {decks.map((x) => <option key={x.id} value={x.id}>Lesson {x.lesson}: {x.title}</option>)}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          ) : (
            <p className="text-hec-small text-hec-ink-soft">This class has no book with slides in the app, so there is no lesson to choose here.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {p.deck ? (
              <>
                <Button variant="outline" className="min-h-hec-target" disabled={!!busy} onClick={() => void act("copy", async () => {
                  const { printDeck } = await import("@/components/lessonDecks/DeckPlayer");
                  await printDeck(p.deck!.deck, d.roster.map((r) => r.name), p.deck!.unit, "teacher");
                })}>
                  {busy === "copy" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <FileDown aria-hidden="true" className="h-4 w-4" />}
                  Teacher's copy (PDF)
                </Button>
                <Button variant="outline" className="min-h-hec-target" asChild>
                  <Link to={slidesHref}><Presentation aria-hidden="true" className="h-4 w-4" />Open the slides</Link>
                </Button>
              </>
            ) : null}
            <Button variant="outline" className="min-h-hec-target" asChild>
              <Link to={resourcesHref}><FolderOpen aria-hidden="true" className="h-4 w-4" />Lesson resources</Link>
            </Button>
          </div>
        </Surface>

        <Section title="On paper" description="Eco-friendly A4 duplex pack (maximum 2 papers per child): last lesson's recall check on 1 sheet (front & back), plus an optional homework sheet only for children who have not submitted in the app." size="md">
          <Surface padding="sm" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={TONE[state] ?? "neutral"} nowrap={false}>{printStateWords(state, d.print.detail, d.prev.date)}</StatusBadge>
            </div>
            {pile ? (
              <p className="text-hec-body text-hec-ink">The pile: a cover page, {pileWords(pile.detail)}.</p>
            ) : (
              <p className="text-hec-body text-hec-ink-soft">{d.roster.length ? sheet.recall.why : "No child is on this lesson's list, so there is nothing to print."}</p>
            )}
            {pile ? (
              <div className="flex flex-wrap gap-2">
                {bridge ? (
                  <Button className="min-h-hec-target" disabled={!!busy} onClick={() => (state === "printed" ? setAskAgain(true) : void printNow())}>
                    {busy === "print" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Printer aria-hidden="true" className="h-4 w-4" />}
                    {busy === "print" ? "Printing" : state === "printed" ? "Print again" : "Print now"}
                  </Button>
                ) : null}
                <Button variant={bridge ? "outline" : "default"} className="min-h-hec-target" disabled={!!busy} onClick={() => void act("print-all", () => printFullClassPackInBrowser(p))}>
                  {busy === "print-all" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Printer aria-hidden="true" className="h-4 w-4" />}
                  {busy === "print-all" ? "Preparing pack..." : "Print all students' pack"}
                </Button>
                <Button variant="outline" className="min-h-hec-target" disabled={!!busy} onClick={() => void act("key", () => downloadPaper(answerKey(d)))}>
                  <FileDown aria-hidden="true" className="h-4 w-4" />Answer key (PDF)
                </Button>
                <Button variant="outline" className="min-h-hec-target" disabled={!!busy} onClick={() => void act("blank", () => downloadPaper(quizSheet(d, null)))}>
                  <FileDown aria-hidden="true" className="h-4 w-4" />Quiz sheet, no name (PDF)
                </Button>
              </div>
            ) : null}
            {pile ? (
              <p className="text-hec-small text-hec-ink-soft">
                {state === "failed" || state === "missed"
                  ? "Automatic printing did not complete. Use Print all students' pack above to print every child's named sheet, the cover page, and the answer key on any printer or save as PDF."
                  : "Printer unavailable or away from the school laptop? Press Print all students' pack to print every child's named sheet and the answer key from any browser or save as PDF."}
              </p>
            ) : null}
            {note ? <p role="status" className={note.ok ? "text-hec-small text-hec-ink" : "text-hec-small text-hec-danger"}>{note.text}</p> : null}
          </Surface>
        </Section>

        <Section title="Run sheet" size="md"
          action={<Button variant="outline" size="sm" className="min-h-hec-target" disabled={!!busy} onClick={() => void act("sheet", () => downloadPaper(runSheetDoc(sheet)))}><FileDown aria-hidden="true" className="h-4 w-4" />Run sheet (PDF)</Button>}>
          <RunSheetView sheet={sheet} />
        </Section>

        <ConfirmDestructiveDialog
          open={askAgain}
          onOpenChange={setAskAgain}
          title="Print this lesson's papers again?"
          description={`They were printed already. This prints the whole pile once more: a cover page, ${pile ? pileWords(pile.detail) : "the papers"}.`}
          keepLabel="Keep the first pile"
          actionLabel="Print again"
          busyLabel="Printing"
          tone="confirm"
          onConfirm={() => printNow()}
        />
      </div>
    );
  }

  const s = pack.data?.sheet;
  return (
    <Layout>
      <Page variant="workspace">
        <PageHeader
          breadcrumb={[{ label: "Lesson packs", to: "/lesson-packs" }, { label: s ? s.className : "Lesson" }]}
          eyebrow="Lesson pack"
          title={s ? `${s.className} · ${s.day}` : "Lesson pack"}
          description={s ? `${s.time}${s.teacher ? ` · ${s.teacher}` : ""}` : undefined}
        />
        {body()}
      </Page>
    </Layout>
  );
}
