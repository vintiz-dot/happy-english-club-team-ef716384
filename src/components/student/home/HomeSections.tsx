/**
 * The smaller parts of the junior and teen homes (Aurelia STU-HOME), each a `Section` (a hairline and space, no
 * extra card around it), each drawn only from what the home already holds:
 *   OtherWork   the other open homework as calm rows (round 4), at most four, and a link to all homework
 *   UpNext      the next lessons of the coming seven days (at most three)
 *   StreakLine  the streak in kind words: "N days in a row" with the best run, or "Welcome back" after a break;
 *               it never says a streak was lost (brief G4, I4)
 */
import { Link } from "react-router-dom";
import { ChevronRight, Clock } from "lucide-react";
import { Section, StatusBadge, TextLink } from "@/components/aurelia";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { FOCUS } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { dueKind, viShortDate } from "./dueWords";
import { dayLine } from "@/components/student/homework/homeworkLook";
import { dayjs } from "@/lib/date";
import { useCopy } from "@/lib/copy/useCopy";
import { FROM_HOME, homeworkHref } from "@/lib/studentHomework";
import type { HomeData } from "./types";

/**
 * "Also open" (round 4, design item a): a short, calm LIST, not four boxed cards with four full-width buttons. One
 * row per piece of work: its title, then "class · due date" as plain text, a clock badge ONLY for today and tomorrow,
 * and one quiet action at the row's end. The whole row is the one link (44 px and more), so a thumb can't miss it.
 * Past-due work keeps its plain date, never red, never "late" (owner). At most four rows; "All homework" for the rest.
 * The hero above stays the one primary button on the page.
 */
