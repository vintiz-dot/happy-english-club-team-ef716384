/**
 * Pure helpers for Admin > Fix it > Lesson reports on Zalo (src/components/admin/fixit/ZaloReports.tsx).
 * The template parameter names must match supabase/functions/_lib/zalo-zns.ts PARAMS (zalo-reports.test.ts holds it).
 */

export const ZALO_TEMPLATE_PARAMS = ["student_name", "parent_phone", "class_name", "lesson_date", "lesson_title", "report_link"] as const;

/** 84912345678 -> "0912 345 678" (how a number is typed in Vietnam). Anything else as it came. */
export function phoneShown(p: string): string {
  const m = /^84(\d{3})(\d{3})(\d{3})$/.exec(p);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : p;
}

export type Tone = "success" | "brass" | "neutral" | "danger";

/** What a message's state means, for the list. */
export function sendStateWords(state: string, mode: string | null): { text: string; tone: Tone } {
  switch (state) {
    case "sent": return { text: "Sent to parent", tone: "success" };
    case "test_sent": return { text: "Test sent to you", tone: "success" };
    case "test_skipped": return { text: "Test: not sent (one per lesson)", tone: "neutral" };
    case "waiting": return { text: "Waiting", tone: "brass" };
    case "sending": return { text: mode === "test" ? "Sending test" : "Sending", tone: "brass" };
    case "turned_off": return { text: "Family said no", tone: "neutral" };
    case "expired": return { text: "Not sent", tone: "danger" };
    case "failed": return { text: "Could not send", tone: "danger" };
    default: return { text: state, tone: "neutral" };
  }
}

/** Zalo's return to the Fix it page (?code=..&state=..&oa_id=..), or null. */
export function zaloCallbackFromUrl(href: string): { code: string; state: string; oa_id: string | null } | null {
  try {
    const u = new URL(href);
    const code = u.searchParams.get("code");
    const state = u.searchParams.get("state");
    if (!code || !state || u.pathname !== "/admin") return null;
    return { code, state, oa_id: u.searchParams.get("oa_id") };
  } catch {
    return null;
  }
}
