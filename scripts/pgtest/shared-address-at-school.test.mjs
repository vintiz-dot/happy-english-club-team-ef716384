// Shared address at school (2 Jan 2027).
// Bundles and drives the real edge functions mark-attendance, calculate-tuition, redeem-access-code and
// parent-link-signup, then renders the real pages that show a wait refusal (AttendanceDrawer, ClaimAccess,
// ParentSignup, Tuition and TuitionCard) against the real 429 answers those functions return, and checks
// docs/OWN_SERVER_SWITCH.md for the sign-in setting. Made-up names only (Ruby, Leo, Bobby, Daisy).
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const requireHere = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const work = mkdtempSync(join(tmpdir(), "hec-shared-address-"));

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail !== "" ? ` :: ${detail}` : ""}`);
  if (cond) pass += 1;
  else fail += 1;
};
const eq = (name, got, want) =>
  ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LESSON = UUID(10);
const CLASS = UUID(11);
const NAMES = ["Ruby", "Leo", "Bobby", "Daisy"];
const SERVICE_KEY = "service-role-test-token";

let clock = Date.UTC(2027, 0, 4, 10, 15, 0); // Monday 17:15 Hanoi
const realNow = Date.now;
Date.now = () => clock;

async function sha256Hex(s) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function normaliseCardCode(input) {
  return String(input || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/U/g, "V");
}

// ---------------------------------------------------------------------------
// Bundle real edge functions with their shared modules intact
// ---------------------------------------------------------------------------
globalThis.__hecSchool = { createClient: null };
const handlers = {};
let capturing = null;
globalThis.Deno = {
  env: {
    get: (k) =>
      ({
        SUPABASE_URL: "https://hec.example.test",
        SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
        SUPABASE_ANON_KEY: "anon-test-token",
      })[k],
  },
  serve: (h) => {
    handlers[capturing] = h;
  },
};

const realLog = console.log;
const realWarn = console.warn;
const realErr = console.error;
let activeSilent = 0;
function withSilence(fn) {
  if (++activeSilent === 1) {
    console.log = () => {};
    console.warn = () => {};
    console.error = () => {};
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      if (--activeSilent === 0) {
        console.log = realLog;
        console.warn = realWarn;
        console.error = realErr;
      }
    });
}

async function loadFunction(fnName, extraStubs = {}) {
  const out = await build({
    entryPoints: [join(repo, `supabase/functions/${fnName}/index.ts`)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    logLevel: "silent",
    plugins: [
      {
        name: "remote",
        setup(b) {
          b.onResolve({ filter: /^https:.*supabase-js/ }, () => ({ path: "sb", namespace: "stub" }));
          b.onResolve({ filter: /^https:.*zod/ }, () => ({ path: requireHere.resolve("zod") }));
          for (const [pattern, stubKey] of Object.entries(extraStubs)) {
            b.onResolve({ filter: new RegExp(pattern) }, () => ({ path: stubKey, namespace: "stub" }));
          }
          b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => {
            if (path === "sb") {
              return { contents: "export const createClient = (...a) => globalThis.__hecSchool.createClient(...a);", loader: "js" };
            }
            if (path === "effects") {
              return { contents: "export const afterAttendanceMarked = async () => {};", loader: "js" };
            }
            return { contents: "export default {};", loader: "js" };
          });
        },
      },
    ],
  });
  const file = join(work, `${fnName}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  capturing = fnName;
  await withSilence(() => import(pathToFileURL(file).href));
  return (req) => withSilence(() => handlers[fnName](req));
}

const markAttendance = await loadFunction("mark-attendance", { "attendance-effects\\.ts$": "effects" });
const calculateTuition = await loadFunction("calculate-tuition");
const redeemAccessCode = await loadFunction("redeem-access-code");
const parentLinkSignup = await loadFunction("parent-link-signup");

// ---------------------------------------------------------------------------
// Fake database backing the four edge functions
// ---------------------------------------------------------------------------
const userRoles = new Map();
const accessCodes = new Map(); // codeHash -> row
const reportLinks = new Map(); // token -> { student_id, full_name, user_id }
const parentPins = new Map(); // user_id -> { salt, pin_hash, fails }
const knownDevices = new Set(); // `${student_id}:${device_hash}`
let codeLookups = 0;
let linkLookups = 0;

function makeQuery(rowsOf, onUpdate = null) {
  const filters = [];
  let patch = null;
  const applyFilters = () => {
    let list = rowsOf(filters, patch);
    for (const fn of filters) list = list.filter(fn);
    return list;
  };
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (col, val) => {
      filters.push((r) => r && r[col] === val);
      return q;
    },
    neq: (col, val) => {
      filters.push((r) => !r || r[col] !== val);
      return q;
    },
    in: (col, vals) => {
      filters.push((r) => r && vals.includes(r[col]));
      return q;
    },
    is: (col, val) => {
      filters.push((r) => (val === null ? r[col] == null : r[col] === val));
      return q;
    },
    lt: (col, val) => {
      filters.push((r) => r && r[col] < val);
      return q;
    },
    gt: (col, val) => {
      filters.push((r) => r && r[col] > val);
      return q;
    },
    gte: () => q,
    or: () => q,
    upsert: async () => ({ data: [], error: null }),
    insert: async () => ({ data: [], error: null }),
    update: (values) => {
      patch = values;
      return q;
    },
    maybeSingle: async () => {
      const list = applyFilters();
      if (patch && onUpdate) onUpdate(list, patch);
      return { data: list[0] ?? null, error: null };
    },
    single: async () => {
      const list = applyFilters();
      if (patch && onUpdate) onUpdate(list, patch);
      return { data: list[0] ?? null, error: list[0] ? null : { message: "not found" } };
    },
    then: (res, rej) => {
      const list = applyFilters();
      if (patch && onUpdate) onUpdate(list, patch);
      return Promise.resolve({ data: list, error: null }).then(res, rej);
    },
  };
  return q;
}

