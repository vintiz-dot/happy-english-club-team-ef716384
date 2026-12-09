/**
 * Homework handed in this month, as the reception TV shows it.
 *
 * Owner, 9 Dec 2026: much homework is done on paper, so the app's own count
 * ("0 homework submitted") undersells the centre. Count ONE piece of homework
 * per lesson held this month for every child enrolled in that class, and show
 * the app's count instead if it is ever higher.
 *
 * sessions: this month's lessons up to today, canceled ones left out by the caller.
 * roster: class id -> the children enrolled in it today.
 */
export function homeworkThisMonth(
  sessions: { class_id: string | null }[],
  roster: Map<string, Set<string>>,
  submitted: number,
): number {
  let estimate = 0;
  for (const s of sessions) if (s.class_id) estimate += roster.get(s.class_id)?.size ?? 0;
  return Math.max(estimate, submitted || 0);
}
