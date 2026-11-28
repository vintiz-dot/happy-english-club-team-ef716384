import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { VideoProgressCard } from "@/components/video-homework/VideoProgressCard";
import { ClassVideoWall } from "@/components/video-homework/ClassVideoWall";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonCard } from "@/components/aurelia";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LkText } from "@/components/student/looking/LkText";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { useCopy } from "@/lib/copy/useCopy";
import { wallsCopy } from "@/lib/copy/studentWalls";

/**
 * "My Videos": the child's speaking journey and their classes' video walls, on the shared workspace frame
 * (Project Aurelia STU-LOOKING). The walls show videos and never scores. The cards inside are the video package's.
 * New here: no child chosen is a plain instruction (it was an empty header), and a failed read of the child's classes
 * is an ErrorState with Retry (it used to leave the walls out without a word).
 */
export default function StudentVideos() {
  const { studentId, isHydrated } = useStudentProfile();
  const { kid } = useWallBand();
  const { en } = useCopy();
  const title = kid ? wallsCopy["videos.title.kid"] : wallsCopy["videos.title"];
  const sub = kid ? wallsCopy["videos.sub.kid"] : wallsCopy["videos.sub"];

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

  return (
    <Layout title={title.en}>
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader title={<BiText entry={title} />} description={<BiText entry={sub} />} />
        {!studentId ? (
          isHydrated
            ? <EmptyState kind="none" title={<LkText k="lk.videos.pick" />} />
            : <SkeletonCard label={en("lk.loading")} />
        ) : (
          <>
            <VideoProgressCard studentId={studentId} />
            {isError ? (
              <ErrorState
                title={<LkText k="lk.loadFailed" />}
                body={<LkText k="lk.loadFailedBody" />}
                onRetry={() => { void refetch(); }}
                retrying={isFetching}
              />
            ) : (
              classes.map((c) => <ClassVideoWall key={c.id} classId={c.id} className={c.name} studentId={studentId} />)
            )}
            <p className="break-words text-center text-hec-caption text-hec-ink-soft">
              <BiText entry={wallsCopy["videos.foot"]} viClassName="text-hec-caption" />
            </p>
          </>
        )}
      </Page>
    </Layout>
  );
}
