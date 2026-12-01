/**
 * Which remembered child the family shell keeps (R11-FAMILY Major 1). A device remembers the child last chosen; when
 * every child on the account has left, the shell's list of children studying now is empty, and the old rule only
 * cleared a remembered child when the list still had somebody in it. Homework and the Schedule then went on showing
 * the departed child's pages under a bare title while the home and Class reports said the child had left.
 *
 * The rule: keep the remembered child while the read is incomplete (a failed or partial read proves nothing); clear
 * it when a COMPLETE read does not list it (including a complete read that lists nobody). Pure, so
 * scripts/pgtest/remembered-child.test.mjs holds it.
 */
export interface StudentsAnswer {
  /** The children the read returned (studying now). */
  students: Array<{ id: string }> | null;
  /** True only when every read behind the list answered. */
  complete: boolean;
}

export function keepRememberedChild(remembered: string | null | undefined, answer: StudentsAnswer): string | undefined {
  if (!remembered) return undefined;
  if (!answer.complete || answer.students === null) return remembered;
  return answer.students.some((s) => s.id === remembered) ? remembered : undefined;
}
