/** Bilingual copy for components loaded on every visit, before the requested page is known. */
import type { CopyEntry } from "@/lib/copy/student";

export const shellCopy = {
  "load.default": { en: "Loading", vi: "Đang tải", draft: true },
  "load.starting": { en: "Opening the app", vi: "Đang mở ứng dụng", draft: true },
  "load.access": { en: "Checking your access", vi: "Đang kiểm tra quyền truy cập", draft: true },

  "offline.title": { en: "You are offline", vi: "Bạn đang mất kết nối mạng", draft: true },
  "offline.body": {
    en: "This device has no internet connection. When it comes back, this page reloads by itself at the same address.",
    vi: "Thiết bị này không có kết nối internet. Khi có mạng trở lại, trang sẽ tự tải lại đúng địa chỉ này.",
    draft: true,
  },
  "offline.retry": { en: "Try again", vi: "Thử lại", draft: true },
  "offline.still": {
    en: "Still offline. Check the Wi-Fi or mobile data, then try again.",
    vi: "Vẫn chưa có mạng. Hãy kiểm tra Wi-Fi hoặc dữ liệu di động rồi thử lại.",
    draft: true,
  },

  "error.title": { en: "Something went wrong on this page", vi: "Trang này gặp lỗi", draft: true },
  // C1: the next step when Try again and Reload do not help (the home link is the button beside it). C11 (R14-LI-AUTH
  // Minor 3): in the order of the buttons under it, the filled Reload first, then Try again.
  "error.body": {
    en: "Reload the page, or try again. You stay on this page. If it keeps happening, go to your home page and open it again from there.",
    vi: "Hãy tải lại trang, hoặc thử lại. Bạn vẫn ở trang này. Nếu lỗi vẫn còn, hãy về trang chính rồi mở lại trang này từ đó.",
    draft: true,
  },
  "error.chunkTitle": {
    en: "The app was updated: this page needs a reload",
    vi: "Ứng dụng vừa được cập nhật: cần tải lại trang này",
    draft: true,
  },
  "error.chunkBody": { en: "Reload to open it.", vi: "Hãy tải lại để mở trang.", draft: true },
  "error.reloading": {
    en: "Loading the new version of this page...",
    vi: "Đang tải phiên bản mới của trang...",
    draft: true,
  },
  "error.tryAgain": { en: "Try again", vi: "Thử lại", draft: true },
  "error.back": { en: "Back", vi: "Quay lại", draft: true },
  "error.reload": { en: "Reload this page", vi: "Tải lại trang", draft: true },
  "error.home": { en: "Go to my home page", vi: "Về trang chính", draft: true },
  // While a lesson records. Aurelia C10 (R13 Minor 8): one instruction, the one the filled button carries ("Reload (the
  // recording resumes)"); it no longer says "press Back", which is drawn only when there is an in-app page to go back to.
  "error.recording": {
    en: "A lesson is being recorded and it carries on. Reloading resumes the recording by itself after a few seconds.",
    vi: "Buổi học đang được ghi âm và vẫn tiếp tục. Tải lại trang thì việc ghi âm sẽ tự tiếp tục sau vài giây.",
    draft: true,
  },
  "error.reloadRecording": {
    en: "Reload (the recording resumes)",
    vi: "Tải lại (việc ghi âm sẽ tiếp tục)",
    draft: true,
  },
  // While Lark mics are being added to a lesson (src/lib/larkImports, 2 Dec 2026). Aurelia C10 (R13 Minor 8): one
  // instruction under the filled button that matches it. A reload is not free (the parts in flight start again, and the
  // browser may ask for the files: words.ts "needs_permission" / "needs_files"), so Try again is the filled button and the
  // reload says what it costs; nothing says "press Back" or "once it has finished", which this page cannot show.
  "error.larkImport": {
    en: "Lark mics are being added to a lesson. Try again first: it leaves the upload running. A reload pauses the upload: it carries on afterwards, but you may be asked to allow or choose the files again.",
    vi: "Micro Lark đang được thêm vào một buổi học. Hãy bấm Thử lại trước: việc tải lên vẫn tiếp tục. Tải lại trang sẽ tạm dừng việc tải lên: sau đó việc tải lên sẽ tiếp tục, nhưng bạn có thể được hỏi cho phép hoặc chọn lại các tệp.",
    draft: true,
  },
  // The same, when the page failed because the app was updated (a stale chunk): only a reload opens the page, so it is the
  // filled button, and this says what it does to the upload. Said after the update's own sentence.
  "error.larkImportChunk": {
    en: "Lark mics are being added to a lesson. A reload pauses the upload: it carries on afterwards, but you may be asked to allow or choose the files again.",
    vi: "Micro Lark đang được thêm vào một buổi học. Tải lại trang sẽ tạm dừng việc tải lên: sau đó việc tải lên sẽ tiếp tục, nhưng bạn có thể được hỏi cho phép hoặc chọn lại các tệp.",
    draft: true,
  },
  "error.reloadLark": {
    en: "Reload (pauses the Lark upload)",
    vi: "Tải lại (tạm dừng việc tải lên Lark)",
    draft: true,
  },

  "picker.title": { en: "Who is this for?", vi: "Dành cho con nào?", draft: true },
  "picker.body": { en: "Choose a child to see their pages. You can change this at any time from the top of the page.", vi: "Chọn một con để xem các trang của con. Bạn có thể đổi bất cứ lúc nào ở đầu trang.", draft: true },
  "picker.back": { en: "Back to the family home", vi: "Về trang chủ của gia đình", draft: true },
} as const satisfies Record<string, CopyEntry>;
