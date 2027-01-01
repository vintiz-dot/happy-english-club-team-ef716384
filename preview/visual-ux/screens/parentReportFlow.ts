// Rebuilt parent lesson report flow (/r/<token>) preview screens (21 Dec 2026).
//   parent-zalo-connect   &result=ok|expired|full   the page the Zalo bot's one-time link opens
//   parent-report-link
//     &flow=new|no-notif|ready   default new (not logged in yet)
//     &ua=ios-safari|zalo-ios|android   emulates browser UA so translated iPhone animation & Zalo handoff can be verified
//     &zalo=on|off               default on (Zalo Bot alternative available)
import { hanoiDay, param } from "../helpers";
import { FAMILY_CHILD_ID, SECOND_CHILD_ID, familyShell } from "./family";
import type { ScreenDef } from "./types";

const TOKEN = "11111111111111111111111111111111";
const HW_CURRENT = "10000000-0000-4000-8000-000000000001";
const HW_QUIZ = "10000000-0000-4000-8000-000000000002";
const HW_PREV = "10000000-0000-4000-8000-000000000003";
const PHOTO_1 = "20000000-0000-4000-8000-000000000001";
const PHOTO_2 = "20000000-0000-4000-8000-000000000002";
const WORK_1 = "30000000-0000-4000-8000-000000000001";

// The page reads what the tap kept before it asks the database, so it is put there at once, not in build().
if (param("screen") === "parent-zalo-connect") {
  try {
    if (param("result") === "expired") localStorage.removeItem("hec.zaloAsk");
    else localStorage.setItem("hec.zaloAsk", "fedcba9876543210fedcba9876543210");
  } catch { /* no storage */ }
}

function maybeSpoofDevice() {
  if (typeof navigator === "undefined") return;
  const ua = param("ua");
  if (!ua) return;
  const map: Record<string, { ua: string; touch: number; lang?: string }> = {
    "ios-safari": {
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
      touch: 5,
      lang: "vi-VN",
    },
    "zalo-ios": {
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo/24.10.01",
      touch: 5,
      lang: "vi-VN",
    },
    android: {
      ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      touch: 5,
      lang: "vi-VN",
    },
  };
  const cfg = map[ua];
  if (!cfg) return;
  try {
    Object.defineProperty(navigator, "userAgent", { value: cfg.ua, configurable: true });
    Object.defineProperty(navigator, "maxTouchPoints", { value: cfg.touch, configurable: true });
    if (cfg.lang) Object.defineProperty(navigator, "language", { value: cfg.lang, configurable: true });
  } catch { /* ignore in strict envs */ }
}

