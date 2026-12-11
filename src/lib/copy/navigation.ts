/**
 * Words of the navigation shell (Project Aurelia T11, 29 Nov 2026): the family's navigation and the group
 * labels of the student's desktop rail. Same shape as student.ts and family.ts: every entry is { en, vi }.
 *
 * `draft: true` marks Vietnamese drafted by the developer and not yet read by a Vietnamese speaker; the list
 * is in docs/project-aurelia/NAVIGATION_STATUS.md for the owner. Labels are one or two short words.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const navCopy = {
  // ---- Family navigation
  "family.nav": { en: "Family", vi: "Gia đình", draft: true },
  "family.home": { en: "Home", vi: "Trang chủ", draft: true },
  "family.schedule": { en: "Schedule", vi: "Lịch học", draft: true },
  "family.homework": { en: "Homework", vi: "Bài tập", draft: true },
  "family.reports": { en: "Class reports", vi: "Báo cáo buổi học", draft: true },
  // The phone bottom bar's own word (R9-FAMILY Major 2): five items share 390 px, so a label is one short word.
  // The desktop row, the More sheet, the header and the tab keep "Class reports".
  "family.reports.bar": { en: "Reports", vi: "Báo cáo", draft: true },
  "family.tuition": { en: "Tuition", vi: "Học phí", draft: true },
  "family.examReports": { en: "Exam reports", vi: "Kết quả kiểm tra", draft: true },
  "family.journal": { en: "Journal", vi: "Nhật ký", draft: true },
  "family.videos": { en: "Videos", vi: "Video của con", draft: true },
  "family.classGallery": { en: "Class gallery", vi: "Góc của lớp", draft: true },
  "family.resources": { en: "Resources", vi: "Tài liệu", draft: true },
  "family.journey": { en: "Journey", vi: "Hành trình của con", draft: true },
  "family.games": { en: "Speak & Play", vi: "Nói và chơi", draft: true },
  "family.more": { en: "More", vi: "Thêm", draft: true },
  "family.close": { en: "Close", vi: "Đóng", draft: true },
  "family.viewing": { en: "Viewing: {name}", vi: "Đang xem: {name}", draft: true },
  "family.switchHint": { en: "To see another child, choose the name at the top of the page.", vi: "Để xem con khác, hãy chọn tên ở phía trên trang.", draft: true },

  // ---- Student desktop rail groups
  "student.group.learn": { en: "Learn", vi: "Học", draft: true },
  // Round 2: was "My work", the same words as the item "My Work" inside it (R1-STUDENT-HOME minor 17).
  "student.group.make": { en: "Make", vi: "Làm", draft: true },
  // The phone More sheet's own heading and its first, ungrouped part.
  "student.more.title": { en: "More", vi: "Thêm", draft: true },
  "student.more.other": { en: "Other places", vi: "Những mục khác", draft: true },
  "student.group.class": { en: "Class", vi: "Lớp", draft: true },
  "student.group.me": { en: "Me", vi: "Của con", draft: true },

  // ---- Offline notice above the still-mounted app (round 2; OfflineNotice.tsx)
  "offline.title": { en: "You are offline", vi: "Bạn đang mất kết nối mạng", draft: true },
  "offline.body": {
    en: "This page stays open and nothing on it is cleared. Saving and loading will not work until the connection returns.",
    vi: "Trang này vẫn mở và không có gì bị xóa. Chưa thể lưu hoặc tải dữ liệu cho đến khi có mạng trở lại.",
    draft: true,
  },
  "offline.back": { en: "Back online", vi: "Đã có mạng trở lại", draft: true },
  "offline.hide": { en: "Hide this notice", vi: "Ẩn thông báo này", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type NavCopyKey = keyof typeof navCopy;
