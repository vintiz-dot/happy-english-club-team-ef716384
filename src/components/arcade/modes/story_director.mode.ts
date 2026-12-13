import { CONCEPT_GAMES } from "@/lib/arcade/conceptGames";
import type { Mode } from "./mode";

const g = CONCEPT_GAMES.story_director;
const mode: Mode = {
  id: g.id,
  order: g.order,
  name: g.name,
  about: g.about,
  usesSet: true,
  places: ["class", "home"],
  load: () => import("../concept/ConceptGame").then((m) => m.makeConceptScreen("story_director")),
};
export default mode;
