/**
 * Zero-latency (<5 ms) on-device bilingual (English + Vietnamese) command parser for Pinky.
 *
 * Handles straightforward single-intent classroom commands locally without waiting for a
 * network round-trip, and returns `null` for multi-step, conditional, group-filtered
 * ("everyone except..."), screen-manipulation, or Q&A requests so `pinky-assist` plans them.
 */
import {
  PINKY_CONFIG,
  stripWakePrefix,
  type AssistantBrandConfig,
} from "./brand";
import {
  normalizePinkySkill,
  type PinkyScreenId,
  type PinkySkill,
} from "../../../supabase/functions/_lib/pinky-prompt";
import {
  foldVi,
  matchRosterStudents,
  type PinkyRosterStudent,
} from "./names";

export type PinkyQuickStep =
  | {
      do: "points";
      to:
        | "class"
        | "picked"
        | { students: string[] }
        | { team: string }
        | { group: { here?: boolean; except?: string[] } };
      points: number;
      skill: PinkySkill | null;
      reason: string | null;
    }
  | { do: "undo" }
  | { do: "confirm_card" }
  | { do: "cancel_card" }
  | {
      do: "register";
      absent: string[];
      present: "rest" | string[];
      late?: string[];
    }
  | { do: "timer"; seconds: number; start: boolean }
  | { do: "timer_control"; action: "pause" | "resume" | "reset" }
  | { do: "teams"; count?: number; size?: number }
  | { do: "pick" }
  | { do: "dice"; count: 1 | 2 }
  | { do: "number"; max: number }
  | { do: "music"; mood: "calm" | "energetic" | "space" | "off" }
  | { do: "chime" }
  | { do: "noise"; on: boolean }
  | { do: "leaderboard"; period: "today" | "week" | "month" }
  | { do: "screen"; tool: "timer" | "teams" | "pick" | "dice" | "number" | "board" }
  | { do: "close" }
  | { do: "open"; tab: PinkyScreenId };

export interface QuickParseContext {
  roster: PinkyRosterStudent[];
  teams?: Array<{ label: string; refs: string[] }>;
  pickedStudentRef?: string | null;
  hasOpenCard?: boolean;
  cfg?: AssistantBrandConfig;
}

export interface QuickParseOutcome {
  cleanedText: string;
  steps: PinkyQuickStep[];
  confidence: "high" | "low";
  ambiguousNote?: string;
}

const EN_SMALL_NUMS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  couple: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const EN_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fourty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const VI_DIGITS: Record<string, number> = {
  mot: 1,
  một: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  bốn: 4,
  tu: 4,
  tư: 4,
  nam: 5,
  năm: 5,
  lam: 5,
  lăm: 5,
  sau: 6,
  sáu: 6,
  bay: 7,
  bảy: 7,
  tam: 8,
  tám: 8,
  chin: 9,
  chín: 9,
  muoi: 10,
  mười: 10,
};

/** Parses an integer 1..500 from digits, English words ("twenty five"), or Vietnamese words ("hai mươi lăm"). */
export function parseSpokenInt(segment: string): number | null {
  const s = segment.trim().toLowerCase();
  const digitMatch = /\b(\d{1,4})\b/.exec(s);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  const tokens = s
    .replace(/-/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  // English compound numbers ("hundred", "twenty five", "fifteen")
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    const next = tokens[i + 1];
    if ((w === "a" || w === "one") && next === "hundred") return 100;
    if (w === "hundred") return 100;
    if (EN_TENS[w] !== undefined) {
      const unit = next && EN_SMALL_NUMS[next] && EN_SMALL_NUMS[next] < 10 ? EN_SMALL_NUMS[next] : 0;
      return EN_TENS[w] + unit;
    }
    if (EN_SMALL_NUMS[w] !== undefined) {
      // Only treat "a" / "an" as 1 when immediately followed by point/star/minute/second
      if ((w === "a" || w === "an") && !/^(point|points|star|stars|minute|minutes|second|seconds|hour)$/i.test(next || "")) {
        continue;
      }
      return EN_SMALL_NUMS[w];
    }
  }

  // Vietnamese numbers ("một trăm", "hai mươi lăm", "mười lăm", "năm")
  for (let i = 0; i < tokens.length; i++) {
    const w = foldVi(tokens[i]);
    const w2 = tokens[i + 1] ? foldVi(tokens[i + 1]) : "";
    const w3 = tokens[i + 2] ? foldVi(tokens[i + 2]) : "";
    if (w === "mot" && w2 === "tram") return 100;
    if (w === "muoi") {
      const u = w2 && VI_DIGITS[w2] && VI_DIGITS[w2] < 10 ? VI_DIGITS[w2] : 0;
      return 10 + u;
    }
    if (VI_DIGITS[w] && VI_DIGITS[w] >= 2 && VI_DIGITS[w] <= 9 && (w2 === "muoi" || w2 === "chuc")) {
      const u = w3 && VI_DIGITS[w3] && VI_DIGITS[w3] < 10 ? VI_DIGITS[w3] : 0;
      return VI_DIGITS[w] * 10 + u;
    }
    if (VI_DIGITS[w] && VI_DIGITS[w] <= 10) {
      // Avoid treating Vietnamese student name "Nam" as number 5 unless followed by diem/sao/phut/giay
      if (w === "nam" && tokens[i] !== "năm" && !/^(diem|sao|phut|giay)$/.test(w2)) {
        continue;
      }
      return VI_DIGITS[w];
    }
  }

  return null;
}

