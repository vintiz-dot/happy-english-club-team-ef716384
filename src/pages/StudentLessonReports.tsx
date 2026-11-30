import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { LessonReports, ReportsSkeleton } from "@/components/student/LessonReports";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { EmptyState, ErrorState, Page, PageHeader } from "@/components/aurelia";
import { NAME } from "@/components/aurelia/shared";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { shellStudentsQuery } from "@/hooks/useShellQueries";
import { SiblingLinks, type SiblingLinkChild } from "@/components/family/SiblingLinks";
import { CHILD_PARAM } from "@/components/family/childSelection";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import { familyCopy } from "@/lib/copy/family";
import { studentLessonsCopy } from "@/lib/copy/studentLessons";
import { fill } from "@/lib/copy/student";

/**
 * Daily class reports for one child. The child's own login and a shared
 * login use the selected child; a parent arriving from the family dashboard
 * names the child (?student=). The database decides whether the caller may
 * read that child (get_lesson_reports_for_student asks can_view_student).
 *
 * Project Aurelia (STU-LOOKING): the reading frame (Page + PageHeader). Child and parent read the same page, so it is
 * bilingual for everyone and not banded beyond type and motion.
 *
 * Aurelia C1 FAM: for a family login the page is anchored to the NAMED child. The child's full name is the page's
 * heading (from this login's own roster, never cut), on screen before the reports and through a switch: the name
 * changes first, the reports' place is held by a report-shaped skeleton while that child's reports are read
 * (`LessonReports` is keyed by the child, so one child's rows never sit under another's name), then the reports
 * arrive together. The account's other children are links under the heading that change only `?student=`, so Back
 * returns to the child before and a refresh keeps the same one; a family login that arrives without `?student=` gets
 * it (replace) once the selected child is confirmed in its roster. The child's own login is unchanged.
 */
export default function StudentLessonReports() {
  const { studentId: selected, setStudentId, isHydrated } = useStudentProfile();
  const [params, setParams] = useSearchParams();
  const named = params.get(CHILD_PARAM);
  const { role, user } = useAuth();
  const isFamily = role === "family";
  const familyLink = isFamily && !!named;
  const studentId = named && (familyLink || /^[0-9a-fA-F-]{36}$/.test(named)) ? named.toLowerCase() : selected;
  const needsSelection = familyLink && (!isHydrated || studentId !== selected);
  // A bookmarked portrait link may name a sibling other than the saved choice. Only
  // select an ID from this login's own roster, so the shell and Review Quiz follow it.
  // C1 FAM: a family login always reads the roster (the shell's cached lookup), for the child's name and siblings.
  const roster = useQuery({
    ...shellStudentsQuery(user?.id ?? ""),
    enabled: !!user && !!isHydrated && isFamily,
  });
  const linkedChild = roster.data?.complete && roster.data.students?.find((child) => child.id === studentId);
  useEffect(() => {
    if (isHydrated && needsSelection && roster.isSuccess && linkedChild) setStudentId(linkedChild.id);
  }, [isHydrated, needsSelection, roster.isSuccess, linkedChild, setStudentId]);

  // C1 FAM: a family login that opened the page from the menu (no ?student=) gets the selected child in the address
  // once the roster confirms it, so a switch from the header swaps it and Back returns to this child.
  const selectedListed = !!selected && !!roster.data?.complete && !!roster.data.students?.some((child) => child.id === selected);
  useEffect(() => {
    if (!isFamily || named || !isHydrated || !selected || !selectedListed) return;
    setParams(
      (prev) => {
        if (prev.has(CHILD_PARAM)) return prev;
        const next = new URLSearchParams(prev);
        next.set(CHILD_PARAM, selected);
        return next;
      },
      { replace: true },
    );
  }, [isFamily, named, isHydrated, selected, selectedListed, setParams]);

  // STU-PAGES-R2 (ruling 5): the child's own sign-in (role student, no child named in the link) reads the reports
  // in words addressed to the child; a family sign-in, a parent arriving with ?student= and staff keep the family
  // wording exactly. Presentation only: the read is the same for both.
  const audience = role === "student" && !named ? "child" : "family";
  let content = <LessonReports key={studentId} studentId={studentId} audience={audience} />;
  if (needsSelection) {
    if (roster.isError || roster.data?.complete === false) {
      content = <ErrorState title={<BiText k="reports.error" always />} onRetry={() => void roster.refetch()} retrying={roster.isFetching} />;
    } else if (isHydrated && roster.isSuccess && !linkedChild) {
      content = <EmptyState kind="forbidden" title={<BiText k="reports.childUnavailable" always />} />;
    } else {
      content = <ReportsSkeleton />;
    }
  }

  // ---- the heading: the named child for a family login, the page's own title otherwise
  const kids: SiblingLinkChild[] =
    isFamily && roster.data?.complete
      ? (roster.data.students ?? []).map((s: { id: string; full_name?: string | null; date_of_birth?: string | null }) => ({
          id: String(s.id),
          full_name: s.full_name ?? "",
          date_of_birth: s.date_of_birth ?? null,
        }))
      : [];
  const shownChild = studentId ? kids.find((k) => k.id === studentId) ?? null : null;
  // The live region speaks only after a real switch of child, never on opening the page.
  const switched = useChildSwitched(shownChild?.id ?? null);
  const rosterPending = isFamily && !roster.data && !roster.isError;
  const reportsTitle = studentLessonsCopy["reports.title"];
  let title: ReactNode = <BiText k="reports.title" always />;
  let eyebrow: ReactNode = undefined;
  if (isFamily && shownChild?.full_name) {
    // The child's full name is the page's heading; what the page is stays in the heading for a screen reader too.
    title = (
      <span className={NAME}>
        {shownChild.full_name}
        <span className="sr-only"> · {reportsTitle.en}</span>
      </span>
    );
    eyebrow = (
      <>
        {reportsTitle.en}
        <span lang="vi" className="font-normal normal-case tracking-normal text-hec-ink-faint"> · {reportsTitle.vi}</span>
      </>
    );
  } else if (rosterPending && !!studentId) {
    // Identity first: until the roster answers, the name's place is held, never guessed.
    title = (
      <span className="block">
        <span className="sr-only">{reportsTitle.en}</span>
        <span aria-hidden="true" className="hec-skeleton block h-10 w-2/3 max-w-sm rounded-hec-sm bg-hec-sunken" />
      </span>
    );
  }

  return (
    <Layout title="Class Reports">
      <Page variant="reading" className={LOOK_FIT}>
        {isFamily && shownChild && kids.length > 1 ? <SiblingLinks kids={kids} currentId={shownChild.id} /> : null}
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          description={<LkText k="lk.reports.sub" always />}
        />
        {/* Said once when the child on the page changes (the heading changes with it). */}
        {isFamily ? (
          <p className="sr-only" aria-live="polite">
            {switched && shownChild?.full_name ? fill(familyCopy["reports.showing"].en, { name: shownChild.full_name }) : ""}
          </p>
        ) : null}
        {content}
      </Page>
    </Layout>
  );
}
