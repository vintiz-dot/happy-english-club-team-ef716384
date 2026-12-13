import { CONCEPT_GAMES } from "@/lib/arcade/conceptGames";
import type { Mode } from "./mode";

const g = CONCEPT_GAMES.metaphor_bridge;
const mode: Mode = {
  id: g.id,
  order: g.order,
  name: g.name,
  about: g.about,
  usesSet: true,
  places: ["class", "home"],
  load: () => import("../concept/ConceptGame").then((m) => m.makeConceptScreen("metaphor_bridge")),
};
export default mode;
