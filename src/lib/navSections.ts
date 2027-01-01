// The navigation's one definition (pure, no React). A SECTION is one sidebar entry; its member
// pages show a shared tab strip (SectionTabs), so every page keeps its own URL. Icons are
// names here and become components in components/navIcons.ts. Used by Layout (sidebar and
// mobile menu), SectionTabs, CommandPalette, the family navigation (FAMILY_NAV) and the
// reachability graph (src/lib/navGraph.ts, held by scripts/pgtest/navigation-reachability.test.mjs).

import type { NavCopyKey } from "@/lib/copy/navigation";
import type { StudentCopyKey } from "@/lib/copy/student";

export type NavRole = "admin" | "teacher";

export interface NavMember {
  label: string;
  path: string;
  icon: string;
  keywords?: string;
  /** Shown only to a teacher of a lesson-monitor pilot class. */
  pilotOnly?: boolean;
  /**
   * Other pages on which this member is the current one: an exact path, or a prefix ending in "/*"
   * ("Home" goes to /dashboard, which redirects to /teacher/dashboard, where it must still light up).
   */
  alsoOn?: string[];
  /**
   * Also current on its own path whatever the query, as long as this parameter is absent: admin Home is
   * `/admin` and stays lit on `/admin?x=..` but not on `/admin?tab=finance` (R1-ADMIN-HOME minor, round 2).
   */
  currentWithout?: string;
}
export interface NavSection {
  id: string;
  label: string;
  icon: string;
  members: NavMember[];
  /** The member the sidebar entry opens when the person has no remembered tab (default: the first). */
  entry?: string;
}
export interface NavGroup {
  id: string;
  /** No label: the entries are listed without a heading (the teacher's menu). */
  label?: string;
  sections: NavSection[];
}

const one = (label: string, path: string, icon: string, keywords?: string, alsoOn?: string[], currentWithout?: string): NavSection => ({
  id: path, label, icon,
  members: [{ label, path, icon, keywords, ...(alsoOn ? { alsoOn } : {}), ...(currentWithout ? { currentWithout } : {}) }],
});

const OCR = "ocr scan photo vision bulk upload";
const REC = "record recording microphone lapel s500 audio lesson transcript analysis engagement";
const LANG = "picture pictures sentence esl symbols arasaac widgit reader";
const SPEAKERS = "who's speaking speaker tap talk time teaching assistant";
const ROLL_CALL = "voice roll call voiceprint enrol enrolment lark mic voice card";
const GAMES_WORDS = "game games play arcade hushbreakers crew run questions quiz upload spreadsheet template assign home blooket kahoot";
const BOOKS = "flipbook flipbooks lesson decks plays present book";
const VIDEOS = "video homework progress recordings talk";

