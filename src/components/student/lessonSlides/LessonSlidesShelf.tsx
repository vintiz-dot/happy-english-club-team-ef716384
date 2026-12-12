/**
 * Lesson slides on the student Resources page (owner, 5 Dec 2026: "share all lesson slides, student facing version,
 * with all the enrolled students in the resources part. make it very obvious, for sun especially list all the debate
 * topics for each class, and share all student facing materials").
 *
 * For each class the child is enrolled in now whose course book has lesson decks (classes.curriculum, views.ts
 * classBook), every unit's lessons and practice sheets are listed, newest-taught first in view: the lesson the
 * teacher last presented is "This week" (student_class_deck_now; absent before that migration, then nothing is
 * marked). Everything shown is the STUDENT COPY: decks, units and worksheets go through audience.ts first, so no
 * answer, listening script, teacher note or teacher link reaches a child. Tests (the unit's checks and mocks) are
 * not listed: they are sat in class. Sun Class also gets every debate topic of its year, lesson by lesson.
 *
 * Loaded lazily by StudentResources: the decks are large and only this page needs them.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, ChevronRight, Download, FileText, Mic, Presentation, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia/shared";
import { readingLine } from "@/lib/copy/studentReading";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CATALOG, type UnitEntry } from "@/lib/lessonDecks/catalog.generated";
import { unitLabel } from "@/lib/lessonDecks/unitLabel";
import { useUnits } from "@/lib/lessonDecks/useUnits";
import { LESSONS, TERMS } from "@/content/lessonDecks/hec-ielts/programme";
import { classBook } from "@/lib/lessonDecks/views";
import { studentDeck, studentUnit, studentWorksheet } from "@/lib/lessonDecks/audience";
import { castSlide } from "@/lib/lessonDecks/names";
import { debateTopics, findDeck, shelfUnits, type DebateTopic } from "@/lib/lessonDecks/studentShelf";
import type { Deck, Unit, Worksheet } from "@/lib/lessonDecks/types";
import { SlideContext, SlideView, WorksheetView } from "@/components/lessonDecks/SlideView";
import { printDeck, printWorksheet } from "@/components/lessonDecks/DeckPlayer";

export type ShelfClass = { id: string; name: string; curriculum: string | null };

type Open =
  | { kind: "deck"; unit: Unit; deck: Deck; slide: number }
  | { kind: "worksheet"; unit: Unit; ws: Worksheet };

const BTN = cn(
  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md border px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec",
  FOCUS,
);
const PRIMARY = cn(BTN, "border-hec-action bg-hec-action text-hec-on-action hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50");
const SECONDARY = cn(BTN, "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-50");

export default function LessonSlidesShelf({ studentId, classes, beneath, viFirst = false }: { studentId: string; classes: ShelfClass[]; beneath: boolean; viFirst?: boolean }) {
  const [open, setOpen] = useState<Open | null>(null);

  // Where each class is: the deck the teacher last presented. Optional (the function may not be installed yet).
  const { data: nowByClass = {} } = useQuery({
    queryKey: ["student-class-deck-now", studentId],
    enabled: !!studentId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // Not in the generated types until 20261205131000 is applied and the types are regenerated.
      const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc.call(supabase, "student_class_deck_now", { p_student_id: studentId });
      if (error) return {} as Record<string, string>;
      const out: Record<string, string> = {};
      for (const r of (data ?? []) as { class_id: string; deck_id: string }[]) out[r.class_id] = r.deck_id;
      return out;
    },
  });

  const shelves = useMemo(
    () =>
      classes
        .map((c) => {
          const book = classBook(c.curriculum);
          return { cls: c, book, units: shelfUnits(CATALOG, book) };
        })
        .filter((s) => s.units.length > 0),
    [classes],
  );

  if (shelves.length === 0) return null;

  return (
    <div className="space-y-6">
      {shelves.map(({ cls, book, units }) => (
        <ClassShelfLoader
          key={cls.id}
          name={cls.name}
          units={units}
          ielts={book?.curriculum === "hec-ielts-sl" ? book.level : null}
          nowDeckId={nowByClass[cls.id] ?? null}
          beneath={beneath}
          viFirst={viFirst}
          onOpen={setOpen}
        />
      ))}
      <Viewer open={open} onClose={() => setOpen(null)} onOpen={setOpen} beneath={beneath} viFirst={viFirst} />
    </div>
  );
}

/** Downloads only this class's book (its units' files), then shows the shelf. */
function ClassShelfLoader({ units: entries, ...rest }: { name: string; units: UnitEntry[]; ielts: number | null; nowDeckId: string | null; beneath: boolean; viFirst?: boolean; onOpen: (o: Open) => void }) {
  const units = useUnits(entries);
  if (!units) {
    return (
      <p role="status" className="rounded-hec-lg border border-hec-line bg-hec-raised p-5 text-hec-small text-hec-ink-soft">
        {readingLine(`Loading ${rest.name}'s lesson slides…`, `Đang tải bài giảng của lớp ${rest.name}…`, rest.beneath, undefined, rest.viFirst)}
      </p>
    );
  }
  return <ClassShelf units={units} {...rest} />;
}

