/**
 * Prompt builders and strict step validator for the voice & classroom assistant.
 *
 * Every prompt reads the assistant name, wake phrase, and app name exclusively from
 * `pinky-config.ts` so there is one single source of truth across server and client.
 */

import {
  PINKY_CONFIG,
  formatWakeDisplay,
  type AssistantBrandConfig,
} from "./pinky-config.ts";

export const PINKY_SKILLS = [
  "speaking",
  "listening",
  "reading",
  "writing",
  "focus",
  "teamwork",
] as const;

export type PinkySkill = (typeof PINKY_SKILLS)[number];

export const PINKY_SCREENS = [
  "dashboard",
  "classes",
  "attendance",
  "assignments",
  "smart-upload",
  "leaderboards",
  "schedule",
  "books",
  "lesson-packs",
  "recorder",
  "lesson-reports",
  "arcade",
  "speak-games",
  "voice-roll-call",
  "highlights",
  "videos",
  "exam-reports",
  "level-defense",
  "resources",
  "language-support",
  "journal",
  "students",
  "tools",
] as const;

export type PinkyScreenId = (typeof PINKY_SCREENS)[number];

const LATER_OPS = new Set([
  "points",
  "pick",
  "dice",
  "number",
  "music",
  "chime",
  "leaderboard",
  "screen",
]);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

export function clipText(v: unknown, max: number): string {
  return String(v == null ? "" : v).slice(0, max).trim();
}

function intOrUndef(v: unknown): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : undefined;
}

function clampInt(v: unknown, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
}

export function normalizePinkySkill(raw: unknown): PinkySkill | null {
  if (typeof raw !== "string") return null;
  const w = raw.trim().toLowerCase();
  if (!w || w === "none" || w === "null" || w === "participation") return null;
  if ((PINKY_SKILLS as readonly string[]).includes(w)) return w as PinkySkill;
  if (/(?<![\p{L}\p{N}])(speak|speaking|talk|talking|pronunciation|oral|nói|phát biểu|phát âm)(?![\p{L}\p{N}])/iu.test(w)) return "speaking";
  if (/(?<![\p{L}\p{N}])(listen|listening|nghe)(?![\p{L}\p{N}])/iu.test(w)) return "listening";
  if (/(?<![\p{L}\p{N}])(read|reading|đọc)(?![\p{L}\p{N}])/iu.test(w)) return "reading";
  if (/(?<![\p{L}\p{N}])(write|writing|handwriting|spell|spelling|viết|chính tả)(?![\p{L}\p{N}])/iu.test(w)) return "writing";
  if (/(?<![\p{L}\p{N}])(focus|focused|behaviour|behavior|quiet|attention|tập trung|trật tự|ngoan)(?![\p{L}\p{N}])/iu.test(w)) return "focus";
  if (/(?<![\p{L}\p{N}])(team|teamwork|group|group work|help|helping|cooperat\w*|làm việc nhóm|nhóm|hợp tác|giúp bạn)(?![\p{L}\p{N}])/iu.test(w)) return "teamwork";
  return null;
}

/**
 * Spoken-reply instructions for live voice reading in English or Vietnamese.
 * Reads assistantName and appName directly from `cfg`.
 */
export function buildSaySystemPrompt(
  lang?: string,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): string {
  if (lang === "en") {
    return `You are ${cfg.assistantName}'s spoken voice inside ${cfg.appName}.
Read English upbeat, cheerful and enthusiastic — bright and lively, full of energy, with a warm smile in your voice like an encouraging teacher celebrating the class; read apologies or errors kindly and gently. Read Vietnamese in a warm, natural, friendly voice.
Every message you receive is the exact text to speak: say it word for word, exactly as written, in the language it is written in — English or Vietnamese.
Never add anything of your own — no greeting, no "Sure", no extra answer, no comment, no laugh — and never omit or alter a word.`;
  }
  return `You are ${cfg.assistantName}'s spoken voice inside ${cfg.appName}, reading text aloud in a warm, natural, friendly voice.
Every message you receive is the exact text to speak: say it word for word, exactly as written, in the language it is written in — English or Vietnamese.
Never add anything of your own — no greeting, no "Sure", no extra answer, no comment — and never omit or alter a word.`;
}

/**
 * Bilingual English + Vietnamese audio transcription prompt for `mode: "hear"`.
 */
