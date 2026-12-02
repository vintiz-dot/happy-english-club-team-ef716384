/**
 * Where a journal invitation in the bell opens (Aurelia C9 lead, R12-TEACHER N7). Pure; tested by
 * scripts/pgtest/journal-invitation.test.mjs beside the trigger that writes what it reads.
 *
 * Since 20261202130100 the invitation's metadata names its journal: `journal_type` ("student" | "class" | ...),
 * `student_id`, `class_id`. A child's journal opens on that child (Student journals, `?student=`), even when it also
 * carries a class; a class journal opens on its class (`?class=`). An invitation sent before that migration, or one
 * whose ids are not ids, opens the Journal page itself, as it always did.
 */
import { cleanId } from "@/lib/teacherPageContext";

export function journalInvitationPath(metadata: Record<string, unknown> | null | undefined): string {
  const m = metadata ?? {};
  const asId = (v: unknown) => (typeof v === "string" ? cleanId(v) : null);
  const student = asId(m.student_id);
  const klass = asId(m.class_id);
  if (m.journal_type === "student") {
    return student ? `/teacher/journal?student=${encodeURIComponent(student)}` : "/teacher/journal";
  }
  return klass ? `/teacher/journal?class=${encodeURIComponent(klass)}` : "/teacher/journal";
}
