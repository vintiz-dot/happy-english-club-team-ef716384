/**
 * Words for the student pages corrected in Aurelia STU-PAGES-R2 (schedule tab, analytics pop-up, class board line,
 * homework streak card, class reports for the child). Same shape as student.ts. Every Vietnamese line is a developer
 * draft (`draft: true`) until a Vietnamese speaker has read it. Voice (J1): plain, warm, short, never blaming; the
 * streak lines invite and never warn.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const studentPagesCopy = {
  // Schedule tab (StudentScheduleCalendar)
  "sched.next": { en: "Your next class", vi: "Buổi học tiếp theo của con", draft: true },
  "sched.noNext": { en: "No more classes this month.", vi: "Tháng này không còn buổi học nào.", draft: true },
  // C4 STU (R7 S4): after the month's last lesson the next class is looked for in the next two weeks
  "sched.noNextSoon": { en: "No class is planned in the next two weeks.", vi: "Hai tuần tới chưa có buổi học nào.", draft: true },
  "sched.nextLoading": { en: "Looking for your next class", vi: "Đang tìm buổi học tiếp theo", draft: true },
  "sched.classes": { en: "Classes", vi: "Buổi học", draft: true },
  "sched.upcoming": { en: "Upcoming classes", vi: "Buổi học sắp tới", draft: true },
  "sched.inClass": { en: "In class", vi: "Có mặt", draft: true },
  "sched.classComing": { en: "Class coming", vi: "Sắp có buổi học", draft: true },
  "sched.hwDue": { en: "Homework due", vi: "Bài tập đến hạn", draft: true },
  "sched.xp": { en: "XP earned", vi: "Điểm XP", draft: true },
  "sched.today": { en: "Today", vi: "Hôm nay", draft: true },
  "sched.tomorrow": { en: "Tomorrow", vi: "Ngày mai", draft: true },
  "sched.hw.todo": { en: "To do", vi: "Cần làm", draft: true },
  "sched.hw.handed": { en: "Handed in", vi: "Đã nộp", draft: true },
  "sched.hw.waiting": { en: "Waiting", vi: "Đang chờ", draft: true },
  "sched.hw.graded": { en: "Graded", vi: "Đã chấm", draft: true },
  "sched.runs": { en: "Classes in a row", vi: "Số buổi đi học liên tiếp", draft: true },
  // STU-PAGES-R3 (M3): what the register says for the child's own past lessons. Present reuses "sched.inClass".
  // The same words as the class report's attendance chip (lessonReportView attendanceLabel). No mark = no word.
  "sched.mark.late": { en: "Came a little late", vi: "Đến muộn một chút", draft: true },
  "sched.mark.absent": { en: "Absent", vi: "Vắng mặt", draft: true },
  "sched.mark.excused": { en: "Absent (excused)", vi: "Vắng có phép", draft: true },
  // the short word inside a day of the month (the popover and the legend carry the full words)
  "sched.cell.late": { en: "Late", vi: "Muộn", draft: true },
  "sched.cell.excused": { en: "Excused", vi: "Có phép", draft: true },
  // STU-PAGES-R3 (M4, m15): the tab's own header, and the family's words about the chosen child.
  "sched.title": { en: "My classes", vi: "Lớp học của con", draft: true },
  "sched.sub": { en: "Your lessons, attendance and homework in one place.", vi: "Buổi học, điểm danh và bài tập của con ở cùng một chỗ.", draft: true },
  "sched.titleFamily": { en: "{name}'s classes", vi: "Lớp học của {name}", draft: true },
  "sched.titleFamilyNoName": { en: "Classes", vi: "Lớp học", draft: true },
  "sched.subFamily": { en: "Lessons, attendance and homework in one place.", vi: "Buổi học, điểm danh và bài tập ở cùng một chỗ.", draft: true },
  "sched.nextFamily": { en: "{name}'s next class", vi: "Buổi học tiếp theo của {name}", draft: true },
  "sched.nextNoName": { en: "Next class", vi: "Buổi học tiếp theo", draft: true },
  "sched.monthLabel": { en: "Classes in the month", vi: "Các buổi học trong tháng", draft: true },

  // Analytics pop-up (StudentAnalyticsModal) and the class board line (StudentClassLeaderboard)
  "an.points": { en: "{n} points", vi: "{n} điểm", draft: true },
  "an.tab.skills": { en: "Skills", vi: "Kỹ năng", draft: true },
  "an.tab.homework": { en: "Homework", vi: "Bài tập", draft: true },
  "an.tab.points": { en: "Points", vi: "Điểm", draft: true },
  "an.tab.progress": { en: "Progress", vi: "Tiến bộ", draft: true },
  "an.tab.quests": { en: "Quests", vi: "Nhiệm vụ", draft: true },
  // C1 STU-PAGES (m10): the analytics pop-up's Homework tab speaks the words of its tab, no "Mission" or "Quest".
  "an.hw.progress": { en: "Homework progress", vi: "Tiến độ bài tập", draft: true },
  "an.hw.progressFailed": { en: "Homework progress could not be loaded.", vi: "Chưa tải được tiến độ bài tập.", draft: true },
  "an.hw.attendance": { en: "Attendance", vi: "Điểm danh", draft: true },
  "an.hw.list": { en: "Homework list", vi: "Danh sách bài tập", draft: true },
  "an.hw.done": { en: "Done", vi: "Đã xong", draft: true },
  "an.hw.rate": { en: "{n}% done", vi: "Đã xong {n}%", draft: true },
  "an.hw.none": { en: "No homework yet", vi: "Chưa có bài tập", draft: true },
  "an.hw.noneBody": { en: "New homework will show here.", vi: "Bài tập mới sẽ hiện ở đây.", draft: true },

  "board.schoolTop": { en: "{rank} of {of} in the whole school", vi: "Hạng {rank} trên {of} bạn trong cả trường", draft: true },

  // Class gallery with no child chosen (ClassWorkGallery)
  "gallery.pick": { en: "Choose a child to see the class gallery", vi: "Chọn một bạn nhỏ để xem phòng tranh của lớp", draft: true },
  "gallery.pickBody": { en: "Pick a child at the top of the page. Work their teacher shared with the class appears here.", vi: "Chọn một bạn nhỏ ở đầu trang. Bài làm cô/thầy chia sẻ với cả lớp sẽ hiện ở đây.", draft: true },

  // Class reports on the CHILD's own page (LessonReports audience "child"); the family's page keeps its wording.
  "rep.child.today": { en: "You today", vi: "Con hôm nay", draft: true },
  "rep.child.tryAtHome": { en: "Try at home", vi: "Con thử ở nhà nhé", draft: true },
  // STU-PAGES-R3 (m14): the askYourChild items are questions a parent asks; on the child's page they sit under this.
  "rep.child.familyAsks": { en: "Questions your family might ask you", vi: "Câu hỏi gia đình có thể hỏi con", draft: true },
  "rep.child.work": { en: "Your work", vi: "Bài làm của con", draft: true },
  "rep.due": { en: "due {date}", vi: "hạn {date}", draft: true },

  // Homework streak card (HomeworkStreakCard)
  "streak.title": { en: "Homework in a row", vi: "Bài tập nộp liên tiếp", draft: true },
  "streak.none": { en: "Hand in your next homework to start a run.", vi: "Nộp bài tập tiếp theo để bắt đầu một chuỗi nhé.", draft: true },
  "streak.current": { en: "{n} in a row", vi: "{n} bài liên tiếp", draft: true },
  "streak.best": { en: "Best: {n} in a row", vi: "Nhiều nhất: {n} bài liên tiếp", draft: true },
  "streak.keepGoing": { en: "Hand in your next homework to add one more.", vi: "Nộp bài tập tiếp theo để thêm một bài nữa nhé.", draft: true },
  // STU-PAGES-R3 (m8): the homework page's Calendar tab, in the child's words (the staff branch keeps its own).
  "hwcal.errorTitle": { en: "The homework calendar didn't load.", vi: "Không tải được lịch bài tập.", draft: true },
  "hwcal.emptyTitle": { en: "No homework yet", vi: "Chưa có bài tập nào", draft: true },
  "hwcal.emptyBody": { en: "Homework from your teacher appears here on the day it is due.", vi: "Bài tập cô/thầy giao sẽ hiện ở đây vào ngày đến hạn.", draft: true },
  "hwcal.dueToday": { en: "Due today", vi: "Hạn hôm nay", draft: true },
  "hwcal.dayTitle": { en: "Homework due {date}", vi: "Bài tập đến hạn {date}", draft: true },
  "hwcal.prev": { en: "Previous month", vi: "Tháng trước", draft: true },
  "hwcal.next": { en: "Next month", vi: "Tháng sau", draft: true },
  "hwcal.loading": { en: "Loading the calendar", vi: "Đang tải lịch", draft: true },
  // STU-PAGES-R3 (m15): a family sign-in reads the homework page about the chosen child.
  "hw.titleFamily": { en: "{name}'s homework", vi: "Bài tập của {name}", draft: true },
  "hw.titleFamilyNoName": { en: "Homework", vi: "Bài tập", draft: true },
  "streak.none.family": { en: "The next homework handed in starts a run.", vi: "Bài tập nộp tiếp theo sẽ bắt đầu một chuỗi.", draft: true },
  "streak.keepGoing.family": { en: "The next homework handed in adds one more.", vi: "Bài tập nộp tiếp theo sẽ thêm một bài nữa.", draft: true },
  "streak.earlyBird": { en: "Handed in early", vi: "Nộp sớm", draft: true },
} as const satisfies Record<string, CopyEntry>;

export type StudentPagesKey = keyof typeof studentPagesCopy;

/** Fill {name} placeholders, as student.ts `fill` does. */
export function fillPages(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
