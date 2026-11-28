/**
 * The home of a child whose classes have ended (or who has none yet). Aurelia STU-HOME removed what the house rules
 * forbid (brief I2, I4): "We've missed you!", "Your classmates are earning XP without you!" (guilt), "N students are
 * learning right now" (it counted every active student, not anyone learning now: fake activity) and "Compete with
 * classmates for the top spot", and the emoji. The level and XP are the server's, as before.
 *
 * Round 2 (R1 finding 9 and 8):
 *   - greets by the GIVEN name (`givenName`: the last word of a Vietnamese full name), never the family name;
 *   - money: the payments tile goes to Grown-ups (`?tab=grownups`) for the three younger bands, as the menu does;
 *     teens may open Tuition;
 *   - the level and XP appear only from an answered points read: the ring's shape while reading, a short failure
 *     with Retry, nothing invented (no "Level 1", no "0 XP") when the read failed or is still out;
 *   - English with the Vietnamese beneath through `Bi`; the entrance follows the chosen motion level (Calm fades,
 *     Off and reduced motion are instant), not only the OS setting.
 */
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState, SkeletonCard } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { ClassCatalog } from "./ClassCatalog";
import { LevelProgressRing } from "./LevelProgressRing";
import { levelTitleFor } from "@/components/student/levelTitle";
import { givenName } from "@/lib/givenName";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { useStudentPointsSummary } from "@/hooks/useClassBoard";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useMotionLevel } from "@/components/fx/motion";
import { Link } from "react-router-dom";
import { BookOpen, Trophy, Zap, FileText, Wallet, Rocket, GraduationCap, type LucideIcon } from "lucide-react";

interface InactiveStudentLandingProps {
  student: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    status_message?: string | null;
  };
  isReturning: boolean;
  studentId: string;
}