function OpenRow({ hw }: { hw: any }) {
  const { en, vi, beneath } = useCopy();
  const due = hw.due_date ? String(hw.due_date) : null;
  const kind = dueKind(due);
  const soon = kind === "today" || kind === "tomorrow";
  // C10 STU (R13 A6): the one day line, as the list and the sheet write it ("Due Thu 3 Dec", "Hạn nộp 3/12")
  const dueLine = due && (kind === "later" || kind === "past") ? dayLine("next.due", due) : null;
  const dateText = dueLine ? { en: en(dueLine.key, dueLine.vars), vi: vi(dueLine.key, dueLine.viVars) } : null;
  const title = hw.title || en("path.homework");
  // C1 STU-HW: a real link to this exact homework on the homework page (?homework=<id> is its open dialog there);
  // FROM_HOME (C2 STU, R5 m1) lets the sheet's way back say "Back to Home"
  return (
    <Link
      to={homeworkHref(String(hw.id))}
      state={FROM_HOME}
      className={cn(
        "group flex min-h-[3.5rem] w-full min-w-0 items-center gap-4 rounded-hec-sm py-3 text-left transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 sm:px-2",
        pressClass,
        FOCUS,
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block whitespace-normal break-words text-hec-body font-medium text-hec-ink">{title}</span>
        <span className="mt-0.5 block whitespace-normal break-words text-hec-small text-hec-ink-soft">
          {hw.classes?.name ? <span>{hw.classes.name}</span> : null}
          {hw.classes?.name && dateText ? <span aria-hidden> · </span> : null}
          {dateText ? <span className="tabular-nums">{dateText.en}</span> : null}
          {beneath && dateText ? (
            <span lang="vi" className="block text-hec-caption tabular-nums">
              {dateText.vi}
            </span>
          ) : null}
        </span>
      </span>
      {/* C3 STU (R6, home hierarchy): a neutral clock badge here, so the hero above, with its own warn badge, stays
          the most salient mark on the page; the words and the clock still say "today" / "tomorrow" */}
      {soon && (
        <StatusBadge tone="neutral" icon={Clock} className="shrink-0">
          {en(kind === "today" ? "next.dueToday" : "next.dueTomorrow")}
        </StatusBadge>
      )}
      <span className="inline-flex shrink-0 items-center gap-1 text-hec-small font-medium text-hec-ink-soft group-hover:text-hec-ink">
        <span className="hidden sm:inline">{en("work.open")}</span>
        <ChevronRight className="h-4 w-4" aria-hidden />
      </span>
    </Link>
  );
}

export function OtherWork({ data }: { data: HomeData; plain?: boolean }) {
  const { en } = useCopy();
  if (!data.homework.ready) return null;
  const others = data.homework.pending.filter((h) => h.id !== data.homework.next?.id);
  if (others.length === 0) return null;
  return (
    <Section
      title={<Bi k="work.title" />}
      size="md"
      action={
        <TextLink to="/student/assignments" arrow>
          {en("work.all")}
        </TextLink>
      }
    >
      <ul className="divide-y divide-hec-line border-y border-hec-line">
        {others.slice(0, 4).map((hw) => (
          <li key={hw.id} className="min-w-0">
            <OpenRow hw={hw} />
          </li>
        ))}
        {/* Round 5 (R4 finding 6): the count above says how many are open; what is not listed here is named, so
            the list and the count agree ("7 things are open" = the hero + four rows + "2 more"). A link: it goes to
            a page. */}
        {others.length > 4 && (
          <li className="min-w-0">
            <Link
              to="/student/assignments"
              className={cn(
                "group flex min-h-hec-target w-full min-w-0 items-center gap-4 rounded-hec-sm py-3 text-left text-hec-small text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 hover:text-hec-ink sm:px-2",
                FOCUS,
              )}
            >
              <span className="min-w-0 flex-1 tabular-nums">
                <Bi k="work.more" vars={{ n: others.length - 4 }} viClassName="text-hec-caption" />
              </span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
          </li>
        )}
      </ul>
    </Section>
  );
}

export function UpNext({ data, className }: { data: HomeData; className?: string }) {
  const { en, beneath } = useCopy();
  const upcoming = data.sessions.slice(0, 3);
  if (upcoming.length === 0) return null;
  return (
    <Section title={<Bi k="teen.upNext" />} size="md" className={className}>
      <ul className="divide-y divide-hec-line">
        {upcoming.map((s: any) => (
          <li key={s.id} className="flex min-h-hec-target flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
            <span className="min-w-0 whitespace-normal break-words font-medium text-hec-ink">{s.classes?.name || en("path.lesson")}</span>
            <span className="shrink-0 whitespace-nowrap text-right text-hec-small tabular-nums text-hec-ink-soft">
              {dayjs(s.date).format("ddd D MMM")} · {String(s.start_time).slice(0, 5)}
              {beneath && (
                <span lang="vi" className="block text-hec-caption">
                  {viShortDate(String(s.date))}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function StreakLine({ data, className }: { data: HomeData; className?: string }) {
  // Only from an answered streak read (round 4, R3 finding 2): its zeros otherwise mean "not read", not "no streak".
  // The week strip around this line shows the loading shape or the failure in that case.
  if (!data.streakReady) return null;
  // After a break the line welcomes the child back and starts counting again; it never says a streak was lost.
  const welcomeBack = data.streak === 0 && data.longestStreak > 0;
  if (welcomeBack) {
    return (
      <p className={cn("text-hec-body text-hec-ink", className)}>
        <Bi k="streak.welcome" vars={{ n: data.longestStreak }} />
      </p>
    );
  }
  if (data.streak <= 0) return null;
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums", className)}>
      <span className="text-hec-body font-semibold text-hec-ink">
        <Bi k="streak.days" vars={{ n: data.streak }} />
      </span>
      {data.longestStreak > 0 && (
        <span className="text-hec-small text-hec-ink-soft">
          <Bi k="streak.best" vars={{ n: data.longestStreak }} />
        </span>
      )}
    </p>
  );
}

/**
 * The way to "My journey" (owner, 7 Dec 2026): the child's speaking, milestones and everything a teacher checked.
 * One quiet link in the home's progress column, under the level path.
 */
/** The way to the speaking games (owner, 10 Dec 2026), beside the journey link. */
export function GamesLink({ className }: { className?: string }) {
  return (
    <p className={cn("text-hec-body", className)}>
      <TextLink to="/student/games" arrow>
        <Bi k="nav.games" viClassName="hidden" />
      </TextLink>
    </p>
  );
}

export function JourneyLink({ className }: { className?: string }) {
  return (
    <p className={cn("text-hec-body", className)}>
      <TextLink to="/student/journey" arrow>
        <Bi k="nav.journey" viClassName="hidden" />
      </TextLink>
    </p>
  );
}
