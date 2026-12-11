/**
 * What a child's home says about the games the teacher set for home (UX audit, 12 Dec 2026). Until then a game set
 * for home was only on the Speak & Play page, under More (and, for the youngest, under Grown-ups), so nothing told a
 * child it was there. Only the teacher sets a game (owner, 11 Dec 2026): the home lists what was set and nothing else.
 *
 * Pure, imports nothing: the rows are `arcade_assigned`'s (lib/arcade/api.ts assignedFor), the names are the arcade's
 * own list (HOME_GAMES and the modes that play at home), passed in. Nothing is ranked or compared with a classmate.
 */

/** One row of `arcade_assigned` as assignedFor shapes it. */
export interface AssignedRow {
  classId: string;
  game: string;
  place: "class" | "home";
  dueOn: string | null;
  id: string | null;
  title: string | null;
  done: number;
}

/** What the app knows about a game: its name, and whether it plays on a teacher's question set (a mission). */
export interface GameName {
  name: string;
  usesSet: boolean;
}

export interface HomeGameLine {
  /** the assignment's id, or class and game for an older speaking game */
  key: string;
  classId: string;
  game: string;
  /** the game's name, as the teacher's Games page names it */
  name: string;
  /** the teacher's question set (a mission), or null for the older speaking games, which play the class's lessons */
  set: string | null;
  /** the teacher's "finish by" date, or null */
  dueOn: string | null;
  /** this child has finished it at least once (a mission keeps that count; the older games do not, so false) */
  played: boolean;
}

/**
 * The games set for home that this app can open, once each: what is still to play first, then the soonest "finish
 * by" date (no date last), then the name. A game this build does not know is left out (the games page would not
 * show it either), and so is a mission without its question set (missionsOf drops it too).
 */
export function homeGameLines(rows: readonly AssignedRow[] | null | undefined, names: Readonly<Record<string, GameName>>): HomeGameLine[] {
  const out: HomeGameLine[] = [];
  const seen = new Set<string>();
  for (const r of rows ?? []) {
    if (!r || r.place !== "home") continue;
    const info = Object.prototype.hasOwnProperty.call(names, r.game) ? names[r.game] : undefined;
    if (!info) continue;
    if (info.usesSet && (!r.id || !r.title)) continue;
    const key = r.id ?? `${r.classId}:${r.game}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      classId: r.classId,
      game: r.game,
      name: info.name,
      set: info.usesSet ? r.title : null,
      dueOn: r.dueOn ?? null,
      played: info.usesSet ? (Number(r.done) || 0) > 0 : false,
    });
  }
  return out.sort((a, b) =>
    Number(a.played) - Number(b.played)
    || (a.dueOn ?? "9999-12-31").localeCompare(b.dueOn ?? "9999-12-31")
    || a.name.localeCompare(b.name));
}

/** A game the child has not finished yet: the home does not say "all done" while one waits. */
export function gameWaiting(lines: readonly HomeGameLine[]): boolean {
  return lines.some((l) => !l.played);
}

/** The games page opened on the class of the first game, so a child in two classes lands where the game is. */
export function homeGamesHref(lines: readonly HomeGameLine[]): string {
  const first = lines[0];
  return first ? `/student/games?class=${encodeURIComponent(first.classId)}` : "/student/games";
}