export const TEACHER_GROUPS: NavGroup[] = [{
  id: "teacher",
  sections: [
    // "Home" in every role (was "Dashboard"); /dashboard sends a teacher to /teacher/dashboard.
    // A teacher's class page is opened from the home's lessons, so it lights Home (R4-TEACHER-DAILY Minor 9).
    one("Home", "/dashboard", "Home", "dashboard", ["/teacher/dashboard", "/teacher/dashboard?*", "/teacher/classes/*"]),
    {
      id: "schedule-attendance", label: "Schedule & attendance", icon: "CalendarDays",
      // The register is what a teacher opens this section for (inventory A4 P3).
      entry: "/teacher/attendance",
      members: [
        { label: "Schedule", path: "/schedule", icon: "CalendarDays", alsoOn: ["/schedule?*"] },
        // ?session= opens a register over the page (the home's main link); the tab stays lit.
        { label: "Attendance", path: "/teacher/attendance", icon: "ListTodo", alsoOn: ["/teacher/attendance?*"] },
        // Today's lessons to tap who is speaking; the per-lesson page lights the same tab.
        { label: "Who's speaking", path: "/teacher/speakers", icon: "MessagesSquare", keywords: SPEAKERS, alsoOn: ["/teacher/speakers/*"] },
        // Each child reads and talks at their Lark mic so the lesson monitor knows their voice (docs/VOICE_ROLL_CALL.md).
        { label: "Voice roll call", path: "/teacher/voice-roll-call", icon: "AudioLines", keywords: ROLL_CALL, alsoOn: ["/teacher/voice-roll-call/*"] },
        // Each lesson's run sheet, teacher's copy and the paper for the start of class (owner, 10 Dec 2026).
        { label: "Lesson packs", path: "/lesson-packs", icon: "Printer", keywords: "run sheet print printer paper quiz homework teacher copy zalo plan", alsoOn: ["/lesson-pack/*"] },
      ],
    },
    {
      id: "assignments", label: "Assignments", icon: "BookOpenCheck",
      members: [
        // The page keeps its own Create / Calendar / Grade tabs in ?tab= (TCH-GRADING); any of them is this tab.
        { label: "Assignments", path: "/teacher/assignments", icon: "BookOpenCheck", keywords: "homework grade grading create calendar", alsoOn: ["/teacher/assignments?*"] },
        { label: "Video homework", path: "/teacher/videos", icon: "Video", keywords: VIDEOS, alsoOn: ["/teacher/videos?*"] },
      ],
    },
    {
      id: "class-notes", label: "Class notes & reports", icon: "NotebookPen",
      // Lesson reports are what this section is opened for (inventory A4 P3).
      entry: "/teacher/class-reports",
      members: [
        { label: "Journal", path: "/teacher/journal", icon: "NotebookPen", alsoOn: ["/teacher/journal?*"] },
        // A lesson's own report page (/teacher/lesson-report/:id, any ?view=) is inside this tab.
        { label: "Lesson reports", path: "/teacher/class-reports", icon: "ClipboardList", alsoOn: ["/teacher/lesson-report/*", "/teacher/class-reports?*"] },
        // Each child's speaking across the recorded lessons of a period (owner, 5 Dec 2026).
        { label: "Class speaking", path: "/teacher/speaking-journey", icon: "AudioLines", keywords: "class speaking journey talk time voice contribution progress", alsoOn: ["/teacher/speaking-journey?*"] },
        // The lesson monitor's own reports: voice groups to name, transcript, talk time (owner, 27 Nov 2026: put it on a tab).
        { label: "Lesson monitor", path: "/teacher/lesson-reports", icon: "FileAudio", keywords: "voices voice groups monitor transcript", pilotOnly: true, alsoOn: ["/teacher/lesson-reports?*"] },
        { label: "Exam reports", path: "/teacher/exam-reports", icon: "FileBarChart2", alsoOn: ["/teacher/exam-reports?*"] },
        { label: "Level defence", path: "/teacher/level-defense", icon: "Scale", keywords: "cefr level defend standardized cambridge ielts" },
      ],
    },
    {
      id: "student-work", label: "Student work", icon: "Images",
      members: [
        { label: "My student works", path: "/teacher/my-student-works", icon: "Images", alsoOn: ["/teacher/my-student-works?*"] },
        { label: "Class highlights", path: "/teacher/highlights", icon: "Film", keywords: "video clip reception tv upload" },
        { label: "Smart upload", path: "/teacher/smart-upload", icon: "ScanText", keywords: OCR, alsoOn: ["/teacher/smart-upload?*"] },
        { label: "Vocabulary audit", path: "/teacher/vocabulary-audit", icon: "Sparkles", alsoOn: ["/teacher/vocabulary-audit?*"] },
      ],
    },
    {
      id: "materials", label: "Teaching materials", icon: "FolderOpen",
      entry: "/teacher/books",
      members: [
        // Opens on today's lesson deck (owner, 1 Dec 2026): the page picks the class and keeps ?view= decks|book|manage.
        { label: "Lesson decks & books", path: "/teacher/books", icon: "BookOpen", keywords: BOOKS, alsoOn: ["/teacher/books?*"] },
        { label: "Resources", path: "/teacher/resources", icon: "FolderOpen", alsoOn: ["/teacher/resources?*"] },
        { label: "Language support", path: "/teacher/language-support", icon: "Languages", keywords: LANG },
        // Every game in one place (Choice 3, 12 Dec 2026): the arcade, Team Showdown, question sets, Teach Pip, and home missions.
        { label: "Games", path: "/teacher/arcade", icon: "Gamepad2", keywords: `${GAMES_WORDS} showdown speak play team fluency`, alsoOn: ["/teacher/speak-games"] },
      ],
    },
    // Kept a single page: the recorder runs during lessons, so no tab strip is drawn above it.
    one("Record & transcripts", "/teacher/recorder", "Mic", REC, ["/teacher/recorder?*", "/teacher/recorder/*"]),
    one("Leaderboard", "/teacher/leaderboards", "Trophy", "points award", ["/teacher/leaderboards?*"]),
    one("Payroll", "/teacher/payroll", "PiggyBank"),
  ],
}];

