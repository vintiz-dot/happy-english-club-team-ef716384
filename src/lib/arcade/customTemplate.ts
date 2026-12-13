/**
 * Master Custom Game Template (.xlsx) builder & multi-sheet parser.
 *
 * Gives teachers ONE complete, pre-filled Excel workbook where EVERY aspect of an
 * arcade game can be customized and re-uploaded:
 *   1. Game Setup       — title, mode, setting, GTA intro narration (4 acts), tone, theme,
 *                         team names, crew count, timers, points, read-aloud, win/lose lines
 *   2. Questions        — full pre-filled question bank with options, explanations & traps
 *   3. Midnight Guest   — custom suspects, outfits/traits, spoken pleas & masked clues
 *   4. Case Files Story — custom suspects, alibis, culprit, interrogations, evidence & lies
 *   5. Spell Vault      — custom hidden words, spoken clues & explanations
 *   6. Action & Monsters— custom Loudling Keep / Roar Ring monsters & Lane Dash / Boom Shot stages
 */
import { readRows, sharedStrings, sheetXmlRows, type SheetResult } from "./sheet";
import type { MysteryBlueprint } from "./mysteryStudio";
import type { Question } from "./types";

export interface CustomGameSetup {
  modeId?: string;
  gameTitle?: string;
  storyTagline?: string;
  setting?: string;
  storyTone?: "gentle" | "spooky" | "thriller" | "murder";
  blackoutTitle?: string;
  blackoutLine?: string;
  goalTitle?: string;
  introActs?: [string, string, string, string];
  cityTheme?: string;
  crewNames?: string[];
  crewCount?: number;
  thinkSeconds?: number;
  questionSeconds?: number | null;
  rounds?: number;
  pointsPerRight?: number;
  bonusPoints?: number;
  readAloud?: boolean;
  winHeadline?: string;
  loseHeadline?: string;
}

export interface CustomMysterySuspect {
  name: string;
  role: string;
  hat?: boolean;
  glasses?: boolean;
  scarf?: boolean;
  coat?: boolean;
  item?: "lantern" | "umbrella";
  cat?: boolean;
  wet?: boolean;
  plea?: string;
}

export interface CustomMysteryClue {
  sentence: string;
  trait: string;
  matches: boolean;
  explanation: string;
}

export interface CustomCaseEntry {
  recordType: "suspect" | "question" | "evidence" | "contradiction";
  id: string;
  title: string;
  roleOrRoom: string;
  isCulprit: boolean;
  text: string;
  interrogationQuestion: string;
  contradictsId: string;
  whyLie: string;
}

export interface CustomVaultWord {
  word: string;
  clue: string;
  explanation: string;
  level: 1 | 2 | 3;
  picture: string;
}

export interface CustomActionEntry {
  mode: string;
  stage: string;
  name: string;
  target: string;
  taunt: string;
  bonusNote: string;
}

export interface CustomGameConfig {
  version: 1;
  setup: CustomGameSetup;
  mysteryBlueprint?: MysteryBlueprint;
  mysterySuspects?: CustomMysterySuspect[];
  mysteryClues?: CustomMysteryClue[];
  caseEntries?: CustomCaseEntry[];
  vaultWords?: CustomVaultWord[];
  actionEntries?: CustomActionEntry[];
}

export interface MasterWorkbookResult extends SheetResult {
  custom: CustomGameConfig | null;
  suggestedTitle?: string;
}

