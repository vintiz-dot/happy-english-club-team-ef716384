#!/usr/bin/env node
// Whole-app rehearsal walk against the isolated local rehearsal stack using MADE-UP accounts only.
//
// Exercises:
//   1. Sign in as synthetic admin, teacher, family, and student; verify role isolation and anon denial.
//   2. Open a class, its timetable, the class leaderboard, and a calendar subscription (.ics).
//   3. Mark a lesson register (mark-attendance) and verify session + attendance state.
//   4. Give points (+5) and remove/undo points (-5), verifying point_transactions across teacher, family, and student.
//   5. Open one bill (invoices) as admin and family and compare its total against the expected reference figure.
//   6. Record 3 minutes of lesson audio (18 x 10 s chunks = 180,000 ms) through the real class-recorder RPC + storage
//      flow (arm -> start -> track -> register/upload/readback/confirm chunks -> stop -> counts -> manifest -> complete).
//   7. Upload, read back (SHA-256 verified), and clean up a synthetic file through storage.
//
// Safety rails:
//   - Strict allowlist: refuses every target URL except http://127.0.0.1:18000 before the first network request.
//   - Practice marker check: refuses unless the database behind http://127.0.0.1:18000 carries public.hec_rehearsal_marker.
//   - Refuses to run unless every account email ends with @synthetic.hec.invalid or @rehearsal.hec.test.
//   - Never prints tokens, passwords, keys, or personal data.

import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ALLOWED_REHEARSAL_URL = "http://127.0.0.1:18000";
export const REHEARSAL_MARKER_PATH = "/rest/v1/hec_rehearsal_marker?select=id,stack&limit=1";

export const FORBIDDEN_HOSTS = new Set([
  "aswgmbefikhsnhogtryv.supabase.co",
  "yxdcngazogqmrffllbkl.supabase.co",
]);

export const SYNTHETIC_EMAIL_RE = /^[a-z0-9._+-]+@(?:synthetic\.hec\.invalid|rehearsal\.hec\.test)$/i;

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function isAllowedRehearsalUrl(rawUrl, { allowSubpath = false } = {}) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:") return false;
  if (parsed.hostname !== "127.0.0.1") return false;
  if (parsed.port !== "18000") return false;
  if (parsed.username !== "" || parsed.password !== "") return false;
  if (parsed.origin !== ALLOWED_REHEARSAL_URL) return false;
  if (parsed.search !== "" || parsed.hash !== "") return false;
  if (!trimmed.startsWith(`${ALLOWED_REHEARSAL_URL}`)) return false;
  if (!allowSubpath) {
    return trimmed === ALLOWED_REHEARSAL_URL || trimmed === `${ALLOWED_REHEARSAL_URL}/`;
  }
  const rest = trimmed.slice(ALLOWED_REHEARSAL_URL.length);
  return rest === "" || rest.startsWith("/");
}

export function assertAllowedRehearsalUrl(rawUrl, fieldName, { allowSubpath = false } = {}) {
  if (!isAllowedRehearsalUrl(rawUrl, { allowSubpath })) {
    throw new Error(
      `Refusing rehearsal ${fieldName}: only ${ALLOWED_REHEARSAL_URL} is allowed`,
    );
  }
  return String(rawUrl).trim().replace(/\/+$/, "") || ALLOWED_REHEARSAL_URL;
}

