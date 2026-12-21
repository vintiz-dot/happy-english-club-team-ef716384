import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { LessonReports, ReportsSkeleton } from "@/components/student/LessonReports";
import { MySpeakingJourney } from "@/components/speakingJourney/MySpeakingJourney";
import { RememberedAlerts } from "@/components/parent/RememberedAlerts";
import { StudentReportLeaderboards } from "@/components/parent/ReportLeaderboards";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { EmptyState, Page, PageHeader } from "@/components/aurelia";
import { NAME } from "@/components/aurelia/shared";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { carry } from "@/components/fx/Carry";
import { SiblingLinks } from "@/components/family/SiblingLinks";
import { CHILD_PARAM, normalizeChildId, resolveChild } from "@/components/family/childSelection";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import {
  ChildHeading,
  ChildLinkNote,
  ChildNamePlaceholder,
  ChildUnconfirmed,
  RosterFailedNote,
  SiblingLinksPlaceholder,
} from "@/components/family/ChildPageStates";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { NobodyStudying } from "@/components/family/AllLeftStates";
import { useEmptyRoster } from "@/components/family/useEmptyRoster";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import {
  EMPTY_FLOW_STATE,
  parseReportFlowState,
  type ReportFlowState,
} from "@/lib/parentReportFlow";
import { cn } from "@/lib/utils";

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc.call(supabase, fn, args);

/**
 * Shared homework status + last graded score loader for signed-in /student/lesson-reports.
 * Uses get_student_report_homework_state (20261221050000); degrades quietly to empty state
 * on databases before that migration runs without adding extra get_student_homeworks calls.
 */
function useReportHomeworkState(studentId: string | undefined): ReportFlowState {
  const q = useQuery({
    queryKey: ["student-report-homework-state", studentId],
    enabled: !!studentId,
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<ReportFlowState> => {
      try {
        const { data, error } = await rpc("get_student_report_homework_state", { p_student: studentId });
        if (error) return EMPTY_FLOW_STATE;
        return parseReportFlowState(data);
      } catch {
        return EMPTY_FLOW_STATE;
      }
    },
  });
  return q.data ?? EMPTY_FLOW_STATE;
}

/**
 * Daily class reports for one child, using the exact same minimalistic LessonReports viewer
 * as /r/<token> (shared view, owner 21 Dec 2026). Preserves all Aurelia C1–C7 family roster,
 * child-switch, and empty-roster rules.
 */
