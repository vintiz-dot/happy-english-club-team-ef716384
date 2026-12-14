import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  customBroadcastMessage,
  preclassReminderMessage,
} from "../supabase/functions/_lib/zalo-bot-text";
import {
  buildCustomBroadcastPreview,
  buildPreclassReminderPreview,
} from "../src/lib/zaloParentMessages";

describe("Pre-class Homework Check, 2h Zalo Reminders & Custom Parent Broadcasts", () => {
  it("formats 2-hour pre-class reminders identically on server and client under 2000 chars", () => {
    const input = {
      studentName: "An Nguyen",
      className: "Venus",
      startTime: "17:30:00",
      hoursBefore: 2,
      homeworkStatus: "not_done" as const,
      needsParentHelp: true,
      parentHelpNote: "Review Unit 4 spelling words together",
      link: "https://user.hanoienglish.com/r/0123456789abcdef0123456789abcdef",
    };
    const serverMsg = preclassReminderMessage(input);
    const clientMsg = buildPreclassReminderPreview(input);
    expect(serverMsg).toBe(clientMsg);
    expect(serverMsg.length).toBeLessThanOrEqual(2000);
    expect(serverMsg).toContain("lớp Venus");
    expect(serverMsg).toContain("17:30");
    expect(serverMsg).toContain("mang đầy đủ sách vở, đồ dùng học tập và bài tập về nhà");
    expect(serverMsg).toContain("chưa hoàn thành");
    expect(serverMsg).toContain("Cần ba mẹ hỗ trợ thêm: Review Unit 4 spelling words together");
  });

  it("handles done homework without parent help cleanly", () => {
    const msg = preclassReminderMessage({
      studentName: "Binh",
      className: "Jupiter",
      startTime: "18:00",
      homeworkStatus: "done",
      needsParentHelp: false,
    });
    expect(msg).toContain("đã hoàn thành");
    expect(msg).not.toContain("Cần ba mẹ hỗ trợ thêm");
    expect(msg).toContain("Homework: completed.");
  });

  it("formats custom Zalo broadcasts cleanly and enforces Zalo's 2000-char limit", () => {
    const s = customBroadcastMessage("Lịch nghỉ lễ", "Trung tâm nghỉ Thứ 2 tuần tới.");
    const c = buildCustomBroadcastPreview("Lịch nghỉ lễ", "Trung tâm nghỉ Thứ 2 tuần tới.");
    expect(s).toBe(c);
    expect(s).toContain("Happy English Club — Lịch nghỉ lễ");
    expect(s).toContain("Trung tâm nghỉ Thứ 2 tuần tới.");
    expect(customBroadcastMessage("Test", "   ")).toBe("");

    const longMsg = customBroadcastMessage("Notice", "a".repeat(2500));
    expect(longMsg.length).toBeLessThanOrEqual(2000);
  });

  it("wires ZaloBroadcastPanel and PreClassHomeworkPanel into AnnouncementManager with zero emoji", () => {
    const files = [
      "src/components/admin/AnnouncementManager.tsx",
      "src/components/admin/announcements/ZaloBroadcastPanel.tsx",
      "src/components/admin/announcements/PreClassHomeworkPanel.tsx",
    ];
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const f of files) {
      const txt = fs.readFileSync(path.resolve(f), "utf8");
      expect(emojiRe.test(txt)).toBe(false);
    }
    const mgr = fs.readFileSync(path.resolve("src/components/admin/AnnouncementManager.tsx"), "utf8");
    expect(mgr).toContain("ZaloBroadcastPanel");
    expect(mgr).toContain("PreClassHomeworkPanel");
  });
});
