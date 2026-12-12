import { describe, expect, test } from "bun:test";
import { gameWaiting, homeGameLines, homeGamesHref, type AssignedRow, type GameName } from "../src/lib/arcade/homeGames";

// src/lib/arcade/homeGames.ts: what a child's home says about the games the teacher set for home (UX audit, Dec 2026).

const NAMES: Record<string, GameName> = {
  sprint: { name: "Speak Sprint", usesSet: false },
  lane_dash: { name: "Lane Dash", usesSet: true },
  boom_shot: { name: "Boom Shot", usesSet: true },
};

const row = (over: Partial<AssignedRow>): AssignedRow => ({
  classId: "c1", game: "lane_dash", place: "home", dueOn: null, id: "a1", title: "Unit 3 words", done: 0, ...over,
});

describe("homeGameLines: only what the teacher set for home, and only games this app can open", () => {
  test("nothing set, or nothing read, is an empty list (the home draws nothing)", () => {
    expect(homeGameLines([], NAMES)).toEqual([]);
    expect(homeGameLines(null, NAMES)).toEqual([]);
    expect(homeGameLines(undefined, NAMES)).toEqual([]);
  });

  test("a game set for class play is not a home game", () => {
    expect(homeGameLines([row({ place: "class" })], NAMES)).toEqual([]);
  });

  test("a game this build does not know is left out, and so is an inherited object key", () => {
    expect(homeGameLines([row({ game: "space_race" }), row({ game: "toString", id: "a2" })], NAMES)).toEqual([]);
  });

  test("a mission without its question set is left out (the games page drops it too)", () => {
    expect(homeGameLines([row({ id: null }), row({ id: "a2", title: null }), row({ id: "a3", title: "" })], NAMES)).toEqual([]);
  });

  test("an older speaking game needs no question set and names none", () => {
    const [line] = homeGameLines([row({ game: "sprint", id: null, title: null })], NAMES);
    expect(line).toEqual({ key: "c1:sprint", classId: "c1", game: "sprint", name: "Speak Sprint", set: null, dueOn: null, played: false });
  });

  test("a mission keeps the teacher's set, the date, and whether this child finished it", () => {
    const [line] = homeGameLines([row({ dueOn: "2026-12-18", done: 2 })], NAMES);
    expect(line).toEqual({ key: "a1", classId: "c1", game: "lane_dash", name: "Lane Dash", set: "Unit 3 words", dueOn: "2026-12-18", played: true });
  });

  test("an older game never counts as played (it keeps no count), whatever the row says", () => {
    const [line] = homeGameLines([row({ game: "sprint", id: null, done: 5 })], NAMES);
    expect(line.played).toBe(false);
  });

  test("the same assignment read twice shows once", () => {
    expect(homeGameLines([row({}), row({})], NAMES)).toHaveLength(1);
    expect(homeGameLines([row({ game: "sprint", id: null }), row({ game: "sprint", id: null })], NAMES)).toHaveLength(1);
  });

  test("the same game in two classes shows twice", () => {
    const lines = homeGameLines([row({ game: "sprint", id: null }), row({ game: "sprint", id: null, classId: "c2" })], NAMES);
    expect(lines.map((l) => l.key)).toEqual(["c1:sprint", "c2:sprint"]);
  });
});

describe("homeGameLines order: what is still to play, then the soonest date, then the name", () => {
  test("a finished mission goes after one still to play", () => {
    const lines = homeGameLines([row({ id: "done", done: 1, dueOn: "2026-12-12" }), row({ id: "open", dueOn: "2026-12-30" })], NAMES);
    expect(lines.map((l) => l.key)).toEqual(["open", "done"]);
  });

  test("the soonest date first, and no date last", () => {
    const lines = homeGameLines([
      row({ id: "none" }),
      row({ id: "late", dueOn: "2026-12-20" }),
      row({ id: "soon", dueOn: "2026-12-14" }),
    ], NAMES);
    expect(lines.map((l) => l.key)).toEqual(["soon", "late", "none"]);
  });

  test("the same date: by the game's name", () => {
    const lines = homeGameLines([
      row({ id: "l", game: "lane_dash", dueOn: "2026-12-14" }),
      row({ id: "b", game: "boom_shot", dueOn: "2026-12-14" }),
    ], NAMES);
    expect(lines.map((l) => l.name)).toEqual(["Boom Shot", "Lane Dash"]);
  });
});

describe("gameWaiting: the home does not say \"all done\" while a game waits", () => {
  test("no game: nothing waits", () => {
    expect(gameWaiting([])).toBe(false);
  });

  test("every mission finished: nothing waits", () => {
    expect(gameWaiting(homeGameLines([row({ done: 1 }), row({ id: "a2", done: 3 })], NAMES))).toBe(false);
  });

  test("one mission still to play: a game waits", () => {
    expect(gameWaiting(homeGameLines([row({ done: 1 }), row({ id: "a2" })], NAMES))).toBe(true);
  });

  test("an older game set for home waits while it is set (it keeps no count)", () => {
    expect(gameWaiting(homeGameLines([row({ game: "sprint", id: null })], NAMES))).toBe(true);
  });
});

describe("homeGamesHref: the games page, on the class of the first game", () => {
  test("no game: the games page as it is", () => {
    expect(homeGamesHref([])).toBe("/student/games");
  });

  test("the first line's class, encoded", () => {
    const lines = homeGameLines([row({ classId: "c 2/x", dueOn: "2026-12-14" }), row({ id: "a2", classId: "c9" })], NAMES);
    expect(homeGamesHref(lines)).toBe("/student/games?class=c%202%2Fx");
  });
});
