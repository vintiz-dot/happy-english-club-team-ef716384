/**
 * Client-side pure mirror of Zalo Bot pre-class reminder & custom broadcast text formatting
 * (for live preview and validation inside Admin > Announcements).
 */
export type PreclassHomeworkStatus = "done" | "partial" | "not_done" | "unknown";

export interface PreclassReminderPreviewInput {
  studentName: string;
  className: string;
  startTime: string;
  hoursBefore?: number;
  homeworkStatus: PreclassHomeworkStatus;
  needsParentHelp: boolean;
  parentHelpNote?: string | null;
  link?: string | null;
}

const SCHOOL = "Happy English Club";
const clean = (s: string, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function shortClock(raw: string): string {
  const m = /^(\d{1,2}:\d{2})/.exec(String(raw ?? "").trim());
  return m ? m[1] : clean(raw, 10);
}

export function buildPreclassReminderPreview(j: PreclassReminderPreviewInput): string {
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

export function buildCustomBroadcastPreview(title: string | null | undefined, body: string): string {
  const cleanTitle = clean(String(title ?? ""), 120);
  const cleanBody = String(body ?? "").replace(/\r\n/g, "\n").trim();
  if (!cleanBody) return "";
  const header = cleanTitle ? `${SCHOOL} — ${cleanTitle}` : `${SCHOOL}: Thông báo`;
  return `${header}\n\n${cleanBody}`.slice(0, 2000);
}
