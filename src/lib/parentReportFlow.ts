/**
 * Pure state, ordering and homework-status rules for the rebuilt parent lesson report flow
 * (owner, 21 Dec 2026). Zero React and zero app imports so node tests run it directly.
 *
 * Natural brand-affinity & loyalty order (single active guide slot above the Homework card):
 *   1. In-app browser (Zalo / Facebook) -> open in Safari / Chrome first (in-app browsers block
 *      both Home Screen install and Web Push, and drop persistent sessions).
 *   2. iPhone / iPad Safari (not opened from Home Screen yet) -> show the translated Add to Home
 *      Screen animation FIRST (unless the parent chose to skip for this visit). On iOS, Safari
 *      and the Home Screen icon have separate storage, so installing first prevents entering the
 *      4-digit PIN twice AND puts the HEC icon on the parent's Home Screen.
 *   3. Not logged into the app yet (on Android/Desktop/installed iPhone icon, or after skipping
 *      iPhone install) -> Step 1: Open the HEC app (1 tap + 4-digit PIN).
 *   4. Logged in, notifications not enabled yet -> Step 2: Turn on notifications (1-tap Web Push
 *      when supported, translated Home Screen animation if skipped earlier, or Zalo Bot backup).
 *   5. Both done -> "none" (zero onboarding clutter; Homework sits right at #1!).
 */

export type GuideStep =
  | "open-in-browser"
  | "add-to-home-screen"
  | "app-login"
  | "turn-on-alerts"
  | "zalo-bot"
  | "blocked"
  | "none";

export type AlertsStepLike =
  | "open-in-browser"
  | "add-to-home-screen"
  | "turn-on"
  | "blocked"
  | "unsupported";

export interface HomeworkStatusInfo {
  status: "graded" | "submitted" | "pending" | string;
  grade: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
  dueDate: string | null;
  title: string | null;
}

export interface LastHomeworkScore {
  homeworkId: string;
  title: string;
  grade: string;
  gradedAt: string | null;
  dueDate: string | null;
}

export interface ReportFlowState {
  hasAppLogin: boolean;
  thisDeviceKnown: boolean;
  pushPhones: number;
  zaloConnected: number;
  lastHomeworkScore: LastHomeworkScore | null;
  homeworkStatuses: Record<string, HomeworkStatusInfo>;
}

export const EMPTY_FLOW_STATE: ReportFlowState = {
  hasAppLogin: false,
  thisDeviceKnown: false,
  pushPhones: 0,
  zaloConnected: 0,
  lastHomeworkScore: null,
  homeworkStatuses: {},
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanStr = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s || null;
};
const countInt = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** Narrow parent_link_report_state / get_student_report_homework_state safely. */
export function parseReportFlowState(raw: unknown): ReportFlowState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY_FLOW_STATE;
  const r = raw as Record<string, unknown>;

  let lastHomeworkScore: LastHomeworkScore | null = null;
  if (r.last_homework_score && typeof r.last_homework_score === "object" && !Array.isArray(r.last_homework_score)) {
    const l = r.last_homework_score as Record<string, unknown>;
    const id = cleanStr(l.homework_id);
    const grade = cleanStr(l.grade);
    const title = cleanStr(l.title);
    if (id && UUID.test(id) && grade) {
      lastHomeworkScore = {
        homeworkId: id,
        title: title ?? "Homework",
        grade,
        gradedAt: cleanStr(l.graded_at),
        dueDate: cleanStr(l.due_date)?.slice(0, 10) ?? null,
      };
    }
  }

  const homeworkStatuses: Record<string, HomeworkStatusInfo> = {};
  if (r.homework_statuses && typeof r.homework_statuses === "object" && !Array.isArray(r.homework_statuses)) {
    for (const [key, val] of Object.entries(r.homework_statuses as Record<string, unknown>)) {
      if (!UUID.test(key) || !val || typeof val !== "object" || Array.isArray(val)) continue;
      const v = val as Record<string, unknown>;
      homeworkStatuses[key.toLowerCase()] = {
        status: cleanStr(v.status) ?? "pending",
        grade: cleanStr(v.grade),
        submittedAt: cleanStr(v.submitted_at),
        gradedAt: cleanStr(v.graded_at),
        dueDate: cleanStr(v.due_date)?.slice(0, 10) ?? null,
        title: cleanStr(v.title),
      };
    }
  }

  return {
    hasAppLogin: r.has_app_login === true,
    thisDeviceKnown: r.this_device_known === true,
    pushPhones: countInt(r.push_phones),
    zaloConnected: countInt(r.zalo_connected),
    lastHomeworkScore,
    homeworkStatuses,
  };
}

