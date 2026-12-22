// Lesson pack Zalo PDF & unsubmitted homework pack suite (owner, 22 Dec 2026):
//   1. Server-side lesson-pack-paper.ts matches src/lib/lessonPack/paper.ts (cover, run sheet, key, recall sheets,
//      optional unsubmitted homework sheets, spares; zero answers on student sheets).
//   2. Bundled Be Vietnam Pro TTF fonts exist in public/lesson-pack/fonts/ with valid TrueType headers.
//   3. buildLessonPackPdf enforces the eco 1-sheet (2 A4 pages max) cap per student recall sheet and per optional
//      homework sheet, pads odd-page documents in 2-sided mode so every child starts on a fresh physical sheet (odd
//      PDF recto page), omits padding in 1-sided mode, and leaks zero teacher answers to student pages.
//   4. The real supabase/functions/zalo-bot/index.ts edge function sends the printable PDF directly via Zalo sendFile
//      (multipart/form-data) on evening notifications and missed-print alerts, sends plain sendMessage when already
//      printed, caches PDF builds across teacher + TA of the same session, and falls back to sendMessage on 400.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const work = mkdtempSync(join(tmpdir(), "lesson-pack-pdf-test-"));

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

// ---- 1. Bundled Vietnamese TTF fonts ----
console.log("1. bundled Vietnamese TTF fonts");
for (const name of ["BeVietnamPro-Regular.ttf", "BeVietnamPro-Bold.ttf"]) {
  const p = join(repo, "public", "lesson-pack", "fonts", name);
  const st = statSync(p, { throwIfNoEntry: false });
  ok(`${name} exists and is > 100 KB`, !!st && st.size > 100_000, st ? `${st.size} bytes` : "missing");
  const magic = st ? readFileSync(p).subarray(0, 4).toString("hex") : "";
  ok(`${name} has a valid TrueType header`, magic === "00010000" || magic === "4f54544f", magic);
}

// ---- Stubs for esm.sh remote modules (pdf-lib, fontkit, supabase-js) ----
const pdfStubPath = join(work, "pdf-lib-stub.mjs");
writeFileSync(pdfStubPath, `
export const StandardFonts = { Helvetica: "Helvetica", HelveticaBold: "HelveticaBold" };
export const rgb = (r, g, b) => ({ r, g, b });

globalThis.__pdfLogs = globalThis.__pdfLogs || [];

export class PDFDocument {
  static async create() { return new PDFDocument(); }
  constructor() {
    this.pages = [];
    this.title = "";
    this.fontkitRegistered = false;
    this.embeddedCustomFonts = 0;
  }
  setTitle(t) { this.title = t; }
  setProducer() {}
  setCreator() {}
  registerFontkit(fk) { if (fk) this.fontkitRegistered = true; }
  async embedFont(src) {
    if (src instanceof Uint8Array) this.embeddedCustomFonts++;
    return {
      widthOfTextAtSize(str, size) { return Array.from(String(str ?? "")).length * size * 0.5; },
    };
  }
  async embedJpg() { return { width: 100, height: 75 }; }
  async embedPng() { return { width: 100, height: 75 }; }
  addPage([w, h]) {
    const p = {
      width: w, height: h, texts: [], lines: 0, rects: 0, circles: 0, images: 0,
      drawText(t, opts) { this.texts.push({ text: String(t), ...opts }); },
      drawLine() { this.lines++; },
      drawRectangle() { this.rects++; },
      drawCircle() { this.circles++; },
      drawImage() { this.images++; },
    };
    this.pages.push(p);
    return p;
  }
  getPageCount() { return this.pages.length; }
  async save() {
    globalThis.__pdfLogs.push(this);
    const header = "%PDF-1.7\\n" + JSON.stringify({ pages: this.pages.length, customFonts: this.embeddedCustomFonts });
    return new TextEncoder().encode(header);
  }
}
`);

const fontkitStubPath = join(work, "fontkit-stub.mjs");
writeFileSync(fontkitStubPath, `export default { name: "fontkit-stub" };`);

const sbStubPath = join(work, "supabase-stub.mjs");
writeFileSync(sbStubPath, `
export function createClient() {
  return globalThis.__fakeSupabase;
}
`);

