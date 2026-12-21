/**
 * Enrolled class leaderboards for the report pages (owner, 21 Dec 2026):
 *   - `ParentLinkLeaderboards`: public parent report link (/r/:token, including old Zalo links already sent).
 *     Reads active classes via `parent_link_classes` and each board via `parent_link_leaderboard` without sign-in.
 *     Degrades silently (returns null) if the migration has not landed yet.
 *   - `StudentReportLeaderboards`: signed-in Class reports page (/student/lesson-reports) for students and families.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/aurelia";
import { ParentBi } from "@/components/parent/ParentBi";
import { Bi } from "@/components/student/band/Bi";
import { StudentClassLeaderboard } from "@/components/student/StudentClassLeaderboard";
import { asBoardStyle } from "@/components/leaderboard/useClassBoardStyle";
import { isMissingFunction } from "@/lib/leaderboard/board";

interface LinkClass {
  id: string;
  name: string;
  leaderboard_style?: string | null;
  monitor_student_id?: string | null;
}

export function ParentLinkLeaderboards({ token }: { token: string }) {
  const { data: classes = [] } = useQuery<LinkClass[]>({
    queryKey: ["parent-link-classes", token],
    enabled: !!token,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("parent_link_classes" as never, { p_token: token } as never);
      if (error) {
        if (isMissingFunction(error)) return [];
        throw error;
      }
      return Array.isArray(data) ? (data as unknown as LinkClass[]).filter((c) => c && typeof c.id === "string") : [];
    },
  });

  if (classes.length === 0) return null;

  return (
    <Section title={<ParentBi vi="Bảng xếp hạng của lớp" en="Class leaderboard" />}>
      <div className="grid grid-cols-1 gap-6">
        {classes.map((c) => (
          <StudentClassLeaderboard
            key={c.id}
            classId={c.id}
            className={c.name}
            parentLinkToken={token}
            boardStyle={asBoardStyle(c.leaderboard_style)}
            monitorStudentId={c.monitor_student_id ?? null}
          />
        ))}
      </div>
    </Section>
  );
}

export function StudentReportLeaderboards({ studentId, viFirst = false }: { studentId: string; viFirst?: boolean }) {
  const { data: enrolledClasses = [] } = useQuery({
    queryKey: ["student-enrolled-classes", studentId],
    enabled: !!studentId,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("enrollments")
        .select(`
          id,
          class_id,
          classes(id, name, economy_mode, points_to_cash_rate)
        `)
        .eq("student_id", studentId)
        .is("end_date", null);
      return data || [];
    },
  });

  const seen = new Set<string>();
  const classes = (enrolledClasses as any[]).filter((e) => {
    const id = e?.classes?.id;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  if (classes.length === 0) return null;

  return (
    <Section
      title={
        viFirst ? (
          <ParentBi vi="Bảng xếp hạng của lớp" en="Class leaderboard" />
        ) : (
          <Bi k="class.leaderboard" />
        )
      }
    >
      <div className="grid grid-cols-1 gap-6">
        {classes.map((e) => (
          <StudentClassLeaderboard
            key={e.classes.id}
            classId={e.classes.id}
            className={e.classes.name}
            currentStudentId={studentId}
          />
        ))}
      </div>
    </Section>
  );
}
