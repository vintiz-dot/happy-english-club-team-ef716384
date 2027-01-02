/**
 * Words for the parent's tuition page (docs/EXPERIENCE_DESIGN_BRIEF.md H4, I4). Plain, no persuasion near money.
 * `draft: true`: Vietnamese drafted by the developer, not yet read by a Vietnamese speaker.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const familyTuitionCopy = {
  // {month} is "November 2026" in the English line and "11/2026" in the Vietnamese one
  // (TuitionBi's viVars), so a Vietnamese line never carries an English month name.
  "tuition.forMonth": { en: "Tuition for {month}", vi: "Học phí tháng {month}", draft: true },
  "tuition.received": { en: "Received with thanks", vi: "Đã nhận, xin cảm ơn", draft: true },

  // ---- Aurelia FIN-TUITION: the statement (src/pages/Tuition.tsx, family and student view)
  "tuition.title": { en: "Tuition", vi: "Học phí", draft: true },
  // C5 FAM (R7 Minor 4): the line above the child's name. It does not say the month: the month picker above and the
  // statement's own titles already do (at 200 % zoom the month was on screen twice before the first figure).
  "tuition.lead": { en: "Tuition statement", vi: "Bảng kê học phí", draft: true },
  // C5 FAM (R8 Minor 2): a left child's month with no bill (calculate-tuition made none: no lessons that month).
  // C6 FAM (R9 Minor 4): without the name; the page's heading already names the child.
  // C10 FAM (R13 Minor 4): "tháng" and the month are one unit (a no-break space), as Tuition.tsx keeps "December 2026"
  // whole in the English; at 390 the title broke "trong tháng / 12/2026". The same for the other titles with a month.
  "tuition.noBill.title": { en: "No lessons in {month}, so there is no bill", vi: "Không có buổi học nào trong tháng\u00A0{month}, nên không có hóa đơn", draft: true },
  // C5 FAM (R8 Minor 6): the invoice download's words (Tuition passes `bilingual`; staff screens keep their English)
  "invoice.download": { en: "Download invoice", vi: "Tải hóa đơn", draft: true },
  "invoice.downloaded": { en: "Invoice downloaded", vi: "Đã tải hóa đơn", draft: true },
  "invoice.ready": { en: "Invoice ready", vi: "Hóa đơn đã sẵn sàng", draft: true },
  "invoice.readyBody": { en: "Ready to print or save as PDF", vi: "Sẵn sàng để in hoặc lưu thành PDF", draft: true },
  "invoice.failed": { en: "The bill could not be made just now", vi: "Chưa tạo được hóa đơn", draft: true },
  "invoice.failedBody": { en: "Please try again, or ask the school office.", vi: "Vui lòng thử lại hoặc hỏi văn phòng trung tâm.", draft: true },
  "invoice.print": { en: "Print / Save as PDF", vi: "In / Lưu PDF", draft: true },
  "invoice.close": { en: "Close", vi: "Đóng", draft: true },
  // C6 FAM (R9 Minor 8): the period picker's words moved to family.ts (`period.*`): they are the portrait's, not Tuition's.
  // C3 FAM (R6 Minor 7): "choose a child" is familyCopy child.chooseAbove, the same line as the class reports.
  "tuition.loading": { en: "Loading the bill for {month}", vi: "Đang tải hóa đơn tháng {month}", draft: true },
  "tuition.failed.title": { en: "The bill for {month} could not be loaded", vi: "Chưa tải được hóa đơn tháng\u00A0{month}", draft: true },
  "tuition.failed.body": {
    en: "This does not mean nothing is owed. Try again, or ask the school office.",
    vi: "Điều này không có nghĩa là không có khoản cần thanh toán. Vui lòng thử lại hoặc hỏi văn phòng trung tâm.",
    draft: true,
  },
  "tuition.wait.seconds": {
    en: "Too many requests right now. Please wait {seconds} seconds, then try again.",
    vi: "Hiện có quá nhiều yêu cầu. Vui lòng đợi {seconds} giây rồi thử lại.",
    draft: true,
  },
  "tuition.wait.oneSecond": {
    en: "Too many requests right now. Please wait 1 second, then try again.",
    vi: "Hiện có quá nhiều yêu cầu. Vui lòng đợi 1 giây rồi thử lại.",
    draft: true,
  },
  "tuition.wait.minutes": {
    en: "Too many requests right now. Please wait {minutes} minutes, then try again.",
    vi: "Hiện có quá nhiều yêu cầu. Vui lòng đợi {minutes} phút rồi thử lại.",
    draft: true,
  },
  "tuition.wait.oneMinute": {
    en: "Too many requests right now. Please wait 1 minute, then try again.",
    vi: "Hiện có quá nhiều yêu cầu. Vui lòng đợi 1 phút rồi thử lại.",
    draft: true,
  },
  "tuition.none.title": { en: "No tuition charged for {month}", vi: "Không có học phí tháng\u00A0{month}", draft: true },
  "tuition.none.body": { en: "There is no charge on the bill for this month.", vi: "Hóa đơn tháng này không có khoản phí nào.", draft: true },
  "tuition.none.openEarlier": { en: "{amount} is still open from earlier months.", vi: "Còn {amount} chưa thanh toán từ các tháng trước.", draft: true },
  "tuition.unresolved.title": {
    en: "The family discount for {month} is still being worked out",
    vi: "Ưu đãi anh chị em tháng {month} đang được tính",
    draft: true,
  },
  "tuition.unresolved.body": {
    en: "So the total is not shown yet. This page asks again by itself. If this message stays, open the page again later or ask the school office.",
    vi: "Vì vậy tổng số tiền chưa được hiển thị. Trang sẽ tự kiểm tra lại. Nếu thông báo này vẫn còn, vui lòng mở lại trang sau hoặc hỏi văn phòng trung tâm.",
    draft: true,
  },
  "tuition.toPay": { en: "To pay now", vi: "Cần thanh toán", draft: true },
  "tuition.credit": { en: "Credit for next month", vi: "Số dư chuyển sang tháng sau", draft: true },
  "tuition.nothingToPay": { en: "Nothing to pay now", vi: "Hiện không có khoản cần thanh toán", draft: true },
  "tuition.lines": { en: "How this is made up", vi: "Chi tiết", draft: true },
  "tuition.lessons": { en: "Lessons", vi: "Các buổi học", draft: true },
  "tuition.discounts": { en: "Discounts", vi: "Ưu đãi", draft: true },
  "tuition.carryInDebt": { en: "Still open from earlier months", vi: "Chưa thanh toán từ các tháng trước", draft: true },
  "tuition.carryInCredit": { en: "Credit from earlier months", vi: "Số dư từ các tháng trước", draft: true },
  "tuition.payable": { en: "To pay for {month}, with earlier months", vi: "Cần thanh toán tháng {month}, gồm các tháng trước", draft: true },
  "tuition.paid": { en: "Paid this month", vi: "Đã thanh toán trong tháng", draft: true },
  "tuition.unavailable": { en: "Figure unavailable", vi: "Chưa có số liệu", draft: true },
  "tuition.held": {
    en: "This month is closed, so the bill stays as it was charged.",
    vi: "Tháng này đã chốt, nên hóa đơn giữ nguyên như đã tính.",
    draft: true,
  },
  "tuition.lessonsTitle": { en: "Lessons in {month}", vi: "Các buổi học tháng {month}", draft: true },
  "tuition.col.date": { en: "Date", vi: "Ngày", draft: true },
  "tuition.col.price": { en: "Price", vi: "Học phí", draft: true },
  "tuition.col.status": { en: "Status", vi: "Trạng thái", draft: true },
  "tuition.documents": { en: "Bill for {month}", vi: "Hóa đơn tháng\u00A0{month}", draft: true },

  // ---- Aurelia FIN-TP round 2
  "tuition.monthTotal": { en: "This month's tuition", vi: "Học phí tháng này", draft: true },
  "tuition.documents.later": {
    en: "The bill can be downloaded once the family discount is worked out.",
    vi: "Có thể tải hóa đơn khi ưu đãi anh chị em đã được tính xong.",
    draft: true,
  },
  "tuition.none.credit": { en: "{amount} credit goes to next month.", vi: "{amount} số dư được chuyển sang tháng sau.", draft: true },

  // ---- Aurelia FIN-R3
  "tuition.lessonsTitle.beforeDiscount": {
    en: "Lessons in {month}, priced before the family discount",
    vi: "Các buổi học tháng {month}, giá trước ưu đãi anh chị em",
    draft: true,
  },

  // ---- Aurelia C1 FAM: spoken (a polite live region) when the child or month on the page changes.
  "tuition.showing": { en: "Showing {name}'s tuition", vi: "Đang xem học phí của {name}", draft: true },

  // ---- Aurelia C2 FAM (R5 Minor 8): the lesson list's state words with their Vietnamese. calculate-tuition lists a
  // billed lesson by its register mark (Present, Late, Absent, Excused; those words are familyCopy att.*) or as
  // Scheduled when it has not happened yet; "Held" is an older answer's word.
  "tuition.session.Scheduled": { en: "Scheduled", vi: "Đã lên lịch", draft: true },
  // C3 FAM (R6 Major 1): also a held lesson whose mark the page could not check (neutral: it says nothing about
  // attendance).
  "tuition.session.Held": { en: "Held", vi: "Đã diễn ra", draft: true },
  // A held lesson nobody marked: the function's `unmarked` (no row) or, C3 FAM (R6 Major 1), a row that is only the
  // untouched seed (src/components/family/tuitionLessonMarks.ts). Billed, as the function says; never "Present".
  "tuition.session.noMark": { en: "No mark yet", vi: "Chưa điểm danh", draft: true },
  // C3 FAM (R6 Major 1): the page reads the teacher's marks for the month's held lessons; while that read is out the
  // lesson list waits, and when it fails the lessons read "Held" and this says why, with Retry.
  "tuition.marksChecking": { en: "Checking the teacher's marks for {month}", vi: "Đang kiểm tra điểm danh tháng {month}", draft: true },
  "tuition.marksUnchecked": {
    en: "The teacher's marks for some lessons could not be checked just now, so they read \"Held\", not \"Present\". The prices are the bill's.",
    vi: "Hiện chưa kiểm tra được điểm danh của giáo viên cho một số buổi, nên các buổi đó ghi \"Đã diễn ra\", không ghi \"Có mặt\". Học phí vẫn theo hóa đơn.",
    draft: true,
  },
  // R5 Minor 9 (R2 check g): a background re-read failed while the figures read earlier stay on screen.
  "tuition.refreshFailed": {
    en: "These figures were read earlier on this visit. Reading them again just failed, so a change made since may not show yet.",
    vi: "Các số liệu này được đọc trước đó trong lần truy cập này. Lần đọc lại vừa rồi bị lỗi, nên thay đổi mới (nếu có) có thể chưa hiển thị.",
    draft: true,
  },

  // The bill's state: lib/tuitionStatus getPaymentStatus decides WHICH state (unchanged); these are the family's words
  // for it, English and Vietnamese saying the same thing. C7 FAM (R10 Minor 3): the family's English follows the
  // Vietnamese and the bill label's meaning (AGENTS.md "Bill status labels": `partial` = something recorded, not all):
  // "Part paid", never "Underpaid", and "Nothing charged yet" for open. The admin lists keep their own words
  // (getIvoryTuitionStatusBadge).
  "tuition.state.settled": { en: "Settled", vi: "Đã thanh toán", draft: true },
  "tuition.state.overpaid": { en: "Overpaid", vi: "Trả dư", draft: true },
  "tuition.state.settled_later": { en: "Settled later", vi: "Đã thanh toán sau", draft: true },
  // {month} the month the function names (settledInMonth): "September 2026" / "09/2026"
  "tuition.state.settled_in": { en: "Settled in {month}", vi: "Đã thanh toán vào tháng {month}", draft: true },
  "tuition.state.underpaid": { en: "Part paid", vi: "Đã thanh toán một phần", draft: true },
  "tuition.state.unpaid": { en: "Unpaid", vi: "Chưa thanh toán", draft: true },
  "tuition.state.open": { en: "Nothing charged yet", vi: "Chưa phát sinh", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type FamilyTuitionCopyKey = keyof typeof familyTuitionCopy;
