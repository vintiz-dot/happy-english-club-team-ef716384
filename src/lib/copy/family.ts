/**
 * Words for the parent's screens, written under docs/EXPERIENCE_DESIGN_BRIEF.md (H, J1, J2). Same shape as
 * student.ts: every entry is { en, vi }. Parents get English with the Vietnamese beneath on headings and on every
 * sentence about something that needs action; the components decide where.
 *
 * `draft: true` marks Vietnamese drafted by the developer and not yet read by a Vietnamese speaker: the list is
 * handed to the owner and nothing marked draft is final. Voice (J1): plain, warm, short, no exclamation marks,
 * nothing that persuades near money (I4); a reassurance ("No new messages") is only said when it has been read and is true.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const familyCopy = {
  "greet.morning": { en: "Good morning", vi: "Chào buổi sáng", draft: true },
  "greet.afternoon": { en: "Good afternoon", vi: "Chào buổi chiều", draft: true },
  "greet.evening": { en: "Good evening", vi: "Chào buổi tối", draft: true },
  "home.heading": { en: "Your family at Happy English Club", vi: "Gia đình bạn tại Happy English Club", draft: true },

  "needs.unread": { en: "You have {n} unread messages from the school. Open the bell at the top to read them.", vi: "Bạn có {n} tin nhắn chưa đọc từ nhà trường. Hãy mở biểu tượng chuông ở phía trên để đọc.", draft: true },
  "needs.unreadOne": { en: "You have 1 unread message from the school. Open the bell at the top to read it.", vi: "Bạn có 1 tin nhắn chưa đọc từ nhà trường. Hãy mở biểu tượng chuông ở phía trên để đọc.", draft: true },
  "needs.none": { en: "No new messages from the school.", vi: "Không có tin nhắn mới từ nhà trường.", draft: true },
  "needs.tuition": { en: "This month's tuition", vi: "Học phí tháng này", draft: true },
  "needs.tuitionNote": { en: "Open to see this month's amount.", vi: "Mở để xem số tiền tháng này.", draft: true },

  "week.title": { en: "This week", vi: "Tuần này", draft: true },
  "week.lessonNote": { en: "A lesson note was added on {date}.", vi: "Ghi chú buổi học đã được thêm vào {date}.", draft: true },

  "child.reports": { en: "Daily class reports", vi: "Báo cáo buổi học của con", draft: true },
  "child.more": { en: "More about {name}", vi: "Xem thêm về {name}", draft: true },
  "child.less": { en: "Show less", vi: "Thu gọn", draft: true },
  "child.worked": { en: "What we worked on", vi: "Nội dung đã học", draft: true },
  "child.progress": { en: "Progress", vi: "Tiến bộ", draft: true },
  "child.level": { en: "Level confirmed by the teacher: {level}", vi: "Trình độ do giáo viên xác nhận: {level}", draft: true },
  "child.nothingYet": { en: "Nothing to show here yet.", vi: "Chưa có nội dung nào ở đây.", draft: true },

  // ---- Aurelia FAM-HOME: the Learning Portrait (29 Nov 2026)
  "home.description": { en: "How each child is doing: lessons, attendance, points and what to practise at home.", vi: "Tình hình học tập của từng con: buổi học, chuyên cần, điểm thưởng và bài luyện tập ở nhà.", draft: true },
  "home.loading": { en: "Loading your children's records", vi: "Đang tải hồ sơ của các con", draft: true },
  "home.failed": { en: "Your family's records could not be loaded", vi: "Không tải được hồ sơ của gia đình bạn", draft: true },
  "home.failedBody": { en: "This is a connection problem, not a missing record. Nothing was changed.", vi: "Đây là lỗi kết nối, không phải hồ sơ bị thiếu. Không có gì bị thay đổi.", draft: true },
  "home.retry": { en: "Try again", vi: "Thử lại", draft: true },
  "home.retrying": { en: "Trying again…", vi: "Đang thử lại…", draft: true },
  "home.noChildren": { en: "No children are linked to this account yet", vi: "Tài khoản này chưa được liên kết với con nào", draft: true },
  "home.noChildrenBody": { en: "The school links your account to your child. Please contact the school office and ask them to link it.", vi: "Nhà trường liên kết tài khoản của bạn với con. Vui lòng liên hệ văn phòng nhà trường để được liên kết.", draft: true },
  "home.chooseChild": { en: "Choose a child", vi: "Chọn con", draft: true },

  "portrait.level": { en: "Level approved by the teacher", vi: "Trình độ được giáo viên xác nhận", draft: true },
  "portrait.levelOn": { en: "Approved on {date}", vi: "Xác nhận ngày {date}", draft: true },
  "portrait.points": { en: "{points} points", vi: "{points} điểm", draft: true },
  "portrait.pointsLevel": { en: "Level {level}", vi: "Cấp {level}", draft: true },
  "portrait.pointsOpen": { en: "See every award", vi: "Xem tất cả điểm thưởng", draft: true },
  "portrait.pointsLabel": { en: "Points", vi: "Điểm thưởng", draft: true },
  "portrait.pointsPeriod": { en: "Every point earned, all classes", vi: "Tất cả điểm đã nhận, mọi lớp", draft: true },

  "points.title": { en: "{name}'s points", vi: "Điểm thưởng của {name}", draft: true },
  "points.description": { en: "Every award, newest first.", vi: "Tất cả điểm thưởng, mới nhất trước.", draft: true },
  "points.loading": { en: "Loading the points history", vi: "Đang tải lịch sử điểm thưởng", draft: true },
  "points.failed": { en: "The points history could not be loaded", vi: "Không tải được lịch sử điểm thưởng", draft: true },
  "points.none": { en: "No points in {period}", vi: "Không có điểm thưởng trong {period}", draft: true },
  "points.chartTitle": { en: "Points by week", vi: "Điểm thưởng theo tuần", draft: true },
  "points.chartUnit": { en: "points", vi: "điểm", draft: true },
  "points.chartTruncated": { en: "The chart is left out because only the newest awards of this period are listed.", vi: "Biểu đồ không hiển thị vì chỉ liệt kê những điểm thưởng mới nhất của giai đoạn này.", draft: true },

  "err.lessons": { en: "The lesson notes could not be loaded", vi: "Không tải được ghi chú buổi học", draft: true },
  "err.register": { en: "The register could not be loaded", vi: "Không tải được điểm danh", draft: true },
  "err.points": { en: "The points could not be loaded", vi: "Không tải được điểm thưởng", draft: true },
  "err.level": { en: "The approved level could not be loaded just now.", vi: "Hiện chưa tải được trình độ đã xác nhận.", draft: true },
  "err.nothingChanged": { en: "Nothing was changed.", vi: "Không có gì bị thay đổi.", draft: true },

  "lesson.title": { en: "The latest lesson", vi: "Buổi học gần nhất", draft: true },
  "lesson.approved": { en: "Approved lesson note", vi: "Ghi chú buổi học đã được duyệt", draft: true },
  "lesson.none": { en: "No lesson note yet", vi: "Chưa có ghi chú buổi học", draft: true },
  "lesson.noneBody": { en: "A note appears here after the teacher approves the lesson.", vi: "Ghi chú sẽ hiện ở đây sau khi giáo viên duyệt buổi học.", draft: true },
  "lesson.practice": { en: "Practice at home", vi: "Luyện tập ở nhà", draft: true },
  "lesson.readMore": { en: "Read the whole note", vi: "Đọc toàn bộ ghi chú", draft: true },
  "lesson.readLess": { en: "Show less", vi: "Thu gọn", draft: true },

  "att.title": { en: "Attendance", vi: "Chuyên cần", draft: true },
  "att.period": { en: "Last 30 days, oldest first", vi: "30 ngày qua, từ cũ đến mới", draft: true },
  "att.summary": { en: "{present} of {total} marked lessons attended (present or late).", vi: "Có mặt {present} trên {total} buổi đã điểm danh (đúng giờ hoặc đến muộn).", draft: true },
  "att.none": { en: "No register marks in the last 30 days", vi: "Chưa có điểm danh trong 30 ngày qua", draft: true },
  "att.Present": { en: "Present", vi: "Có mặt", draft: true },
  "att.Late": { en: "Late", vi: "Đến muộn", draft: true },
  "att.Absent": { en: "Absent", vi: "Vắng mặt", draft: true },
  "att.Excused": { en: "Excused", vi: "Vắng có phép", draft: true },
  "att.legend": { en: "Key", vi: "Chú thích", draft: true },

  "week.attended": { en: "This week's register: {present} of {total} lessons attended.", vi: "Điểm danh tuần này: có mặt {present} trên {total} buổi.", draft: true },

  "links.title": { en: "Open for this child", vi: "Mở cho con", draft: true },
  "links.homework": { en: "Homework", vi: "Bài tập về nhà", draft: true },
  "links.homeworkNote": { en: "What is due and what was handed in", vi: "Bài cần nộp và bài đã nộp", draft: true },

  "assistant.title": { en: "Ask the assistant", vi: "Hỏi trợ lý", draft: true },
  "assistant.label": { en: "Written by the assistant (AI), not by a teacher", vi: "Do trợ lý (AI) viết, không phải giáo viên", draft: true },
  "assistant.note": { en: "English or Tiếng Việt. It sees only your own children's records and cannot change anything.", vi: "Tiếng Anh hoặc tiếng Việt. Trợ lý chỉ xem được hồ sơ của con bạn và không thay đổi được gì.", draft: true },
  "assistant.open": { en: "Ask a question", vi: "Đặt câu hỏi", draft: true },
  "assistant.close": { en: "Close the assistant", vi: "Đóng trợ lý", draft: true },

  "more.earlier": { en: "Earlier lessons", vi: "Các buổi học trước", draft: true },
  "more.homework": { en: "Homework", vi: "Bài tập", draft: true },

  "videos.eyebrow": { en: "Happy English Club", vi: "Happy English Club", draft: true },
  "videos.title": { en: "{name}'s videos", vi: "Video của {name}", draft: true },
  "videos.titlePlain": { en: "Video homework", vi: "Bài tập video", draft: true },
  "videos.description": { en: "Video homework checked and approved by the teacher.", vi: "Bài tập video đã được giáo viên xem và duyệt.", draft: true },
  "videos.loading": { en: "Loading the videos", vi: "Đang tải video", draft: true },
  "videos.badLink": { en: "This link is not valid any more", vi: "Đường link này không còn hiệu lực", draft: true },
  "videos.badLinkBody": { en: "Please ask the teacher for a new one.", vi: "Vui lòng xin giáo viên một đường link mới.", draft: true },
  "videos.failed": { en: "The videos could not be loaded", vi: "Không tải được video", draft: true },
  "videos.failedBody": { en: "Check the connection and try again.", vi: "Hãy kiểm tra kết nối và thử lại.", draft: true },
  "videos.none": { en: "No approved videos yet", vi: "Chưa có video nào được duyệt", draft: true },
  "videos.noneBody": { en: "A video appears here after the teacher approves it.", vi: "Video sẽ hiện ở đây sau khi giáo viên duyệt.", draft: true },
  "videos.note": { en: "Teacher's note, approved", vi: "Nhận xét của giáo viên, đã duyệt", draft: true },
  "videos.grade": { en: "Grade", vi: "Điểm", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type FamilyCopyKey = keyof typeof familyCopy;
