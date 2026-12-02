import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { VideoProgressCard } from "@/components/video-homework/VideoProgressCard";
import { ClassVideoWall } from "@/components/video-homework/ClassVideoWall";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonCard } from "@/components/aurelia";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { useCopy } from "@/lib/copy/useCopy";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";
import { FamilyBi } from "@/components/family/FamilyBi";
import { useChildAudience } from "@/components/student/familyAudience";

/**
 * "My Videos": the child's speaking journey and their classes' video walls, on the shared workspace frame
 * (Project Aurelia STU-LOOKING). The walls show videos and never scores. The cards inside are the video package's.
 * New here: no child chosen is a plain instruction (it was an empty header), and a failed read of the child's classes
 * is an ErrorState with Retry (it used to leave the walls out without a word).
 * C9 FAM (R12-FAMILY Minor 2): the child comes through the remembered-child rule, as on Homework and the Schedule; a
 * family login with no child shown reads what is true (FamilyNoChildShown: has left with the way to the bills, choose
 * at the top, the list failed), never "Choose a child at the top of the page" with nothing there to choose.
 */
export default function StudentVideos() {
  const { studentId, view } = useRememberedChildShown();
  const { kid } = useWallBand();
  const { en } = useCopy();
  // C10 FAM (R13-FAMILY Minor 1): a family login reads the page as the parent: "Khôi's videos" (the menu's "Videos"
  // until the list names him), how the child's speaking is growing, a teacher checks every video; never "My videos" or
  // "Your teacher". A child's own login: as before.
  const { family, childName } = useChildAudience();
  const title = kid ? wallsCopy["videos.title.kid"] : wallsCopy["videos.title"];
  const sub = kid ? wallsCopy["videos.sub.kid"] : wallsCopy["videos.sub"];
  const heading = family ? (
    childName ? (
      <FamilyBi k="childPage.videos.title" vars={{ name: childName }} viClassName="font-sans" />
    ) : (
      <FamilyBi k="childPage.videos.titleNoName" viClassName="font-sans" />
    )
  ) : (
    <BiText entry={title} />
  );

  const { data: classes = [], isError, isFetching, refetch } = useQuery({
    queryKey: ["student-video-classes", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("class_id, classes(id, name)")
        .eq("student_id", studentId!)
        .is("end_date", null);
      if (error) throw error;
      const seen = new Set<string>();
      return (data ?? [])
        .map((e: any) => e.classes)
        .filter((c: any) => c && !seen.has(c.id) && seen.add(c.id)) as { id: string; name: string }[];
    },
    enabled: !!studentId,
  });

  if (view === "family") {
    return (
      <Layout title={title.en}>
        <Page variant="reading" className={LOOK_FIT}>
          <FamilyNoChildShown page="videos" />
        </Page>
      </Layout>
    );
  }

  return (
    <Layout title={title.en}>
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader title={heading} description={family ? <FamilyBi k="childPage.videos.sub" /> : <BiText entry={sub} />} />
        {!studentId ? (
          view === "own"
            ? <EmptyState kind="none" title={<LkText k="lk.videos.pick" />} />
            : <SkeletonCard label={en("lk.loading")} />
        ) : (
          <>
            <VideoProgressCard studentId={studentId} forParent={family} />
            {isError ? (
              <ErrorState
                title={<LkText k="lk.loadFailed" />}
                body={<LkText k="lk.loadFailedBody" />}
                onRetry={() => { void refetch(); }}
                retrying={isFetching}
              />
            ) : (
              classes.map((c) => <ClassVideoWall key={c.id} classId={c.id} className={c.name} studentId={studentId} forParent={family} />)
            )}
            <p className="break-words text-center text-hec-caption text-hec-ink-soft">
              {family ? (
                <FamilyBi k="childPage.videos.foot" viClassName="text-hec-caption" />
              ) : (
                <BiText entry={wallsCopy["videos.foot"]} viClassName="text-hec-caption" />
              )}
            </p>
          </>
        )}
      </Page>
    </Layout>
  );
}
