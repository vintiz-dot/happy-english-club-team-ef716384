// Zero manual URL (owner; Project Aurelia T11, 29 Nov 2026): every page a role may open is offered by that
// role's visible navigation, or is a contextual page named below with the control that opens it; no menu entry
// points at a route that does not exist; no menu entry is offered to a role the route then refuses.
//
// src/lib/navGraph.ts (pure) is bundled with esbuild and run in node; the routes and their guards are read out
// of src/App.tsx. Run: node scripts/pgtest/navigation-reachability.test.mjs
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "nav-reach-"));
const load = async (rel, name) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const f = join(dir, `${name}.mjs`);
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
};
const G = await load("src/lib/navGraph.ts", "navGraph");
const N = await load("src/lib/navSections.ts", "navSections");
const C = await load("src/lib/copy/navigation.ts", "navCopy");
const S = await load("src/lib/copy/student.ts", "studentCopy");

let pass = 0, fail = 0;
const ok = (n, c, x) => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x !== undefined ? " :: " + JSON.stringify(x) : ""}`); c ? pass++ : fail++; };
const src = (p) => readFileSync(resolve(repo, p), "utf8");

// ---- Routes and their guards, as App.tsx declares them ----------------------------------------------------
const app = src("src/App.tsx");
const ROLES = ["admin", "teacher", "student", "family"];
const routes = [];
for (const m of app.matchAll(/<Route\s+path="([^"]+)"\s*element=\{([\s\S]*?)\}\s*\/>/g)) {
  const [, path, element] = m;
  if (path === "*") continue;
  const guard = /allowedRole=(?:"(\w+)"|\{\[([^\]]*)\]\})/.exec(element);
  const allowed = guard ? (guard[1] ? [guard[1]] : [...guard[2].matchAll(/"(\w+)"/g)].map((x) => x[1])) : null; // null = no guard
  routes.push({ path, allowed });
}
ok("App.tsx: routes read with their guards", routes.length > 60, routes.length);
const all = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
ok("App.tsx: every <Route> was parsed (none missed by the element pattern)", all.length === routes.length, all.filter((p) => !routes.some((r) => r.path === p)));

// An independent matcher (not the module's).
const routeFor = (href) => {
  const segs = G.routeOf(href).split("/").filter(Boolean);
  return routes.find((r) => { const rs = r.path.split("/").filter(Boolean); return rs.length === segs.length && rs.every((x, i) => x.startsWith(":") || x === segs[i]); });
};

// ---- Pages that are not menu entries, each with the control that opens it --------------------------------
// PUBLIC: reached from outside the app by design (and for every role).
const PUBLIC = {
  "/": "the bare address; sends each role home (pages/Index.tsx)",
  "/auth": "sign-in page",
  "/auth/reset-password": "the password-reset email link",
  "/claim": "the printed access card (also linked from the sign-in page)",
  "/dashboard": "where every sign-in lands; redirects by role",
  "/watch/:token": "a parent's secret video link, sent by a teacher (TeacherVideoDashboard)",
  "/r/:token": "a parent's secret lesson-report link, the button of the Zalo message (zalo-reports)",
  "/cal/:token": "a calendar link's page, from the class's Zalo group or the app's own card (CalendarSync)",
  "/z/:key": "the one-time link the Zalo bot answers a parent with, to connect their Zalo (zalo-bot, ZaloConnect)",
  "/diagnostic/:token": "a new child's diagnostic test link, copied by staff from Level Defence > New-student diagnostics (DiagnosticTestsPanel) or a child's defence panel (CefrDefensePanel); in PUBLIC_PATHS",
  "/feedback": "the reception QR code (ReceptionTab)",
  "/board-preview/:style": "the display boards with made-up children, for checking a look (leaderboard AGENTS.md)",
};
// CONTEXT[role][route] = the visible control that opens it (detail pages, redirects kept for old links).
const CONTEXT = {
  admin: {
    "/students/:id": "Students > a row (StudentsList)",
    "/teachers/:id": "Teachers > a row (TeachersList)",
    "/teachers/assistants/:id": "Teachers > Teaching assistants > a row (TeachingAssistantsList)",
    "/families/:id": "Families > a row (FamiliesList)",
    "/admin/classes/:id": "Classes > a class card (ClassesTab)",
    "/admin/tuition-review": "Home > alert queue 'bills needing review' (AdminAlerts); Finance > Tuition toolbar (TuitionToolbar)",
    "/admin/voice-test-set": "Voices > 'Voice test set' (VoicesTab)",
    "/students/:id/tuition": "kept for old links; 'Open the bill' now opens /students/:id (checkProblems.ts)",
    "/teacher/dashboard": "breadcrumb 'Teacher' on any /teacher/* page (breadcrumbs.ts PARENT_PAGES)",
    "/games-preview": "Games > Games for home > 'Try these games yourself' (HomeGames)",
    "/board-window/:classId": "Classes > class > Leaderboard > New window (ClassLeaderboardShared)",
    "/teacher/lesson-report/:sessionId": "Lesson reports > a row (TeacherClassReports); Schedule > lesson > Class report (AttendanceDrawer)",
    "/teacher/lesson-highlights/:sessionId": "the bell's 'highlights ready' (NotificationBell); the recording bar's 'Highlights ready' line after Stop (SpeakerBarStrip)",
    "/lesson-pack/:sessionId": "a lesson's row on Lesson packs (/lesson-packs); the calendar's lesson drawer (SessionDrawer); the bell's 'Run sheet ready' (NotificationBell); the link in the teacher's Zalo message",
    "/class-report/:sessionId": "redirect kept for shared links; Schedule > lesson > Class report (AttendanceDrawer)",
    "/teacher/speaking-journey": "Lesson reports > Class speaking (TeacherClassReports header link)",
    "/transcript-matching": "a lesson report > Match transcripts (LessonRecord)",
    "/teacher/speakers/:sessionId": "Who's speaking > a lesson (LessonSpeakers); Schedule > today's lesson > Who's speaking (AttendanceDrawer)",
    "/teacher/recorder/phone": "Record & transcripts > set-up, the phone microphone link opens in a new tab (SetupWizard)",
    "/teacher/transcripts": "redirect kept for old links to Record & transcripts > Transcripts",
    "/teacher/voice-roll-call": "a lesson's voice roll call > breadcrumb 'Voice roll call' (VoiceRollCall)",
    "/teacher/voice-roll-call/:sessionId": "Record & transcripts > recording > Voice roll call, opens in a new tab (DailyRecorder)",
    "/teacher/voice-roll-call/class/:classId": "Voice roll call > Voiceprints by class (VoiceRollCall)",
  },
  teacher: {
    "/students/:id": "Class speaking > a child's name opens their Journey (SpeakingJourney)",
    "/teacher/dashboard": "sidebar Home (/dashboard redirects here)",
    "/games-preview": "Games > Games for home > 'Try these games yourself' (HomeGames)",
    "/board-window/:classId": "Leaderboard > New window (ClassLeaderboardShared); Classroom tools > Leaderboard",
    "/teacher/classes/:id": "Home > a class card (TeacherDashboard)",
    "/teacher/lesson-reports": "Class notes & reports > tab Lesson monitor, for a pilot teacher only (navSections pilotOnly)",
    "/teacher/lesson-report/:sessionId": "Lesson reports > a row (TeacherClassReports); the bell's 'report ready' (NotificationBell)",
    "/teacher/lesson-highlights/:sessionId": "the bell's 'highlights ready' (NotificationBell); the recording bar's 'Highlights ready' line after Stop (SpeakerBarStrip)",
    "/lesson-pack/:sessionId": "a lesson's row on Lesson packs (/lesson-packs); the calendar's lesson drawer (SessionDrawer); the bell's 'Run sheet ready' (NotificationBell); the link in the teacher's Zalo message",
    "/class-report/:sessionId": "redirect kept for shared links; Schedule > lesson > Class report (AttendanceDrawer)",
    "/transcript-matching": "a lesson report > Match transcripts (LessonRecord)",
    "/teacher/speakers/:sessionId": "Who's speaking > a lesson (LessonSpeakers); Schedule > today's lesson > Who's speaking (AttendanceDrawer)",
    "/teacher/recorder/phone": "Record & transcripts > set-up, the phone microphone link opens in a new tab (SetupWizard)",
    "/teacher/transcripts": "redirect kept for old links to Record & transcripts > Transcripts",
    "/teacher/voice-roll-call/:sessionId": "Voice roll call > a lesson (VoiceRollCall); Record & transcripts > recording > Voice roll call (DailyRecorder)",
    "/teacher/voice-roll-call/class/:classId": "Voice roll call > Voiceprints by class (VoiceRollCall)",
  },
  student: {
    "/student/lessons/:id": "Lessons > a lesson (StudentLessons)",
    "/student/lesson-reports": "their own reports are in Lessons (it goes there); another child's: the link at the top of Lessons (StudentLessons)",
    "/student/diagnostic": "Defend my level > 'Open diagnostic check', shown while a diagnostic is set for the child (StudentDefendLevel)",
  },
  family: {},
};
// NOT_FOR[role][route] = why this role does not get it, although the route does not refuse it.
const NOT_FOR = {
  admin: {
    "/teacher/payroll": "admin uses Payroll (/admin?tab=payroll)", "/teacher/attendance": "admin uses Schedule",
    "/teacher/assignments": "admin uses Assignments (/admin?tab=assignments)", "/teacher/journal": "admin uses Journal (/admin?tab=journal)",
    "/teacher/exam-reports": "admin uses Exam Reports (/admin?tab=exam-reports)", "/teacher/level-defense": "admin uses Level Defence (/admin?tab=level-defense)",
    "/teacher/highlights": "admin reviews class highlights in Reception > Class highlights (HighlightsReview); the page is the teacher's upload page",
    "/teacher/leaderboards": "admin uses Classes > class > Leaderboard", "/teacher/classes/:id": "admin uses /admin/classes/:id (palette and Classes)",
  },
  teacher: { "/tuition": "the page refuses a teacher (Tuition.tsx teacher branch)" },
  student: {
    "/schedule": "alias; the student's timetable is /student/dashboard?tab=schedule (My Classes)",
    "/vocabulary": "alias of /student/vocabulary (same component)",
  },
  family: {
    "/student/lessons": "finds the child by students.linked_user_id only: empty for a parent's login",
    "/student/lessons/:id": "finds the child by students.linked_user_id only: empty for a parent's login",
    "/student/my-work": "MyWorkGallery finds the child by students.linked_user_id only: empty for a parent's login",
    "/student/vocabulary": "the word bank is keyed by the signed-in user (useVocabularyStore user_id): a parent sees their own, empty",
    "/vocabulary": "as /student/vocabulary",
    "/schedule": "GlobalCalendar has no family branch; the child's timetable is /student/dashboard?tab=schedule",
    "/student/record": "the child's own recorder",
    "/student/defend-level": "the child's own level test",
    "/student/diagnostic": "the child's own diagnostic test: cefr-diagnostic's student_* actions find the child by students.linked_user_id only",
    "/student/language-support": "the child's Picture Reader",
  },
};
const STUDENT_AREA = (p) => p.startsWith("/student/") || p === "/family/dashboard" || p === "/vocabulary";
// Unguarded staff paths (redirects such as /teacher/transcripts, whose target is guarded).
const STAFF_AREA = (p) => p.startsWith("/teacher/") || p.startsWith("/admin") || p.startsWith("/class-report/") || p === "/transcript-matching";
// Unguarded routes that belong to another role's area.
const AREA_NOT_FOR = {
  admin: (p) => STUDENT_AREA(p),
  teacher: (p) => STUDENT_AREA(p),
  student: (p) => STAFF_AREA(p) || p === "/family/dashboard",
  family: (p) => STAFF_AREA(p),
};

// ---- 1. every route a role may open is offered, contextual (named), public, or explained ----------------
const opts = { admin: [{}], teacher: [{ pilot: true }], student: ["early", "young", "junior", "teen"].map((band) => ({ band, pictureReader: true })), family: [{}] };
for (const role of ROLES) {
  const offered = new Set();
  for (const o of opts[role]) for (const r of G.navRoutes(role, o)) offered.add(r);
  const may = routes.filter((r) => (r.allowed ? r.allowed.includes(role) : !AREA_NOT_FOR[role](r.path)));
  const missing = may.filter((r) => !offered.has(r.path) && !PUBLIC[r.path] && !CONTEXT[role][r.path] && !NOT_FOR[role][r.path]).map((r) => r.path);
  ok(`${role}: every route it may open is in its navigation or named with its entry point`, missing.length === 0, missing);
  const before = may.filter((r) => !PUBLIC[r.path] && !NOT_FOR[role][r.path]).length;
  const inNav = may.filter((r) => offered.has(r.path)).length;
  console.log(`        ${role}: ${inNav} routes in the navigation, ${Object.keys(CONTEXT[role]).length} contextual, of ${before} it may open`);
  // The lists name only real routes the role may open (a stale entry is a lie about reachability).
  const stale = [...Object.keys(CONTEXT[role]), ...Object.keys(NOT_FOR[role])].filter((p) => !routes.some((r) => r.path === p));
  ok(`${role}: the contextual and not-for lists name only routes that exist`, stale.length === 0, stale);
}
ok("public pages exist", Object.keys(PUBLIC).every((p) => routes.some((r) => r.path === p && !r.allowed)), Object.keys(PUBLIC).filter((p) => !routes.some((r) => r.path === p)));

// ---- 2. no entry points at a missing route; 3. none is offered to a role the route refuses ---------------
for (const role of ROLES) {
  for (const o of opts[role]) {
    const dests = G.navDestinations(role, o);
    const dead = dests.filter((d) => !routeFor(d.path)).map((d) => `${d.via}: ${d.path}`);
    ok(`${role}${o.band ? " " + o.band : ""}: every entry opens a route that exists`, dead.length === 0, dead);
    const refused = dests.filter((d) => {
      const r = routeFor(d.path);
      if (!r) return false;
      if (r.allowed) return !r.allowed.includes(role);
      return !!NOT_FOR[role][r.path] || AREA_NOT_FOR[role](r.path);
    }).map((d) => `${d.via}: ${d.path}`);
    ok(`${role}${o.band ? " " + o.band : ""}: no entry is offered that the route refuses or cannot serve`, refused.length === 0, refused);
  }
}

// Round 2: the palettes' deep links (a page's own ?tab= / ?view= / ?sub=) open routes the role may open.
for (const role of ["admin", "teacher"]) {
  const bad = N.PALETTE_SHORTCUTS[role].filter((m) => {
    const r = routeFor(m.path);
    return !r || (r.allowed && !r.allowed.includes(role)) || !!NOT_FOR[role][r.path];
  }).map((m) => m.path);
  ok(`${role}: every palette shortcut opens a route it may open`, bad.length === 0, bad);
}

// C6 ADM (R9-ADMIN carried): Reception's "Open access cards" opens Data > Sign-in accounts by `?sub=users`, a
// sub-view the menu does not list. The address must open a route the admin may open, and Data must read `?sub=users`
// as that tab (an unknown `sub` falls back to the first tab, which would leave the admin on Export and import).
{
  const data = src("src/components/admin/tabs/DataTab.tsx");
  const reception = src("src/components/admin/tabs/ReceptionTab.tsx");
  const r = routeFor("/admin?tab=data&sub=users");
  ok("admin: Reception's access-card link opens a route the admin may open", !!r && (!r.allowed || r.allowed.includes("admin")) && !NOT_FOR.admin[r.path],
    r ? r.path : "no route");
  ok("admin: ?tab=data&sub=users is Data's Sign-in accounts tab (read from the address, drawn as a panel)",
    /\{ value: "users", label: "Sign-in accounts" \}/.test(data) && /params\.get\("sub"\)/.test(data) && /<UnderlineTabsContent value="users"/.test(data) &&
    /to="\/admin\?tab=data&sub=users"/.test(reception));
}

// ---- The owner's findings, one by one ---------------------------------------------------------------------
const adminR = G.navRoutes("admin");
for (const p of ["/classes", "/tuition", "/teacher/resources", "/teacher/vocabulary-audit", "/teacher/speakers", "/teacher/videos", "/admin/enrollment-requests"]) {
  ok(`admin: ${p} has a menu entry`, adminR.has(p));
}
ok("admin: Account & security in the System group and in the account menu",
  G.navDestinations("admin").some((d) => d.path === "/admin?tab=account" && d.via.startsWith("sidebar")) && /\/admin\?tab=account/.test(src("src/components/theme/UserMenu.tsx")));
const teacherR = G.navRoutes("teacher");
for (const p of ["/teacher/speakers", "/teacher/videos", "/teacher/dashboard"]) ok(`teacher: ${p} is in the menu`, teacherR.has(p));
ok("teacher: the Lesson monitor tab only for a pilot teacher", G.navRoutes("teacher", { pilot: true }).has("/teacher/lesson-reports") && !G.navRoutes("teacher", { pilot: false }).has("/teacher/lesson-reports"));
ok("every role's home is called Home", ["admin", "teacher"].every((r) => G.staffPages(r).some((m) => m.label === "Home")) && !G.staffPages("admin").some((m) => m.label === "Dashboard"));

// Sections open their most-used tab.
const tg = N.navGroupsFor("teacher", { pilot: true }).flatMap((g) => g.sections);
ok("Schedule & attendance opens Attendance", N.sectionEntry(tg.find((s) => s.id === "schedule-attendance")) === "/teacher/attendance");
ok("Class notes & reports opens Lesson reports", N.sectionEntry(tg.find((s) => s.id === "class-notes")) === "/teacher/class-reports");
ok("a remembered tab wins, a stale one is ignored",
  N.sectionEntry(tg.find((s) => s.id === "class-notes"), { "class-notes": "/teacher/journal" }) === "/teacher/journal" &&
  N.sectionEntry(tg.find((s) => s.id === "class-notes"), { "class-notes": "/nowhere" }) === "/teacher/class-reports");
ok("Home lights on /teacher/dashboard; Who's speaking on a lesson's page",
  N.sectionOfPath(N.navGroupsFor("teacher"), "/teacher/dashboard")?.id === "/dashboard" &&
  N.sectionOfPath(N.navGroupsFor("teacher"), "/teacher/speakers/abc")?.id === "schedule-attendance");
ok("the recorder stays a single page (no tab strip above a live recording)", tg.find((s) => s.members.some((m) => m.path === "/teacher/recorder"))?.members.length === 1);

// Family.
const fam = G.navDestinations("family");
const famBar = N.FAMILY_NAV.filter((i) => i.place === "bar");
ok("family: the phone bar holds at most five (four and More)", famBar.length + 1 <= 5, famBar.length);
for (const p of ["/family/dashboard", "/student/assignments", "/student/lesson-reports", "/tuition", "/student/journal", "/student/videos"]) {
  ok(`family: ${p} is in the navigation`, fam.some((d) => G.routeOf(d.path) === p));
}
ok("family: schedule and exam reports are the child's dashboard tabs", fam.some((d) => d.path === "/student/dashboard?tab=schedule") && fam.some((d) => d.path === "/student/dashboard?tab=reports"));
ok("family: every label has English and Vietnamese", N.FAMILY_NAV.every((i) => C.navCopy[i.copy]?.en && C.navCopy[i.copy]?.vi), N.FAMILY_NAV.filter((i) => !C.navCopy[i.copy]).map((i) => i.copy));
ok("family: linkActive keeps ?student= on Reports and tells the dashboard tabs apart",
  N.linkActive("/student/lesson-reports", "/student/lesson-reports", "?student=x") &&
  N.linkActive("/student/dashboard?tab=schedule", "/student/dashboard", "?tab=schedule") &&
  !N.linkActive("/student/dashboard?tab=schedule", "/student/dashboard", "?tab=reports"));
const layout = src("src/components/Layout.tsx");
ok("Layout mounts the family navigation for the family role", /role === "family" && <FamilyNav \/>/.test(layout));
ok("FamilyNav draws FAMILY_NAV", /FAMILY_NAV/.test(src("src/components/family/FamilyNav.tsx")));

// Student.
for (const band of ["early", "young", "junior", "teen"]) {
  for (const pictureReader of [false, true]) {
    const allIds = N.studentAll(band, pictureReader).filter((i) => i.id !== "me").map((i) => i.path);
    const desk = G.studentDesktop(band, pictureReader).map((d) => d.path);
    const phone = G.studentPhone(band, pictureReader);
    const tag = `student ${band}${pictureReader ? " (Picture Reader on)" : ""}`;
    ok(`${tag}: the desktop rail keeps every destination`, allIds.every((p) => desk.includes(p)), allIds.filter((p) => !desk.includes(p)));
    ok(`${tag}: the desktop rail has at most eight top-level items`, N.studentRail(N.studentAll(band, pictureReader)).length <= 8);
    ok(`${tag}: the phone bar has at most five buttons`, phone.bar.length <= 5, phone.bar);
    // Round 2: the phone More sheet is drawn in the rail's groups; the parts hold exactly what More holds.
    const moreIds = N.studentMore(band, N.studentAll(band, pictureReader)).map((e) => e.id).sort();
    const partIds = N.studentMoreGroups(band, N.studentAll(band, pictureReader)).flatMap((p) => p.entries.map((e) => e.id)).sort();
    ok(`${tag}: the More sheet's groups hold exactly More's places`, JSON.stringify(moreIds) === JSON.stringify(partIds), { moreIds, partIds });
    const phonePaths = phone.reachable.map((d) => d.path);
    ok(`${tag}: everything is reachable on the phone too`, allIds.every((p) => phonePaths.includes(p)), allIds.filter((p) => !phonePaths.includes(p)));
  }
}
ok("student: money is behind Grown-ups for the younger bands", ["early", "young", "junior"].every((b) => !N.studentAll(b, false).some((i) => i.id === "tuition")) && N.studentAll("teen", false).some((i) => i.id === "tuition"));
ok("student: Picture Reader only when a set is on", !N.studentAll("teen", false).some((i) => i.id === "picture-reader") && N.studentAll("teen", true).some((i) => i.id === "picture-reader"));
ok("student: every nav label exists in the student copy", N.STUDENT_NAV.every((e) => S.studentCopy[e.copy]), N.STUDENT_NAV.filter((e) => !S.studentCopy[e.copy]).map((e) => e.copy));
ok("student: every group label exists in the nav copy", N.STUDENT_RAIL.every((s) => s.kind === "link" || C.navCopy[s.copy]));
ok("student: My Classes is under Me on the desktop as on the phone", N.STUDENT_RAIL.find((s) => s.id === "me")?.ids.includes("schedule") && N.STUDENT_UNDER_ME.includes("schedule"));
ok("student: no group shares its name with an item inside it", N.STUDENT_RAIL.every((s) => s.kind === "link" ||
  !s.ids.some((id) => { const e = N.STUDENT_NAV.find((x) => x.id === id); return e && S.studentCopy[e.copy]?.en.toLowerCase() === C.navCopy[s.copy].en.toLowerCase(); })));
ok("StudentNavBar draws the shared definition", /studentRail\(/.test(src("src/components/student/StudentNavBar.tsx")) && /STUDENT_BAR/.test(src("src/components/student/StudentNavBar.tsx")));

// ---- Links the audit found broken (each must stay gone) ---------------------------------------------------
const bell = src("src/components/NotificationBell.tsx");
ok("bell: no /classes/:id (no such route)", !/navigate\(`\/classes\//.test(bell));
ok("bell: no /journal (no such route)", !/navigate\("\/journal"\)/.test(bell));
// C9 TCH (R12-TEACHER N7): the bell's routes, CLICKED. NotificationBell is rendered (jsdom, a fake client) for a teacher
// of one class; each notification is clicked and the address read from react-router (scripts/pgtest/bell-routes-render.mjs).
{
  const { clickBellRoutes } = await import("./bell-routes-render.mjs");
  const bellRun = await clickBellRoutes(repo);
  const teacherOpens = (href) => { const r = routeFor(href); return !!r && (r.allowed === null || r.allowed.includes("teacher")); };
  ok("bell (clicked): a teacher's bell shows both notifications, unread", bellRun.shown.length === 2 && /2 unread/.test(bellRun.unread ?? ""), bellRun);
  ok("bell (clicked): a class journal's invitation opens the Journal on its class", bellRun.went["n-c9-journal"] === "/teacher/journal?class=cls-c9-sun"
    && teacherOpens(bellRun.went["n-c9-journal"]), bellRun.went);
  ok("bell (clicked): submitted homework opens grading on its class with that work open",
    bellRun.went["n-c9-homework"] === "/teacher/assignments?tab=grade&class=cls-c9-sun&submission=sub-c9-1" && teacherOpens(bellRun.went["n-c9-homework"]), bellRun.went);
  // C9 lead (from C9-TCH): a child's journal carries no class; its invitation is the teacher's own and must show.
  const { BELL_NOTES } = await import("./bell-routes-render.mjs");
  const studentJournalNote = { id: "n-c9-student-journal", type: "journal_collaboration", title: "Journal Collaboration Invitation",
    message: "You have been invited to collaborate on journal: Bảo's progress", journal_id: "jr-c9-2", is_read: false,
    metadata: { role: "viewer", invited_by: "user-c9-owner", class_id: null, student_id: "kid-c9-1", journal_type: "student" } };
  const run2 = await clickBellRoutes(repo, [...BELL_NOTES, studentJournalNote]);
  ok("bell (clicked): a child's journal invitation (no class) is shown", run2.shown.length === 3 && /3 unread/.test(run2.unread ?? ""), run2);
  ok("bell (clicked): ...and opens that child's journal", run2.went["n-c9-student-journal"] === "/teacher/journal?student=kid-c9-1"
    && teacherOpens(run2.went["n-c9-student-journal"]), run2.went);
}
ok("admin alert: enrolment requests open their page", /\/admin\/enrollment-requests/.test(src("src/components/admin/AdminAlerts.tsx")) && !/\?tab=students/.test(src("src/components/admin/AdminAlerts.tsx")));
// Since C1 ADM-CLASSES the Schedule reads ?date= and ?view=; a link may name a day only through those.
ok("payroll calendar: a /schedule link names its day only as ?date=", !/schedule\?(day|d|on)=/.test(src("src/components/teacher/TeacherPayrollCalendar.tsx")));
ok("palette: no ?new=1 (no page reads it)", !/\?new=1/.test(src("src/components/AdminTopBar.tsx")));
ok("'Open the bill' opens the child, not the whole-school list", !/\/tuition\?month=/.test(src("src/lib/checkProblems.ts")));
ok("class fallback sends admins to the directory and teachers to their dashboard", src("src/pages/TeacherClassDetail.tsx").includes('role === "admin" ? "/admin?tab=classes" : "/teacher/dashboard"'));
// One list since checkpoint 10 (src/lib/publicPaths.ts, read by StartupGuard and useAuth; public-paths.test.mjs).
ok("/feedback is public for a signed-out visitor", /PUBLIC_PATHS = \[[^\]]*"\/feedback"/.test(src("src/lib/publicPaths.ts")) && /from "@\/lib\/publicPaths"/.test(src("src/components/StartupGuard.tsx")));
ok("the recorder's phone-microphone address is a link in a new tab", /href="\/teacher\/recorder\/phone" target="_blank" rel="noopener"/.test(src("src/components/recorder/SetupWizard.tsx")));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