export interface GuideInput {
  /** Device push/browser status from alertsSetup(). */
  alertsStep: AlertsStepLike | null;
  /** Inside Zalo / Facebook / Instagram in-app browser. */
  inApp: boolean;
  /** Parent already signed into the app (or viewing inside the signed-in portal). */
  signedIn: boolean;
  /** Server knows at least one phone/PIN has signed up for this child before. */
  hasAppLogin: boolean;
  /** Whether one-tap sign-up is turned on by the school ("off" hides app-login card). */
  signupMode: "off" | "link" | "pin";
  /** Whether this phone currently has Web Push turned on for this child. */
  thisPhoneAlertsOn: boolean;
  /** Total phones receiving Web Push for this child. */
  pushPhones: number;
  /** Total Zalo chats receiving Zalo Bot reports for this child. */
  zaloConnected: number;
  /** Whether the school currently has the free Zalo Bot switched on. */
  zaloBotOn: boolean;
  /** Whether the parent explicitly skipped the iPhone Add to Home Screen step for this visit. */
  skippedInstall: boolean;
  /** Signed-in staff previewing a family link never gets login/install prompts. */
  isStaff: boolean;
}

/** Pick the single highest-value guidance card for this parent right now. */
export function resolveGuideStep(input: GuideInput): GuideStep {
  if (input.isStaff) return "none";

  const alertsReady = input.thisPhoneAlertsOn || input.zaloConnected > 0;
  const appReady = input.signedIn || input.hasAppLogin;
  const canSignup = !input.signedIn && input.signupMode !== "off";

  // Inside Zalo/Facebook: guide out to Safari/Chrome FIRST so Home Screen install, login & alerts all work.
  if (input.alertsStep === "open-in-browser" && input.inApp && !alertsReady) {
    return "open-in-browser";
  }

  // On iPhone/iPad Safari (not standalone yet): show translated Add to Home Screen animation FIRST
  // before app sign-up so the parent creates their PIN inside the Home Screen icon once instead of twice.
  if (
    input.alertsStep === "add-to-home-screen" &&
    !input.skippedInstall &&
    !input.thisPhoneAlertsOn
  ) {
    return "add-to-home-screen";
  }

  // Step 1: Parents who haven't logged into the app before are guided to open the app FIRST.
  if (!appReady && canSignup) {
    return "app-login";
  }

  // Step 2: Parents who haven't turned on notifications yet are guided next.
  if (!alertsReady) {
    if (input.alertsStep === "turn-on") return "turn-on-alerts";
    if (input.alertsStep === "open-in-browser") return "open-in-browser";
    if (input.alertsStep === "add-to-home-screen") return "add-to-home-screen";
    if (input.zaloBotOn) return "zalo-bot";
    if (input.alertsStep === "blocked") return "blocked";
    return "none";
  }

  // Both app login and notifications are set up: zero onboarding clutter, Homework sits at #1.
  return "none";
}

/** Which compact onboarding progress badge to show ("Step 1/2" vs "Step 2/2"), or null. */
export function guideProgress(
  step: GuideStep,
  input: Pick<GuideInput, "signedIn" | "hasAppLogin" | "thisPhoneAlertsOn" | "zaloConnected">,
): { current: 1 | 2; total: 2; vi: string; en: string } | null {
  if (step === "none" || step === "blocked") return null;
  const appDone = input.signedIn || input.hasAppLogin;
  if (step === "app-login" || step === "open-in-browser") {
    return appDone
      ? { current: 2, total: 2, vi: "Bước 2/2 · Bật thông báo", en: "Step 2 of 2 · Turn on alerts" }
      : { current: 1, total: 2, vi: "Bước 1/2 · Mở ứng dụng", en: "Step 1 of 2 · Open the app" };
  }
  if (step === "add-to-home-screen") {
    return appDone
      ? { current: 2, total: 2, vi: "Bước 2/2 · Cài biểu tượng & bật TB", en: "Step 2 of 2 · Add icon & alerts" }
      : { current: 1, total: 2, vi: "Bước 1/2 · Thêm vào màn hình chính", en: "Step 1 of 2 · Add to Home Screen" };
  }
  return { current: 2, total: 2, vi: "Bước 2/2 · Bật thông báo", en: "Step 2 of 2 · Turn on alerts" };
}