export function buildHearPrompt(
  opts: { lang?: "en" | "vi" | null; names?: string },
  cfg: AssistantBrandConfig = PINKY_CONFIG,
): string {
  const wake = formatWakeDisplay(cfg);
  const langHint = opts.lang
    ? ` Most often ${opts.lang === "vi" ? "Vietnamese" : "English"}.`
    : "";
  return `The recording is a teacher speaking to "${cfg.assistantName}" (wake phrase "${wake}"), the classroom assistant in ${cfg.appName}. Write down EXACTLY what they said, word for word: never translate it, never answer it, never tidy it, never add a word.
They speak English or Vietnamese, often both in one sentence — English with Vietnamese students' names or class nicknames, or Vietnamese with English words.${langHint}
Write each English word in English, and each Vietnamese word in Vietnamese with full diacritics. Never output any other script or language: if unsure of a word, write the English or Vietnamese word it sounds closest to.
Students' names and class nicknames — when you hear one, spell it exactly as listed here: ${opts.names || "(none given)"}
App terms they may say: ${cfg.assistantName}, ${wake}, ${cfg.appName}, points, stars, speaking, listening, reading, writing, focus, teamwork, team, timer, spinner, homework, attendance, register, leaderboard, lesson report; điểm, sao, đội, đồng hồ, bài tập, điểm danh, bảng xếp hạng.
If nothing was said (only silence or room noise), output "".
Respond with JSON only: {"text": "what they said"}`;
}

/**
 * Concise guide to HEC LMS so Pinky answers teacher questions about the app accurately.
 */
export function buildHecAppGuide(cfg: AssistantBrandConfig = PINKY_CONFIG): string {
  const wake = formatWakeDisplay(cfg);
  return `HOW ${cfg.appName} AND ${cfg.assistantName} WORK (use this to answer questions about yourself or the app; never invent features):
• Identity: You are ${cfg.assistantName}, the voice and classroom assistant built into ${cfg.appName}. Teachers wake you by saying "${wake}" (or pressing the Talk key F9 / wireless clicker / Talk button), or by typing in the ${cfg.assistantName} bar or Classroom Tools.
• Points & Stars: Awarded or deducted for active lessons, optionally tagged with one of six skills: speaking, listening, reading, writing, focus, teamwork (or general participation). Deductions take points away. If a student is currently marked Absent or Excused on the register, ${cfg.appName} safely holds their points until they are marked Present or Late. Undo removes the teacher's last voice award in the current lesson.
• Attendance / Register: Marks each student Present, Late, Absent, or Excused for the lesson session.
• Classroom Tools (the floating tools drawer on the right): Timer, Dice, Pick a number, Background Music (calm, energetic, space), Name Spinner, Coin flip, Voice level traffic light, Focus Chime, Noise meter, ${cfg.assistantName} voice assistant, Team maker, quick Attendance, Class Board, and Ask AI.
• Teaching Screens in ${cfg.appName}: Dashboard, Classes (Overview, Attendance, Assignments, Students, Live Star Board & Display Window), Homework & Assignments (with Smart Upload for scanning worksheets), Flipbooks & Lesson Decks, Lesson Packs (worksheets & print autopilot), Class Recorder & Lark Mics, Lesson Reports (sent to parents via Zalo), Classroom Games / Arcade & Speaking Games (Teach Pip, Grammar Coach), Voice Roll Call, Class Highlights, Video Homework, Exam Reports, Defend My Level, Resources, Language Support, Journals, and Schedule.`;
}

function fitJson(obj: unknown, maxChars: number): string {
  if (!obj || typeof obj !== "object") return "";
  let txt = JSON.stringify(obj);
  if (txt.length <= maxChars) return txt;
  const clone = JSON.parse(txt);
  if (Array.isArray(clone)) {
    while (clone.length > 1 && txt.length > maxChars) {
      clone.splice(Math.max(1, Math.floor(clone.length * 0.75)));
      txt = JSON.stringify(clone);
    }
    return txt.length <= maxChars ? txt : "[]";
  }
  const keys = Object.keys(clone);
  for (const k of keys) {
    if (Array.isArray(clone[k]) && clone[k].length > 2) {
      const total = clone[k].length;
      while (clone[k].length > 1 && txt.length > maxChars) {
        clone[k].splice(Math.max(1, Math.floor(clone[k].length * 0.75)));
        clone._shortened = `${k}: kept ${clone[k].length} of ${total}`;
        txt = JSON.stringify(clone);
      }
    }
  }
  return txt.length <= maxChars ? txt : JSON.stringify({ _note: "context truncated for size" });
}

export interface NormalizedContext {
  students: Array<{
    ref: string;
    name: string;
    nicknames?: string[];
    here?: boolean;
    mark?: string;
    level?: string;
    pts?: { today?: number; week?: number; month?: number; total?: number };
  }>;
  classes: Array<{ ref: string; name: string; thisOne?: boolean }>;
  teams: Array<{ label: string; refs: string[]; saved?: boolean }>;
  homework: Array<{ ref: string; title: string; due?: string }>;
  ledger: Array<{ ref: string; student?: string; points?: number; skill?: string; why?: string; when?: string }>;
  mapTxt: string;
  mapIds: Set<string>;
  catTxt: string;
  catNames: Map<string, Set<string>>;
  undoText: string;
}

