/**
 * "My progress" for the junior and teen homes (Aurelia STU-HOME, "The Living Progress Ring" and "The Learning
 * Journey").
 *
 * The ring stands for the XP inside the current level, around the level number; under it the level title, the XP as
 * "<current> / <next> XP" (CountTo, moving only from the figure this page showed before, per student) and the
 * distance to the next level as the page already computed it. Every figure is the points summary's
 * (student_points_summary): nothing is computed here but the difference the page always showed.
 *
 * The journey is the level ladder the page really knows: the previous level (done), this one (current), the next
 * (with the XP to go) and the one after, each titled by getLevelTitle and numbered. No invented milestones.
 * The ring and the line draw once to their real values (LivingRing / JourneyPath remember per id for the page
 * load); the ring is never brass, because a level in progress is not complete.
 *
 * States: loading = a skeleton shaped like the ring and its lines (the level is a placeholder until it is read);
 * failed = ErrorState with the query's own retry; ready.
 */
import { CountTo, JourneyPath, LivingRing, type JourneyStep } from "@/components/fx";
import { EmptyState, ErrorState, SkeletonCard } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { getLevelTitle } from "@/lib/levelUtils";
import { useCopy } from "@/lib/copy/useCopy";
import type { HomeData } from "./types";

export function ProgressRing({ data }: { data: HomeData }) {
  const { en } = useCopy();
  if (data.levelError) {
    return (
      <ErrorState
        title={<Bi k="progress.error" />}
        onRetry={data.onRetryLevel}
        retrying={!!data.levelRetrying}
        retryLabel={en("next.retry")}
        retryingLabel={en("next.retrying")}
      />
    );
  }
  if (!data.levelReady) {
    // still reading: the ring's shape; read but no level row for this child yet: say so, never "Level 1" invented
    if (data.levelLoading || data.levelRetrying) return <SkeletonCard figure lines={2} label={en("progress.loading")} />;
    return <EmptyState compact title={<Bi k="progress.none" />} body="" />;
  }
  const current = Math.max(0, Math.round(data.currentXp));
  const next = Math.max(0, Math.round(data.nextLevelXp));
  const toNext = Math.max(0, Math.round(data.nextLevelXp - data.currentXp));
  const levelWord = en("level.label", { n: "" }).trim();
  return (
    <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left lg:flex-col lg:text-center">
      <LivingRing
        id={`home-level-${data.studentId}`}
        value={current}
        max={next}
        size={144}
        label={en("progress.ring", { level: data.level, current, next })}
      >
        <span className="flex flex-col items-center leading-tight">
          <span className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{levelWord}</span>
          <span className="text-hec-figure font-semibold text-hec-ink">{data.level}</span>
        </span>
      </LivingRing>
      <div className="min-w-0 space-y-1">
        <p className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">{data.levelTitle}</p>
        <p className="text-hec-body font-semibold tabular-nums text-hec-ink">
          <CountTo id={`home-xp-${data.studentId}`} kind="points" value={current} />
          <span className="font-normal text-hec-ink-soft"> / {next.toLocaleString()} XP</span>
        </p>
        <p className="text-hec-small tabular-nums text-hec-ink-soft">
          <Bi k="level.toNext" vars={{ n: toNext, level: data.level + 1 }} />
        </p>
      </div>
    </div>
  );
}

export function LevelJourney({ data }: { data: HomeData }) {
  const { en } = useCopy();
  if (!data.levelReady || data.levelError) return null;
  const level = data.level;
  const toNext = Math.max(0, Math.round(data.nextLevelXp - data.currentXp));
  const steps: JourneyStep[] = [];
  if (level > 1) {
    steps.push({ id: `level-${level - 1}`, title: getLevelTitle(level - 1), caption: en("level.label", { n: level - 1 }), state: "done" });
  }
  steps.push({ id: `level-${level}`, title: getLevelTitle(level), caption: en("level.label", { n: level }), state: "current" });
  steps.push({
    id: `level-${level + 1}`,
    title: getLevelTitle(level + 1),
    caption: `${en("level.label", { n: level + 1 })} · ${en("journey.toGo", { n: toNext })}`,
    state: "next",
  });
  steps.push({ id: `level-${level + 2}`, title: getLevelTitle(level + 2), caption: en("level.label", { n: level + 2 }), state: "later" });
  return <JourneyPath id={`home-journey-${data.studentId}`} label={en("journey.title")} orientation="vertical" steps={steps} />;
}