// The admin menu (shortened from 36 flat sidebar rows to 17 grouped sections using SectionTabs, matching the
// teacher menu). Every single destination is still 1 click away via the top SectionTabs strip (and searchable
// via Cmd/Ctrl+K). Record & transcripts stays a single page so no tab strip renders above a live recording,
// Reports keeps id "/admin?tab=reports" for its CheckBadge, and Account & security stays in System.
export const ADMIN_GROUPS: NavGroup[] = [
  { id: "home", sections: [one("Home", "/admin", "Home", "dashboard overview", ["/admin?tab=overview"], "tab")] },
  {
    id: "people",
    label: "People",
    sections: [
      {
        id: "admin-students-families",
        label: "Students & families",
        icon: "UsersRound",
        entry: "/students",
        members: [
          { label: "Students", path: "/students", icon: "UsersRound", alsoOn: ["/students?*", "/students/*"] },
          { label: "Families", path: "/families", icon: "Building2", alsoOn: ["/families?*", "/families/*"] },
        ],
      },
      one("Teachers", "/teachers", "UserCog", "teaching assistants admins schedule transfer", ["/teachers?*", "/teachers/*"]),
      {
        id: "admin-requests",
        label: "Sign-ups & requests",
        icon: "UserPlus",
        entry: "/admin/enrollment-requests",
        members: [
          // A family asking for a class (ClassCatalog); the admin alert opens this page.
          { label: "Enrolment requests", path: "/admin/enrollment-requests", icon: "UserPlus", keywords: "enrollment request join class approve" },
          // hanoienglish.com's summer camp pre-registration and enquiry form (7 Dec 2026).
          { label: "Website sign-ups", path: "/admin/website-signups", icon: "Inbox", keywords: "summer camp pre-registration website enquiry contact form leads" },
        ],
      },
    ],
  },
  {
    id: "classes",
    label: "Classes & lessons",
    sections: [
      {
        id: "admin-classes-schedule",
        label: "Classes & schedule",
        icon: "School",
        entry: "/admin?tab=classes",
        members: [
          { label: "Classes", path: "/admin?tab=classes", icon: "School", keywords: "class list roster", alsoOn: ["/admin/classes/*"] },
          // The enrolment manager: move a child between classes, end an enrolment.
          { label: "Enrolment changes", path: "/classes", icon: "UserCheck", keywords: "enrolments enrollment enrol enroll manager move or end enrolments class transfer end changes", alsoOn: ["/classes?*"] },
          { label: "Schedule", path: "/schedule", icon: "CalendarDays", keywords: "calendar lessons timetable", alsoOn: ["/schedule?*"] },
        ],
      },
      {
        id: "admin-lesson-reports",
        label: "Lesson reports",
        icon: "ClipboardList",
        entry: "/teacher/class-reports",
        members: [
          { label: "Lesson reports", path: "/teacher/class-reports", icon: "ClipboardList", keywords: "class report lesson report", alsoOn: ["/teacher/lesson-report/*", "/teacher/class-reports?*"] },
          { label: "Who's speaking", path: "/teacher/speakers", icon: "MessagesSquare", keywords: SPEAKERS, alsoOn: ["/teacher/speakers/*"] },
          { label: "Voices", path: "/admin?tab=voices", icon: "AudioLines", keywords: "voiceprints voice groups lesson monitor" },
          { label: "Audit clips", path: "/admin?tab=audit-clips", icon: "FileAudio", keywords: "lesson monitor audit clips" },
        ],
      },
      // Kept a single page: the recorder runs during lessons, so no tab strip is drawn above it.
      one("Record & transcripts", "/teacher/recorder", "Mic", REC, ["/teacher/recorder?*", "/teacher/recorder/*"]),
      {
        id: "admin-learning-work",
        label: "Learning & work",
        icon: "ListTodo",
        entry: "/admin?tab=assignments",
        members: [
          { label: "Assignments", path: "/admin?tab=assignments", icon: "ListTodo", keywords: "homework" },
          { label: "Video homework", path: "/teacher/videos", icon: "Video", keywords: VIDEOS },
          { label: "Student work", path: "/admin/student-work", icon: "Images" },
          { label: "Smart upload", path: "/teacher/smart-upload", icon: "ScanText", keywords: OCR },
          { label: "Vocabulary audit", path: "/teacher/vocabulary-audit", icon: "Sparkles", keywords: "words vocab check" },
          { label: "Journal", path: "/admin?tab=journal", icon: "NotebookPen" },
          { label: "Exam reports", path: "/admin?tab=exam-reports", icon: "FileBarChart2" },
          { label: "Level defence", path: "/admin?tab=level-defense", icon: "Scale", keywords: "cefr level defend standardized" },
        ],
      },
    ],
  },
  {
    id: "materials",
    label: "Materials & desk",
    sections: [
      {
        id: "admin-materials",
        label: "Teaching materials",
        icon: "BookOpen",
        entry: "/teacher/books",
        members: [
          { label: "Lesson decks & books", path: "/teacher/books", icon: "BookOpen", keywords: BOOKS, alsoOn: ["/teacher/books?*"] },
          { label: "Resources", path: "/teacher/resources", icon: "FolderOpen", keywords: "materials files" },
          { label: "Language support", path: "/teacher/language-support", icon: "Languages", keywords: LANG },
          // Run sheets and each lesson's paper, with the printing switches (owner, 10 Dec 2026).
          { label: "Lesson packs", path: "/lesson-packs", icon: "Printer", keywords: "run sheet print printer paper quiz homework teacher copy zalo plan automatic", alsoOn: ["/lesson-pack/*"] },
        ],
      },
      // Every game in one place (Choice 3, 12 Dec 2026): the arcade, Team Showdown, question sets, Teach Pip, and home missions.
      one("Games", "/teacher/arcade", "Gamepad2", `${GAMES_WORDS} showdown speak play team fluency`, ["/teacher/speak-games"]),
      {
        id: "admin-front-desk",
        label: "Front desk",
        icon: "Megaphone",
        entry: "/admin?tab=announcements",
        members: [
          { label: "Announcements", path: "/admin?tab=announcements", icon: "Megaphone" },
          { label: "Reception TV", path: "/admin?tab=reception", icon: "Tv" },
        ],
      },
    ],
  },
  {
    id: "money",
    label: "Money",
    sections: [
      {
        id: "admin-finance-tuition",
        label: "Finance & tuition",
        icon: "PiggyBank",
        entry: "/admin?tab=finance",
        members: [
          { label: "Finance", path: "/admin?tab=finance", icon: "PiggyBank" },
          // The whole-school month list (month and filters kept in the address).
          { label: "Tuition by month", path: "/tuition", icon: "Wallet", keywords: "tuition bills invoices month list", alsoOn: ["/tuition?*"] },
        ],
      },
      one("Payroll", "/admin?tab=payroll", "Receipt"),
      one("Reports", "/admin?tab=reports", "TrendingUp", "checks problems"),
    ],
  },
  {
    id: "system",
    label: "System",
    sections: [
      {
        id: "admin-health-fixes",
        label: "Health & fixes",
        icon: "Wrench",
        entry: "/admin?tab=fix-it",
        members: [
          // Every recent lesson's problem with its reason and the button that fixes it (owner, 8 Dec 2026).
          { label: "Fix it", path: "/admin?tab=fix-it", icon: "Wrench", keywords: "fix it health problems failed upload refused report consent lark mics repair stuck" },
          // The main database (Supabase) and the lesson server (Oracle Cloud): how they are, and their buttons (owner, 9 Dec 2026).
          { label: "Control center", path: "/admin?tab=control-center", icon: "Gauge", keywords: "control center supabase oracle server database restart status memory backup copy vm" },
          { label: "Automation", path: "/admin?tab=automation", icon: "Settings2" },
          { label: "Activity", path: "/admin?tab=activity", icon: "History" },
          { label: "AI actions", path: "/admin?tab=ai-actions", icon: "Bot" },
          { label: "LLM models", path: "/admin?tab=llm-models", icon: "Sparkles", keywords: "llm ai api control models claude anthropic openai gemini astra opus sonnet haiku cost pricing switch mode" },
        ],
      },
      {
        id: "admin-data-sync",
        label: "Data & sync",
        icon: "HardDrive",
        entry: "/admin?tab=data",
        members: [
          { label: "Data", path: "/admin?tab=data", icon: "HardDrive" },
          { label: "Stars sync", path: "/admin?tab=stars-sync", icon: "Plug", keywords: "pixel pal" },
        ],
      },
      // The admin's own profile, passkeys and devices, and the school's bank details (also in the account menu).
      one("Account & security", "/admin?tab=account", "ShieldCheck", "profile passkey device bank vietqr password"),
    ],
  },
];