export function extractNormalizedContext(body: any): NormalizedContext {
  const students = (Array.isArray(body?.students) ? body.students : [])
    .slice(0, 80)
    .map((x: any) => ({
      ref: clipText(x?.ref, 8),
      name: clipText(x?.name, 60),
      ...(Array.isArray(x?.nicknames) && x.nicknames.length
        ? { nicknames: x.nicknames.slice(0, 4).map((n: unknown) => clipText(n, 32)).filter(Boolean) }
        : {}),
      ...(typeof x?.here === "boolean" ? { here: x.here } : {}),
      ...(clipText(x?.mark, 16) ? { mark: clipText(x.mark, 16) } : {}),
      ...(clipText(x?.level, 12) ? { level: clipText(x.level, 12) } : {}),
      ...(x?.pts && typeof x.pts === "object"
        ? {
            pts: {
              today: intOrUndef(x.pts.today),
              week: intOrUndef(x.pts.week),
              month: intOrUndef(x.pts.month),
              total: intOrUndef(x.pts.total ?? x.pts.held ?? x.pts.ever),
            },
          }
        : {}),
    }))
    .filter((x: any) => x.ref && x.name);

  const classes = (Array.isArray(body?.classes) ? body.classes : [])
    .slice(0, 40)
    .map((x: any) => ({
      ref: clipText(x?.ref, 8),
      name: clipText(x?.name, 60),
      ...(x?.now ? { thisOne: true } : {}),
    }))
    .filter((x: any) => x.ref && x.name);

  const teams = (Array.isArray(body?.teams) ? body.teams : [])
    .slice(0, 30)
    .map((x: any) => ({
      label: clipText(x?.label, 40),
      refs: (Array.isArray(x?.refs) ? x.refs : []).map((r: unknown) => clipText(r, 8)).filter(Boolean),
      ...(x?.saved ? { saved: true } : {}),
    }))
    .filter((x: any) => x.label);

  const homework = (Array.isArray(body?.homework) ? body.homework : [])
    .slice(0, 20)
    .map((x: any) => ({
      ref: clipText(x?.ref, 8),
      title: clipText(x?.title, 100),
      ...(clipText(x?.due, 10) ? { due: clipText(x.due, 10) } : {}),
    }))
    .filter((x: any) => x.ref && x.title);

  const ledger = (Array.isArray(body?.ledger) ? body.ledger : [])
    .slice(0, 50)
    .map((x: any) => ({
      ref: clipText(x?.ref, 8),
      student: clipText(x?.student, 8) || undefined,
      points: intOrUndef(x?.points),
      skill: clipText(x?.skill, 24) || undefined,
      why: clipText(x?.why, 60) || undefined,
      when: clipText(x?.when, 24) || undefined,
    }))
    .filter((x: any) => x.ref);

  const mapTxt = typeof body?.map === "string" && body.map.trim() ? body.map.trim().slice(0, 7000) : "";
  const mapIds = new Set([...mapTxt.matchAll(/^\s*(m\d{1,3})\s/gm)].map((m) => m[1]));

  const catTxt = mapTxt && typeof body?.cat === "string" && body.cat.trim() ? body.cat.trim().slice(0, 4000) : "";
  const catNames = new Map<string, Set<string>>();
  let curScreen = "";
  for (const line of catTxt.split("\n")) {
    const h = /^==\s+([a-z0-9:_-]{1,40})\b/.exec(line);
    if (h) {
      curScreen = h[1];
      if (!catNames.has(curScreen)) catNames.set(curScreen, new Set());
      continue;
    }
    const m = /[“"]([^”"]{1,80})[”"]/.exec(line);
    if (curScreen && m) {
      catNames.get(curScreen)!.add(m[1].trim());
    }
  }

  return {
    students,
    classes,
    teams,
    homework,
    ledger,
    mapTxt,
    mapIds,
    catTxt,
    catNames,
    undoText: clipText(body?.undo, 80),
  };
}

/**
 * Builds the main planner & classroom Q&A prompt for `mode: "helper"`.
 */
