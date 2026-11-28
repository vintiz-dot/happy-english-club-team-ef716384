/**
 * The smaller parts of the junior and teen homes (Aurelia STU-HOME), each a `Section` (a hairline and space, no
 * extra card around it), each drawn only from what the home already holds:
 *   OtherWork   the other open homework as the existing compact cards, at most four, and a link to all homework
 *   UpNext      the next lessons of the coming seven days (at most three)
 *   StreakLine  the streak in kind words: "N days in a row" with the best run, or "Welcome back" after a break;
 *               it never says a streak was lost (brief G4, I4)
 */
import { Section, TextLink } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HomeworkCard } from "@/components/student/homework/HomeworkCard";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { useCopy } from "@/lib/copy/useCopy";
import type { HomeData } from "./types";

export function OtherWork({ data, plain = false }: { data: HomeData; plain?: boolean }) {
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
      <ul className="grid gap-3 sm:grid-cols-2">
        {others.slice(0, 4).map((hw, i) => (
          <li key={hw.id} className="min-w-0">
            {/* index from 1: the brass "hero" button belongs to the next thing alone */}
            <HomeworkCard homework={hw} index={i + 1} compact plain={plain} onOpen={() => data.onOpenHomework(hw)} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function UpNext({ data, className }: { data: HomeData; className?: string }) {
  const upcoming = data.sessions.slice(0, 3);
  if (upcoming.length === 0) return null;
  return (
    <Section title={<Bi k="teen.upNext" />} size="md" className={className}>
      <ul className="divide-y divide-hec-line">
        {upcoming.map((s: any) => (
          <li key={s.id} className="flex min-h-hec-target flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
            <span className="min-w-0 whitespace-normal break-words font-medium text-hec-ink">{s.classes?.name || "Class"}</span>
            <span className="shrink-0 whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft">
              {dayjs(s.date).format("ddd D MMM")} · {String(s.start_time).slice(0, 5)}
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
