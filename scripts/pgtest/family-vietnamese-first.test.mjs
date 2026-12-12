/**
 * Vietnamese-first on every parent/family screen + good news first in ChildPortrait (App-feel Choice 2).
 *
 * Run with: node scripts/pgtest/family-vietnamese-first.test.mjs
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const requireFromRepo = createRequire(join(REPO, "package.json"));
const { build } = requireFromRepo("esbuild");

const read = (rel) => readFileSync(join(REPO, rel), "utf8");

let pass = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
  } catch (err) {
    console.error(`FAIL ${name}:`, err);
    throw err;
  }
}

function assertBefore(html, first, second, label) {
  const iFirst = html.indexOf(first);
  const iSecond = html.indexOf(second);
  assert.ok(iFirst !== -1, `${label}: missing "${first}" in ${html}`);
  assert.ok(iSecond !== -1, `${label}: missing "${second}" in ${html}`);
  assert.ok(iFirst < iSecond, `${label}: expected "${first}" (${iFirst}) before "${second}" (${iSecond})`);
}

async function bundleComponents() {
  const STUBS = {
    "@/hooks/useAgeBand": `
      export const useAgeBand = () => globalThis.__viFirstBand ?? { viBeneath: true, viFirst: true, band: "junior" };
    `,
    "@/hooks/useAuth": `
      export const useAuth = () => globalThis.__viFirstAuth ?? { user: { id: "parent-1" }, role: "family", loading: false };
    `,
    "@/contexts/StudentProfileContext": `
      export const useStudentProfile = () => ({ studentId: "kid-1", setStudentId: () => {}, isHydrated: true });
    `,
    "@/integrations/supabase/client": `
      export const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }), rpc: async () => ({ data: [], error: null }) };
    `,
    "@/components/fx/Carry": `
      export const carry = (k) => k;
      export const useCarryNavigate = () => () => {};
    `,
    "@/components/fx/Welcome": `
      import { createElement } from "react";
      export function Welcome({ as: Tag = "h2", lines = [], children, className, headingClassName, mark }) {
        return createElement("div", { "data-welcome-hero": "1", className }, mark, createElement(Tag, { className: headingClassName }, lines), children);
      }
    `,
    "@/components/fx/InkCheck": `
      import { createElement } from "react";
      export function InkCheck() { return createElement("span", { "data-ink-check": "1" }); }
    `,
    "@/components/fx/Disclosure": `
      import { createElement } from "react";
      export function Disclosure({ children, open }) { return open ? createElement("div", null, children) : null; }
    `,
    "@/components/fx/motion": `
      export const useMotionLevel = () => "off";
      export const useMotionLocked = () => false;
      export const useLoopSlot = () => false;
      export const useSyncMotionLevel = () => {};
      export const setMotionLevel = () => {};
      export const motionDur = { tab: 0 };
      export const dur = { press: 0, reveal: 0, page: 0, signature: 0, reward: 0 };
      export const ease = [0, 0, 1, 1];
      export const easeDraw = [0, 0, 1, 1];
      export const soft = { duration: 0 };
      export const snappy = { duration: 0 };
      export const reward = { duration: 0 };
    `,
    "@/components/student/ReportClips": `
      export function ReportClips() { return null; }
      export function useReportClips() { return new Map(); }
    `,
    "@/components/aurelia/MediaLightbox": `
      export function MediaLightbox() { return null; }
    `,
    "@/components/arcade/modes": `
      export const MODES = [{ id: "lane_dash", name: "Hushbreakers: Lane Dash", places: ["home"], load: async () => () => null }];
    `,
    "@/pages/StudentLessonReports": `
      export default function StudentLessonReports() { return null; }
    `,
  };

  const out = await build({
    absWorkingDir: REPO,
    stdin: {
      contents: `
        import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { MemoryRouter } from "react-router-dom";
        import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
        import { FamilyBi, biText } from "@/components/family/FamilyBi";
        import { TuitionBi } from "@/components/family/tuition/TuitionCopy";
        import { ThisWeek } from "@/components/family/ThisWeek";
        import { SiblingLinks } from "@/components/family/SiblingLinks";
        import { LeftChildren, LeftOwingNote } from "@/components/family/tuition/LeftChildren";
        import { AttendanceStrip } from "@/components/family/portrait/AttendanceStrip";
        import { ChildPortrait } from "@/components/family/portrait/ChildPortrait";
        import { BiLines } from "@/components/student/band/Bi";
        import { LessonReports } from "@/components/student/LessonReports";
        import { Missions } from "@/components/arcade/home/Missions";
        import { SpeakWords, T } from "@/components/speakGames/text";
        import { familyCopy } from "@/lib/copy/family";

        const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrap = (node) => renderToStaticMarkup(
          createElement(QueryClientProvider, { client: qc },
            createElement(MemoryRouter, null, node)
          )
        );

        export function renderFamilyBi(props) { return wrap(createElement(FamilyBi, props)); }
        export { biText, familyCopy };
        export function renderTuitionBi(props) { return wrap(createElement(TuitionBi, props)); }
        export function renderThisWeek(props) { return wrap(createElement(ThisWeek, props)); }
        export function renderSiblingLinks(props) { return wrap(createElement(SiblingLinks, props)); }
        export function renderLeftChildren(props) { return wrap(createElement(LeftChildren, props)); }
        export function renderLeftOwing(props) { return wrap(createElement(LeftOwingNote, props)); }
        export function renderAttendance(props) { return wrap(createElement(AttendanceStrip, props)); }
        export function renderPortrait(props) { return wrap(createElement(ChildPortrait, props)); }
        export function renderBiLines(band, props) {
          globalThis.__viFirstBand = band;
          return wrap(createElement(BiLines, props));
        }
        export function renderLessonReports(props) {
          return wrap(createElement(LessonReports, props));
        }
        export function renderMissions(props) { return wrap(createElement(Missions, props)); }
        export function renderSpeakT({ vi, viFirst, k }) {
          return wrap(createElement(SpeakWords, { vi, viFirst }, createElement(T, { k })));
        }
      `,
      resolveDir: REPO,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    packages: "external",
    logLevel: "silent",
    jsx: "automatic",
    define: { "import.meta.env": "{}" },
    plugins: [
      {
        name: "vi-first-stubs",
        setup(b) {
          b.onResolve({ filter: /^@\// }, (a) =>
            a.path in STUBS
              ? { path: a.path, namespace: "vi-first-stub" }
              : b.resolve(resolve(REPO, "src", a.path.slice(2)), { resolveDir: a.resolveDir, kind: "import-statement" }),
          );
          b.onLoad({ filter: /.*/, namespace: "vi-first-stub" }, (a) => ({
            contents: STUBS[a.path],
            loader: "jsx",
            resolveDir: REPO,
          }));
        },
      },
    ],
  });

  const dir = mkdtempSync(join(REPO, "node_modules", ".family-vi-first-"));
  const file = join(dir, "bundle.cjs");
  writeFileSync(file, out.outputFiles[0].contents);
  const quiet = console.error;
  console.error = (...a) => {
    if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a);
  };
  try {
    return requireFromRepo(file);
  } finally {
    console.error = quiet;
    rmSync(dir, { recursive: true, force: true });
  }
}

