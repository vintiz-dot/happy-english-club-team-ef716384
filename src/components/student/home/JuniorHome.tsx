/**
 * The home of Grades 4 to 6 (docs/EXPERIENCE_DESIGN_BRIEF.md G4): a quest board for children who want mastery and
 * fair competition. Aurelia STU-HOME composition:
 *   greeting (Welcome, with Pip small and silent beside it, and one status sentence)
 *   Split from lg:  MAIN  the next thing, the other open work (compact cards two-up, at most four, link to all
 *                         homework), then "Up next" and the daily challenges side by side (both short)
 *                   ASIDE "My progress": the Living Ring around the level, XP, the distance to the next level, the
 *                         level journey, then the week strip with the streak in kind words
 *   below the split, full width: the class (podium and neighbours) and the class wallets.
 * Phone order: greeting, next thing, other work, up next, challenges, progress and journey, week, class, wallets.
 * "Up next" is rendered ONCE, in the main column (round 2: it used to be drawn twice and hidden with CSS, and on a
 * phone it was announced inside the "My progress" landmark).
 *
 * Not built here (no data on the page for them): the "one homework would do it" line (the XP value of a homework
 * is not on the page, so only the distance is stated), the streak freeze, custom quests. Money is behind Grown-ups.
 */
import { Section, Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { DailyChallengesCard } from "@/components/student/DailyChallengesCard";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameCard, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { ClassBlocks } from "@/components/student/home/ClassBlocks";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { HomeGreeting } from "./HomeGreeting";
import { LevelJourney, ProgressRing } from "./ProgressPanel";
import { JourneyLink, OtherWork, StreakLine, UpNext } from "./HomeSections";
import { WeekStrip } from "./WeekStrip";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";
import type { HomeData } from "./types";

export function JuniorHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  const hasChallenges = data.challenges.length > 0;
  const both = hasChallenges && data.sessions.length > 0;
  // A game the teacher set for home (UX audit, 12 Dec 2026): its card follows the next thing. The quiet "Speak & Play"
  // link that stood in the progress column went: with nothing set it opened an empty page (More still has it).
  const games = useHomeGames(data.studentId);
  return (
    <>
      <HomeGreeting
        data={data}
        band="junior"
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} streak={data.streakReady ? data.streak : undefined} silent />}
      />

      <Split
        phoneOrder="main-first"
        asideLabel={en("class.mine")}
        main={
          <>
            <NextThing data={data} band="junior" gameWaiting={gameWaiting(games)} />
            <HomeGameCard lines={games} band="junior" />
            <OtherWork data={data} />
            {/* Up next and the challenges side by side from lg (two short blocks, not two more full-width cards);
                stacked on a phone. Up next is rendered once. self-start: neither stretches to the other's height. */}
            <div className={cn("grid min-w-0 grid-cols-1 items-start gap-8", both && "lg:grid-cols-2")}>
              <UpNext data={data} />
              {hasChallenges && <DailyChallengesCard challenges={data.challenges} bare />}
            </div>
          </>
        }
        aside={
          <>
            <Section title={<Bi k="class.mine" />} size="md">
              <ProgressRing data={data} band="junior" />
            </Section>
            {data.levelReady && !data.levelError && (
              <Section title={<Bi k="journey.title" />} size="md">
                <LevelJourney data={data} band="junior" />
              </Section>
            )}
            <JourneyLink />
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
          </>
        }
      />

      <ClassBlocks band="junior" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} pointsFailed={data.classPointsFailed} />
    </>
  );
}
