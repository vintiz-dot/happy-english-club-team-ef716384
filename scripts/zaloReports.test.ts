// Lesson reports to parents by Zalo: the pure rules of the sender (supabase/functions/_lib/zalo-zns.ts) and the Fix it
// section (src/lib/zaloReports.ts). Owner, 9 Dec 2026.
import { describe, expect, test } from "bun:test";
import {
  PARAMS, PARAM_MAX, cut, makePkce, permissionUrl, readSendAnswer, readTokenAnswer, reportLink, safeRedirect, sendBody,
} from "../supabase/functions/_lib/zalo-zns.ts";
import { ZALO_TEMPLATE_PARAMS, phoneShown, sendStateWords, zaloCallbackFromUrl } from "../src/lib/zaloReports.ts";

describe("the template", () => {
  test("the page and the sender name the same parameters", () => {
    expect([...ZALO_TEMPLATE_PARAMS]).toEqual([...PARAMS]);
  });
  test("every value is a string and fits its limit", () => {
    const b = sendBody({
      id: "t1", student_name: "Nguyễn Hoàng Bảo Anh Thư Ngọc Minh Châu", class_name: "Jupiter", lesson_date: "09/12/2026",
      lesson_title: "Animals and where they live in the wild", phone: "84912345678", token: "a".repeat(32),
    }, "501234");
    expect(b.phone).toBe("84912345678");
    expect(b.template_id).toBe("501234");
    expect(b.tracking_id).toBe("t1");
    for (const k of PARAMS) {
      const v = (b.template_data as Record<string, unknown>)[k];
      expect(typeof v).toBe("string");
      expect([...(v as string)].length).toBeLessThanOrEqual(PARAM_MAX[k]);
    }
    expect(b.template_data.lesson_title.endsWith("…")).toBe(true);
    expect(b.template_data.parent_phone).toBe("0912345678");
  });
  test("an empty lesson title and class still send", () => {
    const b = sendBody({ id: "t", student_name: "An", class_name: "", lesson_date: "01/12/2026", lesson_title: "", phone: "84", token: "x" }, "1");
    expect(b.template_data.lesson_title).toBe("Bài học hôm nay");
    expect(b.template_data.class_name).toBe("HEC");
  });
  test("cut keeps short text and squeezes spaces", () => {
    expect(cut("  a   b ", 10)).toBe("a b");
    expect(cut("abcdef", 4)).toBe("abc…");
  });
  test("the button's link", () => {
    expect(reportLink("https://happy-class-mate.pages.dev/", "abc")).toBe("https://happy-class-mate.pages.dev/r/abc");
  });
});

describe("connecting", () => {
  test("PKCE: a 43-character verifier and its S256 challenge", async () => {
    const { verifier, challenge } = await makePkce(() => new Uint8Array(32));
    expect(verifier).toBe("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    // RFC 7636 style: base64url(sha256(verifier)), no padding
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  test("the permission address carries the app, the return address, the challenge and the state", () => {
    const u = new URL(permissionUrl("123", "https://x.dev/admin", "ch", "st"));
    expect(u.origin + u.pathname).toBe("https://oauth.zaloapp.com/v4/oa/permission");
    expect([u.searchParams.get("app_id"), u.searchParams.get("redirect_uri"), u.searchParams.get("code_challenge"), u.searchParams.get("state")])
      .toEqual(["123", "https://x.dev/admin", "ch", "st"]);
  });
  test("only this app's /admin over https is a return address", () => {
    expect(safeRedirect("https://happy-class-mate.pages.dev/admin")).toBe("https://happy-class-mate.pages.dev/admin");
    expect(safeRedirect("https://happy-class-mate.pages.dev/admin?tab=fix-it")).toBe("https://happy-class-mate.pages.dev/admin");
    expect(safeRedirect("http://happy-class-mate.pages.dev/admin")).toBeNull();
    expect(safeRedirect("https://evil.example/steal")).toBeNull();
    expect(safeRedirect("https://u:p@x.dev/admin")).toBeNull();
    expect(safeRedirect(42)).toBeNull();
  });
  test("a token answer, with Zalo's string lifetimes", () => {
    const t = readTokenAnswer({ access_token: "a", refresh_token: "r", expires_in: "3600" }, 0);
    expect(t).toEqual({ access_token: "a", refresh_token: "r", access_expires_at: new Date(3600_000).toISOString(), refresh_expires_at: new Date(7776000_000).toISOString() });
  });
  test("a refusal says Zalo's words", () => {
    expect(readTokenAnswer({ error: -14019, error_name: "Invalid code verifier" })).toEqual({ error: "Zalo said: Invalid code verifier" });
    expect(readTokenAnswer(null)).toEqual({ error: "Zalo did not give a token" });
  });
});

describe("what Zalo answered", () => {
  test("sent", () => {
    expect(readSendAnswer(200, { error: 0, message: "Success", data: { msg_id: "m1" } })).toMatchObject({ ok: true, msgId: "m1", retry: false });
  });
  test("a token problem is retried and flagged", () => {
    const r = readSendAnswer(200, { error: -124, message: "Access token is invalid" });
    expect(r).toMatchObject({ ok: false, retry: true, tokenProblem: true });
  });
  test("Zalo down or a network fault is retried", () => {
    expect(readSendAnswer(502, {})).toMatchObject({ ok: false, retry: true });
    expect(readSendAnswer(200, "not json")).toMatchObject({ ok: false, retry: true });
  });
  test("a number without Zalo fails at once, in plain words with Zalo's own", () => {
    const r = readSendAnswer(200, { error: -118, message: "Zalo account not existed" });
    expect(r).toMatchObject({ ok: false, retry: false });
    expect(r.why).toBe("This number has no Zalo account, or it is closed (Zalo: Zalo account not existed, code -118)");
  });
  test("an unknown refusal keeps Zalo's words", () => {
    const r = readSendAnswer(200, { error: -999, message: "Something new" });
    expect(r.ok).toBe(false);
    expect(r.why).toContain("Something new");
    expect(r.retry).toBe(false);
  });
});

describe("the Fix it section", () => {
  test("numbers are shown the Vietnamese way", () => {
    expect(phoneShown("84912345678")).toBe("0912 345 678");
    expect(phoneShown("odd")).toBe("odd");
  });
  test("every state has words", () => {
    for (const s of ["sent", "test_sent", "test_skipped", "waiting", "sending", "turned_off", "expired", "failed"]) {
      expect(sendStateWords(s, "live").text).not.toBe(s);
    }
  });
  test("Zalo's return is read only on /admin with a code and state", () => {
    expect(zaloCallbackFromUrl("https://x.dev/admin?code=c&state=s&oa_id=9")).toEqual({ code: "c", state: "s", oa_id: "9" });
    expect(zaloCallbackFromUrl("https://x.dev/admin?code=c")).toBeNull();
    expect(zaloCallbackFromUrl("https://x.dev/student?code=c&state=s")).toBeNull();
  });
});