globalThis.__hecSchool.createClient = () => ({
  auth: {
    getUser: async (token) => {
      if (!token || token === "bad") return { data: { user: null }, error: { message: "invalid" } };
      return { data: { user: { id: token, email: `${token}@example.test` } }, error: null };
    },
    signInWithPassword: async () => ({ data: { session: { access_token: "session-tok" } }, error: null }),
    admin: {
      updateUserById: async (id) => ({ data: { user: { id } }, error: null }),
      signOut: async () => ({ error: null }),
      getUserById: async (id) => ({ data: { user: { id, email: `${id}@example.test` } }, error: null }),
      generateLink: async ({ email }) => ({ data: { properties: { hashed_token: `otp-for-${email}` } }, error: null }),
    },
  },
  rpc: async (name, args) => {
    if (name === "is_teacher_of_class") return { data: true, error: null };
    if (name === "attendance_proof_for_session") return { data: [], error: null };
    if (name === "parent_link_signup_look") {
      linkLookups += 1;
      const hit = reportLinks.get(args.p_token);
      if (!hit) return { data: { ok: false, why: "no_link" }, error: null };
      const known = knownDevices.has(`${hit.student_id}:${args.p_device_hash}`);
      return {
        data: {
          ok: true,
          mode: "pin",
          student_id: hit.student_id,
          full_name: hit.full_name,
          family_id: null,
          linked_user_id: hit.user_id,
          known,
          phones: known ? 1 : 0,
          room: true,
        },
        error: null,
      };
    }
    if (name === "parent_pin_set") {
      if (parentPins.has(args.p_user)) return { data: false, error: null };
      parentPins.set(args.p_user, { user_id: args.p_user, salt: args.p_salt, pin_hash: args.p_hash, fails: 0 });
      return { data: true, error: null };
    }
    if (name === "parent_pin_try") {
      const p = parentPins.get(args.p_user);
      if (!p) return { data: { state: "none" }, error: null };
      if (p.fails >= 5) return { data: { state: "locked" }, error: null };
      p.fails += 1;
      return { data: { state: "try", salt: p.salt, pin_hash: p.pin_hash, left: 5 - p.fails }, error: null };
    }
    if (name === "parent_pin_ok") {
      const p = parentPins.get(args.p_user);
      if (p) p.fails = 0;
      return { data: true, error: null };
    }
    if (name === "parent_link_signup_note") {
      knownDevices.add(`${args.p_student}:${args.p_device_hash}`);
      return { data: true, error: null };
    }
    return { data: [], error: null };
  },
  from: (table) => {
    if (table === "user_roles") {
      return makeQuery(() => {
        const all = [];
        for (const [user_id, roles] of userRoles.entries()) {
          for (const role of roles) all.push({ user_id, role });
        }
        return all;
      });
    }
    if (table === "sessions") {
      return makeQuery(() => [
        { id: LESSON, class_id: CLASS, status: "Held", date: "2027-01-04", start_time: "17:00:00", end_time: "18:30:00" },
      ]);
    }
    if (table === "students") {
      return makeQuery(() =>
        Array.from({ length: 40 }, (_, i) => ({
          id: UUID(100 + i),
          full_name: `${NAMES[i % NAMES.length]} ${i + 1}`,
          family_id: null,
          families: null,
          linked_user_id: `family-${i + 1}`,
        })),
      );
    }
    if (table === "student_access_codes") {
      return makeQuery(
        (_filters, patch) => {
          if (!patch) codeLookups += 1;
          return [...accessCodes.values()];
        },
        (matched, patch) => {
          for (const row of matched) Object.assign(row, patch);
        },
      );
    }
    if (table === "parent_signup_pins") {
      return makeQuery(() => [...parentPins.values()]);
    }
    return makeQuery(() => []);
  },
});

for (let i = 1; i <= 10; i++) userRoles.set(`teacher-${i}`, ["teacher"]);
for (let i = 1; i <= 10; i++) userRoles.set(`admin-${i}`, ["admin"]);
for (let i = 1; i <= 40; i++) userRoles.set(`student-${i}`, ["student"]);
for (let i = 1; i <= 40; i++) userRoles.set(`family-${i}`, ["family"]);

