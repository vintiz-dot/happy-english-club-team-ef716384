import type { Mode } from "./mode";

const mode: Mode = {
  id: "keep",
  order: 40,
  name: "Hushbreakers: Loudling Keep",
  about: "Tower defence with monsters: right answers earn coins, each crew spends them in a shop of fifteen defences, and their Loudlings sing the sleepy Hushlings awake.",
  usesSet: true,
  places: ["class"],
  load: () => import("../LoudlingKeep").then((m) => m.LoudlingKeep),
};
export default mode;
