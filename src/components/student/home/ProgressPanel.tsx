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
 * and the one after. Junior and younger: titled by getLevelTitle (to level 10) and numbered; teen: "Level N" only.
 * The XP to go is said once, under the ring. No invented milestones.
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
import type { AgeBand } from "@/lib/ageBand";
import type { HomeData } from "./types";

/**
 * The name of a level on the journey. Teens see the number only ("Level 4": a 14-year-old does not take "Quiz
 * Warrior" seriously, brief G5); the younger bands keep getLevelTitle's titles up to level 10, where the titles end
 * (getLevelTitle repeats "Supreme Scholar" above it and the server's levels are uncapped), then the number.
 */
function levelName(level: number, band: AgeBand, en: ReturnType<typeof useCopy>["en"]): string {
  if (band === "teen" || level > 10) return en("level.label", { n: level });
  return getLevelTitle(level);
}

export function ProgressRing({ data, band = "junior" }: { data: HomeData; band?: AgeBand }) {
  const { en } = useCopy();
  const teen = band === "teen";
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
    // "No points yet" only when the read SUCCEEDED and returned no level row; anything else (pending, paused
    // offline, refetching) is still the ring's shape. Never "Level 1" invented. (R1 finding 2, round 2)
    if (data.levelAnswered) return <EmptyState compact title={<Bi k="progress.none" />} body="" />;
    return <SkeletonCard figure lines={2} label={en("progress.loading")} />;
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
        {/* teen: the number is already in the ring, so no title line (no kid title); younger bands keep the title */}
        {!teen && (
          <p className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">
            {levelName(data.level, band, en)}
          </p>
        )}
        <p className="text-hec-body font-semibold tabular-nums text-hec-ink">
          <CountTo id={`home-xp-${data.studentId}`} kind="points" value={current} />
          <span className="font-normal text-hec-ink-soft"> / {next.toLocaleString()} XP</span>
        </p>
        {/* the one place the distance is printed (the journey no longer repeats it) */}
        <p className="text-hec-small tabular-nums text-hec-ink-soft">
          {teen ? (
            <>
              {en("level.label", { n: data.level + 1 })} · {en("journey.toGo", { n: toNext })}
            </>
          ) : (
            <Bi k="level.toNext" vars={{ n: toNext, level: data.level + 1 }} />
          )}
        </p>
      </div>
    </div>
  );
}

export function LevelJourney({ data, band = "junior" }: { data: HomeData; band?: AgeBand }) {
  const { en } = useCopy();
  if (!data.levelReady || data.levelError) return null;
  const level = data.level;
  // A step's caption is "Level N" only when its title is a word title; a number title needs no caption.
  // The distance to the next level is said once, under the ring (R1 finding 14), not again here.
  const step = (n: number, state: JourneyStep["state"]): JourneyStep => {
    const title = levelName(n, band, en);
    const numberOnly = band === "teen" || n > 10;
    return { id: `level-${n}`, title, caption: numberOnly ? undefined : en("level.label", { n }), state };
  };
  const steps: JourneyStep[] = [];
  if (level > 1) steps.push(step(level - 1, "done"));
  steps.push(step(level, "current"));
  steps.push(step(level + 1, "next"));
  steps.push(step(level + 2, "later"));
  return <JourneyPath id={`home-journey-${data.studentId}`} label={en("journey.title")} orientation="vertical" steps={steps} />;
}