const clean = (v: unknown) => String(v ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
const key = (v: unknown) => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const isNoteRow = (row: string[]) => {
  const first = clean(row[0]);
  return !first || /^\(.*\)$/.test(first);
};
const parseBool = (v: string): boolean | undefined => {
  const t = clean(v).toLowerCase();
  if (!t) return undefined;
  if (["yes", "true", "1", "y", "on"].includes(t)) return true;
  if (["no", "false", "0", "n", "off"].includes(t)) return false;
  return undefined;
};
const parseNum = (v: string, min: number, max: number): number | undefined => {
  const n = Number(clean(v));
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
};

const MODE_ALIASES: Record<string, string> = {
  midnightguest: "midnight_guest",
  themidnightguest: "midnight_guest",
  murdermystery: "midnight_guest",
  casefiles: "case_files",
  investigation: "case_files",
  spellvault: "spell_vault",
  loudlingkeep: "keep",
  keep: "keep",
  roarring: "arena",
  arena: "arena",
  lanedash: "lane_dash",
  boomshot: "boom_shot",
  crewrun: "crew_run",
};

/* ----------------------------------------------------- Pre-filled Master Data */

export const MASTER_TEMPLATE_FILENAME = "hec-master-custom-game-template.xlsx";

const SETUP_SHEET: readonly (readonly string[])[] = [
  ["Setting", "Your Value (Edit This Column)", "What It Controls (Do Not Rename Column A)"],
  ["(Edit any value in Column B to rebuild and customize every aspect of the game.)", "", ""],
  ["Game Mode", "The Midnight Guest", "Choose: The Midnight Guest / Case Files / Spell Vault / Loudling Keep / Roar Ring / Lane Dash / Boom Shot / Crew Run"],
  ["Game Title", "Hotel Midnight: The Missing Moon Diamond", "Main title shown in the game header and GTA-style intro"],
  ["Story Tagline", "ONE STORM. ONE BLACKOUT. ONE GUILTY GUEST.", "Bold subtitle flashed during Act I of the cinematic intro"],
  ["Setting / Location", "Hotel Midnight - Friday, 11:45 PM", "Shown in the cinema letterbox header"],
  ["Story Tone", "thriller", "gentle (missing cake) / spooky (missing diamond) / thriller (safe mystery) / murder (oldest classes only)"],
  ["Blackout Headline", "ROOM 12 - LOCKED FROM INSIDE", "Dramatic Act II headline shown when the lights go out"],
  ["Blackout Story Line", "At midnight the power failed for ten seconds. When the lamps turned back on, a priceless treasure was gone and every door was locked.", "Act II on-screen summary of what happened"],
  ["Goal Headline", "UNMASK THE CULPRIT BEFORE MIDNIGHT", "Act IV mission callout on screen"],
  ["Intro Act 1 Narration", "11:45 PM. A storm locks every guest inside Hotel Midnight. Everyone is in the grand hall.", "Spoken aloud by our studio TTS voice during Act I"],
  ["Intro Act 2 Narration", "12:00 AM. The lights cut out. When the power returns, something is gone, and nobody left the building.", "Spoken aloud during Act II blackout"],
  ["Intro Act 3 Narration", "Every clue is masked behind golden locks. Look closely at the shadows, their outfits, and their stories.", "Spoken aloud while slanted suspect cards slam in"],
  ["Intro Act 4 Narration", "Listen closely to every single detail. Answer questions to break the locks and uncover who did it before midnight.", "Spoken aloud during the final soundwave act"],
  ["City Theme", "midnight", "auto / amber / midnight / emerald / neon / sunset"],
  ["Crew Names", "Team Falcon; Team Nova; Team Atlas; Team Orion", "Separate team names with semicolons (;)"],
  ["Number of Crews", "3", "1 to 4 crews on the class screen"],
  ["Think Time (seconds)", "4", "Seconds teams get to think before answering (0 to 15)"],
  ["Question Timer (seconds)", "25", "Seconds per question (0 = no countdown)"],
  ["Rounds / Questions", "12", "How many questions or words to play (4 to 30)"],
  ["Points Per Right Answer", "100", "Base points or gems per correct answer"],
  ["Bonus Points", "50", "Extra points for catching a suspect trick or streak"],
  ["Read Questions Aloud", "Yes", "Yes = studio TTS reads prompts & clues aloud automatically"],
  ["Win Headline", "CASE SOLVED! YOU CAUGHT THE MIDNIGHT GUEST!", "Shown when the class wins"],
  ["Lose Headline", "MIDNIGHT STRUCK - THE GUEST SLIPPED AWAY!", "Shown if time runs out"],
];

const QUESTIONS_SHEET: readonly (readonly string[])[] = [
  ["Question", "Type", "Correct answer", "Other right answers", "Option A", "Option B", "Option C", "Option D", "Explanation", "Level", "Answer by", "Skill", "Trap answer", "Why the trap is wrong", "Picture link", "Seconds"],
  ["(Edit, add, or replace rows below. Keep at least 6 questions with ~15-word explanations.)", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
  ["He ___ at the hotel gate before midnight.", "Choose", "arrived", "", "arrive", "arrived", "arriving", "arrives", "A finished action in the past uses past simple: He arrived before midnight.", "1", "Tap", "Grammar", "arrive", "Arrive without -ed talks about now instead of last night.", "", "25"],
  ["The muddy footprints was near the garden door.", "Fix it", "The muddy footprints were near the garden door.", "", "", "", "", "", "Footprints is plural (more than one), so use were instead of was.", "1", "Say", "Grammar", "The muddy footprints was near the door.", "Was is for one thing; plural footprints needs were.", "", "25"],
  ["Nobody ___ seen the missing diamond all evening.", "Choose", "has", "", "have", "has", "is", "are", "Nobody always takes a singular verb: Nobody has seen the diamond.", "2", "Tap", "Grammar", "have", "Even though it sounds like many people, nobody is singular.", "", "25"],
  ["Put the words in order.", "Put in order", "Look closely at the wet coat.", "", "", "", "", "", "Start with the action (Look closely), then the place (at the wet coat).", "2", "Build", "Sentence structure", "Closely look at the coat wet.", "In English, closely comes after look and wet comes before coat.", "", "30"],
  ["Which word means a person who checks clues to solve a mystery?", "Choose", "detective", "investigator", "gardener", "detective", "passenger", "chef", "A detective inspects clues and questions suspects to solve a mystery.", "1", "Tap", "Vocabulary", "gardener", "A gardener cares for plants, while a detective solves cases.", "", "20"],
  ["The guest ___ left the hallway before the storm started.", "Choose", "had", "", "has", "had", "was", "did", "Past perfect (had + past participle) shows which past event happened first.", "3", "Tap", "Grammar", "was", "Was left is passive; had left means the guest went away earlier.", "", "25"],
  ["Anna saw the silver key ___ the velvet tray.", "Choose", "on", "", "on", "at", "between", "under", "Something resting on top of a flat surface uses on: on the tray.", "1", "Tap", "Grammar", "between", "Between needs two objects on either side.", "", "20"],
  ["The chef didn't saw anyone in the library.", "Fix it", "The chef didn't see anyone in the library.", "", "", "", "", "", "After didn't, always use the base form of the verb: didn't see.", "2", "Say", "Grammar", "The chef didn't seen anyone.", "Seen is used with have/has/had, never right after didn't.", "", "25"],
  ["Put the words in order.", "Put in order", "Whose muddy shoes are these?", "", "", "", "", "", "Start with the question word Whose + noun (muddy shoes), then are these.", "2", "Build", "Sentence structure", "Are these whose muddy shoes?", "Keep Whose directly in front of the noun it asks about.", "", "30"],
  ["Which word means two facts that CANNOT both be true?", "Choose", "a contradiction", "contradiction", "a whisper", "a contradiction", "a lantern", "a hallway", "When a suspect's story clashes with real evidence, that is a contradiction.", "2", "Tap", "Concept", "a whisper", "A whisper is a quiet voice, not two clashing facts.", "", "25"],
  ["No one could enter Room 12 ___ the brass lock was shut.", "Choose", "because", "", "because", "although", "unless", "until", "Because gives the clear reason why nobody could enter the room.", "2", "Tap", "Concept", "although", "Although introduces a surprise contrast, not a cause.", "", "25"],
  ["Name the hotel worker who keeps all room keys at the front desk.", "Say it", "concierge", "desk clerk; clerk; receptionist", "", "", "", "", "A concierge or desk clerk watches the lobby and holds the room keys.", "3", "Say", "Vocabulary", "driver", "A driver works with cars, not the front desk key board.", "", "25"],
];

const MYSTERY_CAST_SHEET: readonly (readonly string[])[] = [
  ["Suspect Name", "Role", "Has Hat", "Has Glasses", "Has Scarf", "Long Coat", "Item (Lantern/Umbrella)", "With Cat", "Wet Shoes", "Plea Line (Final 4)", "Custom Clue Sentence", "Clue Trait", "Clue Matches (Yes/No)", "Clue Explanation"],
  ["(Customize suspects, traits, pleas, and masked clues for The Midnight Guest.)", "", "", "", "", "", "", "", "", "", "", "", "", ""],
  ["Lady Evelyn", "Opera Singer", "Yes", "No", "Yes", "Yes", "Lantern", "No", "Yes", "I was warming up my voice by the fireplace! Check my wet shoes — I only stepped onto the balcony!", "The mystery guest was wearing a hat during the blackout.", "hat", "Yes", "Keep anyone wearing a hat; send guests without hats home."],
  ["Professor Vance", "Clockmaker", "Yes", "Yes", "No", "Yes", "Lantern", "No", "No", "My spectacles fogged up when the lights failed! Why would I take anything in the dark?", "The culprit does not carry an umbrella — look for a glowing lantern.", "item", "Yes", "Lantern matches the clue; guests with umbrellas are safe."],
  ["Chef Marcel", "Head Baker", "No", "No", "Yes", "No", "Umbrella", "Yes", "Yes", "I was guarding the midnight cake with my ginger cat! Ask the waiter!", "Whoever slipped past the hall had wet shoes from the rain.", "wet", "Yes", "Only guests with wet shoes stay on the suspect wall."],
  ["Doctor Lin", "Botanist", "No", "Yes", "No", "Yes", "Umbrella", "Yes", "No", "I never left the greenhouse all evening — my shoes are completely dry!", "The guilty guest was NOT carrying a cat.", "cat", "No", "Anyone with a cat is safe and can be sent home."],
];

const CASE_FILES_SHEET: readonly (readonly string[])[] = [
  ["Record Type", "ID", "Name / Title", "Role / Room", "Is Culprit (Yes/No)", "Statement / Evidence Text", "Interrogation Question", "Contradicts ID", "Why It Proves A Lie"],
  ["(Use Suspect, Question, Evidence, or Contradiction in Column A to design a full Case Files investigation.)", "", "", "", "", "", "", "", ""],
  ["Suspect", "s1", "Clara Bell", "Art Collector", "No", "I stayed inside the Tea Room from 11:30 until midnight.", "", "", ""],
  ["Suspect", "s2", "Victor Hale", "Hotel Manager", "Yes", "I never went near Room 12 — I was locked in the office checking bills.", "", "", ""],
  ["Suspect", "s3", "Mina Park", "Violinist", "No", "I practiced in the conservatory until the power failed at 12:00.", "", "", ""],
  ["Suspect", "s4", "Leo Grant", "Night Porter", "No", "I was carrying dry towels up the east stairs at 11:55.", "", "", ""],
  ["Question", "q1", "Ask Victor Hale", "s2", "No", "The office door was shut and I never held the master key.", "Where was the master key at 11:50?", "", ""],
  ["Evidence", "e1", "Front Desk Key Log", "Lobby Desk", "No", "Signed out at 11:48 PM: Master Key for Room 12 — initials V.H.", "", "", ""],
  ["Evidence", "e2", "Muddy Footprint Photo", "Room 12 Carpet", "No", "Size 10 dress-shoe print found right beside the velvet pedestal.", "", "", ""],
  ["Evidence", "e3", "Conservatory Witness Note", "Hallway", "No", "Two waiters heard violin music playing continuously until midnight.", "", "", ""],
  ["Contradiction", "c1", "Victor's Master Key Lie", "s2", "Yes", "Victor claimed he never touched the master key, but his initials signed it out at 11:48 PM.", "", "e1", "The key log proves Victor took the Room 12 key twelve minutes before the blackout."],
];

const SPELL_VAULT_SHEET: readonly (readonly string[])[] = [
  ["Word (3-10 letters)", "Spoken Clue (use ___ for blank)", "Explanation", "Level (1-3)", "Picture link"],
  ["(Add single English words 3-10 letters long for Spell Vault. Every clue is spoken in our studio voice.)", "", "", "", ""],
  ["umbrella", "We open an ___ when rain falls outside.", "An umbrella keeps you dry when it rains.", "2", ""],
  ["lantern", "A glowing ___ helps you see in a dark hall.", "A lantern holds a light inside glass so you can carry it.", "2", ""],
  ["footprint", "The detective spotted a muddy ___ on the rug.", "A footprint is the mark a shoe or foot leaves behind.", "2", ""],
  ["diamond", "The sparkling Moon ___ disappeared at midnight.", "A diamond is a very hard, bright precious stone.", "2", ""],
  ["whisper", "Speak in a quiet ___ so nobody hears us.", "A whisper is a very soft voice using only breath.", "1", ""],
  ["compass", "A ___ always points north so travelers do not get lost.", "A compass is a tool with a needle that shows directions.", "3", ""],
];

const ACTION_MONSTERS_SHEET: readonly (readonly string[])[] = [
  ["Game Mode", "Stage / Wave", "Monster or Stage Name", "HP / Target", "Spoken Taunt / Intro Line", "Weakness / Bonus Note"],
  ["(Customize monster names, waves, taunts, and stage names for Loudling Keep, Roar Ring, Lane Dash, and Boom Shot.)", "", "", "", "", ""],
  ["Loudling Keep", "Wave 1", "Grumble Imp", "3", "You will never get past my muddy gate!", "Double damage on Grammar questions"],
  ["Loudling Keep", "Wave 2", "Shadow Owl", "4", "Answer fast before midnight chimes!", "Extra tower coins on first-try answers"],
  ["Loudling Keep", "Boss Wave", "Baron Blackout", "6", "Lights out! Show me your best English!", "Bonus +50 gems if zero hints used"],
  ["Roar Ring", "Round 1", "Spark Hound", "2", "Let us hear your crew roar!", "2 right answers evolve your champion"],
  ["Lane Dash", "Stage 1", "Neon Highway", "5", "Pick your lane and sprint to the finish!", "Smooth Level 1 to Level 3 ramp"],
  ["Boom Shot", "Stage 1", "Brass Cannon Bay", "5", "Load the horn with every right answer!", "Quick-fire bonus on streak of 3"],
];

/* ----------------------------------------------------- Multi-Sheet XLSX Builder */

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
          if (!val) return "";
          return `<c r="${colName(ci)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
        })
        .filter(Boolean)
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`
  );
}

