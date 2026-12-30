/**
 * SrsReviewDeck — the "Fix-It" flashcard deck.
 *
 * Cards are generated automatically by the platform: every grammar error
 * flagged in class, found in a transcript, or caught on a scanned worksheet
 * becomes a card. Scheduling uses SuperMemo-2: rating a card updates its
 * ease factor, interval and due date, and every review is logged to
 * `srs_reviews` for the growth analytics.
 *
 * Aurelia STU-DOING: presentation only. The two younger bands get a larger card and larger answer buttons, the
 * Vietnamese beneath, and a Listen button on a vocabulary card; the card's front and back are labelled in words; the
 * empty deck is a designed state. The child is still found by `linked_user_id` (that read is unchanged), so a family
 * or shared login has no deck: the page now says so plainly instead of "ask your teacher".
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Lightbulb, RotateCcw, Volume2 } from "lucide-react";
import { EmptyState, SkeletonCard, StatusBadge, Surface } from "@/components/aurelia";
import { CardStack, ConfettiBurst, SuccessCheck } from "@/components/fx";
import { InkCheck } from "@/components/fx/InkCheck";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { FOCUS } from "@/components/student/nova/ivory";
import { useSpeech } from "@/components/lessonDecks/speech";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";
import { fill } from "@/lib/copy/student";
import { studentVocabCopy, type VocabCopyKey } from "@/lib/copy/studentVocab";
import { cn } from "@/lib/utils";
import { PageError } from "@/components/student/looking/PageError";

interface SrsCard {
  id: string;
  front: string;
  back: string;
  hint: string | null;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  student_id: string;
  source: string;
}

/** SuperMemo-2. quality: 0-5 (we use 2=Again, 3=Hard, 4=Good, 5=Easy). */
function sm2(card: SrsCard, quality: number) {
  let { ease_factor: ef, interval_days: interval, repetitions: reps, lapses } = card;
  if (quality >= 3) {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.round(interval * ef);
    reps += 1;
  } else {
    reps = 0;
    interval = 1;
    lapses += 1;
  }
  ef = Math.max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  const due = new Date();
  due.setDate(due.getDate() + interval);
  return { ease_factor: ef, interval_days: interval, repetitions: reps, lapses, due_date: due.toISOString() };
}

// Calm for a miss: no danger or warning colour. Only the two passing grades carry the leaf colour.
const RATINGS = [
  { label: "Again", copy: "vocab.rate.again", quality: 2, className: "border-hec-line-strong text-hec-ink hover:bg-hec-sunken" },
  { label: "Hard", copy: "vocab.rate.hard", quality: 3, className: "border-hec-line-strong text-hec-ink hover:bg-hec-sunken" },
  { label: "Good", copy: "vocab.rate.good", quality: 4, className: "border-hec-leaf/30 text-hec-leaf hover:bg-hec-leaf-tint" },
  { label: "Easy", copy: "vocab.rate.easy", quality: 5, className: "border-hec-leaf/30 text-hec-leaf hover:bg-hec-leaf-tint" },
] as const satisfies readonly { label: string; copy: VocabCopyKey; quality: number; className: string }[];

/** How long the verdict (tick, or the calm answer) stays on the card before the next one: under 300 ms. */
const VERDICT_MS = 280;

/** Read the English word aloud, for the younger bands on a vocabulary card. Draws nothing where the device cannot. */
function ListenButton({ text }: { text: string }) {
  const { speak, supported } = useSpeech();
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); speak(text); }}
      className={cn(
        "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body font-medium text-hec-ink hover:bg-hec-sunken",
        pressClass,
        FOCUS,
      )}
    >
      <Volume2 className="h-5 w-5" aria-hidden />
      <Bi k="listen" />
    </button>
  );
}

