/**
 * chat/school-tools.ts - the rest of the school, for the assistant to read.
 *
 * Owner, 5 Dec 2026: the assistant could read 18 of the roughly 130 tables
 * the school uses, so teachers and children kept being told "I don't have
 * access to that". These tools add homework, skill scores, the class board,
 * lesson and progress reports, lesson plans, speaking time, tuition terms and
 * payments, and the two figures only a calculator may give: a month's tuition
 * (calculate-tuition-bulk) and pay (calculate-payroll).
 *
 * The rules are the ones index.ts already keeps:
 *   - every table is read through the caller's own client, so RLS decides;
 *   - studentFor / classFor hold each role to its own children and classes;
 *   - nothing is written. The database functions called here are STABLE
 *     (READ_RPCS; Postgres refuses a write inside one) and were written for
 *     families, so a parent gets exactly what the family pages show;
 *   - money is never worked out here. A month's bill and a month's pay come
 *     from the school's own calculators, called AS the person asking, so the
 *     assistant and the screens cannot disagree. calculate-payroll refreshes
 *     its own saved summary when asked, exactly as opening the Payroll page
 *     does; calculate-tuition-bulk never saves.
 */
import { asMonth, monthBounds, shiftDate, weekdayOf, type SchoolDay } from "../_lib/chat-context.ts";

/** The database functions the assistant may call: all STABLE, all read-only. */
export const READ_RPCS = [
  "ai_action_preview",
  "get_lesson_reports_for_student",
  "get_my_published_reports",
  // The money check's preview (D4): admin only, STABLE. chat/change-tools.ts.
  "money_change_preview",
] as const;
export type ReadRpc = (typeof READ_RPCS)[number];

/** The edge functions the assistant may ask, as the caller. */
export const CALLABLE_FUNCTIONS = ["class-leaderboard", "calculate-payroll", "calculate-tuition-bulk"] as const;
export type CallableFunction = (typeof CALLABLE_FUNCTIONS)[number];

export interface FunctionAnswer {
  ok: boolean;
  status: number;
  data: any;
}

/** What index.ts's ToolContext offers these tools (a structural subset). */
export interface SchoolContext {
  role: "admin" | "teacher" | "family" | "student";
  today: SchoolDay;
  staff: { kind: "teacher" | "teaching_assistant"; id: string; name: string } | null;
  ownStudentIds: string[];
  staffClasses: () => Promise<{ id: string; name: string }[]>;
  callFunction: (name: CallableFunction, body: unknown) => Promise<FunctionAnswer>;
}

export interface SchoolTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  roles: string[];
  run: (userDb: any, args: any, ctx: any) => Promise<unknown>;
}

/** The helpers index.ts already has, handed in so there is one copy of each rule. */
export interface Kit {
  Refusal: new (message: string) => Error;
  studentFor: (args: any, ctx: any) => Promise<string>;
  classFor: (args: any, ctx: any) => Promise<string>;
  one: (v: any) => any;
  vnd: (v: unknown) => number;
  chunk: <T>(items: T[], size: number) => T[][];
  clampLimit: (n: unknown, max: number, dflt: number) => number;
  stillEnrolled: (today: SchoolDay) => string;
}

const cut = (s: unknown, max: number) => {
  const text = String(s ?? "").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
};
const day = (ts: unknown) => (typeof ts === "string" ? ts.slice(0, 10) : null);

/** Curriculum keys of curriculum_lessons, from the label on the class. */
export function curriculumKey(label: unknown): { curriculum: string; level: number | null } | null {
  const text = String(label ?? "").toLowerCase();
  const level = /level\s*(\d+)/.exec(text);
  const lv = level ? Number(level[1]) : null;
  if (text.includes("reach higher")) return { curriculum: "reach-higher", level: lv };
  if (text.includes("oxford discover")) return { curriculum: "oxford-discover-2e", level: lv };
  return null;
}