// ---------------------------------------------------------------------------
// 1. mark-attendance & calculate-tuition: shared address at school
// ---------------------------------------------------------------------------
console.log("\n1. mark-attendance and calculate-tuition at the shared school address");
{
  const SCHOOL_ADDR = "203.0.113.10";
  const tap = (who, addr = SCHOOL_ADDR) =>
    markAttendance(
      new Request("http://x/functions/v1/mark-attendance", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": addr,
          ...(who ? { Authorization: `Bearer ${who}` } : {}),
        },
        body: JSON.stringify({ sessionId: LESSON, studentId: UUID(101), status: "Present" }),
      }),
    );

  // 5 teachers, one address, 30 register taps each in one minute: 0 refused
  let refused5x30 = 0;
  let ok5x30 = 0;
  for (let round = 0; round < 30; round++) {
    for (let t = 1; t <= 5; t++) {
      const r = await tap(`teacher-${t}`);
      if (r.status === 200) ok5x30 += 1;
      else refused5x30 += 1;
    }
  }
  eq("5 teachers, one address, 30 register taps each in one minute: 0 refused", { ok: ok5x30, refused: refused5x30 }, { ok: 150, refused: 0 });

  // One person, 41 taps in a minute: first 40 pass, the 41st is refused
  const soloStatuses = [];
  let tap41Resp = null;
  for (let i = 1; i <= 41; i++) {
    const r = await tap("teacher-6", "203.0.113.14");
    soloStatuses.push(r.status);
    if (i === 41) tap41Resp = r;
  }
  eq(
    "one person, 41 register taps in one minute: 40 pass and the 41st is refused",
    { passed: soloStatuses.slice(0, 40).every((s) => s === 200), tap41: soloStatuses[40] },
    { passed: true, tap41: 429 },
  );
  const tap41Body = tap41Resp ? await tap41Resp.json() : {};
  ok(
    "mark-attendance refusal says how long to wait in plain words",
    typeof tap41Body.retryAfter === "number" &&
      tap41Body.retryAfter > 0 &&
      tap41Resp?.headers.get("Retry-After") === String(tap41Body.retryAfter) &&
      /\b\d+\s+(second|seconds|minute|minutes)\b/i.test(String(tap41Body.error ?? "")),
    JSON.stringify(tap41Body),
  );

  // Address check before auth: 600 unauthenticated calls get 401, the 601st gets 429 before auth
  const UNAUTH_ADDR = "203.0.113.11";
  let unauth401 = 0;
  for (let i = 1; i <= 600; i++) {
    const r = await tap(null, UNAUTH_ADDR);
    if (r.status === 401) unauth401 += 1;
  }
  const unauth601 = await tap(null, UNAUTH_ADDR);
  eq("mark-attendance address check stands at 600 a minute before auth", { unauth401, at601: unauth601.status }, { unauth401: 600, at601: 429 });

  // calculate-tuition: shared address at school (5 staff/families x 15 = 75 calls in a minute: 0 refused; 1 person x 41: 41st refused)
  const TUITION_ADDR = "203.0.113.12";
  const askTuition = (who, addr = TUITION_ADDR) =>
    calculateTuition(
      new Request("http://x/functions/v1/calculate-tuition", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": addr,
          ...(who ? { Authorization: `Bearer ${who}` } : {}),
        },
        body: JSON.stringify({ studentId: UUID(100), month: "2027-01" }),
      }),
    );

  let tuitionOk = 0;
  let tuitionRefused = 0;
  for (let round = 0; round < 15; round++) {
    for (let a = 1; a <= 5; a++) {
      const r = await askTuition(`admin-${a}`);
      if (r.status === 200) tuitionOk += 1;
      else tuitionRefused += 1;
    }
  }
  eq("calculate-tuition: 5 staff at one address, 15 reads each in one minute: 0 refused", { ok: tuitionOk, refused: tuitionRefused }, { ok: 75, refused: 0 });

  const soloTuition = [];
  let tuition41Resp = null;
  for (let i = 1; i <= 41; i++) {
    const r = await askTuition("admin-6", "203.0.113.15");
    soloTuition.push(r.status);
    if (i === 41) tuition41Resp = r;
  }
  eq(
    "calculate-tuition: one person, 41 calls in one minute: 40 pass and the 41st is refused",
    { passed: soloTuition.slice(0, 40).every((s) => s === 200), call41: soloTuition[40] },
    { passed: true, call41: 429 },
  );
  const tuition41Body = tuition41Resp ? await tuition41Resp.json() : {};
  ok(
    "calculate-tuition refusal says how long to wait in plain words",
    typeof tuition41Body.retryAfter === "number" &&
      tuition41Body.retryAfter > 0 &&
      /\b\d+\s+(second|seconds|minute|minutes)\b/i.test(String(tuition41Body.error ?? "")),
    JSON.stringify(tuition41Body),
  );

  // Service-role internal calls pass past 40 in one minute under the 600 address check
  let svcOk = 0;
  for (let i = 1; i <= 50; i++) {
    const r = await askTuition(SERVICE_KEY, "203.0.113.13");
    if (r.status === 200) svcOk += 1;
  }
  eq("calculate-tuition: internal service calls are not stopped at 40", svcOk, 50);
}

// ---------------------------------------------------------------------------
// 2. redeem-access-code: right cards are free; wrong tries stop at 10 in 10 minutes
// ---------------------------------------------------------------------------
console.log("\n2. redeem-access-code at the shared school address");
async function seedCards(prefix, count) {
  accessCodes.clear();
  const cards = [];
  for (let i = 1; i <= count; i++) {
    const code = `${prefix}${String(i).padStart(4, "0")}ABCD`;
    const hash = await sha256Hex(normaliseCardCode(code));
    accessCodes.set(hash, {
      id: UUID(500 + i),
      code_hash: hash,
      student_id: UUID(100 + ((i - 1) % 35)),
      user_id: `student-${((i - 1) % 35) + 1}`,
      login_email: `${NAMES[(i - 1) % NAMES.length].toLowerCase()}${i}@example.test`,
      expires_at: new Date(clock + 86_400_000).toISOString(),
      used_at: null,
      revoked_at: null,
      attempts: 0,
    });
    cards.push({ code, hash });
  }
  return cards;
}

