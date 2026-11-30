/**
 * Reception TV, class time: which approved highlight clips go with each of
 * today's lessons (owner, 30 Nov 2026).
 *
 * When a class arrives or leaves, the screen plays, in this order:
 *   1. the class's own clips;
 *   2. clips of the OTHER classes of the children coming to it today (a child
 *      in two classes shows both, whatever the other class's timetable, as
 *      long as the child has this lesson today);
 *   3. clips that show a brother or sister of a child coming today (same
 *      `students.family_id`), from any class.
 * "Coming today" = enrolled in the class now and, when the enrolment names
 * weekdays (`allowed_days`, 0 = Sunday), today is one of them.
 *
 * Pure and imports nothing. Only clip ids leave the function: the TV never
 * learns who is whose sibling. Tested by reception-highlight-links.test.mjs.
 */
export type LinkEnrollment = { student_id: string; class_id: string; allowed_days?: number[] | null };
export type LinkHighlight = { id: string; class_id: string; student_ids?: string[] | null };

export function highlightLinksForToday(args: {
  classIds: string[]; // classes with a lesson today
  enrollments: LinkEnrollment[]; // current enrolments
  familyOf: Map<string, string | null>; // student -> family_id
  highlights: LinkHighlight[]; // already filtered to what the screen may show, newest first
  weekday: number; // today in Hanoi, 0 = Sunday
  max?: number;
}): Map<string, string[]> {
  const { classIds, enrollments, familyOf, highlights, weekday } = args;
  const max = args.max ?? 8;
  const classesOf = new Map<string, Set<string>>();
  for (const e of enrollments) {
    if (!classesOf.has(e.student_id)) classesOf.set(e.student_id, new Set());
    classesOf.get(e.student_id)!.add(e.class_id);
  }
  const familyMembers = new Map<string, string[]>();
  for (const [sid, fam] of familyOf) {
    if (!fam) continue;
    if (!familyMembers.has(fam)) familyMembers.set(fam, []);
    familyMembers.get(fam)!.push(sid);
  }
  const out = new Map<string, string[]>();
  for (const c of new Set(classIds)) {
    const coming = new Set(enrollments
      .filter((e) => e.class_id === c && (!e.allowed_days || e.allowed_days.length === 0 || e.allowed_days.includes(weekday)))
      .map((e) => e.student_id));
    const otherClasses = new Set<string>();
    const siblings = new Set<string>();
    for (const sid of coming) {
      for (const k of classesOf.get(sid) ?? []) if (k !== c) otherClasses.add(k);
      const fam = familyOf.get(sid);
      for (const m of fam ? familyMembers.get(fam) ?? [] : []) if (m !== sid && !coming.has(m)) siblings.add(m);
    }
    const ids: string[] = [];
    const add = (h: LinkHighlight) => { if (ids.length < max && !ids.includes(h.id)) ids.push(h.id); };
    for (const h of highlights) if (h.class_id === c) add(h);
    for (const h of highlights) if (otherClasses.has(h.class_id)) add(h);
    for (const h of highlights) if ((h.student_ids ?? []).some((s) => siblings.has(s))) add(h);
    out.set(c, ids);
  }
  return out;
}
