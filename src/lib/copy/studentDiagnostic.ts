/**
 * Bilingual English + Vietnamese copy for the New Student Adaptive Diagnostic Test
 * (`/diagnostic/:token` and `/student/diagnostic`).
 *
 * Follows Aurelia copy rules: calm, reassuring language for new learners; Vietnamese
 * marked `draft: true` until checked by a native speaker.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const studentDiagnosticCopy = {
  "diag.eyebrow": { en: "Happy English Club · Welcome check", vi: "Happy English Club · Bài kiểm tra đầu vào", draft: true },
  "diag.title": { en: "English diagnostic check", vi: "Bài kiểm tra tiếng Anh đầu vào", draft: true },
  "diag.welcomeName": { en: "Welcome, {name}", vi: "Chào mừng {name}", draft: true },
  "diag.intro": {
    en: "This short adaptive check helps your teachers find the best class for you. Questions get easier or harder based on your answers — some questions are hard for everyone, so just relax and do your best.",
    vi: "Bài kiểm tra thích ứng ngắn này giúp thầy cô chọn lớp phù hợp nhất cho con. Câu hỏi sẽ dễ hơn hoặc khó hơn theo bài làm của con — có những câu khó với tất cả mọi người, nên con cứ bình tĩnh làm hết sức nhé.",
    draft: true,
  },
  "diag.howTitle": { en: "Before you start", vi: "Trước khi bắt đầu", draft: true },
  "diag.howWithWriting": {
    en: "About 15 to 30 multiple-choice questions (grammar, vocabulary, reading and listening), followed by 2 short writing tasks. Turn on your device's sound for listening questions (about 20–25 minutes).",
    vi: "Khoảng 15 đến 30 câu trắc nghiệm (ngữ pháp, từ vựng, đọc và nghe), sau đó là 2 bài viết ngắn. Con hãy bật loa thiết bị cho phần nghe nhé (khoảng 20–25 phút).",
    draft: true,
  },
  "diag.howNoWriting": {
    en: "About 15 to 30 multiple-choice questions across grammar, vocabulary, reading and listening. Turn on your device's sound for listening questions (about 15 minutes).",
    vi: "Khoảng 15 đến 30 câu trắc nghiệm gồm ngữ pháp, từ vựng, đọc và nghe. Con hãy bật loa thiết bị cho phần nghe nhé (khoảng 15 phút).",
    draft: true,
  },
  "diag.start": { en: "Start my diagnostic check", vi: "Bắt đầu làm bài", draft: true },
  "diag.starting": { en: "Preparing your first question…", vi: "Đang chuẩn bị câu hỏi đầu tiên…", draft: true },
  "diag.sentTitle": { en: "Thank you — your diagnostic check is in", vi: "Cảm ơn con — nhà trường đã nhận được bài", draft: true },
  "diag.sentBody": {
    en: "A teacher at Happy English Club will review your answers and choose the right class for you.",
    vi: "Thầy cô tại Happy English Club sẽ xem bài làm của con và chọn lớp phù hợp nhất cho con.",
    draft: true,
  },
  "diag.approvedTitle": { en: "Your starting level: {level}", vi: "Cấp độ khởi đầu của con: {level}", draft: true },
  "diag.approvedBody": {
    en: "Your teacher reviewed your diagnostic check and confirmed {level}.",
    vi: "Thầy cô đã xem bài kiểm tra đầu vào của con và xác nhận cấp độ {level}.",
    draft: true,
  },
  "diag.answered": { en: "Questions answered", vi: "Số câu đã trả lời", draft: true },
  "diag.words": { en: "Words written", vi: "Số từ đã viết", draft: true },
  "diag.badLinkTitle": { en: "This diagnostic link is not active", vi: "Liên kết bài kiểm tra này không còn hiệu lực", draft: true },
  "diag.badLinkBody": {
    en: "The link may have expired or been replaced. Please message Happy English Club so a teacher can send you a fresh link.",
    vi: "Liên kết này có thể đã hết hạn hoặc đã được thay mới. Phụ huynh vui lòng nhắn cho Happy English Club để thầy cô gửi liên kết mới nhé.",
    draft: true,
  },
  "diag.loadErrorTitle": { en: "Couldn't load the diagnostic check", vi: "Chưa tải được bài kiểm tra", draft: true },
  "diag.loadErrorBody": {
    en: "Please check your internet connection and try again.",
    vi: "Vui lòng kiểm tra kết nối mạng và thử lại.",
    draft: true,
  },
  "diag.noneTitle": { en: "No diagnostic check assigned", vi: "Chưa có bài kiểm tra đầu vào nào", draft: true },
  "diag.noneBody": {
    en: "When your teacher opens a diagnostic check for you, it will appear right here.",
    vi: "Khi thầy cô mở bài kiểm tra đầu vào cho con, bài sẽ hiện ngay tại đây.",
    draft: true,
  },
  "diag.proctorLine": {
    en: "Stay on this screen and write your own answers — copy and paste is turned off.",
    vi: "Con hãy ở lại màn hình này và tự làm bài nhé — tính năng sao chép và dán đã được tắt.",
    draft: true,
  },
  "diag.sealSent": { en: "Sent to Happy English Club", vi: "Đã gửi đến Happy English Club", draft: true },
  "diag.bannerTitle": { en: "Your welcome diagnostic check is ready", vi: "Bài kiểm tra đầu vào của con đã sẵn sàng", draft: true },
  "diag.bannerBody": {
    en: "Take your short adaptive check so your teacher can set your starting level.",
    vi: "Con hãy làm bài kiểm tra thích ứng ngắn này để thầy cô xác định cấp độ khởi đầu cho con nhé.",
    draft: true,
  },
  "diag.bannerCta": { en: "Open diagnostic check", vi: "Mở bài kiểm tra đầu vào", draft: true },
} satisfies Record<string, CopyEntry>;

export type StudentDiagnosticKey = keyof typeof studentDiagnosticCopy;
