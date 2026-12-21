/**
 * Executes validated Pinky plans against HEC LMS classroom systems:
 * points & stars (with Absent/Excused register holding & board celebrations),
 * attendance register, timer, random student picker, teams, dice, random number,
 * generative background music, focus chime, noise meter, reminders, screen navigation,
 * and on-screen control manipulation.
 */
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { playChime } from "@/components/classroom-tools/audio";
import { music, type Mood } from "@/components/classroom-tools/generativeMusic";
import { awardPoints } from "@/lib/pointsHelper";
import { announceVoiceAward } from "@/lib/voiceAward/events";
import { formatNote, saveKey, signed, skillLabel } from "@/lib/voiceAward/flow";
import type { VoiceAwardSkill } from "@/lib/voiceAward/types";
import { PINKY_CONFIG, pinkyCopy } from "./brand";
import type { PinkyRosterStudent } from "./names";
import type { PinkyLang } from "./prefs";
import { invalidatePinkyRosterCache } from "./roster";
import { executeScreenDomStep, resolveHecScreenRoute } from "./screenMap";
import { speakPinkyReply } from "./speech";

export interface PinkyTeamGroup {
  label: string;
  refs: string[];
  saved?: boolean;
}

export interface PinkyRunnerBridge {
  userId: string;
  lang: PinkyLang;
  classId: string | null;
  sessionId: string | null;
  roster: PinkyRosterStudent[];
  teams: PinkyTeamGroup[];
  setTeams(teams: PinkyTeamGroup[]): void;
  pickedRef: string | null;
  setPickedRef(ref: string | null): void;
  /** Single-student award bridge into VoiceAwardContext (handles waiting register, VoiceAwardCard, undo stack, and voiceprint learning). */
  awardSingleStudent(opts: {
    student: PinkyRosterStudent;
    points: number;
    skill: VoiceAwardSkill | null;
    heard: string;
    immediate: boolean;
  }): Promise<string>;
  /** Holds points for an Absent/Excused student in VoiceAwardContext's waiting list. */
  holdForRegister(opts: {
    student: PinkyRosterStudent;
    points: number;
    skill: VoiceAwardSkill | null;
    heard: string;
    mark: "Absent" | "Excused";
  }): void;
  /** Invalidates React Query caches for a class after writes. */
  invalidateClassQueries(classId: string): void;
  /** Checks waiting points right after an attendance mark update. */
  recheckRegisterWaiting(): Promise<void>;
  confirmOpenCard(): void;
  cancelOpenCard(): void;
  undoLastAward(): Promise<void>;
  openClassroomTools(toolId?: string): void;
  navigate(to: string): void;
  timer: {
    start(seconds?: number): void;
    pause(): void;
    resume(): void;
    reset(): void;
  };
  noiseMeter: {
    start(): void;
    stop(): void;
  };
  scheduleWhenTimerEnds(fn: () => void): void;
}

function resolveGroupStudents(
  group: any,
  roster: PinkyRosterStudent[],
  teams: PinkyTeamGroup[],
): PinkyRosterStudent[] {
  let list = [...roster];
  if (!group || typeof group !== "object") return list.filter((s) => s.here !== false);

  if (group.here === true) list = list.filter((s) => s.here !== false);
  else if (group.absent === true) list = list.filter((s) => s.here === false);

  if (Array.isArray(group.except) && group.except.length) {
    const ex = new Set(group.except.map(String));
    list = list.filter((s) => !ex.has(s.ref));
  }
  if (Array.isArray(group.inTeam) && group.inTeam.length) {
    const labels = new Set(group.inTeam.map((t: unknown) => String(t).toLowerCase()));
    const refs = new Set(
      teams.filter((t) => labels.has(t.label.toLowerCase())).flatMap((t) => t.refs),
    );
    list = list.filter((s) => refs.has(s.ref));
  }
  if (Array.isArray(group.notInTeam) && group.notInTeam.length) {
    const labels = new Set(group.notInTeam.map((t: unknown) => String(t).toLowerCase()));
    const refs = new Set(
      teams.filter((t) => labels.has(t.label.toLowerCase())).flatMap((t) => t.refs),
    );
    list = list.filter((s) => !refs.has(s.ref));
  }
  const byKey = group.by === "today" ? "today" : "month";
  if (Number(group.top) > 0) {
    list.sort((a, b) => (b.pts?.[byKey] ?? 0) - (a.pts?.[byKey] ?? 0));
    list = list.slice(0, Number(group.top));
  } else if (Number(group.bottom) > 0) {
    list.sort((a, b) => (a.pts?.[byKey] ?? 0) - (b.pts?.[byKey] ?? 0));
    list = list.slice(0, Number(group.bottom));
  }
  return list;
}

