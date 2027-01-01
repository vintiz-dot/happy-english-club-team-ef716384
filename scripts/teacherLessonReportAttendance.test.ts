/**
 * Page & helper tests for Task 3: Approval with today's register
 * (src/pages/TeacherLessonReportReview.tsx, src/hooks/useLessonReport.ts, src/lib/lessonReportApproval.ts).
 *
 * Covers all 7 required cases on the rendered TeacherLessonReportReview page (and useLessonRecords):
 *   1. Nothing changed: no diff banner, approved as today;
 *   2. Present changed to Absent after the draft: refused (both when live attendance already differs on load and
 *      when clicking Approve hits PT409 ATTENDANCE_CHANGED), shows who changed from what to what and one button,
 *      "Use the register";
 *   3. "Use the register", then approve: goes through, now-absent child handled as page handles an absent child today
 *      (marked Absent, unticked / excluded from p_students), and every teacher comment, highlight, photo caption and
 *      quiz question stays identical character by character;
 *   4. A child added to the register later (and a child removed from the register): refused until "Use the register";
 *   5. A second approval of a report that is already approved follows the same rule;
 *   6. Every pair of spellings that mean the same: not refused, no diff banner shown;
 *   7. A teacher of another class (42501): still shown as refusal ("The report was not approved"), never misread as
 *      ATTENDANCE_CHANGED.
 * Made-up names only (Ruby, Leo, Bobby, Daisy).
 */

import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { build, stop } from "esbuild";

setDefaultTimeout(30_000);
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ApprovalMod from "../src/lib/lessonReportApproval";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const Approval = ApprovalMod as Record<string, any>;

