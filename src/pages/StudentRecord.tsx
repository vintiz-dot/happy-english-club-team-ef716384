import { useEffect, useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, Video } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { EmptyState, Page, PageHeader, Section, SkeletonRows, Surface } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { fetchStudentHomework } from "@/lib/studentHomework";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import VideoHomeworkSubmission from "@/components/video-homework/VideoHomeworkSubmission";
import { videoDb } from "@/lib/video/recorder";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { BiText } from "@/components/student/walls/BiText";
import { useCopy } from "@/lib/copy/useCopy";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { dayLine } from "@/components/student/homework/homeworkLook";
import { DateWords } from "@/components/student/homework/StateWords";
import { cn } from "@/lib/utils";
import { PageError } from "@/components/student/looking/PageError";

interface Task {
  id: string;
  title: string;
  due: string | null;
  status: "todo" | "sent" | "approved" | "returned";
}

/** The shell's <main> already carries the gutters and the top padding (as the home's Pages do). */
/** A status is a plain line under the title (an icon and its words), never a pill: a pill wrapped inside itself at 1280. */
const STATUS_LINE = "inline-flex min-w-0 items-start gap-1.5 text-hec-small text-hec-ink-soft";

const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/**
 * "Record my video": one place a child (or the parent beside them) can always
 * find their video homework, and the same easy recorder from there. No
 * hunting through the homework list, and no choosing between pages.
 *
 * Aurelia STU-DOING: a header and one list; loading is a list-shaped skeleton that holds the page's height until
 * every video lookup has answered (one pass, no jump); a failed read says so with Retry; a date past is a plain date
 * (never an alarm). The recorder itself is not touched.
 * C4 STU (R7 S1): the easy recorder only for the young and early bands (a teenager gets the plain one); a hand-in
 * plays the same moment and saved result as in the homework sheet, with no emoji toast and no server words.
 * C5 STU (R8-STUDENT V5): the page's words follow the band's rule like every other student page (they were bilingual
 * for everyone, above a recorder that follows the band): the Vietnamese beneath for the bands that read it.
 */
