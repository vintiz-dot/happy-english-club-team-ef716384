/**
 * What a sentence about points says, read without any AI (2 Jan 2027).
 *
 * Both ways a command reaches the app use these rules: the quick parser on the device, and the check on
 * the AI's plan (on the server and again on the device). They answer four questions:
 *  - is it a plain award ("5 points to Ruby", "Ruby gets 5 points")?
 *  - who is meant? Nobody named means "Who?", never the whole class.
 *  - are points given or taken? Points "from Ruby" are always taken.
 *  - is it a plan, a memory or a story ("I would give", "later") and so nothing to do now?
 */

export interface RuleStudent {
  ref?: string;
  name: string;
  nicknames?: string[];
}

const W = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const word = (inner: string) => new RegExp(`${W}(?:${inner})${E}`, "iu");

const fold = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

export const looksVietnamese = (s: string): boolean => /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/iu.test(s);

interface Tok {
  raw: string;
  low: string;
  plain: string;
  start: number;
  end: number;
  ref?: string;
}

const SURNAMES = new Set("nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly".split(" "));
const NOT_A_NAME = new Set(
  ("give gives add award plus grant bonus take deduct minus remove subtract from to for and the a i me you please now star stars point points " +
    "cho cong thuong tang tru bot diem sao ban em con").split(" "),
);

function tokens(text: string): Tok[] {
  return [...text.normalize("NFC").matchAll(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}]+)?/gu)].map((m) => ({
    raw: m[0],
    low: m[0].toLowerCase(),
    plain: fold(m[0]),
    start: m.index!,
    end: m.index! + m[0].length,
  }));
}

/** "năm" (five) is not the child Nam: a word with accents must carry the name's own accents. */
const sameWord = (t: Tok, name: string): boolean => t.plain === fold(name) && (t.low === t.plain || t.low === name);

/** Marks every word that is part of a child's name (full name, given name, first name or class nickname). */
function markNames(text: string, students: ReadonlyArray<RuleStudent>): Tok[] {
  const toks = tokens(text);
  const aliases: Array<{ words: string[]; ref: string }> = [];
  students.forEach((s, i) => {
    const ref = s.ref ?? `#${i}`;
    const parts = tokens(s.name).map((t) => t.low);
    const add = (words: string[]) => {
      if (words.length && !(words.length === 1 && (words[0].length < 2 || NOT_A_NAME.has(words[0])))) aliases.push({ words, ref });
    };
    add(parts);
    if (parts.length > 1) {
      add(parts.slice(-2));
      add(parts.slice(-1));
      if (!SURNAMES.has(fold(parts[0]))) add(parts.slice(0, 1));
    }
    for (const n of s.nicknames ?? []) add(tokens(n).map((t) => t.low));
  });
  aliases.sort((a, b) => b.words.length - a.words.length);
  for (const a of aliases) {
    for (let i = 0; i + a.words.length <= toks.length; i++) {
      const span = toks.slice(i, i + a.words.length);
      if (span.every((t, k) => !t.ref && sameWord(t, a.words[k]))) span.forEach((t) => (t.ref = a.ref));
    }
  }
  return toks;
}

/** The children named in a sentence. */
export const namedRefs = (text: string, students: ReadonlyArray<RuleStudent>): Set<string> =>
  new Set(markNames(text, students).flatMap((t) => (t.ref ? [t.ref] : [])));

/** The sentence with every child's name blanked: "Bảo" is a child, "bảo" is "tell". */
const withoutNames = (text: string, students: ReadonlyArray<RuleStudent>): string => {
  let out = text.normalize("NFC");
  for (const t of markNames(out, students)) if (t.ref) out = out.slice(0, t.start) + "_".repeat(t.end - t.start) + out.slice(t.end);
  return out;
};

