/**
 * The home from Grade 7 up (docs/EXPERIENCE_DESIGN_BRIEF.md G5): a briefing, the adult product with their data in
 * it. Aurelia STU-HOME composition:
 *   greeting (Welcome: date, "Good evening, Anh", one status sentence; Pip only if the child chose him)
 *   Split from lg:  MAIN  the next thing, the other open work (compact cards, at most four, link to all homework),
 *                         "Up next" lessons (rendered once, here, on every width)
 *                   ASIDE the "My progress / Class table" switch; on "My progress" the Living Ring, XP, the level
 *                         journey, the week strip and the streak line
 *   below the split: on "Class table" every class board at full width (with the class wallet above its board, as
 *   before), then the recent lessons (published content only).
 * Phone order: greeting, next thing, other work, up next, switch and progress, journey, week, class table (when
 * chosen), recent lessons.
 * No emoji, no confetti: the reward is the Seal on the finish line and a line of text. Sun Class targets are
 * targets: nothing here promises a band.
 *
 * Not built (the page has no data for them without a new query): the teacher's latest approved feedback in full,
 * the approved CEFR skills panel, the points-by-week trend. Tuition stays in the menu.
 */
import { useEffect, useRef, useState } from "react";
import { useMotionLevel } from "@/components/fx/motion";
import { Section, Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { LessonOverviewsCard } from "@/components/student/LessonOverviewsCard";
import { StudentWallet } from "@/components/student/StudentWallet";
import { StudentClassLeaderboard } from "@/components/student/StudentClassLeaderboard";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameCard, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { FOCUS } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/copy/useCopy";
import { HomeGreeting } from "./HomeGreeting";
import { LevelJourney, ProgressRing } from "./ProgressPanel";
import { JourneyLink, OtherWork, StreakLine, UpNext } from "./HomeSections";
import { WeekStrip } from "./WeekStrip";
import type { HomeData } from "./types";

function ViewSwitch({ view, onChange }: { view: "mine" | "class"; onChange: (v: "mine" | "class") => void }) {
  const { en } = useCopy();
  return (
    // A two-button segmented control (aria-pressed), not a half-finished tab pattern (R1 finding 15).
    <div role="group" aria-label={`${en("class.mine")} / ${en("class.table")}`} className="inline-flex max-w-full rounded-hec-md bg-hec-sunken p-1">
      {(["mine", "class"] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => onChange(v)}
          className={cn(
            "inline-flex min-h-hec-target items-center rounded-hec-sm px-4 text-hec-small font-medium transition-colors duration-hec-1 ease-hec",
            view === v ? "bg-hec-raised text-hec-ink shadow-hec-1" : "text-hec-ink-soft hover:text-hec-ink",
            FOCUS,
          )}
        >
          <Bi k={v === "mine" ? "class.mine" : "class.table"} viClassName="hidden" />
        </button>
      ))}
    </div>
  );
}

export function TeenHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  const [view, setView] = useState<"mine" | "class">("mine");
  const classes = data.enrolledClasses.filter((e: any) => e.classes?.id);
  // A game the teacher set for home (UX audit, 12 Dec 2026): its card follows the next thing; the quiet link that
  // opened an empty games page with nothing set went (More still has it).
  const games = useHomeGames(data.studentId);
  // Round 4 (R3 2.1): choosing "Class table" takes the reader to it (it opens below the whole split): the view
  // scrolls there (smoothly only at motion "full") and focus moves to the table's region. Only on the click, never on
  // a re-render.
  const motion = useMotionLevel();
  const tableRef = useRef<HTMLElement>(null);
  const [goToTable, setGoToTable] = useState(false);
  useEffect(() => {
    if (!goToTable || view !== "class") return;
    setGoToTable(false);
    const el = tableRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: motion === "full" ? "smooth" : "auto", block: "start" });
    el.focus({ preventScroll: true });
  }, [goToTable, view, motion]);
  const choose = (v: "mine" | "class") => {
    setView(v);
    if (v === "class") setGoToTable(true);
  };
  return (
    <>
      <HomeGreeting
        data={data}
        band="teen"
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} silent />}
      />

      <Split
        phoneOrder="main-first"
        asideLabel={en("class.mine")}
        main={
          <>
            <NextThing data={data} band="teen" gameWaiting={gameWaiting(games)} />
            <HomeGameCard lines={games} band="teen" />
            <OtherWork data={data} plain />
            {/* rendered once (round 2): in the main column on every width, so a phone meets it after the open work */}
            <UpNext data={data} />
          </>
        }
        aside={
          <>
            <div className="min-w-0 space-y-6 border-t border-hec-line pt-6 lg:pt-8">
              <ViewSwitch view={view} onChange={choose} />
              {view === "mine" ? (
                <ProgressRing data={data} band="teen" />
              ) : (
                <p className="text-hec-small text-hec-ink-soft">
                  <Bi k="class.tableBelow" viClassName="hidden" />
                </p>
              )}
            </div>
            {view === "mine" && data.levelReady && !data.levelError && (
              <Section title={<Bi k="journey.title" viClassName="hidden" />} size="md">
                <LevelJourney data={data} band="teen" />
              </Section>
            )}
            {view === "mine" && <JourneyLink />}
            {view === "mine" && (
              <WeekStrip
                week={data.weekActivity}
                bare
                ready={data.streakReady}
                failed={data.streakFailed}
                retrying={data.streakRetrying}
                onRetry={data.onRetryStreak}
              >
                <StreakLine data={data} />
              </WeekStrip>
            )}
          </>
        }
      />

      {view === "class" && (
        // The class boards exactly as before: one per enrolled class, this month by default, with their own period
        // picker and category tabs; the wallet of an economy class stays above its board. Full width, below the split.
        <section
          ref={tableRef}
          tabIndex={-1}
          aria-label={en("class.table")}
          className="grid scroll-mt-24 grid-cols-1 gap-4 outline-none md:grid-cols-2"
        >
          {classes.map((e: any) => (
            <div key={e.id} className="min-w-0 space-y-4">
              {e.classes.economy_mode && (
                <StudentWallet
                  studentId={data.studentId}
                  classId={e.classes.id}
                  className={e.classes.name}
                  totalPoints={data.classPoints(e.classes.id)}
                  pointsFailed={data.classPointsFailed}
                  economyMode={e.classes.economy_mode}
                  pointsToCashRate={e.classes.points_to_cash_rate || 50}
                />
              )}
              <StudentClassLeaderboard classId={e.classes.id} className={e.classes.name} currentStudentId={data.studentId} />
            </div>
          ))}
        </section>
      )}

      <LessonOverviewsCard studentId={data.studentId} />
    </>
  );
}
