import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildHomeMissionPlayers,
  isUploadedPhotoUrl,
  renderCustomAvatarDataUri,
  renderCustomAvatarSvg,
  resolveStudentGameFace,
  seedCustomAvatar,
} from "../src/lib/arcade/playerAvatars";
import { CONCEPT_PROMPTS } from "../src/lib/arcade/conceptPrompts";
import { LOOKS } from "../src/lib/arcade/looks";
import { SIGN_WORDS } from "../src/components/arcade/world/materials";

const REPO = resolve(import.meta.dir, "..");

describe("Student game avatars, custom studio & multi-layer privacy", () => {
  test("students with NO uploads automatically receive a seeded preset avatar", () => {
    const faceA = resolveStudentGameFace({
      id: "stu-001",
      name: "Nguyen Minh Anh",
      uploadedOrDbAvatarUrl: null,
      profile: null,
      context: "class_board",
    });
    expect(faceA.kind).toBe("preset");
    expect(faceA.src).toBeTruthy();
    expect(faceA.hasUploadedPhoto).toBe(false);

    // Deterministic for the same student ID across games
    const faceA2 = resolveStudentGameFace({
      id: "stu-001",
      name: "Nguyen Minh Anh",
      uploadedOrDbAvatarUrl: "",
      profile: null,
      context: "class_board",
    });
    expect(faceA2.src).toBe(faceA.src);
  });

  test("students WITH uploaded photos can build and choose their own custom avatar without losing their upload", () => {
    const uploadedUrl = "https://example.supabase.co/storage/v1/object/public/student-avatars/stu-002/123.jpg";
    expect(isUploadedPhotoUrl(uploadedUrl)).toBe(true);

    const customSpec = seedCustomAvatar("stu-002");
    const svg = renderCustomAvatarSvg(customSpec);
    expect(svg).toContain("<svg");
    const uri = renderCustomAvatarDataUri(customSpec);
    expect(uri.startsWith("data:image/svg+xml;utf8,")).toBe(true);

    // Choosing 'custom' wears their custom avatar even though uploadedUrl is still present
    const chosenCustom = resolveStudentGameFace({
      id: "stu-002",
      name: "Tran Bao Nam",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { customAvatar: customSpec, displayMode: "custom", hidePhotoOnClassScreen: false },
      context: "class_board",
    });
    expect(chosenCustom.kind).toBe("custom");
    expect(chosenCustom.src).toBe(uri);
    expect(chosenCustom.hasUploadedPhoto).toBe(true);
    expect(chosenCustom.hasCustomAvatar).toBe(true);

    // Switching back to 'photo' restores their real uploaded photo immediately
    const chosenPhoto = resolveStudentGameFace({
      id: "stu-002",
      name: "Tran Bao Nam",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { customAvatar: customSpec, displayMode: "photo", hidePhotoOnClassScreen: false },
      context: "class_board",
    });
    expect(chosenPhoto.kind).toBe("photo");
    expect(chosenPhoto.src).toBe(uploadedUrl);
  });

  test("student-level classroom privacy ('hidePhotoOnClassScreen') blocks real photo on class screen even when teacher enables photos", () => {
    const uploadedUrl = "https://example.supabase.co/storage/v1/object/public/student-avatars/stu-003/photo.png";
    const customSpec = seedCustomAvatar("stu-003");

    // On class board with teacherPolicy='photos_allowed': student opt-out STILL hides real photo!
    const onBoardWithCustom = resolveStudentGameFace({
      id: "stu-003",
      name: "Le Thu Ha",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { customAvatar: customSpec, displayMode: "photo", hidePhotoOnClassScreen: true },
      context: "class_board",
      teacherPolicy: "photos_allowed",
    });
    expect(onBoardWithCustom.kind).toBe("custom");
    expect(onBoardWithCustom.src).not.toBe(uploadedUrl);
    expect(onBoardWithCustom.privacyProtected).toBe(true);

    // Without custom avatar, falls back to preset avatar rather than exposing real photo
    const onBoardPresetFallback = resolveStudentGameFace({
      id: "stu-003",
      name: "Le Thu Ha",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { customAvatar: null, displayMode: "photo", hidePhotoOnClassScreen: true },
      context: "class_board",
      teacherPolicy: "photos_allowed",
    });
    expect(onBoardPresetFallback.kind).toBe("preset");
    expect(onBoardPresetFallback.src).not.toBe(uploadedUrl);

    // On their own private Home Mission device, only the child sees themselves
    const atHome = resolveStudentGameFace({
      id: "stu-003",
      name: "Le Thu Ha",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { customAvatar: customSpec, displayMode: "photo", hidePhotoOnClassScreen: true },
      context: "home_mission",
    });
    expect(atHome.kind).toBe("photo");
    expect(atHome.src).toBe(uploadedUrl);
  });

  test("teacher toggles ('avatars_only', 'initials_only') and session masks override class screen faces cleanly", () => {
    const uploadedUrl = "https://example.supabase.co/storage/v1/object/public/student-avatars/stu-004/photo.jpg";

    const avatarsOnly = resolveStudentGameFace({
      id: "stu-004",
      name: "Pham Gia Huy",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: { displayMode: "photo", hidePhotoOnClassScreen: false },
      context: "class_board",
      teacherPolicy: "avatars_only",
    });
    expect(avatarsOnly.kind).toBe("preset");
    expect(avatarsOnly.src).not.toBe(uploadedUrl);

    const initialsOnly = resolveStudentGameFace({
      id: "stu-004",
      name: "Pham Gia Huy",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: null,
      context: "class_board",
      teacherPolicy: "initials_only",
    });
    expect(initialsOnly.kind).toBe("initials");
    expect(initialsOnly.src).toBeNull();
    expect(initialsOnly.initials).toBe("PH");

    const sessionMasked = resolveStudentGameFace({
      id: "stu-004",
      name: "Pham Gia Huy",
      uploadedOrDbAvatarUrl: uploadedUrl,
      profile: null,
      context: "class_board",
      teacherPolicy: "student_choice",
      sessionMaskedIds: new Set(["stu-004"]),
    });
    expect(sessionMasked.kind).toBe("initials");
    expect(sessionMasked.src).toBeNull();
  });

  test("Home Missions build strictly a 1-child player array and never query classmates", () => {
    const players = buildHomeMissionPlayers({
      studentId: "only-child-id",
      name: "Linh",
      uploadedOrDbAvatarUrl: null,
      profile: null,
    });
    expect(players.length).toBe(1);
    expect(players[0].id).toBe("only-child-id");
    expect(players[0].name).toBe("Linh");
    expect(players[0].avatarUrl).toBeTruthy();

    const missionsSrc = readFileSync(resolve(REPO, "src/components/arcade/home/Missions.tsx"), "utf8");
    expect(missionsSrc).toContain("buildHomeMissionPlayers");
    expect(missionsSrc).not.toContain("fetchClassGameProfiles");
    expect(missionsSrc).toContain("crews={1}");
  });
});

describe("Handcrafted non-AI game world & prompt quality", () => {
  test("city themes and street signboards feature local Hanoi & HEC identity rather than generic placeholder words", () => {
    expect(LOOKS.some((l) => l.id === "lantern")).toBe(true);
    expect(LOOKS.some((l) => l.id === "westlake")).toBe(true);
    expect(SIGN_WORDS).toContain("BANH MI");
    expect(SIGN_WORDS).toContain("HEC CLUB");
    expect(SIGN_WORDS).toContain("OLD QUARTER");
  });

  test("conceptual game prompts contain zero absurd AI-slop throwaway distractors", () => {
    const bannedSlop = /(grows wings|turns bright purple|turned into an airplane|swimming pool|tall trees|illegal on Tuesdays|melt into vanilla)/i;
    for (const list of Object.values(CONCEPT_PROMPTS)) {
      for (const p of list) {
        for (const opt of p.options) {
          expect(bannedSlop.test(opt)).toBe(false);
        }
      }
    }
  });
});