const CLASS_RE = word(
  "every\\s?(?:one|body)|(?:the\\s+)?(?:whole|entire|full)\\s+class|(?:the|all\\s+the|my|our)\\s+class|all\\s+(?:the\\s+|my\\s+)?(?:students|kids|children|class)|(?:each|every)\\s+(?:student|kid|child|one)|all\\s+of\\s+(?:them|you|us)|(?:them|you)\\s+all|cả\\s+lớp|toàn\\s+lớp|mọi\\s+người|tất\\s+cả|các\\s+(?:bạn|em|con)|ca\\s+lop|moi\\s+nguoi|tat\\s+ca",
);
const TEAM_RE = word("(?:team|group|đội|nhóm|doi|nhom)s?(?:\\s+(?:\\d+|one|two|three|four|five|six|một|hai|ba|bốn|năm|sáu))?");
/** Words that mean some children without naming them, so the AI may work out who. */
const SOME_RE = word(
  "him|her|them|they|he|she|this\\s+(?:one|student|kid|boy|girl)|that\\s+(?:one|student|kid|boy|girl)|picked|chosen|winners?|boys?|girls?|rest|others?|who|whoever|those|these|both|present|absent|here|late|top|bottom|first|last|next|same|bạn\\s+(?:này|ấy|đó|kia|vừa|được)|em\\s+(?:này|ấy|đó|kia|vừa)|vừa\\s+chọn|được\\s+chọn|còn\\s+lại|khác|nam|nữ|ai",
);

export const saysWholeClass = (text: string): boolean => CLASS_RE.test(text);

const NUM = new Set(
  ("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred " +
    "một hai ba bốn tư năm lăm sáu bảy tám chín mười mươi trăm mot muoi tram").split(" "),
);
const POINT = new Set("point points star stars điểm sao diem".split(" "));
const FILLER = new Set(
  ("please kindly ok okay now just more extra the a an and plus bonus also hey pinky so well done great good job nice " +
    "bạn em con và nhé nha đi ạ thêm với giúp hãy ơi nào").split(" "),
);
const GIVE = new Set("give gives add award awards grant plus bonus cộng thưởng cho tặng cong thuong tang".split(" "));
const TAKE = new Set("take takes deduct minus remove subtract trừ bớt tru bot".split(" "));
const GET = new Set("get gets gains receives được nhận duoc".split(" "));
const GOT = new Set("got earn earns earned won wins score scores scored deserves received".split(" "));
const LOST = new Set("lose loses lost bị".split(" "));
/** Who is speaking or being spoken to, never who gets the points. */
const TALK = new Set("can could will would you me us i we them my kids cô thầy tôi mình".split(" "));

export interface ReasonSplit {
  head: string;
  reason: string;
}

/**
 * The command and the reason after it: "give Bobby 5 points" + "for not giving up". A "for" that is
 * followed by a child, a team or the class says who, so it stays with the command.
 */
export function splitReason(text: string, students: ReadonlyArray<RuleStudent> = []): ReasonSplit {
  const toks = markNames(text, students);
  const unit = toks.findIndex((t) => POINT.has(t.low) && !t.ref);
  for (let i = unit + 1; unit >= 0 && i < toks.length; i++) {
    if (!/^(?:for|because|since|vì|do|as)$/.test(toks[i].low) || toks[i].ref) continue;
    const next = toks.slice(i + 1).find((t) => !FILLER.has(t.low));
    if (!next) break;
    if (toks[i].low === "for") {
      const tail = text.slice(toks[i].end).trim();
      // "for her" is who; "for her lovely reading" is why.
      if (next.ref || (/^(?:him|her|them|me|you|us)$/.test(next.low) && toks.slice(toks.indexOf(next) + 1).every((t) => FILLER.has(t.low)))) continue;
      const cls = CLASS_RE.exec(tail) ?? TEAM_RE.exec(tail);
      if (cls && cls.index < 5) continue;
      // An unknown single word ("for Zorro") may be a name heard wrong: leave it with the command.
      if (i === toks.length - 2 && /^\p{Lu}/u.test(next.raw)) continue;
    }
    return { head: text.slice(0, toks[i].start).replace(/[\s,]+$/u, ""), reason: text.slice(toks[i].start) };
  }
  return { head: text, reason: "" };
}

