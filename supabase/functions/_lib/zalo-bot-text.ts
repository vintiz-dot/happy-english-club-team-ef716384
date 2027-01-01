// What the school's Zalo Bot says (owner, 10 Dec 2026: approved lesson reports reach parents on Zalo by themselves,
// through the free Zalo Bot). Pure text, shared by the edge function zalo-bot and its unit test
// (scripts/zaloBot.test.ts). Zalo allows 1 to 2000 characters per message; everything here stays far below.
//
// The words are Vietnamese first (the parents' language), with one English line for a parent who reads English.
// They say only what is true of the lesson: points and class videos are named only when there are some.
// The Vietnamese is a draft until someone at the school reads it.

export interface ReportJob {
  studentName: string;
  className: string;
  lessonDate: string; // YYYY-MM-DD
  lessonTitle: string;
  points: number;
  clips: number;
  link: string; // the child's page, https://.../r/<token>
}

export type ReplyKind = "linked" | "full" | "wrong" | "locked" | "stopped" | "help" | "help_linked" | "none";

/** The one-time link that joins this Zalo to the child whose page the parent began from (20270101020000). */
export function connectText(link: string): string {
  return [
    `Xin chào! Ba mẹ bấm vào đây để nhận báo cáo buổi học của con: ${link}`,
    `Đường dẫn dùng một lần, trong 1 giờ, chỉ dành cho Zalo này.`,
    `(Hello! Tap the link to get your child's lesson reports here. It works once, for 1 hour, for this Zalo only.)`,
  ].join("\n");
}

const SCHOOL = "Happy English Club";
const clean = (s: string, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** "08/12" from "2026-12-08"; "" when the date is not one. */
export function dayMonth(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? ""));
  return m ? `${m[3]}/${m[2]}` : "";
}

/** "An", "An và Bình", "An, Bình và Chi". */
export function namesVi(names: string[]): string {
  const n = names.map((x) => clean(x, 60)).filter(Boolean);
  if (n.length <= 1) return n[0] ?? "";
  return `${n.slice(0, -1).join(", ")} và ${n[n.length - 1]}`;
}

/** The message for one approved report. */
export function reportMessage(j: ReportJob): string {
  const name = clean(j.studentName, 60) || "con";
  const where = [clean(j.className, 40) && `lớp ${clean(j.className, 40)}`, dayMonth(j.lessonDate) && `ngày ${dayMonth(j.lessonDate)}`]
    .filter(Boolean).join(", ");
  const lines = [`${SCHOOL}: báo cáo buổi học của ${name}${where ? ` (${where})` : ""} đã có.`];
  const title = clean(j.lessonTitle, 120);
  if (title) lines.push(`Bài học: ${title}`);
  const extras: string[] = [];
  if (j.points > 0) extras.push(`con được ${j.points} điểm thưởng`);
  if (j.clips > 0) extras.push(`có ${j.clips} video trong lớp`);
  if (extras.length) lines.push(`Hôm nay ${extras.join(" và ")}.`);
  lines.push(`Xem lớp đã học gì và con học thế nào: ${j.link}`);
  lines.push(`(New lesson report for ${name}. Tap the link to read it.)`);
  return lines.join("\n").slice(0, 2000);
}

/** The answer to a parent's message. names: the children this Zalo now gets; left: tries before the lock. */
export function replyText(kind: ReplyKind, names: string[] = [], left = 0): string {
  const who = namesVi(names);
  switch (kind) {
    case "linked":
      return [
        `Đã kết nối. Từ nay, mỗi khi giáo viên duyệt báo cáo buổi học của ${who || "con"}, ${SCHOOL} sẽ gửi tin nhắn vào đây.`,
        `Cảm ơn ba mẹ đã đồng hành cùng con. Muốn dừng, nhắn: DỪNG`,
        `(Connected. You will get each new lesson report here. To stop, send: STOP)`,
      ].join("\n");
    case "full":
      return `Mã đúng, nhưng con đã có đủ 6 Zalo nhận báo cáo. Ba mẹ vui lòng nhắn nhà trường để được hỗ trợ.\n(This child already has 6 Zalo accounts connected. Please message the school.)`;
    case "wrong":
      return `Mã chưa đúng. Ba mẹ xem lại mã 8 số trên trang báo cáo của con rồi gửi lại nhé${left > 0 ? ` (còn ${left} lần thử)` : ""}.\n(That code is not right. Please check the 8-digit code on your child's report page.)`;
    case "locked":
      return `Đã nhập sai mã nhiều lần. Ba mẹ vui lòng thử lại sau 24 giờ, hoặc nhắn nhà trường để được hỗ trợ.\n(Too many wrong codes. Please try again in 24 hours or message the school.)`;
    case "stopped":
      return `Đã dừng gửi báo cáo vào Zalo này. Muốn nhận lại, ba mẹ bấm nút Zalo trên trang báo cáo của con.\n(Stopped. To get reports again, tap the Zalo button on the report page.)`;
    case "help_linked":
      return `Đây là tin nhắn tự động của ${SCHOOL}. Zalo này đang nhận báo cáo buổi học của ${who || "con"}. Để trao đổi với giáo viên, ba mẹ vui lòng nhắn Zalo của nhà trường. Muốn dừng, nhắn: DỪNG`;
    case "help":
      return [
        `Xin chào! Đây là tin nhắn tự động của ${SCHOOL}.`,
        `Để nhận báo cáo buổi học của con qua Zalo, ba mẹ mở trang báo cáo của con và bấm nút “Nhận báo cáo qua Zalo”.`,
        `(Hello! To get your child's lesson reports here, open the report page and tap “Get reports on Zalo”.)`,
      ].join("\n");
    default:
      return "";
  }
}