const postRedeem = (code, addr) =>
  redeemAccessCode(
    new Request("http://x/functions/v1/redeem-access-code", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": addr },
      body: JSON.stringify({ code, new_password: "maple-tree-password-9" }),
    }),
  );

{
  // 30 children, one address, right codes (sequential): all pass
  const cards30 = await seedCards("CARD", 30);
  const statuses30 = [];
  for (const c of cards30) {
    const r = await postRedeem(c.code, "203.0.113.20");
    statuses30.push(r.status);
  }
  eq("redeem-access-code: 30 children, one address, right codes: all pass", statuses30.filter((s) => s === 200).length, 30);

  // 30 children, one address, right codes (concurrent): all pass
  const cards30Parallel = await seedCards("PARA", 30);
  const parallelRes = await Promise.all(cards30Parallel.map((c) => postRedeem(c.code, "203.0.113.21")));
  eq("redeem-access-code: 30 children tapping together at one address, right codes: all pass", parallelRes.filter((r) => r.status === 200).length, 30);

  // 10 wrong codes, then a right one: refused (and the right card is not spent)
  const [rightAfter10] = await seedCards("KEEP", 1);
  const wrong10 = [];
  for (let i = 1; i <= 10; i++) {
    const r = await postRedeem(`WRNG${String(i).padStart(4, "0")}ZZZZ`, "203.0.113.22");
    wrong10.push(r.status);
  }
  const eleventhRight = await postRedeem(rightAfter10.code, "203.0.113.22");
  const eleventhBody = await eleventhRight.json();
  eq(
    "redeem-access-code: 10 wrong codes, then a right one: refused, card unspent",
    { wrong400: wrong10.every((s) => s === 400), eleventh: eleventhRight.status, spent: Boolean(accessCodes.get(rightAfter10.hash)?.used_at) },
    { wrong400: true, eleventh: 429, spent: false },
  );
  ok(
    "redeem-access-code refusal says how long to wait",
    typeof eleventhBody.retryAfter === "number" &&
      eleventhBody.retryAfter > 0 &&
      /\b\d+\s+(second|seconds|minute|minutes)\b/i.test(String(eleventhBody.error ?? "")),
    JSON.stringify(eleventhBody),
  );

  // 9 right and 10 wrong in mixed order, then a right one: refused
  const mixedCards = await seedCards("MIXD", 12);
  // Order: R, W, W, R, R, W, R, W, W, R, W, R, R, W, W, R, W, R, W (9 right and 10 wrong)
  const plan = ["R", "W", "W", "R", "R", "W", "R", "W", "W", "R", "W", "R", "R", "W", "W", "R", "W", "R", "W"];
  let rIdx = 0;
  let wIdx = 0;
  let mixedRightsOk = 0;
  let mixedWrongs400 = 0;
  for (const step of plan) {
    if (step === "R") {
      const r = await postRedeem(mixedCards[rIdx++].code, "203.0.113.23");
      if (r.status === 200) mixedRightsOk += 1;
    } else {
      wIdx += 1;
      const r = await postRedeem(`NOPE${String(wIdx).padStart(4, "0")}XXXX`, "203.0.113.23");
      if (r.status === 400) mixedWrongs400 += 1;
    }
  }
  const afterMixedRight = await postRedeem(mixedCards[9].code, "203.0.113.23");
  eq(
    "redeem-access-code: 9 right and 10 wrong in mixed order, then a right one: 9 right pass, next right refused",
    { mixedRightsOk, mixedWrongs400, nextRight: afterMixedRight.status },
    { mixedRightsOk: 9, mixedWrongs400: 10, nextRight: 429 },
  );

  // Concurrent wrong tries from one address: at most 10 reach the database
  await seedCards("CONC", 2);
  codeLookups = 0;
  const burstWrongs = await Promise.all(
    Array.from({ length: 15 }, (_, i) => postRedeem(`BADX${String(i + 1).padStart(4, "0")}QQQQ`, "203.0.113.24")),
  );
  eq(
    "redeem-access-code: 15 concurrent wrong codes check at most 10 and refuse 5",
    { lookups: codeLookups, status400: burstWrongs.filter((r) => r.status === 400).length, status429: burstWrongs.filter((r) => r.status === 429).length },
    { lookups: 10, status400: 10, status429: 5 },
  );
}

// ---------------------------------------------------------------------------
// 3. parent-link-signup: right links are free; wrong tries stop at 10 in 10 minutes
// ---------------------------------------------------------------------------
console.log("\n3. parent-link-signup at the shared school address");
function seedParentLinks(count) {
  reportLinks.clear();
  parentPins.clear();
  knownDevices.clear();
  const list = [];
  for (let i = 1; i <= count; i++) {
    const token = `${String(i).padStart(8, "0")}${"abcdef0123456789abcdef01"}`;
    const device = `${String(i).padStart(8, "0")}${"1234567890abcdef12345678"}`;
    const student_id = UUID(100 + ((i - 1) % 35));
    const user_id = `family-${i}`;
    const full_name = `${NAMES[(i - 1) % NAMES.length]}`;
    reportLinks.set(token, { student_id, full_name, user_id });
    list.push({ token, device, student_id, user_id, pin: "4071" });
  }
  return list;
}

const postParentOpen = (payload, addr) =>
  parentLinkSignup(
    new Request("http://x/functions/v1/parent-link-signup", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": addr },
      body: JSON.stringify({ action: "open", ...payload }),
    }),
  );