/** Polite askings are commands, with or without the question mark: "can you give Bobby 5 points?" */
export function isPoliteCommand(text: string): boolean {
  const t = text.trim();
  return (
    /^(?:(?:please|ok|okay|hey|so|now)[\s,]+)*(?:(?:can|could|will|would)\s+you[\s,]+(?:(?:please|kindly|just|also)[\s,]+)*)?(?:give|add|award|grant|take|deduct|remove|subtract|mark|set|start|open|put|pick|play|make|ring|roll|show|close|undo)(?![\p{L}\p{N}])/iu.test(t) ||
    /^(?:(?:bạn|em|con|hãy|làm\s+ơn|vui\s+lòng|giúp\s+(?:cô|thầy|tôi|mình)|có\s+thể)\s+)*(?:cộng|thưởng|cho|tặng|trừ|bớt|đánh\s+dấu|điểm\s+danh|bật|mở|đặt)(?![\p{L}\p{N}])(?:(?!\s(?:nếu|có\s+nên)\s)[^?])*?(?:được\s+không|nhé|nha|với|đi|giúp\s+(?:cô|thầy|tôi|mình))?(?:\s+ạ)?\s*\??$/iu.test(t) &&
      !/(?:chưa|phải\s+không|đúng\s+không|(?<!được\s)không)(?:\s+ạ)?\s*\??$/iu.test(t)
  ) || /^(?:bạn|em|con)?\s*có\s+thể\s+(?:cộng|thưởng|cho|tặng|trừ|bớt)\s[^?]*không(?:\s+ạ)?\s*\??$/iu.test(t);
}

export interface SimpleAward {
  /** The same command in the plainest words: "give Ruby 5 points for reading". */
  plain: string;
  minus: boolean;
  /** "Leo earned 5 points" may be news, so it is asked first. */
  ask: boolean;
}

/** One target, one number and "points" or "stars", with nothing else in the sentence. */
export function readSimpleAward(text: string, students: ReadonlyArray<RuleStudent>): SimpleAward | null {
  const t = text.replace(/[.!?]+$/gu, "").trim();
  const { head, reason } = splitReason(t, students);
  // Team and class phrases first, so the 2 in "team 2" is not the amount.
  const spans: Array<[number, number]> = [];
  const h = head.normalize("NFC");
  for (const re of [CLASS_RE, TEAM_RE]) {
    for (const m of h.matchAll(new RegExp(re.source, "giu"))) spans.push([m.index!, m.index! + m[0].length]);
  }
  const toks = markNames(h, students);
  let shape = "";
  const who: string[] = [];
  const num: string[] = [];
  toks.forEach((tok, i) => {
    const put = (c: string) => {
      if (!shape.endsWith(c)) shape += c;
    };
    const span = spans.find(([a, b]) => tok.start >= a && tok.end <= b);
    const next = toks[i + 1]?.low ?? "";
    if (span || tok.ref) {
      if (shape && !shape.endsWith("T") && who.length) shape += "!";
      put("T");
      who.push(tok.raw);
    } else if (/^\d+$/.test(tok.raw) || NUM.has(tok.low) || (tok.low === "nam" && POINT.has(next)) || (/^an?$/.test(tok.low) && (next === "hundred" || POINT.has(next)))) {
      if (num.length && !shape.endsWith("N")) shape += "!";
      if (/^\d+$/.test(tok.raw) && shape.endsWith("N")) shape += "!";
      put("N");
      num.push(tok.raw);
    } else if (POINT.has(tok.low)) shape += "P";
    else if (/^(?:to|for|cho)$/.test(tok.low)) shape += "t";
    else if (/^(?:from|từ|khỏi)$/.test(tok.low)) shape += "f";
    else if (TAKE.has(tok.low)) shape += "-";
    else if (GET.has(tok.low)) shape += "g";
    else if (GOT.has(tok.low)) shape += "e";
    else if (LOST.has(tok.low)) shape += "l";
    else if (/^(?:cộng|thưởng|cong|thuong|plus)$/.test(tok.low)) shape += "+";
    else if (!FILLER.has(tok.low)) shape += "!";
    if (tok.low === "and" || tok.low === "và") who.push(",");
  });
  // Ruby 5 points | Ruby gets/plus 5 points | 5 points to Ruby
  const give = /^\+?(?:T[g+]?NP|NPtT|tTNP)$/.test(shape) && !/^\+/.test(shape);
  const earned = /^T(?:e|g\+)NP$/.test(shape);
  const minus = /^(?:T(?:-|l|l-)NP|NPfT)$/.test(shape);
  if (!give && !earned && !minus) return null;
  return {
    plain: `${minus ? "take" : "give"} ${who.join(" ").replace(/(?: ,)+/g, " and").replace(/^and | and$/g, "")} ${num.join(" ")} points${reason ? ` ${reason}` : ""}`,
    minus,
    ask: earned || /^T(?:l|l-)NP$/.test(shape) || shape === "NPfT",
  };
}