export function resolvePointsTargets(
  to: any,
  roster: PinkyRosterStudent[],
  teams: PinkyTeamGroup[],
  pickedRef: string | null,
): PinkyRosterStudent[] {
  const byRef = new Map(roster.map((s) => [s.ref, s]));
  if (to === "class") {
    return roster.filter((s) => s.here !== false);
  }
  if (to === "picked") {
    const hit = pickedRef ? byRef.get(pickedRef) : undefined;
    return hit ? [hit] : [];
  }
  if (to === "teams") {
    const refs = new Set(teams.flatMap((t) => t.refs));
    return roster.filter((s) => refs.has(s.ref) && s.here !== false);
  }
  if (to && typeof to === "object") {
    if (Array.isArray(to.students)) {
      return to.students
        .map((r: unknown) => byRef.get(String(r)))
        .filter((s: PinkyRosterStudent | undefined): s is PinkyRosterStudent => !!s);
    }
    if (to.team) {
      const low = String(to.team).toLowerCase();
      const hit = teams.find(
        (t) => t.label.toLowerCase() === low || t.label.toLowerCase().endsWith(low),
      );
      if (!hit) return [];
      return hit.refs
        .map((r) => byRef.get(r))
        .filter((s): s is PinkyRosterStudent => !!s && s.here !== false);
    }
    if (to.group) {
      return resolveGroupStudents(to.group, roster, teams);
    }
  }
  return [];
}

/**
 * Minor/simple actions execute immediately with NO verification/confirmation step,
 * even when `autoDo` is off or voice confidence is unsure.
 * Only database-mutating actions (`points`, `register`, `homework`, `undo`) and
 * any unrecognized step type ask to confirm when safety confirmation is active.
 */
export const MUTATING_PINKY_STEPS = new Set([
  "points",
  "register",
  "homework",
  "undo",
]);

export const SIMPLE_PINKY_STEPS = new Set([
  "open",
  "close",
  "confirm_card",
  "cancel_card",
  "timer",
  "timer_control",
  "pick",
  "dice",
  "number",
  "teams",
  "music",
  "chime",
  "noise",
  "leaderboard",
  "screen",
  "remind",
  "press",
  "scroll",
  "fill",
]);

export function isSimplePinkyStep(step: unknown): boolean {
  if (!step || typeof step !== "object") return false;
  const action = String((step as { do?: unknown }).do ?? "");
  return SIMPLE_PINKY_STEPS.has(action);
}

/** True only when a plan contains at least one non-simple (DB-mutating or unknown) step. */
export function planNeedsConfirmation(steps: unknown[]): boolean {
  if (!Array.isArray(steps) || steps.length === 0) return false;
  return steps.some((step) => !isSimplePinkyStep(step));
}