{
  // 30 families at one address, full two-tap sign-up (tap 1 asks set_pin, tap 2 sets PIN and signs in): 60 requests, all 30 sign in
  const fam30 = seedParentLinks(30);
  let fam30SignedIn = 0;
  for (const f of fam30) {
    const step1 = await postParentOpen({ token: f.token, device: f.device }, "203.0.113.30");
    const b1 = await step1.json();
    if (step1.status === 401 && b1.why === "set_pin") {
      const step2 = await postParentOpen({ token: f.token, device: f.device, new_pin: f.pin }, "203.0.113.30");
      if (step2.status === 200) fam30SignedIn += 1;
    }
  }
  eq("parent-link-signup: 30 families at one address, two-tap PIN sign-up: all 30 pass", fam30SignedIn, 30);

  // 10 wrong links, then a right link: refused
  const [rightFam] = seedParentLinks(1);
  const badDevice = "fedcba9876543210fedcba9876543210";
  for (let i = 1; i <= 10; i++) {
    const badToken = `ffffffff${String(i).padStart(8, "0")}abcdef0123456789`;
    await postParentOpen({ token: badToken, device: badDevice }, "203.0.113.31");
  }
  const lookupsBefore11 = linkLookups;
  const rightAfter10Bad = await postParentOpen({ token: rightFam.token, device: rightFam.device, new_pin: "4071" }, "203.0.113.31");
  const rightAfter10Body = await rightAfter10Bad.json();
  eq(
    "parent-link-signup: 10 wrong links, then a right one: refused before lookup",
    { status: rightAfter10Bad.status, extraLookups: linkLookups - lookupsBefore11 },
    { status: 429, extraLookups: 0 },
  );
  ok(
    "parent-link-signup refusal says how long to wait",
    typeof rightAfter10Body.retryAfter === "number" &&
      rightAfter10Body.retryAfter > 0 &&
      /\b\d+\s+(second|seconds|minute|minutes)\b/i.test(String(rightAfter10Body.error ?? "")),
    JSON.stringify(rightAfter10Body),
  );

  // 9 right sign-ups and 10 wrong tries (mixing wrong links and wrong 4-digit PINs) in mixed order, then a right one: refused
  const mixedFam = seedParentLinks(12);
  const mixPlan = ["R", "WL", "R", "WP", "WL", "R", "R", "WP", "WL", "R", "WP", "R", "WL", "R", "WP", "R", "WL", "R", "WP"];
  // 9 R, 5 WL (wrong link), 5 WP (wrong PIN on an account that already has a PIN) = 9 right, 10 wrong
  let mfIdx = 0;
  let wlIdx = 0;
  let mixedFamOk = 0;
  let mixedFamWrong = 0;
  for (const step of mixPlan) {
    if (step === "R") {
      const f = mixedFam[mfIdx++];
      const r = await postParentOpen({ token: f.token, device: f.device, new_pin: f.pin }, "203.0.113.32");
      if (r.status === 200) mixedFamOk += 1;
    } else if (step === "WL") {
      wlIdx += 1;
      const badToken = `eeeeeeee${String(wlIdx).padStart(8, "0")}abcdef0123456789`;
      const r = await postParentOpen({ token: badToken, device: badDevice }, "203.0.113.32");
      if (r.status === 404) mixedFamWrong += 1;
    } else {
      // Wrong PIN on a new phone for family #1 (resetting per-account fails below 5 so we test the address count across families)
      const target = mixedFam[wlIdx % Math.max(1, mfIdx)];
      const newPhone = `99999999${String(++wlIdx).padStart(8, "0")}1234567890abcdef`;
      const r = await postParentOpen({ token: target.token, device: newPhone, pin: "9081" }, "203.0.113.32");
      if (r.status === 401) mixedFamWrong += 1;
    }
  }
  const afterMixedFam = await postParentOpen(
    { token: mixedFam[9].token, device: mixedFam[9].device, new_pin: mixedFam[9].pin },
    "203.0.113.32",
  );
  eq(
    "parent-link-signup: 9 right and 10 wrong (links + PINs) in mixed order, then a right one: refused",
    { mixedFamOk, mixedFamWrong, nextRight: afterMixedFam.status },
    { mixedFamOk: 9, mixedFamWrong: 10, nextRight: 429 },
  );

  // Concurrent 15 wrong links from one address: at most 10 reach parent_link_signup_look
  seedParentLinks(1);
  linkLookups = 0;
  const burstLinks = await Promise.all(
    Array.from({ length: 15 }, (_, i) =>
      postParentOpen({ token: `dddddddd${String(i + 1).padStart(8, "0")}abcdef0123456789`, device: badDevice }, "203.0.113.33"),
    ),
  );
  eq(
    "parent-link-signup: 15 concurrent wrong links check at most 10 and refuse 5",
    { lookups: linkLookups, status404: burstLinks.filter((r) => r.status === 404).length, status429: burstLinks.filter((r) => r.status === 429).length },
    { lookups: 10, status404: 10, status429: 5 },
  );
}

// ---------------------------------------------------------------------------
// 4. Rendered pages show how long to wait in plain words from the real 429 responses
// ---------------------------------------------------------------------------
console.log("\n4. pages show how long to wait in plain words");