export interface MergedHomeworkItem {
  homeworkId: string | null;
  title: string;
  dueDate: string | null;
  isReviewQuiz: boolean;
  status: "graded" | "submitted" | "overdue" | "pending";
  grade: string | null;
}

export interface ReportHomeworkInput {
  homework: Array<{ homeworkId: string | null; title: string; dueDate: string | null }>;
  reviewHomeworkId: string | null;
}

/** Deduplicated homework list for the active lesson, merged with live submission status & grades. */
export function pickTopHomework(
  report: ReportHomeworkInput,
  statuses: Record<string, HomeworkStatusInfo> = {},
  todayIso?: string,
): MergedHomeworkItem[] {
  const today = todayIso ?? new Date().toISOString().slice(0, 10);
  const seen = new Set<string>();
  const out: MergedHomeworkItem[] = [];

  const toItem = (
    homeworkId: string | null,
    fallbackTitle: string,
    fallbackDue: string | null,
    isReviewQuiz: boolean,
  ): MergedHomeworkItem => {
    const key = homeworkId ? homeworkId.toLowerCase() : null;
    const info = key ? statuses[key] : undefined;
    const rawStatus = info?.status ?? "pending";
    const dueDate = fallbackDue ?? info?.dueDate ?? null;
    const isOverdue =
      rawStatus !== "graded" &&
      rawStatus !== "submitted" &&
      dueDate !== null &&
      /^\d{4}-\d{2}-\d{2}/.test(dueDate) &&
      dueDate.slice(0, 10) < today;
    const status: MergedHomeworkItem["status"] =
      rawStatus === "graded"
        ? "graded"
        : rawStatus === "submitted"
          ? "submitted"
          : isOverdue
            ? "overdue"
            : "pending";
    return {
      homeworkId,
      title: fallbackTitle || info?.title || (isReviewQuiz ? "Review quiz" : "Homework"),
      dueDate,
      isReviewQuiz,
      status,
      grade: info?.grade ?? null,
    };
  };

  for (const h of report.homework) {
    const k = h.homeworkId?.toLowerCase();
    if (k) {
      if (seen.has(k)) continue;
      seen.add(k);
    }
    const isQuiz = !!report.reviewHomeworkId && k === report.reviewHomeworkId.toLowerCase();
    out.push(toItem(h.homeworkId, h.title, h.dueDate, isQuiz));
  }

  if (report.reviewHomeworkId) {
    const rk = report.reviewHomeworkId.toLowerCase();
    if (!seen.has(rk)) {
      seen.add(rk);
      const info = statuses[rk];
      out.push(toItem(report.reviewHomeworkId, info?.title ?? "Bài ôn tập nhanh · Review quiz", info?.dueDate ?? null, true));
    }
  }

  return out;
}

export function formatHomeworkStatus(
  status: MergedHomeworkItem["status"],
  grade: string | null,
): { vi: string; en: string; tone: "success" | "brass" | "danger" | "neutral" } {
  switch (status) {
    case "graded":
      return grade
        ? { vi: `Đã chấm · ${grade}`, en: `Graded · ${grade}`, tone: "success" }
        : { vi: "Đã chấm", en: "Graded", tone: "success" };
    case "submitted":
      return { vi: "Đã nộp", en: "Submitted", tone: "success" };
    case "overdue":
      return { vi: "Quá hạn", en: "Past due", tone: "danger" };
    default:
      return { vi: "Chưa làm", en: "To do", tone: "brass" };
  }
}

/** Browser helper: compute SHA-256 hex for device id without leaking raw id. */
export async function sha256Hex(value: string): Promise<string | null> {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) return null;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}
