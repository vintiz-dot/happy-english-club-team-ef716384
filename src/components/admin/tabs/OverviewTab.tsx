/**
 * The admin home ("The Executive Pulse"): the calm first page that answers
 * "what needs a decision today?".
 *
 *   header      date, greeting, two short sentences from figures the page already holds
 *   start here  the one decision to take first: its record, its reason, its action (home/LeadException)
 *   main        Needs a decision: every other decision, grouped by kind (AdminAlerts)
 *   aside       Today (TodayAgenda, time-ordered)
 *   figures     Collected, then four counts (OverviewStats), read when the page opens
 *   bottom      Points: the centre's boards and the points tools, both closed until opened
 *
 * The header, "Start here" and the list read the same answers (one useDecisions
 * for all three, through DecisionsProvider; the agenda's react-query key) and
 * say nothing they do not know. The header counts ITEMS (the sum of the rows'
 * counts), in digits, and gives no total when any count could not be read.
 *
 * C1 AUTH-HOME: the top exception is the first thing under the greeting on a
 * phone and on a desktop (it used to sit under the Money caption and its
 * caveat); the list leaves it out so it is said once. The greeting is the
 * shared HEC Welcome: on the day's first arrival its line rises in (within
 * 600 ms, by the motion level), every other visit it is simply there, and the
 * page under it is usable from the first frame.
 *
 * Rendering: this component holds only the Hanoi day and part of day (state
 * that changes at midnight, 12:00 and 18:00: useHanoiDay), so a count
 * arriving, or the agenda's minute clock, re-renders only the part that shows
 * it, never the whole home. The school's figures read at once (owner, 30 Nov
 * 2026); the points tools read only when opened (HomeDisclosure).
 *
 * The Admin page fades a tab in when the tab CHANGES (not on the first load),
 * so this Page adds no entrance of its own.
 */
import { Fragment, useMemo, type ReactNode } from "react";
import { OverviewStats } from "@/components/admin/OverviewStats";
import { TodayAgenda, useTodayAgenda } from "@/components/admin/TodayAgenda";
import { AdminAlerts, DecisionsProvider, useDecisionsFromHome } from "@/components/admin/AdminAlerts";
import { LeadException } from "@/components/admin/home/LeadException";
import { PointsSection } from "@/components/admin/home/PointsSection";
import { EYEBROW, FOCUS, NAME, Page, Section, Split } from "@/components/aurelia";
import { Welcome } from "@/components/fx";
import { useMotionLevel } from "@/components/fx/motion";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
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
  // The key is already Hanoi's date, so formatting it as a plain date names that day. Day before month, as every
  // other admin page writes a date ("Monday 30 November"; R5 Minor: it read "MONDAY, NOVEMBER 30").
  const date = useMemo(() => dayjs(dayKey).format("dddd D MMMM"), [dayKey]);
  return { word: GREETING[part], date };
}

/** "1 lesson today", "12 lessons today": digits, as the rows below show them (the caller adds the full stop). */
function lessonsWords(n: number): string {
  if (n === 0) return "No lessons today";
  return `${n} ${n === 1 ? "lesson" : "lessons"} today`;
}

/** The Today section's id: the header's lesson count leads to it. */
const TODAY_ID = "today";

/**
 * The header's lesson count as a way down to Today (C5, R8-ADMIN Minor H5): below 1280 px Today comes after every
 * decision, and "3 lessons today" offered no way to it. Pressed, Today comes into view (a smooth scroll only at motion
 * level "full" without the OS's reduced-motion request, at once at "calm" or "off", as the Schedule's "Go to Sync
 * lessons") and its heading takes the focus; nothing is added to the history. From 1280 Today sits beside the
 * decisions, so the count is plain text there. The press target is 44 px tall by its padding, inside the sentence's
 * line. C7 (R10-ADMIN Minor H9): a button is laid out as an inline block, so its padding DID grow its line (35 px from
 * that line to the next, 26 px elsewhere in the sentence); a negative margin the size of the padding cancels it in the
 * line box and leaves the press area as it was.
 */
