#!/usr/bin/env node
// Concurrent 40-person rehearsal load test against a preview / self-hosted backend using MADE-UP accounts only.
//
// Workload (40 concurrent workers for 3 minutes by default):
//   - 30 children browsing student pages (profile, points summary, schedule, homework, class leaderboard)
//   -  4 teachers marking lesson registers and giving/undoing points
//   -  2 recordings sending a 10-second synthetic audio chunk every 10 seconds (18 chunks each over 3 minutes)
//   -  4 parents reading family pages (children, attendance, invoices, points summary, calendar feed)
//
// Reports for each kind of request:
//   - how many (count)
//   - how many failed (failed)
//   - the middle time (median / p50, ms)
//   - the slowest 5 in 100 (p95, ms)
//
// Safety rails:
//   - Refuses to run against the live site (*.hanoienglish.com, *.hanoienglish.vip) or any hosted *.supabase.co project.
//   - Refuses any account email outside @synthetic.hec.invalid or @rehearsal.hec.test.
//   - Scrubs all passwords, tokens, keys, and JWTs so secrets are never printed.

import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FORBIDDEN_HOSTS, SYNTHETIC_EMAIL_RE, sha256Hex, validateRehearsalConfig } from "./rehearsal-walk.mjs";

export const LIVE_SITE_HOSTS = new Set([
  "hanoienglish.com",
  "www.hanoienglish.com",
  "user.hanoienglish.com",
  "hanoienglish.vip",
  "www.hanoienglish.vip",
  "user.hanoienglish.vip",
]);

export const DEFAULT_COUNTS = Object.freeze({
  children: 30,
  teachers: 4,
  recordings: 2,
  parents: 4,
});

const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;

export function isForbiddenLoadHost(hostname) {
  const h = String(hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!h) return true;
  if (FORBIDDEN_HOSTS.has(h) || LIVE_SITE_HOSTS.has(h)) return true;
  if (h.endsWith(".supabase.co") || h.endsWith(".supabase.in")) return true;
  if (h.endsWith(".hanoienglish.com") || h.endsWith(".hanoienglish.vip")) return true;
  return false;
}

function assertSafeUrl(rawUrl, fieldName) {
  if (!rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error(`Invalid ${fieldName} URL`);
  }
  if (isForbiddenLoadHost(parsed.hostname)) {
    throw new Error(`Refusing to run rehearsal load test against live or hosted-Supabase host (${fieldName}): ${parsed.hostname}`);
  }
  return String(rawUrl).trim().replace(/\/+$/, "");
}

function assertSyntheticAccount(acct, label) {
  if (!acct?.email || !acct?.password) {
    throw new Error(`Missing credentials for synthetic ${label} account`);
  }
  if (!SYNTHETIC_EMAIL_RE.test(String(acct.email).trim())) {
    throw new Error(
      `Refusing non-synthetic email for ${label}: accounts must end with @synthetic.hec.invalid or @rehearsal.hec.test`,
    );
  }
}

export function collectKnownSecrets(rawCfg) {
  const set = new Set();
  const add = (v) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (s.length >= 4) set.add(s);
  };
  if (!rawCfg || typeof rawCfg !== "object") return set;
  add(rawCfg.anonKey);
  add(rawCfg.fixtures?.calendarToken);
  for (const acct of Object.values(rawCfg.accounts ?? {})) {
    if (acct && typeof acct === "object") add(acct.password);
  }
  const pool = rawCfg.loadPool;
  if (pool && typeof pool === "object") {
    for (const list of [pool.students, pool.teachers, pool.families]) {
      if (Array.isArray(list)) {
        for (const item of list) {
          add(item?.password);
          add(item?.calendarToken);
        }
      }
    }
  }
  return set;
}

