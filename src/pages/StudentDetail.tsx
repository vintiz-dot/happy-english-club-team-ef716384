import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { linkedAccountEmail } from "@/components/admin/profile/linkedAccountEmail";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { StudentOverviewTab } from "@/components/student/StudentOverviewTab";
import { ProfilePictureUpload } from "@/components/student/ProfilePictureUpload";
import { StudentTuitionTab } from "@/components/student/StudentTuitionTab";
import { FamilyTuitionExplainer } from "@/components/admin/FamilyTuitionExplainer";
import { StudentAttendanceTab } from "@/components/student/StudentAttendanceTab";
import { StudentDiscountsTab } from "@/components/admin/discount/StudentDiscountsTab";
import { StudentAccountInfo } from "@/components/student/StudentAccountInfo";
import { StudentEnrollmentsTab } from "@/components/student/StudentEnrollmentsTab";
import { StudentEditDrawer } from "@/components/admin/StudentEditDrawer";
import { Button } from "@/components/ui/button";
import { getAvatarUrl } from "@/lib/avatars";
import { Link as LinkIcon, Pencil } from "lucide-react";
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
import { StudentJourneyTab } from "@/components/student/StudentJourneyTab";
import { TeacherStudentProfile } from "@/components/student/TeacherStudentProfile";
import { joinedOn } from "@/lib/learningJourney";
import { Page, Section, UnderlineTabs, UnderlineTabsContent, type Tone } from "@/components/aurelia";
import {
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  TAB_STRIP_EDGE_CUE,
  initialsOf,
  isNoRow,
  shortDate,
  useTabParam,
} from "@/components/admin/profile/profileKit";
import {
  ArrivalBeat,
  FACT_LINK,
  FactValue,
  ProfileArrival,
  ProfileHeader,
  SignInValue,
  type ProfileFact,
} from "@/components/admin/profile/ProfileHeader";
import {
  ageOn,
  currentClassesOf,
  dayWords,
  hanoiToday,
  studentDecisions,
  upcomingClassesOf,
  type DecisionAction,
} from "@/components/admin/profile/profileDecisions";
import { useProfileReturn } from "@/components/admin/profile/useProfileReturn";

/** Tab ids. `/students/:id?tab=<id>` opens a profile on a tab; no parameter opens "overview". */
const STUDENT_TABS = ["overview", "enrollments", "tuition", "attendance", "reports", "journey", "discounts", "account"] as const;

/**
 * The tabs in the order every profile follows (Aurelia C1): the overview; who
 * the record belongs with (enrolments); time (attendance); money (tuition,
 * discounts); documents (reports); the account last. The ids are unchanged, so
 * every old `?tab=` link opens the same tab.
 */
const TAB_ITEMS = [
  { value: "overview", label: "Overview" },
  // "Enrolments", as the shell's breadcrumb says it (src/lib/breadcrumbs.ts).
  { value: "enrollments", label: "Enrolments" },
  { value: "attendance", label: "Attendance" },
  { value: "tuition", label: "Tuition" },
  { value: "discounts", label: "Discounts" },
  { value: "reports", label: "Reports" },
  // The learning journey (owner, 7 Dec 2026): speaking and every verified piece of learning over a period.
  { value: "journey", label: "Journey" },
  { value: "account", label: "Account" },
];

