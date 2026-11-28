import Layout from "@/components/Layout";
import { StaffWorkGallery } from "@/components/gallery/StaffWorkGallery";
import { Page, PageHeader } from "@/components/aurelia";

/** Admin only (route guard + admin_work_gallery): every child's work, every status. */
export default function AdminStudentWork() {
  return (
    <Layout title="Student Work">
      <Page variant="wide">
        <PageHeader
          title="Student work"
          description="Classwork, homework files and videos from the whole school. Group by class, family or student."
        />
        <StaffWorkGallery mode="admin" rpc="admin_work_gallery" />
      </Page>
    </Layout>
  );
}