const stubPlugin = {
  name: "esm-stubs",
  setup(b) {
    b.onResolve({ filter: /^@\// }, (args) => ({
      path: resolve(repo, "src", args.path.slice(2)) + (/\.[a-z]+$/i.test(args.path) ? "" : ".ts"),
    }));
    b.onResolve({ filter: /^https:\/\/esm\.sh\/pdf-lib/ }, () => ({ path: pdfStubPath }));
    b.onResolve({ filter: /^https:\/\/esm\.sh\/@pdf-lib\/fontkit/ }, () => ({ path: fontkitStubPath }));
    b.onResolve({ filter: /^https:\/\/esm\.sh\/@supabase\/supabase-js/ }, () => ({ path: sbStubPath }));
  },
};

async function bundleModule(entry, outName) {
  const outfile = join(work, outName);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    plugins: [stubPlugin],
  });
  return await import(pathToFileURL(outfile).href);
}

const clientPaper = await bundleModule(join(repo, "src/lib/lessonPack/paper.ts"), "client-paper.mjs");
const clientRunSheet = await bundleModule(join(repo, "src/lib/lessonPack/runSheet.ts"), "client-runsheet.mjs");
const serverPaper = await bundleModule(join(repo, "supabase/functions/_lib/lesson-pack-paper.ts"), "server-paper.mjs");
const serverPdf = await bundleModule(join(repo, "supabase/functions/_lib/lesson-pack-pdf.ts"), "server-pdf.mjs");
const __pdfLogs = globalThis.__pdfLogs;

// ---- 2. Client / Server pile parity & max 2 papers per student ----
console.log("\n2. client/server pile parity & unsubmitted homework sheets");
const QUIZ_12 = Array.from({ length: 11 }, (_, i) => ({
  id: `q${i + 1}`,
  kind: i < 5 ? "choice" : i < 8 ? "fix" : "transform",
  prompt: i < 5
    ? `Question ${i + 1}: Yesterday we ___ at the museum with our classmates.`
    : `Find the mistake in sentence ${i + 1}: She go to school every morning.`,
  options: i < 5 ? ["visited", "visit", "visits", "visiting"] : undefined,
  start: i >= 8 ? "Does she" : undefined,
  answer: `SECRET_ANSWER_${i + 1}`,
  explain: `SECRET_EXPLAIN_${i + 1}`,
})).concat([
  {
    id: "q12",
    kind: "write",
    prompt: "Write a short paragraph about your favourite musical instrument and why you enjoy playing or listening to it.",
    frames: ["My favourite instrument is ...", "It sounds ..."],
    min_words: 50,
    min_sentences: 5,
    checks: [{ label: "Uses adjectives" }, { label: "Checks verb tense" }],
    answer: "SECRET_MODEL_PARAGRAPH",
    explain: "SECRET_RUBRIC_NOTE",
  },
]);

const SAMPLE_DATA = {
  session: {
    id: "11111111-1111-4111-8111-111111111111",
    class_id: "cls-1",
    date: "2026-12-11",
    start_time: "17:30:00",
    end_time: "19:00:00",
    status: "Scheduled",
    class_name: "Venus",
    curriculum: "Oxford Discover 2nd edition, Level 3",
    teacher_name: "Victor",
  },
  staff: [{ name: "Victor", teacher: true }, { name: "Phuong An", teacher: false }],
  roster: [
    { id: "s1", name: "Nguyễn Linh", new: false },
    { id: "s2", name: "Trần Bảo", new: true },
    { id: "s3", name: "Lê Chi", new: false },
  ],
  away: [],
  prev: {
    session_id: "prev-1",
    date: "2026-12-08",
    report_id: "rep-1",
    why: null,
    lesson: { title: "Instruments Around the World" },
    gaps: [{ issue: "Past simple irregular verbs", suggestion: "Quick warm-up drill" }],
    homework: { id: "hw-quiz", title: "Review quiz" },
    quiz: QUIZ_12,
    done: ["s1"],
    assigned_homeworks: [
      {
        id: "hw-written-1",
        title: "Unit 12 Writing Homework",
        body: Array.from({ length: 10 }, (_, k) => `<p>Task ${k + 1}: Write a complete comparison sentence using vocabulary from Unit 12.</p>`).join("") +
          "<ul><li>Underline every adjective</li><li>Check capital letters and full stops</li></ul>",
        due_date: "2026-12-11",
        student_ids: ["s1", "s2", "s3"],
        done: ["s1", "s3"], // s1 and s3 submitted on the app; ONLY s2 did not!
        files: [{ file_name: "unit12-sheet.pdf", storage_key: "cls-1/unit12.pdf" }],
      },
    ],
  },
  deck: { chosen: null, this_lesson: null, taught: null, opened: null },
  print: { state: "none", detail: {} },
  settings: { print_mode: "ask", print_minutes_before: 30, spare_copies: 1, two_sided: true, run_sheet_on_paper: true, site_base: "https://user.hanoienglish.com" },
};

