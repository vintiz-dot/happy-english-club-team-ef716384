/**
 * A parent signs up from their child's lesson report link in one tap (owner, 10 Dec 2026). The pure rules of the
 * page's side; scripts/parentSignup.test.ts holds them. The server's side is the edge function parent-link-signup
 * and migration 20261210170000_parent_link_signup.sql.
 *
 *   - Each browser keeps one random id (`hec.device`), sent with the tap. The server stores only its hash and lets a
 *     child's link sign up a few browsers; the id is how a phone that signed up before is known again.
 *   - The child's link is remembered per child once a visit proved it (`hec.parentLink.<student>`), so the report page
 *     inside the app can still offer "Get an alert for each new report" after the phone is signed in.
 *   - After the sign-in the phone goes to a page INSIDE the app only (a path that starts with one "/"), never to
 *     another site, whatever the address asked for.
 */

export const DEVICE_KEY = "hec.device";
const LINK_PREFIX = "hec.parentLink.";
const TOKEN = /^[0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Store = Pick<Storage, "getItem" | "setItem">;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** This browser's id (32 hex), made the first time. A browser with no storage gets a new one each time. */
export function deviceId(store: Store | null, random: (n: number) => Uint8Array): string {
  try {
    const have = store?.getItem(DEVICE_KEY) ?? "";
    if (TOKEN.test(have)) return have;
  } catch { /* storage refused: fall through */ }
  const made = hex(random(16));
  try { store?.setItem(DEVICE_KEY, made); } catch { /* not kept: the next tap counts as another browser */ }
  return made;
}

export function rememberLink(store: Store | null, studentId: string, token: string): void {
  if (!UUID.test(studentId) || !TOKEN.test(token)) return;
  try { store?.setItem(`${LINK_PREFIX}${studentId.toLowerCase()}`, token); } catch { /* not kept */ }
}

export function rememberedLink(store: Store | null, studentId: string | null | undefined): string | null {
  if (!studentId || !UUID.test(studentId)) return null;
  try {
    const t = store?.getItem(`${LINK_PREFIX}${studentId.toLowerCase()}`) ?? "";
    return TOKEN.test(t) ? t : null;
  } catch {
    return null;
  }
}

/**
 * Signing out: the children's links go from this browser, which the next person may share. `hec.device` stays: it is a
 * random id, and a new one would use up one of the few browsers a child may have.
 */
export function forgetLinks(store: Pick<Storage, "length" | "key" | "removeItem"> | null): void {
  try {
    if (!store) return;
    const names = Array.from({ length: store.length }, (_, i) => store.key(i));
    for (const name of names) if (name?.startsWith(LINK_PREFIX)) store.removeItem(name);
  } catch { /* storage refused: nothing was kept there either */ }
}

/** The child's reports inside the app. */
export function reportsPath(studentId: string): string {
  return `/student/lesson-reports?student=${encodeURIComponent(studentId)}`;
}

/** A page inside the app to open after the sign-in, or the child's reports. Never another site. */
export function nextPath(wanted: string | null | undefined, studentId: string): string {
  const w = (wanted ?? "").trim();
  if (/^\/(?!\/)[A-Za-z0-9\-._~/?=&%]*$/.test(w) && !w.startsWith("/r/") && !w.startsWith("/auth")) return w;
  return reportsPath(studentId);
}

/**
 * What the server answered, named. Two are steps, not failures:
 *   setPin      the family's first sign-up: choose 4 digits (weak: the digits chosen are too easy to guess);
 *   pin         a new phone: give the family's 4 digits (wrong: how many tries are left).
 * The rest end the try:
 *   locked      five wrong PINs: the school resets it (Fix it);
 *   full        link mode only: the link already signed up as many phones as it may;
 *   off         the school switched one-tap sign-up off: sign in the usual way;
 *   noLink      wrong or renewed link;
 *   askSchool   the account cannot be opened from a link (staff, or it could not be made);
 *   wait        too many tries from this connection; minutes when the server said;
 *   tryAgain    the server did not answer or the sign-in token was not taken.
 */
export type SignupFailure =
  | { kind: "setPin"; weak: boolean }
  | { kind: "pin"; wrong: boolean; left: number | null }
  | { kind: "locked" }
  | { kind: "full"; phones: number | null }
  | { kind: "off" }
  | { kind: "noLink" }
  | { kind: "askSchool" }
  | { kind: "wait"; minutes: number | null }
  | { kind: "tryAgain" };

export function signupFailure(status: number | null, body: unknown): SignupFailure {
  const b = (body && typeof body === "object" ? body : {}) as { why?: unknown; phones?: unknown; retryAfter?: unknown; left?: unknown };
  if (status === 429) {
    const s = typeof b.retryAfter === "number" && b.retryAfter > 0 ? b.retryAfter : null;
    return { kind: "wait", minutes: s === null ? null : Math.max(1, Math.ceil(s / 60)) };
  }
  switch (b.why) {
    case "set_pin": return { kind: "setPin", weak: false };
    case "weak_pin": return { kind: "setPin", weak: true };
    case "pin": return { kind: "pin", wrong: false, left: null };
    case "wrong_pin": return { kind: "pin", wrong: true, left: typeof b.left === "number" ? b.left : null };
    case "locked": return { kind: "locked" };
    case "full": return { kind: "full", phones: typeof b.phones === "number" ? b.phones : null };
    case "off": return { kind: "off" };
    case "no_link": return { kind: "noLink" };
    case "ask_school": return { kind: "askSchool" };
    default: return { kind: "tryAgain" };
  }
}

/** The PINs refused when a family chooses one (the server's list, supabase/functions/_lib/parent-pin.ts: keep equal). */
const COMMON_PINS = new Set(["1234", "4321", "0123", "3210", "2345", "5678", "6789", "9876", "1212", "2580", "0852", "1122", "1313", "6969"]);

/** Four digits that are not among the first an outsider would try. */
export function pinIsEasy(pin: string): boolean {
  return /^(\d)\1{3}$/.test(pin) || COMMON_PINS.has(pin);
}

export interface Words { en: string; vi: string }

export function failureWords(f: SignupFailure): Words {
  switch (f.kind) {
    case "setPin":
      return f.weak
        ? { vi: "Mã này dễ đoán quá. Phụ huynh chọn 4 số khác nhé.", en: "Those digits are too easy to guess. Please choose another 4." }
        : { vi: "Phụ huynh chọn 4 số làm mã PIN của gia đình.", en: "Choose 4 digits as your family's PIN." };
    case "pin":
      if (!f.wrong) return { vi: "Nhập mã PIN 4 số của gia đình.", en: "Enter your family's 4-digit PIN." };
      return {
        vi: f.left === null ? "Mã PIN chưa đúng. Phụ huynh thử lại." : `Mã PIN chưa đúng. Còn ${f.left} lần thử.`,
        en: f.left === null ? "That PIN is not right. Please try again." : `That PIN is not right. ${f.left} ${f.left === 1 ? "try" : "tries"} left.`,
      };
    case "locked":
      return {
        vi: "Mã PIN đã bị khóa sau 5 lần nhập sai. Phụ huynh nhắn trường để đặt lại.",
        en: "The PIN is locked after 5 wrong tries. Message the school and we will reset it.",
      };
    case "full":
      return {
        vi: `Đường dẫn này đã dùng để đăng nhập trên ${f.phones ?? "đủ số"} thiết bị. Phụ huynh nhắn trường để mở thêm cho máy này.`,
        en: `This link has already signed in ${f.phones ?? "as many"} phones${f.phones ? "" : " as it may"}. Message the school and we will allow this one.`,
      };
    case "off":
      return {
        vi: "Trường đang tạm tắt đăng nhập bằng một chạm. Phụ huynh đăng nhập bằng tài khoản của con.",
        en: "One-tap sign-in is switched off for now. Please sign in with your child's account.",
      };
    case "noLink":
      return {
        vi: "Đường dẫn này không còn dùng được. Phụ huynh vui lòng xin trường đường dẫn mới.",
        en: "This link does not work any more. Please ask the school for a new one.",
      };
    case "askSchool":
      return {
        vi: "Tài khoản này chưa mở được từ đường dẫn. Phụ huynh nhắn trường để được hỗ trợ.",
        en: "This account cannot be opened from the link. Please message the school.",
      };
    case "wait":
      return {
        vi: f.minutes ? `Có quá nhiều lần thử. Vui lòng thử lại sau ${f.minutes} phút.` : "Có quá nhiều lần thử. Vui lòng thử lại sau ít phút.",
        en: f.minutes ? `Too many tries. Please try again in ${f.minutes} minute${f.minutes === 1 ? "" : "s"}.` : "Too many tries. Please try again in a few minutes.",
      };
    case "tryAgain":
      return {
        vi: "Chưa đăng nhập được. Vui lòng kiểm tra mạng và bấm lại.",
        en: "The sign-in did not go through. Check the connection and tap again.",
      };
  }
}

/** "tháng 10/2026" / "October 2026" from YYYY-MM-DD, or null. */
export function monthYear(date: string | null | undefined): Words | null {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(date ?? "");
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return { en: `${names[month - 1]} ${m[1]}`, vi: `tháng ${month}/${m[1]}` };
}

/** The child's month in plain numbers, for the top of the parent page (parent_link_summary, 20261210170000). */
export interface ParentSummary {
  name: string;
  classes: string[];
  lessons: number;
  monthLessons: number;
  monthPoints: number;
}

/** parent_link_summary's answer, narrowed. Null when it carries no name. */
export function toParentSummary(raw: unknown): ParentSummary | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const name = typeof r.name === "string" ? r.name.trim() : "";
  if (!name) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  return {
    name,
    classes: Array.isArray(r.classes) ? r.classes.filter((c): c is string => typeof c === "string" && !!c.trim()) : [],
    lessons: n(r.lessons),
    monthLessons: n(r.month_lessons),
    monthPoints: n(r.month_points),
  };
}

const SITE = "https://hanoienglish.com";

/** What a parent passes on to a friend: the school, the free trial lesson, the public site. No child, no private link. */
export function inviteText(): string {
  return [
    "Con mình đang học tiếng Anh ở Happy English Club (Đống Đa, Hà Nội). Sau mỗi buổi học mình đều nhận được báo cáo của con.",
    "Bé nhà bạn có thể đến học thử miễn phí:",
    SITE,
  ].join("\n");
}
