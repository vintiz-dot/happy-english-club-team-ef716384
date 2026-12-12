import { wordsFrom } from "./spellVault";
import type { Question } from "./types";

export interface ModeTemplateSpec {
  modeId: string;
  label: string;
  filename: string;
  summary: string;
  columns: readonly string[];
  notesRow: readonly string[];
  examples: readonly (readonly string[])[];
}

const ACTION_COLS = [
  "Question",
  "Type",
  "Correct answer",
  "Other right answers",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Explanation",
  "Level",
  "Answer by",
  "Skill",
] as const;

const ACTION_NOTES = [
  "(What the class sees or fills in, e.g. She ___ a bike.)",
  "(Say it / Choose / Fix it / Put in order / Read aloud / Act it out / Talk)",
  "(Exact right answer)",
  "(Optional: other answers that also count, separated by ;)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(Required ~15 words: why it is right, with an example)",
  "(Optional: 1 Easy, 2 Medium, 3 Hard)",
  "(Optional: Say, Tap, Type, or Build)",
  "(Optional: Concept, Grammar, Sentence structure, or Vocabulary)",
] as const;

const SPELL_VAULT_COLS = [
  "Question",
  "Type",
  "Correct answer",
  "Explanation",
  "Picture link",
  "Level",
  "Skill",
] as const;

const SPELL_VAULT_NOTES = [
  "(Clue shown to students — use ___ instead of the target word)",
  "(Use Say it or Choose; Fix it / Talk / Act rows are skipped in Spell Vault)",
  "(One English word only, 3 to 10 letters, e.g. umbrella)",
  "(Required ~15 words: shown and read aloud when the word is solved)",
  "(Optional https:// picture link shown with the clue)",
  "(1 Easy, 2 Medium, 3 Hard)",
  "(Use Vocabulary for book word matching)",
] as const;

const MYSTERY_COLS = [
  "Question",
  "Type",
  "Correct answer",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Explanation",
  "Level",
  "Skill",
  "Trap answer",
  "Why the trap is wrong",
] as const;

const MYSTERY_NOTES = [
  "(Question the crew answers to unlock a hotel clue)",
  "(Say it / Choose / Fix it / Put in order — types with one clear wrong trap work best)",
  "(Exact right answer)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(Required ~15 words: teaches why the right answer works)",
  "(1 Easy, 2 Medium, 3 Hard)",
  "(Concept, Grammar, Sentence structure, or Vocabulary)",
  "(Optional tempting mistake a suspect shouts in the last 4 rounds)",
  "(Optional: why the suspect's trap answer is wrong)",
] as const;

const CASE_FILES_COLS = [
  "Question",
  "Type",
  "Correct answer",
  "Other right answers",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Explanation",
  "Level",
  "Answer by",
  "Skill",
  "Trap answer",
  "Why the trap is wrong",
] as const;

const CASE_FILES_NOTES = [
  "(Question a crew answers to earn a detective lead)",
  "(Choose / Fix it / Put in order / Say it)",
  "(Exact right answer)",
  "(Optional extra accepted answers separated by ;)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(For Choose only)",
  "(Required ~15 words: explains why the answer is right)",
  "(1 Easy, 2 Medium, 3 Hard)",
  "(Say, Tap, Type, or Build)",
  "(Concept, Grammar, Sentence structure, or Vocabulary)",
  "(Optional tempting mistake shown when retrying)",
  "(Optional: why the trap is wrong)",
] as const;

const SHARED_ACTION_EXAMPLES: readonly (readonly string[])[] = [
  ["She ___ to school by bus every day.", "Choose", "goes", "", "go", "goes", "going", "gone", "With she, he, or it in present simple, add -es: She goes.", "1", "Tap", "Grammar"],
  ["The lion is ___ than the rabbit.", "Choose", "stronger", "", "strong", "stronger", "strongest", "more strong", "Use -er with than to compare two animals: stronger than the rabbit.", "2", "Tap", "Grammar"],
  ["My brother play football on Sunday.", "Fix it", "My brother plays football on Sunday.", "", "", "", "", "", "One brother takes -s on the verb in present simple: My brother plays.", "1", "Say", "Grammar"],
  ["Put the words in order.", "Put in order", "The cat is under the table.", "", "", "", "", "", "Start with who (The cat), then is, then where (under the table).", "1", "Build", "Sentence structure"],
  ["Name a sharp tool you use to cut paper.", "Say it", "scissors", "a pair of scissors", "", "", "", "", "Scissors are two blades joined together for cutting paper or cloth.", "2", "Say", "Vocabulary"],
  ["If it rains tomorrow, we ___ stay inside.", "Choose", "will", "", "will", "did", "was", "are", "First conditional uses if + present simple, then will + base verb.", "3", "Tap", "Grammar"],
];

