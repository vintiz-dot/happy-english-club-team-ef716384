/**
 * The top bar's breadcrumb trail (AdminTopBar). Pure, so
 * scripts/pgtest/breadcrumbs.test.mjs can hold every crumb to the real routes.
 *
 * Until 23 Nov 2026 every prefix of the URL was a link: /teacher/classes/:id
 * offered "Teacher" (/teacher) and "Classes" (/teacher/classes), neither of
 * which is a page - a 404. Now a crumb links only to a route that exists in
 * src/App.tsx, or to the page that stands for that level (PARENT_PAGES);
 * anything else is plain text.
 */

/**
 * Every <Route path> in src/App.tsx except "*". The test reads App.tsx and
 * fails when this list and the routes differ, so a new page lands here too.
 */
export const APP_ROUTES: string[] = [
  "/", "/auth", "/auth/reset-password", "/claim", "/dashboard", "/watch/:token", "/r/:token", "/cal/:token", "/z/:key", "/diagnostic/:token", "/feedback",
  "/teacher/videos", "/students", "/students/:id", "/teachers", "/teachers/assistants/:id", "/teachers/:id", "/classes", "/families", "/families/:id",
  "/admin", "/admin/classes/:id", "/admin/tuition-review", "/admin/enrollment-requests", "/admin/website-signups", "/admin/voice-test-set", "/students/:id/tuition", "/teacher/dashboard", "/board-window/:classId", "/board-preview/:style", "/games-preview",
  "/teacher/classes/:id", "/teacher/payroll", "/teacher/attendance", "/teacher/assignments", "/teacher/journal",
  "/teacher/exam-reports", "/teacher/level-defense", "/teacher/leaderboards", "/teacher/arcade", "/teacher/speak-games", "/teacher/resources", "/teacher/vocabulary-audit", "/teacher/books",
  "/teacher/language-support", "/teacher/lesson-reports", "/teacher/class-reports", "/teacher/speaking-journey", "/teacher/lesson-report/:sessionId", "/teacher/lesson-highlights/:sessionId", "/class-report/:sessionId", "/transcript-matching",
  "/teacher/speakers", "/teacher/speakers/:sessionId", "/teacher/voice-roll-call", "/teacher/voice-roll-call/:sessionId", "/teacher/voice-roll-call/class/:classId", "/teacher/recorder", "/teacher/recorder/phone", "/admin/student-work",
  "/teacher/my-student-works", "/teacher/highlights", "/teacher/smart-upload", "/teacher/transcripts", "/student/dashboard", "/student/assignments",
  "/student/journal", "/student/resources", "/student/my-work", "/student/class-gallery", "/student/videos", "/student/record",
  "/student/language-support", "/student/lessons", "/student/lessons/:id", "/student/lesson-reports", "/student/journey", "/student/defend-level", "/student/diagnostic", "/student/games",
  "/family/dashboard", "/schedule", "/tuition", "/vocabulary", "/student/vocabulary",
  "/lesson-packs", "/lesson-pack/:sessionId",
];

/** A level of the URL that is not a page itself, and the page that stands for it. */
export const PARENT_PAGES: Record<string, string> = {
  "/teacher": "/teacher/dashboard",
  // No "/teacher/classes" (R6 Minor 7, R9-TEACHER): a teacher has no list of classes, and "Classes" taking them
  // to Home read as a broken link. The level is plain text; "Teacher" before it is the way home.
  // The list of lesson reports every staff role can open (was the pilot reader, which admins cannot open).
  "/teacher/lesson-report": "/teacher/class-reports",
  // A lesson's highlights review sits under the same list (the highlights session, 1 Dec 2026).
  "/teacher/lesson-highlights": "/teacher/class-reports",
  // One lesson's pack sits under the list of packs (10 Dec 2026).
  "/lesson-pack": "/lesson-packs",
  "/student": "/student/dashboard",
  "/family": "/family/dashboard",
  "/admin/classes": "/admin?tab=classes",
  "/teachers/assistants": "/teachers?tab=assistants",
};

export type Crumb = { label: string; href?: string };

// Labels match the menu (navSections.ts), sentence case. `/admin` is the admin's Home (round 2: one name per page).
const ROUTE_LABELS: Record<string, string> = {
  admin: "Home", students: "Students", teachers: "Teachers", assistants: "Teaching assistants", families: "Families", schedule: "Schedule", classes: "Classes",
  dashboard: "Home", teacher: "Teacher", student: "Student", family: "Family", attendance: "Attendance",
  assignments: "Assignments", journal: "Journal", payroll: "Payroll", leaderboards: "Leaderboard", profile: "Profile",
  "exam-reports": "Exam reports", "lesson-report": "Lesson report", "lesson-highlights": "Lesson highlights", "lesson-reports": "Lesson monitor", "class-reports": "Lesson reports", recorder: "Record & transcripts",
  speakers: "Who's speaking", tuition: "Tuition", "enrollment-requests": "Enrolment requests", "website-signups": "Website sign-ups", videos: "Video homework",
  "level-defense": "Level defence", diagnostic: "Diagnostic check", resources: "Resources", "vocabulary-audit": "Vocabulary audit", books: "Lesson decks & books",
  "language-support": "Language support", "smart-upload": "Smart upload", "student-work": "Student work",
  "my-student-works": "My student works", "tuition-review": "Tuition review", "voice-test-set": "Voice test set", "transcript-matching": "Transcript matching",
  phone: "Phone microphone",
  "lesson-packs": "Lesson packs", "lesson-pack": "Lesson packs",
  games: "Speak & Play", arcade: "Games", "speak-games": "Speaking games", "games-preview": "Speak & Play preview",
};

