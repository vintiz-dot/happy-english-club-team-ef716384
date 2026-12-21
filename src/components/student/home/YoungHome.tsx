/**
 * The home of Grades 2 and 3 (docs/EXPERIENCE_DESIGN_BRIEF.md G3): the greeting with the level title as a ribbon
 * and the level ring filling in leaf; "the next thing" with Pip beside it; the week as a path of stops; a shelf of
 * badges (the earned ones and at most three outlined empty places); the week's stickers with the best run as a
 * quiet fact; and the class as a podium of three and "You: N points". No flame that goes out, no rank outside the
 * three. Money is behind Grown-ups.
 * Aurelia STU-HOME: the same forms inside the centred reading column (BandHome). The greeting moved above the next
 * thing, so homework is the first thing after it on a phone; the ribbon waits until the level is read (it showed
 * Level 1 while loading).
 * UX audit (owner, 12 Dec 2026: "implement any fixes"): the home is three things, the next thing, the teacher's game
 * and the child's stars (the level ribbon, the week's stickers and the class wallet), plus the full class leaderboard
 * for each enrolled class (owner, 21 Dec 2026). The week's path and the badge shelf are under Me > Achievements.
 */
import { useEffect, useState } from "react";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameCard, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { WeekStrip } from "@/components/student/home/WeekStrip";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { HomeLeaderboards } from "@/components/student/home/HomeLeaderboards";
import { InkRing } from "@/components/fx/InkRing";
import { SoundToggle } from "@/components/student/home/SoundToggle";
import { useCopy } from "@/lib/copy/useCopy";
import { levelTitleFor, levelTitleViFor } from "@/components/student/levelTitle";
import { HomeGreeting } from "./HomeGreeting";
import { DrawOncePerDay } from "./DrawOncePerDay";
import type { HomeData } from "./types";

/**
 * The level under the greeting: the number in the ring, the title on the ribbon (the one rule in levelTitle.ts; above
 * level 10 the ribbon says "Level N"), and "Level N" with the Vietnamese beneath it (round 3: it was English only).
 */
function LevelRibbon({ data }: { data: HomeData }) {
  const { en } = useCopy();
  if (!data.levelReady) return null;
  const title = levelTitleFor(data.level, "young");
  const titleVi = levelTitleViFor(data.level, "young");
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      {/* drawn on the day's first arrival only (round 5, R4 finding 7: it drew from 0 on every visit) */}
      <DrawOncePerDay scope={`young-ribbon:${data.studentId}`} userId={data.userId}>
        <InkRing value={data.progress} max={100} size={56} strokeWidth={5} label={en("level.label", { n: data.level })}>
          <span className="text-hec-body font-bold tabular-nums">{data.level}</span>
        </InkRing>
      </DrawOncePerDay>
      <div className="min-w-0 space-y-1">
        {title && (
          <p className="inline-block min-w-0 whitespace-normal break-words rounded-hec-sm border border-hec-brass/40 px-3 py-1 text-hec-small font-medium text-hec-brass">
            {title}
            {titleVi && (
              <span lang="vi" className="block text-hec-caption font-normal">
                {titleVi}
              </span>
            )}
          </p>
        )}
        <p className="text-hec-small font-medium tabular-nums text-hec-ink-soft">
          <Bi k="level.label" vars={{ n: data.level }} viClassName="text-hec-caption" />
        </p>
      </div>
    </div>
  );
}

/** Below 420 px (the narrow phone): Pip goes beside his line under the card, at 64 px (round 5, R4 finding 12). */
const NARROW_QUERY = "(max-width: 419px)";
function useNarrowPhone(): boolean {
  const [narrow, setNarrow] = useState<boolean>(() =>
    typeof window === "undefined" || !window.matchMedia ? false : window.matchMedia(NARROW_QUERY).matches,
  );
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export function YoungHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  // Pip's line lands in a slot of its own, so it can never squeeze the card beside him.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const narrow = useNarrowPhone();
  // A game the teacher set for home (UX audit, 12 Dec 2026): its card follows the next thing.
  const games = useHomeGames(data.studentId);
  const waiting = gameWaiting(games);
  const pip = (
    <MascotCompanion
      pendingHomework={data.homework.ready ? data.homework.todo : null}
      messageSlot={slot}
      size={narrow ? 64 : undefined}
    />
  );
  return (
    <>
      <HomeGreeting data={data} band="young" below={<LevelRibbon data={data} />} trailing={<SoundToggle />} />

      <section className="space-y-3">
        {narrow ? (
          <>
            {/* The narrowest phone: the next thing first (it stays on the first screen), then ONE row of Pip at 64 px
                and his line beside him, not Pip alone on a row of his own above it (round 5, R4 finding 12). */}
            <div className="w-full min-w-0">
              <NextThing data={data} band="young" gameWaiting={waiting} />
            </div>
            <div className="flex items-start gap-3">
              <div className="shrink-0">{pip}</div>
              <div ref={setSlot} className="min-w-0 flex-1" />
            </div>
          </>
        ) : (
          <>
            {/* From 420 px: Pip beside the card, his line in a row under the two. */}
            <div className="flex flex-row items-start gap-3">
              <div className="shrink-0">{pip}</div>
              <div className="w-full min-w-0 flex-1">
                <NextThing data={data} band="young" gameWaiting={waiting} />
              </div>
            </div>
            <div ref={setSlot} />
          </>
        )}
      </section>

      <HomeGameCard lines={games} band="young" />

      {/* The stars: the week's stickers (the level ribbon is in the greeting) and the class wallet. The badge shelf
          and the week's path are under Me > Achievements. */}
      <WeekStrip
        week={data.weekActivity}
        best={data.longestStreak}
        ready={data.streakReady}
        failed={data.streakFailed}
        retrying={data.streakRetrying}
        onRetry={data.onRetryStreak}
      />
      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} pointsFailed={data.classPointsFailed} />
      <HomeLeaderboards band="young" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
    </>
  );
}