export function redactSecrets(input, secretSet = new Set()) {
  let out = String(input ?? "");
  out = out.replace(JWT_RE, "[REDACTED_TOKEN]");
  out = out.replace(BEARER_RE, "Bearer [REDACTED_TOKEN]");
  const sorted = [...secretSet].filter((s) => s && s.length >= 4).sort((a, b) => b.length - a.length);
  for (const secret of sorted) {
    if (out.includes(secret)) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

export function validateLoadConfig(rawConfig) {
  const base = validateRehearsalConfig(rawConfig);
  assertSafeUrl(base.supabaseBaseUrl, "supabaseBaseUrl");
  if (base.calendarBaseUrl) assertSafeUrl(base.calendarBaseUrl, "calendarBaseUrl");
  if (base.filesBaseUrl) assertSafeUrl(base.filesBaseUrl, "filesBaseUrl");

  const pool = rawConfig?.loadPool ?? null;
  if (pool) {
    for (const [group, list] of [
      ["loadPool.students", pool.students],
      ["loadPool.teachers", pool.teachers],
      ["loadPool.families", pool.families],
    ]) {
      if (list !== undefined) {
        if (!Array.isArray(list)) throw new Error(`${group} must be an array`);
        list.forEach((item, idx) => assertSyntheticAccount(item, `${group}[${idx}]`));
      }
    }
  }

  return {
    ...base,
    loadPool: pool,
  };
}

/**
 * Computes count, failed count, median (middle time, p50), and slowest 5 in 100 (p95) in milliseconds.
 */
export function computeLatencyStats(samples) {
  const count = samples.length;
  if (count === 0) {
    return { count: 0, failed: 0, medianMs: 0, p95Ms: 0 };
  }
  let failed = 0;
  const durations = new Array(count);
  for (let i = 0; i < count; i++) {
    if (!samples[i].ok) failed++;
    durations[i] = Number(samples[i].ms) || 0;
  }
  durations.sort((a, b) => a - b);

  const mid = Math.floor(count / 2);
  const medianRaw = count % 2 === 1 ? durations[mid] : (durations[mid - 1] + durations[mid]) / 2;
  const p95Idx = Math.min(count - 1, Math.max(0, Math.ceil(count * 0.95) - 1));
  const p95Raw = durations[p95Idx];

  return {
    count,
    failed,
    medianMs: Math.round(medianRaw * 10) / 10,
    p95Ms: Math.round(p95Raw * 10) / 10,
  };
}

export function formatLoadReport(report) {
  const rows = report.kinds.map((r) => [
    r.kind,
    String(r.count),
    String(r.failed),
    `${r.medianMs.toFixed(1)} ms`,
    `${r.p95Ms.toFixed(1)} ms`,
  ]);
  rows.push([
    "TOTAL",
    String(report.totals.count),
    String(report.totals.failed),
    `${report.totals.medianMs.toFixed(1)} ms`,
    `${report.totals.p95Ms.toFixed(1)} ms`,
  ]);

  const headers = ["Request kind", "How many", "Failed", "Middle time (p50)", "Slowest 5 in 100 (p95)"];
  const widths = headers.map((h, col) => Math.max(h.length, ...rows.map((r) => r[col].length)));
  const pad = (val, col) => (col === 0 ? val.padEnd(widths[col]) : val.padStart(widths[col]));

  const lines = [
    `Rehearsal load summary: ${report.concurrency.total} people at once (${report.concurrency.children} children, ${report.concurrency.teachers} teachers, ${report.concurrency.recordings} recordings, ${report.concurrency.parents} parents) over ${(report.durationMs / 1000).toFixed(1)}s`,
    headers.map((h, i) => pad(h, i)).join("  "),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...rows.map((r) => r.map((c, i) => pad(c, i)).join("  ")),
  ];
  return lines.join("\n");
}

function makeSyntheticAudioChunk(workerIdx, seq, byteLength = 16_384) {
  const buf = Buffer.alloc(byteLength);
  buf.write("HECLOAD1", 0, "ascii");
  buf.writeUInt16BE(workerIdx & 0xffff, 8);
  buf.writeUInt16BE(seq & 0xffff, 10);
  const seed = createHash("sha256").update(`${workerIdx}:${seq}`).digest();
  for (let i = 12; i < byteLength; i++) {
    buf[i] = seed[i % seed.length] ^ ((i * 19 + seq) & 0xff);
  }
  return new Uint8Array(buf);
}

function hanoiNowParts(nowMs = Date.now()) {
  const hanoiMs = nowMs + 7 * 3600_000;
  const iso = new Date(hanoiMs).toISOString();
  return {
    date: iso.slice(0, 10),
    month: iso.slice(0, 7),
    hanoiMs,
  };
}

function sleepAbortable(ms, shouldStop) {
  if (ms <= 0 || shouldStop()) return Promise.resolve();
  return new Promise((resolvePromise) => {
    const stepMs = Math.min(ms, 250);
    let elapsed = 0;
    const tick = () => {
      if (shouldStop() || elapsed >= ms) {
        resolvePromise();
        return;
      }
      const wait = Math.min(stepMs, ms - elapsed);
      elapsed += wait;
      setTimeout(tick, wait);
    };
    setTimeout(tick, Math.min(stepMs, ms));
  });
}

/**
 * Runs the 40-person concurrent load rehearsal and returns structured per-request-kind metrics.
 */
export async function runRehearsalLoad(
  rawConfig,
  {
    fetchImpl = fetch,
    durationSeconds = 180,
    chunkSeconds = 10,
    thinkMs = 600,
    counts = DEFAULT_COUNTS,
    log = () => {},
  } = {},
) {
  const secrets = collectKnownSecrets(rawConfig);
  const safeSay = (msg) => log(redactSecrets(msg, secrets));

  let cfg;
  try {
    cfg = validateLoadConfig(rawConfig);
  } catch (e) {
    const clean = redactSecrets(e instanceof Error ? e.message : String(e), secrets);
    throw new Error(clean);
  }

  const numChildren = counts.children ?? DEFAULT_COUNTS.children;
  const numTeachers = counts.teachers ?? DEFAULT_COUNTS.teachers;
  const numRecordings = counts.recordings ?? DEFAULT_COUNTS.recordings;
  const numParents = counts.parents ?? DEFAULT_COUNTS.parents;
  const totalPeople = numChildren + numTeachers + numRecordings + numParents;

  const samplesByKind = new Map();
  const allSamples = [];

  const recordSample = (kind, ok, ms) => {
    const entry = { ok, ms };
    let bucket = samplesByKind.get(kind);
    if (!bucket) {
      bucket = [];
      samplesByKind.set(kind, bucket);
    }
    bucket.push(entry);
    allSamples.push(entry);
  };

  const timedRequest = async (kind, url, init, validateResp) => {
    const t0 = performance.now();
    try {
      const res = await fetchImpl(url, init);
      const ok = validateResp ? await validateResp(res) : res.status >= 200 && res.status < 400;
      const ms = performance.now() - t0;
      recordSample(kind, Boolean(ok), ms);
      return { ok: Boolean(ok), res, ms };
    } catch {
      const ms = performance.now() - t0;
      recordSample(kind, false, ms);
      return { ok: false, res: null, ms };
    }
  };

  const apiCall = (kind, path, { method = "GET", token = null, headers = {}, body = undefined, rawBody = false } = {}, validateResp) => {
    const h = {
      apikey: cfg.anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    };
    let payload = body;
    if (body !== undefined && !rawBody) {
      h["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    return timedRequest(kind, `${cfg.supabaseBaseUrl}${path}`, { method, headers: h, body: payload }, validateResp);
  };

  // Sign-in cache deduplicated by email so shared synthetic credentials sign in once and tokens are scrubbed immediately.
  const tokenByEmail = new Map();
  const signInAccount = async (acct) => {
    const email = String(acct.email).trim();
    if (tokenByEmail.has(email)) return tokenByEmail.get(email);
    const { ok, res } = await apiCall(
      "auth.sign_in",
      "/auth/v1/token?grant_type=password",
      { method: "POST", body: { email, password: acct.password } },
      async (r) => r.status === 200,
    );
    if (!ok || !res) {
      throw new Error(`Synthetic sign-in failed for ${email}`);
    }
    const data = await res.json();
    if (!data?.access_token || !data?.user?.id) {
      throw new Error(`Synthetic sign-in returned no session for ${email}`);
    }
    secrets.add(String(data.access_token));
    if (data.refresh_token) secrets.add(String(data.refresh_token));
    const session = { token: data.access_token, userId: data.user.id };
    tokenByEmail.set(email, session);
    return session;
  };

  // Sign in admin + role pools
  const adminSession = await signInAccount(cfg.accounts.admin);

  const poolStudents = Array.isArray(cfg.loadPool?.students) && cfg.loadPool.students.length > 0 ? cfg.loadPool.students : null;
  const poolTeachers = Array.isArray(cfg.loadPool?.teachers) && cfg.loadPool.teachers.length > 0 ? cfg.loadPool.teachers : null;
  const poolFamilies = Array.isArray(cfg.loadPool?.families) && cfg.loadPool.families.length > 0 ? cfg.loadPool.families : null;

  const childTargets = [];
  for (let i = 0; i < numChildren; i++) {
    if (poolStudents) {
      const entry = poolStudents[i % poolStudents.length];
      const sess = await signInAccount(entry);
      childTargets.push({
        token: sess.token,
        userId: sess.userId,
        studentId: entry.studentId || cfg.fixtures.studentId,
        classId: entry.classId || cfg.fixtures.classId,
      });
    } else {
      const sess = await signInAccount(cfg.accounts.student);
      childTargets.push({
        token: sess.token,
        userId: sess.userId,
        studentId: cfg.fixtures.studentId,
        classId: cfg.fixtures.classId,
      });
    }
  }

  const teacherTargets = [];
  for (let i = 0; i < numTeachers; i++) {
    if (poolTeachers) {
      const entry = poolTeachers[i % poolTeachers.length];
      const sess = await signInAccount(entry);
      teacherTargets.push({
        token: sess.token,
        userId: sess.userId,
        classId: entry.classId || cfg.fixtures.classId,
        sessionId: entry.sessionId || cfg.fixtures.sessionId,
        studentId: entry.studentId || cfg.fixtures.studentId,
      });
    } else {
      const sess = await signInAccount(cfg.accounts.teacher);
      teacherTargets.push({
        token: sess.token,
        userId: sess.userId,
        classId: cfg.fixtures.classId,
        sessionId: cfg.fixtures.sessionId,
        studentId: cfg.fixtures.studentId,
      });
    }
  }

  const parentTargets = [];
  for (let i = 0; i < numParents; i++) {
    if (poolFamilies) {
      const entry = poolFamilies[i % poolFamilies.length];
      const sess = await signInAccount(entry);
      parentTargets.push({
        token: sess.token,
        userId: sess.userId,
        studentId: entry.studentId || cfg.fixtures.studentId,
        calendarToken: entry.calendarToken || cfg.fixtures.calendarToken || "",
      });
    } else {
      const sess = await signInAccount(cfg.accounts.family);
      parentTargets.push({
        token: sess.token,
        userId: sess.userId,
        studentId: cfg.fixtures.studentId,
        calendarToken: cfg.fixtures.calendarToken || "",
      });
    }
  }

  // Ensure each concurrent recording has its own dedicated session_id (class_recordings_one_live_per_session).
  const createdExtraSessionIds = [];
  const recordingTargets = [];
  const configuredRecSessions = Array.isArray(cfg.loadPool?.recordingSessions) ? cfg.loadPool.recordingSessions : [];

  for (let rIdx = 0; rIdx < numRecordings; rIdx++) {
    const recCfg = configuredRecSessions[rIdx];
    if (recCfg?.sessionId) {
      const teacherEntry =
        poolTeachers && typeof recCfg.teacherIndex === "number" && poolTeachers[recCfg.teacherIndex]
          ? poolTeachers[recCfg.teacherIndex]
          : cfg.accounts.teacher;
      const sess = await signInAccount(teacherEntry);
      recordingTargets.push({
        token: sess.token,
        classId: recCfg.classId || cfg.fixtures.classId,
        sessionId: recCfg.sessionId,
      });
    } else if (rIdx === 0) {
      const sess = await signInAccount(cfg.accounts.teacher);
      recordingTargets.push({
        token: sess.token,
        classId: cfg.fixtures.classId,
        sessionId: cfg.fixtures.sessionId,
      });
    } else if (rIdx === 1 && cfg.fixtures.secondSessionId) {
      const sess = await signInAccount(cfg.accounts.teacher);
      recordingTargets.push({
        token: sess.token,
        classId: cfg.fixtures.classId,
        sessionId: cfg.fixtures.secondSessionId,
      });
    } else {
      // Provision an extra synthetic Scheduled session starting 5 minutes in the future (inside pre-roll capture_opens_at
      // and ahead of now() so zz_session_insert_guard allows person-lane admin creation).
      const sess = await signInAccount(cfg.accounts.teacher);
      const clsRes = await fetchImpl(
        `${cfg.supabaseBaseUrl}/rest/v1/classes?id=eq.${encodeURIComponent(cfg.fixtures.classId)}&select=default_teacher_id`,
        {
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${adminSession.token}`,
          },
        },
      );
      const clsRows = clsRes.ok ? await clsRes.json().catch(() => []) : [];
      const teacherRowId = Array.isArray(clsRows) && clsRows[0]?.default_teacher_id ? clsRows[0].default_teacher_id : null;

      const futureHanoi = new Date(Date.now() + 7 * 3600_000 + (5 + rIdx) * 60_000);
      const endHanoi = new Date(futureHanoi.getTime() + 90 * 60_000);
      const extraSessionId = randomUUID();
      const body = {
        id: extraSessionId,
        class_id: cfg.fixtures.classId,
        date: futureHanoi.toISOString().slice(0, 10),
        start_time: futureHanoi.toISOString().slice(11, 19),
        end_time: endHanoi.toISOString().slice(11, 19),
        status: "Scheduled",
        ...(teacherRowId ? { teacher_id: teacherRowId } : {}),
      };
      const createRes = await fetchImpl(`${cfg.supabaseBaseUrl}/rest/v1/sessions`, {
        method: "POST",
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${adminSession.token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(body),
      });
      if (!createRes.ok) {
        throw new Error(
          `Could not create extra synthetic session for recording #${rIdx + 1} (HTTP ${createRes.status}); run rehearsal_setup.py --load to pre-seed multiple recording sessions`,
        );
      }
      createdExtraSessionIds.push(extraSessionId);
      recordingTargets.push({
        token: sess.token,
        classId: cfg.fixtures.classId,
        sessionId: extraSessionId,
      });
    }
  }

  const durationMsTarget = Math.max(100, Math.round(durationSeconds * 1000));
  const chunkMs = Math.max(50, Math.round(chunkSeconds * 1000));
  const totalChunksPerRecording = Math.max(1, Math.floor(durationSeconds / chunkSeconds));

  const startedWall = performance.now();
  const deadline = startedWall + durationMsTarget;
  let stopFlag = false;
  const shouldStop = () => stopFlag || performance.now() >= deadline;

  let activeNow = 0;
  let peakActiveWorkers = 0;
  const enterWorker = () => {
    activeNow++;
    if (activeNow > peakActiveWorkers) peakActiveWorkers = activeNow;
  };
  const leaveWorker = () => {
    activeNow--;
  };

  // Upload + SHA-256 readback helper counted under `kind`
  const uploadRecordingBytes = async (kind, token, bucket, storagePath, bytes, contentType) => {
    const wantSha = sha256Hex(bytes);
    const t0 = performance.now();
    try {
      if (cfg.filesBaseUrl) {
        const signWrite = await fetchImpl(`${cfg.filesBaseUrl}/v1/sign`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ op: "write", bucket, path: storagePath, size: bytes.byteLength, type: contentType }),
        });
        if (!signWrite.ok) {
          recordSample(kind, false, performance.now() - t0);
          return false;
        }
        const { url: putUrl } = await signWrite.json();
        const putRes = await fetchImpl(`${putUrl}${putUrl.includes("?") ? "&" : "?"}sha256=${wantSha}`, {
          method: "PUT",
          headers: { "Content-Type": contentType, "Content-Length": String(bytes.byteLength) },
          body: bytes,
        });
        if (!putRes.ok && putRes.status !== 409) {
          recordSample(kind, false, performance.now() - t0);
          return false;
        }
        const signRead = await fetchImpl(`${cfg.filesBaseUrl}/v1/sign`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ op: "read", bucket, paths: [storagePath] }),
        });
        if (!signRead.ok) {
          recordSample(kind, false, performance.now() - t0);
          return false;
        }
        const { urls } = await signRead.json();
        const getRes = await fetchImpl(urls?.[storagePath]);
        if (!getRes.ok) {
          recordSample(kind, false, performance.now() - t0);
          return false;
        }
        const gotSha = sha256Hex(new Uint8Array(await getRes.arrayBuffer()));
        const ok = gotSha === wantSha;
        recordSample(kind, ok, performance.now() - t0);
        return ok;
      }

      const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
      const upRes = await fetchImpl(`${cfg.supabaseBaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
        method: "POST",
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${token}`,
          "Content-Type": contentType,
          "x-upsert": "false",
        },
        body: bytes,
      });
      if (!upRes.ok && upRes.status !== 409) {
        recordSample(kind, false, performance.now() - t0);
        return false;
      }
      const downRes = await fetchImpl(`${cfg.supabaseBaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${token}` },
      });
      if (!downRes.ok) {
        recordSample(kind, false, performance.now() - t0);
        return false;
      }
      const gotSha = sha256Hex(new Uint8Array(await downRes.arrayBuffer()));
      const ok = gotSha === wantSha;
      recordSample(kind, ok, performance.now() - t0);
      return ok;
    } catch {
      recordSample(kind, false, performance.now() - t0);
      return false;
    }
  };

  // 1. Child worker (30 concurrent workers cycling through the student pages)
  const runChildWorker = async (idx, target) => {
    enterWorker();
    try {
      const { month } = hanoiNowParts();
      // Small initial stagger across the first cycle so 30 children browse naturally
      await sleepAbortable((idx % 10) * Math.min(40, Math.max(1, Math.floor(thinkMs / 10))), shouldStop);
      let step = idx % 5;
      while (!shouldStop()) {
        const which = step % 5;
        step++;
        if (which === 0) {
          await apiCall(
            "student.profile",
            `/rest/v1/students?id=eq.${encodeURIComponent(target.studentId)}&select=id,full_name,avatar_url,is_active,status_message,updated_at`,
            { token: target.token },
          );
        } else if (which === 1) {
          await apiCall(
            "student.points_summary",
            "/rest/v1/rpc/student_points_summary",
            { method: "POST", token: target.token, body: { p_students: [target.studentId] } },
          );
        } else if (which === 2) {
          await apiCall(
            "student.schedule",
            `/rest/v1/sessions?class_id=eq.${encodeURIComponent(target.classId)}&status=in.(Scheduled,Held)&order=date.asc&limit=5&select=id,date,start_time,end_time,status`,
            { token: target.token },
          );
        } else if (which === 3) {
          await apiCall(
            "student.homework",
            "/rest/v1/rpc/get_student_homeworks",
            { method: "POST", token: target.token, body: { p_student_id: target.studentId } },
          );
        } else {
          await apiCall(
            "student.leaderboard",
            "/functions/v1/class-leaderboard",
            { method: "POST", token: target.token, body: { classId: target.classId, month } },
          );
        }
        await sleepAbortable(thinkMs, shouldStop);
      }
    } finally {
      leaveWorker();
    }
  };

  // 2. Teacher worker (4 concurrent workers marking registers and giving/undoing points)
  const runTeacherWorker = async (idx, target) => {
    enterWorker();
    try {
      await sleepAbortable(idx * Math.min(50, Math.max(1, Math.floor(thinkMs / 6))), shouldStop);
      while (!shouldStop()) {
        const { date, month } = hanoiNowParts();
        await apiCall(
          "teacher.session",
          `/rest/v1/sessions?id=eq.${encodeURIComponent(target.sessionId)}&select=id,class_id,date,start_time,end_time,status`,
          { token: target.token },
        );
        if (shouldStop()) break;

        await apiCall(
          "teacher.mark_register",
          "/functions/v1/mark-attendance",
          {
            method: "POST",
            token: target.token,
            body: {
              sessionId: target.sessionId,
              batch: [{ studentId: target.studentId, status: "Present", notes: "Rehearsal load check" }],
            },
          },
        );
        if (shouldStop()) break;

        const awardId = randomUUID();
        const give = await apiCall(
          "teacher.give_points",
          "/rest/v1/point_transactions",
          {
            method: "POST",
            token: target.token,
            headers: { Prefer: "return=minimal" },
            body: [
              {
                id: awardId,
                student_id: target.studentId,
                class_id: target.classId,
                session_id: target.sessionId,
                type: "participation",
                points: 1,
                date,
                month,
                notes: "Rehearsal load +1",
                created_by: target.userId,
              },
            ],
          },
        );

        if (give.ok) {
          const del = await apiCall(
            "teacher.undo_points",
            `/rest/v1/point_transactions?id=eq.${encodeURIComponent(awardId)}`,
            {
              method: "DELETE",
              token: target.token,
              headers: { Prefer: "return=representation" },
            },
          );
          if (del.ok && del.res && del.res.status === 200) {
            const rows = await del.res.json().catch(() => []);
            if (Array.isArray(rows) && rows.length === 0) {
              await apiCall(
                "teacher.undo_points",
                "/rest/v1/point_transactions",
                {
                  method: "POST",
                  token: target.token,
                  headers: { Prefer: "return=minimal" },
                  body: [
                    {
                      id: randomUUID(),
                      student_id: target.studentId,
                      class_id: target.classId,
                      session_id: target.sessionId,
                      type: "adjustment",
                      points: -1,
                      date,
                      month,
                      notes: "Rehearsal load undo -1",
                      created_by: target.userId,
                    },
                  ],
                },
              );
            }
          }
        }

        await sleepAbortable(thinkMs * 2, shouldStop);
      }
    } finally {
      leaveWorker();
    }
  };

  // 3. Recording worker (2 concurrent recordings sending one 10-second part every 10 seconds)
  const runRecordingWorker = async (idx, target) => {
    enterWorker();
    try {
      const recordingId = randomUUID();
      const srvTime = await apiCall("recorder.lifecycle", "/rest/v1/rpc/recorder_server_time", {
        method: "POST",
        token: target.token,
        body: {},
      });
      const srvIso = srvTime.ok && srvTime.res ? await srvTime.res.json().catch(() => null) : null;
      const startedIso = typeof srvIso === "string" && srvIso ? srvIso : new Date().toISOString();

      const arm = await apiCall("recorder.lifecycle", "/rest/v1/class_recordings", {
        method: "POST",
        token: target.token,
        headers: { Prefer: "return=representation" },
        body: {
          id: recordingId,
          session_id: target.sessionId,
          format: "opus-webm",
          chunk_ms: Math.max(10_000, chunkMs),
          purpose: "evaluation",
          client_info: { rehearsal: true, synthetic: true, loadWorker: idx },
        },
      });
      if (!arm.ok) return;

      const startRec = await apiCall("recorder.lifecycle", `/rest/v1/class_recordings?id=eq.${recordingId}`, {
        method: "PATCH",
        token: target.token,
        headers: { Prefer: "return=representation" },
        body: { status: "recording", client_started_at: startedIso },
      });
      if (!startRec.ok) return;

      await apiCall("recorder.lifecycle", "/rest/v1/class_recording_tracks", {
        method: "POST",
        token: target.token,
        headers: { Prefer: "return=minimal" },
        body: {
          recording_id: recordingId,
          track: "teacher",
          device_label: `Synthetic Load Mic ${idx + 1}`,
          device_hash: `synthetic-load-mic-000${idx + 1}`,
          sample_rate: 48000,
          channel_count: 1,
          codec: "opus",
          bitrate: 32000,
          applied_settings: { synthetic: true },
        },
      });

      const nominalChunkMs = Math.max(10_000, chunkMs);
      const recordingStartMono = performance.now();
      let sentChunks = 0;
      let sentBytes = 0;

      for (let seq = 0; seq < totalChunksPerRecording; seq++) {
        const dueMono = recordingStartMono + (seq + 1) * chunkMs;
        const waitMs = dueMono - performance.now();
        if (waitMs > 0) {
          await sleepAbortable(waitMs, () => stopFlag);
        }
        if (stopFlag) break;

        const bytes = makeSyntheticAudioChunk(idx, seq, 16_384);
        const sha = sha256Hex(bytes);
        const tStartMs = seq * nominalChunkMs;
        const tEndMs = (seq + 1) * nominalChunkMs;

        const reg = await apiCall("recorder.register_chunk", "/rest/v1/rpc/recorder_register_chunk", {
          method: "POST",
          token: target.token,
          body: {
            p_recording: recordingId,
            p_track: "teacher",
            p_seq: seq,
            p_byte_size: bytes.byteLength,
            p_sha256: sha,
            p_t_start_ms: tStartMs,
            p_t_end_ms: tEndMs,
          },
        });
        if (!reg.ok || !reg.res) continue;
        const regPayload = await reg.res.json().catch(() => null);
        if (!regPayload?.chunk_id || !regPayload?.storage_path) continue;

        const uploaded = await uploadRecordingBytes(
          "recorder.upload_chunk",
          target.token,
          "class-recorder-audio",
          regPayload.storage_path,
          bytes,
          "audio/webm",
        );
        if (!uploaded) continue;

        const conf = await apiCall(
          "recorder.confirm_chunk",
          "/rest/v1/rpc/recorder_confirm_chunk",
          {
            method: "POST",
            token: target.token,
            body: { p_chunk: regPayload.chunk_id, p_readback_sha256: sha },
          },
          async (r) => r.status === 200 && (await r.clone().json().catch(() => false)) === true,
        );
        if (conf.ok) {
          sentChunks++;
          sentBytes += bytes.byteLength;
        }
      }

      if (sentChunks > 0) {
        const totalMs = sentChunks * nominalChunkMs;
        const endedIso = new Date(Date.parse(startedIso) + totalMs).toISOString();
        await apiCall("recorder.lifecycle", `/rest/v1/class_recordings?id=eq.${recordingId}`, {
          method: "PATCH",
          token: target.token,
          headers: { Prefer: "return=representation" },
          body: { status: "uploading", stop_reason: "manual", client_ended_at: endedIso },
        });
        await apiCall(
          "recorder.lifecycle",
          `/rest/v1/class_recording_tracks?recording_id=eq.${recordingId}&track=eq.teacher`,
          {
            method: "PATCH",
            token: target.token,
            headers: { Prefer: "return=minimal" },
            body: { chunk_count: sentChunks, total_bytes: sentBytes, total_ms: totalMs },
          },
        );
        const manifestBytes = new TextEncoder().encode(
          JSON.stringify({ recording_id: recordingId, synthetic: true, chunks: sentChunks, total_ms: totalMs }),
        );
        const manifestSha = sha256Hex(manifestBytes);
        const manifestPath = `${target.classId}/${recordingId}/manifest.json`;
        const manOk = await uploadRecordingBytes(
          "recorder.upload_chunk",
          target.token,
          "class-recorder-audio",
          manifestPath,
          manifestBytes,
          "application/json",
        );
        if (manOk) {
          await apiCall("recorder.lifecycle", `/rest/v1/class_recordings?id=eq.${recordingId}`, {
            method: "PATCH",
            token: target.token,
            headers: { Prefer: "return=representation" },
            body: { status: "complete", manifest_path: manifestPath, manifest_sha256: manifestSha },
          });
        }
      }
    } finally {
      leaveWorker();
    }
  };

  // 4. Parent worker (4 concurrent parents browsing family pages)
  const runParentWorker = async (idx, target) => {
    enterWorker();
    try {
      await sleepAbortable(idx * Math.min(50, Math.max(1, Math.floor(thinkMs / 6))), shouldStop);
      let step = idx % 5;
      while (!shouldStop()) {
        const hasCal = Boolean(cfg.calendarBaseUrl && target.calendarToken);
        const mod = hasCal ? 5 : 4;
        const which = step % mod;
        step++;
        if (which === 0) {
          await apiCall("parent.children", "/rest/v1/students?select=id,full_name,avatar_url", { token: target.token });
        } else if (which === 1) {
          await apiCall(
            "parent.attendance",
            `/rest/v1/attendance?student_id=eq.${encodeURIComponent(target.studentId)}&select=session_id,status,marked_by,sessions!inner(date,status)&limit=30`,
            { token: target.token },
          );
        } else if (which === 2) {
          await apiCall(
            "parent.invoices",
            `/rest/v1/invoices?student_id=eq.${encodeURIComponent(target.studentId)}&select=id,student_id,month,total_amount,recorded_payment,status`,
            { token: target.token },
          );
        } else if (which === 3) {
          await apiCall("parent.points_summary", "/rest/v1/rpc/student_points_summary", {
            method: "POST",
            token: target.token,
            body: { p_students: [target.studentId] },
          });
        } else if (hasCal) {
          await timedRequest(
            "parent.calendar_feed",
            `${cfg.calendarBaseUrl}/cal/${target.calendarToken}.ics`,
            { method: "GET" },
            async (r) => r.status === 200 && (await r.text()).startsWith("BEGIN:VCALENDAR"),
          );
        }
        await sleepAbortable(thinkMs, shouldStop);
      }
    } finally {
      leaveWorker();
    }
  };

  safeSay(
    `Starting ${totalPeople} concurrent users (${numChildren} children, ${numTeachers} teachers, ${numRecordings} recordings, ${numParents} parents) for ${durationSeconds}s...`,
  );

  try {
    await Promise.all([
      ...childTargets.map((t, i) => runChildWorker(i, t)),
      ...teacherTargets.map((t, i) => runTeacherWorker(i, t)),
      ...recordingTargets.map((t, i) => runRecordingWorker(i, t)),
      ...parentTargets.map((t, i) => runParentWorker(i, t)),
    ]);
  } finally {
    stopFlag = true;
    for (const extraId of createdExtraSessionIds) {
      try {
        await fetchImpl(`${cfg.supabaseBaseUrl}/rest/v1/sessions?id=eq.${encodeURIComponent(extraId)}`, {
          method: "DELETE",
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${adminSession.token}`,
          },
        });
      } catch {
        // rehearsal DB is throwaway
      }
    }
  }

  const elapsedMs = performance.now() - startedWall;
  const kindNames = [...samplesByKind.keys()].sort();
  const kinds = kindNames.map((kind) => ({
    kind,
    ...computeLatencyStats(samplesByKind.get(kind)),
  }));
  const totals = computeLatencyStats(allSamples);

  const report = {
    ok: totals.count > 0 && totals.failed === 0,
    durationMs: Math.round(elapsedMs),
    peakActiveWorkers,
    concurrency: {
      total: totalPeople,
      children: numChildren,
      teachers: numTeachers,
      recordings: numRecordings,
      parents: numParents,
    },
    kinds,
    totals,
  };

  safeSay("\n" + formatLoadReport(report));
  return report;
}

function parseCliFlag(argv, name, fallback) {
  const idx = argv.indexOf(name);
  if (idx < 0 || idx + 1 >= argv.length) return fallback;
  return argv[idx + 1];
}

const isCli = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const cfgPath = parseCliFlag(process.argv, "--config", process.env.HEC_REHEARSAL_CONFIG || "");
  if (!cfgPath) {
    console.error(
      "Usage: node scripts/own-server/rehearsal-load.mjs --config <rehearsal-config.json> [--duration-seconds 180] [--chunk-seconds 10]",
    );
    process.exit(2);
  }
  const durationSeconds = Number(parseCliFlag(process.argv, "--duration-seconds", "180"));
  const chunkSeconds = Number(parseCliFlag(process.argv, "--chunk-seconds", "10"));
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Number.isFinite(chunkSeconds) || chunkSeconds <= 0) {
    console.error("Invalid --duration-seconds or --chunk-seconds");
    process.exit(2);
  }

  let raw;
  try {
    raw = JSON.parse(readFileSync(cfgPath, "utf8"));
  } catch {
    console.error("Could not read or parse rehearsal config file.");
    process.exit(2);
  }

  const secrets = collectKnownSecrets(raw);
  try {
    const res = await runRehearsalLoad(raw, {
      durationSeconds,
      chunkSeconds,
      log: (line) => console.log(redactSecrets(line, secrets)),
    });
    process.exit(res.ok ? 0 : 1);
  } catch (e) {
    console.error(`Refused or failed: ${redactSecrets(e instanceof Error ? e.message : String(e), secrets)}`);
    process.exit(1);
  }
}
