/**
 * `/` - the bare address.
 *
 * What a signed-in person sees here, explicitly (Project Aurelia T11, 29 Nov 2026). A cold load of `/` with a
 * session is sent to /dashboard by StartupGuard before this page renders, and /dashboard sends each role home;
 * the only in-app way here was ProtectedRoute's bounce of a role-less account and NotFound's "Go home" (a full
 * reload, so StartupGuard again). The teacher and family "hubs" this page used to draw were therefore never
 * seen; they now redirect to the same homes:
 *   admin   -> /admin            teacher -> /teacher/dashboard
 *   student -> /dashboard        family  -> /family/dashboard
 *   no role -> a plain "your account is being set up" note (it used to show an empty "Family hub").
 *
 * The hubs' parts are kept, not deleted (TeacherHub, FamilyHub below, unrouted). Everything they showed is
 * reachable elsewhere: attendance marking on /teacher/attendance and the schedule, posting homework on
 * /teacher/assignments, the family's tuition on /tuition, the child's timetable on
 * /student/dashboard?tab=schedule and the homework list on /student/assignments (all in the family navigation).
 */
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { TuitionCard } from "@/components/student/TuitionCard";
import { ScheduleCalendar } from "@/components/schedule/ScheduleCalendar";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import { AttendanceMarking } from "@/components/teacher/AttendanceMarking";
import { AssignmentUpload } from "@/components/teacher/AssignmentUpload";
import AssignmentsList from "@/components/student/AssignmentsList";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Navigate } from "react-router-dom";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { PageHero } from "@/components/quest/PageHero";
import { SectionHeader } from "@/components/quest/SectionHeader";
import { PageLoading } from "@/components/ui/loading";
import { FamilyGreeting } from "@/components/family/FamilyGreeting";
import { NeedsYouCard } from "@/components/family/NeedsYouCard";

const Index = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-hec-paper">
        <PageLoading />
      </div>
    );
  }

  if (!user) return null;
  if (role === "student") return <Navigate to="/dashboard" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
  if (role === "family") return <Navigate to="/family/dashboard" replace />;

  // Signed in with no role yet: a teacher's sign-up waits for the school to add the role.
  return (
    <Layout>
      <div className="mx-auto max-w-xl space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-6 text-hec-ink shadow-hec-1">
        <h1 className="font-display text-hec-h2 font-medium text-hec-ink">Your account is being set up</h1>
        <p className="text-hec-body text-hec-ink-soft">
          You are signed in, but the school has not given this account its access yet. Please ask the school office, then sign in again.
        </p>
        <p lang="vi" className="text-hec-small text-hec-ink-soft">
          Bạn đã đăng nhập, nhưng nhà trường chưa cấp quyền cho tài khoản này. Vui lòng liên hệ văn phòng nhà trường, rồi đăng nhập lại.
        </p>
      </div>
    </Layout>
  );
};

/** The old teacher hub (unrouted since 29 Nov 2026; see the header). */
export function TeacherHub() {
  return (
    <Layout>
      <div className="space-y-8 lg:space-y-12">
        <PageHero
          eyebrow="Teacher hub"
          title="Welcome back, teacher"
          subtitle="Mark attendance, post assignments, and check today's schedule."
          variant="glacier"
        />
        <div className="space-y-8">
          <div className="grid gap-4 lg:grid-cols-2">
            <AttendanceMarking />
            <AssignmentUpload />
          </div>
          {/* GlobalCalendar resolves teacher-or-assistant itself and returns nothing for an account with neither. */}
          <div>
            <SectionHeader title="Teaching schedule" />
            <GlobalCalendar role="teacher" />
          </div>
        </div>
      </div>
    </Layout>
  );
}

/** The old family hub (unrouted since 29 Nov 2026; see the header). */
export function FamilyHub() {
  const { role } = useAuth();
  const { studentId } = useStudentProfile();
  return (
    <Layout>
      <div className="space-y-8 lg:space-y-12">
        {studentId && (
          <div className="space-y-4">
            <FamilyGreeting />
            <NeedsYouCard />
          </div>
        )}
        <PageHero
          eyebrow="Family hub"
          title="Hello, family"
          subtitle="Your schedule, assignments, and tuition — all in one place."
          variant="aurora"
        />
        {studentId && (
          <div className="space-y-8">
            <TuitionCard studentId={studentId} />
            <div>
              <SectionHeader title="Schedule" />
              <ScheduleCalendar role={role} />
            </div>
            <div>
              <SectionHeader title="Assignments" />
              <AssignmentsList studentId={studentId} />
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

export default Index;