const REPORTS = [
  {
    report_id: "rep-flow-1",
    session_id: "ses-flow-1",
    session_date: hanoiDay(-1),
    start_time: "17:30:00",
    class_name: "Movers Comets (Tue/Thu)",
    review_homework_id: HW_QUIZ,
    photos: [
      { id: PHOTO_1, caption: "Speaking pair work at the board", caption_vi: "Luyện nói theo cặp trên bảng" },
      { id: PHOTO_2, caption: "Group storytelling poster", caption_vi: "Poster kể chuyện nhóm" },
    ],
    class_part: {
      lesson: {
        title: "Weather & Weekend Plans",
        title_vi: "Thời tiết & Kế hoạch cuối tuần",
        summary: "Students practiced describing weather conditions and talking about weekend plans with 'going to'.",
        summary_vi: "Cả lớp luyện miêu tả thời tiết và nói về kế hoạch cuối tuần với mẫu câu 'going to'.",
      },
      objectives: [
        { text: "Describe the weather in full sentences", text_vi: "Miêu tả thời tiết bằng câu đầy đủ", met: "yes" },
        { text: "Use 'going to' for weekend plans", text_vi: "Dùng 'going to' nói kế hoạch cuối tuần", met: "partly" },
      ],
      taught: [
        { topic: "Oxford Discover 2 · Unit 8", detail: "Weather adjectives and future plans", detail_vi: "Tính từ thời tiết và kế hoạch tương lai" },
      ],
      words: [
        { en: "sunny", vi: "nắng", example: "It is sunny today." },
        { en: "cloudy", vi: "nhiều mây", example: "The sky is cloudy." },
        { en: "umbrella", vi: "cái ô", example: "Take your umbrella." },
        { en: "picnic", vi: "dã ngoại", example: "We are going to have a picnic." },
      ],
      structures: [
        { pattern: "What's the weather like? — It's ...", example: "What's the weather like today? — It's warm and sunny." },
        { pattern: "I'm going to + verb", example: "I'm going to ride my bike on Sunday." },
      ],
      activities: [
        { name: "Weather reporter role-play", description: "Pairs presented a 30-second forecast.", description_vi: "Các cặp đóng vai phóng viên dự báo thời tiết trong 30 giây." },
      ],
      class_focus: [
        { en: "Pronouncing final /s/ and /z/ endings clearly", vi: "Phát âm rõ âm cuối /s/ và /z/" },
      ],
      parents: {
        tips: [
          { en: "Look outside together in the morning and ask: What's the weather like?", vi: "Buổi sáng cùng nhìn ra cửa sổ và hỏi con: What's the weather like?" },
        ],
        ask_your_child: [
          { en: "What are you going to do this Sunday?", vi: "Con dự định làm gì vào Chủ nhật này?" },
        ],
        next_lesson: {
          en: "Unit 8 Reading & Mini Quiz on Thursday",
          vi: "Bài đọc Unit 8 & Kiểm tra ngắn vào Thứ Năm",
        },
      },
      homework: [
        { homework_id: HW_CURRENT, title: "Workbook p.42 & 30s Weather Voice Recording", due_date: hanoiDay(2) },
      ],
    },
    part: {
      highlight: "Khôi volunteered first for the weather forecast and spoke clearly in full sentences.",
      highlight_vi: "Khôi xung phong đầu tiên trong phần dự báo thời tiết và nói rõ ràng thành câu đầy đủ.",
      focus_next: "Watch the final /s/ sound in 'clouds' and 'plans'.",
      focus_next_vi: "Chú ý âm cuối /s/ trong các từ 'clouds' và 'plans'.",
      attendance: "Present",
      points: 8,
      work_ids: [WORK_1],
      teacher_comment: "Great confidence today! Khôi also helped a younger classmate spell 'umbrella'.",
      teacher_comment_vi: "Hôm nay con rất tự tin! Khôi còn giúp bạn cùng nhóm đánh vần từ 'umbrella'.",
    },
  },
  {
    report_id: "rep-flow-2",
    session_id: "ses-flow-2",
    session_date: hanoiDay(-4),
    start_time: "17:30:00",
    class_name: "Movers Comets (Tue/Thu)",
    review_homework_id: null,
    photos: [],
    class_part: {
      lesson: {
        title: "Telling the Time & Daily Routines",
        title_vi: "Nói giờ & Thói quen hằng ngày",
        summary: "Practiced half past, quarter past, and daily routine verbs.",
        summary_vi: "Luyện cách nói giờ rưỡi, giờ hơn và động từ thói quen hằng ngày.",
      },
      objectives: [{ text: "Read clock times aloud", text_vi: "Đọc giờ trên đồng hồ", met: "yes" }],
      taught: [],
      words: [{ en: "quarter past", vi: "hơn 15 phút" }, { en: "half past", vi: "rưỡi" }],
      structures: [{ pattern: "I wake up at ...", example: "I wake up at half past six." }],
      activities: [],
      class_focus: [],
      parents: { tips: [{ en: "Ask your child the time before dinner.", vi: "Hỏi con mấy giờ trước bữa tối." }], ask_your_child: [], next_lesson: null },
      homework: [{ homework_id: HW_PREV, title: "Daily Routine Clock Worksheet", due_date: hanoiDay(-2) }],
    },
    part: {
      highlight: "Read every clock time accurately during the relay game.",
      highlight_vi: "Đọc đúng mọi mốc giờ trong trò chơi tiếp sức.",
      focus_next: null,
      focus_next_vi: null,
      attendance: "Present",
      points: 6,
      work_ids: [],
      teacher_comment: null,
      teacher_comment_vi: null,
    },
  },
];

const HOMEWORK_STATE = {
  last_homework_score: {
    homework_id: HW_PREV,
    title: "Daily Routine Clock Worksheet",
    grade: "9.5/10",
    graded_at: `${hanoiDay(-2)}T10:30:00Z`,
    due_date: hanoiDay(-2),
  },
  homework_statuses: {
    [HW_CURRENT]: {
      status: "pending",
      grade: null,
      submitted_at: null,
      graded_at: null,
      due_date: hanoiDay(2),
      title: "Workbook p.42 & 30s Weather Voice Recording",
    },
    [HW_QUIZ]: {
      status: "pending",
      grade: null,
      submitted_at: null,
      graded_at: null,
      due_date: hanoiDay(2),
      title: "Review quiz: Weather & Weekend Plans",
    },
    [HW_PREV]: {
      status: "graded",
      grade: "9.5/10",
      submitted_at: `${hanoiDay(-3)}T13:15:00Z`,
      graded_at: `${hanoiDay(-2)}T10:30:00Z`,
      due_date: hanoiDay(-2),
      title: "Daily Routine Clock Worksheet",
    },
  },
};

