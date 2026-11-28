/**
 * Words for the student surfaces, written under docs/EXPERIENCE_DESIGN_BRIEF.md (J2). One small typed
 * dictionary: every entry is { en, vi }. Only strings written or rewritten under the brief live here.
 *
 * `draft: true` marks Vietnamese drafted by the developer and not yet read by a Vietnamese speaker (brief J2,
 * Part L question 9): the list is handed to the owner, and nothing marked draft is final.
 *
 * Voice (J1): plain, warm, short. No exclamation marks for adults, at most one per screen for children; say what
 * happened and what to do; never blame ("This is the next thing", not "This is late").
 * `{name}` style placeholders are filled by `fill()`.
 */
export type StudentCopyKey = keyof typeof studentCopy;

export interface CopyEntry {
  en: string;
  vi: string;
  /** Vietnamese drafted by the developer; a Vietnamese speaker has not read it yet. */
  draft?: true;
}

export const studentCopy = {
  // ---- Look (Profile)
  "look.title": { en: "Look", vi: "Giao diện", draft: true },
  "look.help": { en: "Choose how your page looks.", vi: "Chọn giao diện cho trang của con.", draft: true },
  "look.playful": { en: "Playful", vi: "Vui nhộn", draft: true },
  "look.classic": { en: "Classic", vi: "Cổ điển", draft: true },
  "look.pip": { en: "Show Pip", vi: "Hiện Pip", draft: true },
  "look.vi": { en: "Vietnamese under the English", vi: "Tiếng Việt dưới tiếng Anh", draft: true },

  // ---- Moving up (F3)
  "moving.line": { en: "A new school year. Your space has grown with you.", vi: "Năm học mới. Không gian của con đã lớn lên cùng con.", draft: true },

  // ---- Navigation (brief G1): one short word each; early and young see the Vietnamese beneath
  "nav.home": { en: "Home", vi: "Trang chủ", draft: true },
  "nav.homework": { en: "Homework", vi: "Bài tập", draft: true },
  "nav.lessons": { en: "Lessons", vi: "Bài học", draft: true },
  "nav.classReports": { en: "Class Reports", vi: "Báo cáo lớp", draft: true },
  "nav.record": { en: "Record", vi: "Quay video", draft: true },
  "nav.schedule": { en: "My Classes", vi: "Lớp của con", draft: true },
  "nav.reports": { en: "Reports", vi: "Báo cáo", draft: true },
  "nav.journal": { en: "Journal", vi: "Nhật ký", draft: true },
  "nav.tuition": { en: "Tuition", vi: "Học phí", draft: true },
  "nav.achievements": { en: "Achievements", vi: "Thành tích", draft: true },
  "nav.resources": { en: "Resources", vi: "Tài liệu", draft: true },
  "nav.vocabulary": { en: "Vocabulary", vi: "Từ vựng", draft: true },
  "nav.myWork": { en: "My Work", vi: "Bài của con", draft: true },
  "nav.classGallery": { en: "Class Gallery", vi: "Góc của lớp", draft: true },
  "nav.videos": { en: "My Videos", vi: "Video của con", draft: true },
  "nav.pictureReader": { en: "Picture Reader", vi: "Đọc qua hình", draft: true },
  "nav.defend": { en: "Defend My Level", vi: "Bảo vệ cấp độ", draft: true },
  "nav.me": { en: "Me", vi: "Của con", draft: true },
  "nav.grownups": { en: "Grown-ups", vi: "Người lớn", draft: true },
  "nav.more": { en: "More", vi: "Thêm", draft: true },

  // ---- Grown-ups (money and the rest, behind one door for the younger bands)
  "grownups.title": { en: "For grown-ups", vi: "Dành cho người lớn", draft: true },
  "grownups.help": { en: "Tuition, reports and the rest of the app are here.", vi: "Học phí, báo cáo và các mục khác của ứng dụng ở đây.", draft: true },
  "grownups.everything": { en: "Everything else", vi: "Các mục khác", draft: true },

  // ---- Home (brief G2-G5)
  "greet.morning": { en: "Good morning", vi: "Chào buổi sáng", draft: true },
  "greet.afternoon": { en: "Good afternoon", vi: "Chào buổi chiều", draft: true },
  "greet.evening": { en: "Good evening", vi: "Chào buổi tối", draft: true },
  "hello.name": { en: "Hello, {name}", vi: "Xin chào, {name}", draft: true },
  "next.label": { en: "The next thing", vi: "Việc tiếp theo", draft: true },
  "next.open": { en: "Open my homework", vi: "Mở bài tập", draft: true },
  "next.due": { en: "Due {date}", vi: "Hạn nộp {date}", draft: true },
  "next.noDue": { en: "No due date", vi: "Chưa có hạn nộp", draft: true },
  "next.todoOne": { en: "1 thing to do", vi: "1 việc cần làm", draft: true },
  "next.todoMany": { en: "{n} things to do", vi: "{n} việc cần làm", draft: true },
  "next.class": { en: "Your next class", vi: "Buổi học tiếp theo", draft: true },
  "next.loading": { en: "Finding your homework…", vi: "Đang tìm bài tập…", draft: true },
  "next.error": { en: "We couldn't load your homework.", vi: "Không tải được bài tập.", draft: true },
  "next.retry": { en: "Try again", vi: "Thử lại", draft: true },
  "next.retrying": { en: "Trying…", vi: "Đang thử…", draft: true },
  "listen": { en: "Listen", vi: "Nghe", draft: true },
  "door.homework": { en: "My homework", vi: "Bài tập của con", draft: true },
  "door.video": { en: "Make my video", vi: "Quay video của con", draft: true },
  "door.stars": { en: "My stars", vi: "Sao của con", draft: true },
  "stars.count": { en: "{n} stars", vi: "{n} ngôi sao", draft: true },
  "stars.shelf": { en: "Full jars", vi: "Những lọ đã đầy", draft: true },
  "week.title": { en: "This week", vi: "Tuần này", draft: true },
  "week.best": { en: "Best: {n} days", vi: "Tốt nhất: {n} ngày", draft: true },
  "class.stars": { en: "Our class has {n} stars", vi: "Lớp mình có {n} ngôi sao", draft: true },
  "class.title": { en: "Our class", vi: "Lớp của mình", draft: true },
  "class.you": { en: "You: {n} points", vi: "Con: {n} điểm", draft: true },
  "class.points": { en: "{n} points", vi: "{n} điểm", draft: true },
  "class.near": { en: "Near you", vi: "Những bạn gần con", draft: true },
  "class.gain": { en: "You gained {n} points this week.", vi: "Tuần này con được thêm {n} điểm.", draft: true },
  "class.table": { en: "Class table", vi: "Bảng của lớp", draft: true },
  "class.mine": { en: "My progress", vi: "Tiến trình của tôi", draft: true },
  "class.loading": { en: "Counting up the points…", vi: "Đang tính điểm…", draft: true },
  "path.title": { en: "Your week", vi: "Tuần của con", draft: true },
  "path.lesson": { en: "Class", vi: "Buổi học", draft: true },
  "path.homework": { en: "Homework", vi: "Bài tập", draft: true },
  "path.done": { en: "Done", vi: "Xong", draft: true },
  "level.toNext": { en: "{n} XP to Level {level}", vi: "Còn {n} XP để lên Cấp {level}", draft: true },
  "level.label": { en: "Level {n}", vi: "Cấp {n}", draft: true },
  "streak.days": { en: "{n} days in a row", vi: "{n} ngày liên tiếp", draft: true },
  "streak.best": { en: "Best: {n} days", vi: "Tốt nhất: {n} ngày", draft: true },
  "streak.welcome": { en: "Welcome back. Your best is {n} days.", vi: "Chào mừng con trở lại. Kỷ lục của con là {n} ngày.", draft: true },
  "quests.title": { en: "Quests", vi: "Nhiệm vụ", draft: true },
  "badges.title": { en: "Badges", vi: "Huy hiệu", draft: true },
  "me.title": { en: "Me", vi: "Của con", draft: true },
  "profile.edit": { en: "Edit my profile", vi: "Sửa hồ sơ của con", draft: true },
  "teen.upNext": { en: "Up next", vi: "Sắp tới", draft: true },
  "teen.lessons": { en: "Recent lessons", vi: "Các buổi học gần đây", draft: true },

  // ---- The finish line (brief I7): shown when there is nothing left to do today
  "finish.early": { en: "All done! See you in class.", vi: "Xong rồi! Hẹn gặp con ở lớp.", draft: true },
  "finish.young": { en: "You finished everything for today.", vi: "Con đã làm xong mọi việc hôm nay.", draft: true },
  "finish.junior": { en: "Nothing left today.", vi: "Hôm nay không còn việc nào.", draft: true },
  "finish.teen": { en: "You're up to date.", vi: "Bạn đã hoàn thành mọi việc.", draft: true },
  "finish.nextClass": { en: "Next class: {when}", vi: "Buổi học tiếp theo: {when}", draft: true },

  // ---- Pip's lines (brief I2): pleased to see the child, praises what was done, never sad, never "come back".
  "pip.hello.1": { en: "Nice to see you.", vi: "Rất vui được gặp con.", draft: true },
  "pip.hello.2": { en: "Let's say one new thing in English today.", vi: "Hôm nay mình cùng nói một điều mới bằng tiếng Anh nhé.", draft: true },
  "pip.hello.3": { en: "Welcome back.", vi: "Chào mừng con trở lại.", draft: true },
  "pip.homework.1": { en: "Your homework is ready when you are.", vi: "Bài tập đã sẵn sàng khi con muốn làm.", draft: true },
  "pip.homework.2": { en: "There is something new to try.", vi: "Có một điều mới để thử.", draft: true },
  "pip.homework.3": { en: "One step at a time. Start with the next thing.", vi: "Từng bước một. Con bắt đầu với việc tiếp theo nhé.", draft: true },
  "pip.done.1": { en: "You finished your homework.", vi: "Con đã làm xong bài tập.", draft: true },
  "pip.done.2": { en: "All your homework is done.", vi: "Bài tập của con đã xong hết.", draft: true },
  "pip.done.3": { en: "That is a lot of work finished.", vi: "Con đã hoàn thành rất nhiều việc.", draft: true },
  "pip.days.1": { en: "You have been here {n} days in a row.", vi: "Con đã học {n} ngày liên tiếp.", draft: true },
  // ---- Homework page (Phase 7 round 1)
  "hw.title": { en: "My homework", vi: "Bài tập của con", draft: true },
  "hw.hero.doing": { en: "Let's do this!", vi: "Cùng làm nào!", draft: true },
  "hw.hero.allDone": { en: "All done!", vi: "Xong hết rồi!", draft: true },
  "hw.stat.todo": { en: "To do", vi: "Cần làm", draft: true },
  "hw.stat.late": { en: "Late", vi: "Trễ hạn", draft: true },
  "hw.stat.done": { en: "Done", vi: "Đã xong", draft: true },
  "hw.tab.todo": { en: "To do", vi: "Cần làm", draft: true },
  "hw.tab.done": { en: "Done", vi: "Đã xong", draft: true },
  "hw.tab.calendar": { en: "Calendar", vi: "Lịch", draft: true },
  "hw.section.late": { en: "Late — do these first", vi: "Trễ hạn — làm những bài này trước", draft: true },
  "hw.section.next": { en: "Coming up", vi: "Sắp tới", draft: true },
  "hw.section.old": { en: "Older homework you missed", vi: "Bài tập cũ con chưa làm", draft: true },
  "hw.grownups": { en: "Grown-ups: all homework", vi: "Người lớn: tất cả bài tập", draft: true },
  "hw.moreCards": { en: "Want more? {n} vocabulary cards are ready.", vi: "Con muốn học thêm không? {n} thẻ từ vựng đã sẵn sàng.", draft: true },

  // ---- A grade the teacher has marked (one moment per visit)
  "grade.line": { en: "Grade: {grade}", vi: "Điểm: {grade}", draft: true },
  "grade.marked": { en: "Your teacher marked your homework.", vi: "Cô giáo đã chấm bài của con.", draft: true },
  "grade.moreOne": { en: "1 more homework was marked.", vi: "Có 1 bài tập khác cũng đã được chấm.", draft: true },
  "grade.moreMany": { en: "{n} more homeworks were marked.", vi: "Có {n} bài tập khác cũng đã được chấm.", draft: true },
  "grade.wrote": { en: "Your teacher wrote:", vi: "Cô giáo viết:", draft: true },
  "grade.close": { en: "Close", vi: "Đóng", draft: true },

  // ---- Handing in
  "handin.sentExcl": { en: "Sent to your teacher!", vi: "Đã gửi cho cô giáo!", draft: true },
  "handin.sent": { en: "Sent to your teacher.", vi: "Đã gửi cho cô giáo.", draft: true },
  "handin.teen": { en: "Handed in", vi: "Đã nộp bài", draft: true },

  // ---- Vocabulary review and Defend My Level
  "srs.knew": { en: "Got it", vi: "Con nhớ rồi", draft: true },
  "srs.again": { en: "This one will come back soon. The answer: {answer}", vi: "Thẻ này sẽ quay lại sớm. Đáp án: {answer}", draft: true },
  "defend.sent": { en: "Sent to your teacher", vi: "Đã gửi cho cô giáo", draft: true },

  // ---- Moments: a level reached, a birthday (Phase 9)
  "level.reached": { en: "You reached Level {level}", vi: "Con đã lên Cấp {level}", draft: true },
  "level.moment": { en: "Your level grew.", vi: "Cấp của con đã tăng lên.", draft: true },
  "birthday.title": { en: "Happy birthday, {name}", vi: "Chúc mừng sinh nhật, {name}", draft: true },
  "sound.on": { en: "Sound on", vi: "Đang bật âm thanh", draft: true },
  "sound.off": { en: "Sound off", vi: "Đang tắt âm thanh", draft: true },

  // ---- Aurelia STU-HOME (29 Nov 2026): the home's status line, the next thing, progress, states
  "status.openOne": { en: "One thing is open.", vi: "Còn một việc cần làm.", draft: true },
  "status.openMany": { en: "{n} things are open.", vi: "Còn {n} việc cần làm.", draft: true },
  "status.dueToday": { en: "The next is due today.", vi: "Việc tiếp theo có hạn hôm nay.", draft: true },
  "status.dueTomorrow": { en: "The next is due tomorrow.", vi: "Việc tiếp theo có hạn ngày mai.", draft: true },
  "status.dueOn": { en: "The next is due {date}.", vi: "Việc tiếp theo có hạn {date}.", draft: true },
  "status.allDone": { en: "Everything is handed in.", vi: "Mọi bài tập đã được nộp.", draft: true },
  "next.dueToday": { en: "Due today", vi: "Hạn hôm nay", draft: true },
  "next.dueTomorrow": { en: "Due tomorrow", vi: "Hạn ngày mai", draft: true },
  "next.moreOne": { en: "1 other thing is open", vi: "Còn 1 việc khác", draft: true },
  "next.moreMany": { en: "{n} other things are open", vi: "Còn {n} việc khác", draft: true },
  "work.title": { en: "Also open", vi: "Các việc khác", draft: true },
  "work.all": { en: "All homework", vi: "Tất cả bài tập", draft: true },
  "progress.ring": { en: "Level {level}: {current} of {next} XP", vi: "Cấp {level}: {current} trên {next} XP", draft: true },
  "progress.loading": { en: "Counting your points", vi: "Đang tính điểm của con", draft: true },
  "progress.error": { en: "We couldn't load your level.", vi: "Không tải được cấp độ của con.", draft: true },
  "progress.none": { en: "Your level appears here after your first points.", vi: "Cấp độ của con sẽ hiện ở đây sau khi con có điểm đầu tiên.", draft: true },
  "journey.title": { en: "Your journey", vi: "Hành trình của con", draft: true },
  "journey.toGo": { en: "{n} XP to go", vi: "Còn {n} XP", draft: true },
  "class.tableBelow": { en: "The class table is below.", vi: "Bảng của lớp ở bên dưới.", draft: true },
  "profile.loading": { en: "Opening your page", vi: "Đang mở trang của con", draft: true },
  "profile.error": { en: "We couldn't open your page.", vi: "Không mở được trang của con.", draft: true },
  "profile.errorBody": { en: "Nothing was changed. Check the connection and try again.", vi: "Không có gì bị thay đổi. Hãy kiểm tra kết nối và thử lại.", draft: true },
  "profile.pick": { en: "Choose a child at the top of the page to open their home.", vi: "Chọn một bạn nhỏ ở đầu trang để mở trang của bạn ấy.", draft: true },
  "profile.card": { en: "Your profile card", vi: "Thẻ hồ sơ của con", draft: true },
  "badges.earnedCount": { en: "{n} earned", vi: "Đã đạt {n}", draft: true },
  "badges.earnedOf": { en: "{n} of {total} earned", vi: "Đã đạt {n} trên {total}", draft: true },
  "badges.earned": { en: "Earned", vi: "Đã đạt", draft: true },
  "badges.notYet": { en: "Not yet", vi: "Chưa đạt", draft: true },
  "badges.featured": { en: "On your card", vi: "Trên thẻ của con", draft: true },
  "badges.featureHelp": { en: "Tap an earned badge to show it on your profile card.", vi: "Chạm vào một huy hiệu đã đạt để hiện nó trên thẻ hồ sơ của con.", draft: true },
  "monitor.title": { en: "Class monitor", vi: "Lớp trưởng", draft: true },
  "monitor.body": { en: "You help your teacher lead the class.", vi: "Con giúp thầy cô dẫn dắt lớp.", draft: true },
  "challenges.title": { en: "Daily challenges", vi: "Thử thách hằng ngày", draft: true },
  "challenges.count": { en: "{n} of {total} done today", vi: "Hôm nay đã xong {n} trên {total}", draft: true },
  "challenges.allDone": { en: "Today's challenges are done.", vi: "Con đã xong các thử thách hôm nay.", draft: true },
  "challenges.done": { en: "Done", vi: "Xong", draft: true },
  "challenge.checkin": { en: "Daily check-in", vi: "Điểm danh hằng ngày", draft: true },
  "challenge.checkin.body": { en: "Open your homework page", vi: "Mở trang bài tập", draft: true },
  "challenge.homework": { en: "Homework hero", vi: "Siêu sao bài tập", draft: true },
  "challenge.homework.body": { en: "Finish your open homework", vi: "Làm xong bài tập đang mở", draft: true },
  "challenge.class": { en: "Class champion", vi: "Nhà vô địch lớp học", draft: true },
  "challenge.class.body": { en: "Come to a lesson", vi: "Đến một buổi học", draft: true },
  "demo.eyebrow": { en: "Happy English Club", vi: "Happy English Club", draft: true },
  "demo.title": { en: "Welcome, {name}", vi: "Chào mừng {name}", draft: true },
  "demo.body": { en: "You are not in a class yet. When you join one, this page fills with your own homework, lessons and progress.", vi: "Con chưa vào lớp nào. Khi con vào lớp, trang này sẽ có bài tập, buổi học và tiến bộ của chính con.", draft: true },
  "demo.findTitle": { en: "What you will find here", vi: "Những gì con sẽ thấy ở đây", draft: true },
  "demo.find.homework": { en: "Your next homework, first on the page, and a place to hand it in.", vi: "Bài tập tiếp theo ở đầu trang, và nơi để nộp bài.", draft: true },
  "demo.find.lessons": { en: "Each lesson: what you learned and the words to practise.", vi: "Từng buổi học: con đã học gì và những từ cần luyện.", draft: true },
  "demo.find.points": { en: "Points for the work you do, and a level that grows with them.", vi: "Điểm cho những việc con làm, và cấp độ tăng lên cùng số điểm.", draft: true },
  "demo.find.badges": { en: "Badges for handing in homework and coming to class.", vi: "Huy hiệu khi nộp bài và đến lớp.", draft: true },
  "demo.find.videos": { en: "Videos you record in English for your teacher.", vi: "Video con quay bằng tiếng Anh gửi thầy cô.", draft: true },
  "demo.joinTitle": { en: "Join a class", vi: "Vào một lớp học", draft: true },
  "demo.joinBody": { en: "Choose a class and send a request. The school will confirm it.", vi: "Chọn một lớp và gửi yêu cầu. Nhà trường sẽ xác nhận.", draft: true },
  "tour.page.title": { en: "This is your page", vi: "Đây là trang của con", draft: true },
  "tour.page.body": { en: "Once you are in a class, your homework and lessons appear here.", vi: "Khi con vào lớp, bài tập và buổi học sẽ hiện ở đây.", draft: true },
  "tour.find.title": { en: "What you can do", vi: "Những việc con có thể làm", draft: true },
  "tour.find.body": { en: "Hand in homework, record videos in English, read about your lessons and collect badges.", vi: "Nộp bài, quay video bằng tiếng Anh, đọc về buổi học và sưu tầm huy hiệu.", draft: true },
  "tour.join.title": { en: "Join a class", vi: "Vào một lớp học", draft: true },
  "tour.join.body": { en: "Choose a class below and send a request. The school will confirm it.", vi: "Chọn một lớp bên dưới và gửi yêu cầu. Nhà trường sẽ xác nhận.", draft: true },
  "tour.next": { en: "Next", vi: "Tiếp", draft: true },
  "tour.back": { en: "Back", vi: "Quay lại", draft: true },
  "tour.start": { en: "Start", vi: "Bắt đầu", draft: true },
  "tour.skip": { en: "Skip the tour", vi: "Bỏ qua phần giới thiệu", draft: true },
  "tour.close": { en: "Close the tour", vi: "Đóng phần giới thiệu", draft: true },
} as const satisfies Record<string, CopyEntry>;

/** Pip's pools by what is true today. A line is picked by the day and the child, so it changes tomorrow, not on every render. */
export const pipPools = {
  hello: ["pip.hello.1", "pip.hello.2", "pip.hello.3"],
  homework: ["pip.homework.1", "pip.homework.2", "pip.homework.3"],
  done: ["pip.done.1", "pip.done.2", "pip.done.3"],
  days: ["pip.days.1"],
} as const satisfies Record<string, readonly StudentCopyKey[]>;


/** Fills {name} style placeholders. */
export function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, k) => (k in vars ? String(vars[k]) : whole));
}
