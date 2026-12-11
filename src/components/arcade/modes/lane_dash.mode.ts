import type { Mode } from "./mode";

const mode: Mode = {
  id: "lane_dash",
  order: 20,
  name: "Hushbreakers: Lane Dash",
  about: "A three-lane runner: a right answer breaks the wall and earns a dash down the street, steering for sparks.",
  usesSet: true,
  places: ["class", "home"],
  looks: true,
  load: () => import("../LaneDash").then((m) => m.LaneDash),
};
export default mode;
