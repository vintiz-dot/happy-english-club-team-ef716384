/**
 * The old teacher and family hubs that `/` used to draw (Project Aurelia T11, 29 Nov 2026: kept, not deleted, and
 * unrouted; see the header of `pages/Index.tsx`). Nothing imports this file, so none of it is in the site's bundle.
 *
 * Moved out of `pages/Index.tsx` in round C4 (1 Dec 2026): while they lived there, every signed-out visit to the
 * bare address downloaded the calendar, the register, homework upload and the tuition card (about 110 files, 1.8 MB
 * on a phone) only to be sent on to sign-in.
 */
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { TuitionCard } from "@/components/student/TuitionCard";
import { ScheduleCalendar } from "@/components/schedule/ScheduleCalendar";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import { AttendanceMarking } from "@/components/teacher/AttendanceMarking";
import { AssignmentUpload } from "@/components/teacher/AssignmentUpload";
import AssignmentsList from "@/components/student/AssignmentsList";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { PageHero } from "@/components/quest/PageHero";
import { SectionHeader } from "@/components/quest/SectionHeader";
import { FamilyGreeting } from "@/components/family/FamilyGreeting";
import { NeedsYouCard } from "@/components/family/NeedsYouCard";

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