const SPECS: Record<string, ModeTemplateSpec> = {
  crew_run: {
    modeId: "crew_run",
    label: "Crew Run",
    filename: "hec-template-crew-run.xlsx",
    summary: "Balanced mix of easy, medium, and hard questions across Speak, Choose, Fix, and Order for relay turns.",
    columns: ACTION_COLS,
    notesRow: ACTION_NOTES,
    examples: SHARED_ACTION_EXAMPLES,
  },
  lane_dash: {
    modeId: "lane_dash",
    label: "Lane Dash",
    filename: "hec-template-lane-dash.xlsx",
    summary: "Orders questions from Level 1 to Level 3 so teams dash through a smooth ramp from easy to stretch.",
    columns: ACTION_COLS,
    notesRow: ACTION_NOTES,
    examples: SHARED_ACTION_EXAMPLES,
  },
  boom_shot: {
    modeId: "boom_shot",
    label: "Boom Shot",
    filename: "hec-template-boom-shot.xlsx",
    summary: "Quick-fire questions with Level 1–3 tags so each right answer earns shots for the brass horn.",
    columns: ACTION_COLS,
    notesRow: ACTION_NOTES,
    examples: SHARED_ACTION_EXAMPLES,
  },
  keep: {
    modeId: "keep",
    label: "Loudling Keep",
    filename: "hec-template-loudling-keep.xlsx",
    summary: "Include varied skills and Level 1–3 questions so crews earn coins for Loudling towers between waves.",
    columns: ACTION_COLS,
    notesRow: ACTION_NOTES,
    examples: SHARED_ACTION_EXAMPLES,
  },
  arena: {
    modeId: "arena",
    label: "Roar Ring",
    filename: "hec-template-roar-ring.xlsx",
    summary: "Teams grow champions every two right answers; mix Levels 1–3 and clear 15-word explanations.",
    columns: ACTION_COLS,
    notesRow: ACTION_NOTES,
    examples: SHARED_ACTION_EXAMPLES,
  },
  spell_vault: {
    modeId: "spell_vault",
    label: "Spell Vault",
    filename: "hec-template-spell-vault.xlsx",
    summary: "Single 3–10 letter English words only! Put a blank ___ in the Question clue and mark Skill as Vocabulary.",
    columns: SPELL_VAULT_COLS,
    notesRow: SPELL_VAULT_NOTES,
    examples: [
      ["We share an ___ when it rains outside.", "Say it", "umbrella", "An umbrella keeps you dry when rain falls from the sky.", "", "2", "Vocabulary"],
      ["You write on a board with white ___.", "Say it", "chalk", "Chalk is a soft white stick teachers use to write on boards.", "", "1", "Vocabulary"],
      ["A large gray animal with a long trunk is an ___.", "Say it", "elephant", "An elephant uses its long trunk to drink water and pick up food.", "", "1", "Vocabulary"],
      ["A small round red fruit that grows on a bush is a ___.", "Say it", "berry", "B-E-R-R-Y: a small juicy fruit with two letters r.", "", "2", "Vocabulary"],
      ["The opposite of noisy in the library is ___.", "Say it", "quiet", "Quiet means making very little or no sound: Q-U-I-E-T.", "", "2", "Vocabulary"],
      ["A scientist looks at tiny things through a ___.", "Say it", "lens", "A lens is curved glass that makes small objects look clearer.", "", "3", "Vocabulary"],
    ],
  },
  midnight_guest: {
    modeId: "midnight_guest",
    label: "The Midnight Guest",
    filename: "hec-template-midnight-guest.xlsx",
    summary: "Questions unlock clues, and in the final 4 suspects shout your Trap answers — fill Trap answer + Why wrong!",
    columns: MYSTERY_COLS,
    notesRow: MYSTERY_NOTES,
    examples: [
      ["He ___ at the hotel gate before midnight.", "Choose", "arrived", "arrive", "arrived", "arriving", "arrives", "Past actions at a finished time use past simple: arrived.", "1", "Grammar", "arrive", "Without -ed, arrive talks about now rather than last night."],
      ["The footprints was near the garden door.", "Fix it", "The footprints were near the garden door.", "", "", "", "", "Footprints is plural (more than one), so use were instead of was.", "1", "Grammar", "The footprints was near the door.", "Was goes with one thing; plural footprints needs were."],
      ["Nobody ___ seen the missing diamond all evening.", "Choose", "has", "have", "has", "is", "are", "Nobody always takes a singular verb: Nobody has seen it.", "2", "Grammar", "have", "Even though it sounds like many people, nobody is singular."],
      ["Put the words in order.", "Put in order", "Look closely at the wet coat.", "", "", "", "", "Start with the action (Look closely), then at the wet coat.", "2", "Sentence structure", "Closely look at the coat wet.", "In English, closely goes after look and wet comes before coat."],
      ["Which word means someone who checks clues carefully?", "Choose", "detective", "passenger", "detective", "gardener", "chef", "A detective looks at evidence and questions suspects to solve a mystery.", "1", "Vocabulary", "gardener", "A gardener cares for plants, while a detective solves mysteries."],
      ["The thief ___ left before the rain started.", "Choose", "had", "has", "had", "was", "did", "Past perfect (had + past participle) shows one past action happened first.", "3", "Grammar", "was", "Was left sounds passive; had left means the thief went away earlier."],
    ],
  },
  case_files: {
    modeId: "case_files",
    label: "Case Files",
    filename: "hec-template-case-files.xlsx",
    summary: "Right answers earn detective leads! Mix Grammar, Concept, and Sentence structure rows with optional Trap hints.",
    columns: CASE_FILES_COLS,
    notesRow: CASE_FILES_NOTES,
    examples: [
      ["Anna saw the key ___ the silver tray.", "Choose", "on", "", "on", "at", "between", "under", "Something resting on top of a flat tray uses on: on the tray.", "1", "Tap", "Grammar", "between", "Between needs two things on either side."],
      ["The chef didn't saw anyone in the hall.", "Fix it", "The chef didn't see anyone in the hall.", "", "", "", "", "", "After didn't, always use the base verb see, never saw.", "2", "Say", "Grammar", "The chef didn't seen anyone.", "Seen is for have/has/had; didn't always takes the base verb see."],
      ["Put the words in order.", "Put in order", "Whose muddy shoes are these?", "", "", "", "", "", "Question word Whose + muddy shoes comes before the verb are.", "2", "Build", "Sentence structure", "Are these whose muddy shoes?", "Start a question with Whose + the noun it asks about."],
      ["Which clue shows two times CANNOT both be true?", "Choose", "a contradiction", "", "a whisper", "a contradiction", "a guest", "a dessert", "When a statement and a record clash, that is a contradiction.", "2", "Tap", "Concept", "a whisper", "A whisper is a quiet voice, not two clashing facts."],
      ["No one could enter ___ the front door was locked.", "Choose", "because", "", "because", "although", "unless", "until", "Because explains the reason why nobody could come inside.", "2", "Tap", "Concept", "although", "Although introduces an opposite surprise, not a clear cause."],
      ["Write the name for a person who keeps hotel keys.", "Say it", "concierge", "clerk; desk clerk", "", "", "", "", "A concierge or desk clerk watches the lobby and holds room keys.", "3", "Say", "Vocabulary", "", ""],
    ],
  },
};