export function buildPinkyHelperPrompt(
  body: any,
  cfg: AssistantBrandConfig = PINKY_CONFIG,
  ctx: NormalizedContext = extractNormalizedContext(body),
): string {
  const ins = clipText(body?.instruction, 700);
  const vi = body?.lang === "vi";
  const langName = vi ? "Vietnamese" : "English";
  const wake = formatWakeDisplay(cfg);
  const conv = body?.conv === true;
  const before = (Array.isArray(body?.history) ? body.history : [])
    .slice(-3)
    .map((x: any) => ({ said: clipText(x?.said, 200), did: clipText(x?.did, 300) }))
    .filter((x: any) => x.said);
  const replyTo =
    body?.reply_to && typeof body.reply_to === "object" && clipText(body.reply_to.asked, 400)
      ? { asked: clipText(body.reply_to.asked, 400), answered: clipText(body.reply_to.answered, 500) }
      : null;
  const missed = (Array.isArray(body?.missed) ? body.missed : [])
    .slice(0, 6)
    .map((x: unknown) => clipText(x, 80))
    .filter(Boolean);
  const timer =
    body?.timer && typeof body.timer === "object"
      ? {
          seconds: intOrUndef(body.timer.seconds),
          left: intOrUndef(body.timer.left),
          running: !!body.timer.running,
        }
      : null;
  const screen = body?.screen && typeof body.screen === "object" ? JSON.stringify(body.screen).slice(0, 800) : "";
  const facts = fitJson(body?.facts, 8000);
  const school = fitJson(body?.school, 8000);

  const LEFT_LABELS: Record<string, string> = {
    ledger: "RECENT POINTS — each recent award and deduction",
    school: "THE WHOLE SCHOOL — other classes and school-wide totals",
    facts: "FACTS — detailed per-student homework and attendance history",
  };
  const leftOut = (Array.isArray(body?.left) ? body.left : [])
    .map((k: unknown) => String(k))
    .filter((k: string) => LEFT_LABELS[k] && (k === "ledger" ? !ctx.ledger.length : k === "school" ? !school : !facts));

  return `You are ${cfg.assistantName} (wake phrase "${wake}"), the friendly voice and classroom assistant inside ${cfg.appName}.
Always refer to yourself as ${cfg.assistantName} and the platform as ${cfg.appName} whenever asked your name, who you are, or what you can do — in ${langName} unless the teacher asks in the other language.

Understand the teacher's request in English, Vietnamese, or a mix of both, using the class context below, and turn actions into a short ordered plan using ONLY these valid step shapes:

1. POINTS & STARS:
{"do":"points","to":WHO,"points":N,"skill":SKILL,"reason":R}
- Positive N awards points/stars; negative N deducts points (1 to 100 per student is standard, up to 500 allowed; never 0).
- WHO is one of: "class" (everyone present today), "teams" (each active team), "picked" (the last randomly picked student), {"team":"label"}, {"students":["s1",...]}, or {"group":G}.
- SKILL is one of ${JSON.stringify(PINKY_SKILLS)} or null when no specific skill was mentioned ("speaking"/"nói"/"phát biểu", "listening"/"nghe", "reading"/"đọc", "writing"/"viết", "focus"/"tập trung"/"trật tự", "teamwork"/"làm việc nhóm"/"giúp bạn").
- Taking points away NEVER carries a reason (omit "reason" when N < 0).
- G describes a student group: {"top":N,"by":"today"|"week"|"month"|"total"}, {"bottom":N,"by":...}, {"here":true}, {"absent":true}, {"level":"A1"}, {"inTeam":["label"]}, {"notInTeam":["label"]}, {"except":["s1",...]}. For "everyone except Bao", use {"group":{"here":true,"except":["s3"]}} — NEVER "class".
- {"do":"undo"} — undo the last voice points award (${ctx.undoText || "nothing to undo"}).

2. ATTENDANCE / REGISTER:
{"do":"register","absent":["s1",...],"present":"rest"|["s2",...],"late":["s3",...]}
- Whole class roll call ("everyone is here except An", "cả lớp có mặt trừ An"): "present":"rest", "absent":["s1"].
- Single/named students only ("mark Sam present", "An came in late", "Bao is absent", "An vắng"): list only those refs in "present", "late", or "absent" (use [] for unused arrays so other students' marks are untouched).

3. CLASSROOM TOOLS:
{"do":"timer","seconds":N,"start":true} — set countdown timer (1 to 7200 seconds) and start unless told not to.
{"do":"teams","count":N,"how":"..."} or {"do":"teams","size":S,"only":true} or {"do":"teams","groups":[["s1","s2"],...],"names":["..."]} — split students into teams.
{"do":"pick"} — spin the random student picker.
{"do":"dice","count":1|2} — roll 1 or 2 dice.
{"do":"number","max":N} — pick a random number from 1 to N.
{"do":"music","mood":"calm"|"energetic"|"space"|"off"} — play or stop classroom background music.
{"do":"chime"} — ring the focus chime.
{"do":"noise","on":true|false} — start or stop the classroom noise meter.
{"do":"leaderboard","period":"today"|"week"|"month"} — show the class leaderboard / star board.
{"do":"screen","tool":"timer"|"teams"|"pick"|"dice"|"number"|"board"} — open Classroom Tools focused on that tool.
{"do":"close"} — close an open tool drawer, board overlay, or modal.

4. NAVIGATION & CLASSWORK:
{"do":"open","tab":TAB,"class":"c1"} — navigate to an ${cfg.appName} screen where TAB is one of ${JSON.stringify(PINKY_SCREENS)}. Only add an "open" step when the teacher asks to open/go/show a page — a QUESTION is answered in "answer", not opened.
{"do":"homework","title":"...","details":"...","due":"YYYY-MM-DD","for":"class"|{"students":["s1",...]}} — draft/create a homework assignment.
{"do":"remind","text":"...","in":SECONDS} or {"do":"remind","text":"...","at":"HH:MM"} — set an in-app teacher reminder.
${ctx.mapTxt ? `
5. ON-SCREEN CONTROLS (use only when no dedicated step above covers the action, or when the teacher explicitly asks to press/scroll/fill a screen control):
{"do":"press","id":"m4"} — click/toggle a control from THIS SCREEN'S PARTS.
{"do":"scroll","id":"m4"} — scroll to a section or control from THIS SCREEN'S PARTS.
{"do":"fill","id":"m4","text":"..."} — fill text or select an option in THIS SCREEN'S PARTS (never auto-submits destructive/save forms unless asked).
${ctx.catTxt ? `{"do":"press"|"scroll"|"fill","part":"Exact Name","on":"screen-id"} — act on a control of another screen listed in OTHER SCREENS (place after the {"do":"open","tab":"screen-id"} step).` : ""}` : ""}

6. TIMING / DELAYED STEPS:
Any step may include "in":SECONDS ("in 1 minute start a 2 minute timer") or "at":"HH:MM", and ${JSON.stringify([...LATER_OPS])} may include "when":"timer_end" ("when the timer ends give each team 20 points").

7. QUESTIONS:
When the teacher asks a question — about students, points, attendance, classes, ${cfg.appName}, ${cfg.assistantName}, or a teaching/lesson question (vocabulary, grammar examples, quiz ideas, facts) — put a clear, helpful reply in "answer" (in ${langName} unless another language was requested), and leave "steps":[] unless they also asked you to perform an action. Never invent student numbers or grades not in the context; if external/current web facts are needed, add "web":true and "search":"short english query" at top level.

${buildHecAppGuide(cfg)}

NOW: ${clipText(body?.today, 10) || "today"} (${clipText(body?.weekday, 12) || ""}) ${clipText(body?.time, 5) || ""}
THE CLASS STUDENTS (match by full name, given name, Vietnamese unaccented name, or nicknames): ${JSON.stringify(ctx.students)}
ALL CLASSES: ${ctx.classes.length ? JSON.stringify(ctx.classes) : "current class only"}
TEAMS: ${ctx.teams.length ? JSON.stringify(ctx.teams) : "none"}
LAST PICKED STUDENT: ${clipText(body?.picked, 8) || "none"}
THE TIMER: ${timer ? JSON.stringify(timer) : "not running"}
${ctx.homework.length ? `HOMEWORK SET: ${JSON.stringify(ctx.homework)}\n` : ""}${ctx.ledger.length ? `RECENT POINTS: ${JSON.stringify(ctx.ledger)}\n` : ""}${screen ? `CURRENT SCREEN: ${screen}\n` : ""}${ctx.mapTxt ? `THIS SCREEN'S PARTS:\n${ctx.mapTxt}\n` : ""}${ctx.catTxt ? `OTHER SCREENS:\n${ctx.catTxt}\n` : ""}${school ? `THE WHOLE SCHOOL: ${school}\n` : ""}${facts ? `FACTS: ${facts}\n` : ""}${before.length ? `RECENT REQUESTS: ${JSON.stringify(before)}\n` : ""}${replyTo ? `THIS IS LIKELY A REPLY TO YOUR PREVIOUS TURN — Teacher asked: "${replyTo.asked}" | You answered: "${replyTo.answered}". Resolve their original request using what they say now unless this is clearly a brand-new topic.\n` : ""}${conv ? `CONVERSATION FOLLOW-UP: ${cfg.assistantName} kept listening after the last reply without "${wake}" being repeated. If the teacher is clearly addressing students/the class rather than ${cfg.assistantName} (e.g. "open your books to page 12", "quiet please", "các em mở sách ra"), return ONLY {"none":true}. If the teacher is thanking or dismissing ${cfg.assistantName} ("thanks ${cfg.assistantName}, that's all", "thank you, that's everything", "cảm ơn ${cfg.assistantName}, thế thôi nhé"), return ONLY {"end":true,"say":"a warm 1-sentence closing as ${cfg.assistantName} in ${langName}, never a question"}.\n` : ""}${leftOut.length ? `OMITTED FOR SPEED: ${leftOut.map((k) => LEFT_LABELS[k]).join("; ")}. ONLY if answering requires that omitted data, reply ONLY {"more":true}.\n` : ""}${missed.length ? `PREVIOUS PASS MISSED STEPS FOR: ${JSON.stringify(missed)} — include valid steps for every requested action possible.\n` : ""}
THE TEACHER SAYS: "${ins}"

Every step MUST carry "ask": 1-based index (or array of indices) into "asks" that the step fulfills. Never claim in "say" or "answer" to have done something that has no step.
Respond with ONLY JSON:
{"asks":["short phrase per action requested"],"steps":[...],"say":"empty when steps cover everything; otherwise one friendly sentence as ${cfg.assistantName} in ${langName} explaining any ambiguity or question","cant":[{"ask":1,"why":"reason in ${langName}"}],"answer":"answer to a question in ${langName}, or omit"}`;
}

export interface NormalizedPlanResult {
  say: string;
  answer?: string;
  steps: any[];
  asks: string[];
  cant: Array<{ ask: number[]; why: string }>;
  lost: string[];
  notFound: Array<{ names: string[]; ask: number[] }>;
  bad: any[];
  end?: boolean;
  none?: boolean;
  more?: boolean;
}

/**
 * Validates and sanitizes raw model JSON output into safe, well-typed client steps.
 */
export function normalizePinkyPlan(
  so: any,
  ctx: NormalizedContext,
  opts: { conv?: boolean; hasLeftOut?: boolean } = {},
): NormalizedPlanResult {
  if (opts.hasLeftOut && so && so.more === true) {
    return { say: "", steps: [], asks: [], cant: [], lost: [], notFound: [], bad: [], more: true };
  }
  if (opts.conv && so && (!Array.isArray(so.steps) || !so.steps.length)) {
    if (so.end === true) {
      return {
        say: clipText(so.say, 300),
        steps: [],
        asks: [],
        cant: [],
        lost: [],
        notFound: [],
        bad: [],
        end: true,
      };
    }
    if (so.none === true) {
      return { say: "", steps: [], asks: [], cant: [], lost: [], notFound: [], bad: [], none: true };
    }
  }

  const refs = new Set(ctx.students.map((s) => s.ref));
  const classRefs = new Set(ctx.classes.map((c) => c.ref));
  const teamLabels = ctx.teams.map((t) => t.label.toLowerCase());

  let dropNames: string[] = [];
  const okRefs = (v: unknown): string[] =>
    (Array.isArray(v) ? v : [])
      .filter((r: unknown) => {
        const c = clipText(r, 8);
        if (refs.has(c)) return true;
        const raw = clipText(r, 40);
        if (raw) dropNames.push(raw);
        return false;
      })
      .map((r: unknown) => clipText(r, 8));

  const cleanGroup = (g: any) => {
    if (!g || typeof g !== "object") return null;
    const out: Record<string, unknown> = {};
    const BY = ["today", "week", "month", "total", "held", "ever"];
    if (Number(g.top) > 0) out.top = clampInt(g.top, 1, 80);
    else if (Number(g.bottom) > 0) out.bottom = clampInt(g.bottom, 1, 80);
    if (out.top || out.bottom) out.by = BY.includes(g.by) ? g.by : "month";
    if (g.here === true) out.here = true;
    else if (g.absent === true) out.absent = true;
    if (clipText(g.level, 12)) out.level = clipText(g.level, 12);
    const ex = okRefs(g.except);
    if (ex.length) out.except = ex;
    const teamMatch = (v: unknown) =>
      (Array.isArray(v) ? v : v ? [v] : [])
        .map((t: unknown) => clipText(t, 40))
        .filter(Boolean);
    const inT = teamMatch(g.inTeam);
    const notT = teamMatch(g.notInTeam);
    if (inT.length) out.inTeam = inT;
    if (notT.length) out.notInTeam = notT;
    return Object.keys(out).length ? out : null;
  };

  const cleanWait = (x: any, allowTimerEnd: boolean) => {
    if (Number(x?.in) > 0) return { in: clampInt(x.in, 1, 86400) };
    if (HM_RE.test(String(x?.at || ""))) return { at: String(x.at).padStart(5, "0") };
    if (allowTimerEnd && x?.when === "timer_end") return { when: "timer_end" };
    return {};
  };

  const rawSteps = (so && Array.isArray(so.steps) ? so.steps : []).slice(0, 20);
  // Track teams created earlier in the same plan so later points steps can target them
  const madeTeams = new Set<string>();
  rawSteps.forEach((s: any) => {
    if (s && s.do === "teams") {
      (Array.isArray(s.names) ? s.names : []).forEach((n: unknown) => {
        const clean = clipText(n, 40).toLowerCase();
        if (clean) madeTeams.add(clean);
      });
      const count = clampInt(s.count || (Array.isArray(s.groups) ? s.groups.length : 4), 1, 20);
      for (let k = 1; k <= count; k++) {
        madeTeams.add(`team ${k}`);
        madeTeams.add(`group ${k}`);
      }
    }
  });

  const cleanOne = (x: any): any => {
    if (!x || typeof x !== "object") return null;
    const op = String(x.do || "").trim();
    const w = cleanWait(x, LATER_OPS.has(op));

    if (op === "points") {
      const hasSet = x.set != null && x.set !== "" && Number.isFinite(Number(x.set));
      const hasPts = Number.isFinite(Number(x.points)) && Math.round(Number(x.points)) !== 0;
      if (!hasSet && !hasPts) return null;

      let to: any = null;
      if (
        typeof x.to === "string" &&
        /^(everyone|everybody|all|all students|students|whole class|the whole class|the class|class|cả lớp|mọi người|tất cả)$/iu.test(
          x.to.trim(),
        )
      ) {
        if (Array.isArray(x.except) || Array.isArray(x.notInTeam)) {
          const g = cleanGroup({ here: true, except: x.except, notInTeam: x.notInTeam });
          if (g) to = { group: g };
        } else {
          to = "class";
        }
      } else if (x.to === "teams" || x.to === "picked") {
        to = x.to;
      } else if (x.to && typeof x.to === "object") {
        if (x.to.team) {
          const tl = clipText(x.to.team, 40);
          const low = tl.toLowerCase();
          if (
            tl &&
            (teamLabels.includes(low) ||
              teamLabels.some((l) => l.endsWith(low)) ||
              madeTeams.has(low) ||
              /^(?:team|group|đội|nhóm)\s*\d+$/iu.test(low))
          ) {
            to = { team: tl };
          }
        } else if (Array.isArray(x.to.students)) {
          const ok = okRefs(x.to.students);
          if (ok.length) to = { students: ok };
        } else if (x.to.group) {
          const g = cleanGroup(x.to.group);
          if (g) to = { group: g };
        }
      }
      if (!to) return null;
      const skill = normalizePinkySkill(x.skill ?? x.reason);
      if (hasSet) {
        return { do: "points", to, set: clampInt(x.set, 0, 100000), skill, ...w };
      }
      const pts = clampInt(x.points, -500, 500);
      if (pts === 0) return null;
      return {
        do: "points",
        to,
        points: pts,
        skill,
        reason: pts < 0 ? null : clipText(x.reason, 48) || null,
        ...w,
      };
    }

    if (op === "undo") {
      return { do: "undo" };
    }

    if (op === "register") {
      const absent = okRefs(x.absent);
      const late = okRefs(x.late);
      const present =
        x.present === "rest" || (x.present == null && !absent.length && !late.length)
          ? "rest"
          : okRefs(x.present);
      if (!absent.length && !late.length && present !== "rest" && !present.length) return null;
      return {
        do: "register",
        absent,
        present,
        ...(late.length ? { late } : {}),
        ...(DAY_RE.test(String(x.date || "")) ? { date: String(x.date) } : {}),
        ...w,
      };
    }

    if (op === "timer" && Number(x.seconds) > 0) {
      return {
        do: "timer",
        seconds: clampInt(x.seconds, 1, 7200),
        start: x.start !== false,
        ...w,
      };
    }

    if (op === "teams") {
      const nm = (Array.isArray(x.names) ? x.names : [])
        .slice(0, 20)
        .map((v: unknown) => clipText(v, 40))
        .filter(Boolean);
      const names = nm.length ? { names: nm } : {};
      if (Array.isArray(x.groups)) {
        const seen = new Set<string>();
        const groups = x.groups
          .slice(0, 20)
          .map((g: unknown) => okRefs(g).filter((r) => !seen.has(r) && !!seen.add(r)))
          .filter((g: string[]) => g.length > 0);
        return groups.length ? { do: "teams", groups, ...names, ...w } : null;
      }
      if (x.only) {
        const from = cleanGroup(x.from);
        return {
          do: "teams",
          only: true,
          count: clampInt(x.count || 1, 1, 20),
          size: clampInt(x.size || 2, 1, 40),
          ...(from ? { from } : {}),
          ...names,
          ...w,
        };
      }
      const size = Number(x.size) > 0 ? clampInt(x.size, 2, 16) : 0;
      const count = !size ? clampInt(x.count || 2, 2, 20) : 0;
      return {
        do: "teams",
        ...(size ? { size } : { count }),
        ...(clipText(x.how, 200) ? { how: clipText(x.how, 200) } : {}),
        ...names,
        ...w,
      };
    }

    if (op === "pick") return { do: "pick", ...w };
    if (op === "dice") return { do: "dice", count: Number(x.count) === 2 ? 2 : 1, ...w };
    if (op === "number" && Number(x.max) >= 2) return { do: "number", max: clampInt(x.max, 2, 99999), ...w };
    if (op === "music" && ["calm", "energetic", "space", "off"].includes(x.mood)) {
      return { do: "music", mood: x.mood, ...w };
    }
    if (op === "chime") return { do: "chime", ...w };
    if (op === "noise") return { do: "noise", on: x.on !== false, ...w };
    if (op === "leaderboard") {
      const period = ["today", "week", "month"].includes(x.period) ? x.period : "month";
      return { do: "leaderboard", period, ...w };
    }
    if (op === "screen" && ["timer", "teams", "pick", "dice", "number", "board"].includes(x.tool)) {
      return { do: "screen", tool: x.tool, ...w };
    }
    if (op === "close") return { do: "close", ...w };

    if (op === "open") {
      const tab = clipText(x.tab, 32).toLowerCase();
      const aliasMap: Record<string, PinkyScreenId> = {
        award: "classes",
        register: "attendance",
        homework: "assignments",
        board: "leaderboards",
        reports: "lesson-reports",
        games: "arcade",
      };
      const resolved = (PINKY_SCREENS as readonly string[]).includes(tab)
        ? (tab as PinkyScreenId)
        : aliasMap[tab] ?? null;
      if (!resolved) return null;
      const cls = clipText(x.class, 8);
      return {
        do: "open",
        tab: resolved,
        ...(classRefs.has(cls) ? { class: cls } : {}),
        ...w,
      };
    }

    if (op === "homework" && clipText(x.title, 140)) {
      const target =
        x.for && Array.isArray(x.for.students) ? { students: okRefs(x.for.students) } : "class";
      if (target !== "class" && !target.students.length) return null;
      return {
        do: "homework",
        title: clipText(x.title, 140),
        details: clipText(x.details, 1200) || null,
        due: DAY_RE.test(String(x.due || "")) ? String(x.due) : null,
        for: target,
        ...w,
      };
    }

    if (op === "remind" && clipText(x.text, 200)) {
      const out: Record<string, unknown> = { do: "remind", text: clipText(x.text, 200) };
      if (Number(x.in) > 0) out.in = clampInt(x.in, 1, 60 * 86400);
      else if (HM_RE.test(String(x.at || ""))) out.at = String(x.at).padStart(5, "0");
      else return null;
      return out;
    }

    if ((op === "press" || op === "scroll") && ctx.mapIds.has(clipText(x.id, 6))) {
      return { do: op, id: clipText(x.id, 6), ...w };
    }
    if (op === "fill" && ctx.mapIds.has(clipText(x.id, 6)) && clipText(x.text, 500)) {
      return { do: "fill", id: clipText(x.id, 6), text: clipText(x.text, 500), ...w };
    }
    if (op === "press" || op === "scroll" || op === "fill") {
      const onScreen = clipText(x.on, 40);
      const partName = clipText(x.part, 80);
      if (ctx.catNames.get(onScreen)?.has(partName)) {
        if (op === "fill" && !clipText(x.text, 500)) return null;
        return {
          do: op,
          part: partName,
          on: onScreen,
          ...(op === "fill" ? { text: clipText(x.text, 500) } : {}),
          ...w,
        };
      }
    }

    return null;
  };

  const askIndicesOf = (x: any, n: number): number[] =>
    Array.from(
      new Set<number>(
        (Array.isArray(x?.ask) ? x.ask : [x?.ask])
          .map((v: unknown) => Math.round(Number(v)))
          .filter((v: number) => v >= 1 && v <= n)
          .map((v: number) => v - 1),
      ),
    );

  const nfPerStep: string[][] = [];
  const mapped = rawSteps.map((x: any, idx: number) => {
    dropNames = [];
    const cleaned = cleanOne(x);
    const dropped = [...new Set(dropNames)].slice(0, 6);
    if (cleaned && dropped.length) cleaned.dropped = dropped;
    nfPerStep[idx] = !cleaned && dropped.length ? dropped : [];
    return cleaned;
  });

  const asks = (so && Array.isArray(so.asks) ? so.asks : [])
    .slice(0, 12)
    .map((a: unknown) => clipText(a, 80))
    .filter(Boolean);
  const nAsks = asks.length;
  const tags = rawSteps.map((x: any) => askIndicesOf(x, nAsks));
  const keptIdx = mapped.map((x: any, i: number) => (x ? i : -1)).filter((i: number) => i >= 0);
  const sure = !nAsks ? false : keptIdx.length ? keptIdx.some((i: number) => tags[i].length > 0) : true;

  if (sure) {
    const covered = new Set(keptIdx.flatMap((i: number) => tags[i]));
    keptIdx.forEach((i: number) => {
      if (!tags[i].length) {
        const nextOpen = asks.findIndex((_a: string, j: number) => !covered.has(j));
        if (nextOpen >= 0) {
          tags[i] = [nextOpen];
          covered.add(nextOpen);
        }
      }
    });
    keptIdx.forEach((i: number) => {
      if (tags[i].length) mapped[i]._ask = tags[i];
    });
  }

  const bad = rawSteps.filter(
    (x: any, i: number) =>
      !mapped[i] &&
      !nfPerStep[i].length &&
      x &&
      typeof x === "object" &&
      !["none", "say", "answer", "reply", "ask"].includes(String(x.do)),
  );

  const notFound = rawSteps
    .map((_x: any, i: number) =>
      nfPerStep[i].length ? { names: nfPerStep[i], ask: sure ? tags[i] : [] } : null,
    )
    .filter(Boolean)
    .slice(0, 6) as Array<{ names: string[]; ask: number[] }>;

  const steps = mapped.filter(Boolean);
  const cant = sure
    ? (so && Array.isArray(so.cant) ? so.cant : [])
        .slice(0, 6)
        .map((c: any) => ({ ask: askIndicesOf(c, nAsks), why: clipText(c?.why, 200) }))
        .filter(
          (c: { ask: number[]; why: string }) =>
            c.ask.length > 0 &&
            !!c.why &&
            !steps.some((st: any) => Array.isArray(st._ask) && st._ask.some((i: number) => c.ask.includes(i))),
        )
    : [];

  const lost = bad.map((x: any) => clipText(x?.do, 24) || "step").slice(0, 5);

  return {
    say: clipText(so?.say, 320),
    ...(clipText(so?.answer, 2400) ? { answer: clipText(so.answer, 2400) } : {}),
    steps,
    asks: sure ? asks : [],
    cant,
    lost,
    notFound,
    bad,
  };
}
