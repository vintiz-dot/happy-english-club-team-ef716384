import { describe, expect, test } from "bun:test";
import {
  formatHomeworkStatus,
  guideProgress,
  parseReportFlowState,
  pickTopHomework,
  resolveGuideStep,
  type GuideInput,
} from "../src/lib/parentReportFlow";

const baseGuide: GuideInput = {
  alertsStep: "turn-on",
  inApp: false,
  signedIn: false,
  hasAppLogin: false,
  signupMode: "pin",
  thisPhoneAlertsOn: false,
  pushPhones: 0,
  zaloConnected: 0,
  zaloBotOn: true,
  skippedInstall: false,
  isStaff: false,
};

describe("parent report flow onboarding order", () => {
  test("Zalo in-app browser hands off to Safari/Chrome first", () => {
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "open-in-browser", inApp: true })).toBe("open-in-browser");
  });

  test("iPhone Safari shows translated Add to Home Screen animation FIRST before login", () => {
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "add-to-home-screen" })).toBe("add-to-home-screen");
    // Skipping install gracefully falls back to Step 1: app login
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "add-to-home-screen", skippedInstall: true })).toBe("app-login");
  });

  test("Android/Desktop/installed iPhone guides app login first, then notifications", () => {
    expect(resolveGuideStep(baseGuide)).toBe("app-login");
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: false })).toBe("turn-on-alerts");
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: true })).toBe("turn-on-alerts");
    // Once both app login and notifications are set up (even on /r/:token when signedIn is false), onboarding disappears
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: false, thisPhoneAlertsOn: true })).toBe("none");
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: false, zaloConnected: 1 })).toBe("none");
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: true, thisPhoneAlertsOn: true })).toBe("none");
    expect(resolveGuideStep({ ...baseGuide, hasAppLogin: true, signedIn: true, zaloConnected: 1 })).toBe("none");
  });

  test("signed-in parent who skipped iPhone install still gets Home Screen animation for alerts", () => {
    expect(
      resolveGuideStep({ ...baseGuide, alertsStep: "add-to-home-screen", signedIn: true, hasAppLogin: true, skippedInstall: true }),
    ).toBe("add-to-home-screen");
  });

  test("unsupported browser falls back to Zalo Bot when enabled, else hides guide", () => {
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "unsupported", signedIn: true, hasAppLogin: true })).toBe("zalo-bot");
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "unsupported", signedIn: true, hasAppLogin: true, zaloBotOn: false })).toBe("none");
  });

  test("staff preview never triggers login or install cards", () => {
    expect(resolveGuideStep({ ...baseGuide, alertsStep: "add-to-home-screen", isStaff: true })).toBe("none");
  });

  test("progress badge numbers stay 1/2 before app login and 2/2 after", () => {
    expect(guideProgress("app-login", baseGuide)?.current).toBe(1);
    expect(guideProgress("add-to-home-screen", baseGuide)?.current).toBe(1);
    expect(guideProgress("add-to-home-screen", { ...baseGuide, hasAppLogin: true })?.current).toBe(2);
    expect(guideProgress("turn-on-alerts", { ...baseGuide, signedIn: true })?.current).toBe(2);
    expect(guideProgress("none", baseGuide)).toBeNull();
  });
});

describe("report flow state parsing and homework merging", () => {
  const HW1 = "11111111-1111-4111-8111-111111111111";
  const QUIZ = "22222222-2222-4222-8222-222222222222";

  test("parseReportFlowState narrows safely and ignores bad shapes", () => {
    const parsed = parseReportFlowState({
      has_app_login: true,
      this_device_known: false,
      push_phones: 2,
      zalo_connected: 1,
      last_homework_score: { homework_id: HW1, title: "WB p.42", grade: "4/5", graded_at: "2026-12-20T09:00:00Z", due_date: "2026-12-23" },
      homework_statuses: {
        [HW1]: { status: "graded", grade: "4/5", due_date: "2026-12-23", title: "WB p.42" },
        "not-a-uuid": { status: "graded", grade: "10" },
      },
    });
    expect(parsed.hasAppLogin).toBe(true);
    expect(parsed.pushPhones).toBe(2);
    expect(parsed.zaloConnected).toBe(1);
    expect(parsed.lastHomeworkScore?.grade).toBe("4/5");
    expect(Object.keys(parsed.homeworkStatuses)).toEqual([HW1.toLowerCase()]);
  });

  test("pickTopHomework deduplicates review quiz and computes overdue/graded status", () => {
    const items = pickTopHomework(
      {
        homework: [
          { homeworkId: HW1, title: "WB p.42", dueDate: "2026-12-19" },
          { homeworkId: QUIZ, title: "Past simple quiz", dueDate: "2026-12-23" },
        ],
        reviewHomeworkId: QUIZ,
      },
      {
        [HW1]: { status: "pending", grade: null, submittedAt: null, gradedAt: null, dueDate: "2026-12-19", title: "WB p.42" },
        [QUIZ]: { status: "graded", grade: "5/5", submittedAt: null, gradedAt: null, dueDate: "2026-12-23", title: "Past simple quiz" },
      },
      "2026-12-21",
    );
    expect(items).toHaveLength(2);
    expect(items[0].status).toBe("overdue");
    expect(items[1].status).toBe("graded");
    expect(items[1].isReviewQuiz).toBe(true);
    expect(formatHomeworkStatus(items[1].status, items[1].grade)).toEqual({
      vi: "Đã chấm · 5/5",
      en: "Graded · 5/5",
      tone: "success",
    });
    expect(formatHomeworkStatus("overdue", null).tone).toBe("danger");
  });
});
