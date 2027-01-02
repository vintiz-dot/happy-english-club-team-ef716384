/**
 * "The next thing": the hero of every band's home, the first thing after the greeting on a phone
 * (docs/EXPERIENCE_DESIGN_BRIEF.md G, shared rules; Aurelia STU-HOME).
 * The most urgent open homework; else today's next class; else the finish line. Overdue work is simply the next
 * thing: it never says "late" and is never red (owner, brief G2), but it keeps its due date as plain neutral text
 * ("Due Thu 26 Nov"), as every card does. The due badge: warn for today and tomorrow, neutral otherwise, never danger.
 * Four states, each designed: loading (a skeleton shaped like the hero; also while the read is paused offline),
 * failed (ErrorState with retry, never "all done"), ready, and the finish line, which is shown ONLY after the read
 * succeeded with data. The pick is `nextAction` (C1 STU-HW, brief s.4): the late homework with the OLDEST due date
 * (last 30 days), else the soonest coming up. Its one verb is a real link to that exact homework.
 */
import { Link } from "react-router-dom";
import { ChevronRight, Clock, Volume2 } from "lucide-react";
import { StatusBadge, TextLink, EYEBROW } from "@/components/aurelia";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { FinishState } from "@/components/student/home/FinishState";
import { BUTTON, CARD, FOCUS } from "@/components/student/nova/ivory";
import { useSpeech } from "@/components/lessonDecks/speech";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { useCopy } from "@/lib/copy/useCopy";
import type { AgeBand } from "@/lib/ageBand";
import { FROM_HOME, homeworkHref } from "@/lib/studentHomework";
import { dayLine } from "@/components/student/homework/homeworkLook";
import { dueKind } from "./dueWords";
import type { HomeData } from "./types";
import { PageError } from "@/components/student/looking/PageError";

/** The one ink card of the home (docs/DESIGN_SYSTEM.md s.0): midnight, its action in champagne. */
const LEAD = "hec-ink-panel border-transparent shadow-hec-3";

function ListenButton({ text, wide }: { text: string; wide?: boolean }) {
  const { speak, supported } = useSpeech();
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      className={cn(
        "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-2 text-hec-body font-medium text-hec-ink hover:bg-hec-sunken",
        pressClass,
        wide && "w-full",
        FOCUS,
      )}
    >
      <Volume2 className="h-5 w-5" aria-hidden />
      <Bi k="listen" />
    </button>
  );
}

function DueBadge({ due }: { due: string | null | undefined }) {
  const { en, vi, beneath } = useCopy();
  const kind = dueKind(due);
  // English, with the Vietnamese beneath for the bands that read it (round 3, R2 finding 7: early showed
  // "Due Fri 27 Nov" with nothing under it while the rest of the card had Vietnamese)
  const words = (enText: string, viText: string) => (
    <span className="inline-block">
      <span>{enText}</span>
      {beneath && (
        <span lang="vi" className="block font-normal">
          {viText}
        </span>
      )}
    </span>
  );
  // two lines (English over Vietnamese) read as a label, not a stretched pill
  const shape = beneath ? "rounded-hec-md py-1.5" : undefined;
  // C2 STU (R5 m7): "Due today / tomorrow" wears the clock, as on the homework cards and the sheet (not a warning triangle)
  if (kind === "today") return <StatusBadge tone="warn" icon={Clock} className={shape}>{words(en("next.dueToday"), vi("next.dueToday"))}</StatusBadge>;
  if (kind === "tomorrow") return <StatusBadge tone="warn" icon={Clock} className={shape}>{words(en("next.dueTomorrow"), vi("next.dueTomorrow"))}</StatusBadge>;
  // later AND past: the plain date in the neutral badge ("Due Thu 26 Nov"), as the cards' dateLine prints it.
  // Past work keeps its date: never red, never "late", never hidden (R1 finding 4, round 2).
  // C10 STU (R13 A6): through the one day line, so the Vietnamese is the list's and the sheet's ("Hạn nộp 30/11",
  // not "Hạn nộp T2 30/11")
  const line = (kind === "later" || kind === "past") && due ? dayLine("next.due", due) : null;
  if (line) {
    return <StatusBadge className={shape}>{words(en(line.key, line.vars), vi(line.key, line.viVars))}</StatusBadge>;
  }
  return <StatusBadge className={shape}>{words(en("next.noDue"), vi("next.noDue"))}</StatusBadge>;
}

/**
 * `gameWaiting` (UX audit, 12 Dec 2026): the teacher set a game for home that this child has not finished. With no
 * homework and no class today the hero is then the game's card below (HomeGames.tsx), not the finish line: the home
 * must not say "all done" with a game from the teacher still waiting.
 */