export async function assertRehearsalDatabaseMarker(cfg, fetchImpl = fetch) {
  const baseUrl = assertAllowedRehearsalUrl(cfg?.supabaseBaseUrl, "supabaseBaseUrl");
  if (!cfg?.anonKey || typeof cfg.anonKey !== "string") {
    throw new Error("anonKey is required to verify rehearsal practice marker");
  }
  let res;
  try {
    res = await fetchImpl(`${baseUrl}${REHEARSAL_MARKER_PATH}`, {
      method: "GET",
      headers: {
        apikey: cfg.anonKey,
        Accept: "application/json",
      },
    });
  } catch (e) {
    throw new Error(
      `Refusing rehearsal: could not verify practice marker on ${baseUrl} (${e instanceof Error ? e.message : String(e)})`,
    );
  }
  if (!res || res.status !== 200) {
    throw new Error(
      `Refusing rehearsal: database at ${baseUrl} does not carry the practice marker (HTTP ${res ? res.status : "no response"})`,
    );
  }
  let rows;
  try {
    rows = await res.json();
  } catch {
    throw new Error("Refusing rehearsal: invalid practice marker response");
  }
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.id !== 1 || rows[0]?.stack !== "rehearsal") {
    throw new Error("Refusing rehearsal: database practice marker is missing or invalid");
  }
}

export function validateRehearsalConfig(cfg) {
  if (!cfg || typeof cfg !== "object") throw new Error("Rehearsal config is required");
  const rawBase = String(cfg.supabaseBaseUrl ?? "").trim();
  if (!rawBase) {
    throw new Error(`supabaseBaseUrl is required (${ALLOWED_REHEARSAL_URL})`);
  }
  const supabaseBaseUrl = assertAllowedRehearsalUrl(rawBase, "supabaseBaseUrl");

  let calendarBaseUrl = null;
  if (cfg.calendarBaseUrl !== undefined && cfg.calendarBaseUrl !== null && String(cfg.calendarBaseUrl).trim() !== "") {
    calendarBaseUrl = assertAllowedRehearsalUrl(String(cfg.calendarBaseUrl), "calendarBaseUrl");
  }

  let filesBaseUrl = null;
  if (cfg.filesBaseUrl !== undefined && cfg.filesBaseUrl !== null && String(cfg.filesBaseUrl).trim() !== "") {
    filesBaseUrl = assertAllowedRehearsalUrl(String(cfg.filesBaseUrl), "filesBaseUrl", { allowSubpath: true });
  }

  if (!cfg.anonKey || typeof cfg.anonKey !== "string") {
    throw new Error("anonKey (public publishable key) is required");
  }

  for (const role of ["admin", "teacher", "family", "student"]) {
    const acct = cfg.accounts?.[role];
    if (!acct?.email || !acct?.password) {
      throw new Error(`Missing credentials for synthetic ${role} account`);
    }
    if (!SYNTHETIC_EMAIL_RE.test(String(acct.email).trim())) {
      throw new Error(
        `Refusing non-synthetic email for ${role}: accounts must end with @synthetic.hec.invalid or @rehearsal.hec.test`,
      );
    }
  }

  const fx = cfg.fixtures ?? {};
  for (const key of ["classId", "sessionId", "studentId", "otherStudentId", "invoiceId"]) {
    if (!fx[key] || typeof fx[key] !== "string") {
      throw new Error(`Missing synthetic fixture id: fixtures.${key}`);
    }
  }
  if (typeof fx.expectedInvoiceTotalVnd !== "number" || !Number.isFinite(fx.expectedInvoiceTotalVnd)) {
    throw new Error("fixtures.expectedInvoiceTotalVnd (number) is required for bill comparison");
  }

  return {
    supabaseBaseUrl,
    calendarBaseUrl,
    filesBaseUrl,
    anonKey: cfg.anonKey,
    accounts: cfg.accounts,
    fixtures: {
      ...fx,
      recordingSeconds: Number(fx.recordingSeconds ?? 180),
      chunkSeconds: Number(fx.chunkSeconds ?? 10),
    },
  };
}

function makeSyntheticAudioChunk(seq, byteLength = 4096) {
  const buf = Buffer.alloc(byteLength);
  // Deterministic synthetic frame header + sequence marker (no real microphone audio)
  buf.write("HECSYNTH", 0, "ascii");
  buf.writeUInt32BE(seq >>> 0, 8);
  for (let i = 12; i < byteLength; i++) {
    buf[i] = (seq * 31 + i * 17) & 0xff;
  }
  return new Uint8Array(buf);
}