/** Build the ONE complete, pre-filled Master Custom Game Template (.xlsx) with all 6 sheets. */
export async function buildMasterCustomTemplateXlsx(defaultModeLabel?: string): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  const setupRows = SETUP_SHEET.map((r, i) =>
    i === 2 && defaultModeLabel ? [r[0], defaultModeLabel, r[2]] : [...r],
  );

  const sheets: Array<{ name: string; rows: readonly (readonly string[])[] }> = [
    { name: "Game Setup", rows: setupRows },
    { name: "Questions", rows: QUESTIONS_SHEET },
    { name: "Midnight Guest Cast", rows: MYSTERY_CAST_SHEET },
    { name: "Case Files Story", rows: CASE_FILES_SHEET },
    { name: "Spell Vault Words", rows: SPELL_VAULT_SHEET },
    { name: "Action & Monsters", rows: ACTION_MONSTERS_SHEET },
  ];

  const overrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  const rels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");
  const sheetEntries = sheets
    .map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      overrides +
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
      rels +
      `</Relationships>`,
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${sheetEntries}</sheets></workbook>`,
  );

  sheets.forEach((s, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, worksheetXml(s.rows));
  });

  return zip.generateAsync({ type: "uint8array" });
}

/* ----------------------------------------------------- Multi-Sheet XLSX Parser */

function parseSetupRows(rows: string[][]): CustomGameSetup {
  const map = new Map<string, string>();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (isNoteRow(r)) continue;
    const k = key(r[0]);
    const v = clean(r[1]);
    if (k && v) map.set(k, v);
  }
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const hit = map.get(k);
      if (hit) return hit;
    }
    return undefined;
  };

  const rawMode = get("gamemode", "mode");
  const modeId = rawMode ? MODE_ALIASES[key(rawMode)] ?? rawMode.toLowerCase() : undefined;

  const rawTone = get("storytone", "tone")?.toLowerCase();
  const storyTone =
    rawTone === "gentle" || rawTone === "spooky" || rawTone === "thriller" || rawTone === "murder"
      ? rawTone
      : undefined;

  const a1 = get("introact1narration", "introact1", "act1");
  const a2 = get("introact2narration", "introact2", "act2");
  const a3 = get("introact3narration", "introact3", "act3");
  const a4 = get("introact4narration", "introact4", "act4");
  const introActs: [string, string, string, string] | undefined =
    a1 || a2 || a3 || a4
      ? [a1 ?? "", a2 ?? "", a3 ?? "", a4 ?? ""]
      : undefined;

  const rawCrews = get("crewnames", "teamnames", "teams");
  const crewNames = rawCrews
    ? rawCrews
        .split(/[;,\n]/)
        .map(clean)
        .filter(Boolean)
        .slice(0, 6)
    : undefined;

  const qSecRaw = get("questiontimerseconds", "questiontimer", "timer");
  const questionSeconds =
    qSecRaw !== undefined
      ? Number(qSecRaw) === 0
        ? null
        : parseNum(qSecRaw, 5, 180)
      : undefined;

  const setup: CustomGameSetup = {};
  if (modeId) setup.modeId = modeId;
  const title = get("gametitle", "title");
  if (title) setup.gameTitle = title.slice(0, 120);
  const tag = get("storytagline", "tagline");
  if (tag) setup.storyTagline = tag.slice(0, 160);
  const setting = get("settinglocation", "setting", "location");
  if (setting) setup.setting = setting.slice(0, 120);
  if (storyTone) setup.storyTone = storyTone;
  const bt = get("blackoutheadline", "blackouttitle");
  if (bt) setup.blackoutTitle = bt.slice(0, 140);
  const bl = get("blackoutstoryline", "blackoutline", "whathappened");
  if (bl) setup.blackoutLine = bl.slice(0, 320);
  const gt = get("goalheadline", "goaltitle", "mission");
  if (gt) setup.goalTitle = gt.slice(0, 160);
  if (introActs) setup.introActs = introActs;
  const theme = get("citytheme", "theme", "look");
  if (theme) setup.cityTheme = theme.toLowerCase();
  if (crewNames?.length) setup.crewNames = crewNames;
  const cc = parseNum(get("numberofcrews", "crews") ?? "", 1, 4);
  if (cc !== undefined) setup.crewCount = cc;
  const ts = parseNum(get("thinktimeseconds", "thinktime") ?? "", 0, 15);
  if (ts !== undefined) setup.thinkSeconds = ts;
  if (questionSeconds !== undefined) setup.questionSeconds = questionSeconds;
  const rounds = parseNum(get("roundsquestions", "rounds", "length") ?? "", 4, 30);
  if (rounds !== undefined) setup.rounds = rounds;
  const pts = parseNum(get("pointsperrightanswer", "points") ?? "", 10, 1000);
  if (pts !== undefined) setup.pointsPerRight = pts;
  const bonus = parseNum(get("bonuspoints", "bonus") ?? "", 0, 500);
  if (bonus !== undefined) setup.bonusPoints = bonus;
  const ra = parseBool(get("readquestionsaloud", "readaloud") ?? "");
  if (ra !== undefined) setup.readAloud = ra;
  const win = get("winheadline", "winmessage");
  if (win) setup.winHeadline = win.slice(0, 160);
  const lose = get("loseheadline", "losemessage");
  if (lose) setup.loseHeadline = lose.slice(0, 160);
  return setup;
}

function parseMysteryRows(rows: string[][]): {
  suspects: CustomMysterySuspect[];
  clues: CustomMysteryClue[];
} {
  const suspects: CustomMysterySuspect[] = [];
  const clues: CustomMysteryClue[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (isNoteRow(r)) continue;
    const name = clean(r[0]);
    if (name) {
      const itemRaw = clean(r[6]).toLowerCase();
      suspects.push({
        name: name.slice(0, 60),
        role: clean(r[1]).slice(0, 60),
        hat: parseBool(r[2] ?? ""),
        glasses: parseBool(r[3] ?? ""),
        scarf: parseBool(r[4] ?? ""),
        coat: parseBool(r[5] ?? ""),
        item: itemRaw.includes("umbrella") ? "umbrella" : itemRaw.includes("lantern") || itemRaw.includes("lamp") ? "lantern" : undefined,
        cat: parseBool(r[7] ?? ""),
        wet: parseBool(r[8] ?? ""),
        plea: clean(r[9]).slice(0, 220) || undefined,
      });
    }
    const clueText = clean(r[10]);
    if (clueText) {
      clues.push({
        sentence: clueText.slice(0, 240),
        trait: clean(r[11]).toLowerCase() || "hat",
        matches: parseBool(r[12] ?? "") ?? true,
        explanation: clean(r[13]).slice(0, 200),
      });
    }
  }
  return { suspects, clues };
}

function parseCaseRows(rows: string[][]): CustomCaseEntry[] {
  const out: CustomCaseEntry[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (isNoteRow(r)) continue;
    const rt = key(r[0]);
    const recordType =
      rt === "suspect" || rt === "question" || rt === "evidence" || rt === "contradiction"
        ? rt
        : null;
    if (!recordType) continue;
    const title = clean(r[2]);
    const text = clean(r[5]);
    if (!title && !text) continue;
    out.push({
      recordType,
      id: clean(r[1]) || `${recordType[0]}${out.length + 1}`,
      title: title.slice(0, 120),
      roleOrRoom: clean(r[3]).slice(0, 80),
      isCulprit: parseBool(r[4] ?? "") ?? false,
      text: text.slice(0, 300),
      interrogationQuestion: clean(r[6]).slice(0, 200),
      contradictsId: clean(r[7]).slice(0, 40),
      whyLie: clean(r[8]).slice(0, 240),
    });
  }
  return out;
}

function parseVaultRows(rows: string[][]): CustomVaultWord[] {
  const out: CustomVaultWord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (isNoteRow(r)) continue;
    const word = clean(r[0]);
    const clue = clean(r[1]);
    if (!word || !clue) continue;
    const lvl = Number(clean(r[3]));
    out.push({
      word: word.slice(0, 32),
      clue: clue.slice(0, 240),
      explanation: clean(r[2]).slice(0, 240) || `${word}: ${clue}`,
      level: lvl === 1 || lvl === 3 ? lvl : 2,
      picture: clean(r[4]),
    });
  }
  return out;
}

function parseActionRows(rows: string[][]): CustomActionEntry[] {
  const out: CustomActionEntry[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (isNoteRow(r)) continue;
    const name = clean(r[2]);
    if (!name) continue;
    out.push({
      mode: clean(r[0]).slice(0, 40),
      stage: clean(r[1]).slice(0, 40),
      name: name.slice(0, 60),
      target: clean(r[3]).slice(0, 20),
      taunt: clean(r[4]).slice(0, 220),
      bonusNote: clean(r[5]).slice(0, 160),
    });
  }
  return out;
}

/** Read ALL sheets of a Master Custom Game .xlsx workbook (or any standard question .xlsx). */
export async function readMasterWorkbookXlsx(file: ArrayBuffer | Uint8Array | Blob): Promise<MasterWorkbookResult> {
  const { default: JSZip } = await import("jszip");
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("This file is not an Excel workbook (.xlsx). In Google Sheets choose File > Download > Microsoft Excel.");
  }

  const readStr = async (path: string) => (await zip.file(path)?.async("string")) ?? "";
  const book = await readStr("xl/workbook.xml");
  if (!book) throw new Error("This file is not an Excel workbook (.xlsx). Save .xls files as .xlsx first.");
  const rels = await readStr("xl/_rels/workbook.xml.rels");
  const shared = sharedStrings(await readStr("xl/sharedStrings.xml"));

  const unxml = (s: string) =>
    s.replace(/&(amp|lt|gt|quot|apos);/gi, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[e.toLowerCase()] ?? "");

  const allSheets: Array<{ name: string; k: string; rows: string[][] }> = [];
  for (const m of book.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = unxml(m[1].match(/\bname="([^"]*)"/)?.[1] ?? "");
    const rid = m[1].match(/\br:id="([^"]*)"/)?.[1] ?? "";
    const rel = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].find((r) => r[1].match(/\bId="([^"]*)"/)?.[1] === rid);
    const target = rel?.[1].match(/\bTarget="([^"]*)"/)?.[1];
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const xml = await readStr(path);
    if (!xml) continue;
    allSheets.push({ name, k: key(name), rows: sheetXmlRows(xml, shared) });
  }

  const findSheet = (...names: string[]) => allSheets.find((s) => names.some((n) => s.k.includes(n)));

  const qSheet = findSheet("questions") ?? allSheets[0];
  let qResult: SheetResult = qSheet ? readRows(qSheet.rows) : { questions: [], problems: [], rows: 0 };

  const setupSheet = findSheet("gamesetup", "setup", "settings");
  const mysterySheet = findSheet("midnightguest", "suspects", "cast");
  const caseSheet = findSheet("casefiles", "story", "investigation");
  const vaultSheet = findSheet("spellvault", "vaultwords");
  const actionSheet = findSheet("actionmonsters", "monsters", "stages");

  const setup = setupSheet ? parseSetupRows(setupSheet.rows) : {};
  const mystery = mysterySheet ? parseMysteryRows(mysterySheet.rows) : { suspects: [], clues: [] };
  const caseEntries = caseSheet ? parseCaseRows(caseSheet.rows) : [];
  const vaultWords = vaultSheet ? parseVaultRows(vaultSheet.rows) : [];
  const actionEntries = actionSheet ? parseActionRows(actionSheet.rows) : [];

  // If teacher only filled Spell Vault Words (and left Questions empty), synthesize playable questions automatically!
  if (qResult.questions.length === 0 && vaultWords.length > 0) {
    const synthetic: Question[] = vaultWords.map((w, i) => ({
      id: `sv${i + 1}`,
      q: w.clue,
      type: "say",
      answer: w.word,
      accept: [],
      options: [],
      explain: w.explanation,
      picture: w.picture,
      level: w.level,
      seconds: null,
      keywords: [],
      by: "build",
      skill: "vocabulary",
    }));
    qResult = { questions: synthetic, problems: [], rows: synthetic.length };
  }

  const hasCustom =
    Object.keys(setup).length > 0 ||
    mystery.suspects.length > 0 ||
    mystery.clues.length > 0 ||
    caseEntries.length > 0 ||
    vaultWords.length > 0 ||
    actionEntries.length > 0;

  const custom: CustomGameConfig | null = hasCustom
    ? {
        version: 1,
        setup,
        ...(mystery.suspects.length ? { mysterySuspects: mystery.suspects } : {}),
        ...(mystery.clues.length ? { mysteryClues: mystery.clues } : {}),
        ...(caseEntries.length ? { caseEntries } : {}),
        ...(vaultWords.length ? { vaultWords } : {}),
        ...(actionEntries.length ? { actionEntries } : {}),
      }
    : null;

  return {
    ...qResult,
    custom,
    suggestedTitle: setup.gameTitle,
  };
}

/** Plain-English summary of everything customized inside an uploaded Master Workbook. */
export function summarizeCustomConfig(custom: CustomGameConfig | null | undefined): string[] {
  if (!custom) return [];
  const out: string[] = [];
  const s = custom.setup ?? {};
  if (s.gameTitle) out.push(`Title: ${s.gameTitle}`);
  if (s.introActs?.some(Boolean)) out.push("Custom GTA intro narration (studio voice)");
  if (s.crewNames?.length) out.push(`Custom crews: ${s.crewNames.join(", ")}`);
  if (s.questionSeconds !== undefined) out.push(s.questionSeconds === null ? "No countdown timer" : `${s.questionSeconds}s per question`);
  if (custom.mysteryBlueprint) {
    out.push(`Custom Mystery Case: ${custom.mysteryBlueprint.title} (${custom.mysteryBlueprint.topic})`);
  }
  if (custom.mysterySuspects?.length) out.push(`${custom.mysterySuspects.length} custom Midnight Guest suspects`);
  if (custom.mysteryClues?.length) out.push(`${custom.mysteryClues.length} custom masked clues`);
  if (custom.caseEntries?.length) out.push(`${custom.caseEntries.length} custom Case Files story cards`);
  if (custom.vaultWords?.length) out.push(`${custom.vaultWords.length} custom Spell Vault words`);
  if (custom.actionEntries?.length) out.push(`${custom.actionEntries.length} custom monster / stage entries`);
  return out;
}

/** Validate unknown DB jsonb cleanly into CustomGameConfig | null. */
export function parseCustomConfig(v: unknown): CustomGameConfig | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.version !== 1 || !o.setup || typeof o.setup !== "object") return null;
  return o as unknown as CustomGameConfig;
}