async function buildPageBundle() {
  const fixtures: Record<string, string> = {
    "@/hooks/useLessonReport": `
      import { useSyncExternalStore } from "react";

      const getStore = () => window.__testStore;
      const subscribe = (fn) => {
        const s = getStore();
        s.subs.add(fn);
        return () => s.subs.delete(fn);
      };

      export const useApprovedReport = () => {
        const data = useSyncExternalStore(subscribe, () => getStore().approved);
        return {
          data,
          isSuccess: true,
          isPending: false,
          isError: false,
          isFetching: false,
          isFetchedAfterMount: true,
          dataUpdatedAt: getStore().at,
          refetch: async () => ({ data: getStore().approved }),
        };
      };

      export const useReadApprovalNow = () => async () => getStore().approved;
      export const useReadApproverName = () => async (id) => (getStore().approverNames ?? {})[id] ?? null;
      export const useReadWorkspaceAgain = () => () => { getStore().workspaceRefreshes += 1; };

      export const useLessonInfo = () => {
        const data = useSyncExternalStore(subscribe, () => getStore().lesson);
        return { data, isLoading: false, isError: false, isSuccess: true, isFetching: false, refetch: async () => ({ data }) };
      };

      export const useLessonRecords = () => {
        const data = useSyncExternalStore(subscribe, () => getStore().records);
        return {
          data,
          isError: false,
          isFetching: false,
          refetch: async () => {
            const s = getStore();
            s.attendanceReads += 1;
            if (s.nextRecords) {
              s.records = s.nextRecords;
              s.nextRecords = null;
              s.emit();
            }
            return { data: s.records };
          },
          readAttendanceNow: async () => {
            const s = getStore();
            s.attendanceReads += 1;
            if (s.nextRecords) {
              s.records = s.nextRecords;
              s.nextRecords = null;
              s.emit();
            }
            return s.records?.attendance ?? null;
          },
        };
      };

      export const useApproveReport = () => ({
        isPending: false,
        mutateAsync: async (v) => {
          const s = getStore();
          s.approveCalls.push(JSON.parse(JSON.stringify(v)));
          if (typeof s.onApproveRpc === "function") {
            return await s.onApproveRpc(v, s);
          }
          const nextApproved = {
            id: "lr-1",
            approved_at: "2027-01-01T12:30:00Z",
            approved_by: "teacher-1",
            review_homework_id: v.args.p_quiz ? "hw-1" : null,
            photo_ids: v.args.p_photo_ids ?? [],
          };
          s.approved = nextApproved;
          s.emit();
          return {
            report_id: "lr-1",
            homework_id: nextApproved.review_homework_id,
            approved_at: "2027-01-01T12:30:00+00:00",
          };
        },
      });

      export const useBuildDraft = () => ({ isPending: false, mutateAsync: async () => ({ status: "building", run: 2 }) });
      export const useWriteChildParts = () => ({ isPending: false, mutateAsync: async () => ({ status: "building", run: 2 }) });
      export const useChildPartsFreshness = () => ({ data: null });
      export const useLessonDraft = (id) => {
        const draftBody = useSyncExternalStore(subscribe, () => getStore().draftBody);
        return {
          data: {
            status: "ready",
            session_id: id,
            run: 1,
            body: draftBody,
            model: "test-model",
            error: null,
            started_at: "2027-01-01T10:00:00Z",
            finished_at: "2027-01-01T10:02:00Z",
          },
          isLoading: false,
          error: null,
          isFetching: false,
          refetch: async () => ({}),
        };
      };
      export const useLessonReportTeacherCan = () => ({ data: true });
      export const useLessonPhotos = () => {
        const photos = useSyncExternalStore(subscribe, () => getStore().photos);
        return { data: photos };
      };
    `,
    "@/hooks/useLessonChildTaps":
      "const data = {}; export const useLessonChildTaps = () => ({ taps: { data, isError: false, isFetching: false, refetch: async () => ({ data }) }, save: { mutate: () => {} } });",
    "@/hooks/useAuth": "export const useAuth = () => ({ user: { id: 'teacher-1' }, role: 'teacher' });",
    "@/components/Layout": "export default ({ children }) => children;",
    "@/components/lessonReports/ClassReportDownload":
      "export const useClassReportDownload = () => ({ busy: false, run: async () => {}, progress: null, stageRef: null, failure: null }); export const ReportStage = () => null; export const DownloadFailed = () => null; export const downloadBusyLabel = () => 'Downloading…';",
    "@/components/lessonReports/LessonPhotoCapture": "export default () => null;",
    "@/components/lessonReports/LessonPlanPicker": "export default () => null;",
    "@/components/lessonReports/QuizLevelPanel": "export default () => null;",
    "@/components/lessonReports/FamilyReach": "export const FamilyReach = () => null;",
    "@/components/lessonWorkspace/LessonWorkspace":
      "export const LessonLifecycleChip = ({ approvalUnchecked }) => approvalUnchecked ? <span data-chip-unchecked=\"\" /> : null; export const LessonWorkspace = ({ report }) => report;",
  };

  const out = await build({
    absWorkingDir: repo,
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty" },
    plugins: [
      {
        name: "t3-page-fixtures",
        setup(b) {
          b.onResolve({ filter: /^@\// }, ({ path }) => (path in fixtures ? { path, namespace: "t3fix" } : undefined));
          b.onLoad({ filter: /.*/, namespace: "t3fix" }, ({ path }) => ({
            contents: fixtures[path],
            resolveDir: repo,
            loader: "tsx",
          }));
        },
      },
    ],
    stdin: {
      resolveDir: repo,
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { MemoryRouter, Route, Routes } from "react-router-dom";
        import Page from "@/pages/TeacherLessonReportReview";
        createRoot(document.getElementById("app")!).render(
          <MemoryRouter initialEntries={["/teacher/lesson-report/ses-1?view=report"]}>
            <Routes><Route path="/teacher/lesson-report/:sessionId" element={<Page />} /></Routes>
          </MemoryRouter>
        );
      `,
    },
  });
  return out.outputFiles[0].text;
}

const BASE_DRAFT = {
  schema: "hec-lesson-report/1",
  lesson: {
    title: "Ocean habitats",
    title_vi: "Môi trường biển",
    summary: "We practised describing sea animals in full sentences.",
    summary_vi: "Cả lớp luyện mô tả sinh vật biển bằng câu hoàn chỉnh.",
  },
  objectives: [
    { text: "Name six sea creatures", text_vi: "Kể tên 6 sinh vật biển", met: "yes", evidence: "t=25" },
    { text: "Use can and cannot", text_vi: "Dùng can và cannot", met: "partly", evidence: "t=80" },
  ],
  students: [
    {
      student_id: "kid-ruby",
      highlight: "Ruby said “A seahorse can hide in the coral!” clearly.",
      highlight_vi: "Ruby nói “A seahorse can hide in the coral!” rất rõ.",
      focus_next: "Keep practising plural -s.",
      focus_next_vi: "Tiếp tục luyện âm cuối -s.",
      work_ids: [],
      points: 5,
      attendance: "Present",
      name_moments: [],
    },
    {
      student_id: "kid-leo",
      highlight: "Leo joined the choral drill.",
      highlight_vi: "Leo tham gia đọc đồng thanh.",
      focus_next: "Practise sea creature flashcards.",
      focus_next_vi: "Ôn thẻ từ sinh vật biển.",
      work_ids: [],
      points: 2,
      attendance: "Present",
      name_moments: [],
    },
    {
      student_id: "kid-bobby",
      highlight: "Bobby answered two reef questions accurately.",
      highlight_vi: "Bobby trả lời đúng hai câu hỏi về rạn san hô.",
      focus_next: "Arrive on time for warm-up.",
      focus_next_vi: "Đến đúng giờ cho phần khởi động.",
      work_ids: [],
      points: 4,
      attendance: "Late",
      name_moments: [],
    },
  ],
  photos: [
    {
      photo_id: "photo-1",
      share: true,
      caption: "Whiteboard reef chart — 'can / cannot' (exact!)",
      caption_vi: "Sơ đồ bảng — 'can / cannot'",
    },
  ],
  quiz: {
    title: "Ocean review — Unit 4",
    questions: [
      {
        id: "q1",
        kind: "choice",
        prompt: "A dolphin ___ swim very fast.",
        prompt_vi: "Cá heo ___ bơi rất nhanh.",
        options: ["can", "cannot", "is"],
        answer: "can",
        explain: "Dolphins swim fast.",
        explain_vi: "Cá heo bơi nhanh.",
        objective: 1,
      },
    ],
  },
};

let pageCode = "";
const openDoms: JSDOM[] = [];

beforeAll(async () => {
  pageCode = await buildPageBundle();
});

afterEach(() => {
  while (openDoms.length) {
    try { openDoms.pop()?.window.close(); } catch { /* ignore */ }
  }
});

afterAll(() => {
  stop();
});

interface OpenOptions {
  draftBody?: unknown;
  approved?: any;
  attendance?: { student_id: string; status: string }[] | null;
  names?: Record<string, string>;
  enrolled?: string[];
  nextRecords?: any;
  onApproveRpc?: (v: any, store: any) => Promise<any>;
}

async function openPage(opts: OpenOptions = {}) {
  const dom = new JSDOM('<div id="app"></div>', {
    url: "https://hec.test/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  openDoms.push(dom);
  const w = dom.window as any;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.HTMLElement.prototype.scrollIntoView = function () { w.__scrolled = this.id || this.tagName; };
  w.HTMLElement.prototype.hasPointerCapture = () => false;
  w.scrollTo = () => {};
  w.structuredClone = (v: unknown) => structuredClone(v);

  const names = opts.names ?? { "kid-ruby": "Ruby", "kid-leo": "Leo", "kid-bobby": "Bobby" };
  const enrolled = opts.enrolled ?? Object.keys(names);
  const attendance = opts.attendance === undefined
    ? [
        { student_id: "kid-ruby", status: "Present" },
        { student_id: "kid-leo", status: "Present" },
        { student_id: "kid-bobby", status: "Late" },
      ]
    : opts.attendance;

  const store: any = {
    at: 1,
    subs: new Set<() => void>(),
    emit() {
      this.at += 1;
      this.subs.forEach((fn: () => void) => fn());
    },
    approved: opts.approved ?? null,
    lesson: {
      id: "ses-1",
      class_id: "cls-1",
      date: "2027-01-01",
      start_time: "17:30:00",
      end_time: "19:00:00",
      status: "Held",
      class_name: "Jupiter",
    },
    draftBody: structuredClone(opts.draftBody ?? BASE_DRAFT),
    photos: [{ id: "photo-1", storage_path: "cls-1/ses-1/p1.jpg", kind: "whiteboard", caption: "Board", uploaded_by: "teacher-1", created_at: "2027-01-01T10:00:00Z", url: "https://hec.test/p1.jpg" }],
    records: { names, enrolled, workOwner: {}, attendance },
    nextRecords: opts.nextRecords ?? null,
    attendanceReads: 0,
    workspaceRefreshes: 0,
    approveCalls: [] as any[],
    onApproveRpc: opts.onApproveRpc ?? null,
  };
  w.__testStore = store;
  w.eval(pageCode);

  const doc = w.document as Document;
  const until = async <T>(read: () => T | null | false | undefined, ms = 800): Promise<T | null> => {
    const end = Date.now() + ms;
    do {
      const v = read();
      if (v) return v as T;
      await new Promise((r) => setTimeout(r, 15));
    } while (Date.now() < end);
    return null;
  };

  await until(() => (doc.querySelector('input[aria-label="Title"]') as HTMLInputElement | null)?.value === "Ocean habitats");

  const buttons = (label: string) =>
    [...doc.querySelectorAll("button")].filter((b) => b.textContent?.trim() === label) as HTMLButtonElement[];

  const press = async (label: string, within?: string) => {
    const scope = within ? doc.querySelector(within) : doc;
    const btn = [...(scope?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent?.trim() === label && !(b as HTMLButtonElement).disabled,
    ) as HTMLButtonElement | undefined;
    btn?.click();
    await new Promise((r) => setTimeout(r, 35));
    return !!btn;
  };

  const setField = async (ariaLabel: string, value: string) => {
    const el = doc.querySelector(`[aria-label="${ariaLabel}"]`) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) throw new Error(`Missing field ${ariaLabel}`);
    const proto = el.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new w.Event("input", { bubbles: true }));
    el.dispatchEvent(new w.Event("change", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 25));
  };

  return { dom, w, doc, store, until, buttons, press, setField };
}

describe("Task 3: TeacherLessonReportReview live attendance & 'Use the register'", () => {
  test("1. nothing changed: no attendance diff shown, approves cleanly as today", async () => {
    const p = await openPage();
    expect(p.buttons("Use the register").length).toBe(0);

    const pressed = await p.press("Approve and share with families");
    expect(pressed).toBe(true);
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    await p.press("Approve and share", '[role="alertdialog"]');
    await p.until(() => p.store.approveCalls.length === 1);

    expect(p.store.approveCalls.length).toBe(1);
    expect(p.store.approveCalls[0].args.p_students.map((s: any) => [s.student_id, s.part.attendance])).toEqual([
      ["kid-ruby", "Present"],
      ["kid-leo", "Present"],
      ["kid-bobby", "Late"],
    ]);
  });

  test("2 & 3. Present changed to Absent after draft: refused (live & PT409), shows diff + one 'Use the register' button, then approves keeping comments/highlights/photos/quiz character by character", async () => {
    // Scenario A: page loaded while Leo was Present, teacher types exact comments/edits, meanwhile register changes Leo -> Absent,
    // and clicking Approve receives PT409 ATTENDANCE_CHANGED from the database.
    const p = await openPage({
      nextRecords: {
        names: { "kid-ruby": "Ruby", "kid-leo": "Leo", "kid-bobby": "Bobby" },
        enrolled: ["kid-ruby", "kid-leo", "kid-bobby"],
        workOwner: {},
        attendance: [
          { student_id: "kid-ruby", status: "Present" },
          { student_id: "kid-leo", status: "Absent" },
          { student_id: "kid-bobby", status: "Late" },
        ],
      },
      onApproveRpc: async (_v, s) => {
        if (s.approveCalls.length === 1) {
          throw {
            code: "PT409",
            message: "ATTENDANCE_CHANGED: 1 child differs from the attendance register for this lesson",
            details: null,
            hint: null,
          };
        }
        const nextApproved = {
          id: "lr-1",
          approved_at: "2027-01-01T12:35:00Z",
          approved_by: "teacher-1",
          review_homework_id: "hw-1",
          photo_ids: ["photo-1"],
        };
        s.approved = nextApproved;
        s.emit();
        return { report_id: "lr-1", homework_id: "hw-1", approved_at: "2027-01-01T12:35:00+00:00" };
      },
    });

    const exactRubyComment = "Ruby's reef sentences were spot-on — keep reading pp. 14–16! 🐠  (two spaces & symbols)";
    const exactBobbyComment = "Bobby answered bravely; let's review 'can't' vs 'cannot' before Thursday.";
    const exactRubyHighlight = "Ruby said “A seahorse can hide in the coral — even from sharks!” clearly.";
    const exactPhotoCaption = "Whiteboard reef chart — 'can / cannot' (edited & preserved 100%!)";
    const exactQuizPrompt = "A dolphin ___ swim very fast through coral reefs.";

    await p.setField("Your comment for this family, Ruby", exactRubyComment);
    await p.setField("Your comment for this family, Bobby", exactBobbyComment);
    await p.setField("Highlight, Ruby", exactRubyHighlight);
    await p.setField("Caption, photo 1", exactPhotoCaption);
    await p.setField("Question, question 1", exactQuizPrompt);

    // First Approve attempt hits PT409 ATTENDANCE_CHANGED -> re-reads register, closes dialog, shows diff + one "Use the register" button
    await p.press("Approve and share with families");
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    await p.press("Approve and share", '[role="alertdialog"]');

    const bannerReady = await p.until(() => p.buttons("Use the register").length > 0 && !p.doc.querySelector('[role="alertdialog"]'));
    expect(bannerReady).toBeTruthy();
    expect(p.store.attendanceReads).toBeGreaterThanOrEqual(1);
    // Exactly ONE button labeled "Use the register"
    expect(p.buttons("Use the register").length).toBe(1);

    const pageText = p.doc.body.textContent ?? "";
    expect(pageText).toContain("Nothing was sent.");
    expect(pageText).toContain("Leo");
    expect(pageText).toMatch(/Leo[\s\S]{0,60}Present[\s\S]{0,20}Absent/);

    // Pressing Approve while attendance still differs does NOT open the confirm dialog or send another RPC
    await p.press("Approve and share with families");
    expect(p.doc.querySelector('[role="alertdialog"]')).toBeNull();
    expect(p.store.approveCalls.length).toBe(1);

    // Click "Use the register"
    await p.press("Use the register");
    await p.until(() => p.buttons("Use the register").length === 0);

    // Leo is now Absent and handled just as the page handles an absent child today: unticked ("Left out: this family gets no part.")
    expect(p.doc.body.textContent ?? "").toContain("Left out: this family gets no part.");
    const leoCheckbox = p.doc.querySelector('[aria-label="Include Leo"]');
    expect(leoCheckbox?.getAttribute("aria-checked") ?? leoCheckbox?.getAttribute("data-state")).toMatch(/false|unchecked/);

    // Every comment, highlight, photo caption and quiz question on the page is character-by-character identical
    expect((p.doc.querySelector('[aria-label="Your comment for this family, Ruby"]') as HTMLTextAreaElement).value).toBe(exactRubyComment);
    expect((p.doc.querySelector('[aria-label="Your comment for this family, Bobby"]') as HTMLTextAreaElement).value).toBe(exactBobbyComment);
    expect((p.doc.querySelector('[aria-label="Highlight, Ruby"]') as HTMLTextAreaElement).value).toBe(exactRubyHighlight);
    expect((p.doc.querySelector('[aria-label="Caption, photo 1"]') as HTMLInputElement).value).toBe(exactPhotoCaption);
    expect((p.doc.querySelector('[aria-label="Question, question 1"]') as HTMLInputElement).value).toBe(exactQuizPrompt);

    // Now approve: goes through cleanly!
    await p.press("Approve and share with families");
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    await p.press("Approve and share", '[role="alertdialog"]');
    await p.until(() => p.store.approveCalls.length === 2);

    const sentArgs = p.store.approveCalls[1].args;
    // Absent Leo is omitted from p_students (so no family part or message goes out for Leo)
    expect(sentArgs.p_students.map((s: any) => s.student_id)).toEqual(["kid-ruby", "kid-bobby"]);
    const sentRuby = sentArgs.p_students.find((s: any) => s.student_id === "kid-ruby").part;
    const sentBobby = sentArgs.p_students.find((s: any) => s.student_id === "kid-bobby").part;
    expect(sentRuby.teacher_comment).toBe(exactRubyComment.trim());
    expect(sentBobby.teacher_comment).toBe(exactBobbyComment.trim());
    expect(sentRuby.highlight).toBe(exactRubyHighlight);
    expect(sentArgs.p_class_part.photo_captions["photo-1"].caption).toBe(exactPhotoCaption);
    expect(sentArgs.p_quiz.questions[0].prompt).toBe(exactQuizPrompt);
  });

  test("4. a child added to the register later (and a child removed): shown in diff, refused until 'Use the register', then approved", async () => {
    const p = await openPage({
      names: { "kid-ruby": "Ruby", "kid-leo": "Leo", "kid-bobby": "Bobby", "kid-daisy": "Daisy" },
      enrolled: ["kid-ruby", "kid-bobby", "kid-daisy"],
      attendance: [
        { student_id: "kid-ruby", status: "Present" },
        { student_id: "kid-bobby", status: "Late" },
        { student_id: "kid-daisy", status: "Present" }, // Daisy added to register later; Leo removed from register
      ],
    });

    const found = await p.until(() => p.buttons("Use the register").length === 1);
    expect(found).toBeTruthy();
    const text = p.doc.body.textContent ?? "";
    expect(text).toContain("Daisy");
    expect(text).toContain("Leo");

    // Approve is blocked before "Use the register"
    await p.press("Approve and share with families");
    expect(p.doc.querySelector('[role="alertdialog"]')).toBeNull();
    expect(p.store.approveCalls.length).toBe(0);

    // Click "Use the register" -> Daisy added as Present, removed Leo dropped
    await p.press("Use the register");
    await p.until(() => p.buttons("Use the register").length === 0);

    await p.press("Approve and share with families");
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    await p.press("Approve and share", '[role="alertdialog"]');
    await p.until(() => p.store.approveCalls.length === 1);

    expect(p.store.approveCalls[0].args.p_students.map((s: any) => [s.student_id, s.part.attendance])).toEqual([
      ["kid-ruby", "Present"],
      ["kid-bobby", "Late"],
      ["kid-daisy", "Present"],
    ]);
  });

  test("5. second approval of an already-approved report follows the same rule", async () => {
    const firstApprovedAt = "2027-01-01T11:00:00Z";
    const p = await openPage({
      approved: {
        id: "lr-1",
        approved_at: firstApprovedAt,
        approved_by: "teacher-1",
        review_homework_id: "hw-1",
        photo_ids: ["photo-1"],
      },
      attendance: [
        { student_id: "kid-ruby", status: "Present" },
        { student_id: "kid-leo", status: "Excused" }, // changed from Present to Excused after first approval
        { student_id: "kid-bobby", status: "Late" },
      ],
    });

    const found = await p.until(() => p.buttons("Use the register").length === 1);
    expect(found).toBeTruthy();
    expect(p.doc.body.textContent ?? "").toMatch(/Leo[\s\S]{0,60}Present[\s\S]{0,20}Excused/);

    // Clicking "Use the register" updates attendance and marks the report changed so it can be re-approved
    await p.press("Use the register");
    await p.until(() => p.buttons("Use the register").length === 0);

    await p.press("Approve again");
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    // Reopened approved report uses "Replace what families see"
    const confirmed = (await p.press("Replace what families see", '[role="alertdialog"]'))
      || (await p.press("Approve again", '[role="alertdialog"]'));
    expect(confirmed).toBe(true);
    await p.until(() => p.store.approveCalls.length === 1);

    expect(p.store.approveCalls[0].expectedApprovedAt).toBe(firstApprovedAt);
    expect(p.store.approveCalls[0].args.p_students.map((s: any) => [s.student_id, s.part.attendance])).toEqual([
      ["kid-ruby", "Present"],
      ["kid-leo", "Excused"],
      ["kid-bobby", "Late"],
    ]);
  });

  test("6. every pair of spellings that mean the same: no diff banner shown and helper matches meaning, not spelling", async () => {
    expect(typeof Approval.canonicalAttendance).toBe("function");
    expect(Approval.canonicalAttendance("Present")).toBe("present");
    expect(Approval.canonicalAttendance("present")).toBe("present");
    expect(Approval.canonicalAttendance("In class")).toBe("present");
    expect(Approval.canonicalAttendance(undefined, true)).toBe("present");
    expect(Approval.canonicalAttendance("Late")).toBe("late");
    expect(Approval.canonicalAttendance("came a little late")).toBe("late");
    expect(Approval.canonicalAttendance("tardy")).toBe("late");
    expect(Approval.canonicalAttendance("Excused")).toBe("excused");
    expect(Approval.canonicalAttendance("Absent (excused)")).toBe("excused");
    expect(Approval.canonicalAttendance("absent_excused")).toBe("excused");
    expect(Approval.canonicalAttendance("Absent")).toBe("absent");
    expect(Approval.canonicalAttendance("unexcused")).toBe("absent");
    expect(Approval.canonicalAttendance(undefined, false)).toBe("absent");
    expect(Approval.canonicalAttendance("unknown")).toBeNull();

    const lowercaseDraft = structuredClone(BASE_DRAFT);
    lowercaseDraft.students[0].attendance = "present";
    lowercaseDraft.students[1].attendance = "Absent (excused)";
    lowercaseDraft.students[2].attendance = "came a little late";

    const p = await openPage({
      draftBody: lowercaseDraft,
      attendance: [
        { student_id: "kid-ruby", status: "Present" },
        { student_id: "kid-leo", status: "Excused" },
        { student_id: "kid-bobby", status: "Late" },
      ],
    });
    expect(p.buttons("Use the register").length).toBe(0);
  });

  test("7. a teacher of another class (42501): still shown as refusal, never misread as ATTENDANCE_CHANGED", async () => {
    expect(typeof Approval.isAttendanceChanged).toBe("function");
    expect(Approval.isAttendanceChanged({ code: "42501", message: "Only a teacher of this class or an admin can approve its lesson report" })).toBe(false);
    expect(Approval.isAttendanceChanged({ code: "PT409", message: "APPROVAL_CHANGED: stale" })).toBe(false);
    expect(Approval.isAttendanceChanged({ code: "PT409", message: "REGISTER_NOT_SAVED: save first" })).toBe(false);
    expect(Approval.isAttendanceChanged({ code: "PT409", message: "ATTENDANCE_CHANGED: 1 child differs" })).toBe(true);

    const p = await openPage({
      onApproveRpc: async () => {
        throw {
          code: "42501",
          message: "Only a teacher of this class or an admin can approve its lesson report",
          details: null,
          hint: null,
        };
      },
    });

    await p.press("Approve and share with families");
    await p.until(() => p.doc.querySelector('[role="alertdialog"]'));
    await p.press("Approve and share", '[role="alertdialog"]');
    await p.until(() => p.doc.body.textContent?.includes("The report was not approved"));

    expect(p.buttons("Use the register").length).toBe(0);
    expect(p.doc.body.textContent ?? "").toContain("The report was not approved");
  });

  test("8. useLessonRecords in src/hooks/useLessonReport.ts reads live attendance rows for the lesson and exposes readAttendanceNow", () => {
    const hookSrc = readFileSync(resolve(repo, "src/hooks/useLessonReport.ts"), "utf8");
    expect(hookSrc).toMatch(/from\("attendance"\)/);
    expect(hookSrc).toMatch(/readAttendanceNow/);
  });
});
