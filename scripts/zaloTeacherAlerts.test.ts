// Teacher Zalo Bot alerts for lesson uploads arriving on the server and ready lesson reports.
import { describe, expect, test } from "bun:test";
import {
  lessonAttendanceLink,
  lessonReportLink,
  teacherAlertMessage,
} from "../supabase/functions/_lib/zalo-bot-text.ts";

const SESSION = "11111111-2222-4333-8444-555555555555";
const BASE = "https://user.hanoienglish.com";
const LINK = `${BASE}/teacher/lesson-report/${SESSION}`;

describe("teacher Zalo alerts for uploads and reports", () => {
  test("recording uploaded message includes class, date, time, duration, and lesson link", () => {
    const m = teacherAlertMessage({
      kind: "recording_uploaded",
      className: "Venus",
      lessonDate: "2026-12-14",
      startTime: "17:30:00",
      sessionId: SESSION,
      siteBase: BASE,
      recordingComplete: true,
      hasStudentsMic: true,
      minutes: 88,
    });
    expect(m).toContain("Happy English Club: Lesson recording uploaded to the server for Venus (14/12, 17:30).");
    expect(m).toContain("classroom recording (88 min), students' mic");
    expect(m).toContain(`Lesson page: ${LINK}`);
    expect(m.length).toBeLessThanOrEqual(2000);
  });

  test("recording uploaded message mentions Lark mics if already on server", () => {
    const m = teacherAlertMessage({
      kind: "recording_uploaded",
      className: "Jupiter",
      lessonDate: "2026-12-14",
      startTime: "19:30",
      sessionId: SESSION,
      recordingComplete: true,
      allMics: ["2", "1", "3"],
    });
    expect(m).toContain("classroom recording, Lark mics 1, 2, 3");
    expect(m).toContain("will message you when the lesson report is ready");
  });

  test("Lark mic upload message coalesces multiple mics cleanly and tells teacher it is safe to unplug", () => {
    const m = teacherAlertMessage({
      kind: "lark_uploaded",
      className: "SKY 1",
      lessonDate: "2026-12-14",
      startTime: "17:30",
      sessionId: SESSION,
      recordingComplete: true,
      arrivedMics: ["4", "1", "2", "3"],
      allMics: ["1", "2", "3", "4"],
    });
    expect(m).toContain("Lark mic uploads arrived on the server for SKY 1 (14/12, 17:30).");
    expect(m).toContain("Received on server: Lark mics 1, 2, 3, 4.");
    expect(m).toContain("safe to unplug the transmitters");
    expect(m).toContain(LINK);
  });

  test("late Lark mic upload distinguishes newly arrived mic from all mics held on server", () => {
    const m = teacherAlertMessage({
      kind: "lark_uploaded",
      className: "Mars",
      lessonDate: "2026-12-14",
      startTime: "19:30",
      sessionId: SESSION,
      recordingComplete: false,
      arrivedMics: ["4"],
      allMics: ["1", "2", "3", "4"],
    });
    expect(m).toContain("Just arrived: Lark mic 4. Server now holds: Lark mics 1, 2, 3, 4.");
    expect(m).toContain("Waiting for the classroom recording to finish uploading");
  });

  test("report ready message includes title, voice question count, and review link", () => {
    const m = teacherAlertMessage({
      kind: "report_ready",
      className: "Venus",
      lessonDate: "2026-12-14",
      startTime: "17:30",
      sessionId: SESSION,
      lessonTitle: "Animal Homes",
      rebuild: false,
      voiceQuestions: 3,
    });
    expect(m).toContain("Lesson report is ready to review for Venus (14/12, 17:30).");
    expect(m).toContain("Lesson: Animal Homes");
    expect(m).toContain("3 voice questions are waiting on the page.");
    expect(m).toContain(`Open to check and approve: ${LINK}`);
  });

  test("rebuilt report uses updated wording and omits empty optional lines", () => {
    const m = teacherAlertMessage({
      kind: "report_ready",
      className: "Venus",
      lessonDate: "2026-12-14",
      sessionId: SESSION,
      rebuild: true,
      lessonTitle: "   ",
      voiceQuestions: 0,
    });
    expect(m).toContain("Updated lesson report is ready to review for Venus (14/12).");
    expect(m).not.toContain("Lesson:");
    expect(m).not.toContain("voice question");
    expect(m).toContain(LINK);
  });

  test("unmarked register reminder gives plain reminder and direct attendance link", () => {
    const m = teacherAlertMessage({
      kind: "register_unmarked",
      className: "Stars 2",
      lessonDate: "2026-12-30",
      startTime: "17:30:00",
      sessionId: SESSION,
      siteBase: BASE,
    });
    expect(m).toContain("Happy English Club: Attendance register is not saved yet for Stars 2 (30/12, 17:30).");
    expect(m).toContain(`Open register: ${lessonAttendanceLink(BASE, SESSION)}`);
    expect(m.length).toBeLessThanOrEqual(2000);
  });

  test("never exceeds Zalo 2000 character cap and strips trailing slashes from siteBase", () => {
    expect(lessonReportLink("https://user.hanoienglish.com///", SESSION)).toBe(LINK);
    const huge = teacherAlertMessage({
      kind: "report_ready",
      className: "A".repeat(400),
      lessonDate: "2026-12-14",
      sessionId: SESSION,
      lessonTitle: "T".repeat(4000),
    });
    expect(huge.length).toBeLessThanOrEqual(2000);
    expect(huge).toContain(LINK);
  });
});
