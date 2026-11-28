/**
 * Teaching > Level Defence for teachers and TAs: the admin screen limited to
 * the classes they teach. Set each child's level, open their defence,
 * record standardized results and approve the level (Manage).
 *
 * Aurelia TCH-MATERIALS: frame only. The tab brings its own heading and is the
 * admin package's; this page gives it the workspace width and arrival.
 */
import Layout from "@/components/Layout";
import LevelDefenseTab from "@/components/admin/tabs/LevelDefenseTab";
import { Page } from "@/components/aurelia";

export default function TeacherLevelDefense() {
  return (
    <Layout title="Level Defence">
      <Page variant="workspace">
        <LevelDefenseTab scope="teacher" />
      </Page>
    </Layout>
  );
}