/** Unicode-safe word boundary regex builder (ASCII `\b` breaks on Vietnamese accented letters). */
function uRe(inner: string, flags = "iu"): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`, flags);
}

/** True when a request is conditional, ranked, delayed, or a question that requires the cloud AI planner. */
export function needsFullAiPlanner(text: string): boolean {
  const low = text.toLowerCase();
  if (text.includes("?")) return true;
  // Questions in EN or VI
  if (/^(who|what|which|how|why|when|where|can you tell|tell me|do we|does|is there|are there|ai|bao nhiêu|mấy|những ai|làm sao|như thế nào|hãy cho biết)(?![\p{L}\p{N}])/iu.test(low)) {
    return true;
  }
  // Ranked group filters, delayed triggers, reminders, or homework drafting
  if (
    uRe(
      "not in|top\\s+\\d|bottom\\s+\\d|lowest|highest|when the timer|after the timer|in\\s+\\d+\\s+(?:second|minute|hour)|at\\s+\\d{1,2}:\\d{2}|remind me|homework|assignment|khi hết giờ|nhắc tôi|giao bài tập",
    ).test(low)
  ) {
    return true;
  }
  return false;
}

const ROUTE_PATTERNS: Array<{ re: RegExp; tab: PinkyScreenId }> = [
  { re: uRe("smart upload|scan worksheet|chấm bài|quét bài"), tab: "smart-upload" },
  { re: uRe("attendance|register|roll call|điểm danh"), tab: "attendance" },
  { re: uRe("homework|assignments?|bài tập"), tab: "assignments" },
  { re: uRe("leaderboard|star board|bảng xếp hạng|bảng sao"), tab: "leaderboards" },
  { re: uRe("lesson packs?|print pack|bộ học liệu|phiếu bài"), tab: "lesson-packs" },
  { re: uRe("lesson reports?|class reports?|báo cáo buổi học"), tab: "lesson-reports" },
  { re: uRe("books?|flipbooks?|lesson decks?|sách|slide bài giảng"), tab: "books" },
  { re: uRe("class recorder|recorder|lark mics?|ghi âm lớp"), tab: "recorder" },
  { re: uRe("speak(?:ing)? games?|teach pip|grammar coach|trò chơi luyện nói"), tab: "speak-games" },
  { re: uRe("arcade|classroom games?|games page|trò chơi"), tab: "arcade" },
  { re: uRe("voice roll call|mẫu giọng học sinh"), tab: "voice-roll-call" },
  { re: uRe("highlights?|class highlights?|khoảnh khắc lớp"), tab: "highlights" },
  { re: uRe("video homework|videos|video bài tập"), tab: "videos" },
  { re: uRe("exam reports?|báo cáo kiểm tra"), tab: "exam-reports" },
  { re: uRe("level defen[cs]e|defend my level|bảo vệ cấp độ"), tab: "level-defense" },
  { re: uRe("language support|hỗ trợ ngôn ngữ"), tab: "language-support" },
  { re: uRe("resources?|tài liệu"), tab: "resources" },
  { re: uRe("journals?|nhật ký"), tab: "journal" },
  { re: uRe("schedule|timetable|lịch dạy|thời khóa biểu"), tab: "schedule" },
  { re: uRe("dashboard|home|trang chủ"), tab: "dashboard" },
  { re: uRe("classes|my classes|danh sách lớp"), tab: "classes" },
];

const EXCEPTION_SPLIT_RE =
  /(?<=[\p{L}\p{N}]\s+)(?:except(?:\s+for)?|apart\s+from|other\s+than|but\s+not|ngoại\s+trừ|trừ\s+bạn|trừ\s+em|không\s+tính|trừ(?!\s*\d))(?![\p{L}\p{N}])/iu;

const CLAUSE_SPLIT_RE =
  /\s*(?:;\s*|\s+(?:and\s+then|then|sau\s+đó|rồi\s+thì|rồi)\s+|\s+(?:and|và)\s+(?=(?:give|add|award|plus|grant|take|deduct|minus|remove|subtract|start|set|pause|resume|reset|open|go\s+to|show|navigate|switch|pick|spin|roll|throw|ring|play|stop|split|divide|make|mark|cộng|thưởng|cho|tặng|trừ|bớt|đặt|bật|mở|dừng|tạm\s+dừng|tiếp\s+tục|chọn|quay|tung|đổ|rung|tắt|chia)(?![\p{L}\p{N}])))\s*/iu;

/**
 * Attempts to parse a single or compound spoken/typed teacher instruction locally in <3 ms.
 * Returns `null` when the cloud AI planner should handle it.
 */
export function parseQuickCommand(
  rawText: string,
  ctx: QuickParseContext,
): QuickParseOutcome | null {
  const cfg = ctx.cfg ?? PINKY_CONFIG;
  const cleaned = stripWakePrefix(rawText, cfg).replace(/[.!]+$/g, "").trim();
  if (!cleaned) return null;

  if (needsFullAiPlanner(cleaned)) {
    return null;
  }

  // 1. Multi-clause fast path ("start a 2 minute timer and ring the chime", "give Sam 10 and give Lan 20")
  const clauses = cleaned.split(CLAUSE_SPLIT_RE).map((c) => c.trim()).filter(Boolean);
  if (clauses.length >= 2 && clauses.length <= 6) {
    const combinedSteps: PinkyQuickStep[] = [];
    for (const clause of clauses) {
      const sub = parseSingleQuickClause(clause, ctx, cfg);
      if (!sub) return null;
      if (sub.ambiguousNote) {
        return { cleanedText: cleaned, steps: [], confidence: "low", ambiguousNote: sub.ambiguousNote };
      }
      if (!sub.steps.length) return null;
      combinedSteps.push(...sub.steps);
    }
    return { cleanedText: cleaned, steps: combinedSteps, confidence: "high" };
  }

  return parseSingleQuickClause(cleaned, ctx, cfg);
}

function parseSingleQuickClause(
  cleaned: string,
  ctx: QuickParseContext,
  cfg: AssistantBrandConfig,
): QuickParseOutcome | null {
  const low = cleaned.toLowerCase();
  const folded = foldVi(cleaned);

  // 1. Direct card confirmation / cancellation / undo
  if (/^(yes|yep|yeah|do it|confirm|save|save it|save now|go ahead|ok do it|đồng ý|làm đi|làm luôn|xác nhận|lưu|lưu luôn|ok)$/iu.test(low)) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "confirm_card" }],
      confidence: "high",
    };
  }
  if (/^(no|nope|cancel|cancel that|stop|never mind|don't|dont|hủy|hủy bỏ|không|thôi|dừng|đừng lưu)$/iu.test(low)) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "cancel_card" }],
      confidence: "high",
    };
  }
  if (/^(undo|undo last|undo that|take that back|remove last|hoàn tác|lấy lại điểm vừa rồi|hủy điểm vừa rồi)$/iu.test(low)) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "undo" }],
      confidence: "high",
    };
  }
  if (/^(close|close tools|close panel|close board|đóng|đóng bảng|đóng công cụ)$/iu.test(low)) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "close" }],
      confidence: "high",
    };
  }

  // 2. Timer commands ("set a 5 minute timer", "timer 30 seconds", "đặt hẹn giờ 3 phút", "pause timer")
  if (uRe("timer|countdown|hẹn giờ|đồng hồ đếm ngược|đếm ngược").test(low)) {
    if (uRe("pause|stop|dừng|tạm dừng").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "timer_control", action: "pause" }], confidence: "high" };
    }
    if (uRe("resume|continue|tiếp tục").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "timer_control", action: "resume" }], confidence: "high" };
    }
    if (uRe("reset|clear|đặt lại").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "timer_control", action: "reset" }], confidence: "high" };
    }
    let totalSec = 0;
    const minMatch = /(\d{1,3}|\p{L}+(?:\s+\p{L}+)?)\s*(?:minutes?|mins?|phút)(?![\p{L}\p{N}])/iu.exec(low);
    const secMatch = /(\d{1,4}|\p{L}+(?:\s+\p{L}+)?)\s*(?:seconds?|secs?|giây)(?![\p{L}\p{N}])/iu.exec(low);
    if (minMatch) {
      const m = parseSpokenInt(minMatch[1]);
      if (m) totalSec += m * 60;
    }
    if (secMatch) {
      const s = parseSpokenInt(secMatch[1]);
      if (s) totalSec += s;
    }
    if (uRe("half\\s+a\\s+minute|rưỡi").test(low) && minMatch) {
      totalSec += 30;
    } else if (/half\s+a\s+minute/iu.test(low)) {
      totalSec = 30;
    }
    if (totalSec >= 1 && totalSec <= 7200) {
      return {
        cleanedText: cleaned,
        steps: [{ do: "timer", seconds: totalSec, start: !uRe("don't start|without starting|chưa chạy").test(low) }],
        confidence: "high",
      };
    }
  }

  // 2b. Team splitting ("split into 3 teams", "make 4 teams", "teams of 3", "chia thành 3 đội", "chia đội 4 người")
  if (
    uRe("teams?|groups?|đội|nhóm").test(low) &&
    !uRe("point|points|star|stars|điểm|sao|open|go to|show|screen").test(low) &&
    uRe("split|divide|make|create|put|into|teams?\\s+of|groups?\\s+of|chia|tạo|lập").test(low)
  ) {
    const sizeMatch =
      /(?:teams?|groups?)\s+of\s+(\d{1,2}|\p{L}+)(?![\p{L}\p{N}])/iu.exec(low) ||
      /(?:đội|nhóm)\s+(\d{1,2}|\p{L}+)\s*(?:người|bạn|học sinh)(?![\p{L}\p{N}])/iu.exec(low);
    if (sizeMatch) {
      const sz = parseSpokenInt(sizeMatch[1]);
      if (sz && sz >= 2 && sz <= 16) {
        return { cleanedText: cleaned, steps: [{ do: "teams", size: sz }], confidence: "high" };
      }
    }
    const countMatch =
      /(?:into|make|create|chia(?:\s+lớp)?(?:\s+thành)?|tạo)\s+(\d{1,2}|\p{L}+)\s*(?:teams?|groups?|đội|nhóm)(?![\p{L}\p{N}])/iu.exec(
        low,
      );
    if (countMatch) {
      const cnt = parseSpokenInt(countMatch[1]);
      if (cnt && cnt >= 2 && cnt <= 20) {
        return { cleanedText: cleaned, steps: [{ do: "teams", count: cnt }], confidence: "high" };
      }
    }
  }

  // 3. Random student picker, dice, random number, chime, music, noise meter
  if (/^(pick a student|pick someone|pick a name|random student|spin the wheel|spin spinner|who is next|who's next|quay tên|chọn ngẫu nhiên|chọn một bạn|gọi ngẫu nhiên)$/iu.test(low)) {
    return { cleanedText: cleaned, steps: [{ do: "pick" }], confidence: "high" };
  }
  if (uRe("roll|throw|tung|đổ").test(low) && uRe("(?:two|2|hai)\\s*(?:dice|xúc xắc)").test(low)) {
    return { cleanedText: cleaned, steps: [{ do: "dice", count: 2 }], confidence: "high" };
  }
  if (uRe("roll|throw|tung|đổ").test(low) && uRe("dice|die|xúc xắc").test(low)) {
    return { cleanedText: cleaned, steps: [{ do: "dice", count: 1 }], confidence: "high" };
  }
  const numPickMatch = /(?<![\p{L}\p{N}])(?:pick|choose|random|chọn)\s+(?:a\s+)?(?:random\s+)?(?:number|số)\s+(?:(?:from|between|từ)\s+1\s+(?:to|and|đến)\s+|(?:up to|under|tối đa)\s+)(\d{1,5})(?![\p{L}\p{N}])/iu.exec(low);
  if (numPickMatch) {
    const max = Math.max(2, Math.min(99999, Number(numPickMatch[1])));
    return { cleanedText: cleaned, steps: [{ do: "number", max }], confidence: "high" };
  }
  if ((uRe("ring|play|sound|rung|gõ").test(low) && uRe("chime|bell|chuông").test(low)) || /^focus chime$/iu.test(low)) {
    return { cleanedText: cleaned, steps: [{ do: "chime" }], confidence: "high" };
  }
  if (uRe("music|background music|nhạc|nhạc nền").test(low)) {
    if (uRe("stop|off|pause|mute|tắt|dừng").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "music", mood: "off" }], confidence: "high" };
    }
    if (uRe("energetic|upbeat|lively|fast|sôi động|vui").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "music", mood: "energetic" }], confidence: "high" };
    }
    if (uRe("space|ambient|cosmic|không gian").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "music", mood: "space" }], confidence: "high" };
    }
    if (uRe("play|start|put on|calm|quiet|soft|bật|mở|nhẹ|êm").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "music", mood: "calm" }], confidence: "high" };
    }
  }
  if (uRe("noise meter|đo tiếng ồn").test(low)) {
    const off = uRe("stop|off|close|tắt|dừng").test(low);
    return { cleanedText: cleaned, steps: [{ do: "noise", on: !off }], confidence: "high" };
  }

  // 4. Explicit screen navigation ("open attendance", "go to smart upload", "mở điểm danh")
  if (/^(open|go to|show|take me to|navigate to|switch to|mở|đi tới|chuyển sang|xem)(?![\p{L}\p{N}])/iu.test(low)) {
    if (uRe("leaderboard|star board|bảng xếp hạng|bảng sao").test(low)) {
      const period = uRe("today|hôm nay").test(low) ? "today" : uRe("week|tuần").test(low) ? "week" : "month";
      return { cleanedText: cleaned, steps: [{ do: "leaderboard", period }], confidence: "high" };
    }
    if (uRe("classroom tools|tools panel|công cụ lớp học").test(low)) {
      return { cleanedText: cleaned, steps: [{ do: "screen", tool: "timer" }], confidence: "high" };
    }
    for (const r of ROUTE_PATTERNS) {
      if (r.re.test(low)) {
        return { cleanedText: cleaned, steps: [{ do: "open", tab: r.tab }], confidence: "high" };
      }
    }
  }

  // 5. Quick attendance marks ("everyone is here", "everyone is here except An", "mark Minh absent", "Lan đi muộn")
  if (/^(everyone is here|everybody is here|all present|full attendance|cả lớp có mặt|cả lớp đi đủ|lớp đủ)$/iu.test(low)) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "register", absent: [], present: "rest" }],
      confidence: "high",
    };
  }
  if (
    EXCEPTION_SPLIT_RE.test(cleaned) &&
    !uRe("point|points|star|stars|điểm|sao").test(low) &&
    (/\b(everyone|everybody|all\s+present|all\s+here|whole\s+class)\b/i.test(low) || /\b(ca lop|tat ca|di du|co mat)\b/.test(folded))
  ) {
    const [headPart, exceptPart] = cleaned.split(EXCEPTION_SPLIT_RE, 2);
    if (headPart && exceptPart && uRe("here|present|có mặt|đi đủ").test(headPart.toLowerCase())) {
      const exMatch = matchRosterStudents(exceptPart, ctx.roster);
      if (exMatch.ambiguous && exMatch.candidates) {
        return {
          cleanedText: cleaned,
          steps: [],
          confidence: "low",
          ambiguousNote: `More than one student matches "${exMatch.ambiguousPhrase}": ${exMatch.candidates.map((c) => c.name).join(", ")}.`,
        };
      }
      if (exMatch.matched.length > 0) {
        return {
          cleanedText: cleaned,
          steps: [{ do: "register", absent: exMatch.matched.map((s) => s.ref), present: "rest" }],
          confidence: "high",
        };
      }
      return null;
    }
  }
  if (uRe("absent|late|present|vắng|nghỉ|đi muộn|có mặt").test(low) && !uRe("point|points|star|stars|điểm|sao").test(low)) {
    if (EXCEPTION_SPLIT_RE.test(cleaned)) return null;
    const m = matchRosterStudents(cleaned, ctx.roster);
    if (m.ambiguous && m.candidates) {
      return {
        cleanedText: cleaned,
        steps: [],
        confidence: "low",
        ambiguousNote: `More than one student matches "${m.ambiguousPhrase}": ${m.candidates.map((c) => c.name).join(", ")}.`,
      };
    }
    if (m.matched.length > 0) {
      const refs = m.matched.map((s) => s.ref);
      if (uRe("absent|vắng|nghỉ").test(low)) {
        return { cleanedText: cleaned, steps: [{ do: "register", absent: refs, present: [] }], confidence: "high" };
      }
      if (uRe("late|đi muộn|muộn").test(low)) {
        return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: [], late: refs }], confidence: "high" };
      }
      if (uRe("present|is here|có mặt").test(low)) {
        return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: refs }], confidence: "high" };
      }
    }
  }

  // 6. Points & Stars (EN & VI: positive awards and negative deductions)
  // Evaluate deduction verbs before any "except / trừ <Name>" tail so Vietnamese "trừ <Name>" ("except <Name>") never flips "+5" to "-5".
  const verbHeadLow = EXCEPTION_SPLIT_RE.test(cleaned)
    ? (cleaned.split(EXCEPTION_SPLIT_RE, 2)[0] || "").toLowerCase()
    : low;
  const isDeduct =
    /\b(take|deduct|minus|remove|subtract|lose)\b/i.test(verbHeadLow) ||
    uRe("trừ|bớt").test(verbHeadLow) ||
    /(?:^|\s)-\s*\d+/.test(verbHeadLow);
  const isAwardVerb =
    /\b(give|add|award|plus|grant|bonus)\b/i.test(low) ||
    uRe("cộng|thưởng|cho|tặng").test(low) ||
    uRe("points?|stars?|điểm|sao").test(low);

  if (isDeduct || isAwardVerb) {
    // Extract skill if mentioned ("for speaking", "for teamwork", "vì phát biểu", "điểm nói")
    let skill: PinkySkill | null = null;
    const reasonMatch = /(?<![\p{L}\p{N}])(?:for|because|vì|kỹ năng)\s+([\p{L}\s]{2,28})$/iu.exec(cleaned);
    if (reasonMatch) {
      const candReason = reasonMatch[1];
      // Do not mistake "except ..." inside a trailing phrase for a skill reason
      if (!EXCEPTION_SPLIT_RE.test(candReason)) {
        skill = normalizePinkySkill(candReason);
      }
    }
    if (!skill) {
      for (const token of ["speaking", "listening", "reading", "writing", "focus", "teamwork", "phát biểu", "phát âm", "làm việc nhóm", "tập trung", "trật tự"]) {
        if (uRe(token).test(cleaned)) {
          skill = normalizePinkySkill(token);
          if (skill) break;
        }
      }
    }

    const cleanWithoutReason =
      reasonMatch && !EXCEPTION_SPLIT_RE.test(reasonMatch[1])
        ? cleaned.slice(0, reasonMatch.index).trim()
        : cleaned;

    // 6a. Multi-student distinct amounts in one sentence ("give Sam 10 and Lan 20", "cộng Minh Anh 5 điểm và Bảo Nam 10 điểm")
    const allDigitGroups: string[] = Array.from(cleanWithoutReason.match(/\b\d+\b/g) ?? []);
    const teamNumberMatch = /(?<![\p{L}\p{N}])(?:team|group|đội|nhóm)\s+(\d+)(?![\p{L}\p{N}])/iu.exec(low);
    const nonTeamDigits = teamNumberMatch
      ? allDigitGroups.filter((d, idx) => !(d === teamNumberMatch[1] && idx === allDigitGroups.lastIndexOf(teamNumberMatch[1]) && allDigitGroups.length > 1))
      : allDigitGroups;

    if (nonTeamDigits.length > 1 && !EXCEPTION_SPLIT_RE.test(cleanWithoutReason)) {
      const pairSegments = cleanWithoutReason
        .split(/\s*(?:,|\s+(?:and|và)\s+)\s*/iu)
        .map((s) => s.trim())
        .filter(Boolean);
      if (pairSegments.length === nonTeamDigits.length && pairSegments.length <= 5) {
        const multiSteps: PinkyQuickStep[] = [];
        for (const seg of pairSegments) {
          const segLow = seg.toLowerCase();
          const segDeduct =
            /\b(take|deduct|minus|remove|subtract|lose)\b/i.test(segLow) ||
            uRe("trừ|bớt").test(segLow) ||
            /(?:^|\s)-\s*\d+/.test(segLow) ||
            (isDeduct && !/\b(give|add|award|plus|grant|bonus)\b/i.test(segLow) && !uRe("cộng|thưởng|cho|tặng").test(segLow));
          const segAmt = parseSpokenInt(segLow);
          if (!segAmt || segAmt <= 0 || segAmt > 100) return null;
          const segMatch = matchRosterStudents(seg, ctx.roster);
          if (segMatch.ambiguous && segMatch.candidates) {
            return {
              cleanedText: cleaned,
              steps: [],
              confidence: "low",
              ambiguousNote: `Which ${segMatch.ambiguousPhrase}? (${segMatch.candidates.map((c) => c.name).join(" or ")})`,
            };
          }
          if (!segMatch.matched.length) return null;
          const segPts = segDeduct ? -segAmt : segAmt;
          multiSteps.push({
            do: "points",
            to: { students: segMatch.matched.map((s) => s.ref) },
            points: segPts,
            skill,
            reason: segPts > 0 && reasonMatch && !EXCEPTION_SPLIT_RE.test(reasonMatch[1]) ? reasonMatch[1].trim().slice(0, 48) : null,
          });
        }
        return { cleanedText: cleaned, steps: multiSteps, confidence: "high" };
      }
      return null;
    }

    if (nonTeamDigits.length > 1) {
      return null;
    }

    // Strip team number before parsing points amount so "give team 2 ten points" reads 10, not 2
    const amountSource = low.replace(/(?<![\p{L}\p{N}])(?:team|group|đội|nhóm)\s+\d+(?![\p{L}\p{N}])/giu, " ");
    const rawAmt = parseSpokenInt(amountSource);
    if (!rawAmt || rawAmt <= 0 || rawAmt > 100) {
      return null;
    }
    const signedPts = isDeduct ? -rawAmt : rawAmt;
    const cleanReason =
      signedPts > 0 && reasonMatch && !EXCEPTION_SPLIT_RE.test(reasonMatch[1])
        ? reasonMatch[1].trim().slice(0, 48)
        : null;

    // 6b. Whole-class with exclusion ("give everyone 10 points except Potato", "give everyone except Bao 5 points", "cả lớp trừ Bảo 5 điểm")
    if (EXCEPTION_SPLIT_RE.test(cleanWithoutReason)) {
      const [beforeEx, afterEx] = cleanWithoutReason.split(EXCEPTION_SPLIT_RE, 2);
      const beforeLow = (beforeEx || "").toLowerCase();
      const beforeFolded = foldVi(beforeEx || "");
      const isClassHead =
        /\b(everyone|everybody|whole class|the whole class|all students|the class|each student)\b/i.test(beforeLow) ||
        /\b(ca lop|moi nguoi|tat ca)\b/.test(beforeFolded);
      if (!isClassHead || !afterEx) return null;
      // Strip trailing amount/skill words from afterEx ("Potato 10 points" -> "Potato") before matching
      const exNamesSource = afterEx.replace(/\b\d+\s*(?:points?|stars?|điểm|sao)?\b/giu, " ").trim();
      const exMatch = matchRosterStudents(exNamesSource, ctx.roster);
      if (exMatch.ambiguous && exMatch.candidates) {
        return {
          cleanedText: cleaned,
          steps: [],
          confidence: "low",
          ambiguousNote: `Which ${exMatch.ambiguousPhrase}? (${exMatch.candidates.map((c) => c.name).join(" or ")})`,
        };
      }
      if (exMatch.matched.length >= 1) {
        return {
          cleanedText: cleaned,
          steps: [
            {
              do: "points",
              to: { group: { here: true, except: exMatch.matched.map((s) => s.ref) } },
              points: signedPts,
              skill,
              reason: cleanReason,
            },
          ],
          confidence: "high",
        };
      }
      return null;
    }

    // 6c. Whole class?
    if (/\b(everyone|everybody|whole class|the whole class|all students|the class|each student)\b/i.test(low) || /\b(ca lop|moi nguoi|tat ca cac ban)\b/.test(folded)) {
      return {
        cleanedText: cleaned,
        steps: [
          {
            do: "points",
            to: "class",
            points: signedPts,
            skill,
            reason: cleanReason,
          },
        ],
        confidence: "high",
      };
    }

    // 6d. Picked student ("give picked student 5 points", "give him 10 stars" when pickedStudentRef is active)
    if (
      uRe("picked(?:\\s+student)?|chosen\\s+student|bạn\\s+vừa\\s+chọn|bạn\\s+được\\s+chọn").test(low) ||
      (ctx.pickedStudentRef && /\b(give|add|award|take|deduct)\s+(him|her)\b/i.test(low))
    ) {
      return {
        cleanedText: cleaned,
        steps: [
          {
            do: "points",
            to: "picked",
            points: signedPts,
            skill,
            reason: cleanReason,
          },
        ],
        confidence: "high",
      };
    }

    // 6e. Team?
    if (teamNumberMatch) {
      const teamLabel = `Team ${teamNumberMatch[1]}`;
      return {
        cleanedText: cleaned,
        steps: [
          {
            do: "points",
            to: { team: teamLabel },
            points: signedPts,
            skill,
            reason: cleanReason,
          },
        ],
        confidence: "high",
      };
    }
    if (ctx.teams?.length) {
      for (const t of ctx.teams) {
        const tf = foldVi(t.label);
        if (tf && new RegExp(`(?:^|\\s)${tf.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`).test(folded)) {
          return {
            cleanedText: cleaned,
            steps: [
              {
                do: "points",
                to: { team: t.label },
                points: signedPts,
                skill,
                reason: cleanReason,
              },
            ],
            confidence: "high",
          };
        }
      }
    }

    // 6f. One or more named students in the class roster
    const match = matchRosterStudents(cleanWithoutReason, ctx.roster);
    if (match.ambiguous && match.candidates) {
      return {
        cleanedText: cleaned,
        steps: [],
        confidence: "low",
        ambiguousNote: `Which ${match.ambiguousPhrase}? (${match.candidates.map((c) => c.name).join(" or ")})`,
      };
    }
    if (match.matched.length >= 1) {
      return {
        cleanedText: cleaned,
        steps: [
          {
            do: "points",
            to: { students: match.matched.map((s) => s.ref) },
            points: signedPts,
            skill,
            reason: cleanReason,
          },
        ],
        confidence: "high",
      };
    }
  }

  return null;
}

/**
 * True when the teacher's live partial sentence clearly ends on an unfinished connector,
 * preposition, or verb ("give", "add", "20 points to", "for", "and", "cho", "cộng", "và"),
 * meaning they paused briefly to recall a student's name and must NOT be cut off early.
 */
export function isCommandOpenAtEnd(partialText: string, cfg: AssistantBrandConfig = PINKY_CONFIG): boolean {
  const clean = stripWakePrefix(partialText, cfg)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return true;
  return /(?<![\p{L}\p{N}])(give|add|award|plus|take|deduct|minus|remove|to|for|from|and|with|mark|set|start|open|go|go to|pick|make|split|team|group|cho|cộng|thưởng|trừ|vì|và|với|bạn|em|đặt|mở|chọn|chia)\s*$/iu.test(
    clean,
  );
}

/**
 * Recommended silence wait (ms) before ending a voice command given what has been heard so far.
 */
export function recommendedPauseHoldMs(partialText: string, cfg: AssistantBrandConfig = PINKY_CONFIG): number {
  const clean = stripWakePrefix(partialText, cfg).trim();
  if (!clean) return 1800;
  if (/^(yes|no|cancel|undo|confirm|do it|đồng ý|không|hủy|hoàn tác|làm đi)$/iu.test(clean)) {
    return 550;
  }
  if (isCommandOpenAtEnd(clean, cfg)) return 2400;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 2) return 1600;
  return 800;
}

/**
 * Fast adaptive silence endpoint (in 10 ms frames) for `ListenerEngine`.
 *
 * - Returns `180` (1.8 s) when no live words have been recognized yet so blind-audio recording
 *   preserves full patience for short paused utterances (`TALK_SHORT_END_FRAMES`).
 * - Returns `220` (2.2 s) when the partial sentence ends on an open preposition/verb ("give 10 points to...").
 * - Drops to `36` frames (`360 ms`) for single-word confirmations ("yes", "no", "undo"), `46` frames (`460 ms`)
 *   as soon as `parseQuickCommand` recognizes a complete command, and `54` frames (`540 ms`) for complete
 *   4+ word sentences.
 */
export function adaptiveSilenceFrames(
  partialText: string,
  roster: PinkyRosterStudent[] = [],
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): number {
  const clean = stripWakePrefix(partialText, cfg).trim();
  if (!clean) return 180;
  if (/^(yes|yep|yeah|no|nope|cancel|undo|confirm|do it|save|save it|ok|đồng ý|không|hủy|hoàn tác|làm đi|làm luôn|lưu)$/iu.test(clean)) {
    return 36;
  }
  if (isCommandOpenAtEnd(clean, cfg)) return 220;
  if (parseQuickCommand(clean, { roster, cfg })?.steps.length) {
    return 46;
  }
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  if (wordCount >= 4) return 54;
  if (wordCount <= 2) return 140;
  return 72;
}

