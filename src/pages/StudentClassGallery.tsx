import Layout from "@/components/Layout";
import { ClassWorkGallery } from "@/components/student/ClassWorkGallery";
import { Page, PageHeader } from "@/components/aurelia";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { wallsCopy } from "@/lib/copy/studentWalls";

/**
 * The class gallery: work classmates chose to share and a teacher approved. On the shared workspace frame
 * (Project Aurelia STU-LOOKING).
 */
export default function StudentClassGallery() {
  const { studentId } = useStudentProfile();
  const { kid } = useWallBand();
  const title = kid ? wallsCopy["classWall.title.kid"] : wallsCopy["classWall.title"];
  const sub = kid ? wallsCopy["classWall.sub.kid"] : wallsCopy["classWall.sub"];
  return (
    <Layout title={title.en}>
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader title={<BiText entry={title} />} description={<BiText entry={sub} />} />
        <ClassWorkGallery studentId={studentId} />
      </Page>
    </Layout>
  );
}
