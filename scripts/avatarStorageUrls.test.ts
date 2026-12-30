import { describe, expect, test } from "bun:test";
import { resolveSupabaseStorageUrl } from "../src/lib/supabaseUrl";

const PROD_LOC = {
  origin: "https://user.hanoienglish.com",
  hostname: "user.hanoienglish.com",
};

const PREVIEW_LOC = {
  origin: "https://fix-avatars.happy-class-mate.pages.dev",
  hostname: "fix-avatars.happy-class-mate.pages.dev",
};

const LOCAL_LOC = {
  origin: "http://localhost:8095",
  hostname: "localhost",
};

const DIRECT = "https://aswgmbefikhsnhogtryv.supabase.co";

describe("resolveSupabaseStorageUrl", () => {
  test("rewrites retired yxdcngazogqmrffllbkl.supabase.co avatar URLs to /sb on production", () => {
    const legacyTeacher =
      "https://yxdcngazogqmrffllbkl.supabase.co/storage/v1/object/public/teacher-avatars/dcd3379d-b8f9-4d5b-8ab5-54f29bdcda63/1762832905800.png";
    const legacyStudent =
      "https://yxdcngazogqmrffllbkl.supabase.co/storage/v1/object/public/student-avatars/333c247a-612e-4e4e-b000-273f0c85859f/1787225830723.jpg";

    expect(resolveSupabaseStorageUrl(legacyTeacher, DIRECT, PROD_LOC)).toBe(
      "https://user.hanoienglish.com/sb/storage/v1/object/public/teacher-avatars/dcd3379d-b8f9-4d5b-8ab5-54f29bdcda63/1762832905800.png",
    );
    expect(resolveSupabaseStorageUrl(legacyStudent, DIRECT, PROD_LOC)).toBe(
      "https://user.hanoienglish.com/sb/storage/v1/object/public/student-avatars/333c247a-612e-4e4e-b000-273f0c85859f/1787225830723.jpg",
    );
  });

  test("rewrites retired yxdcngazogqmrffllbkl.supabase.co avatar URLs to live project on localhost", () => {
    const legacy =
      "https://yxdcngazogqmrffllbkl.supabase.co/storage/v1/object/public/student-avatars/abc/123.jpg";
    expect(resolveSupabaseStorageUrl(legacy, DIRECT, LOCAL_LOC)).toBe(
      "https://aswgmbefikhsnhogtryv.supabase.co/storage/v1/object/public/student-avatars/abc/123.jpg",
    );
  });

  test("rewrites direct aswgmbefikhsnhogtryv.supabase.co storage URLs to /sb on production and Pages previews", () => {
    const directAvatar =
      "https://aswgmbefikhsnhogtryv.supabase.co/storage/v1/object/public/student-avatars/abc/456.webp?t=99";
    expect(resolveSupabaseStorageUrl(directAvatar, DIRECT, PROD_LOC)).toBe(
      "https://user.hanoienglish.com/sb/storage/v1/object/public/student-avatars/abc/456.webp?t=99",
    );
    expect(resolveSupabaseStorageUrl(directAvatar, DIRECT, PREVIEW_LOC)).toBe(
      "https://fix-avatars.happy-class-mate.pages.dev/sb/storage/v1/object/public/student-avatars/abc/456.webp?t=99",
    );
  });

  test("adapts stored user.hanoienglish.com/sb/storage/v1 URLs across localhost and preview hosts", () => {
    const storedProxyUrl =
      "https://user.hanoienglish.com/sb/storage/v1/object/public/teacher-avatars/t1/999.png";
    expect(resolveSupabaseStorageUrl(storedProxyUrl, DIRECT, LOCAL_LOC)).toBe(
      "https://aswgmbefikhsnhogtryv.supabase.co/storage/v1/object/public/teacher-avatars/t1/999.png",
    );
    expect(resolveSupabaseStorageUrl(storedProxyUrl, DIRECT, PREVIEW_LOC)).toBe(
      "https://fix-avatars.happy-class-mate.pages.dev/sb/storage/v1/object/public/teacher-avatars/t1/999.png",
    );
  });

  test("leaves preset paths, data URIs, blob URLs, empty strings, and unrelated external URLs untouched", () => {
    expect(resolveSupabaseStorageUrl(null, DIRECT, PROD_LOC)).toBe("");
    expect(resolveSupabaseStorageUrl("   ", DIRECT, PROD_LOC)).toBe("");
    expect(resolveSupabaseStorageUrl("/src/assets/avatars/avatar-003.png", DIRECT, PROD_LOC)).toBe(
      "/src/assets/avatars/avatar-003.png",
    );
    expect(resolveSupabaseStorageUrl("data:image/svg+xml;utf8,<svg/>", DIRECT, PROD_LOC)).toBe(
      "data:image/svg+xml;utf8,<svg/>",
    );
    expect(resolveSupabaseStorageUrl("https://cdn.example.com/storage/v1/photo.png", DIRECT, PROD_LOC)).toBe(
      "https://cdn.example.com/storage/v1/photo.png",
    );
    expect(
      resolveSupabaseStorageUrl("https://example.supabase.co/storage/v1/object/public/student-avatars/stu-002/123.jpg", DIRECT, PROD_LOC),
    ).toBe("https://example.supabase.co/storage/v1/object/public/student-avatars/stu-002/123.jpg");
  });
});
