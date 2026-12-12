import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(repo, rel), "utf8");

function zValues(source: string): number[] {
  const codeOnly = source.replace(/\/\/.*$/gm, "");
  return [...codeOnly.matchAll(/\bz-(?:\[(\d+)\]|(\d+)\b)/g)].map((m) => Number(m[1] ?? m[2]));
}

describe("AlertDialog layering above Dialog / Sheet / Select", () => {
  test("AlertDialog overlay & content sit strictly above Dialog and Select in both themes", () => {
    const alertSrc = read("src/components/ui/alert-dialog.tsx");
    const dialogSrc = read("src/components/ui/dialog.tsx");
    const selectSrc = read("src/components/ui/select.tsx");

    expect(alertSrc).not.toMatch(/\bz-50\b/);
    const alertZs = zValues(alertSrc);
    expect(alertZs.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...alertZs)).toBeGreaterThan(Math.max(...zValues(dialogSrc)));
    expect(Math.min(...alertZs)).toBeGreaterThan(Math.max(...zValues(selectSrc)));
  });

  test("CefrDraftsCard stays mounted while confirmation AlertDialogs are open and refreshes defence state", () => {
    const cardSrc = read("src/components/cefr/CefrDraftsCard.tsx");
    expect(cardSrc).toContain("drafts.length === 0 && !confirm && !confirmDiscard");
    expect(cardSrc).toContain('queryKey: ["cefr-defense", sid]');
    expect(cardSrc).toContain('queryKey: ["level-defense-admin"]');
  });
});