/**
 * Deep links the command palettes offer beside the menu's pages (round 2): a tab or view a page now keeps in its
 * address (TCH-GRADING `?tab=grade`, Reports `?view=checks`, Finance `?sub=audit`, Teachers `?tab=assistants`,
 * Record & transcripts `?tab=transcripts`). Each opens a route the role may open; the menu entry stays the way in.
 */
export const PALETTE_SHORTCUTS: Record<NavRole, NavMember[]> = {
  teacher: [
    { label: "Grade homework", path: "/teacher/assignments?tab=grade", icon: "BookOpenCheck", keywords: "grading submissions to grade marking" },
    // "Homework calendar" (?tab=calendar) removed: that tab is hidden for teachers since TCH-GRADING round 2 and
    // the address falls back to Create, so the shortcut opened the wrong tab (R1-TEACHER-PAGES m9).
    { label: "Transcripts", path: "/teacher/recorder?tab=transcripts", icon: "FileAudio", keywords: "paste transcript meeting" },
    { label: "Lesson decks", path: "/teacher/books?view=decks", icon: "Layers", keywords: "present deck plays lesson slides" },
    { label: "Class book", path: "/teacher/books?view=book", icon: "BookOpen", keywords: "flipbook book present" },
  ],
  admin: [
    { label: "Checks (Reports > Checks)", path: "/admin?tab=reports&view=checks", icon: "TrendingUp", keywords: "problems bills missing wrong" },
    { label: "Tuition audit (Finance > Audit)", path: "/admin?tab=finance&sub=audit", icon: "PiggyBank", keywords: "reconciliation disputed" },
    { label: "Teaching assistants", path: "/teachers?tab=assistants", icon: "UserCog", keywords: "ta assistants" },
    { label: "Transcripts", path: "/teacher/recorder?tab=transcripts", icon: "FileAudio", keywords: "paste transcript meeting" },
  ],
};

