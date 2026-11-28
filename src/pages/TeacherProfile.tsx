import { useParams, Link } from "react-router-dom";
import { carry } from "@/components/fx/Carry";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Edit, Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TeacherProfileOverview } from "@/components/admin/teacher/TeacherProfileOverview";
import { TeacherProfileSchedule } from "@/components/admin/teacher/TeacherProfileSchedule";
import { TeacherProfileClasses, useTeacherClassRoles } from "@/components/admin/teacher/TeacherProfileClasses";
import { getAvatarUrl } from "@/lib/avatars";
import { TeacherProfilePayroll } from "@/components/admin/teacher/TeacherProfilePayroll";
import { TeacherProfileFilesNotes } from "@/components/admin/teacher/TeacherProfileFilesNotes";
import { TeacherProfileAudit } from "@/components/admin/teacher/TeacherProfileAudit";
import { TeacherEditDrawer } from "@/components/admin/TeacherEditDrawer";
import { TeacherLinkDialog } from "@/components/admin/TeacherLinkDialog";
import { TeacherProfileEdit } from "@/components/teacher/TeacherProfileEdit";
import { PdfExportLogCard } from "@/components/teacher/PdfExportLogCard";
import { describeRate } from "@/lib/payRate";
import { Page, PageHeader, StatusBadge, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import {
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  initialsOf,
  isNoRow,
  shortDate,
  useTabParam,
} from "@/components/admin/profile/profileKit";

/** Tab ids, in order. `/teachers/:id?tab=<id>` opens a profile on a tab; no parameter opens "overview". */
const TEACHER_TABS = ["overview", "schedule", "classes", "payroll", "profile", "files", "audit", "diagnostics"] as const;

const TAB_ITEMS = [
  { value: "overview", label: "Overview" },
  { value: "schedule", label: "Schedule" },
  { value: "classes", label: "Classes" },
  { value: "payroll", label: "Payroll" },
  { value: "profile", label: "Profile" },
  { value: "files", label: "Files & notes" },
  { value: "audit", label: "Audit" },
  { value: "diagnostics", label: "Diagnostics" },
];

/** The classes the teacher leads, as links (the same read the Classes tab uses). */
function ClassesTaught({ teacherId }: { teacherId: string }) {
  const { data, isError } = useTeacherClassRoles(teacherId);
  if (isError) return <span className="text-hec-ink">Not available</span>;
  const classes = data?.default ?? [];
  if (!data) return <span className="text-hec-ink-faint">Loading</span>;
  if (classes.length === 0) return <span className="text-hec-ink">No class as default teacher</span>;
  return (
    <>
      {classes.map((cls: any, i: number) => (
        <span key={cls.id}>
          {i > 0 ? ", " : ""}
          <Link to={`/admin/classes/${cls.id}`} className="text-hec-ink underline-offset-4 hover:underline">
            {cls.name}
          </Link>
        </span>
      ))}
    </>
  );
}

const TeacherProfile = () => {
  const { id } = useParams<{ id: string }>();
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [tab, setTab] = useTabParam(TEACHER_TABS, "overview");

  const {
    data: teacher,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["teacher-profile", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      // If teacher has user_id, get the user's email
      let linkedUserEmail = null;
      if (data?.user_id) {
        const response = await supabase.functions.invoke('manage-admin-users', {
          body: { action: 'listUsers' }
        });

        if (!response.error && response.data?.users) {
          const linkedUser = response.data.users.find((u: any) => u.id === data.user_id);
          if (linkedUser) {
            linkedUserEmail = linkedUser.email;
          }
        }
      }

      return { ...data, linkedUserEmail };
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <Layout>
        <ProfileSkeleton label="Loading the teacher" />
      </Layout>
    );
  }

  if (isError && !isNoRow(error)) {
    return (
      <Layout>
        <ProfileLoadFailed what="teacher" onRetry={() => void refetch()} retrying={isFetching} />
      </Layout>
    );
  }

  if (!teacher) {
    return (
      <Layout>
        <ProfileNotFound what="teacher" listTo="/teachers" listLabel="Back to teachers" />
      </Layout>
    );
  }

  return (
    <Layout title={teacher.full_name}>
      {/* Round 3 (review finding 9): room for the floating tools button on a phone. */}
      <Page variant="workspace" className="pb-24 sm:pb-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar className="h-14 w-14 shrink-0 ring-1 ring-hec-line sm:mt-2">
            <AvatarImage src={getAvatarUrl(teacher.avatar_url) || undefined} alt="" className="object-cover" />
            <AvatarFallback className="bg-hec-sunken text-hec-h3 text-hec-ink-soft">
              {initialsOf(teacher.full_name)}
            </AvatarFallback>
          </Avatar>
          <PageHeader
            className="min-w-0 flex-1"
            eyebrow="Teacher"
            title={
              <span
                style={{ viewTransitionName: carry(`teacher-${teacher.id}`) }}
                className="inline-block max-w-full"
              >
                {teacher.full_name}
              </span>
            }
            description={
              <StatusBadge tone={teacher.is_active ? "success" : "neutral"}>
                {teacher.is_active ? "Active" : "Inactive"}
              </StatusBadge>
            }
            meta={
              <>
                <span className="min-w-0">
                  <span className="text-hec-ink-faint">Classes </span>
                  <ClassesTaught teacherId={teacher.id} />
                </span>
                {teacher.email ? (
                  <span className="min-w-0 break-all">
                    <span className="text-hec-ink-faint">Email </span>
                    <span className="text-hec-ink">{teacher.email}</span>
                  </span>
                ) : null}
                {teacher.phone ? (
                  <span>
                    <span className="text-hec-ink-faint">Phone </span>
                    <span className="text-hec-ink">{teacher.phone}</span>
                  </span>
                ) : null}
                <span>
                  <span className="text-hec-ink-faint">Pay rate </span>
                  <span className="text-hec-ink">{describeRate(teacher)}</span>
                </span>
                {/* The login only when it is a different address from the e-mail above (as on the family page). */}
                {teacher.user_id &&
                teacher.linkedUserEmail &&
                String(teacher.linkedUserEmail).trim().toLowerCase() !== String(teacher.email ?? "").trim().toLowerCase() ? (
                  <span className="min-w-0 break-all">
                    <span className="text-hec-ink-faint">Login </span>
                    <span className="text-hec-ink">{teacher.linkedUserEmail}</span>
                  </span>
                ) : null}
                {shortDate(teacher.updated_at) ? (
                  <span>
                    <span className="text-hec-ink-faint">Updated </span>
                    <span className="text-hec-ink">{shortDate(teacher.updated_at)}</span>
                  </span>
                ) : null}
              </>
            }
            actions={
              <>
                {/* Round 3 (profiles consistency): one header-action weight on all three profiles,
                    outline secondaries and no filled button in the header. */}
                <Button variant="outline" onClick={() => setShowEditDrawer(true)}>
                  <Edit className="h-4 w-4" aria-hidden="true" />
                  Edit teacher
                </Button>
                <Button variant="quiet" onClick={() => setShowLinkDialog(true)}>
                  <LinkIcon className="h-4 w-4" aria-hidden="true" />
                  {teacher.user_id ? "Manage link" : "Connect to user"}
                </Button>
              </>
            }
          />
        </div>

        <UnderlineTabs label="Teacher sections" items={TAB_ITEMS} value={tab} onValueChange={setTab}>
          <UnderlineTabsContent value="overview">
            <TeacherProfileOverview teacherId={teacher.id} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="schedule">
            <TeacherProfileSchedule teacherId={teacher.id} selectedMonth={selectedMonth} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="classes">
            <TeacherProfileClasses teacherId={teacher.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="payroll">
            <TeacherProfilePayroll teacherId={teacher.id} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="profile">
            <TeacherProfileEdit teacherId={teacher.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="files">
            <TeacherProfileFilesNotes teacherId={teacher.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="audit">
            <TeacherProfileAudit teacherId={teacher.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="diagnostics">
            <PdfExportLogCard />
          </UnderlineTabsContent>
        </UnderlineTabs>

        {showEditDrawer && (
          <TeacherEditDrawer
            teacher={teacher}
            onClose={() => setShowEditDrawer(false)}
          />
        )}

        {showLinkDialog && (
          <TeacherLinkDialog
            teacher={teacher}
            onClose={() => setShowLinkDialog(false)}
            onSuccess={() => {
              setShowLinkDialog(false);
              window.location.reload();
            }}
          />
        )}
      </Page>
    </Layout>
  );
};

export default TeacherProfile;
