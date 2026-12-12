/**
 * The NOW card's quiet links (C7 TCH, R10 N2): which links the hero lesson carries, and how many sit on each row at
 * each width. Pure, imports nothing, so `scripts/pgtest/teacher-pages-c1.test.mjs` counts the rows from the very
 * class NowNext lays them out with, at 390, 768, 1024, 1280 and 1440.
 *
 * Why always four. Below xl the links are a two-column grid: five made 2 + 2 + 1, a link alone on the third row,
 * and an odd last link spanning both columns looks exactly like one standing alone (R9 N1, R10 N2: "Leaderboard"
 * alone at 390 and 1024, the 1024 card 44 px taller than R9's). So the hero always has four: while the lesson runs,
 * Leaderboard takes Resources' place (the class page's Materials tab and the menu keep Resources one tap away), and
 * Games takes Homework to grade's (UX audit, 12 Dec 2026: grading waits until after class, a game is played in it; the
 * menu and the home's "to grade" count keep grading one tap away).
 * Two rows of two below xl, which is R9's height at 1024 (its wrapping row put five as 3 + 2); one row of four from
 * xl, each column as wide as its link (`auto` tracks, packed to the start, to the end from 2xl where the card's
 * actions sit on the right). The daily voice reading, when a Lark lesson has one, is a line of its own under the
 * grid (NowNext), never a fifth cell.
 *
 * Every link carries this lesson's class and, where the page takes it, the lesson, with exactly the parameter names
 * those pages read (src/lib/teacherPageContext.ts readPageContext):
 *   the class page   ?tab=roster                                  (TeacherClassDetail's own ?tab)
 *   Lesson decks     ?view=decks&class=<class>&session=<lesson>   (home -> deck -> Present, 1 Dec 2026)
 *   Resources        ?class=<class>                               ("For class" filter)
 *   Leaderboard      ?session=<lesson>                            (the lesson's class, in Live while it runs; only then)
 *   Assignments      ?tab=grade&class=<class>&session=<lesson>    (the class; the note names the lesson)
 *   Games            (none)                                       (the Games page opens on the lesson running now itself:
 *                                                                 useSpinnerLesson, the class tools' own pick)
 * The page passes them for a teacher only: a teaching assistant sees no new action (TeacherDashboard).
 */

/** A quiet link from the hero lesson to another place, carrying its class or lesson. */
export interface LessonLink {
  label: string;
  to: string;
}

/** How many links the hero always carries: even, so a two-column grid never leaves one alone. */
export const HERO_LINK_COUNT = 4;

/**
 * The links' grid, written out (Tailwind reads class names from the source text). NowNext uses exactly this string,
 * and `columnsAt` reads its columns back out of it, so the test counts what the page draws.
 */
export const QUIET_LINKS_GRID =
  "grid grid-cols-2 gap-x-4 xl:grid-cols-[repeat(4,auto)] xl:justify-start 2xl:justify-end";

/** Tailwind's default min-widths (tailwind.config.ts keeps them; it only sets the container's 2xl). */
export const BREAKPOINT_MIN: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };

/** The hero lesson's four links; `running`: the lesson is in progress now. */
export function heroLessonLinks(lesson: { id: string; class_id: string }, running: boolean): LessonLink[] {
  const cls = encodeURIComponent(lesson.class_id);
  const ses = encodeURIComponent(lesson.id);
  return [
    { label: "Class roster", to: `/teacher/classes/${lesson.class_id}?tab=roster` },
    { label: "Lesson deck", to: `/teacher/books?view=decks&class=${cls}&session=${ses}` },
    running
      ? { label: "Leaderboard", to: `/teacher/leaderboards?session=${ses}` }
      : { label: "Resources", to: `/teacher/resources?class=${cls}` },
    running
      ? { label: "Games", to: "/teacher/arcade" }
      : { label: "Homework to grade", to: `/teacher/assignments?tab=grade&class=${cls}&session=${ses}` },
  ];
}

/**
 * The number of grid columns a class string gives at a viewport width: its `grid-cols-N` (or
 * `grid-cols-[repeat(N,…)]`) under the widest breakpoint prefix that applies. 1 when it sets none.
 */
export function columnsAt(gridClass: string, width: number): number {
  let best = { min: -1, cols: 1 };
  for (const token of gridClass.split(/\s+/)) {
    const m = /^(?:([a-z0-9]+):)?grid-cols-(?:(\d+)|\[repeat\((\d+),[^\]]*\)\])$/.exec(token);
    if (!m) continue;
    const min = m[1] ? BREAKPOINT_MIN[m[1]] : 0;
    if (min === undefined || min > width || min < best.min) continue;
    best = { min, cols: Number(m[2] ?? m[3]) };
  }
  return best.cols;
}

/** Links per row for `count` links in `columns` columns, top row first: [2, 2] for four in two. */
export function linksPerRow(count: number, columns: number): number[] {
  const rows: number[] = [];
  const per = Math.max(1, Math.floor(columns));
  for (let left = Math.max(0, count); left > 0; left -= per) rows.push(Math.min(per, left));
  return rows;
}