/** True on a Mac, iPhone or iPad, where the palette's key is the command key (round 2: no ⌘K on Windows). */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = nav.userAgentData?.platform || nav.platform || nav.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(p);
}
/** The palette's key as the person's own keyboard shows it. */
export const shortcutLabel = (): string => (isApplePlatform() ? "⌘K" : "Ctrl K");

/** The groups a role sees; a pilot-only member is dropped unless `pilot`, and a section left empty is dropped. */
export function navGroupsFor(role: string | null | undefined, opts: { pilot?: boolean } = {}): NavGroup[] {
  const src = role === "admin" ? ADMIN_GROUPS : role === "teacher" ? TEACHER_GROUPS : [];
  return src
    .map((g) => ({
      ...g,
      sections: g.sections
        .map((s) => ({ ...s, members: s.members.filter((m) => !m.pilotOnly || opts.pilot) }))
        .filter((s) => s.members.length > 0),
    }))
    .filter((g) => g.sections.length > 0);
}

/**
 * A member is current when its path is the page, or (with a ?tab=) the page and every parameter
 * of its query; the page may carry more (`/admin?tab=reports&view=checks` is still Reports).
 */
export const navPathActive = (itemPath: string, pathname: string, search: string) => {
  if (!itemPath.includes("?")) return pathname === itemPath && !search;
  const [path, query] = itemPath.split("?");
  if (pathname !== path) return false;
  const have = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(query)) if (have.get(k) !== v) return false;
  return true;
};

/** An `alsoOn` pattern that is not one page ("/x/*", "/x?*"): never offered as a destination. */
export const isAlsoOnPattern = (p: string) => p.endsWith("/*") || p.endsWith("?*");

/**
 * navPathActive for a member, or one of its `alsoOn` pages ("/x/*" = any page beneath /x, any query;
 * "/x?*" = /x itself with any query), or its own path without its `currentWithout` parameter.
 */
export const memberActive = (m: NavMember, pathname: string, search: string) =>
  navPathActive(m.path, pathname, search) ||
  (!!m.currentWithout && !m.path.includes("?") && pathname === m.path && !new URLSearchParams(search).has(m.currentWithout)) ||
  (m.alsoOn ?? []).some((p) =>
    p.endsWith("/*") ? pathname.startsWith(p.slice(0, -1)) && pathname.length > p.length - 1
      : p.endsWith("?*") ? pathname === p.slice(0, -2)
      : navPathActive(p, pathname, search),
  );

