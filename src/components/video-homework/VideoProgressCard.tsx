/**
 * A child's speaking journey across their approved videos: how the grades
 * are moving, and the things that keep coming up (a knowledge gap is
 * something seen in two or more of the last five videos, not one slip).
 * Encouraging wording; no ranking against anyone else.
 * C4 STU (R6/R7): the dates are the app's own ("Sat 28 Nov", with the year when it is not this year), not "Nov 28".
 * C11 FAM (R14-FAMILY Minors 1, 2, 7): for a family login (forParent) every line a parent reads is in both languages:
 * the grade words ("Great job · Làm rất tốt"), the dates in the family's form ("Thu 3 Dec · T5 03/12"), "In 2 videos"
 * (was "came up 2×"); no emoji (DESIGN_SYSTEM s.16: emoji only in the child's own content; on the two-line title it
 * also sat beside the Vietnamese); a shaped skeleton while it loads and a failure with Try again. A child's own login:
 * as before.
 */
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ErrorState, SkeletonCard } from "@/components/aurelia";
import { videoDb } from "@/lib/video/recorder";
import { gradeForScore, summarizeProgress, type ProgressVideo } from "@/lib/videoHomework";
import { BiText } from "@/components/student/walls/BiText";
import { Emoji } from "@/components/student/walls/Emoji";
import { shortDate } from "@/components/student/homework/homeworkLook";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { dayEn, dayVi } from "@/components/family/familyDates";
import type { FamilyCopyKey } from "@/lib/copy/family";
import type { CopyEntry } from "@/lib/copy/student";

/** Calm and specific: what the scores did, never "better and better", no emoji. `family`: the parent's words (C10 FAM). */
const TREND: Record<"up" | "steady" | "down", { icon: typeof Minus; entry: CopyEntry; family: FamilyCopyKey; tone: string }> = {
  up: { icon: TrendingUp, entry: wallsCopy["videos.trend.up"], family: "childPage.videos.trendUp", tone: "text-hec-ink" },
  steady: { icon: Minus, entry: wallsCopy["videos.trend.steady"], family: "childPage.videos.trendSteady", tone: "text-hec-ink-soft" },
  down: { icon: TrendingDown, entry: wallsCopy["videos.trend.down"], family: "childPage.videos.trendDown", tone: "text-hec-ink-soft" },
};

/** The grade word as a sentence-case label; the stored value is unchanged. "Needs Help" is shown as practice, not a verdict. */
const GRADE_LABEL: Record<string, string> = {
  Superstar: "Superstar",
  Amazing: "Amazing",
  "Great Job": "Great job",
  "Good Try": "Good try",
  "Keep Trying": "Keep trying",
  "Needs Help": "More practice",
};

/** C11 FAM (R14 Minor 1): the same grade words for a parent, each with its Vietnamese (copy/family.ts). */
const GRADE_FAMILY: Record<string, FamilyCopyKey> = {
  Superstar: "childPage.videos.grade.Superstar",
  Amazing: "childPage.videos.grade.Amazing",
  "Great Job": "childPage.videos.grade.GreatJob",
  "Good Try": "childPage.videos.grade.GoodTry",
  "Keep Trying": "childPage.videos.grade.KeepTrying",
  "Needs Help": "childPage.videos.grade.NeedsHelp",
};

const TYPE_EMOJI: Record<string, string> = { grammar: "🧩", vocabulary: "📚", pronunciation: "🗣️", syntax: "🧱", other: "✏️" };

/**
 * `forParent` (C10 FAM, R13-FAMILY Minor 1): a family login reads the child's journey as the parent, in both
 * languages: "Speaking journey", "checked by a teacher", "The latest videos ...", never "My speaking journey" or "Your
 * latest videos". A child's own login: as before. C11 FAM (R14): the grades, dates and counts too, no emoji, and the
 * loading and failed states (see the top).
 */
