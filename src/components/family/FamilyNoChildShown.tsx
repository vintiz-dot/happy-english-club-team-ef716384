/**
 * Homework, the Schedule and the child's other pages under /student/dashboard, for a family login with NO child shown
 * (Aurelia C7 FAM, R10 Minor 1). Those pages rely on the header's child control (ProfileSwitcher). Until R10 they said,
 * in the child's voice and in English only, "Choose a child at the top of the page", also when the list of children
 * had failed or every child had left and there was nothing at the top to choose. Now, addressed to the parent, English
 * with the Vietnamese beneath:
 *  - the list of children is still out: the page's shape (a skeleton);
 *  - the list failed: it could not be loaded, in the header's words ("Children could not be loaded"), with the page's
 *    own Try again (C8 FAM, R11 Minor 2: it pointed at the header's, which the header draws only when the failed read
 *    left no rows, and said the failure in a second wording);
 *  - nobody studies now: the home's, Tuition's and the class reports' decision (useEmptyRoster, NobodyStudying): has
 *    left with the way to their bills, no bill in twelve months, could not check, or no children linked;
 *  - one child: chosen for the parent through the app's own selection (as the home and the header do), the skeleton
 *    meanwhile; also when the device remembers a child the list no longer holds (C8 FAM, R11 Major 1: one child has
 *    left, the other studies now);
 *  - several, none chosen yet: choose at the top of the page (the header's list), and what the page then shows.
 * It reads nothing of its own: the roster is the shell's cached question (useFamilyRoster) and the read of children who
 * have left is Tuition's (useEmptyRoster). The page draws its own frame (Page) around it.
 * C9 FAM (R12-FAMILY Minor 2): the More sheet's four pages (Journal, Videos, Class gallery, Resources) draw it too, so a
 * family with no child to choose is never told to choose one there either. C9 FAM (R12 Minor 4): "choose at the top"
 * is the shared EmptyState with its `icon`, as the has-left states are.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { User } from "lucide-react";
import { EmptyState, ErrorState, PageHeader, SkeletonRows } from "@/components/aurelia";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { NobodyStudying, type FamilyPage } from "@/components/family/AllLeftStates";
import { normalizeChildId } from "@/components/family/childSelection";
import { useEmptyRoster } from "@/components/family/useEmptyRoster";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { navCopy } from "@/lib/copy/navigation";

export type NoChildPage = Exclude<FamilyPage, "home" | "reports" | "journey">;

/** The page's name as the family menu says it (the bar, the row, the header), English over Vietnamese. */
const TITLE: Record<NoChildPage, { en: string; vi: string }> = {
  homework: navCopy["family.homework"],
  schedule: navCopy["family.schedule"],
  examReports: navCopy["family.examReports"],
  child: familyCopy["page.child"],
  journal: navCopy["family.journal"],
  videos: navCopy["family.videos"],
  gallery: navCopy["family.classGallery"],
  resources: navCopy["family.resources"],
  games: navCopy["family.games"],
};

/** What the page shows for one child, in a sentence; none for a page of the child's own (no tab named). */
const WHAT: Partial<Record<NoChildPage, FamilyCopyKey>> = {
  homework: "page.what.homework",
  schedule: "page.what.schedule",
  examReports: "page.what.examReports",
  journal: "page.what.journal",
  videos: "page.what.videos",
  gallery: "page.what.gallery",
  resources: "page.what.resources",
};

export function FamilyNoChildShown({ page }: { page: NoChildPage }) {
  const { studentId, setStudentId } = useStudentProfile();
  const family = useFamilyRoster();
  const empty = useEmptyRoster(family.live && family.kids.length === 0);

  // One child studying now: shown, as the home and the header's control do (the context's own setter, no new storage
  // key), only when no child of the list is chosen and at most once per visit, so it cannot loop with anything that
  // clears it. C8 FAM (R11 Major 1): a remembered child the live list does not hold (he has left) counts as none chosen,
  // as in resolveChild ("a family with one child: that child, whatever was stored").
  const onlyChild = family.live && family.kids.length === 1 ? family.kids[0].id : null;
  const listed = !!studentId && family.kids.some((k) => normalizeChildId(k.id) === normalizeChildId(studentId));
  const chosen = useRef(false);
  useEffect(() => {
    if (chosen.current || !onlyChild || listed) return;
    chosen.current = true;
    setStudentId(onlyChild);
  }, [onlyChild, listed, setStudentId]);

  const title = TITLE[page];
  const what = WHAT[page];
  const skeleton = <SkeletonRows rows={3} figure={false} label={biText("link.loadingChild")} />;

  let body: ReactNode;
  if (family.roster.status === "pending" || onlyChild) {
    body = skeleton;
  } else if (family.roster.status === "failed") {
    // Said as a failure, never as "nothing chosen", in the header's words. C8 FAM (R11 Minor 2): the page's own Try
    // again (the same read the header asks), so it never depends on whether the header draws one.
    body = (
      <ErrorState
        as="h2"
        title={<FamilyBi k="switcher.failed" />}
        body={<FamilyBi k="noChild.rosterFailedBody" className="text-pretty" viClassName="text-hec-caption" />}
        onRetry={family.retry}
        retrying={family.retrying}
        retryLabel={biText("home.retry")}
        retryingLabel={biText("home.retrying")}
      />
    );
  } else if (family.kids.length === 0) {
    body = (
      <NobodyStudying empty={empty} page={page} pending={skeleton} onRetryRoster={family.retry} rosterRetrying={family.retrying} />
    );
  } else {
    // Several children, none chosen yet: their names are in the list at the top of the page (the header's control).
    // (a page with no "what", the child's own page: no body, not the kind's default sentence)
    body = (
      <EmptyState
        as="h2"
        icon={User}
        title={<FamilyBi k="noChild.chooseTop" viClassName="font-sans text-hec-small" />}
        body={
          what ? (
            <p>
              <FamilyBi
                k="noChild.chooseTopBody"
                vars={{ what: familyCopy[what].en }}
                viVars={{ what: familyCopy[what].vi }}
                viClassName="text-hec-caption"
              />
            </p>
          ) : (
            false
          )
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        title={
          <span className="inline-block">
            <span lang="vi">{title.vi}</span>
            <span className="block font-sans text-hec-small font-normal text-hec-ink-soft">
              {title.en}
            </span>
          </span>
        }
      />
      {body}
    </>
  );
}
