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
  hasExplicitPointsOrStarsWord,
  isNonCommandPinkyPointsSpeech,
  isNonCommandPinkyQuestionOrHypothetical,
  isNonCommandPinkyRegisterSpeech,
  normalizePinkySkill,
  type PinkyScreenId,
  type PinkySkill,
} from "../../../supabase/functions/_lib/pinky-prompt";
import {
  isPoliteCommand,
  namesNobody,
  readSimpleAward,
  saysWholeClass,
  splitReason,
  whoSentence,
  looksVietnamese,
} from "../../../supabase/functions/_lib/pinky-command-rules";
import {
  closeRosterName,
  foldVi,
  matchRosterStudents,
  type PinkyRosterStudent,
} from "./names";
import { VOICE_AWARD_MAX_POINTS } from "../voiceAward/types";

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

  // Hundreds first ("two hundred", "one hundred and fifty", "hai trăm", "một trăm năm mươi")
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] !== "hundred" && !/^tr[aă]m$/.test(tokens[i])) continue;
    const before = tokens[i - 1];
    const many = before === "a" ? 1 : EN_SMALL_NUMS[before] ?? VI_DIGITS[foldVi(before)];
    if (!many || many > 9) continue;
    const rest = tokens[i + 1] === "and" ? tokens.slice(i + 2) : tokens.slice(i + 1);
    const isNumber = rest[0] && (EN_TENS[rest[0]] || (rest[0] !== "a" && rest[0] !== "an" && EN_SMALL_NUMS[rest[0]]) || (foldVi(rest[0]) !== "nam" || rest[0] === "năm") && VI_DIGITS[foldVi(rest[0])]);
    return many * 100 + (isNumber ? parseSpokenInt(rest.slice(0, 3).join(" ")) ?? 0 : 0);
  }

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
  if (isNonCommandPinkyQuestionOrHypothetical(text)) return true;
  // Questions in EN or VI
  if (/^(can you tell|tell me|hãy cho biết)(?![\p{L}\p{N}])/iu.test(low)) {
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

const NON_POINT_PREFIX_NUM_RE =
  /(?<![\p{L}\p{N}])(?:team|group|đội|nhóm|page|pages|p|pg|unit|lesson|chapter|exercise|ex|question|q|activity|task|part|section|step|line|slide|picture|pic|photo|image|figure|fig|table|row|column|item|number|no|grade|year|class|level|book|volume|track|audio|recording|clip|room|floor|stars|trang|bài|câu|phần|mục|chương|đoạn|dòng|hình|ảnh|bức|bảng|lớp|khối|phòng|tầng|bước)\s*#?\s*(?:\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)(?!\s*(?:points?|stars?|điểm|diem|sao)(?![\p{L}\p{N}]))(?![\p{L}\p{N}])/giu;

const NON_POINT_SUFFIX_NUM_RE =
  /(?<![\p{L}\p{N}])(?:\d{1,4}|a|an|one|two|couple|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty|forty|fifty|sixty|một|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|mười)\s*(?:minutes?|mins?|seconds?|secs?|hours?|hrs?|days?|weeks?|months?|years?|times?|pages?|sentences?|words?|lines?|paragraphs?|questions?|exercises?|examples?|items?|things?|choices?|options?|letters?|syllables?|teams?|groups?|pairs?|children|kids?|boys?|girls?|people|books?|worksheets?|sheets?|copies|pencils?|pens?|markers?|cards?|dice|coins?|rounds?|turns?|tries|attempts?|steps?|laps?|percent|%|cm|mm|km|m|kg|g|vnd|đồng|nghìn|ngàn|triệu|phút|giây|giờ|tiếng|ngày|tuần|tháng|lần|trang|câu|từ|dòng|đoạn|bài|ví\s+dụ|ý|đội|nhóm|cặp|quyển|cuốn|tờ|phiếu|thẻ|vòng|lượt)(?![\p{L}\p{N}])/giu;

function stripNonPointNumbers(text: string): string {
  return text.replace(NON_POINT_PREFIX_NUM_RE, " ").replace(NON_POINT_SUFFIX_NUM_RE, " ");
}

/**
 * Attempts to parse a single or compound spoken/typed teacher instruction locally in <3 ms.
 * Returns `null` when the cloud AI planner should handle it.
 */
export function parseQuickCommand(
  rawText: string,
  ctx: QuickParseContext,
): QuickParseOutcome | null {
  const cfg = ctx.cfg ?? PINKY_CONFIG;
  const heard = stripWakePrefix(rawText, cfg).trim();
  const cleaned = heard.replace(isPoliteCommand(heard) ? /[.!?\s]+$/g : /[.!]+$/g, "").trim();
  if (!cleaned) return null;

  if (needsFullAiPlanner(cleaned)) {
    return null;
  }

  // 1. Multi-clause fast path ("start a 2 minute timer and ring the chime", "give Sam 10 points and give Lan 20")
  const clauses = cleaned.split(CLAUSE_SPLIT_RE).map((c) => c.trim()).filter(Boolean);
  if (clauses.length >= 2 && clauses.length <= 6) {
    const combinedSteps: PinkyQuickStep[] = [];
    for (const clause of clauses) {
      const inheritPoints = combinedSteps.some((st) => st.do === "points");
      const sub = parseSingleQuickClause(clause, ctx, cfg, inheritPoints);
      if (!sub) return null;
      if (sub.ambiguousNote) {
        return { cleanedText: cleaned, steps: [], confidence: "low", ambiguousNote: sub.ambiguousNote };
      }
      if (!sub.steps.length) return null;
      combinedSteps.push(...sub.steps);
    }
    return { cleanedText: cleaned, steps: combinedSteps, confidence: "high" };
  }

  return parseSingleQuickClause(cleaned, ctx, cfg, false);
}

function parseSingleQuickClause(
  cleaned: string,
  ctx: QuickParseContext,
  cfg: AssistantBrandConfig,
  inheritedPointsKeyword = false,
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
  if (
    /^(pick a student|pick someone|pick a name|random student|spin the wheel|spin spinner|who is next|who's next|quay tên|chọn ngẫu nhiên(?:\s+(?:1|một)\s+(?:bạn|em|học sinh))?|chọn (?:1|một) (?:bạn|em|học sinh)|gọi ngẫu nhiên)$/iu.test(
      low,
    )
  ) {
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

  // 5. Quick attendance marks ("everyone is here", "everyone is here except An", "mark Minh absent", "Nam is not absent", "Lan đi muộn")
  if (
    /^(everyone is here|everybody is here|all present|full attendance|nobody is absent|no one is absent|cả lớp có mặt|cả lớp đi đủ|lớp đủ|không ai vắng|không bạn nào vắng|không ai nghỉ)$/iu.test(
      low,
    )
  ) {
    return {
      cleanedText: cleaned,
      steps: [{ do: "register", absent: [], present: "rest" }],
      confidence: "high",
    };
  }
  const hasPointsKeyword = hasExplicitPointsOrStarsWord(cleaned);
  if (
    EXCEPTION_SPLIT_RE.test(cleaned) &&
    !hasPointsKeyword &&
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
  if (
    !hasPointsKeyword &&
    uRe("absent|late|present|here|off\\s+sick|out\\s+sick|vắng|nghỉ|đi\\s+muộn|đến\\s+muộn|tới\\s+muộn|có\\s+mặt|đi\\s+học|chưa\\s+đến|chưa\\s+tới").test(
      low,
    )
  ) {
    // Reject negated imperative ("don't mark X absent"), past/future/question speech, and ordinary teaching uses of "present", "late", "here", "nghỉ"
    const isOrdinaryNonAttendance =
      isNonCommandPinkyRegisterSpeech(cleaned, cfg, ctx.roster) ||
      /^(?:please\s+)?(?:don't|dont|do\s+not|never|đừng|không)\s+(?:mark|set|put|record|đánh\s+dấu|điểm\s+danh|ghi)\b/iu.test(
        low,
      ) ||
      /\bpresent\s+(?:simple|continuous|perfect|progressive|tense|tenses|participle|verb|verbs|form|forms|your|their|his|her|our|my|the|a|an|this|that|it|to\b)/iu.test(
        low,
      ) ||
      /(?:(?<![\p{L}\p{N}])at\s+present|\b(?:a|an|the|my|your|his|her|birthday|christmas|nice|little)\s+present)(?![\p{L}\p{N}])/iu.test(
        low,
      ) ||
      /(?:\b(?:don't|dont|do\s+not|never)\s+be\s+late|\btoo\s+late\b|\bstay(?:ed|ing)?\s+up\s+late\b|\blate\s+(?:homework|work|assignment|submission|night)\b)/iu.test(
        low,
      ) ||
      /(?:\bcome\s+here\b|\bsit\s+here\b|\blook\s+here\b|\bover\s+here\b|\bright\s+here\b|\bwrite\s+here\b|\bread\s+here\b|\bstand\s+here\b)/iu.test(
        low,
      ) ||
      /nghỉ\s*(?:giải\s*lao|ngơi|tay|mệt|hè|tết|lễ|trưa|ngắn|một\s*chút|\d+\s*(?:phút|giây))/iu.test(low);

    if (!isOrdinaryNonAttendance && !EXCEPTION_SPLIT_RE.test(cleaned)) {
      const hasExplicitRegisterVerb = uRe(
        "mark|record|register|attendance|điểm\\s+danh|đánh\\s+dấu|ghi\\s+nhận",
      ).test(low);
      const isNegatedAbsent = uRe(
        "(?:not|isn't|isnt|aren't|arent|never|no\\s+longer)\\s+absent|(?:không|chưa|chẳng|đâu\\s+có)\\s+(?:vắng(?:\\s+mặt)?|nghỉ(?:\\s+học)?)",
      ).test(low);
      const isNegatedHereOrPresent = uRe(
        "(?:not|isn't|isnt|aren't|arent)\\s+(?:here|present|in\\s+class)|(?:không|chưa)\\s+(?:có\\s+mặt|đi\\s+học|đến\\s+lớp|tới\\s+lớp|đến|tới)",
      ).test(low);
      const isNegatedLate = uRe(
        "(?:not|isn't|isnt|aren't|arent)\\s+late|(?:không|chưa)\\s+(?:đi\\s+muộn|đến\\s+muộn|muộn|trễ)",
      ).test(low);
      const isAffirmativeAbsent =
        !isNegatedAbsent &&
        (uRe("absent|off\\s+sick|out\\s+sick|vắng(?:\\s+mặt)?|nghỉ\\s+(?:học|ốm|buổi\\s+học|hôm\\s+nay)").test(
          low,
        ) ||
          (hasExplicitRegisterVerb && uRe("nghỉ").test(low)) ||
          uRe("hôm\\s+nay[^.!?;]{0,30}nghỉ|nghỉ\\s+hôm\\s+nay").test(low));
      const isAffirmativeLate =
        !isNegatedLate &&
        (uRe("đi\\s+muộn|đến\\s+muộn|tới\\s+muộn|vào\\s+muộn|đi\\s+trễ").test(low) ||
          (hasExplicitRegisterVerb && uRe("late|muộn|trễ").test(low)) ||
          /(?:\b(?:is|are|'s|came|arrived|got\s+here)\s+(?:\d+\s*(?:minutes?|mins?)\s+)?late\b|^late\s*[:,-]|\blate(?:\s+today)?$)/iu.test(
            low,
          ));
      const isAffirmativePresent =
        !isNegatedHereOrPresent &&
        (uRe("có\\s+mặt").test(low) ||
          (hasExplicitRegisterVerb && uRe("present|here|đi\\s+học").test(low)) ||
          /(?:\b(?:is|are|'s)\s+(?:here|present)(?:\s+(?:today|now))?\b|^(?:present|here)\s*[:,-]|\bpresent(?:\s+today)?$)/iu.test(
            low,
          ));

      if (
        isNegatedAbsent ||
        isNegatedHereOrPresent ||
        isNegatedLate ||
        isAffirmativeAbsent ||
        isAffirmativeLate ||
        isAffirmativePresent
      ) {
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
          if (isNegatedAbsent) {
            if (isAffirmativeLate) {
              return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: [], late: refs }], confidence: "high" };
            }
            return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: refs }], confidence: "high" };
          }
          if (isNegatedHereOrPresent || isAffirmativeAbsent) {
            return { cleanedText: cleaned, steps: [{ do: "register", absent: refs, present: [] }], confidence: "high" };
          }
          if (isNegatedLate) {
            return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: refs }], confidence: "high" };
          }
          if (isAffirmativeLate) {
            return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: [], late: refs }], confidence: "high" };
          }
          if (isAffirmativePresent) {
            return { cleanedText: cleaned, steps: [{ do: "register", absent: [], present: refs }], confidence: "high" };
          }
        }
      }
    }
  }

  // 6. Points & Stars (EN & VI: positive awards and negative deductions)
  // Act on points ONLY on a clear command (an explicit award or deduct verb/operator, a target, and an amount) — never on negations, questions, past/conditional/wish speech, "points about ...", or peer-to-peer speech.
  if (!hasPointsKeyword && !inheritedPointsKeyword) {
    return null;
  }
  if (isNonCommandPinkyPointsSpeech(cleaned, ctx.roster, cfg)) {
    return null;
  }

  // "5 points to Ruby", "Ruby gets 5 points", "50 stars from Ruby": the same command in plain words.
  const simple = readSimpleAward(cleaned, ctx.roster);
  if (simple) {
    const plan = parseSingleQuickClause(simple.plain, ctx, cfg, false);
    return plan && { ...plan, cleanedText: cleaned };
  }
  // "100 stars" names nobody, so it is never the whole class.
  if (!ctx.pickedStudentRef || !/\b(?:him|her)\b/i.test(low)) {
    if (namesNobody(cleaned, ctx.roster) && !closeRosterName(cleaned, ctx.roster)) {
      return { cleanedText: cleaned, steps: [], confidence: "low", ambiguousNote: whoSentence(looksVietnamese(cleaned)) };
    }
  }

  // Evaluate award/deduction verbs before any "except / trừ <Name>" tail so Vietnamese "trừ <Name>" ("except <Name>") never flips "+5" to "-5".
  const verbHeadRaw = EXCEPTION_SPLIT_RE.test(cleaned)
    ? (cleaned.split(EXCEPTION_SPLIT_RE, 2)[0] || "").trim()
    : cleaned;
  const verbHeadLow = verbHeadRaw.toLowerCase();

  // Also check phonetic roster matching before the action verb ("Student A give Student B 5 stars" -> null)
  const firstActionVerbMatch =
    /(?<![\p{L}\p{N}])(give|add|award|grant|bonus|take|deduct|remove|subtract|cộng|thưởng|cho|tặng|trừ|bớt|cong|thuong|tru|bot)(?![\p{L}\p{N}])/iu.exec(
      verbHeadRaw,
    );
  if (firstActionVerbMatch && firstActionVerbMatch.index > 0) {
    const beforeVerb = verbHeadRaw.slice(0, firstActionVerbMatch.index).trim();
    const subjectRosterMatch = matchRosterStudents(beforeVerb, ctx.roster);
    if (subjectRosterMatch.matched.length > 0 || subjectRosterMatch.ambiguous) {
      return null;
    }
  }

  const isDeduct =
    /\b(take|deduct|minus|remove|subtract)\b/i.test(verbHeadLow) ||
    uRe("trừ|bớt").test(verbHeadLow) ||
    (/(?<![\p{L}\p{N}])(?:tru|bot)(?![\p{L}\p{N}])/iu.test(verbHeadLow) && /\b(?:diem|sao)\b/i.test(verbHeadLow)) ||
    /(?:^|\s)-\s*\d+/.test(verbHeadLow);
  const isAwardVerb =
    /\b(give|add|award|plus|grant|bonus)\b/i.test(verbHeadLow) ||
    uRe("cộng|thưởng|cho|tặng|cong|thuong").test(verbHeadLow) ||
    /(?:^|\s)\+\s*\d+/.test(verbHeadLow) ||
    inheritedPointsKeyword;

  if (isDeduct || isAwardVerb) {
    // Extract skill if mentioned ("for speaking", "for teamwork", "vì phát biểu", "điểm nói").
    // Never treat "for <StudentName>" / "for Team 1" / "for everyone" ("Plus 5 points for Bảo Nam", "10 points for Rainbow") as a skill reason!
    let skill: PinkySkill | null = null;
    const rawReasonMatch = /(?<![\p{L}\p{N}])(?:for|because|vì|kỹ năng)\s+([\p{L}\p{N}\s]{2,32})$/iu.exec(cleaned);
    let reasonMatch: { 1: string; index: number } | null = null;
    // "for helping Ruby": the reason may name a child, and that child gets nothing.
    const split = splitReason(cleaned, ctx.roster);
    if (split.reason) {
      const why = split.reason.replace(/^\p{L}+\s+/u, "").trim();
      reasonMatch = { 1: why, index: split.head.length };
      skill = normalizePinkySkill(why);
    } else if (rawReasonMatch) {
      const candReason = rawReasonMatch[1].trim();
      const candLow = candReason.toLowerCase();
      const namesRosterTarget =
        matchRosterStudents(candReason, ctx.roster).matched.length > 0 ||
        /\b(everyone|everybody|class|all\s+students|team|group|him|her|picked)\b/i.test(candLow);
      if (!EXCEPTION_SPLIT_RE.test(candReason) && !namesRosterTarget) {
        reasonMatch = { 1: rawReasonMatch[1], index: rawReasonMatch.index };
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
    const strippedForAmounts = stripNonPointNumbers(cleanWithoutReason);

    // 6a. Multi-student distinct amounts in one sentence ("give Sam 10 points and Lan 20", "cộng Minh Anh 5 điểm và Bảo Nam 10 điểm")
    const allDigitGroups: string[] = Array.from(strippedForAmounts.match(/\b\d+\b/g) ?? []);
    const teamNumberMatch = /(?<![\p{L}\p{N}])(?:team|group|đội|nhóm)\s+(\d+)(?![\p{L}\p{N}])/iu.exec(low);
    const nonTeamDigits = allDigitGroups;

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
            /\b(take|deduct|minus|remove|subtract|lose|loses)\b/i.test(segLow) ||
            uRe("trừ|bớt").test(segLow) ||
            /(?:^|\s)-\s*\d+/.test(segLow) ||
            (isDeduct && !/\b(give|add|award|plus|grant|bonus)\b/i.test(segLow) && !uRe("cộng|thưởng|cho|tặng").test(segLow));
          const segAmt = parseSpokenInt(stripNonPointNumbers(segLow));
          if (!segAmt || segAmt <= 0 || segAmt > VOICE_AWARD_MAX_POINTS) return null;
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

    // Strip team/page/time numbers before parsing points amount so "give team 2 ten points" reads 10, not 2, and "2 minutes" / "page 5" never become points
    const amountSource = stripNonPointNumbers(low);
    const rawAmt = parseSpokenInt(amountSource);
    if (!rawAmt || rawAmt <= 0 || rawAmt > VOICE_AWARD_MAX_POINTS) {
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
        saysWholeClass(beforeLow) ||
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
    if (/\b(everyone|everybody|whole class|the whole class|all students|the class|each student)\b/i.test(cleanWithoutReason) || saysWholeClass(cleanWithoutReason) || /\b(ca lop|moi nguoi|tat ca cac ban)\b/.test(folded)) {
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