function makeDomWindow(url) {
  const dom = new JSDOM('<div id="app"></div>', { url, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  Object.assign(w, { TextEncoder, TextDecoder, AbortSignal, AbortController, Headers, Request, Response });
  return w;
}

async function waitUntil(fn, ms = 4000) {
  const start = realNow();
  while (realNow() - start < ms) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
  return null;
}

// 4a. ClaimAccess (/claim) fed the real 429 Response from redeem-access-code (7 minutes left, and 25 seconds left)
{
  await seedCards("PAGE", 1);
  const baseT = clock;
  for (let i = 1; i <= 10; i++) await postRedeem(`PAGEBAD${String(i).padStart(3, "0")}`, "203.0.113.40");
  clock = baseT + 3 * 60_000 + 10_000; // ~7 minutes remaining
  const real429SevenMin = await postRedeem("PAGE0001ABCD", "203.0.113.40");
  clock = baseT + 9 * 60_000 + 35_000; // 25 seconds remaining
  const real429Seconds = await postRedeem("PAGE0001ABCD", "203.0.113.40");
  clock = baseT + 11 * 60_000;

  async function renderClaimWith(resp) {
    const cloned = resp.clone();
    const out = await build({
      absWorkingDir: repo,
      bundle: true,
      write: false,
      format: "iife",
      jsx: "automatic",
      logLevel: "silent",
      alias: { "@": "./src" },
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
      loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
      plugins: [
        {
          name: "fakes",
          setup(b) {
            b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, (a) => ({ path: a.path, namespace: "fake" }));
            b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
              loader: "js",
              contents: `export const supabase = {
                functions: { invoke: async () => window.__claimInvoke() },
                auth: { signInWithPassword: async () => ({ error: null }) },
              };`,
            }));
          },
        },
      ],
      stdin: {
        resolveDir: repo,
        loader: "tsx",
        contents: `
          import { createRoot } from "react-dom/client";
          import { MemoryRouter } from "react-router-dom";
          import ClaimAccess from "@/pages/ClaimAccess";
          createRoot(document.getElementById("app")).render(<MemoryRouter initialEntries={["/claim"]}><ClaimAccess /></MemoryRouter>);
        `,
      },
    });
    const w = makeDomWindow("https://hec.example.test/claim");
    w.__claimInvoke = async () => {
      const err = new Error("Edge Function returned a non-2xx status code");
      err.name = "FunctionsHttpError";
      err.context = cloned;
      return { data: null, error: err };
    };
    w.eval(out.outputFiles[0].text);
    const doc = w.document;
    await waitUntil(() => doc.querySelector("#code"));
    const setVal = (sel, val) => {
      const el = doc.querySelector(sel);
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set.call(el, val);
      el.dispatchEvent(new w.Event("input", { bubbles: true }));
      el.dispatchEvent(new w.Event("change", { bubbles: true }));
    };
    setVal("#code", "RUBY1-23456");
    setVal("#password", "maple-tree-9");
    setVal("#confirm", "maple-tree-9");
    doc.querySelector('button[type="submit"]').click();
    const alert = await waitUntil(() => doc.querySelector('[role="alert"]'));
    return alert?.textContent ?? "";
  }

  const claim7Text = await renderClaimWith(real429SevenMin);
  ok(
    "ClaimAccess shows how many minutes to wait in plain English and Vietnamese",
    /Wait 7 minutes/i.test(claim7Text) && /7 phút/.test(claim7Text),
    claim7Text,
  );
  const claim25Text = await renderClaimWith(real429Seconds);
  ok(
    "ClaimAccess shows a sub-minute wait in plain words too",
    /Wait 25 seconds/i.test(claim25Text) && /25 giây/.test(claim25Text),
    claim25Text,
  );
}

