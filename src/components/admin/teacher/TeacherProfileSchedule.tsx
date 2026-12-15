import { Section } from "@/components/aurelia";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";

interface TeacherProfileScheduleProps {
  teacherId: string;
  selectedMonth: string;
  taId?: string;
}

/**
 * One teacher's (or teaching assistant's) schedule, for an admin looking at their profile.
 */
export function TeacherProfileSchedule({ teacherId, taId }: TeacherProfileScheduleProps) {
  return (
    <Section
      title="Schedule"
      description={
        taId
          ? "Every session assigned to this teaching assistant. Switch views in the header."
          : "Every session assigned to this teacher. Switch views in the header."
      }
      size="md"
      divided={false}
    >
      <GlobalCalendar role="admin" teacherId={taId ? undefined : teacherId} taId={taId} />
    </Section>
  );
}