const RAW_BOARD_ROWS = [
  { student_id: "kid-famous", name: "Nguyễn Gia Bảo", avatar_url: null, rank: 1, total: 1121, points: 1121, categories: { homework: 420, video: 120, class: 350, streak: 100, reading: 81, vocabulary: 50 }, is_self: false, level: null },
  { student_id: "kid-cherry", name: "Trần Minh Anh", avatar_url: null, rank: 2, total: 840, points: 840, categories: { homework: 300, video: 100, class: 280, streak: 50, reading: 60, vocabulary: 50 }, is_self: false, level: null },
  { student_id: "kid-robot", name: "Phạm Đức Anh", avatar_url: null, rank: 3, total: 511, points: 511, categories: { homework: 180, video: 60, class: 171, streak: 50, reading: 30, vocabulary: 20 }, is_self: false, level: null },
  { student_id: FAMILY_CHILD_ID, name: "Lê Minh Khôi", avatar_url: null, rank: 4, total: 445, points: 445, categories: { homework: 160, video: 55, class: 145, streak: 50, reading: 20, vocabulary: 15 }, is_self: true, level: { level: 23, from: 400, next: 600, progress: 22, to_next: 155 } },
  { student_id: "kid-sunny", name: "Đỗ Khánh Linh", avatar_url: null, rank: 5, total: 390, points: 390, categories: { homework: 140, video: 40, class: 130, streak: 50, reading: 20, vocabulary: 10 }, is_self: false, level: null },
  { student_id: "kid-leo", name: "Vũ Hoàng Nam", avatar_url: null, rank: 6, total: 310, points: 310, categories: { homework: 110, video: 30, class: 110, streak: 50, reading: 10, vocabulary: 0 }, is_self: false, level: null },
];

function makeLinkLeaderboard(category?: string | null) {
  const cat = category ?? null;
  const rows = RAW_BOARD_ROWS.map((r) => {
    const pts = cat ? (r.categories as Record<string, number>)[cat] ?? 0 : r.total;
    return { ...r, points: pts };
  }).sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, rank: r.points > 0 ? i + 1 : null }));
  return {
    currentStudentId: FAMILY_CHILD_ID,
    board: {
      class_id: "cls-f2",
      category: cat,
      period: { kind: "month", from: "2026-12-01", to: "2026-12-31", label: "December 2026", term_id: null, basis: "total" },
      rows,
      champions: [],
      climber: null,
      streak: null,
    },
  };
}