export function VideoProgressCard({ studentId, forParent = false }: { studentId: string; forParent?: boolean }) {
  const { data, isError, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["video-progress", studentId],
    queryFn: async () => {
      const { data, error } = await videoDb.rpc("get_video_progress", { p_student: studentId });
      if (error) throw error;
      return (data?.videos ?? []) as ProgressVideo[];
    },
    enabled: !!studentId,
    retry: false,
  });
  // C11 FAM (R14 Minor 7): a parent sees a shaped skeleton while it loads (a child's page: as before, nothing)
  if (isLoading) return forParent ? <SkeletonCard lines={3} label={biText("childPage.videos.journeyLoading")} /> : null;
  const shell = "space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6";
  const journey = forParent ? <FamilyBi k="childPage.videos.journey" viClassName="font-sans" /> : <BiText entry={wallsCopy["videos.journey"]} />;
  // C11 FAM (R14 Minor 2): no emoji on the parent's heading
  const heading = (
    <h2 className="break-words font-display text-hec-h3 font-medium text-hec-ink">
      {forParent ? null : <Emoji>🎥 </Emoji>}
      {journey}
    </h2>
  );
  // C11 FAM (R14 Minor 7): a failed read is the failure, with Try again (the read's own refetch), never a calm sentence
  if (isError && forParent) {
    return (
      <section className={shell}>
        {heading}
        <ErrorState
          title={<FamilyBi k="childPage.videos.journeyError" viClassName="text-hec-caption" />}
          body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />}
          retryLabel={biText("home.retry")}
          retryingLabel={biText("home.retrying")}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </section>
    );
  }
  if (isError || !data || data.length === 0) {
    return (
      <section className={shell}>
        {heading}
        <p className="break-words text-hec-body text-hec-ink-soft">
          {forParent ? (
            // (a parent's failed read is drawn above, with Try again)
            <FamilyBi k="childPage.videos.journeyEmpty" />
          ) : (
            <BiText entry={isError ? wallsCopy["videos.journeyError"] : wallsCopy["videos.journeyEmpty"]} />
          )}
        </p>
      </section>
    );
  }

  const p = summarizeProgress(data);
  const trend = p.trend ? TREND[p.trend] : null;
  const practise = [...p.recurring.map((r) => ({ ...r, recurring: true })), ...p.recent.map((r) => ({ ...r, recurring: false, times: 1 }))].slice(0, 5);

  return (
    <section className={shell}>
      <div className="space-y-1">
        {heading}
        <p className="break-words text-hec-small text-hec-ink-soft">
          {forParent ? (
            <FamilyBi k={p.count === 1 ? "childPage.videos.checkedOne" : "childPage.videos.checkedMany"} vars={{ n: p.count }} viClassName="text-hec-caption" />
          ) : (
            <>{p.count} video{p.count === 1 ? "" : "s"} checked by your teacher</>
          )}
        </p>
      </div>
      <div className="space-y-4">
        {trend && (
          <p className={`flex items-center gap-2 text-hec-body font-medium ${trend.tone}`}>
            <trend.icon className="h-4 w-4 shrink-0" /> <span className="min-w-0 break-words">{forParent ? <FamilyBi k={trend.family} /> : <BiText entry={trend.entry} />}</span>
          </p>
        )}

        <div className="space-y-1.5">
          {p.scores.slice(-5).reverse().map((s) =>
            forParent ? (
              // C11 FAM (R14 Minor 1): the date in both forms and the grade in both languages; on a phone they go under
              // the title (two languages side by side would squeeze it), beside it from sm
              <div key={`${s.date}-${s.title}`} className="flex flex-col gap-1 text-hec-body text-hec-ink sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                <span className="min-w-0 break-words">{s.title}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:shrink-0 sm:justify-end">
                  <span className="text-hec-caption tabular-nums text-hec-ink-soft">
                    <span lang="vi">{dayVi(s.date)}</span>
                    <span className="text-hec-ink-faint"> · {dayEn(s.date)}</span>
                  </span>
                  <Badge variant="secondary">
                    {GRADE_FAMILY[gradeForScore(s.score)] ? (
                      <FamilyBi k={GRADE_FAMILY[gradeForScore(s.score)]} inline viClassName="text-hec-ink-soft" />
                    ) : (
                      gradeForScore(s.score)
                    )}
                  </Badge>
                </span>
              </div>
            ) : (
            <div key={`${s.date}-${s.title}`} className="flex items-start justify-between gap-2 text-hec-body text-hec-ink">
              <span className="min-w-0 break-words">{s.title}</span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-hec-caption tabular-nums text-hec-ink-soft">{shortDate(s.date)}</span>
                <Badge variant="secondary">{GRADE_LABEL[gradeForScore(s.score)] ?? gradeForScore(s.score)}</Badge>
              </span>
            </div>
            ),
          )}
        </div>

        {practise.length > 0 && (
          <div className="space-y-2 border-t border-hec-line pt-3">
            <p className="flex items-center gap-1.5 text-hec-small font-medium text-hec-ink-soft">
              <Target className="h-3.5 w-3.5" /> {forParent ? <FamilyBi k="childPage.videos.practise" inline /> : "Things to practise"}
            </p>
            {practise.map((g) => (
              <div key={g.topic} className="rounded-hec-md bg-hec-sunken p-3 text-hec-body text-hec-ink">
                <div className={forParent ? "flex flex-wrap items-center gap-1.5" : "flex items-center gap-1.5"}>
                  {forParent ? null : <Emoji>{TYPE_EMOJI[g.type] ?? "✏️"}</Emoji>}
                  <span className="min-w-0 break-words font-medium">{g.topic}</span>
                  {g.recurring && (
                    <Badge variant="outline" className="ml-auto shrink-0">
                      {forParent ? <FamilyBi k="childPage.videos.inVideos" vars={{ n: g.times }} inline viClassName="text-hec-ink-soft" /> : <>came up {g.times}×</>}
                    </Badge>
                  )}
                </div>
                {g.fix && g.example && g.fix !== g.topic && (
                  <p className="mt-0.5 text-hec-small text-hec-ink-soft">
                    “{g.example}” → <span className="text-hec-ink">“{g.fix}”</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
