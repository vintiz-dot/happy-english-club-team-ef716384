/**
 * "Add this page to the Home Screen", on an iPhone: which steps a parent's own phone needs (owner, 10 Dec 2026: "check
 * the type and version of iphone being used and make sure the steps match what's in the animation"). Pure;
 * scripts/parentSignup.test.ts holds it. The clips are drawn by components/parent/HomeScreenScene from these steps.
 *
 * WHY: an iPhone shows a web page's alerts only once the page is on the Home Screen (iOS 16.4 and later), and where
 * the "Add to Home Screen" button is has moved twice. From Apple's iPhone User Guide, "Add a website icon to your
 * Home Screen" (read 10 Dec 2026, the iOS 26 and iOS 27 editions) and the iOS 18 layout before it:
 *   - iOS 27:  the Page Menu button (three lines, at the left of the address bar) > Share > scroll the list >
 *              Add to Home Screen > Add;
 *   - iOS 26:  the More button (three dots, at the right of the address bar) > Share > scroll > Add to Home Screen > Add;
 *   - iOS 16.4 to 18: the Share button in the bottom bar > scroll > Add to Home Screen > Add.
 *   On iOS 26 and 27, a phone whose Safari "Tabs" layout is Bottom or Top has a Share button in the bar instead of the
 *   first two taps. A page cannot see that setting, so the first step says so in words.
 *
 * HOW THE PHONE IS KNOWN:
 *   - an iPhone may say it is a Mac ("Request Desktop Website"; the owner's own phone did, 10 Dec 2026, Safari 27.2).
 *     A Mac has no touch screen, so "Macintosh" with touch points is an iPhone or iPad; the short side of the screen
 *     tells the two apart;
 *   - the iOS number in the address string stopped at 18 (it says 18_6 / 18_7 on iOS 26 and 27). Safari's own
 *     "Version/27.2" is the software's number, and it is the one read here;
 *   - other browsers on an iPhone (Chrome, Cốc Cốc, Firefox) carry no such number, and their menus differ: they are
 *     sent to Safari instead (parentAlerts.alertsSetup).
 */

export type HomeScreenVariant = "ios27" | "ios26" | "ios18" | "ipad";
export type PhoneLang = "vi" | "en";

const IOS_NAMED = /iPhone|iPad|iPod/i;
/** A browser on an iPhone that is not Safari (each is WebKit inside, with its own menus). */
const OTHER_IOS_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser|GSA\/|coc_coc|Brave\//i;

export interface AppleDevice {
  kind: "iphone" | "ipad";
  /** Safari itself (not Chrome or another browser on the phone). */
  safari: boolean;
  /** The software's number as Safari reports it (27.2 -> 27.2), or null when the browser does not say. */
  version: number | null;
  /** The phone said it was a Mac. */
  saysMac: boolean;
}

