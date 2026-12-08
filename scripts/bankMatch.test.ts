// Who paid a bank transfer: supabase/functions/_lib/bank-match.ts (a guess for Admin > Fix it, never a payment).
import { describe, expect, test } from "bun:test";
import { candidateMonths, guessPayer, hanoiMonth, plain, type MatchChild } from "../supabase/functions/_lib/bank-match.ts";

const kids: MatchChild[] = [
  { id: "s-jess", name: "Jessica ", familyId: "f-tom", familyName: "Tom's Family" },
  { id: "s-tom", name: "Tom", familyId: "f-tom", familyName: "Tom's Family" },
  { id: "s-mun", name: "Mun", familyId: null, familyName: null },
  { id: "s-ad", name: "Anh Duc", familyId: null, familyName: null },
  { id: "s-cat", name: "Cute Cat", familyId: "f-kath", familyName: "Kath" },
  { id: "s-baby", name: "Cute Baby", familyId: "f-kath", familyName: "Kath" },
];
const at = new Date("2026-12-03T03:00:00Z"); // 10:00 in Hanoi, 3 Dec

describe("plain words", () => {
  test("accents, đ and punctuation go", () => {
    expect(plain("Đặng Thị Hồng-Nhung: học phí T12!")).toBe("dang thi hong nhung hoc phi t12");
  });
  test("the Hanoi month, not the UTC one", () => {
    expect(hanoiMonth(new Date("2026-11-30T18:00:00Z"))).toBe("2026-12");
    expect(candidateMonths(new Date("2026-01-01T01:00:00Z"))).toEqual(["2026-01", "2025-12"]);
  });
});

describe("guessPayer", () => {
  test("a child's name in the message names the family, in its month", () => {
    const g = guessPayer({ content: "NGUYEN VAN A chuyen tien hoc phi be JESSICA thang 12", amount: 1_500_000, at }, kids, [], []);
    expect(g?.familyId).toBe("f-tom");
    expect(g?.studentId).toBeNull();
    expect(g?.month).toBe("2026-12");
    expect(g?.why).toBe("The message names Jessica.");
  });

  test("a child with no family is named as the child", () => {
    const g = guessPayer({ content: "hoc phi Mun", amount: 900_000, at }, kids, [], []);
    expect(g).toMatchObject({ familyId: null, studentId: "s-mun" });
  });

  test("the exact amount owed alone is not enough", () => {
    const bills = [{ studentId: "s-mun", month: "2026-12", owes: 900_000 }];
    expect(guessPayer({ content: "chuyen tien", amount: 900_000, at }, kids, bills, [])).toBeNull();
  });

  test("the exact amount owed last month, with a name, picks last month", () => {
    const bills = [{ studentId: "s-cat", month: "2026-11", owes: 400_000 }, { studentId: "s-baby", month: "2026-11", owes: 600_000 }];
    const g = guessPayer({ content: "Kath dong tien", amount: 1_000_000, at }, kids, bills, []);
    expect(g).toMatchObject({ familyId: "f-kath", month: "2026-11" });
    expect(g?.why).toContain("exactly what they owe for 2026-11");
  });

  test("a message like an earlier one from the same payer, with the amount", () => {
    const past = [{ content: "PHAM HONG NHUNG chuyen khoan hoc tieng anh", familyId: null, studentId: "s-ad" }];
    const bills = [{ studentId: "s-ad", month: "2026-12", owes: 1_200_000 }];
    const g = guessPayer({ content: "PHAM HONG NHUNG chuyen tien", amount: 1_200_000, at }, kids, bills, past);
    expect(g).toMatchObject({ studentId: "s-ad", month: "2026-12" });
    expect(g?.why).toBe("It reads like an earlier payment from them, and it is exactly what they owe for 2026-12.");
  });

  test("banking words and common family names never match two payers' history", () => {
    const past = [{ content: "NGUYEN THI chuyen tien hoc phi", familyId: "f-kath", studentId: null }];
    expect(guessPayer({ content: "NGUYEN THI chuyen tien hoc phi", amount: 5, at }, kids, [], past)).toBeNull();
  });

  test("two payers equally likely: nobody is named", () => {
    const g = guessPayer({ content: "Jessica va Mun", amount: 1, at }, kids, [], []);
    expect(g).toBeNull();
  });

  test("names made only of common words never match", () => {
    expect(guessPayer({ content: "ANH DUC chuyen tien", amount: 1, at }, kids, [], [])).toBeNull();
  });

  test("a word inside another word is not a name", () => {
    expect(guessPayer({ content: "TOMATO SHOP", amount: 1, at }, kids, [], [])).toBeNull();
  });
});
