/**
 * Words for the student Lessons, Lesson and Class Reports pages (docs/EXPERIENCE_DESIGN_BRIEF.md G6, J2).
 * Same shape as student.ts. Every Vietnamese line is a developer draft (`draft: true`) until a Vietnamese
 * speaker has read it. Voice (J1): plain, warm, short, never blaming.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const studentLessonsCopy = {
  "reports.childUnavailable": { en: "The student in this link is unavailable on this account.", vi: "Tài khoản này không xem được báo cáo của học sinh trong liên kết.", draft: true },
  "lessons.title": { en: "Lessons and reports", vi: "Buổi học và báo cáo", draft: true },
  // C2 STU (R5 m14): it promised "your feedback", which the lessons list does not hold
  "lessons.subtitle": { en: "Every lesson: what we covered, your class report and your work.", vi: "Mỗi buổi học: con đã học gì, báo cáo của cô/thầy và bài làm của con.", draft: true },
  "lessons.subtitleShort": { en: "What we did in class.", vi: "Con đã học gì ở lớp.", draft: true },
  "lessons.reports": { en: "Class reports of the student chosen above", vi: "Báo cáo buổi học của bạn đang chọn ở trên", draft: true },
  "lessons.homework": { en: "Homework", vi: "Bài tập", draft: true },
  "lessons.empty": { en: "No lessons yet", vi: "Chưa có bài học nào", draft: true },
  "lessons.emptyHelp": { en: "After each class, your teacher's lesson summary and your personal breakdown will appear here.", vi: "Sau mỗi buổi học, phần tóm tắt của cô/thầy và nhận xét riêng cho con sẽ hiện ở đây.", draft: true },
  "lessons.emptyShort": { en: "Your lessons will show up here after class.", vi: "Các bài học của con sẽ hiện ở đây sau giờ học.", draft: true },
  "lessons.error": { en: "We couldn't load your lessons. Please try again in a moment.", vi: "Không tải được bài học. Con thử lại sau một lát nhé.", draft: true },
  // C11 STU (R14 2.4): the list's one link per lesson, and the lesson page's team-work label, in both languages
  "lessons.report": { en: "Report", vi: "Báo cáo", draft: true },
  "lessons.photo": { en: "{n} photo", vi: "{n} ảnh", draft: true },
  "lessons.photos": { en: "{n} photos", vi: "{n} ảnh", draft: true },
  "lessons.video": { en: "{n} video", vi: "{n} video", draft: true },
  "lessons.videos": { en: "{n} videos", vi: "{n} video", draft: true },
  "lessons.older": { en: "Show older lessons", vi: "Xem các buổi học cũ hơn", draft: true },
  "lessons.noReports": { en: "The class reports did not load, so they are missing here.", vi: "Chưa tải được báo cáo buổi học nên ở đây còn thiếu.", draft: true },
  "lessons.noLessons": { en: "Some lessons did not load. Here are the class reports.", vi: "Có buổi học chưa tải được. Đây là các báo cáo buổi học.", draft: true },
  "lessons.olderFailed": { en: "The older lessons did not load.", vi: "Chưa tải được các buổi học cũ hơn.", draft: true },
  "lessons.tryAgain": { en: "Try again", vi: "Thử lại", draft: true },
  "lesson.noReport": { en: "The class report of this lesson did not load.", vi: "Chưa tải được báo cáo của buổi học này.", draft: true },
  "lessons.open": { en: "Open the lesson", vi: "Mở bài học", draft: true },

  "lesson.back": { en: "All lessons", vi: "Tất cả bài học", draft: true },
  "lesson.backToList": { en: "Back to lessons", vi: "Về danh sách bài học", draft: true },
  "lesson.unavailable": { en: "This lesson isn't available.", vi: "Bài học này hiện chưa có.", draft: true },
  "lesson.error": { en: "We couldn't open this lesson. Please try again in a moment.", vi: "Không mở được bài học này. Con thử lại sau một lát nhé.", draft: true },

  // Aurelia STU-PAGES-R2: the lesson page's section titles (Vietnamese beneath for the younger bands) and the
  // honest heading over what the computer wrote from the lesson recording (R1-STUDENT-PAGES finding 1 and 9).
  "lesson.whatWeDid": { en: "What we did", vi: "Lớp mình đã học gì", draft: true },
  "lesson.usedInClass": { en: "What we used in class", vi: "Đồ dùng trong lớp", draft: true },
  "lesson.homeworkLabel": { en: "Homework:", vi: "Bài tập về nhà:", draft: true },
  "lesson.points": { en: "Points this lesson", vi: "Điểm của con buổi này", draft: true },
  "lesson.practice": { en: "Practice these", vi: "Con luyện thêm nhé", draft: true },
  "lesson.practiceHelp": { en: "Small fixes from this lesson. They are also on your Fix-It flashcards.", vi: "Vài chỗ nhỏ cần sửa từ buổi học này. Chúng cũng có trong thẻ Sửa lỗi của con.", draft: true },
  "lesson.yourWork": { en: "Your work from this lesson", vi: "Bài làm của con buổi này", draft: true },
  "lesson.openLink": { en: "Open the link", vi: "Mở đường link", draft: true },
  "lesson.teamWork": { en: "Team work", vi: "Bài làm nhóm", draft: true },
  "lesson.machine.title": { en: "Notes from the lesson recording", vi: "Ghi chú từ bản ghi âm buổi học", draft: true },
  "lesson.machine.body": { en: "A computer listened to the recording of the lesson and wrote these notes. Your teacher has not checked them, so some of it may be wrong.", vi: "Máy tính đã nghe bản ghi âm buổi học và viết những ghi chú này. Cô/thầy chưa kiểm tra, nên có thể có chỗ chưa đúng.", draft: true },
  "lesson.machine.titleChecked": { en: "Notes your teacher edited", vi: "Ghi chú cô/thầy đã chỉnh sửa", draft: true },
  "lesson.machine.bodyChecked": { en: "A computer wrote these notes from the lesson recording, and your teacher edited them.", vi: "Máy tính viết các ghi chú này từ bản ghi âm buổi học, và cô/thầy đã chỉnh sửa.", draft: true },
  "lesson.machine.tryNext": { en: "Try next:", vi: "Lần sau thử:", draft: true },

  "reports.title": { en: "Daily class reports", vi: "Báo cáo buổi học hằng ngày", draft: true },
  "reports.empty": { en: "No class reports yet", vi: "Chưa có báo cáo buổi học", draft: true },
  "reports.emptyHelp": { en: "After a lesson, the teacher checks the report and it appears here.", vi: "Sau buổi học, cô/thầy kiểm tra báo cáo và báo cáo sẽ hiện ở đây.", draft: true },
  "reports.emptyShort": { en: "Class reports will show up here after a lesson.", vi: "Báo cáo lớp sẽ hiện ở đây sau buổi học.", draft: true },
  "reports.error": { en: "We couldn't load the class reports. Please try again in a moment.", vi: "Không tải được báo cáo. Hãy thử lại sau một lát.", draft: true },
  "reports.older": { en: "Older reports", vi: "Báo cáo cũ hơn", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type StudentLessonsKey = keyof typeof studentLessonsCopy;