export const PARENT_REPORT_FLOW_SCREENS: Record<string, ScreenDef> = {
  // The one-time link the Zalo bot answers with: &result=ok|expired|full (default ok). "expired" holds no tap.
  "parent-zalo-connect": {
    role: "none",
    path: "/z/0123456789abcdef0123456789abcdef",
    name: "",
    build: () => {
      const result = param("result") ?? "ok";
      return {
        tables: {},
        rpcs: {
          parent_zalo_finish: () => result === "ok" ? { ok: true, who: "Mẹ Khôi", names: ["Lê Minh Khôi", "Lê Minh An"] } : { ok: false, why: result },
        },
      };
    },
  },
  "parent-report-link": {
    role: "none",
    path: `/r/${TOKEN}`,
    name: "",
    build: () => {
      maybeSpoofDevice();
      const flow = param("flow") ?? "new";
      const zaloOn = param("zalo") !== "off";
      const hasAppLogin = flow === "no-notif" || flow === "ready";
      const alertsOn = flow === "ready";
      const zaloConnected = flow === "ready" ? 1 : 0;

      return {
        tables: {
          ...familyShell(),
          user_roles: [{ user_id: "user-preview-1", role: "family" }],
          profiles: [],
          teachers: [],
          notifications: [],
          classes: [
            { id: "cls-f2", name: "Movers Comets (Tue/Thu)" },
            { id: "cls-f1", name: "Starters Stars (Mon/Wed)" },
          ],
          enrollments: [
            { id: "enr-1", student_id: FAMILY_CHILD_ID, class_id: "cls-f2", start_date: hanoiDay(-200), end_date: null, classes: { id: "cls-f2", name: "Movers Comets (Tue/Thu)", economy_mode: false, points_to_cash_rate: null } },
          ],
          class_monitors: [],
          school_terms: [],
          student_login_streaks: [],
          daily_login_rewards: [],
        },
        keep: ["families", "students", "user_roles", "profiles", "teachers", "notifications", "classes", "enrollments", "class_monitors", "school_terms", "student_login_streaks", "daily_login_rewards"],
        rpcs: {
          parent_link_summary: () => ({
            name: "Lê Minh Khôi",
            classes: ["Movers Comets (Tue/Thu)"],
            lessons: 12,
            month_lessons: 6,
            month_points: 42,
            first_lesson: hanoiDay(-120),
            has_account: hasAppLogin,
            signup: "pin",
          }),
          parent_link_classes: () => [
            { id: "cls-f2", name: "Movers Comets (Tue/Thu)", leaderboard_style: "podium", monitor_student_id: "kid-famous" },
          ],
          parent_link_leaderboard: (args: any) => makeLinkLeaderboard(args?.p_category),
          parent_link_report_state: () => ({
            has_app_login: hasAppLogin,
            this_device_known: hasAppLogin,
            push_phones: alertsOn ? 1 : 0,
            zalo_connected: zaloConnected,
            ...HOMEWORK_STATE,
          }),
          parent_link_seen: () => ({ alerts_on: alertsOn }),
          parent_link_zalo: () => ({
            on: zaloOn,
            connected: zaloConnected,
            code: "48291053",
            bot_name: "HEC Thông báo",
            bot_link: "https://zalo.me/0975679889",
          }),
          parent_zalo_ask: () => true,
          parent_link_me: () => ({ student_id: FAMILY_CHILD_ID, name: "Lê Minh Khôi" }),
          lesson_reports_by_parent_link: (args: any) => (args?.p_before ? [] : REPORTS),
          lesson_report_clips_by_link: () => [],
          get_lesson_reports_for_student: (args: any) =>
            args?.p_before ? [] : args?.p_student === SECOND_CHILD_ID ? [] : REPORTS,
          lesson_report_clips: () => [],
          speaking_journey_for_student: () => [],
          get_video_homework_for_student: () => [],
          get_lesson_review_quiz: () => null,
          get_student_report_homework_state: () => ({
            has_app_login: true,
            this_device_known: true,
            push_phones: alertsOn ? 1 : 0,
            zalo_connected: zaloConnected,
            ...HOMEWORK_STATE,
          }),
        },
        functions: {
          "class-leaderboard": (body: any) => ({ data: makeLinkLeaderboard(body?.category), error: null }),
          "parent-link-signup": (body: any) => {
            if (!body?.new_pin && !body?.pin) {
              return { httpError: [403, { ok: false, why: "set_pin" }] };
            }
            return {
              data: { ok: true, token_hash: "preview-otp-token", student_id: FAMILY_CHILD_ID },
              error: null,
            };
          },
        },
        homeworkRpc: {
          homeworks: [
            {
              id: HW_CURRENT,
              title: "Workbook p.42 & 30s Weather Voice Recording",
              due_date: hanoiDay(2),
              body: "Complete Workbook page 42 and record a 30-second weather report.",
              class_id: "cls-f2",
              classes: { name: "Movers Comets (Tue/Thu)" },
              homework_files: [],
            },
            {
              id: HW_QUIZ,
              title: "Review quiz: Weather & Weekend Plans",
              due_date: hanoiDay(2),
              body: "Ten quick questions on today's weather vocabulary.",
              class_id: "cls-f2",
              classes: { name: "Movers Comets (Tue/Thu)" },
              homework_files: [],
            },
            {
              id: HW_PREV,
              title: "Daily Routine Clock Worksheet",
              due_date: hanoiDay(-2),
              body: "Match each clock face to the right time.",
              class_id: "cls-f2",
              classes: { name: "Movers Comets (Tue/Thu)" },
              homework_files: [],
            },
          ],
          submissions: [
            {
              id: "sub-prev-1",
              homework_id: HW_PREV,
              student_id: FAMILY_CHILD_ID,
              status: "graded",
              grade: "9.5/10",
              submitted_at: `${hanoiDay(-3)}T13:15:00Z`,
              graded_at: `${hanoiDay(-2)}T10:30:00Z`,
            },
          ],
        },
      };
    },
  },
};
