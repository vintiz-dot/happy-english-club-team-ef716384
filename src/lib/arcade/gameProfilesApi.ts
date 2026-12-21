/**
 * Reads and writes `public.student_game_profiles` (custom avatars + student-level appearance & classroom privacy),
 * with transparent local caching so the feature works smoothly even before the migration is applied or offline.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  normalizeCustomAvatar,
  type CustomAvatarSpec,
  type StudentAvatarDisplayMode,
  type StudentGameProfile,
  type TeacherFacePolicy,
} from "./playerAvatars";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const LOCAL_PREFIX = "hec-student-game-profile:v1:";
const TEACHER_POLICY_PREFIX = "hec-teacher-face-policy:v1:";

const isTableMissing = (e: { code?: string; message?: string } | null): boolean =>
  !!e &&
  (e.code === "PGRST205" ||
    e.code === "42P01" ||
    /could not find the table|does not exist/i.test(e.message ?? ""));

function validMode(v: unknown): StudentAvatarDisplayMode {
  return v === "photo" || v === "custom" || v === "preset" || v === "initials" ? v : "auto";
}

function readLocalProfile(studentId: string): StudentGameProfile | null {
  if (!studentId || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_PREFIX + studentId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      studentId,
      customAvatar: parsed.customAvatar ? normalizeCustomAvatar(parsed.customAvatar) : null,
      displayMode: validMode(parsed.displayMode),
      hidePhotoOnClassScreen: parsed.hidePhotoOnClassScreen === true,
    };
  } catch {
    return null;
  }
}

function writeLocalProfile(profile: StudentGameProfile): void {
  if (!profile.studentId || typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_PREFIX + profile.studentId, JSON.stringify(profile));
  } catch {
    /* private window: in-memory/DB still works */
  }
}

function parseRow(row: Record<string, unknown>, fallbackId = ""): StudentGameProfile {
  const studentId = typeof row.student_id === "string" ? row.student_id : fallbackId;
  return {
    studentId,
    customAvatar: row.custom_avatar ? normalizeCustomAvatar(row.custom_avatar) : null,
    displayMode: validMode(row.display_mode),
    hidePhotoOnClassScreen: row.hide_photo_on_class_screen === true,
  };
}

/** Reads ONE student's game avatar & privacy profile (used by StudentProfileEdit and Home Missions). */
export async function fetchStudentGameProfile(studentId: string): Promise<StudentGameProfile> {
  const fallback: StudentGameProfile = readLocalProfile(studentId) ?? {
    studentId,
    customAvatar: null,
    displayMode: "auto",
    hidePhotoOnClassScreen: false,
  };
  if (!studentId) return fallback;
  try {
    const { data, error } = await db
      .from("student_game_profiles")
      .select("student_id, custom_avatar, display_mode, hide_photo_on_class_screen")
      .eq("student_id", studentId)
      .maybeSingle();
    if (error) {
      if (isTableMissing(error)) return fallback;
      return fallback;
    }
    if (!data) return fallback;
    const profile = parseRow(data as Record<string, unknown>, studentId);
    writeLocalProfile(profile);
    return profile;
  } catch {
    return fallback;
  }
}

/** Reads game avatar & privacy profiles for the selected class's students (teacher/admin view only). */
export async function fetchClassGameProfiles(studentIds: string[]): Promise<Map<string, StudentGameProfile>> {
  const map = new Map<string, StudentGameProfile>();
  const unique = [...new Set(studentIds.filter(Boolean))];
  for (const id of unique) {
    const local = readLocalProfile(id);
    if (local) map.set(id, local);
  }
  if (unique.length === 0) return map;
  try {
    const { data, error } = await db
      .from("student_game_profiles")
      .select("student_id, custom_avatar, display_mode, hide_photo_on_class_screen")
      .in("student_id", unique);
    if (error || !Array.isArray(data)) return map;
    for (const r of data as Record<string, unknown>[]) {
      const p = parseRow(r);
      if (p.studentId) {
        map.set(p.studentId, p);
        writeLocalProfile(p);
      }
    }
  } catch {
    /* degrade gracefully to cached/default profiles */
  }
  return map;
}

/** Saves a student's custom avatar, game display choice, or classroom privacy toggle. */
export async function saveStudentGameProfile(
  studentId: string,
  patch: {
    customAvatar?: CustomAvatarSpec | null;
    displayMode?: StudentAvatarDisplayMode;
    hidePhotoOnClassScreen?: boolean;
  },
): Promise<StudentGameProfile> {
  const current = await fetchStudentGameProfile(studentId);
  const next: StudentGameProfile = {
    studentId,
    customAvatar: patch.customAvatar !== undefined ? patch.customAvatar : current.customAvatar,
    displayMode: patch.displayMode !== undefined ? patch.displayMode : current.displayMode,
    hidePhotoOnClassScreen:
      patch.hidePhotoOnClassScreen !== undefined ? patch.hidePhotoOnClassScreen : current.hidePhotoOnClassScreen,
  };
  writeLocalProfile(next);

  const payload = {
    student_id: studentId,
    custom_avatar: next.customAvatar,
    display_mode: next.displayMode,
    hide_photo_on_class_screen: next.hidePhotoOnClassScreen,
    updated_at: new Date().toISOString(),
  };

  const { error } = await db
    .from("student_game_profiles")
    .upsert(payload, { onConflict: "student_id" });

  if (error && !isTableMissing(error)) {
    throw new Error(error.message || "Could not save game avatar settings.");
  }
  return next;
}

/** Remembers a teacher's preferred classroom face policy per class on this device. */
export function readTeacherFacePolicy(classId: string | null | undefined): TeacherFacePolicy {
  if (!classId || typeof window === "undefined") return "student_choice";
  try {
    const v = localStorage.getItem(TEACHER_POLICY_PREFIX + classId);
    if (v === "avatars_only" || v === "photos_allowed" || v === "initials_only" || v === "student_choice") {
      return v;
    }
  } catch {
    /* ignore */
  }
  return "student_choice";
}

export function writeTeacherFacePolicy(classId: string | null | undefined, policy: TeacherFacePolicy): void {
  if (!classId || typeof window === "undefined") return;
  try {
    localStorage.setItem(TEACHER_POLICY_PREFIX + classId, policy);
  } catch {
    /* ignore */
  }
}
