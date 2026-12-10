// The reception TV's "Top speakers this week" (owner, 10 Dec 2026: the speaking games pay "each class's top
// speaker of the week on the reception TV"). Pure: reception-feed hands it this week's rows of speak_plays and
// who is in which class; `reception-speakers.test.mjs` runs it in Node.
//
// "Top speaker" is the child who SAID the most right answers out loud in the games this week (speak_plays.rights),
// never a score: a class game the teacher runs and a game at home count the same. A class is left out until one of
// its children has said MIN_SAID things, so one lucky answer on a Monday morning crowns nobody. Ties: the child
// who played on more days, then by name, so the same feed always names the same child.

export const MIN_SAID = 5;

export type SpeakPlay = { student_id: string; class_id: string; rights: number | null; day: string };
export type TopSpeaker = { class_name: string; name: string; photo: string | null; said: number; days: number };

/** The Monday of the week `today` ("YYYY-MM-DD", already Hanoi's date) falls in: the same week speak_class_week uses. */
export function weekStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7; // Monday 0 ... Sunday 6
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

export function topSpeakers(
  plays: SpeakPlay[],
  classes: Array<{ id: string; name: string }>,
  kid: (id: string) => { name: string; photo: string | null } | undefined,
  inClass: (classId: string, studentId: string) => boolean,
  from: string,
): TopSpeaker[] {
  const sums = new Map<string, Map<string, { said: number; days: Set<string> }>>();
  for (const p of plays ?? []) {
    if (!p || !p.class_id || !p.student_id || !p.day || p.day < from) continue;
    if (!inClass(p.class_id, p.student_id) || !kid(p.student_id)) continue; // a child who has left is not on the screen
    if (!sums.has(p.class_id)) sums.set(p.class_id, new Map());
    const m = sums.get(p.class_id)!;
    if (!m.has(p.student_id)) m.set(p.student_id, { said: 0, days: new Set() });
    const s = m.get(p.student_id)!;
    s.said += Math.max(0, Number(p.rights) || 0);
    s.days.add(p.day);
  }
  const out: TopSpeaker[] = [];
  for (const c of [...classes].sort((a, b) => a.name.localeCompare(b.name))) {
    const m = sums.get(c.id);
    if (!m) continue;
    const best = [...m.entries()]
      .map(([id, s]) => ({ id, said: s.said, days: s.days.size, name: kid(id)!.name }))
      .filter((r) => r.said >= MIN_SAID)
      .sort((a, b) => b.said - a.said || b.days - a.days || a.name.localeCompare(b.name))[0];
    if (best) out.push({ class_name: c.name, name: best.name, photo: kid(best.id)!.photo, said: best.said, days: best.days });
  }
  return out;
}
