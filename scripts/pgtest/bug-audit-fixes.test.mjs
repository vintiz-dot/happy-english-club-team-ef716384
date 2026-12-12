// Open bug-audit fixes (12 Dec 2026):
//   1. useLoginChallenge (A34 / QA-3 Minor 5): failing/duplicate daily_login_rewards insert must not overwrite
//      student_login_streaks, and onError invalidates both ["login-streak", studentId] and ["student-total-points", studentId].
//   2. teacherAccess / HomeworkGradingClasses / useTodayLessons / TeacherDashboard (QA-3 Minor 7b):
//      staff with BOTH teachers and teaching_assistants / class_teaching_assistants keep both teacher and TA classes/lessons,
//      deduplicated, with existing error-throwing preserved.
//   3. ResetPassword (KNOWN_ISSUES A31): getSession() on mount only opens the form for an actual recovery flow
//      (PASSWORD_RECOVERY event or recovery URL params type=recovery / code / token_hash), preserving Minor 4.
import { build, transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---------------------------------------------------------------- 1. useLoginChallenge streak-guard (A34 / QA-3 Minor 5)
console.log("1. useLoginChallenge streak guard");
{
  const src = read("src/lib/loginStreak.ts");
  ok("loginStreak imports nothing", !/^\s*import\s/m.test(src));
  const tmp = join(mkdtempSync(join(tmpdir(), "login-streak-")), "loginStreak.mjs");
  writeFileSync(tmp, (await transform(src, { loader: "ts", format: "esm" })).code);
  const L = await import(pathToFileURL(tmp).href);

  eq("computeNextStreak continues streak when last_login_date is yesterday",
    L.computeNextStreak({ current_streak: 6, longest_streak: 10, last_login_date: "2026-12-11" }, "2026-12-11"),
    { newStreak: 7, newLongest: 10 });
  eq("computeNextStreak resets to 1 when there was a gap",
    L.computeNextStreak({ current_streak: 6, longest_streak: 10, last_login_date: "2026-12-09" }, "2026-12-11"),
    { newStreak: 1, newLongest: 10 });
  eq("computeNextStreak updates longest_streak when beaten",
    L.computeNextStreak({ current_streak: 4, longest_streak: 4, last_login_date: "2026-12-11" }, "2026-12-11"),
    { newStreak: 5, newLongest: 5 });

  // Duplicate / failing reward insert must NOT read or overwrite student_login_streaks
  {
    let streakReadCalls = 0;
    let streakUpsertCalls = 0;
    let caught = null;
    try {
      await L.executeDailyCheckIn(
        {
          hasRewardToday: async () => false,
          touchHomeworkCheck: async () => {},
          insertDailyReward: async () => ({ error: { code: "23505", message: "duplicate key value violates unique constraint" } }),
          readStreak: async () => { streakReadCalls += 1; return { data: { current_streak: 9, longest_streak: 9, last_login_date: "2026-12-12" }, error: null }; },
          upsertStreak: async () => { streakUpsertCalls += 1; return { error: null }; },
        },
        "stu-1",
        "2026-12-12",
        "2026-12-11",
      );
    } catch (e) { caught = e; }
    ok("duplicate/failing daily_login_rewards insert throws", caught?.code === "23505");
    eq("...and never reads or overwrites student_login_streaks", [streakReadCalls, streakUpsertCalls], [0, 0]);
  }

  // Failing streak read must NOT overwrite existing streak with 1
  {
    let streakUpsertCalls = 0;
    let caught = null;
    try {
      await L.executeDailyCheckIn(
        {
          hasRewardToday: async () => false,
          touchHomeworkCheck: async () => {},
          insertDailyReward: async () => ({ error: null }),
          readStreak: async () => ({ data: null, error: { message: "read failed" } }),
          upsertStreak: async () => { streakUpsertCalls += 1; return { error: null }; },
        },
        "stu-1",
        "2026-12-12",
        "2026-12-11",
      );
    } catch (e) { caught = e; }
    ok("failing student_login_streaks read throws", caught?.message === "read failed");
    eq("...and does not overwrite streak with 1", streakUpsertCalls, 0);
  }

  // Successful reward insert updates streak properly
  {
    const written = [];
    const res = await L.executeDailyCheckIn(
      {
        hasRewardToday: async () => false,
        touchHomeworkCheck: async () => {},
        insertDailyReward: async () => ({ error: null }),
        readStreak: async () => ({ data: { current_streak: 4, longest_streak: 7, last_login_date: "2026-12-11" }, error: null }),
        upsertStreak: async (row) => { written.push(row); return { error: null }; },
      },
      "stu-1",
      "2026-12-12",
      "2026-12-11",
      "2026-12-12T08:00:00Z",
    );
    eq("successful check-in returns incremented streak", res, { xpAwarded: 1, newStreak: 5, alreadyClaimed: false });
    eq("...and writes updated streak row", written[0], {
      student_id: "stu-1",
      current_streak: 5,
      longest_streak: 7,
      last_login_date: "2026-12-12",
      last_homework_check: "2026-12-12",
      updated_at: "2026-12-12T08:00:00Z",
    });
  }

  // Already claimed today touches homework check only, without overwriting current_streak
  {
    let inserts = 0, upserts = 0, touches = 0;
    const res = await L.executeDailyCheckIn(
      {
        hasRewardToday: async () => true,
        touchHomeworkCheck: async () => { touches += 1; },
        insertDailyReward: async () => { inserts += 1; return { error: null }; },
        readStreak: async () => ({ data: null, error: null }),
        upsertStreak: async () => { upserts += 1; return { error: null }; },
      },
      "stu-1",
      "2026-12-12",
      "2026-12-11",
    );
    eq("already-claimed today only touches homework check", [res, touches, inserts, upserts], [{ alreadyClaimed: true }, 1, 0, 0]);
  }

  const hookSrc = read("src/hooks/useLoginChallenge.ts");
  ok("useLoginChallenge uses executeDailyCheckIn", /executeDailyCheckIn\(/.test(hookSrc));
  const onErrBlock = hookSrc.slice(hookSrc.indexOf("onError:"));
  ok("onError invalidates both login-streak and student-total-points",
    /invalidateQueries\(\{\s*queryKey:\s*\["login-streak",\s*studentId\]\s*\}\)/.test(onErrBlock)
    && /invalidateQueries\(\{\s*queryKey:\s*\["student-total-points",\s*studentId\]\s*\}\)/.test(onErrBlock));
}

// ---------------------------------------------------------------- 2. Teacher + TA merging (QA-3 Minor 7b)
console.log("2. teacherAccess + HomeworkGradingClasses + useTodayLessons teacher+TA merge");
{
  function createMockState() {
    const state = { tables: {}, errors: {}, calls: [] };
    const makeChain = (table) => {
      const chain = {
        _range: null,
        select() { return chain; },
        eq() { return chain; },
        neq() { return chain; },
        gte() { return chain; },
        lte() { return chain; },
        order() { return chain; },
        range(from, to) { chain._range = [from, to]; return chain; },
        maybeSingle() {
          state.calls.push(table);
          if (state.errors[table]) return Promise.resolve({ data: null, error: state.errors[table] });
          const rows = state.tables[table] ?? [];
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(resolve, reject) {
          state.calls.push(table);
          if (state.errors[table]) return Promise.resolve({ data: null, error: state.errors[table] }).then(resolve, reject);
          let rows = state.tables[table] ?? [];
          if (chain._range) rows = rows.slice(chain._range[0], chain._range[1] + 1);
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        },
      };
      return chain;
    };
    return { state, client: { from: makeChain } };
  }

  const mock = createMockState();
  globalThis.__bugAuditSupabase = mock.client;

  const stubPlugin = {
    name: "bug-audit-stubs",
    setup(b) {
      b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: "supa", namespace: "stub" }));
      b.onResolve({ filter: /^@\/hooks\/useAuth$/ }, () => ({ path: "auth", namespace: "stub" }));
      b.onResolve({ filter: /^@tanstack\/react-query$/ }, () => ({ path: "rq", namespace: "stub" }));
      b.onLoad({ filter: /^supa$/, namespace: "stub" }, () => ({ loader: "js", contents: "export const supabase = globalThis.__bugAuditSupabase;" }));
      b.onLoad({ filter: /^auth$/, namespace: "stub" }, () => ({ loader: "js", contents: "export const useAuth = () => ({ user: null });" }));
      b.onLoad({ filter: /^rq$/, namespace: "stub" }, () => ({ loader: "js", contents: "export const useQuery = () => ({});" }));
    },
  };

  async function loadTs(rel) {
    const out = await build({
      entryPoints: [resolve(repo, rel)],
      bundle: true,
      write: false,
      format: "esm",
      platform: "node",
      nodePaths: [join(repo, "node_modules")],
      logLevel: "silent",
      alias: { "@": resolve(repo, "src") },
      plugins: [stubPlugin],
    });
    const dir = mkdtempSync(join(tmpdir(), "bug-audit-"));
    const f = join(dir, "mod.mjs");
    writeFileSync(f, out.outputFiles[0].text);
    return import(pathToFileURL(f).href);
  }

  const TA = await loadTs("src/lib/teacherAccess.ts");
  const HG = await loadTs("src/components/teacher/HomeworkGradingClasses.tsx");

  // Staff user with BOTH teacher and TA rows
  mock.state.tables = {
    teachers: [{ id: "t-1" }],
    classes: [{ id: "c-roster", name: "Venus", default_teacher_id: "t-1", schedule_template: null }],
    sessions: [
      { class_id: "c-cover", classes: { id: "c-cover", name: "Mars", is_active: true } },
    ],
    teaching_assistants: [{ id: "ta-1" }],
    session_participants: [
      { sessions: { class_id: "c-cover", classes: { id: "c-cover", name: "Mars", is_active: true } } }, // overlap with cover
      { sessions: { class_id: "c-ta-session", classes: { id: "c-ta-session", name: "Jupiter", is_active: true } } },
    ],
    class_teaching_assistants: [
      { class_id: "c-ta-standing", classes: { id: "c-ta-standing", name: "Saturn", is_active: true } },
      { class_id: "c-roster", classes: { id: "c-roster", name: "Venus", is_active: true } }, // overlap with roster
    ],
  };
  mock.state.errors = {};

  const classes = await TA.fetchAccessibleClasses("u-both");
  eq("fetchAccessibleClasses merges teacher + TA + standing TA classes, deduplicated",
    classes.map((c) => c.id),
    ["c-roster", "c-cover", "c-ta-session", "c-ta-standing"]);

  const gradingIds = await HG.fetchGradingClassIds("u-both");
  eq("fetchGradingClassIds merges teacher sessions + TA session_participants + class_teaching_assistants, deduplicated",
    gradingIds,
    ["c-cover", "c-ta-session", "c-ta-standing", "c-roster"]);

  // Teacher-only and TA-only still work
  mock.state.tables.teaching_assistants = [];
  eq("teacher-only still works", (await TA.fetchAccessibleClasses("u-t")).map((c) => c.id), ["c-roster", "c-cover"]);
  mock.state.tables.teachers = [];
  mock.state.tables.teaching_assistants = [{ id: "ta-1" }];
  eq("TA-only still works", (await TA.fetchAccessibleClasses("u-ta")).map((c) => c.id), ["c-cover", "c-ta-session", "c-ta-standing", "c-roster"]);

  // Error-throwing preserved on every table
  for (const tbl of ["teachers", "teaching_assistants", "session_participants", "class_teaching_assistants"]) {
    mock.state.tables = {
      teachers: [{ id: "t-1" }],
      classes: [],
      sessions: [],
      teaching_assistants: [{ id: "ta-1" }],
      session_participants: [],
      class_teaching_assistants: [],
    };
    mock.state.errors = { [tbl]: new Error(`${tbl} boom`) };
    let taErr = null;
    try { await TA.fetchAccessibleClasses("u-err"); } catch (e) { taErr = e; }
    ok(`fetchAccessibleClasses throws on ${tbl} error`, taErr?.message === `${tbl} boom`);
  }
  for (const tbl of ["teachers", "teaching_assistants", "sessions", "session_participants", "class_teaching_assistants"]) {
    mock.state.tables = {
      teachers: [{ id: "t-1" }],
      sessions: [],
      teaching_assistants: [{ id: "ta-1" }],
      session_participants: [],
      class_teaching_assistants: [],
    };
    mock.state.errors = { [tbl]: new Error(`${tbl} boom`) };
    let hgErr = null;
    try { await HG.fetchGradingClassIds("u-err"); } catch (e) { hgErr = e; }
    ok(`fetchGradingClassIds throws on ${tbl} error`, hgErr?.message === `${tbl} boom`);
  }

  // useTodayLessons & TeacherDashboard checks
  const todaySrc = read("src/hooks/useTodayLessons.ts");
  ok("useTodayLessons resolves both teacherId and taId without early return and merges by id",
    /resolveStaffRoles/.test(todaySrc) && /if \(teacherId\)/.test(todaySrc) && /if \(taId\)/.test(todaySrc)
    && /!byId\.has\(lesson\.id\)/.test(todaySrc));
  const dashSrc = read("src/pages/TeacherDashboard.tsx");
  ok("TeacherDashboard retains staffType==='teacher' for hero links and reads taId alongside teacher",
    /teacherProfile\?\.staffType === "teacher"/.test(dashSrc) && /taId: ta\?\.id \?\? null/.test(dashSrc)
    && /table: 'session_participants'/.test(dashSrc));
}