const ui = await bundleComponents();

check("FamilyBi & biText put Vietnamese first and English second (block, inline, vi=false)", () => {
  const blockHtml = ui.renderFamilyBi({ k: "home.retry" });
  assertBefore(blockHtml, '<span lang="vi">Thử lại</span>', "Try again", "FamilyBi block");

  const inlineHtml = ui.renderFamilyBi({ k: "home.retry", inline: true });
  assertBefore(inlineHtml, '<span lang="vi">Thử lại</span>', " · Try again", "FamilyBi inline");

  const enOnlyHtml = ui.renderFamilyBi({ k: "home.retry", vi: false });
  assert.ok(enOnlyHtml.includes("Try again") && !enOnlyHtml.includes("Thử lại"), "FamilyBi vi=false");

  assert.equal(ui.biText("home.retry"), "Thử lại · Try again");
});

check("TuitionBi puts Vietnamese first and honors viVars", () => {
  const blockHtml = ui.renderTuitionBi({
    k: "tuition.none.title",
    vars: { month: "November\u00A02026" },
    viVars: { month: "11/2026" },
  });
  assertBefore(blockHtml, '<span lang="vi">Không có học phí tháng\u00A011/2026</span>', "No tuition charged for November\u00A02026", "TuitionBi block");

  const inlineHtml = ui.renderTuitionBi({ k: "tuition.lead", inline: true });
  assertBefore(inlineHtml, '<span lang="vi">Bảng kê học phí</span>', " · Tuition statement", "TuitionBi inline");
});