/** The owner's own test message. */
export function testMessage(): string {
  return `${SCHOOL}: tin nhắn thử. Khi giáo viên duyệt báo cáo buổi học, phụ huynh sẽ nhận tin nhắn như thế này kèm đường dẫn đến báo cáo.\n(Test message. Parents get one like this, with the link, when a lesson report is approved.)`;
}

export type PreclassHomeworkStatus = "done" | "partial" | "not_done" | "unknown";

export interface PreclassReminderJob {
  studentName: string;
  className: string;
  startTime: string; // HH:MM or HH:MM:SS
  hoursBefore?: number;
  homeworkStatus: PreclassHomeworkStatus;
  needsParentHelp: boolean;
  parentHelpNote?: string | null;
  link?: string | null;
}

/** Formats "17:30:00" -> "17:30". */
export function shortClock(raw: string): string {
  const m = /^(\d{1,2}:\d{2})/.exec(String(raw ?? "").trim());
  return m ? m[1] : clean(raw, 10);
}

/**
 * 2-hour pre-class reminder message for parents (Vietnamese first + short English line, <= 2000 chars).
 * Reminds parents of class start time, all learning materials + homework, homework completion check,
 * and any parent-help note marked by the teacher.
 */
export function preclassReminderMessage(j: PreclassReminderJob): string {
  const name = clean(j.studentName, 60) || "con";
  const cls = clean(j.className, 40) || "lớp học";
  const time = shortClock(j.startTime);
  const hrs = Math.max(1, Math.min(6, Math.round(Number(j.hoursBefore) || 2)));

  const lines: string[] = [
    `${SCHOOL}: Nhắc lịch học hôm nay — lớp ${cls} của ${name} bắt đầu lúc ${time || "sắp tới"} (còn khoảng ${hrs} giờ nữa).`,
    `Nhờ ba mẹ nhắc ${name} mang đầy đủ sách vở, đồ dùng học tập và bài tập về nhà đến lớp nhé.`,
  ];

  if (j.homeworkStatus === "done") {
    lines.push(`Bài tập về nhà: ${name} đã hoàn thành — rất tốt!`);
  } else if (j.homeworkStatus === "partial") {
    lines.push(`Bài tập về nhà: ${name} mới làm một phần — nhờ ba mẹ nhắc con hoàn thiện trước giờ học nhé.`);
  } else if (j.homeworkStatus === "not_done") {
    lines.push(`Bài tập về nhà: ${name} chưa hoàn thành — nhờ ba mẹ nhắc con làm và mang theo hôm nay nhé.`);
  }

  if (j.needsParentHelp) {
    const note = clean(String(j.parentHelpNote ?? ""), 240);
    lines.push(
      note
        ? `Cần ba mẹ hỗ trợ thêm: ${note}`
        : `Cần ba mẹ hỗ trợ thêm: Nhờ ba mẹ dành khoảng 10 phút ôn bài hoặc kiểm tra bài tập cùng ${name} trước giờ học nhé.`,
    );
  }

  if (j.link && /^https:\/\//i.test(j.link)) {
    lines.push(`Trang theo dõi của con: ${j.link}`);
  }

  const hwEn =
    j.homeworkStatus === "done"
      ? "Homework: completed."
      : j.homeworkStatus === "partial"
        ? "Homework: partially done."
        : j.homeworkStatus === "not_done"
          ? "Homework: not done yet."
          : "Please bring homework.";
  const helpEn = j.needsParentHelp ? " Teacher asked for a little parent help before class." : "";
  lines.push(`(Class reminder: ${cls} at ${time || "soon"}. Please bring all learning materials. ${hwEn}${helpEn})`);

  return lines.join("\n").slice(0, 2000);
}

