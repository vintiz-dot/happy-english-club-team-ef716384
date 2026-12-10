import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { EmptyState, Page, SkeletonRows } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { LkText } from "@/components/student/looking/LkText";
import { useAuth } from "@/hooks/useAuth";
import { BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import { useLoginChallenge } from "@/hooks/useLoginChallenge";
import { cameFromHome, fetchStudentHomework, groupHomework, nextActionExcept, studentHomeworkKey, type HomeworkItem } from "@/lib/studentHomework";
import { usePagedList } from "@/components/shared/PagedListControls";
import { HomeworkView } from "@/components/student/homework/HomeworkView";
import { pruneDrafts } from "@/lib/homeworkDraft";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";

/** The URL parameter that IS the open homework (the lesson report's "Review quiz", the home's hero, a reload). */
const PARAM = "homework";
/** Set on the history entry when this page opened the homework itself, so closing it can go Back instead. */
interface OpenedState {
  hecHomeworkOpened?: boolean;
}
const OPENED_HERE: OpenedState = { hecHomeworkOpened: true };
/** After a homework sheet closes, the check-in line waits until the sheet has left the screen (its exit is 280 ms). */
const CHECKIN_AFTER_SHEET_MS = 320;

// What this page loads, groups and pages is unchanged; HomeworkView draws it by the child's band
// (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5). It sits inside Layout so it can read the band.
export default function StudentAssignments() {
  // C8 FAM (R11-FAMILY Major 1): the child the device remembers is drawn for a family login only once the shell's list
  // of children studying now holds him (useRememberedChildShown); a departed child's homework is never drawn under a
  // bare title. A child's own login and staff: the remembered child, as before.
  // C10 FAM (R13-FAMILY Minor 5): what to draw is the hook's `view` (childPageView), the one tested decision the More
  // pages and the Schedule take too, not a copy of its conditions here.
  const { studentId, view } = useRememberedChildShown();
  const { role } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // A sibling switch closes the open homework (C1 STU-HW): its id is the other child's, so it would only show "this
  // link doesn't match". The first child arriving (hydration) is not a switch.
  const shownChild = useRef<string | null>(studentId ?? null);
  // In the render of a switch (before the effect below has dropped the param), the open homework is still the previous
  // child's: siblings in one class share homework ids, so the new child's list could hold it. It is not opened.
  const switchedAway = !!shownChild.current && !!studentId && shownChild.current !== studentId;
  useEffect(() => {
    const before = shownChild.current;
    shownChild.current = studentId ?? null;
    if (!before || !studentId || before === studentId) return;
    if (!searchParams.has(PARAM)) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  return (
    <Layout title="Homework">
      {view === "child" && studentId ? (
        <ChildHomework
          key={studentId}
          studentId={studentId}
          recordVisit={role === "student"}
          isStudent={role === "student"}
          ignoreOpen={switchedAway}
        />
      ) : (
        <Page variant="reading" className="px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2">
          {/* C7 FAM (R10 Minor 1): a family login (or one whose role could not be read, the family rule) with no child
              shown is addressed as the parent, English with Vietnamese, and told what is true: the list failed, every
              child has left (the way to their bills), nobody is linked, or choose at the top. The child's own words stay
              the child's. C8 FAM: also while it is not known yet whether the list holds the remembered child. */}
          {view === "wait" ? (
            <SkeletonRows rows={3} figure={false} />
          ) : view === "family" ? (
            <FamilyNoChildShown page="homework" />
          ) : role === "teacher" || role === "admin" ? (
            // Staff on a child's homework page (owner, 10 Dec 2026: a teacher opened a family's Zalo report and its
            // "Review quiz"): there is no child to choose here, so say whose page this is and the way to their own.
            <EmptyState
              kind="none"
              as="h1"
              title="This is a child's homework page"
              body="Children and families do homework here, signed in with the child's account. Your homework is in the teacher area."
              action={<Link to="/teacher/assignments" className={BUTTON_SECONDARY}>Open Homework</Link>}
            />
          ) : (
            <EmptyState kind="none" as="h1" title={<Bi k="hw.title" />} body={<Bi k="hwl.pick" />} />
          )}
        </Page>
      )}
    </Layout>
  );
}

function ChildHomework({
  studentId,
  recordVisit,
  isStudent,
  ignoreOpen,
}: {
  studentId: string;
  recordVisit: boolean;
  isStudent: boolean;
  /** a sibling switch is under way: the URL's homework is the previous child's */
  ignoreOpen: boolean;
}) {
  const [showOldMisses, setShowOldMisses] = useState(false);
  const { recordHomeworkVisit, checkInUnsaid, sayCheckIn } = useLoginChallenge(studentId);
  const queryClient = useQueryClient();

  // A parent's visit never counts for the child (owner, 29 Nov 2026): only the child's own login records it.
  useEffect(() => {
    if (recordVisit) recordHomeworkVisit();
  }, [studentId, recordVisit, recordHomeworkVisit]);

  // ?homework=<id> IS the open homework (C1 STU-HW, 30 Nov 2026). Opening one from the list pushes it, so Back closes
  // it; closing removes it (going Back when this page pushed it, else replacing); a reload with it reopens the same
  // homework; "Next homework" swaps it in place. The item is looked up by id in the LIVE list below, so a refetch (a
  // hand-in, a grade) updates the open dialog. An id the list does not hold keeps today's "link doesn't match" line.
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const wantedHomework = ignoreOpen ? null : searchParams.get(PARAM);
  const openedHere = (location.state as OpenedState | null)?.hecHomeworkOpened === true;
  // C2 STU (R5 m1): the way back names where the child came from. A link from Home carries FROM_HOME; a homework
  // opened from this list (or reached any other way) goes "Back to my homework" (the dialog's own close).
  const fromHome = !openedHere && cameFromHome(location.state);

  // Every close refreshes the list, as the dialog's own close always did, also a close by the browser's Back (which
  // unmounts the dialog without its close handler). A refresh the dialog already started is reused, not repeated.
  const wasOpen = useRef<string | null>(wantedHomework);
  useEffect(() => {
    const before = wasOpen.current;
    wasOpen.current = wantedHomework;
    if (before && !wantedHomework) {
      void queryClient.invalidateQueries({ queryKey: studentHomeworkKey(studentId) }, { cancelRefetch: false });
    }
  }, [wantedHomework, queryClient, studentId]);

  const { data: assignments = [], isLoading, isSuccess, isError, refetch, isFetching } = useQuery({
    queryKey: studentHomeworkKey(studentId),
    queryFn: () => fetchStudentHomework(supabase, studentId),
    staleTime: 2 * 60 * 1000,
  });

  // C2 STU (QA-ENGINEERING-2): drafts on this device for homework the child no longer has, or past their age, are
  // dropped once the list has been READ (never after a failed read, which would look like "no homework").
  useEffect(() => {
    if (!isSuccess) return;
    pruneDrafts(studentId, assignments.map((a) => String(a.id)));
  }, [isSuccess, assignments, studentId]);

  // Group by what the student has to DO, not by date: anything not yet sent
  // is "to do" (late first), anything sent or marked is "done".
  const groups = useMemo(() => groupHomework(assignments), [assignments]);

  const todoCount = groups.late.length + groups.next.length;

  const selectedHomework = useMemo<HomeworkItem | null>(
    () => (wantedHomework ? assignments.find((a) => a.id === wantedHomework) ?? null : null),
    [wantedHomework, assignments],
  );
  // what to do after the open one, by the home's rule (src/lib/studentHomework.ts nextActionExcept)
  const nextHomework = useMemo(
    () => (selectedHomework ? nextActionExcept(groups, selectedHomework.id) : null),
    [groups, selectedHomework],
  );

  // C3 STU (R6 N3): today's check-in line waits while a homework sheet covers the page (it is open, or about to open
  // once the list has been read), so it never lands on the sheet's pinned primary. It is said once the sheet has
  // closed and left the screen; a child who leaves with the sheet still open ("Back to Home") hears it as the page
  // goes, so it lands on Home, where its sticker is.
  // (while the list is still being read, a homework named in the link is about to open; a failed read opens none)
  const listPending = !isSuccess && !isError;
  const sheetCovers = !!wantedHomework && (listPending || !!selectedHomework);
  useEffect(() => {
    if (!checkInUnsaid || sheetCovers || !sayCheckIn) return undefined;
    const t = window.setTimeout(sayCheckIn, CHECKIN_AFTER_SHEET_MS);
    return () => window.clearTimeout(t);
  }, [checkInUnsaid, sheetCovers, sayCheckIn]);
  const unsaidCheckIn = useRef<{ unsaid: boolean; say?: () => void }>({ unsaid: false });
  unsaidCheckIn.current = { unsaid: !!checkInUnsaid, say: sayCheckIn };
  useEffect(
    () => () => {
      const pending = unsaidCheckIn.current;
      // only onto another of the child's pages (Home, say): never after a sign-out or onto a staff page
      if (pending.unsaid && window.location.pathname.startsWith("/student")) pending.say?.();
    },
    [],
  );

  const selectHomework = useCallback(
    (hw: HomeworkItem | null) => {
      if (hw) {
        if (hw.id === wantedHomework) return;
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set(PARAM, hw.id);
            return next;
          },
          { state: OPENED_HERE, preventScrollReset: true },
        );
        return;
      }
      if (!wantedHomework) return;
      if (openedHere) {
        navigate(-1);
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(PARAM);
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [wantedHomework, openedHere, navigate, setSearchParams],
  );

  // "Next homework": the same history entry, the next item (Back and Close still leave the dialog as they would)
  const openNext = useCallback(
    (hw: HomeworkItem) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(PARAM, hw.id);
          return next;
        },
        { replace: true, state: location.state, preventScrollReset: true },
      );
    },
    [location.state, setSearchParams],
  );

  // CRITICAL: hooks above any conditional return (React Error #310)
  const latePaged = usePagedList(groups.late);
  const nextPaged = usePagedList(groups.next);
  const oldPaged = usePagedList(groups.oldMisses);
  const donePaged = usePagedList(groups.done);

  return (
    <>
      {wantedHomework && isSuccess && !selectedHomework && (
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
        onSelectHomework={selectHomework}
        homeHref={isStudent ? "/student/dashboard" : undefined}
        backTo={fromHome ? "home" : "list"}
        nextHomework={nextHomework}
        onOpenNext={openNext}
      />
    </>
  );
}
