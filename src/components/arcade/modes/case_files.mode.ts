import type { Mode } from "./mode";

/**
 * Case Files (owner, 11 Dec 2026: "an interactive classroom investigation game ... students become detective
 * teams. They receive a case, investigate suspects, discover evidence, interrogate witnesses, reconstruct events
 * and eventually submit an accusation"). The rules and the cases are in src/lib/arcade/casefiles, the screen in
 * ../casefiles. Rules for people: docs/agents/arcade-case-files.md.
 */
const mode: Mode = {
  id: "case_files",
  order: 65,
  name: "Case Files",
  about: "An investigation in Hotel Midnight: every right answer earns a lead to open evidence or question a suspect. Catch the lies, then write the report: who, why, and the proof.",
  usesSet: true,
  places: ["class", "home"],
  load: () => import("../casefiles/CaseFiles").then((m) => m.CaseFiles),
};
export default mode;
