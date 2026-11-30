import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { LessonReports, ReportsSkeleton } from "@/components/student/LessonReports";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { EmptyState, Page, PageHeader } from "@/components/aurelia";
import { NAME } from "@/components/aurelia/shared";
import { Button } from "@/components/ui/button";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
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
import { familyCopy } from "@/lib/copy/family";
import { studentLessonsCopy } from "@/lib/copy/studentLessons";
import { fill } from "@/lib/copy/student";
import { cn } from "@/lib/utils";

/**
 * Daily class reports for one child. The child's own login and a shared
 * login use the selected child; a parent arriving from the family dashboard
 * names the child (?student=). The database decides whether the caller may
 * read that child (get_lesson_reports_for_student asks can_view_student).
 *
 * Project Aurelia (STU-LOOKING): the reading frame (Page + PageHeader). Child and parent read the same page, so it is
 * bilingual for everyone and not banded beyond type and motion.
 *
 * Aurelia C1 FAM: for a family login the page is anchored to the NAMED child: the child's full name is the heading
 * (from this login's own roster, never cut), on screen before the reports and through a switch; `LessonReports` is
 * keyed by the child, so one child's rows never sit under another's name; the address names the child (Back, refresh,
 * a shared link) and a family login that arrives without `?student=` gets it (replace).
 *
 * Aurelia C2 FAM (R5 Major 1, Minors 1-4, 7): for a family login WHICH child is decided exactly as on Tuition
 * (childSelection.resolveChild against this login's roster, through useFamilyRoster), so the same link answers the
 * same way on both pages: nothing before the roster answers (not even when the address equals the stored choice);
 * another family's child (or the parent's own child who has left) is never read, the selected child is shown with a
 * note that says so truthfully; when the list of children cannot be read the child is named from this login's last
 * complete answer (with a line saying so and Retry), or no child's reports are shown at all. The sibling links are the
 * page's one child control (the header switcher steps aside here) and keep keyboard focus through a switch. The heading
 * is the same anchor as Tuition's (ChildHeading), and the child's name carries the portrait's name across (Carry: the
 * name exists on both pages). The child's own login and staff: unchanged.
 *
 * Aurelia C3 FAM: a login whose role could not be read (null once auth has loaded; useAuth reports a failed role read
 * that way) takes the family branch too (R6 Minor 6), so the stored child's reports are never shown under no name;
 * the "choose a child" line is Tuition's (R6 Minor 7); a link the page cannot show is replaced in the address by the
 * child shown, the note kept for that child, its reason behind "Why?" (R6 Minor 9).
 */
