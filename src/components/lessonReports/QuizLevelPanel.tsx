import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Section, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { QuizLevel } from "@/lib/lessonReportApproval";
import { cn } from "@/lib/utils";

const db = supabase as any;

/** The teacher's word on a quiz after marking it (20261210230000_quiz_level.sql). */
export type QuizFeel = -1 | 0 | 1;
export interface QuizFeelState { report_id: string | null; lesson_date?: string; questions?: number; feel?: QuizFeel | null }

export const FEELS: { value: QuizFeel; label: string; note: string }[] = [
  { value: 1, label: "Too easy", note: "The next quiz will be one step harder." },
  { value: 0, label: "About right", note: "The next quiz stays at this level." },
  { value: -1, label: "Too hard", note: "The next quiz will be one step easier." },
];

const KIND_WORDS: Record<string, string> = {
  gap: "fill the gap", choice: "choose one", order: "put in order", fix: "find the mistake",
  transform: "rewrite", combine: "join", write: "paragraph",
  listen: "listen and choose", match: "match", trace: "trace", copy: "copy", say: "say",
};
/** "3 listen and choose, 1 match, 1 trace, 1 say": a quiz for children who cannot read or write yet. */
const floorWords = (f: NonNullable<QuizLevel["made"]["floor"]>) =>
  (["listen", "match", "trace", "copy", "say"] as const).filter((k) => f[k] > 0).map((k) => `${f[k]} ${KIND_WORDS[k]}`).join(", ");

const dayLabel = (iso?: string) => {
  if (!iso) return "the last lesson";
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
};

/**
 * Staff only, above the review quiz (owner, 10 Dec 2026: the quizzes were too easy). Two things:
 *  - how hard this draft's quiz is and why (the class's book and ages, then how its last quizzes went), and what
 *    the app left out because it gave the answer away or did not fit the level;
 *  - the teacher's word on the quiz this lesson STARTED with (the paper recall check from the lesson before),
 *    which moves the class's next quiz up or down a step.
 */
export default function QuizLevelPanel({ sessionId, level, canEdit }: { sessionId: string; level: QuizLevel | null; canEdit: boolean }) {
  const qc = useQueryClient();
  const feel = useQuery({
    queryKey: ["lesson-quiz-feel", sessionId],
    enabled: !!sessionId,
    staleTime: 60_000,
    queryFn: async (): Promise<QuizFeelState | null> => {
      const { data, error } = await db.rpc("lesson_quiz_feel", { p_session: sessionId });
      // Before the migration, or for someone who may not see it: no row, nothing shown.
      if (error) return null;
      return data as QuizFeelState;
    },
  });
  const save = useMutation({
    mutationFn: async (value: QuizFeel | null) => {
      const { data, error } = await db.rpc("lesson_quiz_feel_set", { p_session: sessionId, p_feel: value });
      if (error) throw error;
      return data as QuizFeelState;
    },
    onSuccess: (data) => {
      qc.setQueryData(["lesson-quiz-feel", sessionId], data);
      const chosen = FEELS.find((f) => f.value === data?.feel);
      toast.success(chosen ? `Saved: ${chosen.label.toLowerCase()}. ${chosen.note}` : "Taken back.");
    },
    onError: () => toast.error("That could not be saved. Try again."),
  });

  const asked = feel.data?.report_id ? feel.data : null;
  if (!level && !asked) return null;
  const made = level?.made;
  return (
    <Section title="How hard the quiz is" as="h2" size="md"
      action={<StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>}>
      <div className="space-y-4 text-hec-small text-hec-ink">
        {level && (
          <div className="space-y-2">
            <p>
              <span className="font-semibold">Level {level.level} of 8</span>: {level.band}.
              {made && made.questions > 0 && (made.floor
                ? <> {made.questions} questions: {floorWords(made.floor)}. Nothing is written from memory.</>
                : <> {made.questions} questions: {made.bridge ? `${made.bridge.listen} listen to a sentence, ${made.bridge.say} say at home, ` : ""}{made.warm} from memory, {made.fix} find the mistake, {made.stretch} stretch{made.write ? (made.bridge ? ", 1 creative write" : ", 1 paragraph") : ""}.</>
              )}
            </p>
            {level.why.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-hec-ink-soft">
                {level.why.map((w, i) => <li key={i}>{w.charAt(0).toUpperCase() + w.slice(1)}.</li>)}
              </ul>
            )}
            {level.left_out.length > 0 && (
              <details className="rounded-hec-sm bg-hec-sunken px-3 py-2">
                <summary className="cursor-pointer font-medium">
                  The app left out {level.left_out.length} {level.left_out.length === 1 ? "question" : "questions"} that gave the answer away or did not fit the level
                </summary>
                <ul className="mt-2 space-y-1 text-hec-ink-soft">
                  {level.left_out.map((x, i) => (
                    <li key={i}>
                      <span className="text-hec-ink">{KIND_WORDS[x.kind] ?? x.kind}</span>
                      {x.prompt ? <>: &ldquo;{x.prompt}&rdquo;</> : null}. {x.why.charAt(0).toUpperCase() + x.why.slice(1)}.
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
        {asked && (
          <div className="space-y-2" role="group" aria-label="How the recall check went">
            <p>
              This lesson started with the recall check from {dayLabel(asked.lesson_date)}
              {asked.questions ? ` (${asked.questions} questions)` : ""}. After marking it together, how was it for the class?
            </p>
            <div className="flex flex-wrap gap-2">
              {FEELS.map((f) => {
                const on = asked.feel === f.value;
                return (
                  <Button key={f.value} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on}
                    disabled={!canEdit || save.isPending}
                    className={cn("min-h-hec-target")}
                    onClick={() => save.mutate(on ? null : f.value)}>
                    {f.label}
                  </Button>
                );
              })}
            </div>
            <p className="text-hec-caption text-hec-ink-soft">
              {asked.feel === null || asked.feel === undefined
                ? "The class's next quiz moves up or down a step from this, and from the children's own scores online."
                : FEELS.find((f) => f.value === asked.feel)?.note}
            </p>
          </div>
        )}
      </div>
    </Section>
  );
}
