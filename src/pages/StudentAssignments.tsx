import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import Layout from "@/components/Layout";
import { EmptyState, Page, SkeletonRows } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { LkText } from "@/components/student/looking/LkText";
import { useAuth } from "@/hooks/useAuth";
import { useLoginChallenge } from "@/hooks/useLoginChallenge";
import { fetchStudentHomework, groupHomework, studentHomeworkKey, type HomeworkItem } from "@/lib/studentHomework";
import { usePagedList } from "@/components/shared/PagedListControls";
import { HomeworkView } from "@/components/student/homework/HomeworkView";

// What this page loads, groups and pages is unchanged; HomeworkView draws it by the child's band
// (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5). It sits inside Layout so it can read the band.
export default function StudentAssignments() {
  const { studentId, isHydrated } = useStudentProfile();
  const { role } = useAuth();
  return (
    <Layout title="Homework">
      {studentId && isHydrated ? (
        <ChildHomework key={studentId} studentId={studentId} recordVisit={role === "student"} />
      ) : (
        <Page variant="reading" className="px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2">
          {isHydrated ? (
            <EmptyState kind="none" as="h1" title={<Bi k="hw.title" />} body={<Bi k="hwl.pick" />} />
          ) : <SkeletonRows rows={3} figure={false} />}
        </Page>
      )}
    </Layout>
  );
}

function ChildHomework({ studentId, recordVisit }: { studentId: string; recordVisit: boolean }) {
  const [selectedHomework, setSelectedHomework] = useState<HomeworkItem | null>(null);
  const [showOldMisses, setShowOldMisses] = useState(false);
  const { recordHomeworkVisit } = useLoginChallenge(studentId);

  // A parent's visit never counts for the child (owner, 29 Nov 2026): only the child's own login records it.
  useEffect(() => {
    if (recordVisit) recordHomeworkVisit();
  }, [studentId, recordVisit, recordHomeworkVisit]);

  // ?homework=<id> (the lesson report's "Review quiz" button) opens that homework once the list is in.
  const [searchParams, setSearchParams] = useSearchParams();
  const wantedHomework = searchParams.get("homework");

  const { data: assignments = [], isLoading, isSuccess, isError, refetch, isFetching } = useQuery({
    queryKey: studentHomeworkKey(studentId),
    queryFn: () => fetchStudentHomework(supabase, studentId),
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (!wantedHomework || !isSuccess) return;
    const hw = assignments.find((a) => a.id === wantedHomework);
    if (!hw) return;
    setSelectedHomework(hw);
    const next = new URLSearchParams(searchParams);
    next.delete("homework");
    setSearchParams(next, { replace: true });
  }, [wantedHomework, isSuccess, assignments, searchParams, setSearchParams]);

  // Group by what the student has to DO, not by date: anything not yet sent
  // is "to do" (late first), anything sent or marked is "done".
  const groups = useMemo(() => groupHomework(assignments), [assignments]);

  const todoCount = groups.late.length + groups.next.length;

  // CRITICAL: hooks above any conditional return (React Error #310)
  const latePaged = usePagedList(groups.late);
  const nextPaged = usePagedList(groups.next);
  const oldPaged = usePagedList(groups.oldMisses);
  const donePaged = usePagedList(groups.done);

  return (
    <>
      {wantedHomework && isSuccess && !assignments.some((a) => a.id === wantedHomework) && (
        <p role="status" className="mb-4 text-hec-small text-hec-ink-soft"><LkText k="hwl.linkUnavailable" always /></p>
      )}
      <HomeworkView
        studentId={studentId}
        assignments={assignments}
        isLoading={isLoading}
        isError={isError}
        isFetching={isFetching}
        refetch={() => refetch()}
        groups={groups}
        todoCount={todoCount}
        latePaged={latePaged}
        nextPaged={nextPaged}
        oldPaged={oldPaged}
        donePaged={donePaged}
        showOldMisses={showOldMisses}
        onToggleOldMisses={() => setShowOldMisses((v) => !v)}
        selectedHomework={selectedHomework}
        onSelectHomework={setSelectedHomework}
      />
    </>
  );
}
