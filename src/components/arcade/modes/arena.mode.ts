/** Registers Roar Ring, the monster-arena game, with the arcade (see mode.ts). */
import type { Mode } from "./mode";

const mode: Mode = {
  id: "arena",
  order: 50,
  name: "Hushbreakers: Roar Ring",
  about: "Monster arena: each crew raises a champion that grows with right answers, and its roars wake the sleeping giant. Which Loudling is hiding under the grey?",
  usesSet: true,
  places: ["class"],
  load: () => import("../RoarRing").then((m) => m.RoarRing),
};

export default mode;