export function SrsReviewDeck() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const { en, vi } = useCopy();
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const motionLevel = useMotionLevel();
  const { band, viBeneath } = useAgeBand();
  const big = band === "early" || band === "young";
  // The card just rated, shown with its verdict until the next card is ready. Set only after the save succeeded.
  const [verdict, setVerdict] = useState<{ card: SrsCard; knew: boolean } | null>(null);
  const verdictTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (verdictTimer.current) clearTimeout(verdictTimer.current); }, []);
  const words = (key: VocabCopyKey, vars?: Record<string, string | number>) => ({
    en: fill(studentVocabCopy[key].en, vars),
    vi: fill(studentVocabCopy[key].vi, vars),
  });

  // STU-PAGES-R2 (ruling 3): both reads stop on their error. "No account" is said only when the lookup succeeded
  // and found none; "nothing to review" only when the cards read succeeded and returned none. Same tables, filters
  // and columns.
  const {
    data: studentId, isLoading: idLoading, isError: idError, refetch: refetchId, isFetching: idFetching,
  } = useQuery<string | null>({
    queryKey: ["srs-student-id", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students").select("id").eq("linked_user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
  });

  const {
    data: dueCards = [], isLoading, isError: cardsError, refetch: refetchCards, isFetching: cardsFetching,
  } = useQuery<SrsCard[]>({
    queryKey: ["srs-due-cards", studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("srs_cards")
        .select("*")
        .eq("student_id", studentId)
        .eq("suspended", false)
        .lte("due_date", new Date().toISOString())
        .order("due_date", { ascending: true })
        .limit(30);
      if (error) throw error;
      return data || [];
    },
  });

  const current = dueCards[0] ?? null;

  const reviewMutation = useMutation({
    mutationFn: async ({ card, quality }: { card: SrsCard; quality: number }) => {
      const next = sm2(card, quality);
      const { error } = await (supabase as any)
        .from("srs_cards")
        .update({ ...next, last_reviewed_at: new Date().toISOString() })
        .eq("id", card.id);
      if (error) throw error;
      await (supabase as any).from("srs_reviews").insert({
        card_id: card.id,
        student_id: card.student_id,
        rating: quality,
        interval_before: card.interval_days,
        interval_after: next.interval_days,
      });
      return next;
    },
    onSuccess: () => {
      setDoneCount((c) => c + 1);
      setFlipped(false);
      setShowHint(false);
      queryClient.invalidateQueries({ queryKey: ["srs-due-cards", studentId] });
    },
    // C3 STU (R6 N4): what failed and what to do, never the server's words (they go to the console)
    onError: (e: unknown) => {
      console.error("Review not saved:", e);
      toast.error(en("fail.review"), viBeneath ? { description: vi("fail.review") } : undefined);
    },
  });

  const progress = useMemo(
    () => (dueCards.length ? { key: "srs.progress" as const, vars: { done: doneCount, left: dueCards.length } } : { key: "srs.progressDone" as const, vars: { done: doneCount } }),
    [doneCount, dueCards.length],
  );

  // C1 STU-PAGES: one frame for every state (the heading and a state line), so the deck is never a bare card
  // on an empty page: loading, failed, no account, finished and the cards all sit under the same title.
  const frame = (line: ReactNode, children: ReactNode) => (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-hec-h2 font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold">
          <Bi k="srs.title" />
        </h2>
        {line ? <p className="text-hec-small tabular-nums text-hec-ink-soft">{line}</p> : null}
      </div>
      {children}
    </div>
  );

  // One pass: the account lookup and the cards read, shaped like the card they stand in for.
  if (idLoading || isLoading) {
    return frame(null, <SkeletonCard lines={3} label={en("srs.loading")} />);
  }

  // A failed read, in the child's words, with the same queries' Retry. Before "no account" and "nothing today".
  if (idError || cardsError) {
    const title = words("vocab.loadFail.title");
    const body = words("vocab.loadFail.body");
    return frame(null, (
      <PageError
        as="h3"
        title={<>{title.en}{viBeneath ? <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">{title.vi}</span> : null}</>}
        body={<>{body.en}{viBeneath ? <span lang="vi" className="block">{body.vi}</span> : null}</>}
        onRetry={() => { void (idError ? refetchId() : refetchCards()); }}
        retrying={idFetching || cardsFetching}
      />
    ));
  }

  // The lookup finished and found no student record for this sign-in (a family or a shared login, or a member of staff).
  // That is a different thing from "no cards due", and it is said as such.
  if (!studentId) {
    const staff = role === "admin" || role === "teacher";
    return frame(null, (
      <EmptyState
        kind="none"
        as="h3"
        title={<Bi k={staff ? "srs.noAccountStaff" : "srs.noAccount"} />}
        body={<></>}
      />
    ));
  }

  // The finish: one calm sentence. No emoji; the teen band has no picture at all.
  if (!current && !verdict) {
    const line = words(`vocab.${doneCount > 0 ? "finish" : "none"}.${band}` as VocabCopyKey);
    return frame(doneCount > 0 ? <Bi k="srs.progressDone" vars={{ done: doneCount }} /> : null, (
      <Surface tone="quiet" padding="lg" className="relative space-y-3 overflow-visible text-center" role="status">
        {doneCount > 0 && band !== "teen" ? <ConfettiBurst active spread={96} /> : null}
        {band !== "teen" && <SuccessCheck size={big ? 52 : 40} haptic={doneCount > 0} className="mx-auto flex" />}
        <p className={cn("mx-auto max-w-sm font-display font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold", big ? "text-hec-h1" : "text-hec-h2")}>{line.en}</p>
        {viBeneath && <p className="mx-auto max-w-sm text-hec-body text-hec-ink-soft">{line.vi}</p>}
      </Surface>
    ));
  }

  const shown = verdict ? verdict.card : current!;

  // Paper turn: 240 ms in all (half out, half in). Calm: cross-fade only. Off: plain swap.
  const cardMotion =
    motionLevel === "off"
      ? { initial: false as const, animate: {}, exit: undefined, transition: { duration: 0 } }
      : motionLevel === "calm"
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: dur.reveal / 2, ease } }
        : {
            initial: { rotateY: -90 },
            animate: { rotateY: 0 },
            exit: { rotateY: 90 },
            transition: { duration: dur.reveal / 2, ease },
          };

  // The verdict is shown only once the review is saved, and the next card is never held back by more than VERDICT_MS.
  const rate = (quality: number) =>
    reviewMutation.mutate(
      { card: current!, quality },
      {
        onSuccess: () => {
          setVerdict({ card: current!, knew: quality >= 3 });
          if (verdictTimer.current) clearTimeout(verdictTimer.current);
          verdictTimer.current = setTimeout(() => setVerdict(null), VERDICT_MS);
        },
      },
    );

  const verdictLine = verdict ? words(verdict.knew ? "vocab.knew" : "vocab.again") : null;
  const reveal = words("vocab.tapToReveal");
  const showAnswer = words("vocab.showAnswer");
  const isVocab = shown.source === "vocab";

  return frame(<Bi k={progress.key} vars={progress.vars} />, (
    <>
      {/* Flip card: the front is the question, the back is the answer, each labelled in words */}
      <CardStack depth={Math.max(0, dueCards.length - 1)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={shown.id + (verdict ? "-v" : flipped ? "-b" : "-f")}
          {...cardMotion}
          style={motionLevel === "full" ? { transformPerspective: 900 } : undefined}
          className={cn(
            "flex cursor-pointer select-none flex-col rounded-hec-lg border bg-hec-surface p-6 shadow-hec-1",
            big ? "min-h-[280px]" : "min-h-[220px]",
            flipped && !verdict ? "border-hec-leaf/30" : "border-hec-line",
          )}
          onClick={() => !verdict && !flipped && setFlipped(true)}
        >
          {verdict && verdictLine ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" role="status">
              {verdict.knew && <InkCheck size={big ? 48 : 36} className="text-hec-leaf" label={verdictLine.en} />}
              <p className={cn("whitespace-pre-line font-medium text-hec-ink", big ? "text-hec-h1" : "text-hec-h3")}>{verdict.card.back}</p>
              <p className="text-hec-small text-hec-ink-soft">
                {verdictLine.en}
                {viBeneath && <span className="block">{verdictLine.vi}</span>}
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <StatusBadge tone={flipped ? "success" : "neutral"} icon={null}>
                  <Bi k={flipped ? "srs.answer" : isVocab ? "srs.vocab" : "srs.fix"} />
                </StatusBadge>
                {!flipped && shown.hint && (
                  <Button
                    variant="ghost" size="sm" className="min-h-hec-target gap-1 text-hec-caption text-hec-warn"
                    onClick={(e) => { e.stopPropagation(); setShowHint((h) => !h); }}
                  >
                    <Lightbulb className="h-3.5 w-3.5" aria-hidden /><Bi k="srs.hint" />
                  </Button>
                )}
              </div>

              <div className="flex flex-1 items-center justify-center text-center">
                <p
                  className={cn(
                    "whitespace-pre-line break-words",
                    big ? "text-hec-h1" : "text-hec-h2",
                    flipped ? "font-semibold text-hec-leaf" : "font-display font-medium text-hec-ink",
                  )}
                >
                  {flipped ? shown.back : shown.front}
                </p>
              </div>

              {!flipped && showHint && shown.hint && (
                <p className="mt-2 text-center text-hec-small text-hec-warn">{shown.hint}</p>
              )}
              {!flipped && (
                <p className="mt-3 text-center text-hec-caption text-hec-ink-soft">
                  {reveal.en}
                  {viBeneath && <span className="block">{reveal.vi}</span>}
                </p>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
      </CardStack>

      {/* A listen button on a vocabulary card, for the two youngest bands */}
      {big && isVocab && !flipped && !verdict && (
        <div className="flex justify-center">
          <ListenButton text={shown.front} />
        </div>
      )}

      {reviewMutation.isError && !reviewMutation.isPending && (
        <p role="alert" className="text-center text-hec-small text-hec-ink">
          <Bi k="srs.saveFail" />
        </p>
      )}

      {/* Ratings: large answer buttons */}
      {verdict ? null : flipped ? (
        <div className={cn("grid gap-2", big ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")}>
          {RATINGS.map((r) => {
            const w = words(r.copy);
            return (
              <Button
                key={r.label}
                variant="outline"
                disabled={reviewMutation.isPending}
                className={cn(
                  "h-auto flex-col gap-0 whitespace-normal rounded-hec-md px-2 py-2 font-semibold",
                  big ? "min-h-[4.5rem] text-hec-h3" : "min-h-hec-target",
                  pressClass,
                  r.className,
                )}
                onClick={() => rate(r.quality)}
              >
                {w.en}
                {viBeneath && <span className="text-hec-caption font-normal">{w.vi}</span>}
              </Button>
            );
          })}
        </div>
      ) : (
        <Button
          variant="outline"
          className={cn("h-auto w-full gap-2 whitespace-normal rounded-hec-md", big ? "min-h-[4.5rem] text-hec-h3" : "min-h-hec-target", pressClass)}
          onClick={() => setFlipped(true)}
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            {showAnswer.en}
            {viBeneath && <span className="block text-hec-caption font-normal">{showAnswer.vi}</span>}
          </span>
        </Button>
      )}
    </>
  ));
}
