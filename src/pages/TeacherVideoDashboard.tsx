/**
 * Video homework progress: every student's videos with the AI draft score
 * and the teacher's final grade, plus the drafts waiting for review.
 * Row policies keep it to classes the viewer teaches (admins see all).
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link2, Loader2 } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { videoDb } from "@/lib/video/recorder";
import { VideoReviewQueue, VideoReviewDialog } from "@/components/video-homework/VideoReviewQueue";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Page,
  PageHeader,
  Section,
  SkeletonRows,
  StatusBadge,
  FOCUS,
  NAME,
} from "@/components/aurelia";

interface Row {
  id: string; status: string; submitted_at: string; student_id: string;
  students: { full_name: string } | null; homeworks: { title: string } | null; classes: { name: string } | null;
  video_analyses: { overall_score: number | null; final_score: number | null; final_grade: string | null } | { overall_score: number | null; final_score: number | null; final_grade: string | null }[] | null;
}

const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);

function rowState(status: string): { tone: "success" | "warn" | "danger" | "neutral"; word: string } {
  if (status === "approved") return { tone: "success", word: "Approved" };
  if (status === "ready_for_review") return { tone: "warn", word: "AI draft to check" };
  if (status === "failed") return { tone: "danger", word: "Needs you" };
  if (status === "processing" || status === "uploaded") return { tone: "neutral", word: "AI drafting" };
  if (status === "returned") return { tone: "neutral", word: "Sent back" };
  return { tone: "neutral", word: status.replace(/_/g, " ") };
}

export default function TeacherVideoDashboard() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);

  const { data = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["video-dashboard"],
    queryFn: async () => {
      const { data, error } = await videoDb
        .from("video_submissions")
        .select("id, status, submitted_at, student_id, students(full_name), homeworks(title), classes(name), video_analyses(overall_score, final_score, final_grade)")
        .order("submitted_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const allStudents = useMemo(() => {
    const map = new Map<string, { id: string; name: string; className: string; rows: Row[] }>();
    for (const r of data) {
      const s = map.get(r.student_id) ?? { id: r.student_id, name: r.students?.full_name ?? "—", className: r.classes?.name ?? "", rows: [] };
      s.rows.push(r);
      map.set(r.student_id, s);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const students = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStudents.filter((s) => !q || s.name.toLowerCase().includes(q) || s.className.toLowerCase().includes(q));
  }, [allStudents, search]);

  const shareLink = async (studentId: string, name: string) => {
    setLinking(studentId);
    try {
      const { data: existing } = await (supabase as any)
        .from("video_parent_links").select("token").eq("student_id", studentId).is("revoked_at", null).limit(1).maybeSingle();
      let token = existing?.token as string | undefined;
      if (!token) {
        const { data: auth } = await supabase.auth.getUser();
        const { data: created, error } = await (supabase as any)
          .from("video_parent_links").insert({ student_id: studentId, created_by: auth.user?.id }).select("token").single();
        if (error) throw error;
        token = created.token;
      }
      const url = `${window.location.origin}/watch/${token}`;
      await navigator.clipboard.writeText(url).catch(() => {});
      toast({ title: `Parent link for ${name} copied`, description: url });
    } catch (e: any) {
      toast({ title: "Could not make the link", description: e?.message, variant: "destructive" });
    } finally {
      setLinking(null);
    }
  };

  let studentsBody: ReactNode;
  if (isLoading) {
    studentsBody = <SkeletonRows rows={4} figure={false} label="Loading video homework" />;
  } else if (isError) {
    studentsBody = (
      <ErrorState
        title="Video homework could not be loaded"
        body="Nothing was changed. This is not the same as having no videos."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (allStudents.length === 0) {
    studentsBody = (
      <EmptyState
        kind="none"
        title="No video homework yet"
        body="Set a video homework under Assignments; each child's videos then appear here."
      />
    );
  } else if (students.length === 0) {
    studentsBody = (
      <EmptyState
        kind="filtered"
        title="No student matches"
        action={<Button variant="outline" onClick={() => setSearch("")}>Clear the search</Button>}
      />
    );
  } else {
    studentsBody = (
      <ul className="space-y-4">
        {students.map((s) => {
          const approved = s.rows.filter((r) => r.status === "approved");
          const finals = approved.map((r) => one(r.video_analyses)?.final_score).filter((n): n is number => typeof n === "number");
          const avg = finals.length ? Math.round(finals.reduce((a, b) => a + b, 0) / finals.length) : null;
          const pending = s.rows.filter((r) => r.status === "ready_for_review").length;
          return (
            <li key={s.id} className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>{s.name}</h3>
                  {s.className ? <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{s.className}</p> : null}
                  <p className="text-hec-small text-hec-ink-soft tabular-nums">
                    {approved.length} of {s.rows.length} approved
                    {avg !== null ? ` · average approved score ${avg}` : ""}
                  </p>
                  {pending > 0 ? (
                    <StatusBadge tone="warn" className="tabular-nums">
                      {pending} AI draft{pending > 1 ? "s" : ""} to check
                    </StatusBadge>
                  ) : null}
                </div>
                <Button
                  variant="outline"
                  className="w-full shrink-0 sm:w-auto"
                  disabled={linking === s.id}
                  onClick={() => shareLink(s.id, s.name)}
                >
                  {linking === s.id ? (
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  {linking === s.id ? "Making the link..." : "Copy parent link"}
                </Button>
              </div>
              <ul className="divide-y divide-hec-line border-t border-hec-line">
                {s.rows.map((r) => {
                  const a = one(r.video_analyses);
                  const state = rowState(r.status);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setOpen(r.id)}
                        className={cn(
                          "flex min-h-hec-target w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-hec-sm px-2 py-3 text-left text-hec-small text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
                          FOCUS,
                        )}
                      >
                        <span className="min-w-0 flex-1 basis-40 break-words font-medium">{r.homeworks?.title ?? "Video"}</span>
                        <span className="whitespace-nowrap text-hec-caption text-hec-ink-soft tabular-nums">AI draft {a?.overall_score ?? "–"}</span>
                        <span className="whitespace-nowrap text-hec-caption text-hec-ink tabular-nums">
                          Approved {a?.final_score ?? "–"}{a?.final_grade ? ` · ${a.final_grade}` : ""}
                        </span>
                        <StatusBadge tone={state.tone}>{state.word}</StatusBadge>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Layout title="Video homework">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Homework"
          title="Video homework progress"
          description="The AI's draft scores, the grades you approved, and the drafts waiting for you. Nothing reaches a family until you approve."
        />

        <VideoReviewQueue showStates headingAs="h2" />

        <Section
          title="Students"
          description={'"AI draft" is the assistant\'s score before you check it; "Approved" is the score you sent. The parent link opens a child\'s approved videos without signing in.'}
        >
          <div className="space-y-6">
            <FilterBar
              query={search}
              onQueryChange={setSearch}
              searchLabel="Search students"
              placeholder="Student or class"
              resultCount={isLoading || isError ? undefined : students.length}
              formatResultCount={(n) => (n === 1 ? "1 student" : `${n.toLocaleString("en-US")} students`)}
            />
            {studentsBody}
          </div>
        </Section>
        <VideoReviewDialog id={open} onClose={() => setOpen(null)} />
      </Page>
    </Layout>
  );
}
