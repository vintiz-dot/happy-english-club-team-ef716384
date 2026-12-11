import type { Mode } from "./mode";

/**
 * The Midnight Guest (owner, 11 Dec 2026: "a murder mystery game ... 100 suspects, each clue reduces the suspects
 * by half"). The rules are in src/lib/arcade/mystery, the screen in ../mystery.
 */
const mode: Mode = {
  id: "midnight_guest",
  order: 60,
  name: "The Midnight Guest",
  about: "A mystery in Hotel Midnight: every clue sends half the guests home until one is left. Read it wrong and the lights go out.",
  usesSet: true,
  places: ["class", "home"],
  load: () => import("../mystery/MidnightGuest").then((m) => m.MidnightGuest),
};
export default mode;