export interface HomeworkItem {
  title: string;
  body?: string | null;
  dueDate?: string | null; // YYYY-MM-DD
  className?: string | null;
  kind?: string | null; // standard | video | quiz
}

export interface HomeworkJob {
  studentName: string;
  items: HomeworkItem[];
  link?: string | null; // where the family sees and hands in homework, https://.../student/assignments
}

const HOMEWORK_LISTED = 5;
const HOMEWORK_BODY = 280;

/**
 * New homework for one child (owner, 17 Dec 2026). Everything that waited for the child goes as ONE message: the
 * class, each homework's title and due date, the teacher's instructions when there is just one, and the link once.
 * Vietnamese first with one English line; says only what the homework says (no invented praise, no countdowns).
 * "" when there is nothing to say.
 */
export function homeworkMessage(j: HomeworkJob): string {
  const items = (j.items ?? []).map((i) => ({ ...i, title: clean(i.title, 120) })).filter((i) => i.title);
  if (!items.length) return "";
  const name = clean(j.studentName, 60) || "con";
  const classes = [...new Set(items.map((i) => clean(String(i.className ?? ""), 40)).filter(Boolean))];
  const where = classes.length === 1 ? ` (lớp ${classes[0]})` : "";
  const lines = [
    items.length === 1
      ? `${SCHOOL}: ${name} có bài tập về nhà mới${where}.`
      : `${SCHOOL}: ${name} có ${items.length} bài tập về nhà mới${where}.`,
  ];
  for (const i of items.slice(0, HOMEWORK_LISTED)) {
    const due = dayMonth(String(i.dueDate ?? ""));
    const video = i.kind === "video" ? " (quay video)" : "";
    const cls = classes.length > 1 && clean(String(i.className ?? ""), 40) ? ` - lớp ${clean(String(i.className), 40)}` : "";
    lines.push(`• ${i.title}${video}${cls}${due ? ` - hạn nộp ${due}` : ""}`);
  }
  if (items.length > HOMEWORK_LISTED) lines.push(`• và ${items.length - HOMEWORK_LISTED} bài khác`);
  if (items.length === 1) {
    const raw = clean(String(items[0].body ?? ""), 2000);
    if (raw) lines.push(raw.length > HOMEWORK_BODY ? `${raw.slice(0, HOMEWORK_BODY - 1).trimEnd()}…` : raw);
  }
  const link = j.link && /^https:\/\//i.test(j.link) ? j.link : "";
  if (link) lines.push(`Xem và nộp bài: ${link}`);
  const dues = items.map((i) => dayMonth(String(i.dueDate ?? ""))).filter(Boolean);
  const dueEn = items.length === 1 && dues.length ? `, due ${dues[0]}` : "";
  lines.push(`(New homework for ${name}${items.length > 1 ? `: ${items.length} pieces` : dueEn}.${link ? " Open the link to see it." : ""})`);
  return lines.join("\n").slice(0, 2000);
}

/** Formats a custom admin announcement for Zalo Bot delivery (strictly <= 2000 chars). */
export function customBroadcastMessage(title: string | null | undefined, body: string): string {
  const cleanTitle = clean(String(title ?? ""), 120);
  const cleanBody = String(body ?? "").replace(/\r\n/g, "\n").trim();
  if (!cleanBody) return "";
  const header = cleanTitle ? `${SCHOOL} — ${cleanTitle}` : `${SCHOOL}: Thông báo`;
  return `${header}\n\n${cleanBody}`.slice(0, 2000);
}

export type TeacherAlertKind = "recording_uploaded" | "lark_uploaded" | "report_ready" | "register_unmarked";

export interface TeacherAlertJob {
  kind: TeacherAlertKind;
  className: string;
  lessonDate: string; // YYYY-MM-DD
  startTime?: string | null; // HH:MM or HH:MM:SS
  sessionId: string;
  siteBase?: string | null;
  recordingComplete?: boolean;
  hasStudentsMic?: boolean;
  /** Newly arrived Lark transmitter numbers (e.g. ["1", "2", "3", "4"]). */
  arrivedMics?: string[];
  /** All Lark transmitter numbers currently held on the server for this lesson. */
  allMics?: string[];
  minutes?: number | null;
  lessonTitle?: string | null;
  rebuild?: boolean;
  voiceQuestions?: number;
}

function formatMicList(mics: string[] | undefined): string {
  const nums = [...new Set((mics ?? []).map((x) => clean(String(x), 4)).filter((x) => /^[1-8]$/.test(x)))]
    .sort((a, b) => Number(a) - Number(b));
  if (!nums.length) return "";
  return nums.length === 1 ? `Lark mic ${nums[0]}` : `Lark mics ${nums.join(", ")}`;
}

