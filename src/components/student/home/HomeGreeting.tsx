/**
 * The greeting at the top of every band's home (Aurelia STU-HOME, "The HEC Welcome").
 *
 * `Welcome` (fx) plays on the day's first arrival only: the school mark settles, then the greeting lines rise in
 * order, within 600 ms. Every other visit the header is simply there, and the page under it is usable from the
 * first frame (Welcome never delays its children or the page).
 *
 * Order on screen: the school mark and today's date on one row, the greeting in the display serif, then for junior
 * and teen ONE status sentence made only from what the page holds (how many things are open and when the next is
 * due, or that everything is handed in; nothing while the homework loads or when it failed). Overdue work gets no
 * date words: it is simply the next thing (never "late").
 * For a screen reader the heading comes first, then the date and the sentence (flex `order` moves only the picture).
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
import { dueKind, shortDay } from "./dueWords";
import type { HomeData } from "./types";

function greetingKey(hour: number): StudentCopyKey {
  return hour < 12 ? "greet.morning" : hour < 17 ? "greet.afternoon" : "greet.evening";
}

interface Pair {
  en: string;
  vi: string;
}

/** The one status sentence, or null when the page cannot say it truthfully. */
function useStatusLine(data: HomeData): Pair | null {
  const { en, vi } = useCopy();
  const hw = data.homework;
  if (hw.loading || hw.error || !hw.ready) return null;
  const pair = (k: StudentCopyKey, vars?: Record<string, string | number>): Pair => ({ en: en(k, vars), vi: vi(k, vars) });
  if (hw.todo === 0) return pair("status.allDone");
  const open = hw.todo === 1 ? pair("status.openOne") : pair("status.openMany", { n: hw.todo });
  const kind = dueKind(hw.next?.due_date);
  const due =
    kind === "today"
      ? pair("status.dueToday")
      : kind === "tomorrow"
        ? pair("status.dueTomorrow")
        : kind === "later" && hw.next?.due_date
          ? pair("status.dueOn", { date: shortDay(String(hw.next.due_date)) })
          : null;
  return due ? { en: `${open.en} ${due.en}`, vi: `${open.vi} ${due.vi}` } : open;
}

const MARK = (
  <img
    src="/favicon.jpg"
    alt=""
    width={40}
    height={40}
    className="h-10 w-10 shrink-0 rounded-full border border-hec-line object-cover"
  />
);

export function HomeGreeting({
  data,
  band,
  leading,
  below,
}: {
  data: HomeData;
  band: AgeBand;
  /** drawn before the greeting: Pip, when the band shows him here */
  leading?: ReactNode;
  /** under the greeting, inside the header (the young band's level ribbon) */
  below?: ReactNode;
}) {
  const { beneath } = useCopy();
  const statusLine = useStatusLine(data);
  const centred = band === "early";
  const young = band === "early" || band === "young";
  // the status sentence is the older bands' briefing; the younger homes say it with Pip and the next thing
  const status = young ? null : statusLine;
  const date = dayjs().tz().format("dddd D MMMM");

  const lines: ReactNode[] = young
    ? [<Bi key="hello" k="hello.name" vars={{ name: data.firstName }} />]
    : [<Bi key="greet" k={greetingKey(dayjs().tz().hour())} />, data.firstName];

  return (
    <div className={cn("flex min-w-0 gap-4", centred ? "flex-col items-center text-center" : "items-start")}>
      {leading}
      <Welcome
        scope="student-home"
        userId={data.userId}
        mark={MARK}
        lines={lines}
        className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 space-y-0", centred ? "w-full justify-center" : "flex-1")}
        headingClassName={cn(
          "order-2 basis-full whitespace-normal break-words text-balance [hyphens:none]",
          young ? "text-hec-display font-bold" : "text-hec-display font-medium",
        )}
      >
        <p className={cn(EYEBROW, "order-1 min-w-0")}>{date}</p>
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
        {below ? <div className={cn("order-4 basis-full", centred && "flex justify-center")}>{below}</div> : null}
      </Welcome>
    </div>
  );
}