export const sectionIsActive = (s: NavSection, pathname: string, search: string) =>
  s.members.some((m) => memberActive(m, pathname, search));

export const sectionOfPath = (groups: NavGroup[], pathname: string, search = ""): NavSection | undefined =>
  groups.flatMap((g) => g.sections).find((s) => sectionIsActive(s, pathname, search));

export const groupOfPath = (groups: NavGroup[], pathname: string, search = ""): NavGroup | undefined =>
  groups.find((g) => g.sections.some((s) => sectionIsActive(s, pathname, search)));

/** Every page a role can reach by name (the command palette's list). */
export const allMembers = (groups: NavGroup[]): NavMember[] => groups.flatMap((g) => g.sections.flatMap((s) => s.members));

/**
 * Where a sidebar entry goes: the tab the person last used in that section (`remembered`, section id ->
 * member path, kept in this browser by Layout), when it is still one of the section's members; else the
 * section's `entry`; else its first member.
 */
export function sectionEntry(s: NavSection, remembered: Record<string, string> = {}): string {
  const last = remembered[s.id];
  if (last && s.members.some((m) => m.path === last)) return last;
  if (s.entry && s.members.some((m) => m.path === s.entry)) return s.entry;
  return s.members[0].path;
}

// ---------------------------------------------------------------------------------------------------------
// Family navigation (Project Aurelia T11, 29 Nov 2026). A parent had no navigation: 3 of 14 destinations were
// reachable. Every child page here reads the child chosen in the header switcher (StudentProfileContext);
// pages that find the child only through `students.linked_user_id` (Lessons, Lesson detail, My work,
// Vocabulary) show nothing to a parent's login and are deliberately NOT listed (NAVIGATION_STATUS.md).
// `/schedule` is not listed either: its calendar has no family branch; the child's own timetable is the
// student dashboard's schedule tab, which reads the selected child.
//
// place: "bar" = phone bottom bar and the desktop row; "row" = the desktop row from md, phone More;
//        "more" = the desktop row's More menu (at every desktop width since round 2), phone More.

export type FamilyNavPlace = "bar" | "row" | "more";
export interface FamilyNavItem {
  id: string;
  /** Key in src/lib/copy/navigation.ts (English with the Vietnamese beneath). */
  copy: NavCopyKey;
  /** A shorter key for the phone bottom bar only, where a label must be one short word (DESIGN_SYSTEM s.15). */
  barCopy?: NavCopyKey;
  path: string;
  icon: string;
  place: FamilyNavPlace;
}

export const FAMILY_NAV: FamilyNavItem[] = [
  { id: "home", copy: "family.home", path: "/family/dashboard", icon: "Home", place: "bar" },
  { id: "schedule", copy: "family.schedule", path: "/student/dashboard?tab=schedule", icon: "CalendarDays", place: "bar" },
  { id: "homework", copy: "family.homework", path: "/student/assignments", icon: "BookOpenCheck", place: "bar" },
  { id: "reports", copy: "family.reports", barCopy: "family.reports.bar", path: "/student/lesson-reports", icon: "ClipboardList", place: "bar" },
  { id: "tuition", copy: "family.tuition", path: "/tuition", icon: "Wallet", place: "row" },
  // The learning journey (owner, 7 Dec 2026): speaking, milestones and everything a teacher checked, over time.
  { id: "journey", copy: "family.journey", path: "/student/journey", icon: "Sprout", place: "row" },
  // Speaking games (owner, 10 Dec 2026): the parent opens them from the report link and hands the phone over.
  { id: "games", copy: "family.games", path: "/student/games", icon: "Mic", place: "more" },
  { id: "exam-reports", copy: "family.examReports", path: "/student/dashboard?tab=reports", icon: "FileBarChart2", place: "more" },
  { id: "journal", copy: "family.journal", path: "/student/journal", icon: "NotebookPen", place: "more" },
  { id: "videos", copy: "family.videos", path: "/student/videos", icon: "Video", place: "more" },
  { id: "class-gallery", copy: "family.classGallery", path: "/student/class-gallery", icon: "Images", place: "more" },
  { id: "resources", copy: "family.resources", path: "/student/resources", icon: "FolderOpen", place: "more" },
];

