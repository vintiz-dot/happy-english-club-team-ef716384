import type { Mode } from "./mode";

const mode: Mode = {
  id: "boom_shot",
  order: 30,
  name: "Hushbreakers: Boom Shot",
  about: "A launcher: a right answer loads the horn, and the child aims a boom at a fort to set the caged bells free.",
  usesSet: true,
  places: ["class", "home"],
  looks: true,
  load: () => import("../BoomShot").then((m) => m.BoomShot),
};
export default mode;