/** "100 stars", "give 20 points", "can you give me the 20 stars?": an amount, and nobody it is for. */
export function namesNobody(text: string, students: ReadonlyArray<RuleStudent>): boolean {
  const { head } = splitReason(text, students);
  if (CLASS_RE.test(head) || TEAM_RE.test(head) || SOME_RE.test(withoutNames(head, students).replace(/(?<![\p{L}])you(?![\p{L}])/giu, " "))) return false;
  const toks = markNames(head, students);
  let amount = false;
  for (const t of toks) {
    if (t.ref) return false;
    if (/^\d+$/.test(t.raw) || NUM.has(t.low)) amount = true;
    else if (!POINT.has(t.low) && !FILLER.has(t.low) && !GIVE.has(t.low) && !TAKE.has(t.low) && !TALK.has(t.low) && !/^(?:to|for|from)$/.test(t.low)) return false;
  }
  return amount;
}

/** The children named straight after "from" ("từ", "khỏi"). "From the speaking game" names nobody. */
export function refsAfterFrom(text: string, students: ReadonlyArray<RuleStudent>): Set<string> {
  const toks = markNames(text, students);
  const out = new Set<string>();
  toks.forEach((t, i) => {
    if (!/^(?:from|từ|khỏi)$/.test(t.low) || t.ref) return;
    for (let k = i + 1; k < toks.length; k++) {
      if (toks[k].ref) out.add(toks[k].ref!);
      else if (!/^(?:and|và|bạn|em|con|both)$/.test(toks[k].low)) break;
    }
  });
  return out;
}

const FROM_GROUP_RE = new RegExp(`${W}(?:from|từ|khỏi)\\s+(?:${CLASS_RE.source}|${TEAM_RE.source})`, "iu");

const onlyTakes = (text: string, students: ReadonlyArray<RuleStudent>): boolean => {
  const head = splitReason(text, students).head.split(/(?<=[\p{L}\p{N}]\s+)(?:except|apart\s+from|ngoại\s+trừ|trừ(?!\s*\d)|không\s+tính)(?![\p{L}\p{N}])/iu)[0];
  const toks = markNames(head, students).filter((t) => !t.ref);
  return toks.some((t) => TAKE.has(t.low) || LOST.has(t.low)) && !toks.some((t) => GIVE.has(t.low));
};

const WILL_RE = word("will(?!\\s+you)|i'll|we'll|i’ll|we’ll|going\\s+to|gonna|want\\s+to|like\\s+to|need\\s+to|sẽ|muốn");

/**
 * True when the teacher must say yes first, whatever the amount: points taken without a word for taking,
 * a child the sentence does not name, "Leo earned 5 points", "I will give Ruby 5 points".
 */
export function awardNeedsYes(text: string, steps: ReadonlyArray<any>, students: ReadonlyArray<RuleStudent>): boolean {
  const awards = steps.filter((s) => s?.do === "points");
  if (!awards.length || !text.trim()) return false;
  if (WILL_RE.test(splitReason(text, students).head) || /\?\s*$/.test(text) || readSimpleAward(text, students)?.ask) return true;
  const named = namedRefs(text, students);
  const takes = markNames(text, students).some((t) => !t.ref && (TAKE.has(t.low) || LOST.has(t.low)));
  return awards.some((s) => (Number(s.points) < 0 && !takes) || (Array.isArray(s.to?.students) && s.to.students.some((r: string) => !named.has(r)) && !CLASS_RE.test(text)));
}

const COUNT: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10 };

/** "All four students", "these 3 girls", "cả 4 bạn": how many children were said, or null. */
export function countSaid(text: string): number | null {
  const m = /(?<![\p{L}\p{N}])(?:all|these|those|cả)\s+(\d+|\p{L}+)\s+(?:of\s+(?:them|the\s+\p{L}+)|students?|children|kids|boys|girls|bạn|em|con|học\s+sinh)(?![\p{L}\p{N}])/iu.exec(text.normalize("NFC"));
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : COUNT[m[1].toLowerCase()] ?? 0;
  return n > 1 ? n : null;
}

