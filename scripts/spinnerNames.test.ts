import { describe, expect, test } from "bun:test";
import {
  inTheRoom,
  onTheWheel,
  sourceLine,
  toSpinnerStudents,
  wedgeLabel,
} from "../src/components/classroom-tools/spinnerNames";

describe("spinner wedge labels", () => {
  test("a saved class nickname wins", () => {
    expect(wedgeLabel("Vũ Bảo Yến (Sushi)", ["Yen Yen"])).toBe("Yen Yen");
  });
  test("else the admin's bracketed nickname", () => {
    expect(wedgeLabel("Vũ Bảo Yến (Sushi)")).toBe("Sushi");
    expect(wedgeLabel("Cinamorol (Little Baby)")).toBe("Little Baby");
  });
  test("else the official name", () => {
    expect(wedgeLabel("  Nguyễn  Minh Anh ")).toBe("Nguyễn Minh Anh");
    expect(wedgeLabel("Jessica", ["  "])).toBe("Jessica");
  });
});

describe("spinner students", () => {
  test("one per child, official name kept, blanks dropped", () => {
    const out = toSpinnerStudents(
      [
        { id: "b", name: "Vũ Bảo Yến (Sushi)" },
        { id: "a", name: "Jessica" },
        { id: "a", name: "Jessica" },
        { id: "c", name: "" },
      ],
      new Map([["a", ["Jess"]]]),
    );
    expect(out).toEqual([
      { id: "a", name: "Jessica", label: "Jess" },
      { id: "b", name: "Vũ Bảo Yến (Sushi)", label: "Sushi" },
    ]);
  });

  test("present and late are in the room", () => {
    expect(inTheRoom("Present")).toBe(true);
    expect(inTheRoom("Late")).toBe(true);
    expect(inTheRoom("Absent")).toBe(false);
    expect(inTheRoom("Excused")).toBe(false);
    expect(inTheRoom(null)).toBe(false);
  });

  test("a child taken off stays off when the list is read again", () => {
    const kids = toSpinnerStudents([
      { id: "a", name: "Anh" },
      { id: "b", name: "Bao" },
    ]);
    expect(onTheWheel(kids, new Set(["a"])).map((s) => s.id)).toEqual(["b"]);
  });

  test("the source line says where the names came from", () => {
    expect(sourceLine("present", true, 7)).toBe("7 children marked present in this lesson");
    expect(sourceLine("roster", true, 1)).toContain("Register not marked yet");
    expect(sourceLine("roster", false, 9)).toBe("All 9 children in the class");
  });
});