function TodayCount({ n }: { n: number }) {
  const level = useMotionLevel();
  const words = lessonsWords(n);
  if (n === 0) return <>{words}.</>;
  const goToToday = () => {
    const section = document.getElementById(TODAY_ID);
    if (!section) return;
    const reduce =
      level !== "full" ||
      (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    section.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    const heading = section.querySelector<HTMLElement>("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={goToToday}
        className={cn(
          "-my-2.5 inline-block rounded-hec-sm py-2.5 text-left font-medium text-hec-brass underline decoration-hec-brass/40 underline-offset-4 transition-colors duration-hec-hover ease-hec hover:decoration-hec-brass xl:hidden",
          FOCUS,
        )}
      >
        {words}
      </button>
      <span className="hidden xl:inline">{words}</span>.
    </>
  );
}

/**
 * The header's sentences, built only from what has been read. Its own small
 * component, so it re-renders alone when a count arrives.
 */
function PulseSentence() {
  const agenda = useTodayAgenda();
  const decisions = useDecisionsFromHome();

  const parts: ReactNode[] = [];

  if (agenda.isError) parts.push("Today's lessons could not be read.");
  else if (agenda.data) parts.push(<TodayCount n={agenda.data.sessions.length} />);

  if (decisions) {
    if (decisions.alertsFailed || decisions.balancesFailed) {
      parts.push("Some of what needs a decision could not be read, so this is not an all-clear.");
    } else if (!decisions.pending) {
      if (decisions.total === null) {
        parts.push("Some counts could not be read, so no total is given.");
      } else if (decisions.total === 0) {
        parts.push("Nothing is waiting for a decision.");
      } else {
        // The balances are one family or child a row (each counts 1); they are named apart because they are the
        // money rows, and the two parts add up to the total.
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
  // A reading measure and balanced lines, so the sentence never ends on a ragged two-word line.
  return (
    <span className="block max-w-[46ch] text-balance">
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? " " : null}
          {part}
        </Fragment>
      ))}
    </span>
  );
}

const OverviewTab = () => {
  const { word, date } = useGreeting();
  const { user } = useAuth();
  return (
    <Page variant="workspace" enter={false}>
      <DecisionsProvider>
        {/*
          The HEC Welcome (fx/Welcome): the greeting is the page's h1. The date reads above it (CSS order, as the
          student home does) and the sentence below; neither is ever delayed.
          C8 (R11-ADMIN carried, Accessibility): the h1 also says the page's job to a screen reader, which moves by
          headings ("Good morning. The school today"); the eye reads the greeting, with the date and the sentence.
        */}
        <Welcome
          scope="admin-home"
          userId={user?.id}
          lines={[
            <>
              {word}
              <span className="sr-only">. The school today</span>
            </>,
          ]}
          className="flex min-w-0 flex-col gap-2 space-y-0"
          headingClassName={cn(NAME, "order-2 font-display text-hec-display font-medium text-hec-ink")}
        >
          <p className={cn(EYEBROW, "order-1")}>{date}</p>
          <div className="order-3 max-w-prose pt-1 text-hec-body text-hec-ink-soft">
            <PulseSentence />
          </div>
        </Welcome>

        <LeadException />

        {/* C4 (R7-ADMIN Major H4): side by side from 1280 px. At 1024 the Today column was a third of the page (about
            190 px), too narrow for a class name and its state, so up to 1279 px Today follows the decisions at the
            page's full width, as on a phone. C8 (R11-ADMIN 2.1 Visual): seven twelfths and five, not eight and four,
            so at 1440 a long class name wraps once in Today (it took three lines in 330 px) and a row's two chips
            sit side by side. */}
        <Split
          phoneOrder="main-first"
          stackBelow="xl"
          ratio="7-5"
          asideLabel="Today"
          main={
            <Section title="Needs a decision" divided={false}>
              <AdminAlerts leadShownAbove />
            </Section>
          }
          aside={
            // Same heading size as "Needs a decision" and no heading action, so both headings share a
            // line and the first caption under each ("Money", "Lessons") starts on the same rule, and
            // the first row under each on the next. The schedule link sits under the list.
            // C5 (H5): the header's lesson count brings this section into view below 1280 px (TodayCount).
            <Section id={TODAY_ID} title="Today" divided={false} className="scroll-mt-20">
              <TodayAgenda />
            </Section>
          }
        />
      </DecisionsProvider>

      {/*
        Owner, 30 Nov 2026: "why are the school's figures empty?". They read at once now. Before, they waited until the
        admin scrolled within 200 px of them (WhenNear), and the grey placeholder read as an empty section; a page
        in a background tab could keep it grey. OverviewStats shows its own skeleton while its reads run.
      */}
      <Section title="The school's figures">
        <OverviewStats />
      </Section>

      <PointsSection />
    </Page>
  );
};

export default OverviewTab;