/**
 * Runs the full 4-role rehearsal walk and returns `{ ok, steps, durationMs }`.
 * Throws on safety-rail violations; records step-level pass/fail details without secrets.
 */
export async function runRehearsalWalk(rawConfig, { fetchImpl = fetch, log = () => {}, realTime = false } = {}) {
  const cfg = validateRehearsalConfig(rawConfig);
  await assertRehearsalDatabaseMarker(cfg, fetchImpl);

  const startedAt = Date.now();
  const steps = [];

  const record = async (name, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      const entry = { name, ok: true, ms: Date.now() - t0, detail: detail ?? "ok" };
      steps.push(entry);
      log(`PASS  ${name} (${entry.ms} ms) — ${entry.detail}`);
      return entry;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const entry = { name, ok: false, ms: Date.now() - t0, detail: msg };
      steps.push(entry);
      log(`FAIL  ${name} (${entry.ms} ms) — ${msg}`);
      throw e;
    }
  };

  const api = async (path, { method = "GET", token = null, headers = {}, body = undefined, rawBody = false } = {}) => {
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
    const res = await fetchImpl(`${cfg.supabaseBaseUrl}${path}`, { method, headers: h, body: payload });
    return res;
  };

  const expectJson = async (res, label, expectedStatuses = [200, 201]) => {
    const text = await res.text();
    if (!expectedStatuses.includes(res.status)) {
      throw new Error(`${label}: HTTP ${res.status}`);
    }
    return text ? JSON.parse(text) : null;
  };

  // 0. Stranger (anon) check before signing in
  await record("anon: private student and invoice tables return zero rows", async () => {
    for (const table of ["students", "invoices", "attendance"]) {
      const res = await api(`/rest/v1/${table}?select=id&limit=5`);
      if (res.status === 401 || res.status === 403) continue;
      const rows = await expectJson(res, `anon ${table}`);
      if (!Array.isArray(rows) || rows.length !== 0) {
        throw new Error(`anon saw ${Array.isArray(rows) ? rows.length : "non-empty"} rows on ${table}`);
      }
    }
    return "0 rows on students, invoices, attendance";
  });

  // 1. Sign in all 4 synthetic roles
  const sessions = {};
  for (const role of ["admin", "teacher", "family", "student"]) {
    await record(`auth: sign in as synthetic ${role}`, async () => {
      const { email, password } = cfg.accounts[role];
      const res = await api("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: { email, password },
      });
      const data = await expectJson(res, `${role} sign-in`, [200]);
      if (!data?.access_token || !data?.user?.id) {
        throw new Error(`${role} sign-in returned no access_token or user.id`);
      }
      const meRes = await api("/auth/v1/user", { token: data.access_token });
      const me = await expectJson(meRes, `${role} /auth/v1/user`, [200]);
      if (me?.id !== data.user.id) throw new Error(`${role} user id mismatch`);
      sessions[role] = { token: data.access_token, userId: data.user.id };
      return `signed in, session verified`;
    });
  }

  // 2. Role isolation check (family & student see ONLY their own synthetic child, never otherStudentId)
  await record("rls: family and student see only their own synthetic student row", async () => {
    for (const role of ["family", "student"]) {
      const res = await api(`/rest/v1/students?select=id`, { token: sessions[role].token });
      const rows = await expectJson(res, `${role} students`);
      const ids = (rows ?? []).map((r) => r.id);
      if (!ids.includes(cfg.fixtures.studentId)) {
        throw new Error(`${role} cannot see own synthetic studentId`);
      }
      if (ids.includes(cfg.fixtures.otherStudentId)) {
        throw new Error(`${role} saw another family's synthetic student row`);
      }
    }
    return "own child visible, sibling-unrelated child hidden";
  });

  // 3. Open class, timetable, leaderboard, and calendar link
  await record("class & timetable: read class, session, enrollment, and leaderboard", async () => {
    const clsRes = await api(
      `/rest/v1/classes?id=eq.${encodeURIComponent(cfg.fixtures.classId)}&select=id,name,is_active`,
      { token: sessions.teacher.token },
    );
    const cls = await expectJson(clsRes, "teacher class");
    if (!Array.isArray(cls) || cls.length !== 1) throw new Error("synthetic class not found");

    const sessRes = await api(
      `/rest/v1/sessions?id=eq.${encodeURIComponent(cfg.fixtures.sessionId)}&select=id,class_id,date,start_time,end_time,status`,
      { token: sessions.teacher.token },
    );
    const sess = await expectJson(sessRes, "teacher timetable session");
    if (!Array.isArray(sess) || sess.length !== 1) throw new Error("synthetic session not found");

    const month = String(sess[0].date).slice(0, 7);
    const lbRes = await api("/functions/v1/class-leaderboard", {
      method: "POST",
      token: sessions.teacher.token,
      body: { classId: cfg.fixtures.classId, month },
    });
    await expectJson(lbRes, "class-leaderboard", [200]);

    if (cfg.fixtures.calendarToken) {
      const calRes = await api("/functions/v1/calendar-feed?plain=1", {
        method: "GET",
        headers: { "X-Calendar-Token": cfg.fixtures.calendarToken },
      });
      const ics = await calRes.text();
      if (calRes.status !== 200 || !ics.startsWith("BEGIN:VCALENDAR")) {
        throw new Error(`calendar feed answered HTTP ${calRes.status}`);
      }
    }
    return `class + session (${sess[0].date}) + leaderboard verified`;
  });

  // 4. Mark register as teacher
  await record("register: mark synthetic student Present via mark-attendance", async () => {
    const markRes = await api("/functions/v1/mark-attendance", {
      method: "POST",
      token: sessions.teacher.token,
      body: {
        sessionId: cfg.fixtures.sessionId,
        batch: [{ studentId: cfg.fixtures.studentId, status: "Present", notes: "Rehearsal walk check" }],
      },
    });
    await expectJson(markRes, "mark-attendance", [200]);

    const attRes = await api(
      `/rest/v1/attendance?session_id=eq.${encodeURIComponent(cfg.fixtures.sessionId)}&student_id=eq.${encodeURIComponent(cfg.fixtures.studentId)}&select=status`,
      { token: sessions.teacher.token },
    );
    const att = await expectJson(attRes, "attendance readback");
    if (!Array.isArray(att) || att[0]?.status !== "Present") {
      throw new Error(`expected attendance Present, got ${JSON.stringify(att)}`);
    }
    return "attendance=Present verified";
  });

  // 5. Give points (+5) and remove points (-5 / delete)
  await record("points: award +5 points, verify across roles, then undo to net 0", async () => {
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const sumPoints = async (token) => {
      const r = await api(
        `/rest/v1/point_transactions?student_id=eq.${encodeURIComponent(cfg.fixtures.studentId)}&class_id=eq.${encodeURIComponent(cfg.fixtures.classId)}&month=eq.${month}&select=points`,
        { token },
      );
      const rows = await expectJson(r, "point_transactions sum");
      return (rows ?? []).reduce((acc, row) => acc + Number(row.points || 0), 0);
    };

    const before = await sumPoints(sessions.teacher.token);
    const awardId = randomUUID();
    const insRes = await api("/rest/v1/point_transactions", {
      method: "POST",
      token: sessions.teacher.token,
      headers: { Prefer: "return=representation" },
      body: [{
        id: awardId,
        student_id: cfg.fixtures.studentId,
        class_id: cfg.fixtures.classId,
        session_id: cfg.fixtures.sessionId,
        type: "participation",
        points: 5,
        date: today,
        month,
        notes: "Rehearsal walk +5",
        created_by: sessions.teacher.userId,
      }],
    });
    await expectJson(insRes, "award +5 insert", [200, 201]);

    const afterGiveTeacher = await sumPoints(sessions.teacher.token);
    const afterGiveFamily = await sumPoints(sessions.family.token);
    const afterGiveStudent = await sumPoints(sessions.student.token);
    if (afterGiveTeacher !== before + 5 || afterGiveFamily !== before + 5 || afterGiveStudent !== before + 5) {
      throw new Error(`expected ${before + 5} across teacher/family/student, got ${afterGiveTeacher}/${afterGiveFamily}/${afterGiveStudent}`);
    }

    // Remove / undo the rehearsal award
    const delRes = await api(`/rest/v1/point_transactions?id=eq.${encodeURIComponent(awardId)}`, {
      method: "DELETE",
      token: sessions.teacher.token,
      headers: { Prefer: "return=representation" },
    });
    if (delRes.status === 200 || delRes.status === 204) {
      const deletedRows = delRes.status === 204 ? [] : await delRes.json().catch(() => []);
      if (Array.isArray(deletedRows) && deletedRows.length === 0 && (await sumPoints(sessions.teacher.token)) !== before) {
        // Fallback if DELETE RLS requires negative correction row instead of physical delete
        const undoRes = await api("/rest/v1/point_transactions", {
          method: "POST",
          token: sessions.teacher.token,
          headers: { Prefer: "return=minimal" },
          body: [{
            id: randomUUID(),
            student_id: cfg.fixtures.studentId,
            class_id: cfg.fixtures.classId,
            session_id: cfg.fixtures.sessionId,
            type: "adjustment",
            points: -5,
            date: today,
            month,
            notes: "Rehearsal walk undo -5",
            created_by: sessions.teacher.userId,
          }],
        });
        await expectJson(undoRes, "undo -5 insert", [200, 201, 204]);
      }
    } else {
      const undoRes = await api("/rest/v1/point_transactions", {
        method: "POST",
        token: sessions.teacher.token,
        headers: { Prefer: "return=minimal" },
        body: [{
          id: randomUUID(),
          student_id: cfg.fixtures.studentId,
          class_id: cfg.fixtures.classId,
          session_id: cfg.fixtures.sessionId,
          type: "adjustment",
          points: -5,
          date: today,
          month,
          notes: "Rehearsal walk undo -5",
          created_by: sessions.teacher.userId,
        }],
      });
      await expectJson(undoRes, "undo -5 insert", [200, 201, 204]);
    }

    const afterUndo = await sumPoints(sessions.teacher.token);
    if (afterUndo !== before) {
      throw new Error(`expected net points to return to ${before}, got ${afterUndo}`);
    }
    return `before=${before}, afterGive=${afterGiveTeacher}, afterUndo=${afterUndo}`;
  });

  // 6. Open one bill and compare its total with the reference total
  await record("bill: compare synthetic invoice total across admin, family, and reference snapshot", async () => {
    const query = `/rest/v1/invoices?id=eq.${encodeURIComponent(cfg.fixtures.invoiceId)}&select=id,student_id,month,total_amount,recorded_payment,status`;
    const adminInv = await expectJson(await api(query, { token: sessions.admin.token }), "admin invoice");
    const famInv = await expectJson(await api(query, { token: sessions.family.token }), "family invoice");
    if (!Array.isArray(adminInv) || adminInv.length !== 1 || !Array.isArray(famInv) || famInv.length !== 1) {
      throw new Error("synthetic invoice missing for admin or family");
    }
    const adminTotal = Number(adminInv[0].total_amount);
    const famTotal = Number(famInv[0].total_amount);
    const want = cfg.fixtures.expectedInvoiceTotalVnd;
    if (adminTotal !== want || famTotal !== want) {
      throw new Error(`invoice total mismatch: admin=${adminTotal}, family=${famTotal}, expected=${want}`);
    }

    // Verify family cannot see another family's invoice
    const allFamInv = await expectJson(
      await api("/rest/v1/invoices?select=student_id", { token: sessions.family.token }),
      "family all invoices",
    );
    if ((allFamInv ?? []).some((r) => r.student_id === cfg.fixtures.otherStudentId)) {
      throw new Error("family saw another student's invoice");
    }
    return `month=${adminInv[0].month}, total_amount=${adminTotal} VND matched reference`;
  });

  // 7. Record 3 minutes (180 s = 18 x 10 s chunks by default) and see it saved
  await record("recorder: record 3 minutes of synthetic chunks and verify status=complete", async () => {
    const totalSeconds = cfg.fixtures.recordingSeconds;
    const chunkSeconds = cfg.fixtures.chunkSeconds;
    const chunkMs = Math.max(10_000, Math.round(chunkSeconds * 1000));
    const totalChunks = Math.max(1, Math.round(totalSeconds / chunkSeconds));
    const recordingId = randomUUID();
    const token = sessions.teacher.token;

    const srvTimeRes = await api("/rest/v1/rpc/recorder_server_time", { method: "POST", token, body: {} });
    const srvTime = await expectJson(srvTimeRes, "recorder_server_time");
    const startedIso = typeof srvTime === "string" && srvTime ? srvTime : new Date().toISOString();

    await expectJson(
      await api("/rest/v1/class_recordings", {
        method: "POST",
        token,
        headers: { Prefer: "return=representation" },
        body: {
          id: recordingId,
          session_id: cfg.fixtures.sessionId,
          format: "opus-webm",
          chunk_ms: chunkMs,
          purpose: "evaluation",
          client_info: { rehearsal: true, synthetic: true },
        },
      }),
      "recorder arm",
      [200, 201],
    );

    await expectJson(
      await api(`/rest/v1/class_recordings?id=eq.${recordingId}`, {
        method: "PATCH",
        token,
        headers: { Prefer: "return=representation" },
        body: { status: "recording", client_started_at: startedIso },
      }),
      "recorder start",
      [200],
    );

    await expectJson(
      await api("/rest/v1/class_recording_tracks", {
        method: "POST",
        token,
        headers: { Prefer: "return=minimal" },
        body: {
          recording_id: recordingId,
          track: "teacher",
          device_label: "Synthetic Rehearsal Mic",
          device_hash: "synthetic-rehearsal-mic-0001",
          sample_rate: 48000,
          channel_count: 1,
          codec: "opus",
          bitrate: 32000,
          applied_settings: { synthetic: true },
        },
      }),
      "recorder ensureTrack",
      [200, 201, 204],
    );

    let totalBytes = 0;
    const recordingSince = Date.now();
    const waitChunkMs = Math.round(chunkSeconds * 1000);
    for (let seq = 0; seq < totalChunks; seq++) {
      // The server refuses more audio than the time that has passed.
      const due = recordingSince + (seq + 1) * waitChunkMs + 1000 - Date.now();
      if (realTime && due > 0) await new Promise((ok) => setTimeout(ok, due));
      const bytes = makeSyntheticAudioChunk(seq, 4096);
      const sha = sha256Hex(bytes);
      const tStartMs = seq * chunkMs;
      const tEndMs = (seq + 1) * chunkMs;
      const reg = await expectJson(
        await api("/rest/v1/rpc/recorder_register_chunk", {
          method: "POST",
          token,
          body: {
            p_recording: recordingId,
            p_track: "teacher",
            p_seq: seq,
            p_byte_size: bytes.byteLength,
            p_sha256: sha,
            p_t_start_ms: tStartMs,
            p_t_end_ms: tEndMs,
          },
        }),
        `register chunk ${seq}`,
        [200],
      );
      if (!reg?.chunk_id || !reg?.storage_path) {
        throw new Error(`chunk ${seq} registration returned invalid payload`);
      }

      await uploadAndVerifyBytes(cfg, fetchImpl, token, "class-recorder-audio", reg.storage_path, bytes, "audio/webm");
      const confirmed = await expectJson(
        await api("/rest/v1/rpc/recorder_confirm_chunk", {
          method: "POST",
          token,
          body: { p_chunk: reg.chunk_id, p_readback_sha256: sha },
        }),
        `confirm chunk ${seq}`,
        [200],
      );
      if (confirmed !== true) throw new Error(`chunk ${seq} was not confirmed`);
      totalBytes += bytes.byteLength;
    }

    const totalMs = totalChunks * chunkMs;
    const endedIso = new Date(Date.parse(startedIso) + totalMs).toISOString();
    await expectJson(
      await api(`/rest/v1/class_recordings?id=eq.${recordingId}`, {
        method: "PATCH",
        token,
        headers: { Prefer: "return=representation" },
        body: { status: "uploading", stop_reason: "manual", client_ended_at: endedIso },
      }),
      "recorder stop",
      [200],
    );

    await expectJson(
      await api(`/rest/v1/class_recording_tracks?recording_id=eq.${recordingId}&track=eq.teacher`, {
        method: "PATCH",
        token,
        headers: { Prefer: "return=minimal" },
        body: { chunk_count: totalChunks, total_bytes: totalBytes, total_ms: totalMs },
      }),
      "recorder setTrackCounts",
      [200, 204],
    );

    const manifestBytes = new TextEncoder().encode(
      JSON.stringify({ recording_id: recordingId, synthetic: true, chunks: totalChunks, total_ms: totalMs }),
    );
    const manifestSha = sha256Hex(manifestBytes);
    const manifestPath = `${cfg.fixtures.classId}/${recordingId}/manifest.json`;
    await uploadAndVerifyBytes(cfg, fetchImpl, token, "class-recorder-audio", manifestPath, manifestBytes, "application/json");

    const completed = await expectJson(
      await api(`/rest/v1/class_recordings?id=eq.${recordingId}`, {
        method: "PATCH",
        token,
        headers: { Prefer: "return=representation" },
        body: { status: "complete", manifest_path: manifestPath, manifest_sha256: manifestSha },
      }),
      "recorder complete",
      [200],
    );
    const row = Array.isArray(completed) ? completed[0] : completed;
    if (row?.status !== "complete") {
      throw new Error(`expected recording status=complete, got ${row?.status}`);
    }
    return `recording=${recordingId.slice(0, 8)} complete, ${totalChunks} chunks, ${totalMs / 1000}s saved`;
  });

  // 8. Upload and open a file, verify exact bytes, and remove it
  await record("files: upload, open, verify SHA-256, and remove a synthetic file", async () => {
    // lesson-resources takes pictures only: a 1 x 1 PNG.
    const fileBytes = new Uint8Array(Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const wantSha = sha256Hex(fileBytes);
    const bucket = cfg.fixtures.fileBucket || "lesson-resources";
    const path = `${cfg.fixtures.classId}/rehearsal-${randomUUID()}.png`;

    await uploadAndVerifyBytes(cfg, fetchImpl, sessions.teacher.token, bucket, path, fileBytes, "image/png", { removeAfter: true });
    return `bucket=${bucket}, bytes=${fileBytes.byteLength}, sha256=${wantSha.slice(0, 12)} verified and cleaned up`;
  });

  return {
    ok: true,
    steps,
    durationMs: Date.now() - startedAt,
  };
}