export function schoolTools(k: Kit): SchoolTool[] {
  const { Refusal, studentFor, classFor, one, vnd, chunk, clampLimit, stillEnrolled } = k;

  /** The students a question is about: the one named, or a family's / student's own. */
  const studentsAsked = async (args: any, ctx: SchoolContext): Promise<string[]> => {
    if (args?.student_id) return [await studentFor(args, ctx)];
    if (ctx.role === "family" || ctx.role === "student") return ctx.ownStudentIds;
    throw new Refusal("Pass the student's student_id (look it up with find_students).");
  };

  type ClassOfStudent = { student_id: string; class_id: string; class_name: string };
  const currentClasses = async (userDb: any, studentIds: string[], ctx: SchoolContext): Promise<ClassOfStudent[]> => {
    if (!studentIds.length) return [];
    const { data, error } = await userDb
      .from("enrollments")
      .select("student_id, class_id, classes(name)")
      .in("student_id", studentIds)
      .or(stillEnrolled(ctx.today))
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map(
      (e: any): ClassOfStudent => ({
        student_id: String(e.student_id),
        class_id: String(e.class_id),
        class_name: String(one(e.classes)?.name ?? "Class"),
      }),
    );
  };

  const namesOf = async (userDb: any, ids: string[]) => {
    const names = new Map<string, string>();
    for (const part of chunk([...new Set(ids)], 200)) {
      const { data, error } = await userDb.from("students").select("id, full_name").in("id", part).limit(1000);
      if (error) throw new Error(error.message);
      for (const s of data ?? []) names.set(s.id, s.full_name);
    }
    return names;
  };

  return [
    {
      name: "get_homework",
      description:
        "Homework set for a class (class_id) or for one student (student_id): title, what to do, due " +
        "date, and for a student whether it was handed in, the grade and the teacher's feedback. " +
        "Parents and students may leave both out to get their own. Use for 'what is the homework?', " +
        "'has X handed it in?', 'what did the teacher say about my homework?'.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          class_id: { type: "string" },
          limit: { type: "number", description: "max homeworks, default 8" },
        },
        required: [],
      },
      roles: ["family", "student", "teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const limit = clampLimit(args.limit, 20, 8);
        const forClass = Boolean(args.class_id) && !args.student_id;
        if (forClass && (ctx.role === "family" || ctx.role === "student")) {
          throw new Refusal("Ask about the student's own homework instead of a whole class.");
        }

        let classIds: string[];
        let studentIds: string[] = [];
        // Which of the students asked about is in which class: a sibling in
        // another class was not set this homework.
        const inClass = new Set<string>();
        if (forClass) {
          classIds = [await classFor(args, ctx)];
        } else {
          studentIds = await studentsAsked(args, ctx);
          if (!studentIds.length) return { homework: [], note: "No students are linked to this account yet." };
          const theirs = await currentClasses(userDb, studentIds, ctx);
          for (const c of theirs) inClass.add(`${c.student_id}|${c.class_id}`);
          classIds = [...new Set(theirs.map((c) => c.class_id))];
        }
        if (!classIds.length) return { homework: [], note: "No current class was found." };

        const { data: hws, error } = await userDb
          .from("homeworks")
          .select("id, class_id, title, body, due_date, created_at, submission_type, student_ids, classes(name)")
          .in("class_id", classIds)
          .order("created_at", { ascending: false })
          .limit(60);
        if (error) throw new Error(error.message);
        // homework_is_for: a homework naming children is only theirs.
        const isFor = (hw: any, sid: string) =>
          inClass.has(`${sid}|${hw.class_id}`) && (!Array.isArray(hw.student_ids) || hw.student_ids.includes(sid));
        const shown = (hws ?? [])
          .filter((hw: any) => forClass || studentIds.some((sid) => isFor(hw, sid)))
          .slice(0, limit);
        if (!shown.length) return { homework: [], note: "No homework has been set." };

        let q = userDb
          .from("homework_submissions")
          .select("homework_id, student_id, status, grade, graded_at, submitted_at, teacher_feedback")
          .in(
            "homework_id",
            shown.map((h: any) => h.id),
          )
          .limit(1000);
        if (!forClass) q = q.in("student_id", studentIds);
        const { data: subs, error: e2 } = await q;
        if (e2) throw new Error(e2.message);
        const names = forClass ? new Map<string, string>() : await namesOf(userDb, studentIds);

        return {
          today: ctx.today.date,
          homework: shown.map((hw: any) => {
            const mine = (subs ?? []).filter((s: any) => s.homework_id === hw.id);
            const base = {
              title: hw.title,
              class: one(hw.classes)?.name ?? null,
              set_on: day(hw.created_at),
              due_date: hw.due_date ?? null,
              kind: hw.submission_type === "video" ? "video" : "written",
              what_to_do: cut(hw.body, 700) || null,
              ...(Array.isArray(hw.student_ids) ? { set_for: `${hw.student_ids.length} named children` } : {}),
            };
            if (forClass) {
              return {
                ...base,
                handed_in: mine.length,
                graded: mine.filter((s: any) => s.grade != null || s.status === "graded").length,
              };
            }
            return {
              ...base,
              students: studentIds
                .filter((sid) => isFor(hw, sid))
                .map((sid) => {
                  const s = mine.find((x: any) => x.student_id === sid);
                  return {
                    student: names.get(sid) ?? null,
                    handed_in: Boolean(s),
                    ...(s
                      ? {
                          handed_in_on: day(s.submitted_at),
                          grade: s.grade ?? null,
                          teacher_feedback: cut(s.teacher_feedback, 600) || null,
                        }
                      : {}),
                  };
                }),
            };
          }),
        };
      },
    },
    {
      name: "get_skill_scores",
      description:
        "A student's skill scores given by teachers in class (speaking, listening, reading, writing, " +
        "focus, teamwork; each 0-100) over the last N days: the average and latest per skill, and the " +
        "teacher's recent comments. Parents and students may leave student_id out for their own.",
      parameters: {
        type: "object",
        properties: { student_id: { type: "string" }, days: { type: "number", description: "default 90, up to 365" } },
        required: [],
      },
      roles: ["family", "student", "teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const ids = await studentsAsked(args, ctx);
        if (!ids.length) return { students: [], note: "No students are linked to this account yet." };
        const days = clampLimit(args.days, 365, 90);
        const { data, error } = await userDb
          .from("skill_assessments")
          .select("student_id, skill, score, date, teacher_comment, classes(name)")
          .in("student_id", ids)
          .gte("date", shiftDate(ctx.today.date, -days))
          .order("date", { ascending: false })
          .limit(1000);
        if (error) throw new Error(error.message);
        const names = await namesOf(userDb, ids);
        return {
          days_covered: days,
          scale: "0-100, given by the teacher in the lesson",
          students: ids.map((sid) => {
            const rows = (data ?? []).filter((r: any) => r.student_id === sid);
            const skills = [...new Set(rows.map((r: any) => String(r.skill)))].sort();
            return {
              student: names.get(sid) ?? null,
              scores_recorded: rows.length,
              by_skill: skills.map((skill) => {
                const own = rows.filter((r: any) => r.skill === skill);
                return {
                  skill,
                  times_scored: own.length,
                  average: Math.round(own.reduce((t: number, r: any) => t + Number(r.score || 0), 0) / own.length),
                  latest: { date: own[0].date, score: own[0].score },
                };
              }),
              recent_comments: rows
                .filter((r: any) => String(r.teacher_comment ?? "").trim())
                .slice(0, 8)
                .map((r: any) => ({
                  date: r.date,
                  skill: r.skill,
                  class: one(r.classes)?.name ?? null,
                  comment: cut(r.teacher_comment, 300),
                })),
            };
          }),
        };
      },
    },
    {
      name: "get_class_leaderboard",
      description:
        "The class points board, as the app shows it: each child's rank and points for this week, " +
        "month (default), term or all time. Staff pass a class_id; a parent or student gets their own " +
        "class (pass class_id only when they are in more than one). Use for 'who is top of my class?', " +
        "'how many points do I have this month?' and 'where am I on the board?'.",
      parameters: {
        type: "object",
        properties: {
          class_id: { type: "string" },
          period: { type: "string", enum: ["week", "month", "term", "all"] },
          month: { type: "string", description: "YYYY-MM, for an earlier month" },
        },
        required: [],
      },
      roles: ["family", "student", "teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        let classId: string;
        let className: string | null = null;
        if (ctx.role === "family" || ctx.role === "student") {
          const mine = await currentClasses(userDb, ctx.ownStudentIds, ctx);
          const wanted = String(args.class_id ?? "").toLowerCase();
          const options = [...new Map(mine.map((c) => [c.class_id, c.class_name])).entries()];
          const pick = wanted ? options.find(([id]) => id === wanted) : options.length === 1 ? options[0] : null;
          if (!pick) {
            if (!options.length) return { note: "No current class was found for this account." };
            if (wanted) throw new Refusal("That class is not one of this account's own classes.");
            return {
              note: "They are in more than one class: ask which board they mean, then pass its class_id.",
              classes: options.map(([id, name]) => ({ class_id: id, name })),
            };
          }
          [classId, className] = pick;
        } else {
          classId = await classFor(args, ctx);
        }

        const period = ["week", "month", "term", "all"].includes(args.period) ? args.period : "month";
        const month = asMonth(args.month);
        const res = await ctx.callFunction("class-leaderboard", {
          classId,
          period,
          ...(month ? { anchor: `${month}-01` } : {}),
        });
        if (!res.ok) {
          const code = String(res.data?.error ?? "");
          if (res.status === 403) throw new Refusal(code === "before_joined" ? "That period is before they joined the class." : "This account cannot see that class's board.");
          if (code === "no_term") return { note: "No school term covers that date, so there is no term board for it." };
          throw new Error(`class board unavailable (${res.status}${code ? `: ${code}` : ""})`);
        }
        const rows: any[] = Array.isArray(res.data?.leaderboard) ? res.data.leaderboard : [];
        return {
          class: className,
          period,
          ...(month ? { month } : {}),
          period_label: res.data?.board?.period?.label ?? null,
          from: res.data?.board?.period?.from ?? null,
          to: res.data?.board?.period?.to ?? null,
          children: rows.length,
          board: rows.map((r, i) => ({
            rank: r.rank ?? i + 1,
            name: r.student_name,
            points: Number(r.total_points ?? 0),
            ...(r.is_current_user || ctx.ownStudentIds.includes(String(r.student_id)) ? { this_is_the_person_asking_or_their_child: true } : {}),
            from: {
              class_and_streak: Number(r.participation_points ?? 0),
              homework: Number(r.homework_points ?? 0),
              reading: Number(r.reading_theory_points ?? 0),
              vocabulary: Number(r.vocabulary_quiz_points ?? 0),
            },
          })),
        };
      },
    },
    {
      name: "get_lesson_reports",
      description:
        "The teacher-approved report of each recent lesson: what was taught (title, summary, " +
        "objectives, words, structures), homework, tips for parents, and for a student their own " +
        "part (attendance, points, highlight, what to work on next, the teacher's comment). Staff " +
        "pass a class_id for the class's reports or a student_id for one child's; parents and " +
        "students may leave both out. Richer than get_recent_lessons when a report exists.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          class_id: { type: "string" },
          limit: { type: "number", description: "max reports, default 3, up to 8" },
        },
        required: [],
      },
      roles: ["family", "student", "teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const limit = clampLimit(args.limit, 8, 3);
        const lessonOf = (part: any) => ({
          title: part?.lesson?.title ?? null,
          summary: cut(part?.lesson?.summary, 900) || null,
          objectives: Array.isArray(part?.objectives) ? part.objectives.slice(0, 8) : [],
          words: Array.isArray(part?.words) ? part.words.slice(0, 30) : [],
          structures: Array.isArray(part?.structures) ? part.structures.slice(0, 12) : [],
          homework: Array.isArray(part?.homework) ? part.homework.slice(0, 6) : [],
          for_parents: part?.parents ?? null,
        });
        const childOf = (part: any) => ({
          attendance: part?.attendance ?? null,
          points: part?.points ?? null,
          highlight: part?.highlight || null,
          work_on_next: part?.focus_next || null,
          teacher_comment: part?.teacher_comment || null,
        });

        if (ctx.role === "family" || ctx.role === "student") {
          const ids = await studentsAsked(args, ctx);
          if (!ids.length) return { reports: [], note: "No students are linked to this account yet." };
          const names = await namesOf(userDb, ids);
          const reports: unknown[] = [];
          for (const sid of ids.slice(0, 4)) {
            // The family pages' own reader: approved reports, the child's part only.
            const { data, error } = await userDb.rpc("get_lesson_reports_for_student", { p_student: sid, p_limit: limit });
            if (error) throw new Error(error.message);
            for (const r of data ?? []) {
              reports.push({
                student: names.get(sid) ?? null,
                date: r.session_date,
                class: r.class_name ?? null,
                ...lessonOf(r.class_part),
                this_child: childOf(r.part),
              });
            }
          }
          return { reports, ...(reports.length ? {} : { note: "No approved lesson report yet." }) };
        }

        const sid = args.student_id ? await studentFor(args, ctx) : null;
        let classIds: string[];
        if (args.class_id) classIds = [await classFor(args, ctx)];
        else if (sid) classIds = [...new Set((await currentClasses(userDb, [sid], ctx)).map((c) => c.class_id))];
        else throw new Refusal("Pass a class_id (get_class_details) or a student_id (find_students).");
        if (!classIds.length) return { reports: [], note: "No current class was found." };

        const { data, error } = await userDb
          .from("lesson_reports")
          .select("id, class_id, class_part, approved_at, sessions(date, start_time), classes(name)")
          .in("class_id", classIds)
          .order("approved_at", { ascending: false })
          .limit(limit);
        if (error) throw new Error(error.message);
        const rows: any[] = (data ?? []).filter((r: any) => r.approved_at);
        if (!rows.length) return { reports: [], note: "No approved lesson report for this class yet." };

        const { data: parts, error: e2 } = await userDb
          .from("lesson_report_students")
          .select("report_id, student_id, part")
          .in(
            "report_id",
            rows.map((r) => r.id),
          )
          .limit(1000);
        if (e2) throw new Error(e2.message);
        const shownParts = (parts ?? []).filter((p: any) => !sid || p.student_id === sid);
        const names = await namesOf(
          userDb,
          shownParts.map((p: any) => p.student_id),
        );
        return {
          reports: rows.map((r) => ({
            date: one(r.sessions)?.date ?? null,
            class: one(r.classes)?.name ?? null,
            ...lessonOf(r.class_part),
            children: shownParts
              .filter((p: any) => p.report_id === r.id)
              .map((p: any) => ({ student: names.get(p.student_id) ?? null, ...childOf(p.part) })),
          })),
        };
      },
    },
    {
      name: "get_progress_reports",
      description:
        "A student's longer-term record: progress reports, exam reports and standardized test " +
        "results (staff see the full analysis and drafts; a family sees only what has been published " +
        "to them). Parents and students may leave student_id out.",
      parameters: {
        type: "object",
        properties: { student_id: { type: "string" } },
        required: [],
      },
      roles: ["family", "student", "teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const ids = await studentsAsked(args, ctx);
        if (!ids.length) return { students: [], note: "No students are linked to this account yet." };
        const names = await namesOf(userDb, ids);
        const family = ctx.role === "family" || ctx.role === "student";
        const out: unknown[] = [];
        const problems: string[] = [];
        for (const sid of ids.slice(0, 4)) {
          const exams = await userDb
            .from("exam_reports")
            .select("title, exam_date, created_at")
            .eq("student_id", sid)
            .order("created_at", { ascending: false })
            .limit(10);
          if (exams.error) problems.push(`exam reports: ${exams.error.message}`);

          let progress: unknown[] = [];
          let tests: unknown[] | undefined;
          if (family) {
            // Published reports only, and only the family's part of each.
            const { data, error } = await userDb.rpc("get_my_published_reports", { p_student: sid });
            if (error) problems.push(`progress reports: ${error.message}`);
            progress = (data ?? []).slice(0, 3).map((r: any) => ({
              period: `${r.period_start ?? "?"} to ${r.period_end ?? "?"}`,
              approved_level: r.approved_level ?? null,
              for_the_family: r.report?.parent ?? (cut(r.narrative, 1500) || null),
              figures: r.report?.facts ?? null,
            }));
          } else {
            const [reports, std] = await Promise.all([
              userDb
                .from("student_reports")
                .select("period_start, period_end, created_at, status, published, narrative, report")
                .eq("student_id", sid)
                .order("created_at", { ascending: false })
                .limit(2),
              userDb
                .from("student_standardized_tests")
                .select("test_name, test_date, cefr_level, overall_score, score_label, skill_scores")
                .eq("student_id", sid)
                .order("test_date", { ascending: false })
                .limit(6),
            ]);
            if (reports.error) problems.push(`progress reports: ${reports.error.message}`);
            if (std.error) problems.push(`standardized tests: ${std.error.message}`);
            progress = (reports.data ?? []).map((r: any) => ({
              period: `${r.period_start ?? "?"} to ${r.period_end ?? "?"}`,
              made_on: day(r.created_at),
              status: r.status,
              published_to_family: Boolean(r.published),
              narrative: cut(r.report?.narrative ?? r.narrative, 1500) || null,
              strengths: r.report?.strengths ?? null,
              weaknesses: r.report?.weaknesses ?? null,
              recommendations: r.report?.recommendations ?? null,
              model_level_estimate_staff_only: r.report?.cefr ?? null,
            }));
            tests = std.data ?? [];
          }
          out.push({
            student: names.get(sid) ?? null,
            progress_reports: progress,
            exam_reports: (exams.data ?? []).map((e: any) => ({ title: e.title, date: e.exam_date ?? day(e.created_at) })),
            ...(tests ? { standardized_tests: tests } : {}),
          });
        }
        return { students: out, ...(problems.length ? { retrieval_problems: problems } : {}) };
      },
    },
    {
      name: "get_lesson_plan",
      description:
        "What a class is studying: its course book, the lessons planned for its coming and recent " +
        "sessions (objectives, vocabulary, grammar, the big question) and, with a unit number, every " +
        "lesson of that unit in the course's syllabus. Staff only. Use to prepare a lesson, a warm-up " +
        "or a review. Slides themselves are in Flipbooks > Lesson Decks, which you cannot open.",
      parameters: {
        type: "object",
        properties: {
          class_id: { type: "string" },
          unit: { type: "number", description: "a unit of the class's course book" },
        },
        required: ["class_id"],
      },
      roles: ["teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const cid = await classFor(args, ctx);
        const from = shiftDate(ctx.today.date, -10);
        const to = shiftDate(ctx.today.date, 21);
        const [cls, sessions] = await Promise.all([
          userDb.from("classes").select("name, curriculum").eq("id", cid).maybeSingle(),
          userDb
            .from("sessions")
            .select("id, date, start_time, status")
            .eq("class_id", cid)
            .gte("date", from)
            .lte("date", to)
            .neq("status", "Canceled")
            .order("date", { ascending: true })
            .limit(40),
        ]);
        if (cls.error) throw new Error(cls.error.message);
        if (sessions.error) throw new Error(sessions.error.message);
        const lessonShape = (l: any) => ({
          lesson: l.lesson,
          units: l.unit_from === l.unit_to ? `Unit ${l.unit_from}` : `Units ${l.unit_from}-${l.unit_to}`,
          student_book_page: l.sb_page ?? null,
          big_question: l.big_question ?? null,
          objectives: l.objectives ?? [],
          vocabulary: l.vocabulary ?? [],
          words_in_context: l.words_in_context ?? [],
          grammar: l.grammar ?? null,
          reading_strategy: l.reading_strategy ?? null,
        });

        const problems: string[] = [];
        const planned: unknown[] = [];
        const ids = (sessions.data ?? []).map((s: any) => s.id);
        if (ids.length) {
          const { data, error } = await userDb
            .from("session_lesson_plans")
            .select(
              "session_id, position, curriculum_lessons(lesson, unit_from, unit_to, sb_page, big_question, objectives, vocabulary, words_in_context, grammar, reading_strategy)",
            )
            .in("session_id", ids)
            .order("position", { ascending: true })
            .limit(200);
          if (error) problems.push(`lesson plans: ${error.message}`);
          for (const s of sessions.data ?? []) {
            const own = (data ?? []).filter((p: any) => p.session_id === s.id && one(p.curriculum_lessons));
            if (!own.length) continue;
            planned.push({
              date: s.date,
              weekday: weekdayOf(s.date),
              status: s.status,
              lessons: own.map((p: any) => lessonShape(one(p.curriculum_lessons))),
            });
          }
        }

        const key = curriculumKey(cls.data?.curriculum);
        const unit = Number(args.unit);
        let unitLessons: unknown[] | undefined;
        if (Number.isFinite(unit) && unit > 0) {
          if (!key) {
            unitLessons = [];
            problems.push("this class's course has no syllabus in the app");
          } else {
            let q = userDb
              .from("curriculum_lessons")
              .select(
                "lesson, unit_from, unit_to, sb_page, big_question, objectives, vocabulary, words_in_context, grammar, reading_strategy, level",
              )
              .eq("curriculum", key.curriculum)
              .lte("unit_from", unit)
              .gte("unit_to", unit)
              .order("sb_page", { ascending: true })
              .limit(30);
            if (key.level) q = q.eq("level", key.level);
            const { data, error } = await q;
            if (error) problems.push(`syllabus: ${error.message}`);
            unitLessons = (data ?? []).map(lessonShape);
          }
        }
        return {
          class: cls.data?.name ?? null,
          course: cls.data?.curriculum ?? null,
          today: ctx.today.date,
          planned_lessons: planned,
          ...(planned.length ? {} : { planned_note: "No lesson has been picked for this class's sessions around today." }),
          ...(unitLessons ? { unit, unit_lessons: unitLessons } : {}),
          ...(problems.length ? { retrieval_problems: problems } : {}),
        };
      },
    },
    {
      name: "get_speaking_time",
      description:
        "How much each child spoke in recorded lessons (seconds a person confirmed were theirs, " +
        "turns, words, questions), for one student or a whole class over the last N days. Staff " +
        "only. Only speech tied to a child by a teacher counts, so low figures often mean the " +
        "voices have not been named yet, not that the child was silent: say so.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          class_id: { type: "string" },
          days: { type: "number", description: "default 60, up to 180" },
        },
        required: [],
      },
      roles: ["teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const days = clampLimit(args.days, 180, 60);
        let q = userDb
          .from("speaking_journey_lessons")
          .select(
            "student_id, class_id, session_date, attended, confirmed_s, turns, words, distinct_words, questions, longest_turn_s, lesson_child_s, lesson_attributed_s",
          )
          .gte("session_date", shiftDate(ctx.today.date, -days))
          .order("session_date", { ascending: false })
          .limit(1000);
        if (args.student_id) q = q.eq("student_id", await studentFor(args, ctx));
        else if (args.class_id) q = q.eq("class_id", await classFor(args, ctx));
        else throw new Refusal("Pass a student_id (find_students) or a class_id (get_class_details).");
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        const rows: any[] = data ?? [];
        const names = await namesOf(
          userDb,
          rows.map((r) => r.student_id),
        );
        const byChild = new Map<string, any[]>();
        for (const r of rows) byChild.set(r.student_id, [...(byChild.get(r.student_id) ?? []), r]);
        const sum = (list: any[], key: string) => Math.round(list.reduce((t, r) => t + Number(r[key] || 0), 0));
        const lessons = new Map<string, any>();
        for (const r of rows) lessons.set(`${r.class_id}|${r.session_date}`, r);
        const heard = [...lessons.values()].reduce((t, r) => t + Number(r.lesson_child_s || 0), 0);
        const tied = [...lessons.values()].reduce((t, r) => t + Number(r.lesson_attributed_s || 0), 0);
        return {
          days_covered: days,
          recorded_lessons: lessons.size,
          share_of_children_speech_tied_to_a_child_percent: heard > 0 ? Math.round((tied / heard) * 100) : null,
          children: [...byChild.entries()]
            .map(([sid, list]) => ({
              student: names.get(sid) ?? null,
              lessons_attended: list.filter((r) => r.attended).length,
              confirmed_speaking_seconds: sum(list, "confirmed_s"),
              turns: sum(list, "turns"),
              words: sum(list, "words"),
              questions_asked: sum(list, "questions"),
              longest_turn_seconds: Math.round(Math.max(0, ...list.map((r) => Number(r.longest_turn_s || 0)))),
              latest_lesson: list[0]?.session_date ?? null,
            }))
            .sort((a, b) => b.confirmed_speaking_seconds - a.confirmed_speaking_seconds),
          ...(rows.length ? {} : { note: "No recorded lesson with speaking figures in this period." }),
        };
      },
    },
    {
      name: "get_tuition_terms",
      description:
        "What a place costs per lesson and which discounts are set: a class's fee per lesson, each " +
        "student's custom rate where one replaces the class fee (0 = a free place), the enrolment's " +
        "own discount, and the student's other discounts. Admins: pass student_id for one child, " +
        "class_id for a class, or custom_only for everyone in the school on a custom rate or a " +
        "discount. Teachers get only the fee per lesson of their own classes. These are the terms, " +
        "per LESSON; what a month comes to is get_tuition_breakdown or get_invoices.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          class_id: { type: "string" },
          custom_only: { type: "boolean", description: "admins: only enrolments with a custom rate or a discount" },
        },
        required: [],
      },
      roles: ["teacher", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        if (ctx.role === "teacher") {
          const mine = await ctx.staffClasses();
          const wanted = args.class_id ? [await classFor(args, ctx)] : mine.map((c) => c.id);
          if (!wanted.length) return { classes: [], note: "No classes are assigned to this teacher." };
          const { data, error } = await userDb.from("classes").select("name, session_rate_vnd").in("id", wanted).limit(100);
          if (error) throw new Error(error.message);
          return {
            classes: (data ?? []).map((c: any) => ({ class: c.name, class_fee_per_lesson: vnd(c.session_rate_vnd) })),
            note: "Individual students' rates and discounts are for the school admin only.",
          };
        }

        let q = userDb
          .from("enrollments")
          .select(
            "student_id, class_id, start_date, end_date, rate_override_vnd, discount_type, discount_value, students(full_name, is_active, sibling_discount_from), classes(name, session_rate_vnd)",
          )
          .or(stillEnrolled(ctx.today))
          .limit(1000);
        if (args.student_id) q = q.eq("student_id", await studentFor(args, ctx));
        else if (args.class_id) q = q.eq("class_id", await classFor(args, ctx));
        else if (!args.custom_only) {
          throw new Refusal("Pass a student_id, a class_id, or custom_only: true for the whole school.");
        }
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        let rows: any[] = (data ?? []).filter((e: any) => one(e.students));

        // Discounts given to the student (not through an enrolment), in force today.
        const ids = [...new Set(rows.map((e) => e.student_id))];
        const given = new Map<string, any[]>();
        const problems: string[] = [];
        for (const part of chunk(ids, 100)) {
          const { data: da, error: e2 } = await userDb
            .from("discount_assignments")
            .select("student_id, effective_from, effective_to, note, discount_definitions(name, type, cadence, value, is_active)")
            .in("student_id", part)
            .limit(1000);
          if (e2) {
            problems.push(`discounts: ${e2.message}`);
            break;
          }
          for (const a of da ?? []) {
            const ended = a.effective_to && a.effective_to < ctx.today.date;
            if (ended || !one(a.discount_definitions)) continue;
            given.set(a.student_id, [...(given.get(a.student_id) ?? []), a]);
          }
        }

        const hasTerms = (e: any) =>
          e.rate_override_vnd != null || (e.discount_type && Number(e.discount_value) > 0) || given.has(e.student_id);
        if (args.custom_only) rows = rows.filter(hasTerms);
        rows.sort((a, b) => String(one(a.students).full_name).localeCompare(String(one(b.students).full_name)));

        return {
          today: ctx.today.date,
          enrolments: rows.map((e) => {
            const cls = one(e.classes);
            const custom = e.rate_override_vnd == null ? null : vnd(e.rate_override_vnd);
            const d = (given.get(e.student_id) ?? []).map((a: any) => {
              const def = one(a.discount_definitions);
              return {
                name: def.name,
                value: def.type === "percent" ? `${Number(def.value)}%` : `${vnd(def.value)} VND`,
                how_often: def.cadence,
                from: a.effective_from,
                until: a.effective_to ?? null,
                ...(a.note ? { note: cut(a.note, 160) } : {}),
              };
            });
            return {
              student: one(e.students).full_name,
              class: cls?.name ?? null,
              enrolled_from: e.start_date,
              class_fee_per_lesson: vnd(cls?.session_rate_vnd),
              custom_rate_per_lesson: custom,
              price_per_lesson_before_discounts: custom ?? vnd(cls?.session_rate_vnd),
              ...(custom === 0 ? { free_place: true } : {}),
              enrolment_discount:
                e.discount_type && Number(e.discount_value) > 0
                  ? `${Number(e.discount_value)}${e.discount_type === "percent" ? "%" : " VND"}`
                  : null,
              other_discounts: d,
              ...(one(e.students).sibling_discount_from
                ? { held_out_of_sibling_discount_until: one(e.students).sibling_discount_from }
                : {}),
            };
          }),
          count: rows.length,
          note:
            "A custom rate replaces the class fee for that student. The family (sibling) discount is decided " +
            "month by month and is not listed here: get_tuition_breakdown shows what a month actually came to.",
          ...(problems.length ? { retrieval_problems: problems } : {}),
        };
      },
    },
    {
      name: "get_tuition_breakdown",
      description:
        "One student's tuition for one month exactly as the school's tuition calculator prices it: " +
        "each class with its price per lesson and amount, total before and after discounts, lessons " +
        "not charged (excused, cancelled), what was brought forward, paid, and still owed; and, for a " +
        "closed month whose figures would now differ, both sets with the reasons. Admins only. Use " +
        "for 'how much is X's tuition?', 'why is the bill this much?', 'what does X pay per lesson?'.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          month: { type: "string", description: "YYYY-MM, default this month" },
        },
        required: ["student_id"],
      },
      roles: ["admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const sid = await studentFor(args, ctx);
        const month = asMonth(args.month) ?? ctx.today.month;
        const res = await ctx.callFunction("calculate-tuition-bulk", { studentIds: [sid], month });
        const r = Array.isArray(res.data?.results) ? res.data.results[0] : null;
        if (!res.ok || !r || r.error) {
          throw new Error(`the tuition calculator could not price ${month} (${res.status}${res.data?.error ? `: ${String(res.data.error).slice(0, 120)}` : ""})`);
        }
        const names = await namesOf(userDb, [sid]);
        const lessonList = (list: any) =>
          Array.isArray(list)
            ? list.slice(0, 31).map((l: any) => ({ date: l.date, would_have_cost: vnd(l.rate_vnd) }))
            : undefined;
        return {
          student: names.get(sid) ?? null,
          month,
          classes: (r.breakdown?.classes ?? []).map((c: any) => ({
            class: c.class_name,
            price_per_lesson: vnd(c.session_rate_vnd),
            amount: vnd(c.amount_vnd),
          })),
          lessons_in_month: r.projected?.lessons ?? null,
          lessons_already_held: r.actual?.lessons ?? null,
          tuition_before_discounts: vnd(r.baseAmount),
          discounts: vnd(r.totalDiscount),
          tuition_this_month: vnd(r.totalAmount),
          owed_from_earlier_months: vnd(r.carry?.carryInDebt),
          credit_from_earlier_months: vnd(r.carry?.carryInCredit),
          amount_due_this_month: vnd(r.carry?.payable),
          paid_this_month: vnd(r.payments?.monthPayments),
          still_owed_at_month_end: vnd(r.carry?.carryOutDebt),
          credit_at_month_end: vnd(r.carry?.carryOutCredit),
          ...(r.excusedLessons ? { excused_lessons_not_charged: lessonList(r.excusedLessons) } : {}),
          ...(r.cancelledLessons ? { cancelled_lessons_not_charged: lessonList(r.cancelledLessons) } : {}),
          ...(r.siblingUnresolved
            ? { provisional: "The family discount for this month is still being decided, so the total leaves it out." }
            : {}),
          ...(r.held
            ? {
                closed_month_kept_as_charged: {
                  why: r.held.message ?? "This month is closed, so the bill stands as it was saved.",
                  as_charged: {
                    before_discounts: vnd(r.held.saved_base),
                    discounts: vnd(r.held.saved_discount),
                    total: vnd(r.held.saved_total),
                  },
                  as_priced_today: {
                    before_discounts: vnd(r.held.register_base),
                    discounts: vnd(r.held.register_discount),
                    total: vnd(r.held.register_total),
                  },
                  reasons: r.held.changes?.reasons ?? null,
                  how_to_change: "Only an admin approving it in Reports > Checks changes a closed month's bill.",
                },
              }
            : {}),
          bill_saved: Boolean(r.invoiceId),
          bill_status: r.invoiceStatus ?? null,
        };
      },
    },
    {
      name: "get_payments",
      description:
        "Tuition payments received: date, amount, method, which month's bill it was for and any " +
        "memo. Admins: pass a student_id for one child's payments, or a month (YYYY-MM) for " +
        "everything received in that month with totals by method. Parents and students get their " +
        "own. Opening balances carried in from before the app are listed apart and are not cash.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string" },
          month: { type: "string", description: "YYYY-MM the money was received in" },
          limit: { type: "number", description: "max payments listed, default 20" },
        },
        required: [],
      },
      roles: ["family", "student", "admin"],
      run: async (userDb, args, ctx: SchoolContext) => {
        const month = asMonth(args.month);
        let q = userDb
          .from("payments")
          .select("student_id, amount, method, month, occurred_at, memo, source, students(full_name)")
          .order("occurred_at", { ascending: false })
          .limit(1000);
        if (args.student_id || ctx.role !== "admin") {
          const ids = await studentsAsked(args, ctx);
          if (!ids.length) return { payments: [], note: "No students are linked to this account yet." };
          q = q.in("student_id", ids);
        } else if (!month) {
          throw new Refusal("Pass a student_id, or a month (YYYY-MM) for everything received in it.");
        }
        if (month) {
          const { start, end } = monthBounds(month);
          // occurred_at is a timestamp: the whole last day counts.
          q = q.gte("occurred_at", start).lt("occurred_at", shiftDate(end, 1));
        }
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        const rows: any[] = data ?? [];
        const receipts = rows.filter((p) => p.source !== "historical");
        const opening = rows.filter((p) => p.source === "historical");
        const byMethod: Record<string, number> = {};
        for (const p of receipts) byMethod[p.method] = (byMethod[p.method] ?? 0) + vnd(p.amount);
        const limit = clampLimit(args.limit, 60, 20);
        const shape = (p: any) => ({
          date: day(p.occurred_at),
          student: one(p.students)?.full_name ?? null,
          amount: vnd(p.amount),
          method: p.method,
          for_month: p.month ?? null,
          ...(p.memo ? { memo: cut(p.memo, 160) } : {}),
        });
        return {
          ...(month ? { received_in: month } : {}),
          payments_received: receipts.length,
          total_received: receipts.reduce((t, p) => t + vnd(p.amount), 0),
          by_method: byMethod,
          payments: receipts.slice(0, limit).map(shape),
          ...(receipts.length > limit ? { listed: `the newest ${limit} of ${receipts.length}` } : {}),
          ...(opening.length
            ? {
                opening_balances_not_cash: {
                  count: opening.length,
                  total: opening.reduce((t, p) => t + vnd(p.amount), 0),
                  note: "Money already on the bills before 17 Nov 2026, with no receipt: never count it as received.",
                },
              }
            : {}),
        };
      },
    },
    {
      name: "get_payroll",
      description:
        "Pay for a month, from the school's payroll calculator: lessons and hours taught so far and " +
        "the amount earned so far, the projected amount for the whole month as the timetable " +
        "stands, the pay rate, and corrections carried in from earlier months. A teacher or " +
        "teaching assistant gets only their own; an admin gets every staff member (name narrows it) " +
        "and the school totals. Use for 'what is my salary this month?' and 'what will payroll be?'.",
      parameters: {
        type: "object",
        properties: {
          month: { type: "string", description: "YYYY-MM, default this month" },
          name: { type: "string", description: "admins: all or part of a staff member's name" },
        },
        required: [],
      },
      roles: ["teacher", "admin"],
      run: async (_userDb, args, ctx: SchoolContext) => {
        const month = asMonth(args.month) ?? ctx.today.month;
        const res = await ctx.callFunction("calculate-payroll", { month });
        if (!res.ok || !Array.isArray(res.data?.payrollData)) {
          throw new Error(`the payroll calculator could not answer for ${month} (${res.status}${res.data?.error ? `: ${String(res.data.error).slice(0, 120)}` : ""})`);
        }
        const wanted = String(args.name ?? "").trim().toLowerCase();
        const rows: any[] = res.data.payrollData.filter(
          (r: any) => ctx.role !== "admin" || !wanted || String(r.staffName ?? r.teacherName ?? "").toLowerCase().includes(wanted),
        );
        const staff = rows.map((r) => ({
          name: r.staffName ?? r.teacherName ?? null,
          role: r.staffType === "teaching_assistant" ? "teaching assistant" : "teacher",
          paid: r.payRateType === "per_session" ? "per lesson" : "per hour",
          rate: vnd(r.payRateType === "per_session" ? r.perSessionRate : r.hourlyRate),
          lessons_taught_so_far: r.sessionsCountActual ?? null,
          hours_taught_so_far: r.totalHoursActual ?? null,
          earned_so_far: vnd(r.totalAmountActual),
          lessons_in_whole_month: r.sessionsCountProjected ?? null,
          projected_for_whole_month: vnd(r.totalAmountProjected),
          ...(r.adjustmentVnd ? { corrections_from_earlier_months: vnd(r.adjustmentVnd) } : {}),
        }));
        return {
          month,
          month_closed: Boolean(res.data.locked),
          staff,
          ...(ctx.role === "admin" && !wanted
            ? {
                school_totals: {
                  earned_so_far: vnd(res.data.grandTotalActual),
                  projected_for_whole_month: vnd(res.data.grandTotalProjected),
                  corrections_due_this_month: vnd(res.data.grandTotalAdjustments),
                },
              }
            : {}),
          ...(staff.length ? {} : { note: wanted ? `No staff member matching "${wanted}" has pay in ${month}.` : `No pay is recorded for ${month}.` }),
          how_to_read:
            "earned_so_far counts lessons already held; projected_for_whole_month is the month if the " +
            "timetable runs as planned. A closed month shows what was paid. Amounts are VND.",
        };
      },
    },
  ];
}
