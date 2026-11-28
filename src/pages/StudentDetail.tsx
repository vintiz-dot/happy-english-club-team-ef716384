import { useParams, Link } from "react-router-dom";
import { carry } from "@/components/fx/Carry";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { StudentOverviewTab } from "@/components/student/StudentOverviewTab";
import { ProfilePictureUpload } from "@/components/student/ProfilePictureUpload";
import { StudentTuitionTab } from "@/components/student/StudentTuitionTab";
import { FamilyTuitionExplainer } from "@/components/admin/FamilyTuitionExplainer";
import { StudentAttendanceTab } from "@/components/student/StudentAttendanceTab";
import { StudentDiscountsTab } from "@/components/admin/discount/StudentDiscountsTab";
import { StudentAccountInfo } from "@/components/student/StudentAccountInfo";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { StudentEnrollmentsTab } from "@/components/student/StudentEnrollmentsTab";
import { Button } from "@/components/ui/button";
import { getAvatarUrl } from "@/lib/avatars";
import { Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { StudentLinkDialog } from "@/components/admin/StudentLinkDialog";
import { StudentProfileEdit } from "@/components/student/StudentProfileEdit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ExamReportsManager } from "@/components/exam-reports/ExamReportsManager";
import { AIReportDialog } from "@/components/reports/AIReportDialog";
import { CefrGrowthChart } from "@/components/charts/CefrGrowthChart";
import { CefrDefensePanel } from "@/components/cefr/CefrDefensePanel";
import { CefrDraftsCard } from "@/components/cefr/CefrDraftsCard";
import { LearningJourneyCard } from "@/components/student/LearningJourneyCard";
import { useAuth } from "@/hooks/useAuth";
import {
  Page,
  PageHeader,
  Section,
  StatusBadge,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import {
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  initialsOf,
  isNoRow,
  useTabParam,
} from "@/components/admin/profile/profileKit";

/** Tab ids, in order. `/students/:id?tab=<id>` opens a profile on a tab; no parameter opens "overview". */
const STUDENT_TABS = ["overview", "enrollments", "tuition", "attendance", "reports", "discounts", "account"] as const;

const TAB_ITEMS = [
  { value: "overview", label: "Overview" },
  // "Enrolments", as the shell's breadcrumb says it (src/lib/breadcrumbs.ts).
  { value: "enrollments", label: "Enrolments" },
  { value: "tuition", label: "Tuition" },
  { value: "attendance", label: "Attendance" },
  { value: "reports", label: "Reports" },
  { value: "discounts", label: "Discounts" },
  { value: "account", label: "Account" },
];

/** A joined row can come back as an object or a one-item array. */
function one(value: any): any {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

const StudentDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [tab, setTab] = useTabParam(STUDENT_TABS, "overview");

  const {
    data: student,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["student-detail", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select(`
          *,
          family:families(id, name),
          enrollments(
            id,
            start_date,
            end_date,
            discount_type,
            discount_value,
            discount_cadence,
            class:classes(id, name, session_rate_vnd, default_teacher:teachers(id, full_name))
          )
        `)
        .eq("id", id)
        .single();

      if (error) throw error;

      // If student has linked_user_id, get the user's email
      let linkedUserEmail = null;
      if (data?.linked_user_id) {
        const response = await supabase.functions.invoke('manage-admin-users', {
          body: { action: 'listUsers' }
        });

        if (!response.error && response.data?.users) {
          const linkedUser = response.data.users.find((u: any) => u.id === data.linked_user_id);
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
        <ProfileSkeleton label="Loading the student" />
      </Layout>
    );
  }

  if (isError && !isNoRow(error)) {
    return (
      <Layout>
        <ProfileLoadFailed what="student" onRetry={() => void refetch()} retrying={isFetching} />
      </Layout>
    );
  }

  if (!student) {
    return (
      <Layout>
        <ProfileNotFound what="student" listTo="/students" listLabel="Back to students" />
      </Layout>
    );
  }

  // The classes the child is in now: an enrolment with no end, or one that ends today or later.
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentClasses: { id: string; name: string }[] = [];
  for (const enrollment of (student.enrollments || []) as any[]) {
    const ended = enrollment.end_date && String(enrollment.end_date) < todayIso;
    const cls = one(enrollment.class);
    if (!ended && cls?.id && !currentClasses.some((c) => c.id === cls.id)) {
      currentClasses.push({ id: cls.id, name: cls.name || "Class" });
    }
  }

  const firstClassId: string | null = one(((student.enrollments || [])[0] as any)?.class)?.id ?? null;

  return (
    <Layout title={student.full_name}>
      {/* Round 3 (review finding 9): room for the floating tools button on a phone, and the page's own
          bottom padding kept from 640 px up (sm:pb-0 had removed it). */}
      <Page variant="workspace" className="pb-24 sm:pb-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          {/* Round 3 (ruling M4): the photo lives here once, with a quiet "Change photo" under it
              (the Overview no longer shows a second, larger avatar with a filled button). */}
          <div className="flex shrink-0 flex-row items-center gap-3 sm:mt-2 sm:flex-col sm:items-start sm:gap-1">
            <Avatar className="h-14 w-14 shrink-0 ring-1 ring-hec-line">
              <AvatarImage src={getAvatarUrl(student.avatar_url) || undefined} alt="" className="object-cover" />
              <AvatarFallback className="bg-hec-sunken text-hec-h3 text-hec-ink-soft">
                {initialsOf(student.full_name)}
              </AvatarFallback>
            </Avatar>
            <ProfilePictureUpload
              variant="quiet"
              studentId={student.id}
              currentAvatarUrl={student.avatar_url}
              studentName={student.full_name}
              onUploaded={() => void refetch()}
            />
          </div>
          <PageHeader
            className="min-w-0 flex-1"
            eyebrow="Student"
            title={
              <span
                style={{ viewTransitionName: carry(`student-${student.id}`) }}
                className="inline-block max-w-full"
              >
                {student.full_name}
              </span>
            }
            description={
              <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                {student.is_active ? "Active" : "Inactive"}
              </StatusBadge>
            }
            meta={
              <>
                <span className="min-w-0">
                  <span className="text-hec-ink-faint">Classes </span>
                  {currentClasses.length > 0 ? (
                    currentClasses.map((c, i) => (
                      <span key={c.id}>
                        {i > 0 ? ", " : ""}
                        <Link to={`/admin/classes/${c.id}`} className="text-hec-ink underline-offset-4 hover:underline">
                          {c.name}
                        </Link>
                      </span>
                    ))
                  ) : (
                    <span className="text-hec-ink">None now</span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="text-hec-ink-faint">Family </span>
                  {student.family?.id ? (
                    <Link to={`/families/${student.family.id}`} className="text-hec-ink underline-offset-4 hover:underline">
                      {student.family.name}
                    </Link>
                  ) : (
                    <span className="text-hec-ink">No family</span>
                  )}
                </span>
                {student.linked_user_id && student.linkedUserEmail ? (
                  <span className="min-w-0 break-all">
                    <span className="text-hec-ink-faint">Login </span>
                    <span className="text-hec-ink">{student.linkedUserEmail}</span>
                  </span>
                ) : null}
              </>
            }
            actions={
              <>
                <AIReportDialog
                  studentId={student.id}
                  studentName={student.full_name}
                  classId={firstClassId}
                />
                <Button variant="quiet" onClick={() => setShowLinkDialog(true)}>
                  <LinkIcon className="h-4 w-4" aria-hidden="true" />
                  {student.linked_user_id ? "Manage link" : "Connect to user"}
                </Button>
              </>
            }
          />
        </div>

        <UnderlineTabs label="Student sections" items={TAB_ITEMS} value={tab} onValueChange={setTab}>
          <UnderlineTabsContent value="overview" className="space-y-8">
            <StudentOverviewTab student={student} />

            {/* AI-maintained journey profile + language trajectory */}
            <LearningJourneyCard studentId={student.id} />
            <CefrGrowthChart studentId={student.id} />
            {/* AI-suggested levels: on the chart only once approved. */}
            <CefrDraftsCard studentId={student.id} />
            <CefrDefensePanel
              studentId={student.id}
              classId={(() => {
                const e = (student.enrollments || [])[0];
                const c = e?.class ? (Array.isArray(e.class) ? e.class[0] : e.class) : null;
                return c?.id ?? null;
              })()}
            />

            {/* Read-only: this is a profile page, not a place to award points. */}
            {student.enrollments && student.enrollments.length > 0 && (
              <Section title="Class rankings" size="md">
                <div className="space-y-6">
                  {student.enrollments.map((enrollment: any) => {
                    // Safely extract class data - handle both array and object responses
                    const classData = enrollment.class
                      ? (Array.isArray(enrollment.class) ? enrollment.class[0] : enrollment.class)
                      : null;

                    if (!classData?.id) {
                      console.warn('Enrollment missing class ID:', enrollment);
                      return null;
                    }

                    return (
                      <div key={enrollment.id} className="space-y-2">
                        <h3 className="whitespace-normal break-words text-hec-h3 font-medium text-hec-ink">{classData.name || 'Class'}</h3>
                        {/* No currentStudentId: on an admin's page the board must not call this child "(you)" (review R1 minor 13). */}
                        <ClassLeaderboardShared classId={classData.id} />
                      </div>
                    );
                  }).filter(Boolean)}
                </div>
              </Section>
            )}
          </UnderlineTabsContent>

          <UnderlineTabsContent value="enrollments" className="space-y-8">
            <StudentEnrollmentsTab studentId={student.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="tuition" className="space-y-8">
            <StudentTuitionTab studentId={student.id} />
            <FamilyTuitionExplainer studentId={student.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="attendance" className="space-y-8">
            <StudentAttendanceTab studentId={student.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="reports" className="space-y-8">
            <ExamReportsManager
              fixedStudentId={student.id}
              isAdmin={true}
              currentUserId={user?.id}
              title="Exam reports"
            />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="discounts" className="space-y-8">
            <StudentDiscountsTab studentId={student.id} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="account" className="space-y-8">
            <div className="grid gap-8 lg:grid-cols-2">
              <Section title="Edit profile" size="md" divided={false}>
                <StudentProfileEdit studentId={student.id} />
              </Section>
              <Section title="Account information" size="md" divided={false}>
                <StudentAccountInfo studentId={student.id} />
              </Section>
            </div>
          </UnderlineTabsContent>
        </UnderlineTabs>

        <StudentLinkDialog
          open={showLinkDialog}
          onOpenChange={setShowLinkDialog}
          studentId={student.id}
          studentName={student.full_name}
          currentUserId={student.linked_user_id}
          currentUserEmail={student.linkedUserEmail}
        />
      </Page>
    </Layout>
  );
};

export default StudentDetail;