/**
 * Is a nav item (path, optionally with a query) the page being shown? With a query, the page and every
 * parameter of the item's query must match (the page may carry more); without one, the page or a page
 * beneath it matches whatever its query (`/student/lesson-reports?student=..` is still Reports).
 */
export function linkActive(itemPath: string, pathname: string, search: string): boolean {
  const [path, query] = itemPath.split("?");
  const here = pathname.replace(/\/+$/, "") || "/";
  if (query) {
    if (here !== path) return false;
    const have = new URLSearchParams(search);
    for (const [k, v] of new URLSearchParams(query)) if (have.get(k) !== v) return false;
    return true;
  }
  return here === path || here.startsWith(path + "/");
}

// ---------------------------------------------------------------------------------------------------------
// Student navigation (pure part; StudentNavBar adds the icons and draws it). The routes are the same for every
// age band; the band decides the form (docs/EXPERIENCE_DESIGN_BRIEF.md G1-G5):
//   phone: a bottom bar of at most five buttons per band, the rest in More (money behind Grown-ups for the
//          three younger bands; what lives under Me stays there);
//   desktop (md+): Home and Homework, then four groups (Learn, My work, Class, Me), then Tuition (teen) or
//          Grown-ups (younger bands). Until 29 Nov 2026 the desktop rail was 16-17 flat labels, which did not fit
//          1280 px; every destination is kept, only grouped (Project Aurelia T11).

export type StudentNavBand = "early" | "young" | "junior" | "teen";
export interface StudentNavEntry {
  id: string;
  copy: StudentCopyKey;
  /** A shorter name for the phone's bottom bar. */
  barCopy?: StudentCopyKey;
  path: string;
}

/** Every destination, in the order the Grown-ups page lists them. */
export const STUDENT_NAV: StudentNavEntry[] = [
  { id: "dashboard", copy: "nav.home", path: "/student/dashboard" },
  { id: "homework", copy: "nav.homework", path: "/student/assignments" },
  // Lessons and class reports are one page for a student (owner, 2 Jan 2027: "put lessons and class reports together").
  { id: "lessons", copy: "nav.lessons", barCopy: "nav.lessons.bar", path: "/student/lessons" },
  { id: "record", copy: "nav.record", path: "/student/record" },
  { id: "schedule", copy: "nav.schedule", path: "/student/dashboard?tab=schedule" },
  { id: "reports", copy: "nav.reports", path: "/student/dashboard?tab=reports" },
  { id: "journal", copy: "nav.journal", path: "/student/journal" },
  { id: "tuition", copy: "nav.tuition", path: "/tuition" },
  { id: "achievements", copy: "nav.achievements", path: "/student/dashboard?tab=achievements" },
  { id: "resources", copy: "nav.resources", path: "/student/resources" },
  { id: "vocabulary", copy: "nav.vocabulary", path: "/student/vocabulary" },
  { id: "mywork", copy: "nav.myWork", path: "/student/my-work" },
  { id: "class-gallery", copy: "nav.classGallery", path: "/student/class-gallery" },
  { id: "videos", copy: "nav.videos", path: "/student/videos" },
  { id: "picture-reader", copy: "nav.pictureReader", path: "/student/language-support" },
  { id: "defend", copy: "nav.defend", path: "/student/defend-level" },
  { id: "journey", copy: "nav.journey", path: "/student/journey" },
  // Speaking games (owner, 10 Dec 2026): games won only by speaking aloud, from the class's own lessons.
  { id: "games", copy: "nav.games", path: "/student/games" },
];

// Two entries that exist only for the younger bands.
export const STUDENT_ME: StudentNavEntry = { id: "me", copy: "nav.me", path: "/student/dashboard?tab=achievements" };
export const STUDENT_GROWNUPS: StudentNavEntry = { id: "grownups", copy: "nav.grownups", path: "/student/dashboard?tab=grownups" };

/** The destinations that live under "Me" for the younger bands (their URLs keep working). */
export const STUDENT_UNDER_ME = ["achievements", "reports", "schedule"];

/**
 * The phone's bottom bar per band, in order; "more" is the More button. At most five (DESIGN_SYSTEM s.15):
 * junior had six (Lessons as well) and moved Lessons into More on 29 Nov 2026.
 */