check("ThisWeek, SiblingLinks, LeftChildren & AttendanceStrip put Vietnamese first", () => {
  const weekHtml = ui.renderThisWeek({
    fullName: "Nguyễn Minh Khôi",
    latestLessonDate: null,
    attendance: [],
  });
  assertBefore(weekHtml, '<span lang="vi">Tuần này</span>', "This week", "ThisWeek heading");
  assertBefore(weekHtml, "Tuần này Khôi chưa có buổi học nào được điểm danh.", "No lessons have been marked for Khôi yet this week.", "ThisWeek sentence");

  const siblingHtml = ui.renderSiblingLinks({
    kids: [
      { id: "1", full_name: "Nguyễn Minh Khôi", date_of_birth: "2016-01-15" },
      { id: "2", full_name: "Nguyễn Bảo Châu", date_of_birth: "2018-03-10" },
    ],
    currentId: "1",
  });
  assertBefore(siblingHtml, 'aria-label="Các con · Your children"', "tuổi", "SiblingLinks nav");
  assertBefore(siblingHtml, "tuổi</span><span> · Age ", "(<span lang=\"vi\">Đang xem</span> · Viewing)", "SiblingLinks age & viewing");

  const leftHtml = ui.renderLeftChildren({
    kids: [{ id: "3", full_name: "Lê Gia Hân", months: ["2026-10", "2026-09"], owing: "owing" }],
  });
  assertBefore(leftHtml, '<span lang="vi">Hóa đơn tháng 10/2026 và 1 tháng khác</span>', "Bill for October 2026 and 1 more", "LeftChildren latest");
  assertBefore(leftHtml, '<span lang="vi">Còn phải đóng</span>', "Still to pay", "LeftChildren badge");

  const owingHtml = ui.renderLeftOwing({
    kids: [{ id: "3", full_name: "Lê Gia Hân", months: ["2026-10"], owing: "owing" }],
  });
  assertBefore(owingHtml, "Lê Gia Hân, con đã nghỉ học: còn hóa đơn phải đóng", "Lê Gia Hân, who has left: a bill is still to pay", "LeftOwingNote");

  const attHtml = ui.renderAttendance({
    marks: [
      { date: "2026-11-20", status: "Present" },
      { date: "2026-11-22", status: "Absent" },
    ],
    present: 1,
    total: 2,
    name: "Khôi",
  });
  assertBefore(attHtml, '<time dateTime="2026-11-20" lang="vi">', '<span class="block text-hec-caption text-hec-ink-soft">', "AttendanceStrip row date");
  assertBefore(attHtml, '<span lang="vi">Có mặt</span>', "Present", "AttendanceStrip row label");
});

const basePortraitProps = {
  userId: "parent-1",
  marks: [],
  attendanceFailed: false,
  lessonsFailed: false,
  onOpenPoints: () => {},
  onRetry: () => {},
  retrying: false,
};