// 4b. ParentSignup (/r/:token) fed the real 429 Response from parent-link-signup (7 minutes left)
{
  const [f] = seedParentLinks(1);
  const baseT = clock;
  for (let i = 1; i <= 10; i++) {
    await postParentOpen({ token: `cccccccc${String(i).padStart(8, "0")}abcdef0123456789`, device: f.device }, "203.0.113.41");
  }
  clock = baseT + 3 * 60_000 + 10_000; // ~7 minutes remaining
  const realParent429 = await postParentOpen({ token: f.token, device: f.device }, "203.0.113.41");
  clock = baseT + 11 * 60_000;

  const out = await build({
    absWorkingDir: repo,
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": JSON.stringify({ VITE_SUPABASE_PUBLISHABLE_KEY: "anon-key" }) },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
    plugins: [
      {
        name: "fakes",
        setup(b) {
          b.onResolve(
            { filter: /^@\/(integrations\/supabase\/client|hooks\/useAuth|contexts\/StudentProfileContext|lib\/supabaseUrl)$/ },
            (a) => ({ path: a.path, namespace: "fake" }),
          );
          b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => {
            if (a.path.endsWith("useAuth")) return { loader: "js", contents: "export const useAuth = () => ({ user: null, role: null, loading: false });" };
            if (a.path.endsWith("StudentProfileContext")) return { loader: "js", contents: "export const useStudentProfile = () => ({ setStudentId: () => {} });" };
            if (a.path.endsWith("supabaseUrl")) return { loader: "js", contents: 'export const getSupabaseBaseUrl = () => "https://hec.example.test";' };
            return { loader: "js", contents: "export const supabase = { auth: { verifyOtp: async () => ({ error: null }) } };" };
          });
        },
      },
    ],
    stdin: {
      resolveDir: repo,
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { MemoryRouter } from "react-router-dom";
        import { ParentSignup } from "@/components/parent/ParentSignup";
        createRoot(document.getElementById("app")).render(
          <MemoryRouter><ParentSignup token="${f.token}" name="Ruby" /></MemoryRouter>
        );
      `,
    },
  });
  const w = makeDomWindow(`https://hec.example.test/r/${f.token}`);
  w.fetch = async () => realParent429.clone();
  w.eval(out.outputFiles[0].text);
  const doc = w.document;
  const openBtn = await waitUntil(() => [...doc.querySelectorAll("button")].find((b) => /Open the app/i.test(b.textContent ?? "")));
  openBtn?.click();
  const alert = await waitUntil(() => doc.querySelector('[role="alert"]'));
  const parentText = alert?.textContent ?? "";
  ok(
    "ParentSignup shows how many minutes to wait in plain English and Vietnamese",
    /try again in 7 minutes/i.test(parentText) && /7 phút/.test(parentText),
    parentText,
  );
}

// 4c. AttendanceDrawer (teacher register) fed the real 429 Response from mark-attendance (42 seconds left)
{
  const baseT = clock;
  for (let i = 1; i <= 40; i++) {
    await markAttendance(
      new Request("http://x/functions/v1/mark-attendance", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.42", Authorization: "Bearer teacher-7" },
        body: JSON.stringify({ sessionId: LESSON, studentId: UUID(101), status: "Present" }),
      }),
    );
  }
  clock = baseT + 18_000; // 42 seconds remaining in the 1-minute window
  const realMark429 = await markAttendance(
    new Request("http://x/functions/v1/mark-attendance", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.42", Authorization: "Bearer teacher-7" },
      body: JSON.stringify({ sessionId: LESSON, studentId: UUID(101), status: "Present" }),
    }),
  );
  clock = baseT + 65_000;

  const out = await build({
    absWorkingDir: repo,
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": JSON.stringify({ DEV: false, PROD: true, MODE: "test" }) },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
    plugins: [
      {
        name: "fakes",
        setup(b) {
          const stubs = {
            "@/integrations/supabase/client": `
              const kids = [{ id: "${UUID(101)}", full_name: "Ruby", status: "Present" }, { id: "${UUID(102)}", full_name: "Leo", status: "Present" }];
              export const supabase = {
                auth: { getUser: async () => ({ data: { user: { id: "teacher-7" } }, error: null }) },
                from: (table) => {
                  const data =
                    table === "enrollments" ? kids.map((k) => ({ student_id: k.id, start_date: "2026-01-01", end_date: null, allowed_days: null, students: { id: k.id, full_name: k.full_name, avatar_url: null } })) :
                    table === "attendance" ? kids.map((k) => ({ student_id: k.id, status: k.status, notes: null, marked_by: "teacher-7" })) :
                    [];
                  const q = { select: () => q, eq: () => q, lte: () => q, or: () => q, order: () => q, in: () => q, maybeSingle: async () => ({ data: data[0] ?? null, error: null }), then: (r) => Promise.resolve({ data, error: null }).then(r) };
                  return q;
                },
                rpc: async () => ({ data: [], error: null }),
                functions: { invoke: async () => window.__markInvoke() },
                channel: () => ({ on() { return this; }, subscribe() { return this; } }),
                removeChannel: async () => "ok",
              };
            `,
            "@/hooks/useAuth": `export const useAuth = () => ({ role: "teacher", user: { id: "teacher-7" }, loading: false });`,
            "@/hooks/useIvory": `import { createContext } from "react"; export const IvoryContext = createContext(true); export const useIvory = () => true;`,
            "@/components/teacher/day/registerWindow": `export const registerWindow = () => ({ isOpen: true, notYet: false }); export const opensAtLabel = () => "";`,
            "@/components/lessonReports/LessonPhotoCapture": "export default () => null;",
            "@/components/admin/ParticipationPoints": "export const ParticipationPoints = () => null;",
            "@/components/admin/session-guard/GuardDialog": "export const PayGuardDialog = () => null;",
          };
          b.onResolve({ filter: /^@\// }, (a) => (a.path in stubs ? { path: a.path, namespace: "fake" } : undefined));
          b.onResolve({ filter: /^\.\.\/SessionActionsModal$/ }, () => ({ path: "modal", namespace: "fake" }));
          b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({
            loader: "tsx",
            resolveDir: repo,
            contents: a.path === "modal" ? "export const SessionActionsModal = () => null;" : stubs[a.path],
          }));
        },
      },
    ],
    stdin: {
      resolveDir: repo,
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { MemoryRouter } from "react-router-dom";
        import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
        import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
        const lesson = { id: "${LESSON}", class_id: "${CLASS}", class_name: "Sunflowers", date: "2027-01-04", start_time: "17:00:00", end_time: "18:30:00", status: "Scheduled" };
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
        createRoot(document.getElementById("app")).render(
          <QueryClientProvider client={client}><MemoryRouter><AttendanceDrawer session={lesson} onClose={() => {}} /></MemoryRouter></QueryClientProvider>
        );
      `,
    },
  });
  const w = makeDomWindow("https://hec.example.test/teacher/attendance");
  w.__markInvoke = async () => {
    const err = new Error("Edge Function returned a non-2xx status code");
    err.name = "FunctionsHttpError";
    err.context = realMark429.clone();
    return { data: null, error: err };
  };
  w.eval(out.outputFiles[0].text);
  const doc = w.document;
  await waitUntil(() => doc.querySelectorAll("[data-student-id]").length === 2);
  const saveBtn = [...doc.querySelectorAll("button")].find((b) => /Save the register/i.test(b.textContent ?? ""));
  saveBtn?.click();
  const alert = await waitUntil(() => doc.querySelector('[role="alert"]'));
  const regText = alert?.textContent ?? "";
  ok(
    "AttendanceDrawer shows how many seconds to wait in plain words",
    /42 seconds/i.test(regText) && !/non-2xx/i.test(regText),
    regText,
  );
}

// 4d. Tuition (/tuition) and TuitionCard fed the real 429 Response from calculate-tuition (42 seconds left)
{
  const baseT = clock;
  for (let i = 1; i <= 40; i++) {
    await calculateTuition(
      new Request("http://x/functions/v1/calculate-tuition", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.43", Authorization: "Bearer family-40" },
        body: JSON.stringify({ studentId: UUID(139), month: "2027-01" }),
      }),
    );
  }
  clock = baseT + 18_000; // 42 seconds remaining
  const realTuition429 = await calculateTuition(
    new Request("http://x/functions/v1/calculate-tuition", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.43", Authorization: "Bearer family-40" },
      body: JSON.stringify({ studentId: UUID(139), month: "2027-01" }),
    }),
  );
  clock = baseT + 65_000;

  const out = await build({
    absWorkingDir: repo,
    bundle: true,
    write: false,
    format: "iife",
    jsx: "automatic",
    logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
    plugins: [
      {
        name: "fakes",
        setup(b) {
          const stubs = {
            "@/components/Layout": "export default ({ children }) => <main>{children}</main>;",
            "@/components/admin/AdminTuitionList": "export const AdminTuitionList = () => null;",
            "@/components/admin/SmartFamilyPaymentModal": "export const SmartFamilyPaymentModal = () => null;",
            "@/components/invoice/InvoiceDownloadButton": "export const InvoiceDownloadButton = () => null;",
            "@/hooks/useAuth": `export const useAuth = () => ({ user: { id: "family-40" }, role: "family", loading: false });`,
            "@/contexts/StudentProfileContext": `export const useStudentProfile = () => ({ studentId: "${UUID(139)}", setStudentId: () => {} });`,
            "@/components/family/useFamilyRoster": `export const useFamilyRoster = () => ({ roster: { status: "ready", ids: ["${UUID(139)}"] }, kids: [{ id: "${UUID(139)}", full_name: "Ruby", date_of_birth: null }], live: true, expected: 1, retry: () => {}, retrying: false });`,
            "@/components/family/tuition/useLeftChildren": `export const leftKnownFor = () => false; export const useLeftChildren = () => ({ data: { students: [], bills: [] }, isError: false, isFetching: false, refetch: async () => {} });`,
            "@/components/family/tuition/useLessonMarks": `export const useLessonMarks = () => ({ status: "ready", marks: new Map() });`,
            "@/integrations/supabase/client": `export const supabase = { functions: { invoke: async () => window.__tuitionInvoke() } };`,
          };
          b.onResolve({ filter: /^@\// }, (a) => (a.path in stubs ? { path: a.path, namespace: "fake" } : undefined));
          b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ loader: "tsx", resolveDir: repo, contents: stubs[a.path] }));
        },
      },
    ],
    stdin: {
      resolveDir: repo,
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { MemoryRouter } from "react-router-dom";
        import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
        import Tuition from "@/pages/Tuition";
        import { TuitionCard } from "@/components/student/TuitionCard";
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
        createRoot(document.getElementById("app")).render(
          <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={["/tuition?month=2027-01"]}>
              <div id="tuition-page"><Tuition /></div>
              <div id="tuition-card"><TuitionCard studentId="${UUID(139)}" /></div>
            </MemoryRouter>
          </QueryClientProvider>
        );
      `,
    },
  });
  const w = makeDomWindow("https://hec.example.test/tuition?month=2027-01");
  w.__tuitionInvoke = async () => {
    const err = new Error("Edge Function returned a non-2xx status code");
    err.name = "FunctionsHttpError";
    err.context = realTuition429.clone();
    return { data: null, error: err };
  };
  w.eval(out.outputFiles[0].text);
  const doc = w.document;
  await waitUntil(() => /could not be loaded/i.test(doc.querySelector("#tuition-page")?.textContent ?? ""));
  const pageText = doc.querySelector("#tuition-page")?.textContent ?? "";
  const cardText = doc.querySelector("#tuition-card")?.textContent ?? "";
  ok(
    "Tuition page shows how long to wait in plain English and Vietnamese",
    /42 seconds/i.test(pageText) && /42 giây/.test(pageText),
    pageText,
  );
  ok(
    "TuitionCard shows how long to wait in plain words",
    /42 seconds/i.test(cardText) && !/non-2xx/i.test(cardText),
    cardText,
  );
}

// ---------------------------------------------------------------------------
// 5. docs/OWN_SERVER_SWITCH.md records the sign-in setting and what happens at 150 in 5 minutes
// ---------------------------------------------------------------------------
console.log("\n5. docs/OWN_SERVER_SWITCH.md documents sign-in at the shared address");
{
  const doc = readFileSync(join(repo, "docs/OWN_SERVER_SWITCH.md"), "utf8");
  ok(
    "OWN_SERVER_SWITCH.md names GOTRUE_RATE_LIMIT_TOKEN_REFRESH and 150 in 5 minutes and the 429 outcome",
    doc.includes("GOTRUE_RATE_LIMIT_TOKEN_REFRESH") &&
      /\b150\b/.test(doc) &&
      /5 minutes/i.test(doc) &&
      /\b429\b/.test(doc),
  );
}

Date.now = realNow;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