/**
 * One award from the AI, held to what the teacher said. Nobody named: no award, and "Who?". Points
 * "from Ruby" or "take ... " that came back as a gift are taken instead (and asked first).
 */
export function holdAwardToSentence(
  step: any,
  text: string,
  students: ReadonlyArray<RuleStudent>,
  said = text,
): { step: any | null; who?: boolean } {
  const to = step?.to;
  const everyone = to === "class" || to === "teams" || (to?.group && !to.group.top && !to.group.bottom && !to.group.level && !to.group.inTeam && !to.group.notInTeam && !to.group.absent);
  const named = namedRefs(said, students);
  const some = SOME_RE.test(splitReason(said, students).head) || TEAM_RE.test(said);
  // a counted group is named when the number fits: all four students, and the plan holds four
  const count = countSaid(said);
  if (count !== null && count === (Array.isArray(to?.students) ? to.students.length : to === "class" ? students.length : 0)) {
    // who they are is checked by the yes the teacher gives
  } else if (everyone) {
    if (!CLASS_RE.test(said) && !(to === "teams" && TEAM_RE.test(said)) && !(to?.group && some)) return { step: null, who: true };
  } else if (to === "picked") {
    if (!some && !named.size) return { step: null, who: true };
  } else if (Array.isArray(to?.students) && !CLASS_RE.test(said) && !some && !to.students.some((r: string) => named.has(r))) {
    if (to.students.length > 1 || namesNobody(said, students)) return { step: null, who: true };
  }
  const pts = Number(step?.points);
  if (!(pts > 0)) return { step };
  const from = refsAfterFrom(text, students);
  const taken = Array.isArray(to?.students) ? to.students.length > 0 && to.students.every((r: string) => from.has(r)) : FROM_GROUP_RE.test(text);
  return { step: taken || onlyTakes(text, students) ? { ...step, points: -pts, reason: null } : step };
}

const PLAN_HEAD_RE = word(
  "would(?!\\s+(?:you|like))|i'd(?!\\s+like)|we'd(?!\\s+like)|should|remember|remind(?:ed)?|forget|later|soon|tonight|says?|said|told|promised?|(?:every|each)\\s+time|whoever|whenever|when(?!\\s+the\\s+timer)|winners?|after\\s+(?:class|school|the\\s+(?:lesson|class|break|test))|" +
    "thinks?|thought|(?:points?|stars?)\\s+(?:is|are|was|were)|(?:isn't|isnt|aren't|arent|wasn't|weren't|not)\\s+\\p{L}+ing|(?:i|we|you)\\s+only|(?:was|were|is|are|am|i'm|he's|she's)\\s+(?:going|about|supposed)\\s+to|almost|nearly|with\\s+(?:\\d+|\\p{L}+)\\s+(?:points?|stars?)|(?:always|usually|often|sometimes)|sao\\s+[^,]{1,30}\\s+lại|luôn|thường|suýt|how\\s+(?:many|much)|ask(?:s|ed)|begs?|(?:em|bạn|con|đứa|đội|nhóm)\\s+nào|mấy|bao\\s+nhiêu|xin|đòi|(?:lần|buổi|tiết|hôm|tuần)\\s+(?:sau|tới)|lát\\s+nữa|tí\\s+nữa|chút\\s+nữa|lúc\\s+nữa|để\\s+sau|sau\\s+này|nhớ|định|mỗi\\s+(?:khi|lần)|hễ|hứa|lat\\s+nua",
);
const LATER_TAIL_RE =
  /(?<![\p{L}\p{N}])(?:later|tomorrow|tonight|soon|next\s+(?:time|week|lesson|class)|after\s+(?:class|the\s+lesson)|lát\s+nữa|tí\s+nữa|chút\s+nữa|ngày\s+mai|(?:hôm|lần|buổi|tiết|tuần)\s+(?:sau|tới))[\s.!]*$/iu;