export default function StudentLessonReports() {
  const { studentId: selected, setStudentId } = useStudentProfile();
  const [params, setParams] = useSearchParams();
  const named = params.get(CHILD_PARAM);
  const { role, loading: authLoading } = useAuth();
  const isFamily = role === "family" || (!authLoading && (role === null || role === undefined));

  const family = useFamilyRoster(isFamily);
  const choice = isFamily ? resolveChild({ linked: named, selected, roster: family.roster }) : null;
  const empty = useEmptyRoster(isFamily && family.live && family.kids.length === 0);
  const shownId = choice?.kind === "child" ? choice.id : undefined;
  const shownName = shownId ? family.kids.find((k) => k.id === shownId)?.full_name.trim() || null : null;
  const familyChildId = shownName ? shownId : undefined;
  const linkIgnored = !!choice && (choice.kind === "child" || choice.kind === "none") && choice.linkIgnored;
  const rosterFailed = choice?.kind === "child" && choice.rosterFailed === true;
  const unnamed = !!choice && (choice.kind === "unconfirmed" || (choice.kind === "child" && !shownName));

  useEffect(() => {
    if (familyChildId && familyChildId !== selected) setStudentId(familyChildId);
  }, [familyChildId, selected, setStudentId]);

  const hasChildParam = params.has(CHILD_PARAM);
  const [linkNoteFor, setLinkNoteFor] = useState<string | null>(null);
  useEffect(() => {
    const replaceChild = !!familyChildId && linkIgnored;
    if (!familyChildId || (hasChildParam && !replaceChild)) return;
    if (replaceChild) setLinkNoteFor(familyChildId);
    setParams(
      (prev) => {
        if (prev.has(CHILD_PARAM) && !replaceChild) return prev;
        const next = new URLSearchParams(prev);
        next.set(CHILD_PARAM, familyChildId);
        return next;
      },
      { replace: true },
    );
  }, [familyChildId, hasChildParam, linkIgnored, setParams]);
  useEffect(() => {
    if (linkNoteFor && familyChildId && familyChildId !== linkNoteFor) setLinkNoteFor(null);
  }, [linkNoteFor, familyChildId]);
  const showLinkNote =
    (linkIgnored && (!!shownName || family.kids.length > 0)) || (!!linkNoteFor && linkNoteFor === familyChildId);

  const switched = useChildSwitched(familyChildId ?? null);
  const audience = role === "student" && !named ? "child" : "family";
  const reportsTitle = familyCopy["reports.lead"];

  const nonFamilyStudentId = !isFamily
    ? (named && /^[0-9a-fA-F-]{36}$/.test(named) ? named.toLowerCase() : selected)
    : undefined;
  const activeHomeworkStudentId = isFamily ? familyChildId : nonFamilyStudentId;
  const hwState = useReportHomeworkState(authLoading ? undefined : activeHomeworkStudentId);

  if (!isFamily) {
    return (
      <Layout title="Class reports">
        <Page variant="reading" className={LOOK_FIT}>
          <PageHeader title={<BiText k="reports.title" always />} description={<LkText k="lk.reports.sub" always />} />
          {!authLoading && nonFamilyStudentId ? (
            <RememberedAlerts key={`al-top-${nonFamilyStudentId}`} studentId={nonFamilyStudentId} slot="top" />
          ) : null}
          {authLoading ? (
            <ReportsSkeleton />
          ) : (
            <LessonReports
              key={nonFamilyStudentId}
              studentId={nonFamilyStudentId}
              audience={audience}
              homeworkStatuses={hwState.homeworkStatuses}
              lastHomeworkScore={hwState.lastHomeworkScore}
            />
          )}
          {!authLoading && nonFamilyStudentId ? <StudentReportLeaderboards key={`lb-${nonFamilyStudentId}`} studentId={nonFamilyStudentId} /> : null}
          {!authLoading && nonFamilyStudentId ? <MySpeakingJourney key={`sj-${nonFamilyStudentId}`} studentId={nonFamilyStudentId} /> : null}
          {!authLoading && nonFamilyStudentId ? (
            <RememberedAlerts key={`al-set-${nonFamilyStudentId}`} studentId={nonFamilyStudentId} slot="settings" />
          ) : null}
        </Page>
      </Layout>
    );
  }

  let content: ReactNode;
  if (!choice || choice.kind === "waiting") {
    content = <ReportsSkeleton label={biText("link.loadingChild")} />;
  } else if (unnamed) {
    content = (
      <ChildUnconfirmed
        linked={normalizeChildId(named) !== null}
        reason={choice.kind === "child" && !rosterFailed ? "name" : "list"}
        onRetry={family.retry}
        retrying={family.retrying}
      />
    );
  } else if (!familyChildId) {
    content =
      empty.state !== null ? (
        <NobodyStudying
          empty={empty}
          page="reports"
          pending={<ReportsSkeleton label={biText("link.loadingChild")} />}
          onRetryRoster={family.retry}
          rosterRetrying={family.retrying}
        />
      ) : (
        <EmptyState kind="none" title={<FamilyBi k="child.chooseAbove" viClassName="font-sans text-hec-small" />} />
      );
  } else {
    content = (
      <div className="space-y-6">
        <RememberedAlerts key={`al-top-${familyChildId}`} studentId={familyChildId} name={shownName ?? ""} slot="top" />
        <LessonReports
          key={familyChildId}
          studentId={familyChildId}
          audience={audience}
          homeworkStatuses={hwState.homeworkStatuses}
          lastHomeworkScore={hwState.lastHomeworkScore}
        />
        <StudentReportLeaderboards key={`lb-${familyChildId}`} studentId={familyChildId} viFirst />
        <MySpeakingJourney key={`sj-${familyChildId}`} studentId={familyChildId} viFirst />
        <RememberedAlerts key={`al-set-${familyChildId}`} studentId={familyChildId} name={shownName ?? ""} slot="settings" />
      </div>
    );
  }

  const title: ReactNode =
    !choice || choice.kind === "waiting" ? (
      <ChildNamePlaceholder label={reportsTitle.en} />
    ) : shownName && familyChildId ? (
      <>
        <span className={cn(NAME, "block")} style={{ viewTransitionName: carry(`child-${familyChildId}`) }}>
          {shownName}
        </span>
        <span className="sr-only">
          {" "}
          · <span lang="vi">{reportsTitle.vi}</span> · {reportsTitle.en}
        </span>
      </>
    ) : (
      <FamilyBi k="reports.lead" viClassName="font-sans" />
    );
  const quietState = empty.state !== null;

  return (
    <Layout title="Class reports">
      <Page variant="reading" className={LOOK_FIT}>
        {family.live && family.kids.length > 1 && (choice?.kind === "child" || choice?.kind === "none") ? (
          <SiblingLinks kids={family.kids} currentId={familyChildId ?? ""} />
        ) : choice?.kind === "waiting" && family.expected > 1 ? (
          <SiblingLinksPlaceholder />
        ) : null}
        <ChildHeading
          lead={
            !choice || choice.kind === "waiting" || (shownName && familyChildId) ? (
              <FamilyBi k="reports.lead" inline viClassName="text-hec-caption" />
            ) : undefined
          }
          title={title}
          description={quietState ? undefined : <LkText k="lk.reports.sub" always />}
          announce={switched && shownName ? `${fill(familyCopy["reports.showing"].vi, { name: shownName })} · ${fill(familyCopy["reports.showing"].en, { name: shownName })}` : ""}
        />
        {rosterFailed && shownName ? (
          <RosterFailedNote name={shownName} onRetry={family.retry} retrying={family.retrying} />
        ) : null}
        {showLinkNote ? <ChildLinkNote name={shownName} page="reports" /> : null}
        {content}
      </Page>
    </Layout>
  );
}