/** Pages that are a person's home: the menu, the breadcrumb, the header and the tab title all say "Home". */
export const HOME_PAGES = ["/admin", "/teacher/dashboard", "/family/dashboard", "/student/dashboard"];

/**
 * The tabs a page keeps in its address, per page (route pattern), with the words its own tab strip uses. A value
 * a page does not know adds no crumb. `?tab=` on these pages; the second level is `?sub=` / `?view=` (below).
 */
const TAB_LABELS_BY_PAGE: Record<string, Record<string, string>> = {
  "/admin": {
    classes: "Classes", assignments: "Assignments", journal: "Journal", "exam-reports": "Exam reports",
    "level-defense": "Level defence", finance: "Finance", payroll: "Payroll", reports: "Reports",
    account: "Account & security", automation: "Automation", activity: "Activity", "ai-actions": "AI actions", data: "Data",
    announcements: "Announcements", reception: "Reception TV", "stars-sync": "Stars sync", "audit-clips": "Audit clips",
    voices: "Voices", "llm-models": "LLM models",
  },
  "/students/:id": {
    enrollments: "Enrolments", tuition: "Tuition", attendance: "Attendance", reports: "Reports", journey: "Journey", discounts: "Discounts", account: "Account",
  },
  "/teachers/:id": {
    schedule: "Schedule", classes: "Classes", payroll: "Payroll", profile: "Profile", files: "Files", audit: "Audit", diagnostics: "Diagnostics",
  },
  "/teachers": {
    assistants: "Teaching assistants", transfer: "Schedule transfer", admins: "Admins", points: "Points", leaderboard: "Leaderboard",
  },
  "/admin/classes/:id": {
    enrollments: "Enrolments", homework: "Homework", leaderboard: "Leaderboard", settings: "Settings",
  },
  "/teacher/assignments": { calendar: "Calendar", grade: "Grade" },
  "/teacher/recorder": { transcripts: "Transcripts" },
  // The student's own words for these views (copy/student.ts nav.*), so the shell title at a desktop width says what
  // the pill and the page title say (R7-STUDENT N6: "Schedule" / "Exam reports" against "My classes" / "Reports").
  "/student/dashboard": { schedule: "My classes", reports: "Reports", achievements: "Achievements", grownups: "Grown-ups" },
};
/** Second-level views: `/admin?tab=finance&sub=..`, `/admin?tab=reports&view=checks`, a lesson report's `?view=`. */
const SUB_LABELS: Record<string, { param: string; labels: Record<string, string> }> = {
  "/admin?tab=finance": {
    param: "sub",
    labels: { overview: "Tuition", quickpay: "Quick pay", bulk: "Bulk download", recorded: "Recorded", audit: "Audit", expenditures: "Expenditures", discounts: "Discounts", sibling: "Siblings" },
  },
  "/admin?tab=reports": { param: "view", labels: { checks: "Checks" } },
  "/teacher/lesson-report/:sessionId": { param: "view", labels: { recording: "Recording", noticed: "Noticed", speakers: "Who spoke", processing: "Processing" } },
};

/** The route pattern of APP_ROUTES that a concrete path matches (null when none). */
function patternOf(pathname: string): string | null {
  const segs = pathname.split("/").filter(Boolean);
  return APP_ROUTES.find((r) => {
    const rs = r.split("/").filter(Boolean);
    return rs.length === segs.length && rs.every((x, i) => (x.startsWith(":") ? segs[i].length > 0 : x === segs[i]));
  }) ?? null;
}

/** Is this the person's home page (any of the four, on no tab, or on the admin's Overview tab)? */
export function isHomePage(pathname: string, tab: string | null): boolean {
  const here = pathname.replace(/\/+$/, "") || "/";
  if (!HOME_PAGES.includes(here)) return false;
  return !tab || (here === "/admin" && tab === "overview");
}

/** Does this href (path, optionally with ?query / #hash) open a page of the app? */
export function isAppRoute(href: string, routes: string[] = APP_ROUTES): boolean {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const segs = path.split("/").filter(Boolean);
  return routes.some((r) => {
    const rs = r.split("/").filter(Boolean);
    return rs.length === segs.length && rs.every((x, i) => x.startsWith(":") ? segs[i].length > 0 : x === segs[i]);
  });
}