// ---------------------------------------------------------------- 3. ResetPassword recovery gate (A31)
console.log("3. ResetPassword recovery gate");
{
  const src = read("src/components/auth/resetAccount.ts");
  ok("resetAccount still imports nothing", !/^\s*import\s/m.test(src));
  const tmp = join(mkdtempSync(join(tmpdir(), "reset-gate-")), "resetAccount.mjs");
  writeFileSync(tmp, (await transform(src, { loader: "ts", format: "esm" })).code);
  const R = await import(pathToFileURL(tmp).href);

  eq("plain visit with no params is NOT a recovery flow", R.hasRecoveryParams("", ""), false);
  eq("implicit #access_token=...&type=recovery IS a recovery flow", R.hasRecoveryParams("#access_token=abc&type=recovery", ""), true);
  eq("PKCE ?code=... IS a recovery flow", R.hasRecoveryParams("", "?code=pkce-123"), true);
  eq("OTP ?token_hash=...&type=recovery IS a recovery flow", R.hasRecoveryParams("", "?token_hash=th-123&type=recovery"), true);
  eq("OTP ?token_hash=... without type IS a recovery flow", R.hasRecoveryParams("", "?token_hash=th-123"), true);
  eq("non-recovery type=signup with code is NOT a recovery flow", R.hasRecoveryParams("", "?type=signup&code=123"), false);
  eq("errored link in hash with type=recovery is NOT a recovery flow", R.hasRecoveryParams("#error=access_denied&type=recovery", ""), false);
  eq("errored link in search with code is NOT a recovery flow", R.hasRecoveryParams("", "?error_description=expired&code=123"), false);

  eq("ordinary signed-in getSession() without recovery flow does NOT open reset form",
    R.shouldReadyFromSession(true, false), false);
  eq("signed-in getSession() WITH recovery flow opens reset form",
    R.shouldReadyFromSession(true, true), true);
  eq("no session with recovery flow does NOT open reset form yet",
    R.shouldReadyFromSession(false, true), false);

  const rpSrc = read("src/pages/ResetPassword.tsx");
  ok("ResetPassword gates getSession() ready state via shouldReadyFromSession and tracks PASSWORD_RECOVERY",
    /shouldReadyFromSession\(true,\s*recoveryFlowRef\.current\)/.test(rpSrc)
    && /recoveryFlowRef\.current = true;/.test(rpSrc));

  const csSrc = read("src/components/assignments/ClassSelector.tsx");
  ok("ClassSelector checks both teacher and TA assignments without exclusive else",
    /if\s*\(teacher\)/.test(csSrc)
    && !/\}\s*else\s*\{\s*\/\/\s*Try TA/.test(csSrc)
    && /class_teaching_assistants/.test(csSrc));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
