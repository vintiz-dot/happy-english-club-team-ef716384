/**
 * The admin home ("The Executive Pulse"): the calm first page that answers
 * "what needs a decision today?".
 *
 *   header      date, greeting, two short sentences from figures the page already holds
 *   main        Needs a decision (AdminAlerts, grouped by kind)
 *   aside       Today (TodayAgenda, time-ordered)
 *   figures     one StatRow (OverviewStats)
 *   points      the centre's boards, audit and terms (PointsCentre)
 *   bottom      Points administration, closed by default (the two destructive tools)
 *
 * The header reads the same hooks as the parts below (same react-query keys,
 * so no second request) and says nothing it does not know. It counts ITEMS
 * (the sum of the rows' counts), in digits, and gives no total when any count
 * could not be read.
 *
 * The Admin page already cross-fades its tabs, so this Page does not add its
 * own entrance (one entrance per page, not three stacked).
 */
import { useMemo } from "react";
import { OverviewStats } from "@/components/admin/OverviewStats";
import { TodayAgenda, useTodayAgenda } from "@/components/admin/TodayAgenda";
import { AdminAlerts, useDecisions } from "@/components/admin/AdminAlerts";
import { PointsCentre } from "@/components/admin/PointsCentre";
import { PointsAdministration } from "@/components/admin/home/PointsAdministration";
import { Page, PageHeader, Section, Split } from "@/components/aurelia";
import { nowBangkok } from "@/lib/date";

/** The greeting word and the date, by the school's clock (Hanoi), not the device's. */
function useGreeting() {
  return useMemo(() => {
    const now = nowBangkok();
    const h = now.hour();
    const word = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    return { word, date: now.format("dddd, MMMM D") };
  }, []);
}

/** "1 lesson today.", "12 lessons today.": digits, as the rows below show them. */
function lessonsSentence(n: number): string {
  if (n === 0) return "No lessons today.";
  return `${n} ${n === 1 ? "lesson" : "lessons"} today.`;
}

/** The header's sentences, built only from what has been read. null while nothing is known. */
function usePulseSentence(): string | null {
  const agenda = useTodayAgenda();
  const decisions = useDecisions();

  const parts: string[] = [];

  if (agenda.isError) parts.push("Today's lessons could not be read.");
  else if (agenda.data) parts.push(lessonsSentence(agenda.data.sessions.length));

  if (decisions.alertsFailed) {
    parts.push("The alerts could not be checked, so this is not an all-clear.");
  } else if (!decisions.pending) {
    if (decisions.total === null) {
      parts.push("Some counts could not be read, so no total is given.");
    } else if (decisions.total === 0) {
      parts.push("Nothing is waiting for a decision.");
    } else {
      // The balances are one family or child a row and carry no figure, so they are named apart:
      // what is left is exactly what the figures in the list add up to.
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

  return parts.length === 0 ? null : parts.join(" ");
}

const OverviewTab = () => {
  const { word, date } = useGreeting();
  const sentence = usePulseSentence();
  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow={date}
        title={word}
        description={sentence ?? <span className="text-hec-ink-faint">Reading today's lessons and what needs a decision…</span>}
      />

      <Split
        phoneOrder="main-first"
        asideLabel="Today"
        main={
          <Section title="Needs a decision" divided={false}>
            <AdminAlerts />
          </Section>
        }
        aside={
          // Same heading size as "Needs a decision" and no heading action (a 44 px link beside the
          // heading pushed "Today" 12 px lower), so both headings share a line and the first caption
          // under each ("Money", "Lessons") starts on the same rule. The schedule link sits under the list.
          <Section title="Today" divided={false}>
            <TodayAgenda />
          </Section>
        }
      />

      <Section title="The school's figures">
        <OverviewStats />
      </Section>

      <Section
        title="Points and leaderboards"
        description="The whole centre's board, every manual point change, and term dates."
      >
        <PointsCentre />
      </Section>

      <PointsAdministration />
    </Page>
  );
};

export default OverviewTab;