/** A joined row can come back as an object or a one-item array. */
function one(value: any): any {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

/**
 * /students/:id. Admins get the whole profile. A teacher gets only the child's Journey, for a child of a class they
 * teach (owner, 7 Dec 2026): `TeacherStudentProfile` reads the name and photo only, and RLS decides whether the
 * teacher may see the child at all.
 */
const StudentDetail = () => {
  const { role } = useAuth() as any;
  return role === "admin" ? <AdminStudentDetail /> : <TeacherStudentProfile />;
};

const AdminStudentDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  // The one edit drawer of the page: the header's "Edit details", the Overview's
  // "Change family" and the decision line's "Add it" all open it.
  const [editOpen, setEditOpen] = useState(false);
  const [tab, setTab] = useTabParam(STUDENT_TABS, "overview");
  // The way back (C2, one rule): the page that opened this one (Home, a family), else the student list as it was
  // last left in this tab (its search kept out of the address), else the plain list.
  const back = useProfileReturn("students");
  const queryClient = useQueryClient();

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
      // C4 (R7-ADMIN Major P2): each enrolment's own rate is read with it (one more column, the same read), so the
      // Overview says the price this child pays, not only the class fee.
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
            rate_override_vnd,
            class:classes(id, name, session_rate_vnd, default_teacher:teachers(id, full_name))
          )
        `)
        .eq("id", id)
        .single();

      if (error) throw error;

      // If student has linked_user_id, get the user's email
      let linkedUserEmail = null;
      // The same call as before; only whether it answered is kept, so the header can say
      // "the address could not be loaded" instead of reading as "not linked" (Aurelia C1).
      let linkedUserLookupFailed = false;
      if (data?.linked_user_id) {
        // C6 (R9-ADMIN carried): the same listUsers call, held for a minute across the profiles (linkedAccountEmail).
        const linked = await linkedAccountEmail(queryClient, data.linked_user_id);
        linkedUserEmail = linked.email;
        linkedUserLookupFailed = linked.failed;
      }

      return { ...data, linkedUserEmail, linkedUserLookupFailed };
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
        <ProfileNotFound what="student" listTo={back.to} listLabel={back.label} listState={back.state} />
      </Layout>
    );
  }

  // The classes the child is in now: an enrolment that has started and has no end, or ends today or
  // later, on the Hanoi day. A class that starts later is said as such, not as "in class now".
  const todayIso = hanoiToday();
  const currentClasses = currentClassesOf(student.enrollments as any[], todayIso);
  const upcomingClasses = upcomingClassesOf(student.enrollments as any[], todayIso);
  const decisions = studentDecisions(student as any, todayIso);

  const firstClassId: string | null = one(((student.enrollments || [])[0] as any)?.class)?.id ?? null;

  const status: { tone: Tone; label: string } = student.is_active
    ? { tone: "success", label: "Active" }
    : {
        tone: "neutral",
        label: shortDate((student as any).deactivated_at) ? `Inactive since ${shortDate((student as any).deactivated_at)}` : "Inactive",
      };
  const classCount = currentClasses.length;
  const classWords = `${classCount} ${classCount === 1 ? "class" : "classes"}`;
  const firstStart = upcomingClasses[0];
  const summary = student.is_active
    ? classCount === 0
      ? firstStart
        ? `Starts ${firstStart.name} on ${dayWords(firstStart.startDate)}`
        : "In no class now"
      : `In ${classWords} now`
    : classCount > 0
      ? `Still enrolled in ${classWords}`
      : undefined;
  const age = ageOn(student.date_of_birth, todayIso);

  // Key facts: only what this page has read. The contact details are in the Overview's Details.
  const facts: ProfileFact[] = [
    {
      id: "classes",
      label: "Classes now",
      value:
        currentClasses.length > 0 ? (
          <FactValue>
            {currentClasses.map((c, i) => (
              <span key={c.id}>
                {i > 0 ? ", " : ""}
                <Link to={`/admin/classes/${c.id}`} className={FACT_LINK}>
                  {c.name}
                </Link>
              </span>
            ))}
          </FactValue>
        ) : (
          <FactValue quiet>None</FactValue>
        ),
      // A class the child is enrolled in from a later date (the first of them).
      hint: firstStart ? `${firstStart.name} from ${dayWords(firstStart.startDate)}` : undefined,
    },
    {
      id: "family",
      label: "Family",
      value: student.family?.id ? (
        <FactValue>
          <Link to={`/families/${student.family.id}`} className={FACT_LINK}>
            {student.family.name}
          </Link>
        </FactValue>
      ) : (
        <FactValue quiet>Not in a family</FactValue>
      ),
    },
    {
      id: "sign-in",
      label: "Own sign-in",
      value: (
        <SignInValue
          linked={!!student.linked_user_id}
          email={student.linkedUserEmail}
          lookupFailed={student.linkedUserLookupFailed}
        />
      ),
    },
    {
      id: "dob",
      label: "Date of birth",
      value: shortDate(student.date_of_birth) ? (
        <FactValue>{shortDate(student.date_of_birth)}</FactValue>
      ) : (
        <FactValue quiet>Not recorded</FactValue>
      ),
      hint: age !== null ? `Age ${age}` : undefined,
    },
  ];

  const onDecision = (action: DecisionAction) => {
    if (action.kind === "tab") setTab(action.tab);
    else if (action.kind === "edit") setEditOpen(true);
    else if (action.kind === "link") setShowLinkDialog(true);
  };

  return (
    <Layout title={student.full_name}>
      {/* Room for the floating tools button on a phone, and the page's own bottom padding from 640 px up.
          The entrance is the header's (ProfileArrival), so the Page's own is off. */}
      <Page variant="workspace" enter={false} className="pb-24 sm:pb-16">
        <ProfileArrival key={student.id} id={`student:${student.id}`}>
          <ProfileHeader
            back={back}
            eyebrow="Student"
            name={student.full_name}
            carryName={`student-${student.id}`}
            avatar={
              // The photo lives here once, with a quiet "Change photo" under it.
              <div className="flex flex-row items-center gap-3 sm:flex-col sm:items-start sm:gap-1">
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
            }
            status={status}
            summary={summary}
            facts={facts}
            actions={
              <>
                {/* The page's one filled action: every fact an admin can change here is changed in this drawer. */}
                <Button onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit details
                </Button>
                {/* Its trigger sits in the dialog's own inline wrapper, so the header's "full width on a phone"
                    did not reach the button (R5: three button widths on a phone). This box passes it on. */}
                <div className="[&>span]:block sm:[&>span]:inline [&>span>button]:w-full sm:[&>span>button]:w-auto">
                  <AIReportDialog
                    studentId={student.id}
                    studentName={student.full_name}
                    classId={firstClassId}
                  />
                </div>
                <Button variant="quiet" onClick={() => setShowLinkDialog(true)}>
                  <LinkIcon className="h-4 w-4" aria-hidden="true" />
                  {student.linked_user_id ? "Manage link" : "Connect to user"}
                </Button>
              </>
            }
            decisions={decisions}
            onDecision={onDecision}
          />

          <ArrivalBeat index={4}>
            <UnderlineTabs label="Student sections" items={TAB_ITEMS} value={tab} onValueChange={setTab} listClassName={TAB_STRIP_EDGE_CUE}>
              <UnderlineTabsContent value="overview" className="space-y-8">
                {/* Classes, details, family, points and each class's board (once). */}
                <StudentOverviewTab student={student} onEdit={() => setEditOpen(true)} />

                {/* The level chart, the AI-maintained journey and the level drafts, as one part of the page.
                    AI-suggested levels reach the chart only once a teacher approves them (CefrDraftsCard). */}
                <Section
                  title="Level and learning"
                  description="The level chart, the learning journey, suggested levels waiting for a teacher, and the level defence."
                >
                  <div className="grid min-w-0 gap-6 xl:grid-cols-2 xl:items-start">
                    <CefrGrowthChart studentId={student.id} />
                    <LearningJourneyCard studentId={student.id} />
                    <CefrDraftsCard studentId={student.id} />
                    <CefrDefensePanel studentId={student.id} classId={firstClassId} />
                  </div>
                </Section>
              </UnderlineTabsContent>

              <UnderlineTabsContent value="enrollments" className="space-y-8">
                <StudentEnrollmentsTab studentId={student.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="attendance" className="space-y-8">
                <StudentAttendanceTab studentId={student.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="tuition" className="space-y-8">
                <StudentTuitionTab studentId={student.id} />
                <FamilyTuitionExplainer studentId={student.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="discounts" className="space-y-8">
                <StudentDiscountsTab studentId={student.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="reports" className="space-y-8">
                <ExamReportsManager
                  fixedStudentId={student.id}
                  isAdmin={true}
                  currentUserId={user?.id}
                  title="Exam reports"
                />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="journey" className="space-y-8">
                <StudentJourneyTab
                  studentId={student.id}
                  studentName={student.full_name}
                  joined={joinedOn(((student.enrollments as any[]) ?? []).map((e) => e?.start_date), (student as any).created_at)}
                  canNameVoices={false}
                />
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
          </ArrivalBeat>
        </ProfileArrival>

        <StudentEditDrawer student={student} open={editOpen} onOpenChange={setEditOpen} />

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
