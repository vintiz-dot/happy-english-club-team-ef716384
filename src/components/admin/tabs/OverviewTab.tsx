/**
 * The admin home ("The Executive Pulse"): the calm first page that answers
 * "what needs a decision today?".
 *
 *   header      date, greeting, one sentence from figures the page already holds
 *   main        Needs a decision (AdminAlerts, grouped by kind)
 *   aside       Today (TodayAgenda, time-ordered)
 *   figures     one StatRow (OverviewStats)
 *   points      the centre's boards, audit and terms (PointsCentre)
 *   bottom      Points administration, closed by default (the two destructive tools)
 *
 * The header sentence reads the same react-query entries as the parts below
 * (same keys, so no second request) and says nothing it does not know.
 */
import { useMemo } from "react";
import { OverviewStats } from "@/components/admin/OverviewStats";
import { TodayAgenda, useTodayAgenda } from "@/components/admin/TodayAgenda";
import { AdminAlerts, decisionCount, useAdminAlerts, useAdminQueues } from "@/components/admin/AdminAlerts";
import { PointsCentre } from "@/components/admin/PointsCentre";
import { PointsAdministration } from "@/components/admin/home/PointsAdministration";
import { Page, PageHeader, Section, Split, TextLink } from "@/components/aurelia";

function useGreeting() {
  return useMemo(() => {
    const h = new Date().getHours();
    const word = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const date = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    return { word, date };
  }, []);
}

const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** "One lesson", "12 lessons": a count at the start of a sentence. */
function counted(n: number, one: string, many: string): string {
  const head = n <= 10 ? NUMBER_WORDS[n] : String(n);
  return `${head} ${n === 1 ? one : many}`;
}

/** The header's one sentence, built only from what has been read. null while nothing is known. */
function usePulseSentence(): string | null {
  const agenda = useTodayAgenda();
  const alerts = useAdminAlerts();
  const queues = useAdminQueues();

  const parts: string[] = [];

  if (agenda.isError) parts.push("today's lessons could not be read");
  else if (agenda.data) parts.push(`${counted(agenda.data.sessions.length, "lesson", "lessons")} today`.toLowerCase());

  if (alerts.isError) {
    parts.push("the alerts could not be checked, so this is not an all-clear");
  } else {
    const n = decisionCount(alerts.data, alerts.isError, queues.data);
    if (n !== null) {
      const q = queues.data;
      const partial = !!q && [q.review, q.recon, q.feedback, q.enrol].some((v) => v === null);
      const head = n === 0 ? "nothing needs a decision" : `${counted(n, "item needs", "items need")} a decision`.toLowerCase();
      parts.push(partial ? `${head}, though some review queues could not be read` : head);
    }
  }

  if (parts.length === 0) return null;
  const sentence = parts.join(", and ");
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

const OverviewTab = () => {
  const { word, date } = useGreeting();
  const sentence = usePulseSentence();
  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow={date}
        title={word}
        description={sentence ?? <span className="text-hec-ink-faint">Reading today's lessons and alerts…</span>}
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
          <Section
            title="Today"
            size="md"
            divided={false}
            action={<TextLink to="/schedule" arrow>Schedule</TextLink>}
          >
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
