/**
 * The parts of the student home that need the child's age band. A page renders its <Layout> INSIDE itself, and the
 * band provider lives in that Layout, so anything that reads the band must be a child of the Layout: these are
 * those children. StudentDashboard builds the data and hands it over; nothing here queries.
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { Bi } from "@/components/student/band/Bi";
import { useMovingUp } from "@/components/student/band/useMovingUp";
import { EarlyHome } from "@/components/student/home/EarlyHome";
import { YoungHome } from "@/components/student/home/YoungHome";
import { JuniorHome } from "@/components/student/home/JuniorHome";
import { TeenHome } from "@/components/student/home/TeenHome";
import { MeLinks } from "@/components/student/home/MeLinks";
import { LevelGate } from "@/components/student/home/LevelGate";
import { BirthdayGate } from "@/components/student/home/BirthdayGate";
import { MonitorStatusCard } from "@/components/student/MonitorStatusCard";
import { GradeCelebration } from "@/components/student/GradeCelebration";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { Page } from "@/components/aurelia";
import { WeatherBackdrop } from "@/components/fx/WeatherAtmosphere";
import { useAgeBand } from "@/hooks/useAgeBand";
import { cn } from "@/lib/utils";
import type { HomeData } from "./types";

// The "new school year" moment loads only on the day it plays.
const MovingUpMoment = lazy(() => import("@/components/student/band/MovingUpMoment"));

/**
 * The shell's <main> already carries the page gutters (px-4) and the top padding, so the home's Page keeps only its
 * width and its rhythm. (A shell without gutters would want the Page's own back: see the STU-HOME status file.)
 */
export const HOME_PAGE_FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/** Page frames (per child and tab) whose entrance already played during this page load. */
const entered = new Set<string>();

/**
 * The Page entrance once per child and tab per page load (R1 finding 11): a tab's content unmounts when it is hidden,
 * so without this the fade-and-rise replayed on every tab return. Decided once per mount (a re-render never cuts the
 * entrance short); remembered after the first commit. Skeleton frames pass no entrance at all, so the first load
 * plays it once, on the real page, not twice.
 */
export function useEnterOnce(key: string): boolean {
  const [enter] = useState(() => !entered.has(key));
  useEffect(() => {
    entered.add(key);
  }, [key]);
  return enter;
}

/**
 * The home of the child's band, in its frame: the centred reading column for early and young, the workspace (with
 * the progress column beside the work from lg) for junior and teen. Then the class-monitor card (if they are one)
 * and the way into their profile.
 */
export function BandHome({
  data,
  monitorClassNames,
  sheetOpen = false,
}: {
  data: HomeData;
  monitorClassNames: string[];
  /** a sheet or dialog is open over the home (Edit profile): the grade moment waits until it has closed */
  sheetOpen?: boolean;
}) {
  const { band } = useAgeBand();
  const young = band === "early" || band === "young";
  const enter = useEnterOnce(`dashboard:${data.studentId}`);
  const homework = data.homework.all;
  return (
    <>
      <WeatherBackdrop surface="light" fixed placement="bottom" density="light" />
      {/* C3 STU (R6 N5): the grade moment reaches a child who works from Home, who never sees the homework list
          without a sheet over it. The same rule and the same "seen" record as on the homework page
          (celebration_seen_<child>), so a grade is celebrated once, on whichever page comes first; held while a sheet
          is open here; "See it" opens that homework from Home (its way back says "Back to Home"). Drawn beside the
          Page, as on the homework page, so its fixed layer is never placed by the Page's entrance transform. */}
      {data.homework.ready && homework.length > 0 && (
        <GradeCelebration
          studentId={data.studentId}
          assignments={homework}
          paused={sheetOpen}
          onOpenHomework={(homeworkId) => {
            const hw = homework.find((h) => h.id === homeworkId);
            if (hw) data.onOpenHomework(hw);
          }}
        />
      )}
    <Page variant={young ? "reading" : "workspace"} enter={enter} className={cn(HOME_PAGE_FIT, young && "space-y-6 lg:space-y-8")}>
      {/* Moments (brief I3): each asks momentGate first, so at most one plays per visit */}
      <LevelGate studentId={data.studentId} level={data.level} ready={!!data.levelReady} />
      <BirthdayGate firstName={data.firstName} />
      {/* the speaker button of the two youngest bands (brief J3) now sits at the end of their greeting row, not on a
          row of its own above it (round 2: it pushed the early hero under the fold) */}
      {band === "early" ? (
        <EarlyHome data={data} />
      ) : band === "young" ? (
        <YoungHome data={data} />
      ) : band === "junior" ? (
        <JuniorHome data={data} />
      ) : (
        <TeenHome data={data} />
      )}
      {data.isMonitor && <MonitorStatusCard classNames={monitorClassNames} />}
      <div className="border-t border-hec-line pt-4">
        <button type="button" onClick={data.onEditProfile} className={cn(BUTTON_QUIET, "px-3 text-hec-small text-hec-ink-soft hover:text-hec-ink")}>
          <Bi k="profile.edit" />
        </button>
      </div>
    </Page>
    </>
  );
}

/** Plays the once-per-school-year page turn when this child has moved up a band. */
export function MovingUpGate() {
  const { due, done } = useMovingUp();
  if (!due) return null;
  return (
    <Suspense fallback={null}>
      <MovingUpMoment onDone={done} />
    </Suspense>
  );
}

/** Badges, reports and the schedule are pages under "Me" for the three younger bands. */
export function MeLinksGate({ tab }: { tab: string }) {
  const { band } = useAgeBand();
  if (band === "teen" || !(tab === "achievements" || tab === "reports" || tab === "schedule")) return null;
  return <MeLinks active={tab} />;
}
