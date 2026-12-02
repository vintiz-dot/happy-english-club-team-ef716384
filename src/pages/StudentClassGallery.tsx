import Layout from "@/components/Layout";
import { ClassWorkGallery } from "@/components/student/ClassWorkGallery";
import { Page, PageHeader } from "@/components/aurelia";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { MediaGridSkeleton } from "@/components/student/looking/Media";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { useCopy } from "@/lib/copy/useCopy";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";
import { FamilyBi } from "@/components/family/FamilyBi";
import { useChildAudience } from "@/components/student/familyAudience";

/**
 * The class gallery: work classmates chose to share and a teacher approved. On the shared workspace frame
 * (Project Aurelia STU-LOOKING).
 * C9 FAM (R12-FAMILY Minor 2): the child comes through the remembered-child rule, as on Homework and the Schedule; a
 * family login with no child shown reads what is true (FamilyNoChildShown), never "choose a child" with nothing to
 * choose; while it is not known whose page it is, the gallery's shape. A child's own login: as before.
 */
export default function StudentClassGallery() {
  const { studentId, view } = useRememberedChildShown();
  const { kid } = useWallBand();
  const { en } = useCopy();
  // C10 FAM (R13-FAMILY Minor 1): a family login reads the class's "Class gallery" (never the young child's "Our class
  // wall"), "Work from your child's class ...", both languages. A child's own login: as before.
  const { family } = useChildAudience();
  const title = kid && !family ? wallsCopy["classWall.title.kid"] : wallsCopy["classWall.title"];
  const sub = kid ? wallsCopy["classWall.sub.kid"] : wallsCopy["classWall.sub"];
  if (view === "family") {
    return (
      <Layout title={title.en}>
        <Page variant="reading" className={LOOK_FIT}>
          <FamilyNoChildShown page="gallery" />
        </Page>
      </Layout>
    );
  }
  return (
    <Layout title={title.en}>
      <Page variant="workspace" className={LOOK_FIT}>
        <PageHeader
          title={<BiText entry={title} always={family} viClassName={family ? "font-sans" : undefined} />}
          description={family ? <FamilyBi k="childPage.gallery.sub" /> : <BiText entry={sub} />}
        />
        {view === "wait" ? <MediaGridSkeleton label={en("lk.loading")} /> : <ClassWorkGallery studentId={studentId} forParent={family} />}
      </Page>
    </Layout>
  );
}
