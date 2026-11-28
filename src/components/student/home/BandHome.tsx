/**
 * The parts of the student home that need the child's age band. A page renders its <Layout> INSIDE itself, and the
 * band provider lives in that Layout, so anything that reads the band must be a child of the Layout: these are
 * those children. StudentDashboard builds the data and hands it over; nothing here queries.
 */
import { Suspense, lazy } from "react";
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
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { Page } from "@/components/aurelia";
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

/**
 * The home of the child's band, in its frame: the centred reading column for early and young, the workspace (with
 * the progress column beside the work from lg) for junior and teen. Then the class-monitor card (if they are one)
 * and the way into their profile.
 */
export function BandHome({ data, monitorClassNames }: { data: HomeData; monitorClassNames: string[] }) {
  const { band } = useAgeBand();
  const young = band === "early" || band === "young";
  return (
    <Page variant={young ? "reading" : "workspace"} className={cn(HOME_PAGE_FIT, young && "space-y-6 lg:space-y-8")}>
      {/* Moments (brief I3): each asks momentGate first, so at most one plays per visit */}
      <LevelGate studentId={data.studentId} level={data.level} ready={!!data.levelReady} title={data.levelTitle} />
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