/** Safari's "Version/27.2" as a number, or null. */
export function safariVersion(userAgent: string): number | null {
  const m = /Version\/(\d+)(?:\.(\d+))?/.exec(userAgent);
  if (!m) return null;
  const v = Number(`${m[1]}.${m[2] ?? "0"}`);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * The iPhone or iPad behind this address string, or null for anything else. touchPoints is navigator.maxTouchPoints;
 * screenShort is the short side of the screen in CSS pixels (an iPad's is 744 or more, an iPhone's 440 or less).
 */
export function appleDevice(userAgent: string, touchPoints: number, screenShort: number | null): AppleDevice | null {
  const named = IOS_NAMED.test(userAgent);
  const saysMac = !named && /Macintosh/i.test(userAgent) && touchPoints > 1;
  if (!named && !saysMac) return null;
  const ipad = /iPad/i.test(userAgent) || (saysMac && screenShort !== null && screenShort >= 700);
  const safari = !OTHER_IOS_BROWSER.test(userAgent) && /Safari\//i.test(userAgent) && /Version\//i.test(userAgent);
  return { kind: ipad ? "ipad" : "iphone", safari, version: safari ? safariVersion(userAgent) : null, saysMac };
}

/** Web alerts exist from iOS 16.4. Unknown counts as new enough (a phone is not turned away on a guess). */
export function tooOldForAlerts(d: AppleDevice): boolean {
  return d.version !== null && d.version < 16.4;
}

/** Which set of steps this phone needs. An unknown number gets the newest set (new phones are the ones without one). */
export function homeScreenVariant(d: AppleDevice): HomeScreenVariant {
  if (d.kind === "ipad") return "ipad";
  if (d.version === null || d.version >= 27) return "ios27";
  if (d.version >= 26) return "ios26";
  return "ios18";
}

export function phoneLang(language: string | null | undefined): PhoneLang {
  return /^vi\b/i.test(language ?? "") ? "vi" : "en";
}

/** The words on the phone's own buttons, as iOS writes them in each language (Apple's guide, vi-vn and en). */
export function iosLabels(variant: HomeScreenVariant, lang: PhoneLang) {
  const old = variant === "ios18";
  return lang === "vi"
    ? {
        share: "Chia sẻ",
        addToHome: old ? "Thêm vào MH chính" : "Thêm vào Màn hình chính",
        add: "Thêm",
        webApp: "Mở dưới dạng ứng dụng web",
        viewMore: "Xem thêm",
        cancel: "Hủy",
        copy: "Sao chép",
        bookmark: "Thêm dấu trang",
        find: "Tìm trên trang",
      }
    : {
        share: "Share",
        addToHome: "Add to Home Screen",
        add: "Add",
        webApp: "Open as Web App",
        viewMore: "View More",
        cancel: "Cancel",
        copy: "Copy",
        bookmark: "Add Bookmark",
        find: "Find on Page",
      };
}

/** What a clip shows: the scene draws exactly this, and the caption says exactly this. */
export type ClipAct = "page-menu" | "more-menu" | "share-button" | "menu-share" | "sheet-add" | "confirm-add" | "open-icon";

export interface HomeScreenStep {
  act: ClipAct;
  vi: string;
  en: string;
  /** A second line, for the case the page cannot see (another Safari layout, a shrunk address bar). */
  noteVi?: string;
  noteEn?: string;
}

export const ICON_NAME = "HEC báo cáo";

/**
 * The steps of one variant, in order: one clip each. `lang` chooses the phone's own button words inside the
 * sentences, so a parent reads the word that is on their screen.
 */
export function homeScreenSteps(variant: HomeScreenVariant, lang: PhoneLang): HomeScreenStep[] {
  const L = iosLabels(variant, lang);
  const sheet: HomeScreenStep = {
    act: "sheet-add",
    vi: `Kéo danh sách lên, rồi chạm “${L.addToHome}”.`,
    en: `Scroll the list up, then tap “${L.addToHome}”.`,
    noteVi: variant === "ios18" ? undefined : `Nếu thấy nút “${L.viewMore}”, chạm vào đó trước.`,
    noteEn: variant === "ios18" ? undefined : `If you see “${L.viewMore}”, tap it first.`,
  };
  const confirm: HomeScreenStep = variant === "ios18"
    ? { act: "confirm-add", vi: `Chạm “${L.add}” ở góc trên bên phải.`, en: `Tap “${L.add}” at the top right.` }
    : {
        act: "confirm-add",
        vi: `Để bật “${L.webApp}”, rồi chạm “${L.add}”.`,
        en: `Leave “${L.webApp}” on, then tap “${L.add}”.`,
      };
  const open: HomeScreenStep = {
    act: "open-icon",
    vi: `Mở biểu tượng “${ICON_NAME}” mới trên màn hình chính, rồi bấm “Bật thông báo”.`,
    en: `Open the new “${ICON_NAME}” icon on the Home Screen, then tap “Turn on alerts”.`,
  };
  const layoutVi = "Nếu thanh dưới có nút Chia sẻ (ô vuông có mũi tên lên), chạm nút đó và sang bước 3.";
  const layoutEn = "If the bar shows a Share button (a square with an arrow), tap that and go to step 3.";
  if (variant === "ios27") {
    return [
      {
        act: "page-menu",
        vi: "Chạm vào nút ba gạch ngang ở bên trái thanh địa chỉ.",
        en: "Tap the three lines at the left of the address bar.",
        noteVi: `Thanh địa chỉ đang thu nhỏ? Chạm vào nó một lần để hiện các nút. ${layoutVi}`,
        noteEn: `Address bar shrunk? Tap it once to bring the buttons back. ${layoutEn}`,
      },
      { act: "menu-share", vi: `Chạm “${L.share}” ở đầu danh sách.`, en: `Tap “${L.share}” at the top of the menu.` },
      sheet, confirm, open,
    ];
  }
  if (variant === "ios26") {
    return [
      {
        act: "more-menu",
        vi: "Chạm vào nút ba chấm ••• ở bên phải thanh địa chỉ.",
        en: "Tap the three dots ••• at the right of the address bar.",
        noteVi: layoutVi,
        noteEn: layoutEn,
      },
      { act: "menu-share", vi: `Chạm “${L.share}”.`, en: `Tap “${L.share}”.` },
      sheet, confirm, open,
    ];
  }
  // iOS 16.4 to 18, and an iPad (whose Share button is in the top bar): the Share button itself.
  return [
    variant === "ipad"
      ? { act: "share-button", vi: "Chạm nút Chia sẻ (ô vuông có mũi tên lên) ở thanh trên cùng của Safari.", en: "Tap the Share button (a square with an arrow) in Safari's top bar." }
      : {
          act: "share-button",
          vi: "Chạm nút Chia sẻ (ô vuông có mũi tên lên) ở giữa thanh dưới của Safari.",
          en: "Tap the Share button (a square with an arrow) in the middle of Safari's bottom bar.",
          noteVi: "Không thấy thanh dưới? Kéo trang xuống một chút để hiện lại.",
          noteEn: "No bottom bar? Pull the page down a little to bring it back.",
        },
    sheet, confirm, open,
  ];
}

/** The name shown above the clips, so a parent sees the steps are for their own phone. */
export function variantName(variant: HomeScreenVariant): { vi: string; en: string } {
  switch (variant) {
    case "ios27": return { vi: "iPhone · iOS 27", en: "iPhone · iOS 27" };
    case "ios26": return { vi: "iPhone · iOS 26", en: "iPhone · iOS 26" };
    case "ios18": return { vi: "iPhone · iOS 18 trở về trước", en: "iPhone · iOS 18 and earlier" };
    case "ipad": return { vi: "iPad", en: "iPad" };
  }
}

/**
 * A clip's clock. Each clip is CLIP_MS long; `t` runs 0..1 within it. The finger moves in, presses at TAP, and what
 * the press opens is on screen from then to the end, held long enough to read before the next clip.
 */
export const CLIP_MS = 4200;
export const TAP = 0.42;

/** 0..1 eased (a smooth start and stop), clamped. */
export function ease(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/** Where a clip's clock stands `elapsed` ms into a run of `count` clips that repeats. */
export function clipAt(elapsed: number, count: number): { step: number; t: number } {
  if (count <= 0 || !Number.isFinite(elapsed) || elapsed < 0) return { step: 0, t: 0 };
  const total = count * CLIP_MS;
  const e = elapsed % total;
  const step = Math.min(count - 1, Math.floor(e / CLIP_MS));
  return { step, t: (e - step * CLIP_MS) / CLIP_MS };
}