function ClassShelf({
  name, units, ielts, nowDeckId, beneath, viFirst = false, onOpen,
}: { name: string; units: Unit[]; ielts: number | null; nowDeckId: string | null; beneath: boolean; viFirst?: boolean; onOpen: (o: Open) => void }) {
  const now = findDeck(units, nowDeckId);
  const nowUnit = now ? units[now.unit] : null;
  const nowDeck = now && nowUnit ? nowUnit.decks[now.deck] : null;
  const lessonCount = units.reduce((n, u) => n + u.decks.length, 0);
  const topics = useMemo(() => (ielts ? debateTopics(LESSONS, TERMS, units, ielts) : []), [ielts, units]);

  return (
    <section
      aria-labelledby={`shelf-${name}`}
      className="overflow-hidden rounded-hec-lg border-2 border-hec-action bg-gradient-to-br from-amber-50 via-hec-raised to-sky-50 shadow-sm dark:from-amber-950/30 dark:to-sky-950/30"
    >
      <header className="flex flex-wrap items-start gap-4 border-b border-hec-line bg-hec-action px-5 py-4 text-hec-on-action">
        <Presentation className="mt-1 h-8 w-8 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id={`shelf-${name}`} className="font-display text-2xl font-semibold leading-tight">
            {readingLine(`${name}: lesson slides`, `${name}: bài giảng trên lớp`, beneath, "[&>span:last-child]:text-hec-on-action/80", viFirst)}
          </h2>
          <p className="mt-1 text-hec-small opacity-90">
            {readingLine(
              `Every lesson's slides and practice sheets (${lessonCount} lessons). Look back at a lesson or get ready for the next one.`,
              `Tất cả bài giảng và phiếu luyện tập (${lessonCount} buổi). Xem lại bài cũ hoặc chuẩn bị cho buổi sau.`,
              beneath,
              "[&>span:last-child]:text-hec-on-action/80",
              viFirst,
            )}
          </p>
        </div>
      </header>

      <div className="space-y-5 p-5">
        {nowDeck && nowUnit && (
          <div className="flex flex-wrap items-center gap-4 rounded-hec-md border-2 border-amber-400 bg-amber-100 p-4 dark:bg-amber-900/40">
            <Sparkles className="h-7 w-7 shrink-0 text-amber-700 dark:text-amber-200" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-hec-caption font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-100">
                {readingLine("This week's lesson", "Bài học tuần này", beneath, undefined, viFirst)}
              </p>
              <p className="text-xl font-semibold text-hec-ink">Lesson {nowDeck.lesson}: {nowDeck.title}</p>
              <p className="text-hec-small text-hec-ink-soft">{unitLabel(nowUnit)}</p>
            </div>
            <button type="button" className={PRIMARY} onClick={() => onOpen({ kind: "deck", unit: nowUnit, deck: nowDeck, slide: 0 })}>
              <Presentation className="h-5 w-5" aria-hidden="true" />
              {readingLine("Open the slides", "Mở bài giảng", false)}
            </button>
          </div>
        )}

        {ielts && topics.length > 0 && <DebateList topics={topics} units={units} nowDeckId={nowDeckId} beneath={beneath} viFirst={viFirst} onOpen={onOpen} />}

        <div className="space-y-3">
          {units.map((u, ui) => (
            <details
              key={`${u.curriculum}-${u.level}-${u.unit}`}
              open={now ? now.unit === ui : ui === 0}
              className="group rounded-hec-md border border-hec-line bg-hec-raised"
            >
              <summary className={cn("flex min-h-hec-target cursor-pointer list-none items-center gap-3 px-4 py-3", FOCUS)}>
                <BookOpen className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                <span className="min-w-0 flex-1 font-semibold text-hec-ink">{unitLabel(u)}</span>
                <span className="text-hec-caption text-hec-ink-soft">{u.decks.length} lessons</span>
                <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
              </summary>
              <ul className="divide-y divide-hec-line border-t border-hec-line">
                {u.decks.map((d) => {
                  const isNow = d.id === nowDeckId;
                  return (
                    <li key={d.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", isNow && "bg-amber-50 dark:bg-amber-950/30")}>
                      <span className="min-w-0 flex-1 text-hec-ink">
                        <span className="font-medium">Lesson {d.lesson}:</span> {d.title}
                        {isNow && <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-hec-caption font-semibold text-amber-900">This week</span>}
                      </span>
                      <button type="button" className={PRIMARY} onClick={() => onOpen({ kind: "deck", unit: u, deck: d, slide: 0 })}>
                        <Presentation className="h-4 w-4" aria-hidden="true" />
                        {readingLine("Slides", "Bài giảng", false)}
                      </button>
                      <button
                        type="button"
                        className={SECONDARY}
                        aria-label={`Save Lesson ${d.lesson} as PDF`}
                        onClick={() => { void printDeck(d, [], u, "student"); }}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />PDF
                      </button>
                    </li>
                  );
                })}
                {(u.worksheets ?? []).map((ws) => (
                  <li key={ws.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1 text-hec-ink">
                      <FileText className="mr-2 inline h-4 w-4 text-hec-ink-soft" aria-hidden="true" />
                      <span className="font-medium">Practice sheet:</span> {ws.title}
                    </span>
                    <button type="button" className={SECONDARY} onClick={() => onOpen({ kind: "worksheet", unit: u, ws })}>
                      {readingLine("Open", "Mở", false)}
                    </button>
                    <button type="button" className={SECONDARY} aria-label={`Save ${ws.title} as PDF`} onClick={() => { void printWorksheet(ws, "student", u); }}>
                      <Download className="h-4 w-4" aria-hidden="true" />PDF
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Sun Class: every debate topic of the year, lesson by lesson, grouped by term. */
function DebateList({
  topics, units, nowDeckId, beneath, viFirst = false, onOpen,
}: { topics: DebateTopic[]; units: Unit[]; nowDeckId: string | null; beneath: boolean; viFirst?: boolean; onOpen: (o: Open) => void }) {
  const terms = [...new Set(topics.map((t) => t.term))];
  const openDebate = (t: DebateTopic) => {
    for (const u of units) {
      const d = u.decks.find((x) => x.id === t.deckId);
      if (d) return onOpen({ kind: "deck", unit: u, deck: d, slide: t.slide ?? 0 });
    }
  };
  return (
    <div className="rounded-hec-md border-2 border-sky-400 bg-sky-50 p-4 dark:bg-sky-950/30">
      <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-hec-ink">
        <Mic className="h-6 w-6 text-sky-700 dark:text-sky-300" aria-hidden="true" />
        {readingLine("Debate topics, lesson by lesson", "Chủ đề tranh biện từng buổi", beneath, undefined, viFirst)}
      </h3>
      <p className="mt-1 text-hec-small text-hec-ink-soft">
        {readingLine(
          "Think about both sides before class: one reason and one example for each side.",
          "Hãy nghĩ trước cả hai phía: mỗi phía một lý do và một ví dụ.",
          beneath,
          undefined,
          viFirst,
        )}
      </p>
      <div className="mt-3 space-y-3">
        {terms.map((term) => {
          const rows = topics.filter((t) => t.term === term);
          const hasNow = rows.some((t) => t.deckId && t.deckId === nowDeckId);
          return (
            <details key={term} open={hasNow || term === terms[0]} className="group rounded-hec-md border border-hec-line bg-hec-raised">
              <summary className={cn("flex min-h-hec-target cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold text-hec-ink", FOCUS)}>
                <span className="min-w-0 flex-1">Term {term}: {rows[0]?.termTitle} (lessons {rows[0]?.n}-{rows[rows.length - 1]?.n})</span>
                <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
              </summary>
              <ol className="divide-y divide-hec-line border-t border-hec-line">
                {rows.map((t) => {
                  const isNow = !!t.deckId && t.deckId === nowDeckId;
                  return (
                    <li key={t.n} className={cn("flex flex-wrap items-start gap-3 px-4 py-3", isNow && "bg-amber-50 dark:bg-amber-950/30")}>
                      <span className="w-20 shrink-0 text-hec-small font-semibold text-hec-ink-soft">Lesson {t.n}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-medium text-hec-ink">{t.motion ?? "Topic to be announced"}</span>
                        <span className="block text-hec-caption text-hec-ink-soft">{t.theme} · {t.stage.replace(/^\d+\s*/, "")}</span>
                        {isNow && <span className="mt-1 inline-block rounded-full bg-amber-200 px-2 py-0.5 text-hec-caption font-semibold text-amber-900">This week</span>}
                      </span>
                      {t.deckId && (
                        <button type="button" className={SECONDARY} onClick={() => openDebate(t)}>
                          {readingLine("See the debate", "Xem tranh biện", false)}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </details>
          );
        })}
      </div>
    </div>
  );
}

/** The student copy of a deck, slide by slide (or a practice sheet), in a full-screen dialog. */
function Viewer({ open, onClose, onOpen, beneath, viFirst = false }: { open: Open | null; onClose: () => void; onOpen: (o: Open) => void; beneath: boolean; viFirst?: boolean }) {
  const deck = useMemo(() => (open?.kind === "deck" ? studentDeck(open.deck) : null), [open]);
  const unit = useMemo(() => (open ? studentUnit(open.unit) : undefined), [open]);
  const slides = useMemo(
    () => (deck ? deck.slides.map((s, i) => castSlide(s, [], `${deck.id}:${i}`).slide) : []),
    [deck],
  );
  const i = open?.kind === "deck" ? Math.min(Math.max(0, open.slide), slides.length - 1) : 0;
  const go = (n: number) => { if (open?.kind === "deck") onOpen({ ...open, slide: n }); };

  useEffect(() => {
    if (open?.kind !== "deck") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && i < slides.length - 1) go(i + 1);
      if (e.key === "ArrowLeft" && i > 0) go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Dialog open={!!open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex h-[95vh] max-w-6xl flex-col gap-4 overflow-hidden p-4 sm:p-6">
        {open?.kind === "deck" && deck ? (
          <>
            <div className="pr-8">
              <DialogTitle className="text-xl">Lesson {deck.lesson}: {deck.title}</DialogTitle>
              <DialogDescription>{unitLabel(open.unit)} · {readingLine("Student copy", "Bản dành cho học sinh", beneath, undefined, viFirst)}</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-raised p-4 sm:p-8">
              <SlideContext.Provider value={{ unit, deck, audience: "student" }}>
                {slides[i] && <SlideView slide={slides[i]} lab={!!deck.lab?.slides.includes(i)} />}
              </SlideContext.Provider>
            </div>
            <nav aria-label="Slides" className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className={SECONDARY} disabled={i <= 0} onClick={() => go(i - 1)}>
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />Back
              </button>
              <span className="rounded-hec-sm bg-hec-sunken px-3 py-2 text-hec-small font-medium tabular-nums text-hec-ink-soft">
                {i + 1} / {slides.length}
              </span>
              <button type="button" className={SECONDARY} onClick={() => { void printDeck(open.deck, [], open.unit, "student"); }}>
                <Download className="h-5 w-5" aria-hidden="true" />PDF
              </button>
              <button type="button" className={PRIMARY} disabled={i >= slides.length - 1} onClick={() => go(i + 1)}>
                Next<ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </nav>
          </>
        ) : open?.kind === "worksheet" ? (
          <>
            <div className="pr-8">
              <DialogTitle className="text-xl">{open.ws.title}</DialogTitle>
              <DialogDescription>{unitLabel(open.unit)} · {readingLine("Practice sheet", "Phiếu luyện tập", beneath, undefined, viFirst)}</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-hec-md border border-hec-line bg-white p-4 sm:p-8">
              <WorksheetView ws={studentWorksheet(open.ws)} answers={false} />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
