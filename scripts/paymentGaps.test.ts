// Bills paid short, for Admin > Fix it: src/lib/finance/paymentGaps.ts.
import { describe, expect, test } from "bun:test";
import { openMonths, paymentGaps } from "../src/lib/finance/paymentGaps";

describe("paymentGaps", () => {
  const bill = (o: Record<string, unknown>) => ({ student_id: "s1", month: "2026-12", total_amount: 2_000_000, carry_in_debt: 0, carry_in_credit: 0, recorded_payment: 0, ...o });

  test("paid short: the gap, and how much a discount on the month may take off", () => {
    expect(paymentGaps([bill({ recorded_payment: 1_800_000 })], [])).toEqual([
      { studentId: "s1", month: "2026-12", gap: 200_000, recorded: 1_800_000, payable: 2_000_000, discountable: 200_000 },
    ]);
  });

  test("nothing paid yet, paid in full and paid ahead are not gaps", () => {
    expect(paymentGaps([bill({}), bill({ recorded_payment: 2_000_000 }), bill({ recorded_payment: 2_500_000 })], [])).toEqual([]);
  });

  test("the payable carries debt and credit in (the one rule)", () => {
    const [g] = paymentGaps([bill({ carry_in_debt: 500_000, carry_in_credit: 100_000, recorded_payment: 2_000_000 })], []);
    expect(g.gap).toBe(400_000);
    expect(g.payable).toBe(2_400_000);
  });

  test("a discount never takes off more than the month charged", () => {
    const [g] = paymentGaps([bill({ total_amount: 300_000, carry_in_debt: 1_000_000, recorded_payment: 100_000 })], []);
    expect(g.gap).toBe(1_200_000);
    expect(g.discountable).toBe(300_000);
  });

  test("'they still owe it' quiets the bill for that amount only", () => {
    const rows = [bill({ recorded_payment: 1_800_000 })];
    expect(paymentGaps(rows, [{ student_id: "s1", month: "2026-12", gap: 200_000 }])).toEqual([]);
    expect(paymentGaps(rows, [{ student_id: "s1", month: "2026-12", gap: 150_000 }])).toHaveLength(1);
  });

  test("newest month first, biggest gap first", () => {
    const out = paymentGaps([
      bill({ student_id: "a", month: "2026-11", recorded_payment: 1_000_000 }),
      bill({ student_id: "b", recorded_payment: 1_900_000 }),
      bill({ student_id: "c", recorded_payment: 1_000_000 }),
    ], []);
    expect(out.map((g) => g.studentId)).toEqual(["c", "b", "a"]);
  });
});

describe("openMonths", () => {
  test("last month only in the first five days, Hanoi time", () => {
    expect(openMonths(new Date("2026-12-05T16:00:00Z"))).toEqual(["2026-12", "2026-11"]); // 23:00 on the 5th
    expect(openMonths(new Date("2026-12-05T17:00:00Z"))).toEqual(["2026-12"]); // 00:00 on the 6th
    expect(openMonths(new Date("2026-12-31T18:00:00Z"))).toEqual(["2027-01", "2026-12"]);
  });
});