export function InactiveStudentLanding({ student, isReturning, studentId }: InactiveStudentLandingProps) {
  const { en } = useCopy();
  const { band } = useAgeBand();
  const teen = band === "teen";
  const motionLevel = useMotionLevel();
  const enter =
    motionLevel === "full"
      ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const } }
      : motionLevel === "calm"
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.24 } }
        : { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } };

  // The server's level (student_points_summary), as on every other screen. Unchanged query.
  const { data: pointsSummary, isError: pointsError, isFetching: pointsFetching, refetch } = useStudentPointsSummary(
    studentId,
    !!isReturning,
  );
  const hero = !pointsError ? pointsSummary?.hero : undefined;
  const answered = pointsSummary !== undefined && !pointsError;
  const name = givenName(student.full_name) || student.full_name;
  // the one rule (levelTitle.ts): teens (and any level above 10) get "Level N" without a title
  const heroTitle = hero ? levelTitleFor(hero.level, band) : null;

  const tiles: { to: string; icon: LucideIcon; title: StudentCopyKey; body: StudentCopyKey }[] = [
    { to: "/student/assignments", icon: BookOpen, title: "inactive.tile.homework", body: "inactive.tile.homework.body" },
    // money behind Grown-ups for the three younger bands (owner's ruling); teens may open Tuition
    teen
      ? { to: "/tuition", icon: Wallet, title: "inactive.tile.money", body: "inactive.tile.money.body" }
      : { to: "/student/dashboard?tab=grownups", icon: Wallet, title: "inactive.tile.grownups", body: "inactive.tile.grownups.body" },
    { to: "/student/journal", icon: FileText, title: "inactive.tile.journal", body: "inactive.tile.journal.body" },
  ];

  const benefits: { icon: LucideIcon; title: StudentCopyKey; body: StudentCopyKey }[] = [
    { icon: Zap, title: "inactive.benefit.xp", body: "inactive.benefit.xp.body" },
    { icon: Trophy, title: "inactive.benefit.badges", body: "inactive.benefit.badges.body" },
    { icon: GraduationCap, title: "inactive.benefit.lessons", body: "inactive.benefit.lessons.body" },
  ];

  return (
    <motion.div className="mx-auto max-w-5xl space-y-8" {...enter}>
      <div className="relative overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1">
        <div className="relative p-6 md:p-12">
          {isReturning ? (
            <div className="flex flex-col items-center gap-8 lg:flex-row">
              {hero ? (
                <LevelProgressRing
                  avatarUrl={student.avatar_url}
                  name={student.full_name}
                  level={hero.level}
                  currentXp={hero.currentXp}
                  nextLevelXp={hero.nextLevelXp}
                  progress={hero.progress}
                  totalXp={pointsSummary?.all_time ?? 0}
                  size="lg"
                />
              ) : !answered && !pointsError ? (
                <SkeletonCard figure lines={1} label={en("progress.loading")} className="w-56 shrink-0" />
              ) : null}
              <div className="min-w-0 flex-1 space-y-3 text-center lg:text-left">
                <h1 className="font-display text-hec-display font-medium text-hec-ink">
                  <Bi k="inactive.welcomeBack" vars={{ name }} />
                </h1>
                {hero ? (
                  <p className="text-hec-body text-hec-ink-soft">
                    <Bi
                      k={heroTitle ? "inactive.kept" : "inactive.keptTeen"}
                      vars={{
                        title: heroTitle ?? "",
                        level: hero.level,
                        n: Number(pointsSummary?.all_time ?? 0).toLocaleString(),
                      }}
                    />
                  </p>
                ) : pointsError ? (
                  <ErrorState
                    title={<Bi k="progress.error" />}
                    onRetry={() => {
                      void refetch();
                    }}
                    retrying={pointsFetching}
                    retryLabel={en("next.retry")}
                    retryingLabel={en("next.retrying")}
                  />
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <h1 className="font-display text-hec-display font-medium text-hec-ink">
                <Bi k="inactive.welcome" vars={{ name }} />
              </h1>
              <p className="mx-auto max-w-lg text-hec-body text-hec-ink-soft">
                <Bi k="inactive.welcome.body" />
              </p>
            </div>
          )}
        </div>
      </div>

      {!isReturning && (
        <div className="grid gap-4 sm:grid-cols-3">
          {benefits.map((item) => (
            <Card key={item.title} className="h-full">
              <CardContent className="space-y-3 p-4 text-center sm:p-6">
                <item.icon className="mx-auto h-10 w-10 text-hec-ink-soft" aria-hidden />
                <h2 className="text-hec-h3 font-semibold text-hec-ink">
                  <Bi k={item.title} />
                </h2>
                <p className="text-hec-small text-hec-ink-soft">
                  <Bi k={item.body} />
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isReturning && (
        <div className="grid gap-4 sm:grid-cols-3">
          {tiles.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="block min-h-hec-target rounded-hec-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
            >
              <Card className="group h-full cursor-pointer transition-shadow duration-hec-1 ease-hec hover:shadow-hec-2">
                <CardContent className="flex items-center gap-4 p-4 sm:p-6">
                  <div className="shrink-0 rounded-hec-md bg-hec-sunken p-3">
                    <item.icon className="h-6 w-6 text-hec-ink" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-hec-h3 font-semibold text-hec-ink">
                      <Bi k={item.title} />
                    </h2>
                    <p className="text-hec-small text-hec-ink-soft">
                      <Bi k={item.body} />
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-hec-md bg-hec-sunken p-3">
            <Rocket className="h-6 w-6 text-hec-ink-soft" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-hec-h1 font-medium text-hec-ink">
              <Bi k={isReturning ? "inactive.choose" : "inactive.available"} />
            </h2>
            <p className="text-hec-small text-hec-ink-soft">
              <Bi k="inactive.request" />
            </p>
          </div>
        </div>
        <ClassCatalog studentId={studentId} />
      </div>
    </motion.div>
  );
}