export const STUDENT_BAR: Record<StudentNavBand, string[]> = {
  early: ["dashboard", "homework", "record", "grownups"],
  young: ["dashboard", "homework", "record", "me", "more"],
  junior: ["dashboard", "homework", "record", "me", "more"],
  teen: ["dashboard", "homework", "lessons", "record", "more"],
};

export type StudentRailSlot =
  | { kind: "link"; id: string }
  | { kind: "group"; id: string; copy: NavCopyKey; ids: string[] };

/** The desktop rail: two links, four groups, the money link. Slots whose destinations are absent drop out. */
export const STUDENT_RAIL: StudentRailSlot[] = [
  { kind: "link", id: "dashboard" },
  { kind: "link", id: "homework" },
  // Round 2 (R1-STUDENT-HOME minor 17): My Classes (schedule) sits under Me on the desktop as it does on the phone
  // (STUDENT_UNDER_ME); class reports are in Lessons since 2 Jan 2027; the "My work" group is "Make".
  { kind: "group", id: "learn", copy: "student.group.learn", ids: ["games", "lessons", "vocabulary", "resources", "picture-reader", "defend"] },
  { kind: "group", id: "make", copy: "student.group.make", ids: ["record", "mywork", "videos", "journal"] },
  { kind: "group", id: "class", copy: "student.group.class", ids: ["class-gallery"] },
  { kind: "group", id: "me", copy: "student.group.me", ids: ["journey", "achievements", "reports", "schedule"] },
  { kind: "link", id: "tuition" },
  { kind: "link", id: "grownups" },
];

/** Every destination this band can see (Picture Reader only once a teacher has switched a set on). */
export function studentAll(band: StudentNavBand, pictureReader: boolean): StudentNavEntry[] {
  const visible = STUDENT_NAV.filter((i) => i.id !== "picture-reader" || pictureReader);
  return band !== "teen" ? [...visible.filter((i) => i.id !== "tuition"), STUDENT_ME, STUDENT_GROWNUPS] : visible;
}

/** What the phone's More sheet holds: everything not on the bar; for the younger bands, not what lives under Me. */
export function studentMore(band: StudentNavBand, all: StudentNavEntry[]): StudentNavEntry[] {
  const bar = STUDENT_BAR[band];
  return all.filter((i) => {
    if (bar.includes(i.id)) return false;
    if (band !== "teen" && (STUDENT_UNDER_ME.includes(i.id) || i.id === "me")) return false;
    return true;
  });
}

/**
 * The phone More sheet in parts, with the desktop rail's group headings (round 2: the teen sheet was a flat list of
 * 13). Entries no group names (Grown-ups, Tuition, a leftover) come first, under no heading. Nothing is added or
 * dropped: the union is exactly studentMore(band, all).
 */
export function studentMoreGroups(band: StudentNavBand, all: StudentNavEntry[]): { copy: NavCopyKey | null; entries: StudentNavEntry[] }[] {
  const more = studentMore(band, all);
  const grouped = new Set<string>();
  const parts: { copy: NavCopyKey | null; entries: StudentNavEntry[] }[] = [];
  for (const s of STUDENT_RAIL) {
    if (s.kind !== "group") continue;
    const entries = more.filter((e) => s.ids.includes(e.id));
    entries.forEach((e) => grouped.add(e.id));
    if (entries.length) parts.push({ copy: s.copy, entries });
  }
  const rest = more.filter((e) => !grouped.has(e.id));
  return rest.length ? [{ copy: null, entries: rest }, ...parts] : parts;
}

/** The desktop rail's slots for this band, with each group holding only what the band can see. */
export function studentRail(all: StudentNavEntry[]): StudentRailSlot[] {
  // "Me" itself is a phone button; on the desktop its destinations are the Me group.
  const ids = all.filter((i) => i.id !== "me").map((i) => i.id);
  const placed = new Set<string>();
  const slots: StudentRailSlot[] = [];
  for (const s of STUDENT_RAIL) {
    if (s.kind === "link") {
      if (ids.includes(s.id)) { slots.push(s); placed.add(s.id); }
    } else {
      const inside = s.ids.filter((id) => ids.includes(id));
      inside.forEach((id) => placed.add(id));
      if (inside.length) slots.push({ ...s, ids: inside });
    }
  }
  // Nothing may be lost: a destination no slot names is listed on its own.
  for (const id of ids) if (!placed.has(id)) slots.push({ kind: "link", id });
  return slots;
}
