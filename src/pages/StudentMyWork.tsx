import Layout from "@/components/Layout";
import { MyWorkGallery } from "@/components/student/MyWorkGallery";
import { Page, PageHeader } from "@/components/aurelia";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { wallsCopy } from "@/lib/copy/studentWalls";

/** My Work: the work a teacher approved for this child, on the shared workspace frame (Project Aurelia STU-LOOKING). */
export default function StudentMyWork() {
  const { kid } = useWallBand();
  const title = kid ? wallsCopy["myWork.title.kid"] : wallsCopy["myWork.title"];
  const sub = kid ? wallsCopy["myWork.sub.kid"] : wallsCopy["myWork.sub"];
  return (
    <Layout title={title.en}>
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader title={<BiText entry={title} />} description={<BiText entry={sub} />} />
        <MyWorkGallery />
      </Page>
    </Layout>
  );
}