async function uploadAndVerifyBytes(
  cfg,
  fetchImpl,
  token,
  bucket,
  path,
  bytes,
  contentType,
  { removeAfter = false } = {},
) {
  const wantSha = sha256Hex(bytes);

  if (cfg.filesBaseUrl) {
    // R2 Worker flow (/hec-files/v1/sign) when bound to allowed local rehearsal origin
    const signWrite = await fetchImpl(`${cfg.filesBaseUrl}/v1/sign`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ op: "write", bucket, path, size: bytes.byteLength, type: contentType }),
    });
    if (!signWrite.ok) throw new Error(`hec-files sign write (${bucket}): HTTP ${signWrite.status}`);
    const { url: putUrl } = await signWrite.json();
    assertAllowedRehearsalUrl(new URL(putUrl).origin, "signed write URL");
    const putRes = await fetchImpl(`${putUrl}${putUrl.includes("?") ? "&" : "?"}sha256=${wantSha}`, {
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": String(bytes.byteLength) },
      body: bytes,
    });
    if (!putRes.ok && putRes.status !== 409) throw new Error(`hec-files PUT (${bucket}): HTTP ${putRes.status}`);

    const signRead = await fetchImpl(`${cfg.filesBaseUrl}/v1/sign`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ op: "read", bucket, paths: [path] }),
    });
    if (!signRead.ok) throw new Error(`hec-files sign read (${bucket}): HTTP ${signRead.status}`);
    const { urls } = await signRead.json();
    const readUrl = urls?.[path];
    if (!readUrl) throw new Error(`hec-files returned no read link for ${bucket}/${path}`);
    assertAllowedRehearsalUrl(new URL(readUrl).origin, "signed read URL");
    const getRes = await fetchImpl(readUrl);
    if (!getRes.ok) throw new Error(`hec-files GET (${bucket}): HTTP ${getRes.status}`);
    const gotBytes = new Uint8Array(await getRes.arrayBuffer());
    if (sha256Hex(gotBytes) !== wantSha) throw new Error(`hec-files readback SHA-256 mismatch on ${bucket}/${path}`);

    if (removeAfter) {
      const delRes = await fetchImpl(`${cfg.filesBaseUrl}/v1/sign`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", bucket, path }),
      });
      if (!delRes.ok) throw new Error(`hec-files delete (${bucket}): HTTP ${delRes.status}`);
    }
    return;
  }

  // Direct Storage API flow (/storage/v1/object/<bucket>/<path>)
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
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
  if (!upRes.ok && upRes.status !== 409) throw new Error(`storage upload (${bucket}): HTTP ${upRes.status}`);

  const downRes = await fetchImpl(`${cfg.supabaseBaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
    headers: { apikey: cfg.anonKey, Authorization: `Bearer ${token}` },
  });
  if (!downRes.ok) throw new Error(`storage download (${bucket}): HTTP ${downRes.status}`);
  const gotBytes = new Uint8Array(await downRes.arrayBuffer());
  if (sha256Hex(gotBytes) !== wantSha) throw new Error(`storage readback SHA-256 mismatch on ${bucket}/${path}`);

  if (removeAfter) {
    const delRes = await fetchImpl(`${cfg.supabaseBaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: "DELETE",
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [path] }),
    });
    if (!delRes.ok) throw new Error(`storage delete (${bucket}): HTTP ${delRes.status}`);
  }
}

const isCli = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const cfgIdx = process.argv.indexOf("--config");
  const cfgPath = cfgIdx > 0 ? process.argv[cfgIdx + 1] : process.env.HEC_REHEARSAL_CONFIG;
  if (!cfgPath) {
    console.error("Usage: node scripts/own-server/rehearsal-walk.mjs --config <rehearsal-config.json>");
    process.exit(2);
  }
  const raw = JSON.parse(readFileSync(cfgPath, "utf8"));
  try {
    const res = await runRehearsalWalk(raw, { log: (line) => console.log(line), realTime: true });
    console.log(`\nRehearsal walk passed: ${res.steps.length} steps in ${(res.durationMs / 1000).toFixed(1)} s.`);
  } catch (e) {
    console.error(`Rehearsal walk failed: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
