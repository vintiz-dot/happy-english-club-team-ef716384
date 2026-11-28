/**
 * The home of Grades 4 to 6 (docs/EXPERIENCE_DESIGN_BRIEF.md G4): a quest board for children who want mastery and
 * fair competition. Aurelia STU-HOME composition:
 *   greeting (Welcome, with Pip small and silent beside it, and one status sentence)
 *   Split from lg:  MAIN  the next thing, the other open work (compact cards, at most four, link to all homework),
 *                         the daily challenges, then "Up next" lessons
 *                   ASIDE "My progress": the Living Ring around the level, XP, the distance to the next level, the
 *                         level journey, then the week strip with the streak in kind words
 *   below the split: the class (podium and neighbours) and the class wallets.
 * Phone order: greeting, next thing, other work, challenges, progress and journey, up next, week, class, wallets.
 * ("Up next" is drawn in the main column from lg and in the progress column below lg, so a phone meets it after
 * progress; only one of the two is ever displayed.)
 *
 * Not built here (no data on the page for them): the "one homework would do it" line (the XP value of a homework
 * is not on the page, so only the distance is stated), the streak freeze, custom quests. Money is behind Grown-ups.
 */
import { Section, Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { DailyChallengesCard } from "@/components/student/DailyChallengesCard";
import { NextThing } from "@/components/student/home/NextThing";
import { ClassBlocks } from "@/components/student/home/ClassBlocks";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { HomeGreeting } from "./HomeGreeting";
import { LevelJourney, ProgressRing } from "./ProgressPanel";
import { OtherWork, StreakLine, UpNext } from "./HomeSections";
import { WeekStrip } from "./WeekStrip";
import { useCopy } from "@/lib/copy/useCopy";
import type { HomeData } from "./types";

export function JuniorHome({ data }: { data: HomeData }) {
  const { en } = useCopy();
  return (
    <>
      <HomeGreeting
        data={data}
        band="junior"
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} streak={data.streak} silent />}
      />

      <Split
        phoneOrder="main-first"
        asideLabel={en("class.mine")}
        main={
          <>
            <NextThing data={data} band="junior" />
            <OtherWork data={data} />
            {data.challenges.length > 0 && <DailyChallengesCard challenges={data.challenges} />}
            <UpNext data={data} className="hidden lg:block" />
          </>
        }
        aside={
          <>
            <Section title={<Bi k="class.mine" />} size="md">
              <ProgressRing data={data} />
            </Section>
            {data.levelReady && !data.levelError && (
              <Section title={<Bi k="journey.title" />} size="md">
                <LevelJourney data={data} />
              </Section>
            )}
            <UpNext data={data} className="lg:hidden" />
            <WeekStrip week={data.weekActivity} bare>
              <StreakLine data={data} />
            </WeekStrip>
          </>
        }
      />

      <ClassBlocks band="junior" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} />
    </>
  );
}