/** Human-readable preview of a planned turn (used when mutating plans need confirmation). */
export function summarizePinkyPlan(
  steps: any[],
  roster: PinkyRosterStudent[],
  lang: PinkyLang,
): string {
  const vi = lang === "vi";
  const byRef = new Map(roster.map((s) => [s.ref, s.name]));
  const parts: string[] = [];

  for (const st of steps) {
    if (!st || typeof st !== "object") continue;
    if (st.do === "points") {
      const pts = Number(st.points || 0);
      const sk = st.skill ? ` (${skillLabel(st.skill as VoiceAwardSkill)})` : "";
      let who = "";
      if (st.to === "class") who = vi ? "cả lớp" : "everyone present";
      else if (st.to === "picked") who = vi ? "bạn vừa chọn" : "picked student";
      else if (st.to?.team) who = String(st.to.team);
      else if (Array.isArray(st.to?.students)) {
        who = st.to.students.map((r: string) => byRef.get(r) || r).join(", ");
      } else {
        who = vi ? "nhóm học sinh" : "selected group";
      }
      parts.push(`${who}: ${signed(pts)}${sk}`);
    } else if (st.do === "timer") {
      const mins = Math.floor(st.seconds / 60);
      const secs = st.seconds % 60;
      const dur = mins > 0 ? `${mins}m${secs ? ` ${secs}s` : ""}` : `${secs}s`;
      parts.push(vi ? `Hẹn giờ ${dur}` : `Timer ${dur}`);
    } else if (st.do === "register") {
      parts.push(vi ? "Cập nhật điểm danh" : "Update attendance");
    } else if (st.do === "open") {
      parts.push(vi ? `Mở ${st.tab}` : `Open ${st.tab}`);
    } else if (st.do === "pick") {
      parts.push(vi ? "Chọn ngẫu nhiên 1 học sinh" : "Pick a random student");
    } else if (st.do === "teams") {
      parts.push(vi ? "Chia đội" : "Make teams");
    } else {
      parts.push(String(st.do));
    }
  }
  return parts.join(" • ");
}

