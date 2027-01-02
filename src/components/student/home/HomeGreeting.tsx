/**
 * The greeting at the top of every band's home (Aurelia STU-HOME, "The HEC Welcome").
 *
 * `Welcome` (fx) plays on the day's first arrival only: the school mark settles, then the greeting lines rise in
 * order, within 600 ms. Every other visit the header is simply there, and the page under it is usable from the
 * first frame (Welcome never delays its children or the page).
 *
 * Order on screen: today's date, the greeting in the display serif, then for junior and teen ONE status sentence made
 * only from what the page holds (how much homework is open and when the next is due, or that everything is handed in;
 * nothing while the homework loads or when it failed). Overdue work gets no date words: it is simply the next thing
 * (never "late").
 * For a screen reader the heading comes first, then the date and the sentence (flex `order` moves only the picture).
 *
 * C4 STU (R7 S8, 1 Dec 2026): the school mark is no longer drawn here. The shell's header shows it at every width
 * just above, so the top of Home drew it twice (three marks with Pip beside the junior greeting). The Welcome now
 * brings in the greeting lines alone, in order, on the day's first arrival.
 */
import type { ReactNode } from "react";
import { Welcome } from "@/components/fx/Welcome";
import { EYEBROW } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import type { AgeBand } from "@/lib/ageBand";
import { dueKind, viLongDate } from "./dueWords";
import { shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import type { HomeData } from "./types";

function greetingKey(hour: number): StudentCopyKey {
  return hour < 12 ? "greet.morning" : hour < 17 ? "greet.afternoon" : "greet.evening";
}

interface Pair {
  en: string;
  vi: string;
}

/** The one status sentence, or null when the page cannot say it truthfully. */
function useStatusLine(data: HomeData, waitingGames = 0): Pair | null {
  const { en, vi } = useCopy();
  const hw = data.homework;
  if (hw.loading || hw.error || !hw.ready) return null;
  const pair = (k: StudentCopyKey, vars?: Record<string, string | number>): Pair => ({ en: en(k, vars), vi: vi(k, vars) });
  const gamePair =
    waitingGames > 0
      ? waitingGames === 1
        ? pair("status.gameOne")
        : pair("status.gameMany", { n: waitingGames })
      : null;
  if (hw.todo === 0) {
    if (gamePair) return gamePair;
    // When the hero below is the finish line, IT is the sentence ("You're up to date."): saying "Everything is handed
    // in." 160 px above it was the same thing twice (R2 finding 8). Only on a day with a lesson still to come (the hero
    // is then that lesson) does the status say the homework is all in. Same condition as NextThing's.
    const lessonToday = data.sessions.some((s) => dayjs(s.date).isSame(dayjs(), "day") && s.status === "Scheduled");
    if (!hw.next && !lessonToday) return null;
    return pair("status.allDone");
  }
  const open = hw.todo === 1 ? pair("status.openOne") : pair("status.openMany", { n: hw.todo });
  const kind = dueKind(hw.next?.due_date);
  const due =
    kind === "today"
      ? pair("status.dueToday")
      : kind === "tomorrow"
        ? pair("status.dueTomorrow")
        : kind === "later" && hw.next?.due_date
          ? // C10 STU (R13 A6): the day as the list and the sheet write it ("Thu 3 Dec", "3/12")
            {
              en: en("status.dueOn", { date: shortDate(String(hw.next.due_date)) }),
              vi: vi("status.dueOn", { date: shortDateVi(String(hw.next.due_date)) }),
            }
          : null;
  const parts = [open, ...(due ? [due] : []), ...(gamePair ? [gamePair] : [])];
  return {
    en: parts.map((p) => p.en).join(" "),
    vi: parts.map((p) => p.vi).join(" "),
  };
}

export function HomeGreeting({
  data,
  band,
  leading,
  below,
  trailing,
  waitingGames = 0,
}: {
  data: HomeData;
  band: AgeBand;
  /** drawn before the greeting: Pip, when the band shows him here */
  leading?: ReactNode;
  /** under the greeting, inside the header (the young band's level ribbon) */
  below?: ReactNode;
  /** at the end of the greeting row (the speaker button of the two youngest bands: no row of its own) */
  trailing?: ReactNode;
  /** count of unplayed teacher-assigned home games so the status line names them concretely */
  waitingGames?: number;
}) {
  const { en, vi, beneath } = useCopy();
  const statusLine = useStatusLine(data, waitingGames);
  const young = band === "early" || band === "young";
  // the status sentence is the older bands' briefing; the younger homes say it with Pip and the next thing
  const status = young ? null : statusLine;
  const date = dayjs().tz().format("dddd D MMMM");

  // One line at every width: "Good morning, Anh" (R1 finding 19: two forced block lines left a three-row header).
  const lines: ReactNode[] = young
    ? [<Bi key="hello" k="hello.name" vars={{ name: data.firstName }} />]
    : [
        <span key="greet">
          {en(greetingKey(dayjs().tz().hour()))}, {data.firstName}
          {beneath && (
            <span lang="vi" className="mt-1 block font-sans text-hec-body font-normal text-hec-ink-soft">
              {vi(greetingKey(dayjs().tz().hour()))}, {data.firstName}
            </span>
          )}
        </span>,
      ];

  return (
    // One row for every band (round 2): Pip, when shown, sits beside the greeting instead of above it, so on the
    // early phone the next thing is on the first screen (R1 finding 5).
    <div className="flex min-w-0 items-start gap-3 sm:gap-4">
      {leading}
      <Welcome
        // per child, still once a Hanoi day: a family's shared login greets each child (R1 finding 10)
        scope={`student-home:${data.studentId}`}
        userId={data.userId}
        lines={lines}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 space-y-0"
        headingClassName={cn(
          "order-2 basis-full whitespace-normal break-words text-balance [hyphens:none]",
          band === "early" ? "text-hec-h1 font-bold sm:text-hec-display" : young ? "text-hec-display font-bold" : "text-hec-display font-medium sm:text-hec-hero",
        )}
      >
        <p className={cn(EYEBROW, "order-1 min-w-0")}>
          {date}
          {/* the date in Vietnamese beneath for the bands that read it (round 3, R2 finding 7) */}
          {beneath && (
            <span lang="vi" className="block normal-case tracking-normal">
              {viLongDate(dayjs().tz())}
            </span>
          )}
        </p>
        {status && (
          <p className="order-3 basis-full text-hec-body text-hec-ink-soft">
            {status.en}
            {beneath && (
              <span lang="vi" className="block text-hec-small">
                {status.vi}
              </span>
            )}
          </p>
        )}
        {below ? <div className="order-4 basis-full">{below}</div> : null}
      </Welcome>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}
