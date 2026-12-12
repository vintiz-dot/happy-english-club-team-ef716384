/**
 * What left the child's home (UX audit, owner, 12 Dec 2026: "implement any fixes"; the doc "What the HEC app needs
 * next"): the home is the next thing, the teacher's game and the child's stars, and the rest is here, on Me >
 * Achievements (the teen band's Achievements tab), under the badge shelf. Every part is the component the home drew,
 * with the same data (StudentDashboard's `home`), so nothing new is read and nothing a child could reach is lost
 * (brief E2: age decides form, never access).
 *   early   nothing: its home already was three doors (the next thing, the teacher's game, "My stars"), and the
 *           week's stickers and the class's stars belong to "My stars"; the band has no Me in its bar
 *   young   the week as a path (this week's lessons and homework) and the class podium with "You: N points"
 *   junior  the week strip with the streak, the daily challenges, the class (podium, neighbours) and the level journey
 *   teen    the week strip with the streak, the level journey and every class board (the old "Class table")
 * The class wallets stay on the home in every band (owner, 22 Nov 2026), so none is drawn here.
 */
import { Section } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { DailyChallengesCard } from "@/components/student/DailyChallengesCard";
import { StudentClassLeaderboard } from "@/components/student/StudentClassLeaderboard";
import { useAgeBand } from "@/hooks/useAgeBand";
import { ClassBlocks } from "./ClassBlocks";
import { StreakLine } from "./HomeSections";
import { LevelJourney } from "./ProgressPanel";
import { WeekPath } from "./WeekPath";
import { WeekStrip } from "./WeekStrip";
import type { HomeData } from "./types";

export function MeMore({ data }: { data: HomeData }) {
  const { band } = useAgeBand();
  if (band === "early") return null;
  if (band === "young") {
    return (
      <div className="space-y-6" data-me-more="young">
        <WeekPath data={data} />
        <ClassBlocks band="young" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      </div>
    );
  }
  const teen = band === "teen";
  const classes = data.enrolledClasses.filter((e: any) => e?.classes?.id);
  const week = (
    <WeekStrip
      week={data.weekActivity}
      ready={data.streakReady}
      failed={data.streakFailed}
      retrying={data.streakRetrying}
      onRetry={data.onRetryStreak}
    >
      <StreakLine data={data} />
    </WeekStrip>
  );
  const journey = data.levelReady && !data.levelError && (
    <Section title={<Bi k="journey.title" viClassName={teen ? "hidden" : undefined} />}>
      <LevelJourney data={data} band={band} />
    </Section>
  );
  if (teen) {
    return (
      <div className="space-y-6" data-me-more="teen">
        {week}
        {journey}
        {classes.length > 0 && (
          // every class board as the teen home's "Class table" drew them: this month by default, each with its own
          // period picker and category tabs
          <Section title={<Bi k="class.table" viClassName="hidden" />}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {classes.map((e: any) => (
                <StudentClassLeaderboard key={e.id} classId={e.classes.id} className={e.classes.name} currentStudentId={data.studentId} />
              ))}
            </div>
          </Section>
        )}
      </div>
    );
  }
  // junior: the week and what fills it first, then the class (what this band looks for), then the level's path, which
  // meets "Your profile card" below it
  return (
    <div className="space-y-6" data-me-more="junior">
      {week}
      {data.challenges.length > 0 && <DailyChallengesCard challenges={data.challenges} />}
      <ClassBlocks band="junior" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      {journey}
    </div>
  );
}
