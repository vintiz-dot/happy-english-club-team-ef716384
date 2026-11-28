import Layout from "@/components/Layout";
import { StaffWorkGallery } from "@/components/gallery/StaffWorkGallery";
import { Page, PageHeader } from "@/components/aurelia";

/**
 * "My Student Works": children now active in the teacher's classes, and only
 * work dated while this teacher was the class's default teacher or covered it.
 * The window is enforced by teacher_work_gallery, not here.
 *
 * The gallery component is shared with the admin screen and brings its own
 * search, filters and result count; this page only gives it the Aurelia frame.
 */
export default function TeacherStudentWorks() {
  return (
    <Layout title="My Student Works">
      <Page variant="wide">
        <PageHeader
          eyebrow="Student work"
          title="My student works"
          description="Work from the children in your classes, from when you taught them. Approve what a child wants to share with their class; nothing is shared until you do."
        />
        <StaffWorkGallery mode="teacher" rpc="teacher_work_gallery" />
      </Page>
    </Layout>
  );
}
