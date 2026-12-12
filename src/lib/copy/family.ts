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
  // Round 2: the date is the lesson's, not when the note was added (R1 Minor 9).

  "child.reports": { en: "Daily class reports", vi: "Báo cáo buổi học của con", draft: true },
  // Round 2: it opens the earlier class notes, not more about the child (R1 Minor 15). {name} is no longer used.
  "child.more": { en: "Earlier lesson notes", vi: "Các ghi chú buổi học trước", draft: true },
  "child.less": { en: "Show less", vi: "Thu gọn", draft: true },
  "child.worked": { en: "What we worked on", vi: "Nội dung đã học", draft: true },
  "child.progress": { en: "Progress", vi: "Tiến bộ", draft: true },
  "child.level": { en: "Level confirmed by the teacher: {level}", vi: "Trình độ do giáo viên xác nhận: {level}", draft: true },
  "child.nothingYet": { en: "Nothing to show here yet.", vi: "Chưa có nội dung nào ở đây.", draft: true },

  // ---- Aurelia FAM-HOME: the Learning Portrait (29 Nov 2026)
  "home.description": { en: "How each child is doing: lessons, attendance, points and what to practise at home.", vi: "Tình hình học tập của từng con: buổi học, chuyên cần, điểm thưởng và bài luyện tập ở nhà.", draft: true },
  "home.loading": { en: "Loading your children's records", vi: "Đang tải hồ sơ của các con", draft: true },
  "home.failed": { en: "Your family's records could not be loaded", vi: "Không tải được hồ sơ của gia đình bạn", draft: true },
  // Round 2: says what is known, not that the connection is to blame (R1 Minor 10).
  "home.retry": { en: "Try again", vi: "Thử lại", draft: true },
  "home.retrying": { en: "Trying again…", vi: "Đang thử lại…", draft: true },
  "home.noChildren": { en: "No children are linked to this account yet", vi: "Tài khoản này chưa được liên kết với con nào", draft: true },
  "home.chooseChild": { en: "Choose a child", vi: "Chọn con", draft: true },

  "portrait.level": { en: "Level approved by the teacher", vi: "Trình độ được giáo viên xác nhận", draft: true },
  "portrait.levelOn": { en: "Approved on {date}", vi: "Xác nhận ngày {date}", draft: true },
  "portrait.points": { en: "{points} points", vi: "{points} điểm", draft: true },
  // Round 2: the points ladder, never to be read as an English level beside the approved one (R1 Major 5).
  "portrait.pointsLevel": { en: "Points level {level}", vi: "Cấp điểm thưởng {level}", draft: true },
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
  // Round 2: the note is the class's and the teacher's check is the gate (R1 "Verified in code" d).
  "lesson.none": { en: "No lesson note yet", vi: "Chưa có ghi chú buổi học", draft: true },
  "lesson.noneBody": { en: "A note appears here after the teacher approves the lesson.", vi: "Ghi chú sẽ hiện ở đây sau khi giáo viên duyệt buổi học.", draft: true },
  "lesson.practice": { en: "Practice at home", vi: "Luyện tập ở nhà", draft: true },
  "lesson.readMore": { en: "Read the whole note", vi: "Đọc toàn bộ ghi chú", draft: true },
  "lesson.readLess": { en: "Show less", vi: "Thu gọn", draft: true },

  "att.title": { en: "Attendance", vi: "Chuyên cần", draft: true },
  "att.summary": { en: "{present} of {total} marked lessons attended (present or late).", vi: "Có mặt {present} trên {total} buổi đã điểm danh (đúng giờ hoặc đến muộn).", draft: true },
  "att.none": { en: "No register marks in the last 30 days", vi: "Chưa có điểm danh trong 30 ngày qua", draft: true },
  "att.Present": { en: "Present", vi: "Có mặt", draft: true },
  "att.Late": { en: "Late", vi: "Đến muộn", draft: true },
  "att.Absent": { en: "Absent", vi: "Vắng mặt", draft: true },
  "att.Excused": { en: "Excused", vi: "Vắng có phép", draft: true },
  "att.legend": { en: "Key", vi: "Chú thích", draft: true },

  // Round 2: "marked" as in the attendance sentence (R1 "Verified in code" c3), and a singular form.

  "links.title": { en: "Open for this child", vi: "Mở cho con", draft: true },
  "links.homework": { en: "Homework", vi: "Bài tập về nhà", draft: true },
  "links.homeworkNote": { en: "What is due and what was handed in", vi: "Bài cần nộp và bài đã nộp", draft: true },
  // C10 FAM (R13 section 5, the Homework row carries the child): the row names whose homework it opens
  "links.homeworkNoteNamed": { en: "What {name} has due and has handed in", vi: "Bài {name} cần nộp và đã nộp", draft: true },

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

  // ---- Aurelia FAM-HOME round 2 (29 Nov 2026)
  "home.srTitle": { en: "Family home", vi: "Trang gia đình", draft: true },
  "portrait.noLevel": { en: "No approved level yet", vi: "Chưa có trình độ được xác nhận", draft: true },
  "portrait.goodNews.points": { en: "{name} has earned {points} points across all classes.", vi: "{name} đã đạt {points} điểm thưởng ở các lớp.", draft: true },
  "portrait.goodNews.pointsOne": { en: "{name} has earned 1 point across all classes.", vi: "{name} đã đạt 1 điểm thưởng ở các lớp.", draft: true },
  "portrait.goodNews.pointsBadge": { en: "{points} pts", vi: "{points} điểm", draft: true },
  "portrait.goodNews.attended": { en: "{name} attended {present} lessons in the last 30 days.", vi: "{name} đã tham gia {present} buổi học trong 30 ngày qua.", draft: true },
  "portrait.goodNews.attendedOne": { en: "{name} attended 1 lesson in the last 30 days.", vi: "{name} đã tham gia 1 buổi học trong 30 ngày qua.", draft: true },
  "portrait.goodNews.attendedBadge": { en: "{present} attended", vi: "{present} buổi", draft: true },
  "portrait.goodNews.lesson": { en: "A new class note from the teacher is ready below.", vi: "Bên dưới có ghi chú mới từ thầy cô.", draft: true },
  "portrait.goodNews.ready": { en: "{name} is getting started with the class.", vi: "{name} đang bắt đầu hành trình học cùng lớp.", draft: true },
  "portrait.pointsUnit": { en: "points", vi: "điểm", draft: true },
  "portrait.asideLabel": { en: "{name}: points and reports", vi: "{name}: điểm thưởng và báo cáo", draft: true },
  "lesson.untitled": { en: "Lesson", vi: "Buổi học", draft: true },
  "att.summaryOne": { en: "{present} of 1 marked lesson attended (present or late).", vi: "Có mặt {present} trên 1 buổi đã điểm danh (đúng giờ hoặc đến muộn).", draft: true },

  // ---- Aurelia FAM-HOME round 3 (29 Nov 2026)
  // The register can be short when an enrolment has an end date (the lesson read needs an open enrolment). Calm, plain.
  "att.mayBeShort": { en: "Lessons of a class your child has left, or is due to leave, may be missing from this list.", vi: "Danh sách này có thể thiếu các buổi học của lớp mà con đã nghỉ hoặc sắp nghỉ.", draft: true },
  "att.noneMaybe": { en: "No register marks to show for the last 30 days.", vi: "Không có điểm danh nào để hiển thị trong 30 ngày qua.", draft: true },
  // The points history, every visible string with its Vietnamese (R2 Major 3). {period} in a Vietnamese line is built
  // from the period's dates in numbers, never the server's English label.
  "points.periodLabel": { en: "Period", vi: "Khoảng thời gian", draft: true },
  "points.total": { en: "{period}: {total} points from {count} awards", vi: "{period}: {total} điểm từ {count} lần được thưởng", draft: true },
  "points.totalOne": { en: "{period}: {total} points from 1 award", vi: "{period}: {total} điểm từ 1 lần được thưởng", draft: true },
  "points.truncated": { en: "Only the newest {n} are listed.", vi: "Chỉ liệt kê {n} lần thưởng mới nhất.", draft: true },
  "points.chartSummary": { en: "{total} points in {period}, over {weeks} weeks with awards. The most in one week was {top}, in the week of {week}.", vi: "{total} điểm trong {period}, qua {weeks} tuần có điểm thưởng. Tuần nhiều nhất được {top} điểm, tuần bắt đầu ngày {week}.", draft: true },
  "points.week": { en: "Week of {date}", vi: "Tuần bắt đầu {date}", draft: true },
  "points.cat.homework": { en: "Homework", vi: "Bài tập về nhà", draft: true },
  "points.cat.video": { en: "Video", vi: "Video", draft: true },
  "points.cat.participation": { en: "Class points", vi: "Điểm trên lớp", draft: true },
  "points.cat.streak": { en: "Streak", vi: "Chuỗi ngày học", draft: true },
  "points.cat.reading_theory": { en: "Reading", vi: "Đọc", draft: true },
  "points.cat.vocabulary_quiz": { en: "Vocabulary", vi: "Từ vựng", draft: true },
  "points.cat.other": { en: "Points", vi: "Điểm thưởng", draft: true },
  // "No children linked": what the parent can do, without inventing a phone number (R2 Minor 6).
  "home.noChildrenSteps": { en: "The school office links your account to your child. Tell the office your child's full name and the phone number or email you sign in with. When they have linked it, press Check again.", vi: "Văn phòng nhà trường sẽ liên kết tài khoản của bạn với con. Hãy báo cho văn phòng họ tên đầy đủ của con và số điện thoại hoặc email bạn dùng để đăng nhập. Khi văn phòng đã liên kết xong, hãy bấm Kiểm tra lại.", draft: true },
  "home.checkAgain": { en: "Check again", vi: "Kiểm tra lại", draft: true },

  // ---- Aurelia FAM-HOME round 4 (29 Nov 2026): the week's sentence, about the child, from the register's own rows.
  // {name} is the given name (the last word of the full name); {day} is "Fri 27 Nov" in English, "T6 27/11" in Vietnamese.
  // "marked" stays wherever a count is given: a lesson counts only once its register was saved (stored as Held).
  // round 5 (R4 Minor 7): "so far", as every 2+ branch says, so one lesson does not read as the week's only one
  "week.s.one": { en: "This week so far, {name} attended the lesson on {day}.", vi: "Tuần này đến nay, {name} đã đi học buổi {day}.", draft: true },
  "week.s.oneMarked": { en: "This week the register for {day} marks {name} as {mark}.", vi: "Tuần này, điểm danh buổi {day} ghi {name}: {mark}.", draft: true },
  "week.s.both": { en: "{name} attended both lessons marked so far this week.", vi: "Tuần này {name} đã đi học cả hai buổi đã điểm danh.", draft: true },
  "week.s.all": { en: "{name} attended all {n} lessons marked so far this week.", vi: "Tuần này {name} đã đi học cả {n} buổi đã điểm danh.", draft: true },
  "week.s.some": { en: "{name} attended {a} of the {n} lessons marked so far this week.", vi: "Tuần này {name} đã đi học {a} trên {n} buổi đã điểm danh.", draft: true },
  "week.s.none": { en: "{name} attended none of the {n} lessons marked so far this week.", vi: "Tuần này {name} không đi học buổi nào trong {n} buổi đã điểm danh.", draft: true },
  "week.s.empty": { en: "No lessons have been marked for {name} yet this week.", vi: "Tuần này {name} chưa có buổi học nào được điểm danh.", draft: true },
  // When lessons may be hidden from the family's read: the count is of what is SHOWN, and the caveat line follows.
  "week.s.shownOne": { en: "{name} attended the one lesson shown for this week, on {day}.", vi: "Tuần này {name} đã đi học buổi được hiển thị, ngày {day}.", draft: true },
  "week.s.shownOneMarked": { en: "The one lesson shown for this week, on {day}, marks {name} as {mark}.", vi: "Buổi được hiển thị trong tuần này, ngày {day}, ghi {name}: {mark}.", draft: true },
  "week.s.shown": { en: "{name} attended {a} of the {n} lessons shown for this week.", vi: "Tuần này {name} đã đi học {a} trên {n} buổi được hiển thị.", draft: true },
  "week.s.emptyShown": { en: "No lessons to show for {name} yet this week.", vi: "Tuần này chưa có buổi học nào của {name} để hiển thị.", draft: true },
  "week.s.note": { en: "A class note from the lesson on {day} is below.", vi: "Bên dưới là ghi chú của lớp từ buổi {day}.", draft: true },
  "week.mark.Absent": { en: "absent", vi: "vắng mặt", draft: true },
  "week.mark.Excused": { en: "excused", vi: "vắng có phép", draft: true },
  "att.summaryShown": { en: "{present} of the {total} marked lessons shown were attended (present or late).", vi: "Có mặt {present} trên {total} buổi đã điểm danh được hiển thị (đúng giờ hoặc đến muộn).", draft: true },
  "att.summaryShownOne": { en: "{present} of the 1 marked lesson shown was attended (present or late).", vi: "Có mặt {present} trên 1 buổi đã điểm danh được hiển thị (đúng giờ hoặc đến muộn).", draft: true },
  // Section eyebrows, headings and facts (one fact in a full sentence before any strip or list).
  "sec.lesson": { en: "From the classroom", vi: "Từ lớp học", draft: true },
  // round 5 (R4 Minor 1): no approval clause. Notes written before teacher approval existed (20261117100100) cannot be
  // told apart on this page, so it does not say every note was checked; whether any such note is still published is
  // for the lead to verify on live (FAM-HOME status, round 5).
  "sec.lessonFact": { en: "A class note from the lesson on {day}.", vi: "Ghi chú của lớp từ buổi {day}.", draft: true },
  "sec.practice": { en: "To do at home", vi: "Việc làm ở nhà", draft: true },
  "sec.attendance": { en: "Last 30 days", vi: "30 ngày qua", draft: true },
  "sec.points": { en: "Points", vi: "Điểm thưởng", draft: true },
  "sec.pointsFact": { en: "{name} has earned {points} points across all classes.", vi: "{name} đã nhận được {points} điểm thưởng ở tất cả các lớp.", draft: true },
  "sec.pointsFactOne": { en: "{name} has earned 1 point across all classes.", vi: "{name} đã nhận được 1 điểm thưởng ở tất cả các lớp.", draft: true },
  "sec.pagesTitle": { en: "Homework, reports and tuition", vi: "Bài tập, báo cáo và học phí", draft: true },
  // A failed region: what could not be read, and that the child's record itself is fine.
  "err.recordSafe": { en: "We could not read {name}'s record just now. Nothing on this page has changed it. Try again in a moment.", vi: "Hiện chưa đọc được hồ sơ của {name}. Trang này không thay đổi gì trong hồ sơ. Vui lòng thử lại sau ít phút.", draft: true },
  "home.failedSafe": { en: "We could not read your children's records just now. Nothing on this page has changed them. Try again in a moment.", vi: "Hiện chưa đọc được hồ sơ của các con. Trang này không thay đổi gì trong hồ sơ. Vui lòng thử lại sau ít phút.", draft: true },

  // ---- Aurelia FAM-HOME round 5 (R4-FAMILY-HOME): every caveat true where it stands
  // Under the band's sentence there is no list, so it does not say "this list" (Minor 2).
  "att.mayBeShortBand": { en: "Lessons of a class {name} has left, or is due to leave, may not be counted here.", vi: "Ở đây có thể chưa tính các buổi học của lớp mà {name} đã nghỉ hoặc sắp nghỉ.", draft: true },
  // When the enrolments could not be read: the page cannot tell, and does not blame a class the child left (Minor 2).
  "att.mayBeShortUnread": { en: "This page could not check whether any of {name}'s lessons are missing here: part of the record could not be read.", vi: "Trang này chưa kiểm tra được có buổi học nào của {name} bị thiếu ở đây hay không: một phần hồ sơ chưa đọc được.", draft: true },
  // The count covers every mark read; the strip draws the newest 16 (Minor 4).
  "att.drawnNewest": { en: "The newest {k} are drawn below.", vi: "Bên dưới hiển thị {k} buổi gần nhất.", draft: true },

  // ---- Aurelia FAM-SHELL (29 Nov 2026): switcher and assistant panel
  "switcher.viewing": { en: "Viewing", vi: "Đang xem", draft: true },
  "switcher.label": { en: "Child being viewed", vi: "Con đang xem", draft: true },
  "assistant.panelTitle": { en: "AI assistant", vi: "Trợ lý AI", draft: true },
  "assistant.name": { en: "Assistant", vi: "Trợ lý", draft: true },
  "assistant.reminder": { en: "The assistant can be wrong. The teacher's report is the record.", vi: "Trợ lý có thể sai. Báo cáo của giáo viên mới là hồ sơ chính thức.", draft: true },
  "assistant.retry": { en: "Retry", vi: "Thử lại", draft: true },
  "assistant.sendFailed": { en: "Your message was not sent. It is still in the box.", vi: "Tin nhắn chưa được gửi. Tin nhắn vẫn còn trong ô soạn.", draft: true },
  "assistant.messageLabel": { en: "Your message", vi: "Tin nhắn của bạn", draft: true },
  "assistant.thinking": { en: "The assistant is writing", vi: "Trợ lý đang soạn câu trả lời", draft: true },
  // ---- Aurelia SYS-OPS round 2 (29 Nov 2026): the panel's opening words for a family, Vietnamese beneath.
  // The suggestion buttons send the English line to the assistant, as before; the Vietnamese is for reading.
  "assistant.hello": { en: "Hello. I'm the HEC assistant (AI).", vi: "Xin chào. Tôi là trợ lý HEC (AI).", draft: true },
  "assistant.familyIntro": { en: "Ask me about your children's progress, lessons, homework or invoices. I can only see your own family, and I can't change anything.", vi: "Hãy hỏi tôi về tiến bộ, buổi học, bài tập về nhà hoặc hóa đơn của con. Tôi chỉ xem được hồ sơ của gia đình bạn và không thay đổi được gì.", draft: true },
  "assistant.suggest.progress": { en: "How is my child doing this month?", vi: "Tháng này con tôi học thế nào?", draft: true },
  "assistant.suggest.lastLesson": { en: "What did they learn in the last lesson?", vi: "Buổi học vừa rồi con học gì?", draft: true },
  "assistant.suggest.homework": { en: "Is there any homework?", vi: "Con có bài tập về nhà không?", draft: true },
  "assistant.suggest.invoice": { en: "Explain this month's invoice", vi: "Giải thích hóa đơn tháng này", draft: true },

  // ---- Aurelia C1 FAM (30 Nov 2026): the page is anchored to a named child; the address names it (?student=)
  // The age tells two siblings whose names start alike apart (with the full name); the date of birth is never shown.
  "child.age": { en: "Age {n}", vi: "{n} tuổi", draft: true },
  "child.switch": { en: "Your children", vi: "Các con", draft: true },
  // A link (?student=) naming a child the page does not list: never shown, and said so. C2 FAM (R5 Minor 1): true for
  // another family's child AND for the parent's own child who has left, never "not on this account". C3 FAM (R6 Minor
  // 9): two short sentences; why, and what the office can do, sit behind a "Why?" line (link.why*).
  "link.notShown": { en: "The link you opened is for a child this page cannot show. Showing {name} instead.", vi: "Trang này không hiển thị được bé trong đường link bạn mở. Đang hiển thị {name}.", draft: true },
  "link.notShownNone": { en: "The link you opened is for a child this page cannot show.", vi: "Trang này không hiển thị được bé trong đường link bạn mở.", draft: true },
  "link.unconfirmed": { en: "We could not check which child this link is for", vi: "Chưa kiểm tra được đường link này dành cho con nào", draft: true },
  // C2 FAM (R5 Major 1): no child is named, so no child's figures or reports are shown.
  "link.unconfirmedBody": { en: "The list of this account's children could not be loaded, so nothing about a child is shown until it is. Try again in a moment.", vi: "Chưa tải được danh sách các con của tài khoản này, nên trang chưa hiển thị thông tin của con nào. Vui lòng thử lại sau ít phút.", draft: true },
  "link.loadingChild": { en: "Finding which child this page is for", vi: "Đang xác định trang này dành cho con nào", draft: true },
  // Spoken when the child on the page changes (a polite live region; the page's heading changes with it).
  "reports.showing": { en: "Showing {name}'s class reports", vi: "Đang xem báo cáo buổi học của {name}", draft: true },
  "home.showing": { en: "Showing {name}'s page", vi: "Đang xem trang của {name}", draft: true },
  // The register (Minor 3): a held lesson whose only row is the seeded "Present" nobody made is not counted as attended.
  "att.unmarked": { en: "{n} held lessons have no mark from the teacher yet, so they are not counted here.", vi: "Có {n} buổi học đã diễn ra nhưng giáo viên chưa điểm danh, nên chưa được tính ở đây.", draft: true },
  "att.unmarkedOne": { en: "1 held lesson has no mark from the teacher yet, so it is not counted here.", vi: "Có 1 buổi học đã diễn ra nhưng giáo viên chưa điểm danh, nên chưa được tính ở đây.", draft: true },
  // The tuition row on the portrait says its period.
  "needs.tuitionMonth": { en: "Tuition for {month}", vi: "Học phí tháng {month}", draft: true },
  "needs.tuitionMonthNote": { en: "Open to see {name}'s amount for {month}.", vi: "Mở để xem số tiền tháng {month} của {name}.", draft: true },

  // ---- Aurelia C2 FAM (30 Nov 2026)
  // R5 Major 1: the page names no child when the list of children could not be loaded and nobody can be named.
  "page.unconfirmed": { en: "We could not check which child this page is for", vi: "Chưa kiểm tra được trang này dành cho con nào", draft: true },
  // The list of children answered, but the child it names has no name on record: nothing is shown, and it is not
  // called a failed read (Retry cannot help).
  "child.noNameBody": { en: "This child's name is missing from the school's records, so nothing about them is shown here. The school office can add it.", vi: "Hồ sơ của trung tâm chưa có tên của bé, nên trang chưa hiển thị thông tin của bé. Văn phòng trung tâm có thể bổ sung.", draft: true },
  // The list failed but the page still knows the child's name from the list it read earlier this visit.
  "roster.failedNamed": { en: "The list of your children could not be loaded just now, so you cannot switch to another child here. This page still shows {name}, from the list read earlier.", vi: "Hiện chưa tải được danh sách các con, nên chưa chuyển sang con khác ở đây được. Trang này vẫn hiển thị {name}, theo danh sách đã đọc trước đó.", draft: true },
  // R5 Minor 5: the unmarked held lessons are dated, so a parent can ask the teacher about the right one.
  // {day} is "Thu 26 Nov" in English, "T5 26/11" in Vietnamese; {days} joins up to three of them.
  "att.unmarkedOnDay": { en: "The lesson on {day} has no mark from the teacher yet, so it is not counted here.", vi: "Buổi {day} giáo viên chưa điểm danh, nên chưa được tính ở đây.", draft: true },
  "att.unmarkedOnDays": { en: "The lessons on {days} have no mark from the teacher yet, so they are not counted here.", vi: "Các buổi {days} giáo viên chưa điểm danh, nên chưa được tính ở đây.", draft: true },
  "att.unmarkedMany": { en: "{n} held lessons have no mark from the teacher yet, so they are not counted here. The latest: {days}.", vi: "Có {n} buổi học đã diễn ra nhưng giáo viên chưa điểm danh, nên chưa được tính ở đây. Gần nhất: {days}.", draft: true },
  // the last join of a short list of days ("Tue 24 Nov and Thu 26 Nov"); spaces are added by the code
  "list.and": { en: "and", vi: "và", draft: true },

  // ---- Aurelia C3 FAM (30 Nov 2026)
  // R6 Minor 9: the link note's reason, behind a "Why?" line. On the class reports (children studying now only):
  "link.why": { en: "Why?", vi: "Vì sao?", draft: true },
  "link.whyBody": { en: "This page lists only the children on this account who study at the school now. If the link is for your child who has left, the school office can help with their records.", vi: "Trang này chỉ liệt kê các con trong tài khoản này đang học tại trung tâm. Nếu đường link là của con bạn đã nghỉ học, văn phòng trung tâm có thể hỗ trợ về hồ sơ của con.", draft: true },
  // ...and on Tuition, which also lists a child who has left while a bill of theirs holds money (R6 Major 2):
  "link.whyBodyTuition": { en: "This page lists the children on this account who study at the school now, and a child who has left, with a bill from the last twelve months. If the link is for your child, the school office can help.", vi: "Trang này liệt kê các con trong tài khoản này đang học tại trung tâm, và con đã nghỉ học có hóa đơn trong 12 tháng qua. Nếu đường link là của con bạn, văn phòng trung tâm có thể hỗ trợ.", draft: true },
  // R6 Minor 7: the one "choose a child" sentence of Tuition and the class reports (a parent is addressed, not a child).
  "child.chooseAbove": { en: "Choose a child from the names above.", vi: "Vui lòng chọn tên con ở phía trên.", draft: true },
  // R6 Major 2: Tuition's quiet part for this family's children who have left with a bill holding money.
  "left.title": { en: "Children who have left", vi: "Các con đã nghỉ học", draft: true },
  // C4 FAM (R7 Major 2): neutral. It must not read as "a fee is still owed"; each child's row says that.
  "left.body": { en: "Their bills from the last twelve months.", vi: "Hóa đơn của các con trong 12 tháng qua.", draft: true },
  "left.owing": { en: "Still to pay", vi: "Còn phải đóng", draft: true },
  "left.clear": { en: "Nothing left to pay", vi: "Đã đóng đủ", draft: true },
  "left.unknown": { en: "Could not be checked just now", vi: "Chưa kiểm tra được", draft: true },
  "left.readFailed": { en: "We could not check the bills of children who have left just now.", vi: "Chưa kiểm tra được hóa đơn của các con đã nghỉ học lúc này.", draft: true },
  // C5 FAM (R8 Major 1): every child on the account has left. Said instead of "No children are linked".
  "left.allLeft": { en: "The children on this account have left the school. Their bills are below.", vi: "Các con trong tài khoản này đã nghỉ học. Hóa đơn của các con ở bên dưới.", draft: true },
  // ...and when the bills of those children could not be read just now (never "no children are linked")
  "left.allLeftUnchecked": { en: "We could not check this account's children just now. Try again, or ask the school office.", vi: "Chưa kiểm tra được các con trong tài khoản này lúc này. Vui lòng thử lại hoặc hỏi văn phòng trung tâm.", draft: true },
  // C5 FAM (R8 Minor 3): the second line of a left child's tab, where a current child has the age
  "left.tabNote": { en: "Has left", vi: "Đã nghỉ học", draft: true },
  // C5 FAM (R8 Minor 4), C6 FAM (R9 Minors 7, 8): a calm line near the current child's figure, never an amount. The line
  // IS the link (to that child's bill, or for several to the list below), so it names the child for a screen reader and
  // takes one short line per language above the figure. {n} counts CHILDREN in both languages.
  "left.owingLine": { en: "{name}, who has left: a bill is still to pay", vi: "{name}, con đã nghỉ học: còn hóa đơn phải đóng", draft: true },
  "left.owingLineMany": { en: "{n} children who have left: bills are still to pay", vi: "{n} con đã nghỉ học: còn hóa đơn phải đóng", draft: true },
  // C6 FAM (R9 Minor 1): children who have left are on record but none has a bill holding money in the twelve months
  // read: they have left (never "no children are linked"); an older bill is the office's (Tuition and the home).
  "left.allLeftTitle": { en: "The children on this account have left the school", vi: "Các con trong tài khoản này đã nghỉ học", draft: true },
  "left.oneLeftTitle": { en: "{name} has left the school", vi: "{name} đã nghỉ học tại trung tâm", draft: true },
  "left.noBillsBody": { en: "There is no bill from the last twelve months here. For an older bill, ask the school office.", vi: "Không có hóa đơn nào trong 12 tháng qua ở đây. Nếu cần hóa đơn cũ hơn, vui lòng hỏi văn phòng trung tâm.", draft: true },
  // C6 FAM (R9 Major 1): the family HOME of a family whose children have all left: their bills are on Tuition.
  "home.allLeftBody": { en: "Their bills from the last twelve months are on the Tuition page.", vi: "Hóa đơn của các con trong 12 tháng qua ở trang Học phí.", draft: true },
  // (one child: the title above names them, so this line does not name them again)
  "home.oneLeftBody": { en: "The bills from the last twelve months are on the Tuition page.", vi: "Hóa đơn của con trong 12 tháng qua ở trang Học phí.", draft: true },
  "home.seeBills": { en: "See their bills", vi: "Xem hóa đơn của các con", draft: true },
  "home.seeBillsOne": { en: "See {name}'s bills", vi: "Xem hóa đơn của {name}", draft: true },
  // {month} "September 2026" in English, "09/2026" in Vietnamese
  "left.latest": { en: "Bill for {month}", vi: "Hóa đơn tháng {month}", draft: true },
  "left.more": { en: "and {n} more", vi: "và {n} tháng khác", draft: true },
  // said under the name when the page shows a child who has left
  "left.shown": { en: "{name} has left the school; this is their bill for {month}.", vi: "{name} đã nghỉ học tại trung tâm; đây là hóa đơn tháng {month} của con.", draft: true },
  // ...for a month whose bill holds nothing (the statement below says so itself)
  "left.shownOther": { en: "{name} has left the school.", vi: "{name} đã nghỉ học tại trung tâm.", draft: true },
  // R6 Minor 8 (Homework, Schedule): the header's child control when the list of children could not be read, so a
  // page that relies on it is never left with an unnamed child and no word about it.
  "switcher.failed": { en: "Children could not be loaded", vi: "Chưa tải được danh sách các con", draft: true },
  // C5 FAM (R8 Minor 6), moved here from familyTuition.ts in C6 FAM (R9 Minor 8): the points picker's words for a family
  // login (src/components/leaderboard/PeriodPicker.tsx, on the child's portrait), not the tuition page's.
  "period.week": { en: "Week", vi: "Tuần", draft: true },
  "period.month": { en: "Month", vi: "Tháng", draft: true },
  "period.term": { en: "Term", vi: "Học kỳ", draft: true },
  "period.all": { en: "All time", vi: "Tất cả", draft: true },
  "period.label": { en: "Period", vi: "Khoảng thời gian", draft: true },
  "period.whichWeek": { en: "Which week", vi: "Tuần nào", draft: true },
  "period.whichTerm": { en: "Which term", vi: "Học kỳ nào", draft: true },
  "period.whichMonth": { en: "Which month", vi: "Tháng nào", draft: true },

  // ---- Aurelia C7 FAM (R10-FAMILY)
  // R10 Minor 2: what a "has left" state says about money, from the newest bill's trigger-kept carry (never an amount).
  "left.owingNow": { en: "A bill is still to pay.", vi: "Còn hóa đơn phải đóng.", draft: true },
  "left.clearNow": { en: "Nothing is left to pay on the newest bill.", vi: "Hóa đơn gần nhất không còn khoản nào phải đóng.", draft: true },
  "left.clearNowMany": { en: "Nothing is left to pay on their newest bills.", vi: "Hóa đơn gần nhất của các con không còn khoản nào phải đóng.", draft: true },
  // (one child with ONE bill holding money: "the bills" would be plural for one) {month} "September 2026" / "09/2026"
  "home.oneLeftBodyMonth": { en: "The bill for {month} is on the Tuition page.", vi: "Hóa đơn tháng {month} ở trang Học phí.", draft: true },
  "home.seeBillOne": { en: "See {name}'s bill", vi: "Xem hóa đơn của {name}", draft: true },
  // R10 Major 1, Minor 1: a page about one child (class reports, Homework, Schedule) when every child has left.
  // {what} is one of page.what.* below.
  "left.onlyStudying": { en: "This page shows {what} only for children studying at the school now.", vi: "Trang này chỉ hiển thị {what} của các con đang học tại trung tâm.", draft: true },
  "left.onlyStudyingPage": { en: "This page is only for children studying at the school now.", vi: "Trang này chỉ dành cho các con đang học tại trung tâm.", draft: true },
  "page.what.reports": { en: "class reports", vi: "báo cáo buổi học", draft: true },
  "page.what.homework": { en: "homework", vi: "bài tập", draft: true },
  "page.what.schedule": { en: "the timetable", vi: "lịch học", draft: true },
  "page.what.examReports": { en: "exam reports", vi: "kết quả kiểm tra", draft: true },
  // C9 FAM (R12 Minor 2): the More sheet's four pages, said as the bar's pages are ("This page shows {what} only for ...",
  // "This page then shows {what} for that child.")
  "page.what.journal": { en: "the journal", vi: "nhật ký", draft: true },
  "page.what.videos": { en: "videos", vi: "video", draft: true },
  // C10 FAM (R13 Minor 5): "bài làm của lớp" made "bài làm của lớp của các con", two "của" in a row; "trong lớp" keeps one
  "page.what.gallery": { en: "class work", vi: "bài làm chung trong lớp", draft: true },
  "page.what.resources": { en: "resources", vi: "tài liệu", draft: true },
  "page.what.journey": { en: "the learning journey", vi: "hành trình học tập", draft: true },
  "journey.lead": { en: "Journey", vi: "Hành trình của con", draft: true },
  "links.journey": { en: "Journey", vi: "Hành trình của con", draft: true },
  "links.games": { en: "Speak & Play", vi: "Nói và chơi", draft: true },
  "links.gamesNote": { en: "Games {name} wins by speaking English out loud, from this week's lessons", vi: "Trò chơi {name} thắng bằng cách nói tiếng Anh thành tiếng, theo bài học tuần này", draft: true },
  "links.journeyNote": { en: "{name}'s English, lesson by lesson, and the milestones reached", vi: "Tiếng Anh của {name} qua từng buổi học và các cột mốc đã đạt", draft: true },
  "journey.showing": { en: "Showing {name}'s journey", vi: "Đang xem hành trình của {name}", draft: true },
  // the heading of /student/dashboard without a tab, for a family login with no child shown
  "page.child": { en: "Your child's page", vi: "Trang của con", draft: true },
  // R10 Minor 1: Homework and Schedule for a family login with no child shown. The list of children failed. C8 FAM (R11
  // Minor 2): the title is the header's own words (switcher.failed, "Children could not be loaded") and the page has its
  // own Try again, so this line no longer points at the header's (drawn only when the failed read left no rows).
  "noChild.rosterFailedBody": { en: "Nothing about a child is shown until the list has loaded.", vi: "Trang chưa hiển thị thông tin của con nào cho đến khi tải được danh sách.", draft: true },
  // ...several children, none chosen yet: the names are in the header's list
  "noChild.chooseTop": { en: "Choose a child at the top of the page", vi: "Hãy chọn tên con ở phía trên trang", draft: true },
  "noChild.chooseTopBody": { en: "This page then shows {what} for that child.", vi: "Trang sẽ hiển thị {what} của con bạn chọn.", draft: true },
  // R10 Minor 4: the class reports' lead, the menu's name for the page (was "Daily class reports"), on one line
  "reports.lead": { en: "Class reports", vi: "Báo cáo buổi học", draft: true },

  // ---- C10 FAM (R13 Minor 1): a family login on the child's pages WITH a child shown (Homework and the More sheet's
  // Journal, Videos, Class gallery, Resources). The child's own login keeps its own words (student.ts, studentWalls.ts,
  // studentReading.ts); these speak to the parent about the child, never "your teacher" or "My videos" to the child.
  // A title names the child ({name}: the given name, from the list the rule trusts); the *NoName title is the menu's
  // name for the page, for the rare frame where the list holds no name. Sentences say "your child", never a guess.
  // Homework: the title is studentPages.ts hw.titleFamily; the sentence under it is left out while the list is empty
  // (the empty state says it).
  "childPage.hw.emptyBody": { en: "When a teacher sets homework, it appears here.", vi: "Khi thầy cô giao bài tập, bài sẽ hiện ở đây.", draft: true },
  "childPage.hw.waiting": { en: "Still to do", vi: "Chưa làm", draft: true },
  "childPage.hw.doneBody": { en: "Homework that has been handed in appears here.", vi: "Bài tập đã nộp sẽ hiện ở đây.", draft: true },
  "childPage.hw.errorTitle": { en: "The homework could not be loaded", vi: "Chưa tải được bài tập", draft: true },
  "childPage.hw.errorBody": { en: "Nothing was changed. Check the connection and try again.", vi: "Không có gì bị thay đổi. Hãy kiểm tra kết nối mạng và thử lại.", draft: true },
  "childPage.hw.loading": { en: "Loading the homework", vi: "Đang tải bài tập", draft: true },
  "childPage.hw.label": { en: "Homework", vi: "Bài tập", draft: true },
  // Journal. C11 FAM (R14-FAMILY Major 1): a family login reads ONE list, the notes about the child shown (the only list
  // filtered by the child), and writes nothing here until the owner decides whether a parent may write as the child.
  // So the page says what it shows, never "Notes your child keeps" (the old Personal tab was the parent's own notes).
  "childPage.journal.title": { en: "{name}'s journal", vi: "Nhật ký của {name}", draft: true },
  "childPage.journal.titleNoName": { en: "Journal", vi: "Nhật ký", draft: true },
  "childPage.journal.sub": { en: "What the teachers write about your child.", vi: "Những gì thầy cô viết về con.", draft: true },
  "childPage.journal.subNamed": { en: "What the teachers write about {name}.", vi: "Những gì thầy cô viết về {name}.", draft: true },
  // Videos
  "childPage.videos.title": { en: "{name}'s videos", vi: "Video của {name}", draft: true },
  "childPage.videos.titleNoName": { en: "Videos", vi: "Video", draft: true },
  "childPage.videos.sub": { en: "How your child's speaking is growing, and the videos the class shared.", vi: "Kỹ năng nói của con tiến bộ ra sao, và các video cả lớp đã chia sẻ.", draft: true },
  "childPage.videos.foot": { en: "Video homework is recorded on the Homework page. A teacher checks every video before anyone sees it.", vi: "Video bài tập được quay ở trang Bài tập. Thầy cô xem mọi video trước khi người khác nhìn thấy.", draft: true },
  "childPage.videos.journey": { en: "Speaking journey", vi: "Hành trình nói", draft: true },
  "childPage.videos.journeyEmpty": { en: "The speaking journey starts with the first video.", vi: "Hành trình nói bắt đầu từ video đầu tiên.", draft: true },
  // C11 FAM (R14 Minor 7): now the failure's title, with Try again beside it (it was a sentence with no button)
  "childPage.videos.journeyError": { en: "The speaking journey could not be loaded", vi: "Chưa tải được hành trình nói", draft: true },
  "childPage.videos.trendUp": { en: "The latest videos scored higher than the first ones.", vi: "Các video gần đây được điểm cao hơn những video đầu.", draft: true },
  "childPage.videos.trendSteady": { en: "The latest videos scored about the same as the first ones.", vi: "Các video gần đây được điểm gần bằng những video đầu.", draft: true },
  "childPage.videos.trendDown": { en: "The latest videos scored a little lower. More practice will help.", vi: "Các video gần đây được điểm thấp hơn một chút. Luyện thêm sẽ giúp con.", draft: true },
  "childPage.videos.checkedOne": { en: "1 video checked by a teacher", vi: "1 video đã được thầy cô xem", draft: true },
  "childPage.videos.checkedMany": { en: "{n} videos checked by a teacher", vi: "{n} video đã được thầy cô xem", draft: true },
  "childPage.videos.practise": { en: "Things to practise", vi: "Những điều cần luyện tập", draft: true },
  "childPage.videos.wallHelp":{ en: "Videos the class chose to share.", vi: "Các video cả lớp đã chọn chia sẻ.", draft: true },
  "childPage.videos.wallError": { en: "The class videos could not be loaded. Try again in a little while.", vi: "Chưa tải được video của lớp. Hãy thử lại sau một lát.", draft: true },
  // Class gallery (its title, "Class gallery", is the class's and stays)
  "childPage.gallery.sub": { en: "Work from your child's class that classmates chose to share.", vi: "Bài làm trong lớp của con mà các bạn đã chọn chia sẻ.", draft: true },
  "childPage.gallery.emptyBody": { en: "When a classmate shares and a teacher says yes, it will appear here.", vi: "Khi một bạn chia sẻ và thầy cô đồng ý, bài sẽ hiện ra ở đây.", draft: true },
  // Resources
  "childPage.res.title": { en: "{name}'s resources", vi: "Tài liệu của {name}", draft: true },
  "childPage.res.titleNoName": { en: "Resources", vi: "Tài liệu", draft: true },
  // C11 FAM (R14 Minor 3): the empty state is a title and one sentence (was one two-sentence title, with the primitive's
  // English default sentence under it); a filter that matched nothing is a title, its sentence is the child page's own.
  "childPage.res.emptyNoneTitle": { en: "Nothing shared yet", vi: "Chưa có tài liệu nào", draft: true },
  "childPage.res.emptyNoneBody": { en: "The teachers add things here when they share them.", vi: "Thầy cô sẽ thêm tài liệu vào đây khi chia sẻ.", draft: true },
  "childPage.res.emptyNoMatch": { en: "Nothing found", vi: "Không tìm thấy gì", draft: true },
  "childPage.res.errorTitle": { en: "The resources could not be loaded", vi: "Chưa tải được tài liệu", draft: true },
  "childPage.res.classes": { en: "Classes", vi: "Lớp", draft: true },

  // ---- C11 FAM (R14-FAMILY): the rest of the family login's lines on Journal and Videos, in both languages
  // Journal (Major 1): the one list, about the child shown. "to show": the page can only say what it can read.
  "childPage.journal.emptyTitle": { en: "No notes to show about {name} yet", vi: "Chưa có ghi chép nào về {name} để hiển thị", draft: true },
  "childPage.journal.emptyTitleNoName": { en: "No notes to show about your child yet", vi: "Chưa có ghi chép nào về con để hiển thị", draft: true },
  // where the teachers' word on each lesson is, with the way there (the empty state's one action)
  "childPage.journal.emptyBody": { en: "The teachers' report on each lesson is on the Class reports page.", vi: "Báo cáo của thầy cô về từng buổi học ở trang Báo cáo buổi học.", draft: true },
  "childPage.journal.openReports": { en: "Open the class reports", vi: "Mở báo cáo buổi học", draft: true },
  "childPage.journal.loading": { en: "Loading the notes", vi: "Đang tải ghi chép", draft: true },
  "childPage.journal.errorTitle": { en: "The notes could not be loaded", vi: "Chưa tải được ghi chép", draft: true },
  "childPage.journal.errorBody": { en: "Nothing was changed. This is not the same as having no notes.", vi: "Không có gì bị thay đổi. Điều này không có nghĩa là chưa có ghi chép nào.", draft: true },
  "childPage.journal.search": { en: "Search notes by title", vi: "Tìm ghi chép theo tiêu đề", draft: true },
  "childPage.journal.searchHint": { en: "Title", vi: "Tiêu đề", draft: true },
  "childPage.journal.countOne": { en: "1 note", vi: "1 ghi chép", draft: true },
  "childPage.journal.countMany": { en: "{n} notes", vi: "{n} ghi chép", draft: true },
  "childPage.journal.noMatch": { en: "No note matches", vi: "Không có ghi chép nào khớp", draft: true },
  // its one sentence (without it the primitive adds its English default)
  "childPage.journal.noMatchBody": { en: "Clear the search to see every note again.", vi: "Xóa ô tìm kiếm để xem lại tất cả ghi chép.", draft: true },
  "childPage.journal.clearSearch": { en: "Clear the search", vi: "Xóa ô tìm kiếm", draft: true },
  "childPage.journal.read": { en: "Read", vi: "Đọc", draft: true },
  "childPage.journal.edited": { en: "edited", vi: "đã sửa", draft: true },
  // C11 FAM (lead note, R14 Major 1: "name the author on every entry shown"). The list holds only who owns each note.
  // A note about a child ("student" journal) can be saved only by a teacher's account or by the child's own linked
  // sign-in (RLS student_journal_insert, 20251101045236; JournalEditor is the one writer): so a note owned by another
  // account is a teacher's, and one owned by the account signed in now was written on it. The teacher's NAME needs a
  // read this page does not make (status/C11-FAM.md).
  "childPage.journal.byTeacher": { en: "Written by a teacher", vi: "Do thầy cô viết", draft: true },
  "childPage.journal.byThisAccount": { en: "Written on this account", vi: "Viết từ tài khoản này", draft: true },
  // Videos (Minor 1): the grade words a parent reads beside each video (the stored value is unchanged), the times a
  // thing to practise came up (in how many of the last five videos), the play button, the journey loading
  "childPage.videos.grade.Superstar": { en: "Superstar", vi: "Xuất sắc", draft: true },
  "childPage.videos.grade.Amazing": { en: "Amazing", vi: "Tuyệt vời", draft: true },
  "childPage.videos.grade.GreatJob": { en: "Great job", vi: "Làm rất tốt", draft: true },
  "childPage.videos.grade.GoodTry": { en: "Good try", vi: "Đã cố gắng tốt", draft: true },
  "childPage.videos.grade.KeepTrying": { en: "Keep trying", vi: "Cố gắng thêm", draft: true },
  "childPage.videos.grade.NeedsHelp": { en: "More practice", vi: "Cần luyện thêm", draft: true },
  "childPage.videos.inVideos": { en: "In {n} videos", vi: "Trong {n} video", draft: true },
  "childPage.videos.play": { en: "Play {name}'s video", vi: "Xem video của {name}", draft: true },
  "childPage.videos.journeyLoading": { en: "Loading the speaking journey", vi: "Đang tải hành trình nói", draft: true },
  "childPage.examReports.title": { en: "Exam reports", vi: "Kết quả kiểm tra", draft: true },
  "childPage.examReports.sub": { en: "Reports posted by teachers, to read online or download as PDF.", vi: "Báo cáo do thầy cô đăng, để xem trực tuyến hoặc tải PDF.", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type FamilyCopyKey = keyof typeof familyCopy;
