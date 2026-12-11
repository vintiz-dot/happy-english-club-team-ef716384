import type { Mode } from "./mode";

const mode: Mode = {
  id: "keep",
  order: 40,
  name: "Hushbreakers: Loudling Keep",
  about: "Tower defence with monsters: every right answer hatches a Loudling that guards the road, and the class wakes the sleepy Hushlings.",
  usesSet: true,
  places: ["class"],
  load: () => import("../LoudlingKeep").then((m) => m.LoudlingKeep),
};
export default mode;
