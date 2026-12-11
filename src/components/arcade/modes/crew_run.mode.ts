import type { Mode } from "./mode";

const mode: Mode = {
  id: "crew_run",
  order: 10,
  name: "Hushbreakers: Crew Run",
  about: "Crews ride through the silent city and break each gate with an answer.",
  usesSet: true,
  places: ["class"],
  looks: true,
  load: () => import("../CrewRun").then((m) => m.CrewRun),
};
export default mode;
