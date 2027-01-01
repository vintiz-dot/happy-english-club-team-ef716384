/**
 * The home from Grade 7 up (docs/EXPERIENCE_DESIGN_BRIEF.md G5): a briefing, the adult product with their data in
 * it. UX audit (owner, 12 Dec 2026: "implement any fixes"): the home is three things, the next thing, the game the
 * teacher set for home and the child's own progress:
 *   greeting (Welcome: date, "Good evening, Anh", one status sentence: how much homework is open; Pip only if the
 *   child chose him)
 *   Split from lg:  MAIN  the next thing (with "All homework" when there is more), the teacher's game
 *                   ASIDE "My progress": the Living Ring and XP, then "My journey" and "Achievements"
 *   below the split: the class wallets (owner, 22 Nov 2026: the wallet stays on the home in every band; it used to sit
 *   above each class board, behind the "Class table" switch), then the full class leaderboard for each enrolled class
 *   (owner, 21 Dec 2026).
 * Phone order: greeting, next thing, the teacher's game, progress, the two links, wallets, leaderboards.
 * What left the home is on the Achievements tab (MeMore.tsx): the week strip and streak and the level journey. The
 * other open homework is on the homework page, the coming lessons in
 * My classes and the recent lessons in My lessons.
 * No emoji, no confetti: the reward is the Seal on the finish line and a line of text. Sun Class targets are
 * targets: nothing here promises a band. Tuition stays in the menu.
 */
import { Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameCard, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { HomeLeaderboards } from "@/components/student/home/HomeLeaderboards";
import { CARD } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/copy/useCopy";
import { HomeGreeting } from "./HomeGreeting";
import { ProgressRing } from "./ProgressPanel";
import { AchievementsLink, JourneyLink } from "./HomeSections";
import type { HomeData } from "./types";

export function TeenHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  // A game the teacher set for home (UX audit, 12 Dec 2026): its card follows the next thing; the quiet link that
  // opened an empty games page with nothing set went (More still has it).
  const games = useHomeGames(data.studentId);
  const waitingGames = games.filter((g) => !g.played).length;
  return (
    <>
      <HomeGreeting
        data={data}
        band="teen"
        waitingGames={waitingGames}
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} silent />}
      />

      <Split
        phoneOrder="main-first"
        asideLabel={en("class.mine")}
        main={
          <>
            <NextThing data={data} band="teen" gameWaiting={gameWaiting(games)} />
            <HomeGameCard lines={games} band="teen" />
          </>
        }
        aside={
          <>
            {/* The look of January 2027: a card beside the hero, as tall as it, so the two read as one row. */}
            <section aria-labelledby="home-progress-title" className={cn(CARD, "flex h-full flex-col justify-between gap-5")}>
              <h2 id="home-progress-title" className="font-display text-hec-h3 text-hec-ink">
                <Bi k="class.mine" viClassName="hidden" />
              </h2>
              <ProgressRing data={data} band="teen" />
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
                <JourneyLink />
                <AchievementsLink />
              </div>
            </section>
          </>
        }
      />

      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} pointsFailed={data.classPointsFailed} />
      <HomeLeaderboards band="teen" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
    </>
  );
}