check("ChildPortrait with cefr=null shows good news first, never 'No approved level yet' in the hero", () => {
  const withPoints = ui.renderPortrait({
    ...basePortraitProps,
    child: {
      id: "k1",
      full_name: "Nguyễn Minh Khôi",
      avatar_url: null,
      cefr: null,
      cefrAt: null,
      total_points: 120,
      level: 3,
      attendance: { present: 0, total: 0 },
      lessons: [],
    },
  });
  assert.ok(!withPoints.includes("No approved level yet"), "must not show 'No approved level yet'");
  assert.ok(!withPoints.includes("Chưa có trình độ được xác nhận"), "must not show missing-level Vietnamese in hero");
  assertBefore(withPoints, "120 điểm", "120 pts", "Hero points badge");
  assertBefore(withPoints, "Khôi đã đạt 120 điểm thưởng ở các lớp.", "Khôi has earned 120 points across all classes.", "Hero points sentence");

  const withAttendance = ui.renderPortrait({
    ...basePortraitProps,
    marks: [{ date: "2026-11-24", status: "Present" }],
    child: {
      id: "k2",
      full_name: "Nguyễn Bảo Châu",
      avatar_url: null,
      cefr: null,
      cefrAt: null,
      total_points: 0,
      attendance: { present: 2, total: 2 },
      lessons: [],
    },
  });
  assert.ok(!withAttendance.includes("No approved level yet"));
  assertBefore(withAttendance, "2 buổi", "2 attended", "Hero attendance badge");
  assertBefore(withAttendance, "Châu đã tham gia 2 buổi học trong 30 ngày qua.", "Châu attended 2 lessons in the last 30 days.", "Hero attendance sentence");

  const withLatestLesson = ui.renderPortrait({
    ...basePortraitProps,
    child: {
      id: "k3",
      full_name: "Lê Minh Anh",
      avatar_url: null,
      cefr: null,
      cefrAt: null,
      total_points: 0,
      attendance: { present: 0, total: 0 },
      lessons: [{ lesson_date: "2026-11-25", title: "Unit 4", summary: "Great speaking today.", homework: "Read page 12" }],
    },
  });
  assert.ok(!withLatestLesson.includes("No approved level yet"));
  assertBefore(withLatestLesson, "Bên dưới có ghi chú mới từ thầy cô.", "A new class note from the teacher is ready below.", "Hero lesson good news");
  assertBefore(withLatestLesson, "Từ lớp học", "From the classroom", "Portrait eyebrow");
  assertBefore(withLatestLesson, "Việc làm ở nhà", "To do at home", "Portrait practice");

  const brandNew = ui.renderPortrait({
    ...basePortraitProps,
    child: {
      id: "k4",
      full_name: "Trần An",
      avatar_url: null,
      cefr: null,
      cefrAt: null,
      total_points: 0,
      attendance: { present: 0, total: 0 },
      lessons: [],
    },
  });
  assert.ok(!brandNew.includes("No approved level yet"));
  assertBefore(brandNew, "An đang bắt đầu hành trình học cùng lớp.", "An is getting started with the class.", "Hero starter good news");
});

check("ChildPortrait still shows approved CEFR level (Vietnamese first) and levelFailed error when applicable", () => {
  const withCefr = ui.renderPortrait({
    ...basePortraitProps,
    child: {
      id: "k5",
      full_name: "Nguyễn Minh Khôi",
      avatar_url: null,
      cefr: "A1 Starters",
      cefrAt: "2026-10-12",
      total_points: 50,
      attendance: { present: 1, total: 1 },
      lessons: [],
    },
  });
  assert.ok(withCefr.includes("A1 Starters"));
  assertBefore(withCefr, "Trình độ được giáo viên xác nhận", "Level approved by the teacher", "Hero approved level");

  const failedLevel = ui.renderPortrait({
    ...basePortraitProps,
    child: {
      id: "k6",
      full_name: "Nguyễn Minh Khôi",
      avatar_url: null,
      cefr: null,
      levelFailed: true,
      total_points: 50,
      attendance: { present: 1, total: 1 },
      lessons: [],
    },
  });
  assertBefore(failedLevel, "Hiện chưa tải được trình độ đã xác nhận.", "The approved level could not be loaded just now.", "Hero err.level");
});

check("BiLines, Missions, SpeakWords/T put Vietnamese first for family and preserve English first for students", () => {
  const familyBi = ui.renderBiLines({ viBeneath: true, viFirst: true, band: "junior" }, { en: "Open", vi: "Mở" });
  assertBefore(familyBi, '<span lang="vi">Mở</span>', "Open", "BiLines family");

  const studentBi = ui.renderBiLines({ viBeneath: true, viFirst: false, band: "early" }, { en: "Open", vi: "Mở" });
  assertBefore(studentBi, "<span>Open</span>", '<span lang="vi"', "BiLines student");

  const missionProps = {
    studentId: "kid-1",
    name: "Khôi",
    cls: { id: "c1", curriculum: "oxford-discover-1" },
    missions: [{ id: "m1", place: "home", classId: "c1", game: "lane_dash", title: "Colors", done: 0 }],
  };
  const mFamily = ui.renderMissions({ ...missionProps, vi: true, viFirst: true });
  assertBefore(mFamily, '<span lang="vi">Nhiệm vụ thầy cô giao</span>', "Missions from your teacher", "Missions family");
  assertBefore(mFamily, '<span lang="vi">Mới</span>', "Chơi", "Missions family badge");

  const mStudent = ui.renderMissions({ ...missionProps, vi: true, viFirst: false });
  assertBefore(mStudent, "<span>Missions from your teacher</span>", '<span lang="vi"', "Missions student");

  const speakFamily = ui.renderSpeakT({ vi: true, viFirst: true, k: "title" });
  assertBefore(speakFamily, '<span lang="vi">Nói và chơi</span>', "Speak &amp; Play", "SpeakWords family");

  const speakStudent = ui.renderSpeakT({ vi: true, viFirst: false, k: "title" });
  assertBefore(speakStudent, "<span>Speak &amp; Play</span>", '<span lang="vi"', "SpeakWords student");
});