/** Direct link to the lesson report / recording page for teachers. */
export function lessonReportLink(siteBase: string | null | undefined, sessionId: string): string {
  const base = String(siteBase || "https://user.hanoienglish.com").replace(/\/+$/, "");
  return `${base}/teacher/lesson-report/${sessionId}`;
}

/** Direct link to open a lesson's attendance register for teachers. */
export function lessonAttendanceLink(siteBase: string | null | undefined, sessionId: string): string {
  const base = String(siteBase || "https://user.hanoienglish.com").replace(/\/+$/, "");
  return `${base}/teacher/attendance?session=${sessionId}`;
}

/**
 * Teacher Zalo Bot alert when lesson uploads reach the server or when a lesson report draft is ready.
 * Pure, plain English, zero emoji, <= 2000 chars, always keeps the direct link.
 */
export function teacherAlertMessage(j: TeacherAlertJob): string {
  const cls = clean(j.className, 50) || "your class";
  const whenParts = [dayMonth(j.lessonDate), j.startTime ? shortClock(j.startTime) : ""].filter(Boolean);
  const where = whenParts.length ? `${cls} (${whenParts.join(", ")})` : cls;
  const link = lessonReportLink(j.siteBase, j.sessionId);

  if (j.kind === "recording_uploaded") {
    const mins = typeof j.minutes === "number" && j.minutes > 0 ? ` (${Math.round(j.minutes)} min)` : "";
    const received: string[] = [`classroom recording${mins}`];
    if (j.hasStudentsMic) received.push("students' mic");
    const micsText = formatMicList(j.allMics);
    if (micsText) received.push(micsText);

    const lines = [
      `${SCHOOL}: Lesson recording uploaded to the server for ${where}.`,
      `On the server now: ${received.join(", ")}.`,
      micsText
        ? "The server is processing the audio and will message you when the lesson report is ready."
        : "You can upload the Lark mics when ready, or the server will build the lesson report automatically.",
      `Lesson page: ${link}`,
    ];
    return lines.join("\n").slice(0, 2000);
  }

  if (j.kind === "lark_uploaded") {
    const just = formatMicList(j.arrivedMics?.length ? j.arrivedMics : j.allMics) || "Lark mics";
    const all = formatMicList(j.allMics);
    const sameList = !all || all === just;
    const lines = [
      `${SCHOOL}: Lark mic uploads arrived on the server for ${where}.`,
      sameList ? `Received on server: ${just}.` : `Just arrived: ${just}. Server now holds: ${all}.`,
      j.recordingComplete === false
        ? "It is safe to unplug the transmitters. Waiting for the classroom recording to finish uploading before building the report."
        : "It is safe to unplug the transmitters. The server is processing the audio and will message you when the lesson report is ready.",
      `Lesson page: ${link}`,
    ];
    return lines.join("\n").slice(0, 2000);
  }

  if (j.kind === "register_unmarked") {
    const registerLink = lessonAttendanceLink(j.siteBase, j.sessionId);
    return [
      `${SCHOOL}: Attendance register is not saved yet for ${where}.`,
      "Please check each child's mark and save the register so the lesson is recorded as held and its report can be approved.",
      `Open register: ${registerLink}`,
    ].join("\n").slice(0, 2000);
  }

  // report_ready
  const title = clean(String(j.lessonTitle ?? ""), 120);
  const vq = Math.max(0, Math.round(Number(j.voiceQuestions ?? 0)));
  const lines = [
    `${SCHOOL}: ${j.rebuild ? "Updated lesson report is ready to review" : "Lesson report is ready to review"} for ${where}.`,
  ];
  if (title) lines.push(`Lesson: ${title}`);
  if (vq > 0) {
    lines.push(`${vq} voice ${vq === 1 ? "question is" : "questions are"} waiting on the page.`);
  }
  lines.push(`Open to check and approve: ${link}`);
  return lines.join("\n").slice(0, 2000);
}

/** What Zalo's answer to sendMessage means for the queue. */
export type SendOutcome = "ok" | "gone" | "quota" | "token" | "retry" | "bad";
export function sendOutcome(httpStatus: number, ok: boolean, errorCode: number | null): SendOutcome {
  if (ok) return "ok";
  const code = errorCode ?? httpStatus;
  if (code === 422) return "gone"; // Zalo may not write to this chat: the person removed or blocked the bot
  if (code === 429) return "quota"; // the month's free messages are used up (or too many at once)
  if (code === 401 || code === 404) return "token"; // the token is not accepted any more
  if (httpStatus === 0 || httpStatus >= 500 || code === 408) return "retry";
  return "bad";
}