const rs = clientRunSheet.buildRunSheet(SAMPLE_DATA, null, { deckId: null, why: "none" });
const cPile = clientPaper.buildPile(SAMPLE_DATA, rs, { spare: 1, runSheetOnPaper: true });
const sPile = serverPaper.buildPile(SAMPLE_DATA, rs, { spare: 1, runSheetOnPaper: true });

ok("client and server buildPile produce identical document count and roles",
  JSON.stringify(cPile.docs.map((d) => [d.role, d.variant, d.title])) ===
  JSON.stringify(sPile.docs.map((d) => [d.role, d.variant, d.title])));
ok("s1 and s3 get 1 sheet (recall only); s2 gets 2 sheets (recall + unsubmitted homework)",
  JSON.stringify(sPile.docs.map((d) => `${d.role}:${d.material.studentName ?? ""}`)) ===
  JSON.stringify([
    "cover:",
    "run-sheet:",
    "key:",
    "sheet:Nguyễn Linh",
    "sheet:Trần Bảo",
    "homework:Trần Bảo",
    "sheet:Lê Chi",
    "spare:",
  ]));

// ---- 3. Duplex & Eco 1-sheet-per-doc PDF generation ----
console.log("\n3. eco 1-sheet cap & duplex alignment in buildLessonPackPdf");
__pdfLogs.length = 0;
const regFont = readFileSync(join(repo, "public", "lesson-pack", "fonts", "BeVietnamPro-Regular.ttf"));
const boldFont = readFileSync(join(repo, "public", "lesson-pack", "fonts", "BeVietnamPro-Bold.ttf"));

// Render each student document individually first to verify its raw page count is <= 2 (1 physical sheet front & back).
for (const doc of sPile.docs.filter((d) => d.role === "sheet" || d.role === "homework" || d.role === "spare")) {
  __pdfLogs.length = 0;
  const singlePdf = await serverPdf.buildLessonPackPdf([doc], { className: "Venus", date: "2026-12-11" }, {
    twoSided: true, fontRegular: regFont, fontBold: boldFont, offline: true,
  });
  ok(`${doc.role} (${doc.material.studentName ?? "spare"}) fits on 1 physical sheet (<= 2 PDF pages, got ${singlePdf.pages})`,
    singlePdf.pages >= 1 && singlePdf.pages <= 2 && singlePdf.physicalSheets === 1);
  const allStudentText = __pdfLogs[0].pages.flatMap((p) => p.texts.map((t) => t.text)).join(" ");
  ok(`${doc.role} (${doc.material.studentName ?? "spare"}) leaks zero teacher answers`,
    !/SECRET_ANSWER|SECRET_EXPLAIN|SECRET_MODEL|SECRET_RUBRIC/.test(allStudentText));
}

// Render the full combined pile in 2-sided mode: every document MUST start on a 0-based EVEN page index (1-based ODD recto page)!
__pdfLogs.length = 0;
const fullDuplex = await serverPdf.buildLessonPackPdf(sPile.docs, { className: "Venus", date: "2026-12-11" }, {
  twoSided: true, fontRegular: regFont, fontBold: boldFont, offline: true,
});
const duplexDoc = __pdfLogs[0];
ok("custom Vietnamese TTF fonts are registered & embedded", duplexDoc.fontkitRegistered && duplexDoc.embeddedCustomFonts === 2);
ok("PDF filename is clean", fullDuplex.fileName === "HEC-Venus-2026-12-11-pack.pdf", fullDuplex.fileName);

// Find every page index that carries the top-of-document header ("HAPPY ENGLISH CLUB")
const docStartIndices = duplexDoc.pages
  .map((p, idx) => (p.texts.some((t) => t.text === "HAPPY ENGLISH CLUB") ? idx : -1))
  .filter((idx) => idx >= 0);
