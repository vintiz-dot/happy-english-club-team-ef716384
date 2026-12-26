/**
 * TA-only Lesson Decks & Books view (owner, 26 Dec 2026):
 *   - Shows ONLY the single resolved lesson deck, deck-specific worksheets/supplementary links, class play, and
 *     class flipbook for the TA's currently active 48-hour lesson(s) (opens 00:00 on lesson day, wiped 48 hours after
 *     class ends).
 *   - Never exposes the unit/book catalog, future or past units/lessons, Manage Books, or writes to class_deck_state.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Clock,
  Drama,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Presentation,
  Printer,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonCard, SkeletonRows, StatusBadge, Surface } from "@/components/aurelia";
import { ClassroomToolsLauncher } from "@/components/classroom-tools/ClassroomToolsLauncher";
import { DeckPlayer, printDeck, printWorksheet, type ClassFlipbook } from "@/components/lessonDecks/DeckPlayer";
import { FlipbookFrame } from "@/components/lessonDecks/FlipbookFrame";
import { PlaysTab } from "@/components/lessonDecks/PlaysTab";
import { useClassDeckState } from "@/components/lessonDecks/useClassDeckState";
import { useClassRoster } from "@/components/lessonDecks/useClassRoster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PLAYS } from "@/content/lessonDecks/plays";
import type { ActiveTaLesson } from "@/hooks/useTaMaterialAccess";
import { flipbookUrl, pageInUrl } from "@/lib/lessonDecks/bookPages";
import { playsFor } from "@/lib/lessonDecks/plays";
import type { Deck, Slide, Unit } from "@/lib/lessonDecks/types";
import { grammarDeck } from "@/lib/lessonDecks/views";
import { loadPack, packError, type Pack } from "@/lib/lessonPack/api";
import { dayLabel, timeRange } from "@/lib/lessonPack/runSheet";
import { openHttpUrl } from "@/lib/safeUrl";
import { taExpiryLabel } from "@/lib/taLessonWindow";
import { readPageContext } from "@/lib/teacherPageContext";

interface FlipbookRow extends ClassFlipbook {
  class_id: string | null;
}

const slideTitle = (s: Slide) => ("title" in s && s.title ? s.title : s.kind);

export function TaActiveLessonMaterials({
  activeLessons,
  nowUtcMs,
  today,
  isLoading,
  isError,
  error,
  isFetching,
  onRetry,
}: {
  activeLessons: ActiveTaLesson[];
  nowUtcMs: number;
  today: string;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onRetry: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const rawView = params.get("view");
  const view: "decks" | "book" = rawView === "book" || rawView === "present" ? "book" : "decks";
  const ctx = readPageContext(params);

  // Pick the active 48h lesson from ?session=, else ?class=, else the first active lesson (today's earliest).
  const selectedLesson = useMemo<ActiveTaLesson | null>(() => {
    if (activeLessons.length === 0) return null;
    if (ctx.sessionId) {
      const bySession = activeLessons.find((l) => l.id === ctx.sessionId);
      if (bySession) return bySession;
    }
    if (ctx.classId) {
      const byClass = activeLessons.find((l) => l.class_id === ctx.classId);
      if (byClass) return byClass;
    }
    return activeLessons[0];
  }, [activeLessons, ctx.sessionId, ctx.classId]);

  const selectLesson = (sessionId: string) => {
    const hit = activeLessons.find((l) => l.id === sessionId);
    if (!hit) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("class", hit.class_id);
        next.set("session", hit.id);
        return next;
      },
      { replace: true },
    );
  };

  const setView = (nextView: string) => {
    const clean = nextView === "book" ? "book" : "decks";
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("view", clean);
        return next;
      },
      { replace: true },
    );
  };

  const [playing, setPlaying] = useState<{ deck: Deck; unit: Unit; at: number } | null>(null);
  const [showPlayId, setShowPlayId] = useState<string | null>(null);

  // Close open slide player immediately if the selected lesson changes or expires out of the 48h window.
  useEffect(() => {
    setPlaying(null);
    setShowPlayId(null);
  }, [selectedLesson?.id]);

  const activeClassIds = useMemo(() => [...new Set(activeLessons.map((l) => l.class_id))], [activeLessons]);

  const flipbooksQuery = useQuery({
    queryKey: ["ta-active-flipbooks", activeClassIds.join(",")],
    enabled: activeClassIds.length > 0,
    queryFn: async (): Promise<FlipbookRow[]> => {
      const { data, error: fbErr } = await supabase
        .from("teacher_flipbooks")
        .select("id, title, url, class_id, edition, page_offset")
        .in("class_id", activeClassIds);
      if (fbErr) throw fbErr;
      return (data ?? []).map((b: any) => ({
        id: b.id,
        title: b.title,
        url: b.url,
        class_id: b.class_id,
        edition: b.edition ?? null,
        page_offset: b.page_offset ?? 0,
      }));
    },
  });

  const packQuery = useQuery({
    queryKey: ["lesson-pack", "one", selectedLesson?.id ?? ""],
    enabled: !!selectedLesson?.id,
    retry: false,
    staleTime: 30_000,
    queryFn: () => loadPack(selectedLesson!.id),
  });

  const roster = useClassRoster(selectedLesson?.class_id ?? null);
  const place = useClassDeckState(selectedLesson?.class_id ?? null);
  const activeFlipbook = useMemo(
    () => (flipbooksQuery.data ?? []).find((b) => b.class_id === selectedLesson?.class_id) ?? null,
    [flipbooksQuery.data, selectedLesson?.class_id],
  );

  const [shownPage, setShownPage] = useState<number | null>(null);
  const [pageInput, setPageInput] = useState<string>("");
  useEffect(() => {
    const saved = place.state?.flipbook_page ?? null;
    const sameBook = !place.state?.flipbook_id || place.state.flipbook_id === activeFlipbook?.id;
    const start = sameBook && saved ? saved : activeFlipbook ? pageInUrl(activeFlipbook.url) : null;
    setShownPage(start);
    setPageInput(start ? String(start) : "");
  }, [activeFlipbook?.id, place.state?.flipbook_page, place.state?.flipbook_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const presentationRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (isLoading) {
    return (
      <Page variant="workspace">
        <PageHeader
          eyebrow="Teaching materials"
          title="Lesson decks & books"
          description="Today's active lesson deck and class book — available for 48 hours after class ends."
        />
        <SkeletonRows rows={4} figure={false} label="Loading your active lesson materials" />
      </Page>
    );
  }

  if (isError) {
    return (
      <Page variant="workspace">
        <PageHeader
          eyebrow="Teaching materials"
          title="Lesson decks & books"
          description="Today's active lesson deck and class book — available for 48 hours after class ends."
        />
        <ErrorState
          title="Your active lesson materials could not be loaded"
          body={packError(error)}
          onRetry={onRetry}
          retrying={isFetching}
        />
      </Page>
    );
  }

  if (!selectedLesson) {
    return (
      <Page variant="workspace">
        <PageHeader
          eyebrow="Teaching materials"
          title="Lesson decks & books"
          description="Today's active lesson deck and class book — available for 48 hours after class ends."
        />
        <EmptyState
          kind="none"
          title="No active lesson materials right now"
          body="Lesson decks, worksheets, and class books open on the morning of your lesson today and remain available for 48 hours after class ends, then are wiped automatically."
        />
      </Page>
    );
  }

  const pack: Pack | null = packQuery.data ?? null;
  const resolvedDeck = pack?.deck?.deck ?? null;
  const resolvedUnit = pack?.deck?.unit ?? null;
  const grammarOnly = resolvedDeck ? grammarDeck(resolvedDeck) : null;
  const names = roster.data?.names ?? (pack?.data.roster.map((r) => r.name) ?? []);
  const rosterNote = roster.isLoading
    ? "Loading names…"
    : `${names.length} names from ${roster.data?.from === "present" ? "today's attendance" : "the class roster"}`;

  // Strictly scope worksheets and plays to THIS single lesson deck only — never other lessons in the unit.
  const deckWorksheets =
    resolvedDeck && resolvedUnit?.worksheets?.length
      ? resolvedUnit.worksheets.filter((w) => w.deckId === resolvedDeck.id)
      : [];

  const deckPlays =
    resolvedDeck && resolvedUnit
      ? playsFor(PLAYS, resolvedUnit.curriculum, resolvedUnit.level).filter(
          (p) => p.unit === resolvedUnit.unit && p.afterLesson === resolvedDeck.lesson,
        )
      : [];

  const bookSrc = activeFlipbook ? flipbookUrl(activeFlipbook.url, shownPage) : "";
  const goToPage = (raw: string) => {
    const n = Math.round(Number(raw));
    if (!activeFlipbook || !Number.isFinite(n) || n < 1) return;
    setShownPage(n);
  };

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="Teaching materials"
        title="Lesson decks & books"
        description="Today's lesson deck, worksheets, and class book — available on the day of class and wiped 48 hours after the lesson ends."
      />

      <div className="space-y-6">
        <Surface padding="sm" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {activeLessons.length > 1 ? (
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="ta-active-lesson-picker" className="text-hec-caption text-hec-ink-soft">
                Active lesson (48-hour window)
              </Label>
              <Select value={selectedLesson.id} onValueChange={selectLesson}>
                <SelectTrigger id="ta-active-lesson-picker" className="max-w-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activeLessons.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.class_name} · {l.date === today ? "Today" : dayLabel(l.date)} {timeRange(l.start_time, l.end_time)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="min-w-0 space-y-0.5">
              <p className="text-hec-body font-semibold text-hec-ink">
                {selectedLesson.class_name} · {selectedLesson.date === today ? "Today" : dayLabel(selectedLesson.date)} ({timeRange(selectedLesson.start_time, selectedLesson.end_time)})
              </p>
              {selectedLesson.teacher_name ? (
                <p className="text-hec-small text-hec-ink-soft">Teacher: {selectedLesson.teacher_name}</p>
              ) : null}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="neutral" icon={Clock} nowrap={false}>
              {taExpiryLabel(selectedLesson.window.expiresAtUtcMs, nowUtcMs)}
            </StatusBadge>
            <Button asChild size="sm" variant="outline" className="min-h-hec-target">
              <Link to={`/lesson-pack/${selectedLesson.id}`}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Lesson pack
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="min-h-hec-target">
              <Link to={`/teacher/resources?class=${encodeURIComponent(selectedLesson.class_id)}&session=${encodeURIComponent(selectedLesson.id)}`}>
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
                Resources
              </Link>
            </Button>
          </div>
        </Surface>

        <Tabs value={view} onValueChange={setView} className="space-y-6">
          <TabsList>
            <TabsTrigger value="decks">
              <Layers className="h-4 w-4" />
              Lesson deck
            </TabsTrigger>
            <TabsTrigger value="book">
              <Presentation className="h-4 w-4" />
              Class book
            </TabsTrigger>
          </TabsList>

          <TabsContent value="decks" className="space-y-6">
            {packQuery.isLoading ? (
              <SkeletonCard />
            ) : packQuery.isError ? (
              <ErrorState
                title="This lesson's deck could not be loaded"
                body={packError(packQuery.error)}
                onRetry={() => void packQuery.refetch()}
                retrying={packQuery.isFetching}
              />
            ) : resolvedDeck && resolvedUnit ? (
              <div className="space-y-6">
                <Surface padding="md" className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-hec-caption font-medium uppercase tracking-wide text-hec-ink-soft">
                      {pack?.sheet.lesson?.course ?? `Unit ${resolvedDeck.unit} · Lesson ${resolvedDeck.lesson}`}
                    </p>
                    <h2 className="font-display text-hec-h2 font-medium text-hec-ink">{resolvedDeck.title}</h2>
                    {resolvedDeck.book.length > 0 ? (
                      <p className="text-hec-small text-hec-ink-soft">
                        Book pages: {resolvedDeck.book.map((b) => `${b.book} ${b.pages}`).join(" · ")}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button className="min-h-hec-target" onClick={() => setPlaying({ deck: resolvedDeck, unit: resolvedUnit, at: 0 })}>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      Present slides
                    </Button>
                    {grammarOnly ? (
                      <Button
                        variant="outline"
                        className="min-h-hec-target"
                        onClick={() => setPlaying({ deck: grammarOnly, unit: resolvedUnit, at: 0 })}
                      >
                        <Lightbulb className="h-4 w-4" aria-hidden="true" />
                        Grammar only
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      className="min-h-hec-target"
                      onClick={() => void printDeck(resolvedDeck, names, resolvedUnit, "teacher")}
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Teacher copy (PDF)
                    </Button>
                    <Button
                      variant="outline"
                      className="min-h-hec-target"
                      onClick={() => void printDeck(resolvedDeck, names, resolvedUnit, "student")}
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Student copy (PDF)
                    </Button>
                    {deckPlays.map((pl) => (
                      <Button
                        key={pl.id}
                        variant="outline"
                        className="min-h-hec-target border-amber-400"
                        onClick={() => setShowPlayId((cur) => (cur === pl.id ? null : pl.id))}
                      >
                        <Drama className="h-4 w-4" aria-hidden="true" />
                        Play +{pl.minutes} min
                      </Button>
                    ))}
                  </div>
                </Surface>

                {showPlayId && deckPlays.length > 0 ? (
                  <PlaysTab
                    plays={deckPlays}
                    roster={names}
                    rosterNote={rosterNote}
                    unit={resolvedUnit.unit}
                    focusId={showPlayId}
                    course={pack?.sheet.lesson?.course}
                  />
                ) : null}

                {deckWorksheets.length > 0 ? (
                  <Surface padding="md" className="space-y-3">
                    <h3 className="font-display text-hec-h3 text-hec-ink flex items-center gap-2">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                      Grammar worksheet for this lesson
                    </h3>
                    <ul className="space-y-2">
                      {deckWorksheets.map((w) => {
                        const at = resolvedDeck.slides.findIndex((s) => slideTitle(s) === w.slide);
                        return (
                          <li key={w.id} className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-hec-ink">{w.title}</span>
                            <Button size="sm" variant="outline" onClick={() => void printWorksheet(w, "teacher", resolvedUnit)}>
                              <Printer className="h-4 w-4" aria-hidden="true" />
                              Teacher copy
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => void printWorksheet(w, "student", resolvedUnit)}>
                              <Printer className="h-4 w-4" aria-hidden="true" />
                              Student copy
                            </Button>
                            {at >= 0 ? (
                              <span className="text-hec-small text-hec-ink-soft">Slide {at + 1}: {w.slide}</span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </Surface>
                ) : null}

                {(resolvedDeck.resources?.length ?? 0) > 0 ? (
                  <Surface padding="md" className="space-y-3">
                    <h3 className="font-display text-hec-h3 text-hec-ink flex items-center gap-2">
                      <ExternalLink className="h-5 w-5" aria-hidden="true" />
                      Supplementary worksheets for this lesson
                    </h3>
                    <ul className="space-y-1.5">
                      {resolvedDeck.resources!.map((r) => {
                        const at = r.slide ? resolvedDeck.slides.findIndex((s) => slideTitle(s) === r.slide) : -1;
                        return (
                          <li key={r.url} className="text-hec-small">
                            <button
                              type="button"
                              onClick={() => openHttpUrl(r.url)}
                              className="text-left font-medium text-hec-ink underline underline-offset-2 hover:no-underline"
                            >
                              {r.title}
                            </button>
                            <span className="text-hec-ink-soft"> · {r.use}</span>
                            {r.slide && at >= 0 ? (
                              <button
                                type="button"
                                className="ml-2 text-amber-700 underline underline-offset-2 hover:no-underline"
                                onClick={() => setPlaying({ deck: resolvedDeck, unit: resolvedUnit, at })}
                              >
                                slide {at + 1}: {r.slide}
                              </button>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </Surface>
                ) : null}
              </div>
            ) : (
              <EmptyState
                kind="none"
                title="No slide deck is set for this lesson yet"
                body={pack?.sheet.lessonNote ?? "The teacher has not chosen a slide deck for this lesson, or this course uses the class book and lesson pack run sheet."}
                action={
                  <Button asChild variant="outline" className="min-h-hec-target">
                    <Link to={`/lesson-pack/${selectedLesson.id}`}>Open lesson pack run sheet</Link>
                  </Button>
                }
              />
            )}
          </TabsContent>

          <TabsContent value="book" className="space-y-4">
            {flipbooksQuery.isLoading ? (
              <SkeletonCard />
            ) : activeFlipbook ? (
              <div className="space-y-4">
                <Surface padding="sm" className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-hec-body font-medium text-hec-ink">{activeFlipbook.title}</p>
                    {place.state?.flipbook_page ? (
                      <p className="text-hec-caption text-hec-ink-soft">
                        {selectedLesson.class_name} left off at p. {place.state.flipbook_page}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      className="flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        goToPage(pageInput);
                      }}
                    >
                      <Label htmlFor="ta-book-page" className="text-hec-small text-hec-ink-soft">Page</Label>
                      <Input
                        id="ta-book-page"
                        type="number"
                        min={1}
                        className="h-9 w-20"
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                      />
                      <Button type="submit" variant="outline" size="sm">Go</Button>
                    </form>
                    <Button
                      size="sm"
                      onClick={() => void presentationRef.current?.requestFullscreen?.().catch(() => {})}
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                      Full screen
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openHttpUrl(activeFlipbook.url)}
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Open tab
                    </Button>
                  </div>
                </Surface>

                <div
                  ref={presentationRef}
                  className="relative flex h-[75vh] w-full flex-col overflow-hidden rounded-hec-lg border border-hec-line bg-black shadow-hec-2"
                >
                  <FlipbookFrame src={bookSrc} title={activeFlipbook.title} className="w-full flex-1 border-0 bg-white" />
                  {isFullscreen ? (
                    <>
                      <button
                        type="button"
                        onClick={() => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }}
                        aria-label="Leave full screen"
                        className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white opacity-40 shadow-lg backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Minimize2 className="h-3.5 w-3.5" />
                        Leave full screen (Esc)
                      </button>
                      <ClassroomToolsLauncher />
                    </>
                  ) : null}
                </div>
              </div>
            ) : (
              <EmptyState
                kind="none"
                title="No flipbook linked to this class"
                body="Ask the class's teacher or an admin if this class uses an online flipbook."
              />
            )}
          </TabsContent>
        </Tabs>
      </div>

      {playing ? (
        <DeckPlayer
          key={playing.deck.id}
          deck={playing.deck}
          unit={playing.unit}
          roster={names}
          rosterNote={rosterNote}
          startAt={playing.at}
          flipbook={activeFlipbook}
          onSlide={() => { /* Read-only for TAs: does not overwrite class_deck_state */ }}
          onBookPage={(index) => setShownPage(index)}
          onClose={() => setPlaying(null)}
          plays={deckPlays.map((p) => ({ id: p.id, title: p.title, minutes: p.minutes }))}
          onPlay={(id) => {
            setPlaying(null);
            setShowPlayId(id);
          }}
        />
      ) : null}
    </Page>
  );
}
