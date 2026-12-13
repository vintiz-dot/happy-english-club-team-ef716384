import { describe, expect, test } from "bun:test";
import { ADMIN_GROUPS, allMembers } from "../src/lib/navSections";
import { studentCopy } from "../src/lib/copy/student";

describe("Deferred polish: compact Admin menu & concrete student home wording", () => {
  test("Admin sidebar is shortened to <= 18 top-level entries while keeping every destination", () => {
    const topLevelCount = ADMIN_GROUPS.reduce((n, g) => n + g.sections.length, 0);
    const totalDestinations = allMembers(ADMIN_GROUPS).length;
    expect(topLevelCount).toBeLessThanOrEqual(18);
    expect(topLevelCount).toBeGreaterThanOrEqual(12);
    expect(totalDestinations).toBeGreaterThanOrEqual(35);

    // Record & transcripts stays a single page (no tab strip above a live recording)
    const recorderSection = ADMIN_GROUPS.flatMap((g) => g.sections).find((s) => s.id === "/teacher/recorder");
    expect(recorderSection?.members.length).toBe(1);

    // Reports keeps its exact section id so the CheckBadge stays wired
    const reportsSection = ADMIN_GROUPS.flatMap((g) => g.sections).find((s) => s.id === "/admin?tab=reports");
    expect(reportsSection?.label).toBe("Reports");
  });

  test("Student home count copy never says vague 'things' and names homework and games explicitly", () => {
    expect(studentCopy["next.todoOne"].en).not.toMatch(/\bthings?\b/i);
    expect(studentCopy["next.todoMany"].en).not.toMatch(/\bthings?\b/i);
    expect(studentCopy["next.todoOne"].en).toContain("homework");
    expect(studentCopy["next.todoMany"].en).toContain("homework");
    expect(studentCopy["status.gameOne"].en).toContain("game from your teacher");
    expect(studentCopy["status.gameMany"].en).toContain("games from your teacher");
    expect(studentCopy["status.gameOne"].vi.length).toBeGreaterThan(5);
    expect(studentCopy["status.gameMany"].vi.length).toBeGreaterThan(5);
  });
});
