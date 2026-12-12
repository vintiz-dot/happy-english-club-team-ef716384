import { useEffect, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { EmptyState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { MyJourneyView } from "@/components/journey/MyJourneyView";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { SiblingLinks } from "@/components/family/SiblingLinks";
import { CHILD_PARAM, normalizeChildId, resolveChild } from "@/components/family/childSelection";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import { ChildHeading, ChildUnconfirmed, SiblingLinksPlaceholder } from "@/components/family/ChildPageStates";
import { FamilyBi } from "@/components/family/FamilyBi";
import { NobodyStudying } from "@/components/family/AllLeftStates";
import { useEmptyRoster } from "@/components/family/useEmptyRoster";
import { supabase } from "@/integrations/supabase/client";
import { jw } from "@/lib/copy/journey";
import { givenName } from "@/lib/givenName";

/**
 * /student/journey, "My journey" (owner, 7 Dec 2026, step 4). The child's own login reads its own journey; a family
 * login reads the child chosen exactly as on Class reports and Tuition (childSelection.resolveChild against this
 * login's roster, the sibling links as the one child control, the child in the address). The database decides what
 * either may read (can_view_student).
 */
const db = supabase as any;

/** The page's lead under the heading, and the one quiet line that the Vietnamese is a draft. */
function Lead({ audience, name }: { audience: "child" | "family"; name: string }) {
  const lead = jw(audience === "child" ? "lead.child" : "lead.family", { name });
  const draft = jw("viDraft");
  if (audience === "family") {
    return (
      <>
        <span lang="vi" className="block">{lead.vi}</span>
        <span className="block text-hec-small">{lead.en}</span>
        <span className="mt-2 block text-hec-caption text-hec-ink-faint"><span lang="vi">{draft.vi}</span> · {draft.en}</span>
      </>
    );
  }
  return (
    <>
      <span className="block">{lead.en}</span>
      <span lang="vi" className="block text-hec-small">{lead.vi}</span>
      <span className="mt-2 block text-hec-caption text-hec-ink-faint">{draft.en} · <span lang="vi">{draft.vi}</span></span>
    </>
  );
}

export default function MyJourney() {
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
  const unnamed = !!choice && (choice.kind === "unconfirmed" || (choice.kind === "child" && !shownName));
  const rosterFailed = choice?.kind === "child" && choice.rosterFailed === true;

  useEffect(() => {
    if (familyChildId && familyChildId !== selected) setStudentId(familyChildId);
  }, [familyChildId, selected, setStudentId]);
  useEffect(() => {
    if (!familyChildId || params.get(CHILD_PARAM) === familyChildId) return;
    setParams((prev) => { const next = new URLSearchParams(prev); next.set(CHILD_PARAM, familyChildId); return next; }, { replace: true });
  }, [familyChildId, params, setParams]);

  // The child's own login (and staff opening it): the selected child, named by its own record.
  const ownId = !isFamily ? selected : undefined;
  const own = useQuery({
    queryKey: ["my-journey", "name", ownId],
    enabled: !!ownId,
    queryFn: async () => (await db.from("students").select("full_name").eq("id", ownId).maybeSingle()).data?.full_name as string | undefined,
  });

  if (!isFamily) {
    const name = givenName(own.data ?? "");
    const t = jw("title.child");
    return (
      <Layout title={t.en}>
        <Page variant="reading">
          <PageHeader title={<>{t.en}<span lang="vi" className="block text-hec-body font-normal text-hec-ink-soft">{t.vi}</span></>}
            description={<Lead audience="child" name={name} />} />
          {authLoading || !ownId ? <SkeletonRows rows={4} label={jw("loading").en} /> : (
            <MyJourneyView key={ownId} studentId={ownId} audience="child" givenName={name} />
          )}
        </Page>
      </Layout>
    );
  }

  let content: ReactNode;
  if (!choice || choice.kind === "waiting") {
    content = <SkeletonRows rows={4} label={jw("loading").en} />;
  } else if (unnamed) {
    content = <ChildUnconfirmed linked={normalizeChildId(named) !== null} reason={choice.kind === "child" && !rosterFailed ? "name" : "list"}
      onRetry={family.retry} retrying={family.retrying} />;
  } else if (!familyChildId) {
    content = empty.state !== null ? (
      <NobodyStudying empty={empty} page="journey" pending={<SkeletonRows rows={4} label={jw("loading").en} />}
        onRetryRoster={family.retry} rosterRetrying={family.retrying} />
    ) : (
      <EmptyState kind="none" title={<FamilyBi k="child.chooseAbove" viClassName="font-sans text-hec-small" />} />
    );
  } else {
    content = <MyJourneyView key={familyChildId} studentId={familyChildId} audience="family" givenName={givenName(shownName)} />;
  }

  const name = shownName ? givenName(shownName) : "";
  const t = jw("title.family", { name });
  return (
    <Layout title={shownName ? t.en : "Journey"}>
      <Page variant="reading">
        {family.live && family.kids.length > 1 && (choice?.kind === "child" || choice?.kind === "none") ? (
          <SiblingLinks kids={family.kids} currentId={familyChildId ?? ""} />
        ) : choice?.kind === "waiting" && family.expected > 1 ? (
          <SiblingLinksPlaceholder />
        ) : null}
        <ChildHeading
          lead={<FamilyBi k="journey.lead" inline viClassName="text-hec-caption" />}
          title={shownName ? <><span lang="vi">{t.vi}</span><span className="block text-hec-body font-normal text-hec-ink-soft">{t.en}</span></> : <FamilyBi k="journey.lead" viClassName="font-sans" />}
          description={shownName ? <Lead audience="family" name={name} /> : undefined}
          announce=""
        />
        {content}
      </Page>
    </Layout>
  );
}