ok("every document in the pile rendered its header", docStartIndices.length === sPile.docs.length, JSON.stringify(docStartIndices));
ok("in 2-sided mode every document starts on an odd 1-based recto page (0-based even index) so two children never share a paper",
  docStartIndices.every((idx) => idx % 2 === 0), JSON.stringify(docStartIndices));

// Verify 1-sided mode adds zero blank padding pages
__pdfLogs.length = 0;
await serverPdf.buildLessonPackPdf(sPile.docs, { className: "Venus", date: "2026-12-11" }, {
  twoSided: false, fontRegular: regFont, fontBold: boldFont, offline: true,
});
const singleSidedDoc = __pdfLogs[0];
ok("in 1-sided mode no blank verso pages are added",
  singleSidedDoc.pages.every((p) => p.texts.length > 0));

// ---- 4. Real zalo-bot edge function sendFile delivery, caching, and fallback ----
console.log("\n4. zalo-bot edge function direct PDF delivery via sendFile");
let servedHandler = null;
globalThis.Deno = {
  serve(fn) { servedHandler = fn; },
  env: {
    get(k) {
      if (k === "SUPABASE_URL") return "https://example.supabase.co";
      if (k === "SUPABASE_SERVICE_ROLE_KEY") return "svc-key";
      return undefined;
    },
  },
};

await bundleModule(join(repo, "supabase/functions/zalo-bot/index.ts"), "zalo-bot-fn.mjs");
ok("zalo-bot registers its Deno.serve handler", typeof servedHandler === "function");

