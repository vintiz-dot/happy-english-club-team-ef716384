import { describe, expect, test } from "bun:test";
import { shownDrive, shownPath } from "../src/lib/larkImports/words";

describe("Lark names as people read them (SKY 1, 8 Dec 2026: \"\\: Transmitter 2\")", () => {
  test("a whole Windows drive's file loses the root prefix", () => {
    expect(shownPath("\\/20261208_1746_0054_32Float_5VHH.wav")).toBe("20261208_1746_0054_32Float_5VHH.wav");
    expect(shownPath("E:\\/REC/a.wav")).toBe("REC/a.wav");
  });
  test("a folder's file keeps its folder", () => expect(shownPath("LARK2/REC/a.wav")).toBe("LARK2/REC/a.wav"));
  test("a bare drive root is not shown as a name", () => {
    expect([shownDrive("\\"), shownDrive("E:\\"), shownDrive("")]).toEqual(["", "", ""]);
    expect(shownDrive("LARK2")).toBe("LARK2");
  });
});
