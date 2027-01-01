/**
 * The home of Grades 4 to 6 (docs/EXPERIENCE_DESIGN_BRIEF.md G4): children who want mastery and fair competition.
 * UX audit (owner, 12 Dec 2026: "implement any fixes"): the home is three things, so it answers "What do I do now?"
 * on one phone screen and a bit (it was about 3.7):
 *   greeting (Welcome, with Pip small and silent beside it, and one status sentence: how much homework is open)
 *   Split from lg:  MAIN  the next thing (with "All homework" when there is more), the game the teacher set for home
 *                   ASIDE "My progress": the Living Ring around the level and XP, then "My journey" and "Achievements"
 *   below the split, full width: the class wallets (owner, 22 Nov 2026: the wallet stays on the home in every band),
 *   then the full class leaderboard for each enrolled class (owner, 21 Dec 2026).
 * Phone order: greeting, next thing, the teacher's game, progress, the two links, wallets, leaderboards.
 * What left the home is under Me > Achievements (MeMore.tsx): the week strip and streak, the daily challenges and the
 * level journey. The other open homework is on the homework page and the coming
 * lessons in My classes, one tap away as before. Money is behind Grown-ups.
 */
import { Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameCard, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { HomeLeaderboards } from "@/components/student/home/HomeLeaderboards";
import { HomeGreeting } from "./HomeGreeting";
import { ProgressRing } from "./ProgressPanel";
import { AchievementsLink, JourneyLink } from "./HomeSections";
import { CARD } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/copy/useCopy";
import type { HomeData } from "./types";

export function JuniorHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  // A game the teacher set for home (UX audit, 12 Dec 2026): its card follows the next thing. The quiet "Speak & Play"
  // link that stood in the progress column went: with nothing set it opened an empty page (More still has it).
  const games = useHomeGames(data.studentId);
  const waitingGames = games.filter((g) => !g.played).length;
  return (
    <>
      <HomeGreeting
        data={data}
        band="junior"
        waitingGames={waitingGames}
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} streak={data.streakReady ? data.streak : undefined} silent />}
      />

      <Split
        phoneOrder="main-first"
        asideLabel={en("class.mine")}
        main={
          <>
            <NextThing data={data} band="junior" gameWaiting={gameWaiting(games)} />
            <HomeGameCard lines={games} band="junior" />
          </>
        }
        aside={
          <>
            {/* The look of January 2027: a card beside the hero, as tall as it, so the two read as one row. */}
            <section aria-labelledby="home-progress-title" className={cn(CARD, "flex h-full flex-col justify-between gap-5")}>
              <h2 id="home-progress-title" className="font-display text-hec-h3 text-hec-ink">
                <Bi k="class.mine" />
              </h2>
              <ProgressRing data={data} band="junior" />
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
                <JourneyLink />
                <AchievementsLink />
              </div>
            </section>
          </>
        }
      />

      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} pointsFailed={data.classPointsFailed} />
      <HomeLeaderboards band="junior" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
    </>
  );
}
