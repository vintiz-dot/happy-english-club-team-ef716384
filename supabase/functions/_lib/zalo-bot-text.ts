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
      return `Đã dừng gửi báo cáo vào Zalo này. Muốn nhận lại, ba mẹ gửi mã 8 số trên trang báo cáo của con.\n(Stopped. To get reports again, send the 8-digit code from the report page.)`;
    case "help_linked":
      return `Đây là tin nhắn tự động của ${SCHOOL}. Zalo này đang nhận báo cáo buổi học của ${who || "con"}. Để trao đổi với giáo viên, ba mẹ vui lòng nhắn Zalo của nhà trường. Muốn dừng, nhắn: DỪNG`;
    case "help":
      return [
        `Xin chào! Đây là tin nhắn tự động của ${SCHOOL}.`,
        `Để nhận báo cáo buổi học của con qua Zalo, ba mẹ gửi vào đây mã 8 số trên trang báo cáo của con.`,
        `(Hello! To get your child's lesson reports here, send the 8-digit code shown on the report page.)`,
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

/** Formats a custom admin announcement for Zalo Bot delivery (strictly <= 2000 chars). */
export function customBroadcastMessage(title: string | null | undefined, body: string): string {
  const cleanTitle = clean(String(title ?? ""), 120);
  const cleanBody = String(body ?? "").replace(/\r\n/g, "\n").trim();
  if (!cleanBody) return "";
  const header = cleanTitle ? `${SCHOOL} — ${cleanTitle}` : `${SCHOOL}: Thông báo`;
  return `${header}\n\n${cleanBody}`.slice(0, 2000);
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