const TAKEN_BACK_RE = /(?:^|[\s,])(?:no|wait|actually|sorry|oh|stop|thôi|à)[\s,]+(?:\p{L}+[\s,]+){0,2}?(?:don't|dont|do\s+not|not|cancel|never\s+mind|đừng|không|khoan)(?![\p{L}])/iu;
const WEEKDAY_RE = word(
  "(?:on|this|next|by|until|since|last)\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:mon|tues|wednes|thurs|fri|satur|sun)day\\s+(?:morning|afternoon|evening)|thứ\\s+(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\\s+nhật",
);

/**
 * "mai" is tomorrow, and Mai is a child. It is the child after "give", "cho", "and"..., and before what
 * that child does. It is tomorrow beside another child's name, or at the end of "nghỉ học mai".
 */
export function saysTomorrowMai(text: string, students: ReadonlyArray<RuleStudent> = []): boolean {
  const toks = markNames(text, students);
  return toks.some((t, i) => {
    if (t.low !== "mai") return false;
    const before = toks[i - 1];
    const after = toks[i + 1];
    // Part of a longer name ("Mai Anh"): the same child's words stand side by side.
    if (t.ref && (before?.ref === t.ref || after?.ref === t.ref)) return false;
    if (before && /^(?:sáng|trưa|chiều|tối|ngày)$/.test(before.low)) return true;
    if (before && /^(?:nghỉ|học|vắng|mặt|muộn|đến|lớp)$/.test(before.low) && (!after || /^(?:nhé|nha|ạ|nghỉ|vắng)$/.test(after.low))) return true;
    if (before && !before.ref) return false;
    // "Mai, Daisy nghỉ học" lists two children.
    const gap = after ? text.normalize("NFC").slice(t.end, after.start) : "";
    if (after?.ref && !/,/.test(gap)) return true;
    if (before?.ref && !/,/.test(text.normalize("NFC").slice(before.end, t.start))) return true;
    return !t.ref && !before && !!after && /^(?:cả|lớp|cô|thầy|em|bạn|các|con|nhớ|cộng|thưởng|trừ|cho|tặng|nghỉ)$/.test(after.low) && looksVietnamese(text);
  });
}

/** A plan, a promise, a memory or a story about points, and nothing to do now. */
export function isPlanAboutPoints(text: string, students: ReadonlyArray<RuleStudent> = []): boolean {
  const { head, reason } = splitReason(text, students);
  const bare = withoutNames(head, students);
  return PLAN_HEAD_RE.test(bare) || WEEKDAY_RE.test(bare) || LATER_TAIL_RE.test(text) || TAKEN_BACK_RE.test(reason || head) || saysTomorrowMai(text, students);
}

/** News about another day, or what somebody says, and nothing for today's register. */
export function isPlanAboutRegister(text: string, students: ReadonlyArray<RuleStudent> = []): boolean {
  const bare = withoutNames(text, students);
  return (
    WEEKDAY_RE.test(bare) ||
    LATER_TAIL_RE.test(text) ||
    saysTomorrowMai(text, students) ||
    word("says?|said|told|tells?|thinks?|thought|asks?|asked|heard|would|remember|remind|always|usually|often|sometimes|never\\s+(?:late|absent)|hay\\s+(?:đi|đến|tới|nghỉ|vắng)|(?:don't|dont|do\\s+not|never)\\s+(?:be|come|arrive)|nói|bảo|kể|hỏi|nghe|nhớ|luôn|thường|đừng").test(bare) ||
    /(?<![\p{L}])late\s+for\s+(?!(?:(?:the|this|today's|my|our)\s+)?(?:class|lesson|school|english))/iu.test(text) ||
    /(?<![\p{L}])absent\s+from\s+(?!(?:(?:the|this|today's|my|our)\s+)?(?:class|lesson|school|english))/iu.test(text)
  );
}

export const whoSentence = (vi: boolean): string => (vi ? "Cho ai?" : "Who?");
export const isWhoSentence = (s: string): boolean => /^(?:Who\?|Cho ai\?)$/.test(s.trim());

/** Said when a sentence about points or the register was heard and, on purpose, nothing was done. */
export function notDoneSentence(kind: "points" | "register", vi: boolean): string {
  if (kind === "points") {
    return vi ? "Tôi chưa cộng hay trừ điểm. Câu đó nghe không giống một lệnh." : "I did not change any points. That did not sound like a command for now.";
  }
  return vi ? "Tôi chưa đổi điểm danh. Câu đó nghe không giống một lệnh cho hôm nay." : "I did not change the register. That did not sound like a command for today.";
}