export function NextThing({ data, band, gameWaiting = false }: { data: HomeData; band: AgeBand; gameWaiting?: boolean }) {
  const { en } = useCopy();
  const hw = data.homework;
  const big = band === "early";
  const young = band === "early" || band === "young";

  // Failed first, then anything not yet answered (pending, or paused with no connection) is the loading shape: the
  // finish line below is reached ONLY when the read succeeded with data (R1 finding 2, round 2).
  if (hw.error) {
    return (
      <PageError
        as="h2"
        title={<Bi k="next.error" />}
        body={<Bi k="next.errorBody" />}
        onRetry={data.onRetryHomework}
        retrying={hw.fetching}
        retryLabel={en("next.retry")}
        retryingLabel={en("next.retrying")}
      />
    );
  }
  if (hw.loading || !hw.ready) {
    // shaped like the hero that replaces it (round 4, item e): eyebrow, the title in its size, class + due, the button
    return (
      <section role="status" aria-live="polite" className={cn(CARD, LEAD, "space-y-5 sm:p-8")}>
        <span className="sr-only">{en("next.loading")}</span>
        <span aria-hidden className="hec-skeleton block h-3 w-28 rounded-hec-sm bg-hec-sunken" />
        <span aria-hidden className="block space-y-3">
          <span className={cn("hec-skeleton block w-3/4 rounded-hec-sm bg-hec-sunken", big ? "h-10" : "h-9 sm:h-11")} />
          <span className="flex items-center gap-3">
            <span className="hec-skeleton block h-4 w-36 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-6 w-24 rounded-full bg-hec-sunken" />
          </span>
        </span>
        <span
          aria-hidden
          className={cn("hec-skeleton block w-full rounded-hec-md bg-hec-sunken sm:w-52", big ? "h-[4.5rem] sm:w-full" : "h-12")}
        />
      </section>
    );
  }

  const next = hw.next;
  if (next) {
    const title = next.title || en("path.homework");
    const others = Math.max(0, hw.todo - 1);
    return (
      <section aria-labelledby="next-thing-title" className={cn(CARD, LEAD, "space-y-5 sm:p-8")}>
        <p className={EYEBROW}>
          <Bi k="next.label" />
        </p>
        <div className="min-w-0 space-y-3">
          <h2
            id="next-thing-title"
            className={cn(
              "whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]",
              young ? "text-hec-h1 font-bold sm:text-hec-display" : "text-hec-h1 font-medium sm:text-hec-display",
            )}
          >
            {title}
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 whitespace-normal break-words text-hec-body text-hec-ink-soft">{next.classes?.name || en("path.lesson")}</p>
            {/* every band, early included: the due date is a fact for the grown-up beside the child */}
            <DueBadge due={next.due_date ? String(next.due_date) : null} />
          </div>
          {/* the young band has no status sentence, so the card says how many more there are; junior and teen say the
              count in the greeting's sentence, so the card only links to them (below) */}
          {young && !big && others > 0 && (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              <Bi k={others === 1 ? "next.moreOne" : "next.moreMany"} vars={{ n: others }} />
            </p>
          )}
        </div>
        <div className={cn("flex flex-wrap gap-3", big && "flex-col")}>
          {/* C1 STU-HW: a real link to THIS homework on the homework page (?homework=<id> is its open dialog there),
              so it survives a reload and Back, and opens in a new tab like any link. It carries FROM_HOME (C2 STU, R5
              m1), so the sheet's way back says "Back to Home". */}
          <Link
            to={homeworkHref(String(next.id))}
            state={FROM_HOME}
            className={cn(
              BUTTON,
              pressClass,
              "w-full bg-hec-action text-hec-on-action hover:bg-hec-action/90 sm:w-auto",
              big && "min-h-[4.5rem] text-hec-h3 sm:w-full",
            )}
          >
            <Bi k="next.open" viClassName="text-hec-on-action/80" />
            <ChevronRight className="h-5 w-5" aria-hidden />
          </Link>
          {young && <ListenButton text={title} wide={big} />}
        </div>
        {/* UX audit, 12 Dec 2026: "Also open" left the junior and teen homes (the home is the next thing, the teacher's
            game and the child's stars), so the rest of the open work is one quiet link away */}
        {!young && others > 0 && (
          <p className="text-hec-body">
            <TextLink to="/student/assignments" arrow>
              {en("work.all")}
            </TextLink>
          </p>
        )}
      </section>
    );
  }

  const today = data.sessions.find((s) => dayjs(s.date).isSame(dayjs(), "day") && s.status === "Scheduled");
  if (today) {
    return (
      <section aria-labelledby="next-thing-title" className={cn(CARD, LEAD, "space-y-2 sm:p-8")}>
        <p className={EYEBROW}>
          <Bi k="next.class" />
        </p>
        <h2
          id="next-thing-title"
          className={cn(
            "whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]",
            young ? "text-hec-h1 font-bold" : "text-hec-h1 font-medium sm:text-hec-display",
          )}
        >
          {today.classes?.name || en("path.lesson")}
        </h2>
        <p className="text-hec-body tabular-nums text-hec-ink-soft">{String(today.start_time).slice(0, 5)}</p>
      </section>
    );
  }
  if (gameWaiting) return null;
  // The finish line names the next class in every band but early (FinishState): "Up next" no longer stands under it
  // on the junior and teen homes (UX audit, 12 Dec 2026), so there is nothing to repeat (finding 14 was that).
  const older = band === "junior" || band === "teen";
  // One quiet next step on the finish card for the older bands, when there is handed-in work to look back at
  // (round 4, R3 finding 12): the homework page lists it under "done".
  const action =
    older && hw.groups.done.length > 0 ? (
      <TextLink to="/student/assignments" arrow>
        {en("finish.seeDone")}
      </TextLink>
    ) : undefined;
  return (
    <FinishState
      band={band}
      nextSession={data.sessions[0]}
      action={action}
      // the Seal / tick draws once a day per child (round 5, R4 finding 7)
      drawScope={`finish:${data.studentId}`}
      userId={data.userId}
    />
  );
}