function delayMsUntilTime(hm: string): number {
  const [hh, mm] = hm.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(hh, mm, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return Math.max(1000, target.getTime() - now.getTime());
}

export async function executePinkySteps(opts: {
  steps: any[];
  heardText: string;
  immediate: boolean;
  bridge: PinkyRunnerBridge;
}): Promise<{ summary: string; spokeCustom: boolean }> {
  const { steps, heardText, immediate, bridge } = opts;
  const vi = bridge.lang === "vi";
  const copy = pinkyCopy(bridge.lang, PINKY_CONFIG);
  const outcomes: string[] = [];
  let navigated = false;
  let spokeCustom = false;

  const runSingleStep = async (st: any): Promise<void> => {
    if (!st || typeof st !== "object") return;

    // Handle delayed scheduling (`in`, `at`, `when === "timer_end"`)
    if (Number(st.in) > 0 && st.do !== "remind") {
      const waitSec = Number(st.in);
      const clone = { ...st };
      delete clone.in;
      window.setTimeout(() => {
        void runSingleStep(clone);
      }, waitSec * 1000);
      outcomes.push(
        vi ? `Đã hẹn sau ${waitSec} giây` : `Scheduled in ${waitSec}s`,
      );
      return;
    }
    if (typeof st.at === "string" && st.at && st.do !== "remind") {
      const waitMs = delayMsUntilTime(st.at);
      const clone = { ...st };
      delete clone.at;
      window.setTimeout(() => {
        void runSingleStep(clone);
      }, waitMs);
      outcomes.push(vi ? `Đã hẹn lúc ${st.at}` : `Scheduled for ${st.at}`);
      return;
    }
    if (st.when === "timer_end") {
      const clone = { ...st };
      delete clone.when;
      bridge.scheduleWhenTimerEnds(() => {
        void runSingleStep(clone);
      });
      outcomes.push(
        vi ? "Sẽ thực hiện khi đồng hồ hết giờ" : "Scheduled for when the timer ends",
      );
      return;
    }

    switch (st.do) {
      case "confirm_card":
        bridge.confirmOpenCard();
        outcomes.push(copy.doneSpoken);
        return;

      case "cancel_card":
      case "close":
        bridge.cancelOpenCard();
        outcomes.push(copy.cancelledSpoken);
        return;

      case "undo":
        await bridge.undoLastAward();
        return;

      case "points": {
        if (!bridge.classId || !bridge.sessionId) {
          outcomes.push(
            vi
              ? "Chưa có buổi học nào đang mở để cộng điểm."
              : "No active lesson is open for points right now.",
          );
          return;
        }
        const targets = resolvePointsTargets(
          st.to,
          bridge.roster,
          bridge.teams,
          bridge.pickedRef,
        );
        if (!targets.length) {
          outcomes.push(
            vi
              ? "Không tìm thấy học sinh phù hợp trong lớp hiện tại."
              : "Could not find matching students in this class.",
          );
          return;
        }
        const pts = Math.max(-100, Math.min(100, Math.round(Number(st.points || 0))));
        if (pts === 0) return;
        const skill = (st.skill as VoiceAwardSkill | null) ?? null;

        if (targets.length === 1) {
          const line = await bridge.awardSingleStudent({
            student: targets[0],
            points: pts,
            skill,
            heard: heardText,
            immediate,
          });
          if (line) outcomes.push(line);
          return;
        }

        // Batch award for multiple students / whole class / team
        const presentStudents: PinkyRosterStudent[] = [];
        for (const student of targets) {
          if (student.mark === "Absent" || student.mark === "Excused") {
            bridge.holdForRegister({
              student,
              points: pts,
              skill,
              heard: heardText,
              mark: student.mark,
            });
          } else {
            presentStudents.push(student);
          }
        }

        if (presentStudents.length > 0) {
          const result = await awardPoints({
            studentIds: presentStudents.map((s) => s.id),
            classId: bridge.classId,
            skill: saveKey({ points: pts, skill }),
            points: pts,
            sessionId: bridge.sessionId,
            notes: formatNote(skill, heardText),
            allowOffline: true,
            userId: bridge.userId,
          });
          bridge.invalidateClassQueries(bridge.classId);
          // Celebrate up to 3 students on the board overlay so we don't flood a 25-student class
          presentStudents.slice(0, 3).forEach((s, idx) => {
            announceVoiceAward({
              classId: bridge.classId!,
              studentId: s.id,
              studentName: s.name,
              points: pts,
              skill,
              transactionId: result.transactionIds[idx] ?? null,
            });
          });
          const label =
            presentStudents.length <= 3
              ? presentStudents.map((s) => s.name).join(", ")
              : vi
                ? `${presentStudents.length} học sinh`
                : `${presentStudents.length} students`;
          outcomes.push(`${label} ${signed(pts)} ${skillLabel(skill)}`);
        }
        return;
      }

      case "register": {
        if (!bridge.sessionId) {
          outcomes.push(
            vi ? "Chưa có buổi học đang mở để điểm danh." : "No active lesson session for attendance.",
          );
          return;
        }
        const byRef = new Map(bridge.roster.map((s) => [s.ref, s]));
        const absentSet = new Set<string>(Array.isArray(st.absent) ? st.absent.map(String) : []);
        const lateSet = new Set<string>(Array.isArray(st.late) ? st.late.map(String) : []);
        const presentRefs: string[] =
          st.present === "rest"
            ? bridge.roster
                .map((s) => s.ref)
                .filter((r) => !absentSet.has(r) && !lateSet.has(r))
            : Array.isArray(st.present)
              ? st.present.map(String)
              : [];

        const rows: Array<{
          session_id: string;
          student_id: string;
          status: string;
          marked_by: string;
          marked_at: string;
        }> = [];
        const nowIso = new Date().toISOString();

        for (const r of presentRefs) {
          const s = byRef.get(r);
          if (s) rows.push({ session_id: bridge.sessionId, student_id: s.id, status: "Present", marked_by: bridge.userId, marked_at: nowIso });
        }
        for (const r of lateSet) {
          const s = byRef.get(r);
          if (s) rows.push({ session_id: bridge.sessionId, student_id: s.id, status: "Late", marked_by: bridge.userId, marked_at: nowIso });
        }
        for (const r of absentSet) {
          const s = byRef.get(r);
          if (s) rows.push({ session_id: bridge.sessionId, student_id: s.id, status: "Absent", marked_by: bridge.userId, marked_at: nowIso });
        }

        if (rows.length > 0) {
          const { error } = await supabase
            .from("attendance")
            .upsert(rows, { onConflict: "session_id,student_id" });
          if (!error) {
            invalidatePinkyRosterCache();
            if (bridge.classId) bridge.invalidateClassQueries(bridge.classId);
            await bridge.recheckRegisterWaiting();
            outcomes.push(
              vi
                ? `Đã cập nhật điểm danh (${rows.length} học sinh).`
                : `Updated attendance (${rows.length} student${rows.length === 1 ? "" : "s"}).`,
            );
          }
        }
        return;
      }

      case "timer": {
        const secs = Math.max(1, Math.min(7200, Number(st.seconds || 60)));
        bridge.timer.start(secs);
        if (st.start === false) bridge.timer.pause();
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        const txt =
          mins > 0
            ? vi
              ? `Đã bật hẹn giờ ${mins} phút${rem ? ` ${rem} giây` : ""}.`
              : `Started a ${mins} minute${mins === 1 ? "" : "s"}${rem ? ` ${rem} second` : ""} timer.`
            : vi
              ? `Đã bật hẹn giờ ${rem} giây.`
              : `Started a ${rem} second timer.`;
        outcomes.push(txt);
        return;
      }

      case "timer_control": {
        if (st.action === "pause") {
          bridge.timer.pause();
          outcomes.push(vi ? "Đã tạm dừng đồng hồ." : "Paused the timer.");
        } else if (st.action === "resume") {
          bridge.timer.resume();
          outcomes.push(vi ? "Đã tiếp tục đồng hồ." : "Resumed the timer.");
        } else {
          bridge.timer.reset();
          outcomes.push(vi ? "Đã đặt lại đồng hồ." : "Reset the timer.");
        }
        return;
      }

      case "pick": {
        const pool = bridge.roster.filter((s) => s.here !== false);
        if (!pool.length) {
          bridge.openClassroomTools("spinner");
          outcomes.push(vi ? "Đã mở vòng quay tên." : "Opened the name spinner.");
          return;
        }
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        bridge.setPickedRef(chosen.ref);
        const display = chosen.nicknames[0] ? `${chosen.name} (${chosen.nicknames[0]})` : chosen.name;
        const line = vi ? `Bạn được chọn: ${display}!` : `Picked ${display}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "dice": {
        const count = Number(st.count) === 2 ? 2 : 1;
        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const line =
          count === 2
            ? vi
              ? `Xúc xắc: ${d1} và ${d2} (tổng ${d1 + d2}).`
              : `Rolled ${d1} and ${d2} (total ${d1 + d2}).`
            : vi
              ? `Xúc xắc ra số ${d1}!`
              : `Rolled a ${d1}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "number": {
        const max = Math.max(2, Number(st.max || 10));
        const val = 1 + Math.floor(Math.random() * max);
        const line = vi ? `Số ngẫu nhiên (1–${max}): ${val}!` : `Random number (1–${max}): ${val}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "teams": {
        const pool = [...bridge.roster.filter((s) => s.here !== false)];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const customNames: string[] = Array.isArray(st.names) ? st.names.map(String) : [];
        let built: PinkyTeamGroup[] = [];
        if (Array.isArray(st.groups) && st.groups.length) {
          built = st.groups.map((refs: string[], idx: number) => ({
            label: customNames[idx] || (vi ? `Đội ${idx + 1}` : `Team ${idx + 1}`),
            refs,
          }));
        } else if (pool.length > 0) {
          const count = st.size
            ? Math.max(2, Math.ceil(pool.length / Number(st.size)))
            : Math.max(2, Math.min(pool.length, Number(st.count || 2)));
          built = Array.from({ length: count }, (_, idx) => ({
            label: customNames[idx] || (vi ? `Đội ${idx + 1}` : `Team ${idx + 1}`),
            refs: [],
          }));
          pool.forEach((student, idx) => {
            built[idx % count].refs.push(student.ref);
          });
        }
        if (built.length) {
          bridge.setTeams(built);
          const byRef = new Map(bridge.roster.map((s) => [s.ref, s.nicknames[0] || s.name.split(/\s+/).slice(-1)[0]]));
          const preview = built
            .map((t) => `${t.label}: ${t.refs.map((r) => byRef.get(r) || r).join(", ")}`)
            .join(" | ");
          outcomes.push(preview);
        } else {
          bridge.openClassroomTools("teams");
          outcomes.push(vi ? "Đã mở chia đội." : "Opened Team Maker.");
        }
        return;
      }

      case "music": {
        if (st.mood === "off") {
          music.stop();
          outcomes.push(vi ? "Đã tắt nhạc nền." : "Stopped background music.");
        } else {
          const mood = (["calm", "energetic", "space"].includes(st.mood) ? st.mood : "calm") as Mood;
          music.play(mood);
          outcomes.push(vi ? `Đang phát nhạc nền (${mood}).` : `Playing ${mood} music.`);
        }
        return;
      }

      case "chime":
        playChime();
        outcomes.push(vi ? "Đã rung chuông tập trung." : "Rang the focus chime.");
        return;

      case "noise":
        if (st.on !== false) {
          bridge.noiseMeter.start();
          outcomes.push(vi ? "Đã bật đo tiếng ồn." : "Started the noise meter.");
        } else {
          bridge.noiseMeter.stop();
          outcomes.push(vi ? "Đã tắt đo tiếng ồn." : "Stopped the noise meter.");
        }
        return;

      case "leaderboard":
        bridge.navigate("/teacher/leaderboards");
        navigated = true;
        outcomes.push(vi ? "Đã mở bảng xếp hạng." : "Opened the leaderboard.");
        return;

      case "screen": {
        const toolMap: Record<string, string> = {
          timer: "timer",
          teams: "teams",
          pick: "spinner",
          dice: "dice",
          number: "number",
          board: "board",
        };
        bridge.openClassroomTools(toolMap[st.tool] || "timer");
        outcomes.push(vi ? "Đã mở công cụ lớp học." : "Opened Classroom Tools.");
        return;
      }

      case "open": {
        const route = resolveHecScreenRoute(st.tab, bridge.classId);
        if (route === "__OPEN_TOOLS__") {
          bridge.openClassroomTools();
          outcomes.push(vi ? "Đã mở công cụ lớp học." : "Opened Classroom Tools.");
        } else if (route) {
          bridge.navigate(route);
          navigated = true;
          outcomes.push(vi ? `Đã mở ${st.tab}.` : `Opened ${st.tab}.`);
        }
        return;
      }

      case "homework": {
        if (!bridge.classId) {
          bridge.navigate("/teacher/assignments");
          outcomes.push(vi ? "Đã mở trang bài tập." : "Opened Assignments.");
          return;
        }
        const dueDate =
          typeof st.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(st.due)
            ? st.due
            : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
        const { error } = await (supabase as any).from("assignments").insert({
          class_id: bridge.classId,
          title: String(st.title).slice(0, 140),
          description: st.details ? String(st.details).slice(0, 1200) : null,
          due_date: dueDate,
          created_by: bridge.userId,
        });
        if (!error) {
          outcomes.push(
            vi ? `Đã tạo bài tập “${st.title}”.` : `Created homework “${st.title}”.`,
          );
        } else {
          bridge.navigate("/teacher/assignments");
          outcomes.push(vi ? "Đã mở trang bài tập để kiểm tra." : "Opened Assignments to finish setup.");
        }
        return;
      }

      case "remind": {
        const text = String(st.text || "").trim();
        if (!text) return;
        const ms = Number(st.in) > 0 ? Number(st.in) * 1000 : typeof st.at === "string" ? delayMsUntilTime(st.at) : 60_000;
        window.setTimeout(() => {
          playChime();
          const msg = `${PINKY_CONFIG.assistantName}: ${text}`;
          toast.info(msg);
          void speakPinkyReply(text, { lang: bridge.lang });
        }, ms);
        outcomes.push(
          vi ? `Đã đặt lời nhắc: “${text}”.` : `Reminder set: “${text}”.`,
        );
        return;
      }

      case "press":
      case "scroll":
      case "fill": {
        if (navigated || st.on) {
          await new Promise((r) => window.setTimeout(r, 420));
        }
        const ok = executeScreenDomStep(st);
        if (ok) {
          outcomes.push(copy.doneSpoken);
        }
        return;
      }
    }
  };

  for (const st of steps) {
    await runSingleStep(st);
  }

  return {
    summary: outcomes.filter(Boolean).join(" • ") || copy.doneSpoken,
    spokeCustom,
  };
}
