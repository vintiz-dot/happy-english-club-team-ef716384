import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import Layout from "@/components/Layout";
import { EmptyState, Page } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { useAuth } from "@/hooks/useAuth";
import { useLoginChallenge } from "@/hooks/useLoginChallenge";
import { fetchStudentHomework, groupHomework, studentHomeworkKey } from "@/lib/studentHomework";
import { usePagedList } from "@/components/shared/PagedListControls";
import { HomeworkView } from "@/components/student/homework/HomeworkView";

// What this page loads, groups and pages is unchanged; HomeworkView draws it by the child's band
// (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5). It sits inside Layout so it can read the band.
export default function StudentAssignments() {
  const { studentId } = useStudentProfile();
  const [selectedHomework, setSelectedHomework] = useState<any>(null);
  const [showOldMisses, setShowOldMisses] = useState(false);
  const { recordHomeworkVisit } = useLoginChallenge(studentId);

  // A parent's visit never counts for the child (owner, 29 Nov 2026): only the child's own login records it.
  const { role } = useAuth();
  useEffect(() => {
    if (studentId && role === "student") recordHomeworkVisit();
  }, [studentId, role]);

  // ?homework=<id> (the lesson report's "Review quiz" button) opens that homework once the list is in.
  const [searchParams, setSearchParams] = useSearchParams();
  const wantedHomework = searchParams.get("homework");

  const { data: assignments = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: studentHomeworkKey(studentId),
    queryFn: () => fetchStudentHomework(supabase, studentId!),
    enabled: !!studentId,
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (!wantedHomework || isLoading) return;
    const hw = (assignments as any[]).find((a) => a.id === wantedHomework);
    if (hw) setSelectedHomework(hw);
    const next = new URLSearchParams(searchParams);
    next.delete("homework");
    setSearchParams(next, { replace: true });
  }, [wantedHomework, isLoading, assignments]);

  // Group by what the student has to DO, not by date: anything not yet sent
  // is "to do" (late first), anything sent or marked is "done".
  const groups = useMemo(() => groupHomework(assignments), [assignments]);

  const todoCount = groups.late.length + groups.next.length;

  // CRITICAL: hooks above any conditional return (React Error #310)
  const latePaged = usePagedList(groups.late);
  const nextPaged = usePagedList(groups.next);
  const oldPaged = usePagedList(groups.oldMisses);
  const donePaged = usePagedList(groups.done);

  if (!studentId) {
    return (
      <Layout title="Homework">
        <Page variant="reading" className="px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2">
          <EmptyState kind="none" as="h1" title={<Bi k="hw.title" />} body={<Bi k="hwl.pick" />} />
        </Page>
      </Layout>
    );
  }

  return (
    <Layout title="Homework">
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
    </Layout>
  );
}