const zaloCalls = [];
let rejectNextSendFile = false;
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("/lesson-pack/fonts/BeVietnamPro-Regular.ttf")) return new Response(regFont, { status: 200 });
  if (u.includes("/lesson-pack/fonts/BeVietnamPro-Bold.ttf")) return new Response(boldFont, { status: 200 });
  if (u.includes("/lesson-pack/catalog.json")) return new Response(JSON.stringify({ v: 1, books: [] }), { status: 200, headers: { "content-type": "application/json" } });
  if (u.startsWith("https://bot-api.zaloplatforms.com/bot")) {
    const method = u.split("/").pop();
    if (method === "sendFile" && init.body instanceof FormData) {
      const file = init.body.get("file");
      const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
      zaloCalls.push({
        method,
        chat_id: init.body.get("chat_id"),
        file_name: init.body.get("file_name"),
        caption: init.body.get("caption"),
        pdfSize: bytes.byteLength,
        pdfHeader: new TextDecoder().decode(bytes.subarray(0, 8)),
      });
      if (rejectNextSendFile) {
        rejectNextSendFile = false;
        return new Response(JSON.stringify({ ok: false, error_code: 400, description: "file not supported" }), { status: 400, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ ok: true, result: { message_id: "m1" } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    const parsed = typeof init.body === "string" ? JSON.parse(init.body) : {};
    zaloCalls.push({ method, ...parsed });
    return new Response(JSON.stringify({ ok: true, result: { message_id: "m2" } }), { status: 200, headers: { "content-type": "application/json" } });
  }
  return new Response("not found", { status: 404 });
};

let staffQueue = [];
const sendDoneCalls = [];
let botCounts = 0;

function makeQuery(rows = []) {
  const q = {
    select: () => q, eq: () => q, neq: () => q, in: () => q, gte: () => q, lte: () => q, or: () => q,
    order: () => q, limit: () => q, update: () => q, insert: () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
    then: (res) => res({ data: rows, error: null }),
  };
  return q;
}

globalThis.__fakeSupabase = {
  from(table) {
    if (table === "zalo_bots") return makeQuery([{ id: 1, token: "123456:TESTTOKEN", secret: "sec" }]);
    if (table === "schedule_runner") return makeQuery([{ token: "runner-secret-xyz" }]);
    return makeQuery([]);
  },
  async rpc(fn, args) {
    if (fn === "zalo_bot_claim") return { data: [], error: null };
    if (fn === "zalo_teacher_alerts_claim") return { data: [], error: null };
    if (fn === "zalo_homework_claim") return { data: [], error: null };
    if (fn === "lesson_pack_claim_sends") {
      const out = staffQueue;
      staffQueue = [];
      return { data: out, error: null };
    }
    if (fn === "lesson_pack_send_done") {
      sendDoneCalls.push(args);
      return { data: null, error: null };
    }
    if (fn === "zalo_bot_count") {
      botCounts += Number(args?.p_n ?? 0);
      return { data: null, error: null };
    }
    return { data: null, error: null };
  },
};

// Queue: 2 evening jobs for the SAME session (teacher + TA), 1 missed print job, 1 already-printed job
staffQueue = [
  { id: "j-ev-teacher", kind: "evening", session_id: SAMPLE_DATA.session.id, bot: 1, chat: "c1", chat_id: "zalo-teacher", data: SAMPLE_DATA },
  { id: "j-ev-ta", kind: "evening", session_id: SAMPLE_DATA.session.id, bot: 1, chat: "c2", chat_id: "zalo-ta", data: SAMPLE_DATA },
  { id: "j-pr-missed", kind: "print", session_id: "sess-missed", bot: 1, chat: "c1", chat_id: "zalo-teacher", data: { ...SAMPLE_DATA, print: { state: "missed", detail: { why: "laptop" } } } },
  { id: "j-pr-done", kind: "print", session_id: "sess-done", bot: 1, chat: "c1", chat_id: "zalo-teacher", data: { ...SAMPLE_DATA, print: { state: "printed", detail: { printer: "Canon LBP251 (Copy 1)", sheets: 3, homework_sheets: 1, key: true } } } },
];
__pdfLogs.length = 0;

const runRes = await servedHandler(new Request("https://example.supabase.co/functions/v1/zalo-bot", {
  method: "POST",
  headers: { "content-type": "application/json", "x-schedule-runner-secret": "runner-secret-xyz" },
  body: JSON.stringify({ action: "run" }),
}));
const runBody = await runRes.json();

ok("zalo-bot timer run succeeds for all 4 teacher jobs", runRes.status === 200 && runBody.staff?.sent === 4, JSON.stringify(runBody));
ok("evening jobs (teacher + TA) and missed-print job send PDF via sendFile; already-printed job uses sendMessage",
  JSON.stringify(zaloCalls.map((c) => [c.method, c.chat_id])) ===
  JSON.stringify([
    ["sendFile", "zalo-teacher"],
    ["sendFile", "zalo-ta"],
    ["sendFile", "zalo-teacher"],
    ["sendMessage", "zalo-teacher"],
  ]),
  JSON.stringify(zaloCalls.map((c) => [c.method, c.chat_id])));
ok("PDF is built once for teacher + TA of the same evening session (2 total PDF builds across 3 sendFile calls)",
  __pdfLogs.length === 2, `pdf builds: ${__pdfLogs.length}`);
ok("sendFile payload carries valid %PDF-1.7 bytes, HEC pack filename, and run-sheet caption",
  zaloCalls[0].pdfHeader === "%PDF-1.7" &&
  zaloCalls[0].file_name === "HEC-Venus-2026-12-11-pack.pdf" &&
  String(zaloCalls[0].caption).startsWith("HEC run sheet: Venus"));
ok("already-printed sendMessage mentions the unsubmitted homework sheet count",
  String(zaloCalls[3].text).includes("3 named quiz sheets, 1 unsubmitted homework sheet and the answer key"));

// Test graceful fallback when Zalo rejects sendFile with 400
zaloCalls.length = 0;
rejectNextSendFile = true;
staffQueue = [
  { id: "j-fallback", kind: "evening", session_id: "sess-fb", bot: 1, chat: "c1", chat_id: "zalo-teacher", data: SAMPLE_DATA },
];
const fbRes = await servedHandler(new Request("https://example.supabase.co/functions/v1/zalo-bot", {
  method: "POST",
  headers: { "content-type": "application/json", "x-schedule-runner-secret": "runner-secret-xyz" },
  body: JSON.stringify({ action: "run" }),
}));
const fbBody = await fbRes.json();
ok("when sendFile returns 400, zalo-bot falls back to sendMessage so the teacher still gets the pack link",
  fbBody.staff?.sent === 1 &&
  JSON.stringify(zaloCalls.map((c) => c.method)) === JSON.stringify(["sendFile", "sendMessage"]));

globalThis.fetch = origFetch;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
