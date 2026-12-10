/**
 * Where a lesson report's "Review quiz" button goes (owner, 10 Dec 2026). Pure: tested by
 * scripts/pgtest/review-quiz-target.test.mjs.
 *  - Not on a parent's secret link (/r/<token>): the child's homework, as before (the reader is signed in).
 *  - On the link, signed in as staff: "staff" (a teacher who opened a family's Zalo report landed on a child's homework
 *    page saying "Choose a child"; the quiz is the child's, so the page says so instead of linking).
 *  - On the link, signed in as nobody: "signin" (the quiz needs the child's account).
 *  - On the link, signed in as a child or family: the homework (the homework page refuses another family's).
 */
export type ReviewQuizTarget = "homework" | "staff" | "signin";

export function reviewQuizTarget(linkToken: string | null | undefined, signedIn: boolean, role: string | null | undefined): ReviewQuizTarget {
  if (!linkToken) return "homework";
  if (role === "teacher" || role === "admin") return "staff";
  if (!signedIn) return "signin";
  return "homework";
}
