/**
 * Choosing the right microphone on the classroom laptop (16 Dec 2026).
 *
 * The classroom laptop runs with two USB inputs plugged in:
 *   - Teacher clip-on lapel (BOYALINK, often Windows OS default)
 *   - Classroom conference speakerphone (Anker PowerConf S500, configured as `room` in the Class Recorder)
 *
 * Calling `getUserMedia` with no `deviceId` opens Windows' default mic — the teacher's chest lapel — with WebRTC
 * noiseSuppression filtering out distant children's voices. Games on the class screen prefer the saved `room`
 * microphone (or any speakerphone/conference device, or at worst a non-teacher mic), let the teacher override it,
 * and turn off browser WebRTC DSP in class so distant children can be heard clearly.
 */
import {
  hintRole,
  realInputs,
  resolveDevice,
  type DeviceProfile,
  type InputDevice,
  type SavedDevice,
} from "@/lib/recorder/devices";

export type ClassMicWhy = "chosen" | "recorder-room" | "room-hint" | "non-teacher" | "only-mic" | "none";

export interface PickedClassMic {
  device: InputDevice | null;
  why: ClassMicWhy;
  isTeacherClipOn: boolean;
  real: InputDevice[];
}

export function isRoomMic(d: InputDevice, profile?: DeviceProfile | null): boolean {
  if (profile?.room && resolveDevice(profile.room, [d]).status === "ok") return true;
  return hintRole(d.label) === "room";
}

export function isTeacherMic(d: InputDevice, profile?: DeviceProfile | null): boolean {
  if (isRoomMic(d, profile)) return false;
  if (profile && !profile.teacherOnPhone && profile.teacher && resolveDevice(profile.teacher, [d]).status === "ok") {
    return true;
  }
  return hintRole(d.label) === "teacher";
}

export function pickClassMic(
  devices: InputDevice[],
  opts: { profile?: DeviceProfile | null; chosen?: SavedDevice | null } = {},
): PickedClassMic {
  const real = realInputs(devices);
  if (real.length === 0) return { device: null, why: "none", isTeacherClipOn: false, real };

  if (opts.chosen) {
    const c = resolveDevice(opts.chosen, real);
    if (c.status === "ok") {
      return {
        device: c.device,
        why: "chosen",
        isTeacherClipOn: isTeacherMic(c.device, opts.profile),
        real,
      };
    }
  }

  if (opts.profile?.room) {
    const r = resolveDevice(opts.profile.room, real);
    if (r.status === "ok") {
      return { device: r.device, why: "recorder-room", isTeacherClipOn: false, real };
    }
  }

  const hintedRoom = real.find((d) => hintRole(d.label) === "room");
  if (hintedRoom) {
    return { device: hintedRoom, why: "room-hint", isTeacherClipOn: false, real };
  }

  const nonTeacher = real.find((d) => !isTeacherMic(d, opts.profile));
  if (nonTeacher) {
    return { device: nonTeacher, why: "non-teacher", isTeacherClipOn: false, real };
  }

  return {
    device: real[0],
    why: "only-mic",
    isTeacherClipOn: isTeacherMic(real[0], opts.profile),
    real,
  };
}

export function cleanMicLabel(label: string | null | undefined): string {
  const s = (label || "")
    .trim()
    .replace(/^(default|communications)\s*-\s*/i, "")
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return s || "Microphone";
}

const GAME_MIC_KEY = (userId?: string | null) => `hec-game-mic-v1:${userId || "anon"}`;

function ls(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadChosenGameMic(userId?: string | null): SavedDevice | null {
  try {
    const raw = ls()?.getItem(GAME_MIC_KEY(userId));
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedDevice> | null;
    if (p && typeof p.deviceId === "string" && p.deviceId) {
      return { deviceId: p.deviceId, groupId: String(p.groupId ?? ""), label: String(p.label ?? "") };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveChosenGameMic(userId: string | null | undefined, mic: SavedDevice | null): void {
  const store = ls();
  if (!store) return;
  try {
    const key = GAME_MIC_KEY(userId);
    if (!mic) store.removeItem(key);
    else store.setItem(key, JSON.stringify({ deviceId: mic.deviceId, groupId: mic.groupId, label: mic.label }));
  } catch {
    /* private window / storage blocked */
  }
}

export function gameAudioConstraints(
  opts: { classroom?: boolean; deviceId?: string | null; supported?: Record<string, boolean> | null } = {},
): MediaTrackConstraints {
  const c: Record<string, unknown> = opts.classroom
    ? {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      }
    : {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
  if (opts.classroom && opts.supported?.voiceIsolation) {
    c.voiceIsolation = false;
  }
  if (opts.deviceId) {
    c.deviceId = { exact: opts.deviceId };
  }
  return c as unknown as MediaTrackConstraints;
}
