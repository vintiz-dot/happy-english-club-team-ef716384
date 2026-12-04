/**
 * A child's speaking journey across their approved videos: how the grades
 * are moving, and the things that keep coming up (a knowledge gap is
 * something seen in two or more of the last five videos, not one slip).
 * Encouraging wording; no ranking against anyone else.
 * C4 STU (R6/R7): the dates are the app's own ("Sat 28 Nov", with the year when it is not this year), not "Nov 28".
 */
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { videoDb } from "@/lib/video/recorder";
import { gradeForScore, summarizeProgress, type ProgressVideo } from "@/lib/videoHomework";
import { BiText } from "@/components/student/walls/BiText";
import { Emoji } from "@/components/student/walls/Emoji";
import { shortDate } from "@/components/student/homework/homeworkLook";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { FamilyBi } from "@/components/family/FamilyBi";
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

const TYPE_EMOJI: Record<string, string> = { grammar: "🧩", vocabulary: "📚", pronunciation: "🗣️", syntax: "🧱", other: "✏️" };

/**
 * `forParent` (C10 FAM, R13-FAMILY Minor 1): a family login reads the child's journey as the parent, in both
 * languages: "Speaking journey", "checked by a teacher", "The latest videos ...", never "My speaking journey" or "Your
 * latest videos". A child's own login: as before.
 */
export function VideoProgressCard({ studentId, forParent = false }: { studentId: string; forParent?: boolean }) {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["video-progress", studentId],
    queryFn: async () => {
      const { data, error } = await videoDb.rpc("get_video_progress", { p_student: studentId });
      if (error) throw error;
      return (data?.videos ?? []) as ProgressVideo[];
    },
    enabled: !!studentId,
    retry: false,
  });
  if (isLoading) return null;
  const shell = "space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6";
  const journey = forParent ? <FamilyBi k="childPage.videos.journey" viClassName="font-sans" /> : <BiText entry={wallsCopy["videos.journey"]} />;
  if (isError || !data || data.length === 0) {
    return (
      <section className={shell}>
        <h2 className="break-words font-display text-hec-h3 font-medium text-hec-ink"><Emoji>🎥 </Emoji>{journey}</h2>
        <p className="break-words text-hec-body text-hec-ink-soft">
          {forParent ? (
            <FamilyBi k={isError ? "childPage.videos.journeyError" : "childPage.videos.journeyEmpty"} />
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
        <h2 className="break-words font-display text-hec-h3 font-medium text-hec-ink"><Emoji>🎥 </Emoji>{journey}</h2>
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
          {p.scores.slice(-5).reverse().map((s) => (
            <div key={`${s.date}-${s.title}`} className="flex items-start justify-between gap-2 text-hec-body text-hec-ink">
              <span className="min-w-0 break-words">{s.title}</span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-hec-caption tabular-nums text-hec-ink-soft">{shortDate(s.date)}</span>
                <Badge variant="secondary">{GRADE_LABEL[gradeForScore(s.score)] ?? gradeForScore(s.score)}</Badge>
              </span>
            </div>
          ))}
        </div>

        {practise.length > 0 && (
          <div className="space-y-2 border-t border-hec-line pt-3">
            <p className="flex items-center gap-1.5 text-hec-small font-medium text-hec-ink-soft">
              <Target className="h-3.5 w-3.5" /> {forParent ? <FamilyBi k="childPage.videos.practise" inline /> : "Things to practise"}
            </p>
            {practise.map((g) => (
              <div key={g.topic} className="rounded-hec-md bg-hec-sunken p-3 text-hec-body text-hec-ink">
                <div className="flex items-center gap-1.5">
                  <Emoji>{TYPE_EMOJI[g.type] ?? "✏️"}</Emoji>
                  <span className="min-w-0 break-words font-medium">{g.topic}</span>
                  {g.recurring && <Badge variant="outline" className="ml-auto shrink-0">came up {g.times}×</Badge>}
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
