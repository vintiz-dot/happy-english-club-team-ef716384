/**
 * LessonOverviewsCard — recent lessons pushed to the student.
 *
 * After each class transcript is analyzed, the student-safe slice is
 * published to `lesson_overviews` (summary, materials used with pages,
 * assigned homework). This card shows the student the latest lessons for
 * every class they're enrolled in — the transcript itself and other
 * students' analyses are never exposed.
 *
 * Project Aurelia (STU-LOOKING): a titled Section with a hairline list instead of a card of cards; each lesson is a
 * dated row that opens in place. States: a skeleton while loading, a small ErrorState with Retry when the read fails
 * (it used to vanish, which read as "no lessons"), nothing when there are no lessons (the home has its own words).
 * The queries are unchanged.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import dayjs from "dayjs";
import { ChevronDown, NotebookPen } from "lucide-react";
import { Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { LkText } from "@/components/student/looking/LkText";
import { pageRef } from "@/components/student/looking/pageRef";
import { useCopy } from "@/lib/copy/useCopy";
import { PageError } from "@/components/student/looking/PageError";

export function LessonOverviewsCard({ studentId }: { studentId: string }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { en } = useCopy();

  const { data: lessons = [], isLoading, isError, refetch, isFetching } = useQuery<any[]>({
    queryKey: ["lesson-overviews", studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      // STU-PAGES-R2 (ruling 3): both reads stop on their error (same tables, filters, columns).
      const { data: enrollments, error: enrollmentsError } = await (supabase as any)
        .from("enrollments")
        .select("class_id")
        .eq("student_id", studentId)
        .or(`end_date.is.null,end_date.gte.${today}`);
      if (enrollmentsError) throw enrollmentsError;
      const classIds = [...new Set((enrollments || []).map((e: any) => e.class_id))];
      if (!classIds.length) return [];

      const { data, error } = await (supabase as any)
        .from("lesson_overviews")
        .select("*, classes(name)")
        .in("class_id", classIds)
        .order("lesson_date", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data || [];
    },
  });

  const title = "Your recent lessons";
  const description = "What we covered, the materials we used, and your homework.";

  if (isLoading) {
    return (
      <Section title={title} description={description} as="h2" size="md">
        <SkeletonRows rows={3} figure={false} label={en("lk.loading")} />
      </Section>
    );
  }
  if (isError) {
    return (
      <Section title={title} as="h2" size="md">
        <PageError
          title={<LkText k="lk.loadFailed" />}
          body={<LkText k="lk.loadFailedBody" />}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      </Section>
    );
  }
  if (!lessons.length) return null;

  return (
    <Section title={title} description={description} as="h2" size="md">
      <ul className="divide-y divide-hec-line border-y border-hec-line">
        {lessons.map((l) => {
          const isOpen = expanded === l.id;
          const bodyId = `lesson-overview-${l.id}`;
          const materials: any[] = Array.isArray(l.materials) ? l.materials : [];
          return (
            <li key={l.id} className="min-w-0">
              <h3>
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : l.id)}
                  aria-expanded={isOpen}
                  aria-controls={bodyId}
                  className={cn("flex min-h-hec-target w-full items-start justify-between gap-3 rounded-hec-sm py-3 text-left", FOCUS)}
                >
                  <span className="block min-w-0 space-y-1">
                    <span className="block text-hec-caption font-medium tabular-nums text-hec-ink-soft">
                      {[l.lesson_date && dayjs(l.lesson_date).format("ddd D MMM YYYY"), l.classes?.name].filter(Boolean).join(" · ")}
                    </span>
                    <span className="block break-words text-hec-body font-semibold text-hec-ink">{l.title || "Lesson"}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {l.homework && <StatusBadge tone="neutral" icon={NotebookPen}>homework</StatusBadge>}
                    <ChevronDown className={cn("h-5 w-5 text-hec-ink-soft transition-transform duration-hec-tab ease-hec", isOpen && "rotate-180")} aria-hidden="true" />
                  </span>
                </button>
              </h3>

              {isOpen && (
                <div id={bodyId} className="space-y-3 pb-4">
                  {l.summary && <p className="max-w-prose break-words text-hec-small text-hec-ink">{l.summary}</p>}
                  {materials.length > 0 && (
                    <p className="break-words text-hec-caption text-hec-ink-soft">
                      <span className="font-medium">Used in class: </span>
                      {materials.map((m: any) => `${m.name}${pageRef(m.pages) ? ` · ${pageRef(m.pages)}` : ""}`).join(", ")}
                    </p>
                  )}
                  {l.homework && (
                    <p className="flex items-start gap-2 rounded-hec-md bg-hec-sunken px-3 py-2 text-hec-small text-hec-ink">
                      <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                      <span className="min-w-0 break-words">{l.homework}</span>
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