export default function StudentLessonReports() {
  const { studentId: selected, setStudentId } = useStudentProfile();
  const [params, setParams] = useSearchParams();
  const named = params.get(CHILD_PARAM);
  const { role, loading: authLoading } = useAuth();
  // R6 Minor 6: the family rule also for a sign-in whose role read failed (resolveChild holds a child's own login to its
  // own record too: that roster is the child itself). Student, teacher and admin keep the plain branch below.
  const isFamily = role === "family" || (!authLoading && (role === null || role === undefined));

  // ---- a family login: the rule Tuition uses (C2 FAM, R5 Minor 2)
  const family = useFamilyRoster(isFamily);
  const choice = isFamily ? resolveChild({ linked: named, selected, roster: family.roster }) : null;
  const shownId = choice?.kind === "child" ? choice.id : undefined;
  const shownName = shownId ? family.kids.find((k) => k.id === shownId)?.full_name.trim() || null : null;
  // R5 Major 1: a child's reports are asked for and drawn only under that child's full name.
  const familyChildId = shownName ? shownId : undefined;
  const linkIgnored = !!choice && (choice.kind === "child" || choice.kind === "none") && choice.linkIgnored;
  const rosterFailed = choice?.kind === "child" && choice.rosterFailed === true;
  const unnamed = !!choice && (choice.kind === "unconfirmed" || (choice.kind === "child" && !shownName));

  // The app's one selection follows the child on screen, so the shell, Homework and the review quiz name it too.
  useEffect(() => {
    if (familyChildId && familyChildId !== selected) setStudentId(familyChildId);
  }, [familyChildId, selected, setStudentId]);

  // A family login that opened the page from the menu (no ?student=) gets the child in the address once it is shown
  // (replace), so a switch swaps it and Back returns to this child. C3 FAM (R6 Minor 9): a link the roster does not
  // list is replaced by the child shown (replace), so a refresh or a copied link opens what is on screen; the note stays
  // for that child (`linkNoteFor`) until another is chosen.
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

  // The live region speaks only after a real switch of child, never on opening the page.
  const switched = useChildSwitched(familyChildId ?? null);

  // STU-PAGES-R2 (ruling 5): the child's own sign-in (role student, no child named in the link) reads the reports
  // in words addressed to the child; a family sign-in, a parent arriving with ?student= and staff keep the family
  // wording exactly. Presentation only: the read is the same for both.
  const audience = role === "student" && !named ? "child" : "family";
  const reportsTitle = studentLessonsCopy["reports.title"];

  if (!isFamily) {
    // The child's own login and staff: unchanged (a child named by a well-formed id, else the selected child). While
    // the sign-in's role is still being read nothing is read either: a family login would otherwise ask for a child
    // before its roster confirmed it.
    const studentId = named && /^[0-9a-fA-F-]{36}$/.test(named) ? named.toLowerCase() : selected;
    return (
      <Layout title="Class reports">
        <Page variant="reading" className={LOOK_FIT}>
          <PageHeader title={<BiText k="reports.title" always />} description={<LkText k="lk.reports.sub" always />} />
          {authLoading ? <ReportsSkeleton /> : <LessonReports key={studentId} studentId={studentId} audience={audience} />}
        </Page>
      </Layout>
    );
  }

  // ---- the family page: links (the one child control), the child's name, then that child's reports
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
      family.live && family.kids.length === 0 ? (
        <EmptyState
          as="h2"
          kind="none"
          title={<FamilyBi k="home.noChildren" viClassName="font-sans text-hec-small" />}
          body={<FamilyBi k="home.noChildrenSteps" viClassName="text-hec-caption" />}
          action={
            <Button type="button" variant="outline" className="min-h-hec-target" onClick={family.retry} disabled={family.retrying}>
              {family.retrying ? biText("home.retrying") : biText("home.checkAgain")}
            </Button>
          }
        />
      ) : (
        // R6 Minor 7: Tuition's words for the same state (a parent is addressed; the names are the links above).
        <EmptyState kind="none" title={<FamilyBi k="child.chooseAbove" viClassName="font-sans text-hec-small" />} />
      );
  } else {
    content = <LessonReports key={familyChildId} studentId={familyChildId} audience={audience} />;
  }

  const title: ReactNode =
    !choice || choice.kind === "waiting" ? (
      // Identity first: until the roster answers, the name's place is held, never guessed.
      <ChildNamePlaceholder label={reportsTitle.en} />
    ) : shownName && familyChildId ? (
      <>
        {/* R5 Minor 7: the portrait's name carries to this heading (the same name on both pages) when the portrait's
            reports row is followed (useCarryNavigate). Browser Back is a plain navigation: nothing carries home (R6
            Minor 2). Instant when the browser lacks the API or motion is off (fx/Carry). */}
        {/* a block, so the carried box is one piece however the name wraps */}
        <span className={cn(NAME, "block")} style={{ viewTransitionName: carry(`child-${familyChildId}`) }}>
          {shownName}
        </span>
        {/* what the page is stays in the heading for a screen reader too */}
        <span className="sr-only"> · {reportsTitle.en}</span>
      </>
    ) : (
      <BiText k="reports.title" always />
    );

  return (
    <Layout title="Class reports">
      <Page variant="reading" className={LOOK_FIT}>
        {family.live && family.kids.length > 1 && (choice?.kind === "child" || choice?.kind === "none") ? (
          <SiblingLinks kids={family.kids} currentId={familyChildId ?? ""} />
        ) : choice?.kind === "waiting" && family.expected > 1 ? (
          <SiblingLinksPlaceholder />
        ) : null}
        <ChildHeading
          // what the page is, above the child's name; when no child is named the title says it already
          lead={!choice || choice.kind === "waiting" || (shownName && familyChildId) ? <BiText k="reports.title" always /> : undefined}
          title={title}
          description={<LkText k="lk.reports.sub" always />}
          announce={switched && shownName ? fill(familyCopy["reports.showing"].en, { name: shownName }) : ""}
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