function prettifySegment(seg: string): string {
  // UUID-ish segments -> "Detail". Otherwise capitalised words.
  if (/^[0-9a-f-]{20,}$/i.test(seg)) return "Detail";
  return seg.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}

/**
 * The crumbs for a URL. Only the last has no href; a level with no page is plain text. `search` (optional, the
 * whole query) adds the second-level view of a tab (`sub` / `view`) as a further crumb. `name` (optional) is the
 * page's own name (the class, the child, the family, the teacher): it labels the id in the address, which otherwise
 * reads "Detail".
 */
export function buildCrumbs(pathname: string, tab: string | null, search = "", name?: string, role?: string | null): Crumb[] {
  if (pathname.replace(/\/+$/, "") === "/classes") return [{ label: "Enrolment changes" }];
  // A home page is one crumb, "Home" (it used to read "Admin", or "Teacher > Home").
  if (isHomePage(pathname, tab)) return [{ label: "Home" }];
  const segments = pathname.split("/").filter(Boolean);
  // Where the route has a parameter (":id"), the page's own name stands for it when the page gave one.
  const routeSegs = (patternOf(pathname.replace(/\/+$/, "") || "/") ?? "").split("/").filter(Boolean);
  const ownName = name && !OLD_HOME_TITLES.has(name) ? name : undefined;
  const crumbs: Crumb[] = [];
  let acc = "";
  for (const [i, seg] of segments.entries()) {
    acc += `/${seg}`;
    // An admin on a page under /teacher (lesson reports, record & transcripts, who's speaking) starts from
    // the admin's own Home, not "Teacher" and the teacher dashboard (R2-LESSON-INTELLIGENCE F12).
    if (i === 0 && seg === "teacher" && role === "admin" && segments.length > 1) {
      crumbs.push({ label: "Home", href: "/admin" });
      continue;
    }
    const named = routeSegs[i]?.startsWith(":") && !!ownName;
    // A page that passes its kind as its title ("Lesson report") already has that crumb: the id adds nothing.
    if (named && crumbs.length > 0 && crumbs[crumbs.length - 1].label === ownName) continue;
    const label = named ? ownName! : ROUTE_LABELS[seg] ?? prettifySegment(seg);
    const href = isAppRoute(acc) ? acc : PARENT_PAGES[acc];
    crumbs.push(href ? { label, href } : { label });
  }
  // The tab as the leaf (only a tab this page knows). The page itself then links to its first tab view.
  const pattern = patternOf(pathname.replace(/\/+$/, "") || "/");
  const tabs = pattern ? TAB_LABELS_BY_PAGE[pattern] : undefined;
  if (tab && tabs?.[tab]) {
    crumbs.push({ label: tabs[tab], href: `${pathname}?tab=${encodeURIComponent(tab)}` });
  }
  // A view inside the tab (Finance > Audit, Reports > Checks) or inside a lesson report (Recording).
  const params = new URLSearchParams(search);
  const subKey = pattern === "/admin" && tab ? `/admin?tab=${tab}` : pattern ?? "";
  const sub = SUB_LABELS[subKey];
  const subValue = sub ? params.get(sub.param) : null;
  if (sub && subValue && sub.labels[subValue]) crumbs.push({ label: sub.labels[subValue] });
  // The leaf is the page you are on: never a link.
  if (crumbs.length > 0) crumbs[crumbs.length - 1] = { label: crumbs[crumbs.length - 1].label };
  return crumbs;
}

/** Titles the landing pages still pass to the shell; the shell shows "Home" (or the tab's name) instead. */
const OLD_HOME_TITLES = new Set(["Dashboard", "Family Dashboard", "Command Center", "Admin"]);

/**
 * The page's name as the shell prints it (phone header, breadcrumb fallback, the browser tab): "Home" on a home
 * page, the tab's own name on a home page's tab (Finance, Schedule), else the title the page passed, else the
 * last crumb. One name per page (R1-ADMIN-HOME minor; round 2 item 2).
 */
export function pageTitle(pathname: string, search: string, title?: string): string {
  const tab = new URLSearchParams(search).get("tab");
  if (isHomePage(pathname, tab)) return "Home";
  const here = pathname.replace(/\/+$/, "") || "/";
  // A home page's tab (Finance on /admin, Schedule on the student dashboard) is called by the tab's name.
  const homeTabs = HOME_PAGES.includes(here) && tab ? TAB_LABELS_BY_PAGE[here] : undefined;
  if (homeTabs && tab && homeTabs[tab]) return homeTabs[tab];
  if (title && !OLD_HOME_TITLES.has(title)) return title;
  const crumbs = buildCrumbs(pathname, tab, search, title);
  return crumbs.length ? crumbs[crumbs.length - 1].label : "Happy English Club";
}
