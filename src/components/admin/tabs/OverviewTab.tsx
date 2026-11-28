/**
 * The admin home ("The Executive Pulse"): the calm first page that answers
 * "what needs a decision today?".
 *
 *   header      date, greeting, two short sentences from figures the page already holds
 *   main        Needs a decision (AdminAlerts, grouped by kind)
 *   aside       Today (TodayAgenda, time-ordered)
 *   figures     Collected, then four counts (OverviewStats), mounted when scrolled near
 *   bottom      Points: the centre's boards and the points tools, both closed until opened
 *
 * The header reads the same answers as the parts below (one useDecisions for
 * both, through DecisionsProvider; the agenda's react-query key) and says
 * nothing it does not know. It counts ITEMS (the sum of the rows' counts), in
 * digits, and gives no total when any count could not be read.
 *
 * Rendering: this component holds only the Hanoi day and part of day (state
 * that changes at midnight, 12:00 and 18:00: useHanoiDay), so a count
 * arriving, or the agenda's minute clock, re-renders only the part that shows
 * it, never the whole home. Nothing below the fold reads before it is
 * near (WhenNear) or opened (HomeDisclosure).
 *
 * The Admin page already cross-fades its tabs, so this Page does not add its
 * own entrance (one entrance per page, not three stacked).
 */
import { useMemo } from "react";
import { FiguresSkeleton, OverviewStats } from "@/components/admin/OverviewStats";
import { TodayAgenda, useTodayAgenda } from "@/components/admin/TodayAgenda";
import { AdminAlerts, DecisionsProvider, useDecisionsFromHome } from "@/components/admin/AdminAlerts";
import { PointsSection } from "@/components/admin/home/PointsSection";
import { WhenNear } from "@/components/admin/home/WhenNear";
import { Page, PageHeader, Section, Split } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { useHanoiDayKey, useHanoiPartOfDay } from "@/components/admin/home/useHanoiDay";

const GREETING = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" } as const;

/**
 * The greeting word and the date, by the school's clock (Hanoi), not the
 * device's. Both follow the day: the date changes at Hanoi midnight, the word
 * at 12:00 and 18:00, and nothing here re-renders the home every minute.
 */
function useGreeting() {
  const dayKey = useHanoiDayKey();
  const part = useHanoiPartOfDay();
  // The key is already Hanoi's date, so formatting it as a plain date names that day.
  const date = useMemo(() => dayjs(dayKey).format("dddd, MMMM D"), [dayKey]);
  return { word: GREETING[part], date };
}

/** "1 lesson today.", "12 lessons today.": digits, as the rows below show them. */
function lessonsSentence(n: number): string {
  if (n === 0) return "No lessons today.";
  return `${n} ${n === 1 ? "lesson" : "lessons"} today.`;
}

/**
 * The header's sentences, built only from what has been read. Its own small
 * component, so it re-renders alone when a count arrives.
 */
function PulseSentence() {
  const agenda = useTodayAgenda();
  const decisions = useDecisionsFromHome();

  const parts: string[] = [];

  if (agenda.isError) parts.push("Today's lessons could not be read.");
  else if (agenda.data) parts.push(lessonsSentence(agenda.data.sessions.length));

  if (decisions) {
    if (decisions.alertsFailed) {
      parts.push("The alerts could not be checked, so this is not an all-clear.");
    } else if (!decisions.pending) {
      if (decisions.total === null) {
        parts.push("Some counts could not be read, so no total is given.");
      } else if (decisions.total === 0) {
        parts.push("Nothing is waiting for a decision.");
      } else {
        // The balances are one family or child a row and carry no figure, so they are named apart:
        // what is left is what the figures in the list add up to.
        const b = decisions.balances;
        const rest = decisions.total - b;
        const head = `${decisions.total} ${decisions.total === 1 ? "item is" : "items are"} waiting for a decision`;
        if (b > 0 && rest > 0) {
          parts.push(`${head}: ${b} ${b === 1 ? "balance" : "balances"} to check and ${rest} more.`);
        } else if (b > 0) {
          parts.push(`${head}: ${b === 1 ? "a balance" : `${b} balances`} to check.`);
        } else {
          parts.push(`${head}.`);
        }
      }
    }
  }

  if (parts.length === 0) {
    return <span className="text-hec-ink-faint">Reading today's lessons and what needs a decision…</span>;
  }
  return <>{keepLastWordsTogether(parts.join(" "))}</>;
}

/**
 * The sentence never ends a line on a lone word ("… and 16 / more."): its last
 * two words are joined by a non-breaking space, so they wrap together.
 */
function keepLastWordsTogether(text: string): string {
  const i = text.lastIndexOf(" ");
  return i > 0 ? text.slice(0, i) + String.fromCharCode(160) + text.slice(i + 1) : text;
}

const OverviewTab = () => {
  const { word, date } = useGreeting();
  return (
    <Page variant="workspace" enter={false}>
      <DecisionsProvider>
        <PageHeader eyebrow={date} title={word} description={<PulseSentence />} />

        <Split
          phoneOrder="main-first"
          asideLabel="Today"
          main={
            <Section title="Needs a decision" divided={false}>
              <AdminAlerts />
            </Section>
          }
          aside={
            // Same heading size as "Needs a decision" and no heading action, so both headings share a
            // line and the first caption under each ("Money", "Lessons") starts on the same rule, and
            // the first row under each on the next. The schedule link sits under the list.
            <Section title="Today" divided={false}>
              <TodayAgenda />
            </Section>
          }
        />
      </DecisionsProvider>

      <Section title="The school's figures">
        <WhenNear placeholder={<FiguresSkeleton />}>
          <OverviewStats />
        </WhenNear>
      </Section>

      <PointsSection />
    </Page>
  );
};

export default OverviewTab;
