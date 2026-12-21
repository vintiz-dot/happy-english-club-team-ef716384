/**
 * Full class leaderboards on the student homescreen for every class the student is enrolled in (Grades 2+:
 * young, junior, teen). Pre-school and Grade 1 (`early`) keep `ClassBlocks` (the class stars total only).
 *
 * Cards stack full width so Obsidian's 3-column podium and the 16:9 display boards keep comfortable room at
 * laptop and tablet widths. `StudentClassLeaderboard` calls `class-leaderboard` (family audience) so
 * classmates stay trimmed to name, avatar and points, and respects each class's board style and period picker.
 */
import { Section } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { StudentClassLeaderboard } from "@/components/student/StudentClassLeaderboard";
import type { AgeBand } from "@/lib/ageBand";

export function HomeLeaderboards({
  band,
  enrolledClasses,
  studentId,
}: {
  band: Exclude<AgeBand, "early">;
  enrolledClasses: any[];
  studentId: string;
}) {
  const seen = new Set<string>();
  const classes = enrolledClasses.filter((e) => {
    const id = e?.classes?.id;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (classes.length === 0) return null;

  return (
    <Section title={<Bi k="class.leaderboard" viClassName={band === "teen" ? "hidden" : undefined} />}>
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