export function templateSpecFor(modeId?: string): ModeTemplateSpec {
  if (modeId && SPECS[modeId]) return SPECS[modeId];
  return SPECS.crew_run;
}

const xmlEsc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const colName = (idx: number): string => {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

function worksheetXml(rows: readonly (readonly string[])[]): string {
  const body = rows
    .map((row, ri) => {
      const cells = row
        .map((val, ci) => {
          const ref = `${colName(ci)}${ri + 1}`;
          if (!val) return "";
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
        })
        .filter(Boolean)
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

/** Generate an Excel `.xlsx` workbook tailored to the selected arcade game mode. */
export async function buildModeTemplateXlsx(modeId?: string): Promise<Uint8Array> {
  const spec = templateSpecFor(modeId);
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `</Types>`,
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
      `</Relationships>`,
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>` +
      `<sheet name="Questions" sheetId="1" r:id="rId1"/>` +
      `<sheet name="Examples" sheetId="2" r:id="rId2"/>` +
      `</sheets></workbook>`,
  );

  zip.file("xl/worksheets/sheet1.xml", worksheetXml([spec.columns, spec.notesRow]));
  zip.file("xl/worksheets/sheet2.xml", worksheetXml([spec.columns, ...spec.examples]));

  return zip.generateAsync({ type: "uint8array" });
}

/** Summarize how well an uploaded question set fits the currently selected game mode. */
export function modeTemplateFit(
  modeId: string | undefined,
  questions: Question[],
): { ready: number; total: number; note: string } {
  const total = questions.length;
  if (!total) return { ready: 0, total: 0, note: "No playable questions yet." };

  if (modeId === "spell_vault") {
    const words = wordsFrom(questions);
    const note = words.length
      ? `${words.length} hidden ${words.length === 1 ? "word" : "words"} (3–10 letters) ready for Spell Vault${words.length < 4 ? " — shorter games will top up from the book/spare word bank" : ""}.`
      : "None of these rows have a single 3–10 letter word answer, so Spell Vault will fill from the spare word list.";
    return { ready: words.length, total, note };
  }

  if (modeId === "midnight_guest") {
    const trapped = questions.filter((q) => !!q.trap).length;
    const note = trapped
      ? `${total} ready for The Midnight Guest (${trapped} with your custom trap ${trapped === 1 ? "answer" : "answers"}; the rest auto-pick traps from options or sentences).`
      : `${total} ready for The Midnight Guest (tip: add a "Trap answer" column if you want suspects to shout specific wrong choices).`;
    return { ready: total, total, note };
  }

  if (modeId === "case_files") {
    const trapped = questions.filter((q) => !!q.trap).length;
    const note = `${total} lead ${total === 1 ? "question" : "questions"} ready for Case Files${trapped ? ` (${trapped} with custom trap hints)` : ""}.`;
    return { ready: total, total, note };
  }

  const label = templateSpecFor(modeId).label;
  return {
    ready: total,
    total,
    note: `${total} ${total === 1 ? "question" : "questions"} ready for ${label} (and any other arcade game).`,
  };
}
