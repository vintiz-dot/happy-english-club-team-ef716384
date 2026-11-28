/**
 * The home of Grades 2 and 3 (docs/EXPERIENCE_DESIGN_BRIEF.md G3): the greeting with the level title as a ribbon
 * and the level ring filling in leaf; "the next thing" with Pip beside it; the week as a path of stops; a shelf of
 * badges (the earned ones and at most three outlined empty places); the week's stickers with the best run as a
 * quiet fact; and the class as a podium of three and "You: N points". No flame that goes out, no rank outside the
 * three. Money is behind Grown-ups.
 * Aurelia STU-HOME: the same forms inside the centred reading column (BandHome). The greeting moved above the next
 * thing, so homework is the first thing after it on a phone; the ribbon waits until the level is read (it showed
 * Level 1 while loading).
 */
import { useState } from "react";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { AchievementBadges } from "@/components/student/AchievementBadges";
import { NextThing } from "@/components/student/home/NextThing";
import { WeekPath } from "@/components/student/home/WeekPath";
import { WeekStrip } from "@/components/student/home/WeekStrip";
import { ClassBlocks } from "@/components/student/home/ClassBlocks";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { InkRing } from "@/components/fx/InkRing";
import { CARD } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import { HomeGreeting } from "./HomeGreeting";
import type { HomeData } from "./types";

function LevelRibbon({ data }: { data: HomeData }) {
  const { en } = useCopy();
  if (!data.levelReady) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <InkRing value={data.progress} max={100} size={56} strokeWidth={5} label={en("level.label", { n: data.level })}>
        <span className="text-hec-body font-bold tabular-nums">{data.level}</span>
      </InkRing>
      <p className="inline-block min-w-0 whitespace-normal break-words rounded-hec-sm border border-hec-brass/40 px-3 py-1 text-hec-small font-medium text-hec-brass">
        {data.levelTitle} · <Bi k="level.label" vars={{ n: data.level }} className="align-baseline" viClassName="hidden" />
      </p>
    </div>
  );
}

export function YoungHome({ data }: { data: HomeData }) {
  // Pip's line lands in a row under the two columns, so it can never squeeze the card beside him.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <HomeGreeting data={data} band="young" below={<LevelRibbon data={data} />} />

      <section className="space-y-3">
        {/* Beside the card from a wider phone; stacked on the narrowest, where the card would be too narrow to read. */}
        <div className="flex flex-col items-center gap-3 min-[420px]:flex-row min-[420px]:items-start">
          <div className="shrink-0">
            <MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} messageSlot={slot} />
          </div>
          <div className="w-full min-w-0 flex-1">
            <NextThing data={data} band="young" />
          </div>
        </div>
        <div ref={setSlot} />
      </section>

      <WeekPath data={data} />

      <section className={CARD}>
        <AchievementBadges
          totalXp={data.totalXp}
          homeworkCompleted={data.achievement.homeworkCompleted}
          perfectAttendanceWeeks={data.achievement.perfectWeeks}
          currentStreak={data.streak}
          longestStreak={data.longestStreak}
          classesAttended={data.achievement.classesAttended}
          featuredBadgeId={data.featuredBadgeId ?? undefined}
          onFeatureBadge={data.onFeatureBadge}
          lockedLimit={3}
        />
      </section>

      <WeekStrip week={data.weekActivity} best={data.longestStreak} />
      <ClassBlocks band="young" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} />
    </>
  );
}
