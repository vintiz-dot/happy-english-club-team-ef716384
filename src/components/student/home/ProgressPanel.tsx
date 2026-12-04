/**
 * "My progress" for the junior and teen homes (Aurelia STU-HOME, "The Living Progress Ring" and "The Learning
 * Journey").
 *
 * Round 3 (R2 finding 2 and the lead's hierarchy note): the ring and the journey say different things, each once.
 *   The ring carries the NUMBER: the level inside it and this level's XP under it ("120 / 500 XP", CountTo moving
 *   only from the figure this page showed before, per student). No title line and no distance under it any more.
 *   The journey carries the WAY: the previous level (done, ticked), this one (the brass node, its name in the strong
 *   weight and "You are here"), the next (its node marked with the LEVEL NUMBER, not its place in the list, and the
 *   goal "N XP to go" in ink, the one place the distance is printed) and the one after.
 * So the current level's number appears once in the ring and at most once more in the journey (teen "Level 5"),
 * never three times. Names follow the one rule in `levelTitle.ts`: teen "Level N"; the younger bands the title
 * (to level 10), with "Level N" beside a done step whose node holds a tick instead of the number.
 * Every figure is the points summary's (student_points_summary): nothing is computed here but the difference the
 * page always showed. The ring and the line draw once to their real values (LivingRing / JourneyPath remember per id
 * for the page load); the ring is never brass, because a level in progress is not complete.
 * C11 STU (R14 2.1, carried since R5: "the teen ring per page load"): the ring and the journey's line draw on the day's
 * FIRST arrival only, per signed-in person and child, as the young ribbon's ring does (DrawOncePerDay, the fx kit's
 * first-arrival record); every later visit that day, a reload included, shows them drawn. A ring that grows while the
 * page is open still moves.
 *
 * States: loading = a skeleton shaped like the ring and its lines; failed = ErrorState with the query's own retry;
 * answered with no level row = "after your first points"; ready.
 */
import { CountTo, JourneyPath, LivingRing, type JourneyStep } from "@/components/fx";
import { EmptyState, SkeletonCard } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { levelNameFor, levelTitleFor } from "@/components/student/levelTitle";
import { useCopy } from "@/lib/copy/useCopy";
import type { AgeBand } from "@/lib/ageBand";
import type { HomeData } from "./types";
import { PageError } from "@/components/student/looking/PageError";
import { DrawOncePerDay } from "./DrawOncePerDay";

export function ProgressRing({ data, band = "junior" }: { data: HomeData; band?: AgeBand }) {
  const { en } = useCopy();
  if (data.levelError) {
    return (
      <PageError
        title={<Bi k="progress.error" />}
        body={<Bi k="progress.errorBody" />}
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
    // shaped like the ring beside its one line (round 3: the skeleton matches what replaces it)
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 sm:flex-row lg:flex-col">
        <span className="sr-only">{en("progress.loading")}</span>
        <span aria-hidden className="hec-skeleton block h-36 w-36 shrink-0 rounded-full bg-hec-sunken" />
        <span aria-hidden className="hec-skeleton block h-5 w-28 rounded-hec-sm bg-hec-sunken" />
      </div>
    );
  }
  void band;
  const current = Math.max(0, Math.round(data.currentXp));
  const next = Math.max(0, Math.round(data.nextLevelXp));
  const levelWord = en("level.label", { n: "" }).trim();
  return (
    <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-5 sm:text-left lg:flex-col lg:gap-3 lg:text-center">
      <DrawOncePerDay scope={`home-ring:${data.studentId}`} userId={data.userId}>
        <LivingRing
          id={`home-level-${data.studentId}`}
          value={current}
          max={next}
          size={144}
          label={en("progress.ring", { level: data.level, current, next })}
        >
          <span className="flex flex-col items-center leading-tight">
            <span className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{levelWord}</span>
            <span className="text-hec-figure font-semibold tabular-nums text-hec-ink">{data.level}</span>
          </span>
        </LivingRing>
      </DrawOncePerDay>
      {/* the XP inside this level; the distance to the next is the journey's goal line, said there once */}
      <p className="text-hec-body font-semibold tabular-nums text-hec-ink">
        <CountTo id={`home-xp-${data.studentId}`} kind="points" value={current} />
        <span className="font-normal text-hec-ink-soft"> / {next.toLocaleString()} XP</span>
      </p>
    </div>
  );
}

export function LevelJourney({ data, band = "junior" }: { data: HomeData; band?: AgeBand }) {
  const { en } = useCopy();
  if (!data.levelReady || data.levelError) return null;
  const level = data.level;
  const toNext = Math.max(0, Math.round(data.nextLevelXp - data.currentXp));
  const label = (n: number) => en("level.label", { n });

  // Round 4 (R3 finding 7, design item b): the node already says the level number of a next / later step, so a teen's
  // row says what the step MEANS ("Next level", "After that") instead of "5  Level 5". The younger bands' rows say the
  // title beside the number ("5  Scholar Knight"), which is not a repeat.
  // Round 5 (R4 finding 10): decided PER STEP. A junior at level 9 has a titled next step (10) and an untitled later
  // one (11), which read "11  Level 11" when the choice was made from level+1 for both.
  const step = (n: number, state: JourneyStep["state"]): JourneyStep => {
    const name = levelNameFor(n, band, label);
    const titled = levelTitleFor(n, band) !== null;
    const plainNumbers = !titled;
    if (state === "current") {
      return {
        id: `level-${n}`,
        state,
        // where the child stands: the strong weight and the body size, beside the brass node
        title: <span className="text-hec-body font-semibold text-hec-ink">{name}</span>,
        caption: <Bi k="journey.here" viClassName="text-hec-caption" />,
      };
    }
    if (state === "next") {
      return {
        id: `level-${n}`,
        state,
        marker: n,
        title: plainNumbers ? <Bi k="journey.nextLevel" viClassName="text-hec-caption font-normal" /> : name,
        // THE GOAL, the emotional centre of the path: the distance in the display serif, the one place it is printed
        caption: (
          <span className="mt-1 block font-display text-hec-h2 font-medium tabular-nums leading-tight text-hec-ink [[data-hec-scale=young]_&]:font-bold">
            <Bi k="journey.toGo" vars={{ n: toNext.toLocaleString() }} viClassName="font-sans text-hec-small font-normal" />
          </span>
        ),
      };
    }
    if (state === "done") {
      // the node holds a tick, so a titled step names its number beneath
      return { id: `level-${n}`, state, title: name, caption: titled ? label(n) : undefined };
    }
    return {
      id: `level-${n}`,
      state,
      marker: n,
      title: plainNumbers ? <Bi k="journey.after" viClassName="text-hec-caption font-normal" /> : name,
    };
  };

  const steps: JourneyStep[] = [];
  if (level > 1) steps.push(step(level - 1, "done"));
  steps.push(step(level, "current"));
  steps.push(step(level + 1, "next"));
  steps.push(step(level + 2, "later"));
  return (
    <DrawOncePerDay scope={`home-journey:${data.studentId}`} userId={data.userId}>
      <JourneyPath
        id={`home-journey-${data.studentId}`}
        label={en("journey.title")}
        orientation="vertical"
        steps={steps}
        stateWords={{
          done: en("journey.stateDone"),
          current: en("journey.here"),
          next: en("journey.stateNext"),
          later: en("journey.stateLater"),
        }}
      />
    </DrawOncePerDay>
  );
}