check("LessonReports puts Vietnamese first when audience='family' (including unauthenticated /r/ link)", () => {
  globalThis.__viFirstBand = { viBeneath: false, viFirst: false, band: "junior" };
  globalThis.__viFirstAuth = { user: null, role: null, loading: false };
  const emptyFamily = ui.renderLessonReports({ studentId: "kid-1", audience: "family" });
  // While query loads it outputs ReportsSkeleton; source check verifies Bi, SectionTitle, MetChip, AttendanceChip, ReviewQuizLink, BiText/LkText
  assert.ok(emptyFamily.includes("role=\"status\""));

  const src = read("src/components/student/LessonReports.tsx");
  assert.ok(src.includes("const viFirst = audience === \"family\";"));
  assert.ok(src.includes("<span lang=\"vi\" className=\"normal-case\">Lời cô/thầy</span> · From the teacher"));
  assert.ok(src.includes("<span lang=\"vi\" className=\"normal-case\">Cần chú ý</span> · Next focus"));
  assert.ok(src.includes("<span><span lang=\"vi\">Bài ôn tập</span> · Review quiz</span>"));
});

check("All parent shell, copy, and Ivory invariants hold", () => {
  const nav = read("src/components/family/FamilyNav.tsx");
  assert.ok(nav.includes('<span lang="vi">{fill(entry.vi, vars)}</span>'));
  assert.ok(nav.includes('${navCopy["family.nav"].vi} · ${navCopy["family.nav"].en}'));

  const layout = read("src/components/Layout.tsx");
  assert.ok(layout.includes("${familyTitle.vi} · ${familyTitle.en}"));
  assert.ok(layout.includes("{familyTitle ? <span lang=\"vi\">{familyTitle.vi}</span> : shownTitle}"));

  const switcher = read("src/components/ProfileSwitcher.tsx");
  assert.ok(switcher.includes('const isFamily = role === "family";'));
  assert.ok(switcher.includes("familyCopy[\"home.chooseChild\"].vi"));

  const tuition = read("src/pages/Tuition.tsx");
  assert.ok(tuition.includes("<span lang=\"vi\">{stateWords.vi}</span>"));
  assert.ok(tuition.includes("<p lang=\"vi\" className=\"text-hec-body text-hec-ink\">{since.vi}</p>"));

  const portrait = read("src/components/family/portrait/ChildPortrait.tsx");
  assert.ok(!portrait.includes('"portrait.noLevel"'), "portrait.noLevel must not appear in ChildPortrait");
  for (const k of ["portrait.goodNews.points", "portrait.goodNews.attended", "portrait.goodNews.lesson", "portrait.goodNews.ready"]) {
    assert.ok(ui.familyCopy[k].vi && ui.familyCopy[k].draft === true, `${k} has draft Vietnamese`);
  }

  const sd = read("src/pages/StudentDashboard.tsx");
  assert.ok(sd.includes('role === "family" ? <FamilyBi k="childPage.examReports.title"'));

  // Ensure uppercase is never applied to Vietnamese spans in edited family components
  for (const rel of [
    "src/components/family/ThisWeek.tsx",
    "src/components/family/portrait/ChildPortrait.tsx",
  ]) {
    const src = read(rel);
    assert.ok(!/lang="vi"[^>]*uppercase/.test(src), `${rel}: Vietnamese span must never be uppercased`);
  }
});

console.log(`PASS ${pass} cases: Vietnamese first on every parent screen and good news first in ChildPortrait`);