export default function StudentRecord() {
  const { studentId } = useStudentProfile();
  const { en } = useCopy();
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: homeworks = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["student-assignments", studentId],
    enabled: !!studentId,
    staleTime: 2 * 60 * 1000,
    // Shared cache key: a failed read throws rather than caching "no homework" for the other screens.
    queryFn: () => fetchStudentHomework(supabase, studentId!),
  });

  // Recent first; only as many as a child could plausibly have open at once.
  const recent = useMemo(
    () => [...homeworks].sort((a, b) => String(b.due_date ?? "").localeCompare(String(a.due_date ?? ""))).slice(0, 20),
    [homeworks],
  );

  // Which of them are video homework: the same call the homework page makes, so it is shared.
  const states = useQueries({
    queries: recent.map((hw) => ({
      queryKey: ["video-homework", hw.id, studentId],
      enabled: !!studentId,
      retry: false,
      queryFn: async () => {
        const { data, error } = await videoDb.rpc("get_video_homework_for_student", { p_homework: hw.id, p_student: studentId });
        if (error) throw error;
        return data as { submission_type: string; title: string; submission: { status: string } | null } | null;
      },
    })),
  });

  const tasks: Task[] = recent.flatMap((hw, i) => {
    const s = states[i]?.data;
    if (!s || s.submission_type !== "video") return [];
    const st = s.submission?.status;
    const status: Task["status"] = !st ? "todo" : st === "approved" ? "approved" : st === "returned" ? "returned" : "sent";
    return [{ id: hw.id, title: hw.title || s.title, due: hw.due_date ?? null, status }];
  });
  const todo = tasks.filter((t) => t.status === "todo" || t.status === "returned");
  const rest = tasks.filter((t) => t.status === "sent" || t.status === "approved");
  const waiting = states.some((q) => q.isLoading);

  // One thing to record: go straight to it.
  useEffect(() => {
    if (!openId && !waiting && todo.length === 1 && rest.length === 0) setOpenId(todo[0].id);
  }, [waiting, todo.length, rest.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = tasks.find((t) => t.id === openId) ?? null;

  return (
    <Layout title={wallsCopy["record.title"].en}>
      <Page variant="reading" className={FIT}>
        <PageHeader
          title={<BiText entry={wallsCopy["record.title"]} />}
          description={<BiText entry={wallsCopy["record.foot"]} />}
        />

        {!studentId ? (
          <EmptyState kind="none" as="h2" title={<BiText entry={wallsCopy["record.title"]} />} body={<Bi k="rec.pick" />} />
        ) : open ? (
          <div className="space-y-3">
            {tasks.length > 1 && (
              <Button variant="quiet" className="h-auto min-h-hec-target whitespace-normal" onClick={() => setOpenId(null)}>
                <ChevronLeft className="mr-1 h-4 w-4 shrink-0" aria-hidden /> <BiText entry={wallsCopy["record.all"]} />
              </Button>
            )}
            <h2 className="break-words font-display text-hec-h2 font-medium text-hec-ink">{open.title}</h2>
            {/* C4 STU (R7 S1): the recorder follows the child's band (the easy one for the young and early bands only),
                and the hand-in ends on its saved result here too: the moment, "Handed in" with its time, the video */}
            <VideoHomeworkSubmission homeworkId={open.id} studentId={studentId} />
          </div>
        ) : isError ? (
          <PageError
            as="h2"
            title={<Bi k="rec.error" />}
            body={<Bi k="rec.errorBody" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={en("next.retry")}
            retryingLabel={en("next.retrying")}
          />
        ) : isLoading || waiting ? (
          <SkeletonRows rows={3} figure={false} label={wallsCopy["record.loading"].en} />
        ) : tasks.length === 0 ? (
          <EmptyState
            kind="none"
            as="h2"
            title={<BiText entry={wallsCopy["record.empty"]} />}
            body={<></>}
            action={
              <Button asChild variant="outline" className="h-auto min-h-hec-target whitespace-normal">
                <Link to="/student/videos"><BiText entry={wallsCopy["record.seeVideos"]} /></Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-8">
            {todo.length > 0 && (
              <Section divided={false} size="md" title={<BiText entry={wallsCopy["record.todo"]} />}>
                <ul className="space-y-3">
                  {todo.map((t) => (
                    <li key={t.id}><TaskRow task={t} onOpen={() => setOpenId(t.id)} /></li>
                  ))}
                </ul>
              </Section>
            )}
            {rest.length > 0 && (
              <Section divided={todo.length > 0} size="md" title={<BiText entry={wallsCopy["record.sent"]} />}>
                <ul className="space-y-3">
                  {rest.map((t) => (
                    <li key={t.id}><TaskRow task={t} onOpen={() => setOpenId(t.id)} /></li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        )}
      </Page>
    </Layout>
  );
}

function TaskRow({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const done = task.status === "sent" || task.status === "approved";
  // C10 STU (R13 A6): the one day line the home, the list and the sheet use ("Due Thu 3 Dec" over "Hạn nộp 3/12")
  const recordDue = task.due ? dayLine("next.due", task.due) : null;
  const Icon = task.status === "returned" ? RotateCcw : done ? CheckCircle2 : Video;
  return (
    <Surface
      as="button"
      interactive
      padding="sm"
      onClick={onOpen}
      className={cn("flex min-h-[5.5rem] items-center gap-4", pressClass)}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken text-hec-ink-soft" aria-hidden>
        <Icon className={cn("h-6 w-6", done && "text-hec-leaf")} />
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block break-words text-hec-h3 font-medium text-hec-ink">{task.title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {task.status === "approved" && (
            <span className={STATUS_LINE}><CheckCircle2 className="h-4 w-4 shrink-0 text-hec-leaf" aria-hidden /><BiText entry={wallsCopy["record.approved"]} /></span>
          )}
          {task.status === "sent" && (
            <span className={STATUS_LINE}><BiText entry={wallsCopy["record.withTeacher"]} /></span>
          )}
          {task.status === "returned" && (
            <span className={STATUS_LINE}><RotateCcw className="h-4 w-4 shrink-0" aria-hidden /><BiText entry={wallsCopy["record.again"]} /></span>
          )}
          {task.status === "todo" && !task.due && (
            <span className="text-hec-small text-hec-ink-soft"><BiText entry={wallsCopy["record.ready"]} /></span>
          )}
          {/* a due date is a plain date, past or not; its Vietnamese beneath for the bands that read it (A6) */}
          {!done && recordDue && (
            <span className="text-hec-small tabular-nums text-hec-ink-soft"><DateWords line={recordDue} /></span>
          )}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
    </Surface>
  );
}
