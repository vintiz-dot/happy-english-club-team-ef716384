/**
 * The Midnight Guest: the CLUES, written in English at four levels (owner, 11 Dec 2026: "the clues must test for
 * conceptual understanding, sentence structures grammar etc").
 *
 * A clue is one sentence about the guest who did it. The class reads it and decides which half of the room can go
 * home. Getting that right needs the sentence to be UNDERSTOOD, not just read: "wasn't wearing" (a negative),
 * "something that gives light" (an idea, not the word), "It can't have been anyone who..." (a modal), "Had the
 * culprit come in from the storm..." (a conditional). The band of the class (levels.ts) picks how hard the
 * sentence is; the two groups on the buttons are always named in the plainest words, so the test is the clue.
 *
 * After the class has chosen, right or wrong, the screen says what the sentence meant and why (the evidence
 * report's strongest finding: the answer with a short reason teaches; points alone do not). `explain` is that
 * reason, kept to about fifteen words; `key` are the words lit up as the hint before a second try.
 *
 * Every sentence here was written for this game.
 *
 * Pure.
 */
import type { Band } from "../levels";
import type { TraitId } from "./cast";

export interface ClueLine {
  /** the sentence; {C} is who did it ("the Cake Snatcher", "the thief", "the Midnight Guest") */
  text: string;
  /** the words that decide the meaning, lit up as the hint */
  key: string[];
  /** what the sentence means, said after the class has chosen */
  explain: string;
  /** the language the clue turns on, for the teacher's end-of-game report */
  focus: string;
}

interface Pair { yes: ClueLine[]; no: ClueLine[] }

const c = (text: string, key: string[], explain: string, focus: string): ClueLine => ({ text, key, explain, focus });

/** The plain names of the two halves of the room, for the buttons and for the explanation. */
export function groupName(trait: TraitId, value: boolean, band: Band): string {
  const lamp = band <= 1 ? "a lamp" : "a lantern";
  switch (trait) {
    case "hat": return value ? "Guests with a hat" : "Guests with no hat";
    case "glasses": return value ? "Guests with glasses" : "Guests with no glasses";
    case "scarf": return value ? "Guests with a red scarf" : "Guests with no scarf";
    case "coat": return value ? "Guests in a green coat" : "Guests in a purple coat";
    case "item": return value ? `Guests holding ${lamp}` : "Guests holding an umbrella";
    case "cat": return value ? "Guests with a cat" : "Guests with no cat";
    case "wet": return value ? "Guests who are wet" : "Guests who are dry";
  }
}

/** Two or three words for the same half, small enough for a label on the wall. */
export function groupShort(trait: TraitId, value: boolean, band: Band): string {
  switch (trait) {
    case "hat": return value ? "hat" : "no hat";
    case "glasses": return value ? "glasses" : "no glasses";
    case "scarf": return value ? "red scarf" : "no scarf";
    case "coat": return value ? "green coat" : "purple coat";
    case "item": return value ? (band <= 1 ? "lamp" : "lantern") : "umbrella";
    case "cat": return value ? "cat" : "no cat";
    case "wet": return value ? "wet" : "dry";
  }
}

// ------------------------------------------------------------------ band 0: first words (said aloud, with the picture)

const B0: Record<TraitId, Pair> = {
  hat: {
    yes: [c("{C} has a hat.", ["hat"], "A hat! Friends with NO hat can go home.", "has a ...")],
    no: [c("{C} has NO hat.", ["NO"], "No hat! Friends WITH a hat can go home.", "has no ...")],
  },
  glasses: {
    yes: [c("{C} has glasses.", ["glasses"], "Glasses! Friends with NO glasses can go home.", "has ...")],
    no: [c("{C} has NO glasses.", ["NO"], "No glasses! Friends WITH glasses can go home.", "has no ...")],
  },
  scarf: {
    yes: [c("{C} has a red scarf.", ["red", "scarf"], "A red scarf! Friends with NO scarf can go home.", "colour + thing")],
    no: [c("{C} has NO scarf.", ["NO"], "No scarf! Friends WITH a red scarf can go home.", "has no ...")],
  },
  coat: {
    yes: [c("{C} has a green coat.", ["green"], "Green! Friends in PURPLE can go home.", "colours")],
    no: [c("{C} has a purple coat.", ["purple"], "Purple! Friends in GREEN can go home.", "colours")],
  },
  item: {
    yes: [c("{C} has a lamp.", ["lamp"], "A lamp! Friends with an UMBRELLA can go home.", "has a ...")],
    no: [c("{C} has an umbrella.", ["umbrella"], "An umbrella! Friends with a LAMP can go home.", "has an ...")],
  },
  cat: {
    yes: [c("{C} has a cat.", ["cat"], "A cat! Friends with NO cat can go home.", "has a ...")],
    no: [c("{C} has NO cat.", ["NO"], "No cat! Friends WITH a cat can go home.", "has no ...")],
  },
  wet: {
    yes: [c("{C} is wet.", ["wet"], "Wet from the rain! DRY friends can go home.", "is + describing word")],
    no: [c("{C} is dry.", ["dry"], "Dry! WET friends can go home.", "is + describing word")],
  },
};

// ------------------------------------------------------------------ band 1: sentences (was / wasn't, has got, does / doesn't)

const B1: Record<TraitId, Pair> = {
  hat: {
    yes: [
      c("{C} was wearing a hat.", ["was wearing"], "Was wearing a hat = had a hat on. Everyone with NO hat is innocent.", "was + -ing"),
      c("{C} always wears a hat.", ["always"], "Always = every time. So tonight too! Everyone with NO hat is innocent.", "always + present simple"),
    ],
    no: [
      c("{C} wasn't wearing a hat.", ["wasn't"], "Wasn't = was NOT. No hat! Everyone WITH a hat is innocent.", "wasn't + -ing"),
      c("{C} never wears a hat.", ["never"], "Never = not at any time. No hat! Everyone WITH a hat is innocent.", "never + present simple"),
    ],
  },
  glasses: {
    yes: [
      c("{C} wears glasses.", ["wears"], "Wears glasses = has glasses on. Everyone with NO glasses is innocent.", "present simple"),
      c("{C} can't see without glasses.", ["can't", "without"], "Can't see WITHOUT them, so the glasses are on. No glasses = innocent.", "can't ... without"),
    ],
    no: [
      c("{C} doesn't wear glasses.", ["doesn't"], "Doesn't = does NOT. No glasses! Everyone WITH glasses is innocent.", "doesn't + verb"),
      c("{C} wasn't wearing glasses.", ["wasn't"], "Wasn't = was NOT. No glasses! Everyone WITH glasses is innocent.", "wasn't + -ing"),
    ],
  },
  scarf: {
    yes: [
      c("{C} had a red scarf.", ["had"], "Had a red scarf = yes, a scarf. Everyone with NO scarf is innocent.", "had (past of have)"),
      c("There was a red scarf around {c}'s neck.", ["There was"], "There was a scarf = yes, a scarf. Everyone with NO scarf is innocent.", "there was"),
    ],
    no: [
      c("{C} didn't have a scarf.", ["didn't"], "Didn't have = did NOT have. Everyone WITH a red scarf is innocent.", "didn't + verb"),
      c("There was no scarf around {c}'s neck.", ["no"], "No scarf! Everyone WITH a red scarf is innocent.", "there was no"),
    ],
  },
  coat: {
    yes: [
      c("{C}'s coat was green.", ["green"], "A green coat! Everyone in PURPLE is innocent.", "possessive 's"),
      c("{C}'s coat wasn't purple.", ["wasn't"], "Not purple, so it was green. Everyone in PURPLE is innocent.", "wasn't + colour"),
    ],
    no: [
      c("{C}'s coat was purple.", ["purple"], "A purple coat! Everyone in GREEN is innocent.", "possessive 's"),
      c("{C}'s coat wasn't green.", ["wasn't"], "Not green, so it was purple. Everyone in GREEN is innocent.", "wasn't + colour"),
    ],
  },
  item: {
    yes: [
      c("{C} was holding a lamp.", ["was holding"], "Holding a lamp! Everyone with an UMBRELLA is innocent.", "was + -ing"),
      c("{C} wasn't holding an umbrella.", ["wasn't"], "Not an umbrella, so a lamp. Everyone with an UMBRELLA is innocent.", "wasn't + -ing"),
    ],
    no: [
      c("{C} was holding an umbrella.", ["was holding"], "Holding an umbrella! Everyone with a LAMP is innocent.", "was + -ing"),
      c("{C} didn't have a lamp.", ["didn't"], "No lamp, so an umbrella. Everyone with a LAMP is innocent.", "didn't + verb"),
    ],
  },
  cat: {
    yes: [
      c("{C} has got a cat.", ["has got"], "Has got a cat = yes, a cat. Everyone with NO cat is innocent.", "has got"),
      c("A cat was sitting on {c}'s shoulder.", ["was sitting"], "A cat on the shoulder! Everyone with NO cat is innocent.", "was + -ing"),
    ],
    no: [
      c("{C} hasn't got a cat.", ["hasn't"], "Hasn't got = has NOT got. Everyone WITH a cat is innocent.", "hasn't got"),
      c("{C} doesn't have any pets.", ["doesn't", "any"], "A cat is a pet. No pets = no cat. Everyone WITH a cat is innocent.", "doesn't have any"),
    ],
  },
  wet: {
    yes: [
      c("{C} was wet from the rain.", ["wet"], "Wet from the rain! Everyone who is DRY is innocent.", "was + describing word"),
      c("{C} didn't stay dry.", ["didn't"], "Didn't stay dry = got wet. Everyone who is DRY is innocent.", "didn't + verb"),
    ],
    no: [
      c("{C} was dry.", ["dry"], "Dry! Everyone who is WET is innocent.", "was + describing word"),
      c("{C} wasn't wet.", ["wasn't"], "Wasn't wet = was dry. Everyone who is WET is innocent.", "wasn't + describing word"),
    ],
  },
};

// ------------------------------------------------------------------ band 2: fluent (who / that, must have, can't have, so / because, ideas for words)

const B2: Record<TraitId, Pair> = {
  hat: {
    yes: [
      c("I saw the shadow of someone who was wearing a hat.", ["who was wearing"], "Who was wearing a hat tells us about the someone. No hat = innocent.", "relative clause (who)"),
      c("{C} must have been wearing a hat, because we found a hatbox by the door.", ["must have been"], "Must have been = we are sure it happened. A hat! No hat = innocent.", "must have + past participle"),
    ],
    no: [
      c("It can't have been anyone who was wearing a hat.", ["can't have been"], "Can't have been = it is impossible. So everyone WITH a hat is innocent.", "can't have + past participle"),
      c("Whoever did it had nothing on their head.", ["nothing"], "Nothing on their head = no hat. So everyone WITH a hat is innocent.", "nothing / whoever"),
    ],
  },
  glasses: {
    yes: [
      c("The guest who did it needs glasses to see.", ["needs"], "Needs glasses, so wears them. Everyone with NO glasses is innocent.", "relative clause (who)"),
      c("{C} dropped a glasses case, so {c} must wear glasses.", ["so", "must"], "So gives the result: {c} wears glasses. No glasses = innocent.", "so + must"),
    ],
    no: [
      c("None of the guests with glasses did it.", ["None of"], "None of them = not one. Everyone WITH glasses is innocent.", "none of"),
      c("{C} has never worn glasses.", ["has never worn"], "Has never worn = not once in their life. Everyone WITH glasses is innocent.", "present perfect + never"),
    ],
  },
  scarf: {
    yes: [
      c("A red thread was found on the door. It came from {c}'s scarf.", ["came from"], "The thread came from a scarf, so there IS a scarf. No scarf = innocent.", "passive (was found)"),
      c("The guest we are looking for was wearing something red around their neck.", ["something red", "neck"], "Something red around the neck = a red scarf. No scarf = innocent.", "an idea, not the word"),
    ],
    no: [
      c("{C} was wearing a coat, but not a scarf.", ["but not"], "But not a scarf = no scarf. Everyone WITH a red scarf is innocent.", "but not"),
      c("{C}'s neck was bare.", ["bare"], "Bare = nothing on it. No scarf! Everyone WITH a red scarf is innocent.", "an idea, not the word"),
    ],
  },
  coat: {
    yes: [
      c("{C}'s coat was the colour of grass.", ["colour of grass"], "Grass is green. A green coat! Everyone in PURPLE is innocent.", "an idea, not the word"),
      c("A button fell off {c}'s coat, and it isn't purple.", ["isn't"], "The button isn't purple, so the coat is green. Purple = innocent.", "and + negative"),
    ],
    no: [
      c("{C}'s coat was not the colour of grass.", ["not"], "Grass is green. NOT green means purple. Everyone in GREEN is innocent.", "an idea + negative"),
      c("Everyone in green was in the dining room all night, so none of them did it.", ["so none of them"], "None of the guests in green did it. Everyone in GREEN is innocent.", "so + none of"),
    ],
  },
  item: {
    yes: [
      c("{C} was carrying something that gives light.", ["something that gives light"], "A lantern gives light. Everyone holding an UMBRELLA is innocent.", "relative clause (that)"),
      c("Someone who was holding a lantern was seen near the safe.", ["who was holding"], "Who was holding a lantern tells us which someone. Umbrella = innocent.", "relative clause + passive"),
    ],
    no: [
      c("{C} was carrying something that keeps you dry in the rain.", ["keeps you dry"], "An umbrella keeps you dry. Everyone holding a LANTERN is innocent.", "relative clause (that)"),
      c("{C} can't have had a lantern, because no light was seen all night.", ["can't have had"], "Can't have had = impossible. No lantern, so an umbrella. Lantern = innocent.", "can't have + because"),
    ],
  },
  cat: {
    yes: [
      c("Cat hair was found on the carpet, so {c} owns a cat.", ["so", "owns"], "Owns a cat = has a cat. Everyone with NO cat is innocent.", "passive + so"),
      c("{C} is one of the guests who brought a cat.", ["who brought"], "Who brought a cat tells us which guests. No cat = innocent.", "relative clause (who)"),
    ],
    no: [
      c("{C} is allergic to cats and never goes near them.", ["allergic", "never"], "Allergic = cats make you ill. So no cat. Everyone WITH a cat is innocent.", "an idea + never"),
      c("There wasn't a cat anywhere near {c}.", ["wasn't", "anywhere"], "Not a cat anywhere near = no cat. Everyone WITH a cat is innocent.", "wasn't ... anywhere"),
    ],
  },
  wet: {
    yes: [
      c("{C} left wet footprints, so {c} had been out in the rain.", ["had been out"], "Out in the rain means wet. Everyone who is DRY is innocent.", "past perfect"),
      c("{C} hadn't dried off yet.", ["hadn't", "yet"], "Hadn't dried off yet = was still wet. Everyone who is DRY is innocent.", "past perfect + yet"),
    ],
    no: [
      c("The floor near the safe was dry, so {c} hadn't been outside.", ["hadn't been"], "Hadn't been outside, so no rain on them. Everyone who is WET is innocent.", "past perfect negative"),
      c("Everyone who got wet in the storm is innocent.", ["Everyone who"], "Who got wet tells us which everyone. They can all go home.", "relative clause (who)"),
    ],
  },
};

// ------------------------------------------------------------------ band 3: open talk (conditionals, inversion, clefts, double negatives)

const B3: Record<TraitId, Pair> = {
  hat: {
    yes: [
      c("It is not true that {c} wasn't wearing a hat.", ["not true", "wasn't"], "Two negatives cancel: {c} WAS wearing a hat. Bare heads are innocent.", "double negative"),
      c("{C} was anything but bare-headed.", ["anything but"], "Anything but = not at all. Not bare-headed means a hat. No hat = innocent.", "anything but"),
    ],
    no: [
      c("If {c} had worn a hat, the witness would not have seen their hair so clearly.", ["If", "had worn"], "Third conditional: it did NOT happen. No hat. Everyone WITH a hat is innocent.", "third conditional"),
      c("Under no circumstances does {c} wear a hat.", ["Under no circumstances"], "Under no circumstances = never. Everyone WITH a hat is innocent.", "negative inversion"),
    ],
  },
  glasses: {
    yes: [
      c("The code was read, and {c} could not have read it unless they were wearing glasses.", ["unless"], "Unless = except if. It was read, so the glasses were on. No glasses = innocent.", "unless"),
      c("Not only was {c} wearing a coat, but also a pair of glasses.", ["Not only", "but also"], "Not only A but also B means BOTH. Glasses! No glasses = innocent.", "not only ... but also"),
    ],
    no: [
      c("{C} is the last person who would ever need glasses.", ["the last person who"], "The last person who would = the least likely. No glasses. Glasses = innocent.", "the last person who"),
      c("Had {c} been wearing glasses, the steam would have blinded them. They saw everything.", ["Had", "would have"], "Had ... been = if they had been. They were not. Glasses = innocent.", "inverted third conditional"),
    ],
  },
  scarf: {
    yes: [
      c("{C}, whose scarf was later found to be missing a thread, slipped out unseen.", ["whose scarf"], "Whose scarf tells us {c} owns one. Everyone with NO scarf is innocent.", "non-defining clause (whose)"),
      c("A red thread was caught on the lock, which suggests {c}'s neck was not bare.", ["which suggests", "not bare"], "Not bare = covered. A scarf. Everyone with NO scarf is innocent.", "which + negative adjective"),
    ],
    no: [
      c("Despite the cold, {c} had nothing around their neck.", ["Despite", "nothing"], "Despite the cold = it was cold, and still no scarf. Scarf = innocent.", "despite"),
      c("Had {c} owned a scarf, they would certainly have worn it tonight.", ["Had", "would certainly have"], "Had ... owned = if they had owned. They did not. Scarf = innocent.", "inverted third conditional"),
    ],
  },
  coat: {
    yes: [
      c("The coat worn by {c} was by no means purple.", ["by no means"], "By no means = not at all. Not purple, so green. Purple = innocent.", "passive + by no means"),
      c("{C}'s coat, far from being purple, matched the lawn.", ["far from being"], "Far from being purple = not purple at all. Green like a lawn. Purple = innocent.", "far from + -ing"),
    ],
    no: [
      c("{C}'s coat was neither green nor any shade of it.", ["neither", "nor"], "Neither ... nor = not this and not that. Not green. Green = innocent.", "neither ... nor"),
      c("Were {c}'s coat green, it would match the thread we found. It does not.", ["Were", "does not"], "Were it green = if it were green. It is not. Green = innocent.", "inverted second conditional"),
    ],
  },
  item: {
    yes: [
      c("No sooner had the lights gone out than {c}'s own light was seen on the stairs.", ["No sooner", "own light"], "Their own light = a lantern. Everyone holding an UMBRELLA is innocent.", "no sooner ... than"),
      c("What {c} was carrying was not meant for rain.", ["What", "not meant for rain"], "Not for rain = not an umbrella. A lantern. Umbrella = innocent.", "cleft sentence (what ...)"),
    ],
    no: [
      c("{C} must have moved in total darkness, for nobody saw a single light.", ["must have", "for"], "For = because. No light, so no lantern. Lantern = innocent.", "must have + for (because)"),
      c("It was an umbrella, not a lantern, that {c} was seen holding.", ["It was", "that"], "It was X that ... points at X: the umbrella. Lantern = innocent.", "cleft sentence (it was ... that)"),
    ],
  },
  cat: {
    yes: [
      c("Scratches like these could only have been made by an animal that {c} brought along.", ["could only have been made"], "Only an animal {c} brought: a cat. Everyone with NO cat is innocent.", "modal passive"),
      c("{C} is hardly a stranger to cats: one rode on their shoulder all evening.", ["hardly a stranger"], "Hardly a stranger = knows them well. A cat! No cat = innocent.", "hardly"),
    ],
    no: [
      c("Being allergic to fur, {c} keeps well away from cats.", ["Being allergic"], "Being allergic = because they are allergic. No cat. Cat = innocent.", "participle clause"),
      c("Not a single cat hair was found, which rules out every cat owner.", ["rules out"], "Rules out = shows it was not them. Everyone WITH a cat is innocent.", "which + phrasal verb"),
    ],
  },
  wet: {
    yes: [
      c("Only someone who had been caught in the storm could have left those puddles.", ["Only someone who had been"], "Caught in the storm = wet. Everyone who is DRY is innocent.", "only + past perfect passive"),
      c("{C} can't have been indoors all evening: the carpet was soaked where they stood.", ["can't have been"], "Can't have been indoors = was outside, in the rain. Dry = innocent.", "can't have + past participle"),
    ],
    no: [
      c("Had {c} come in from the storm, the carpet would be wet. It is perfectly dry.", ["Had", "would be"], "Had ... come in = if they had come in. They had not. Wet = innocent.", "inverted mixed conditional"),
      c("{C} never once set foot outside tonight.", ["never once", "set foot"], "Never once set foot outside = stayed in, and dry. Wet = innocent.", "never once + idiom"),
    ],
  },
};

const BANK: Record<Band, Record<TraitId, Pair>> = { 0: B0, 1: B1, 2: B2, 3: B3 };

/** Every line for one trait and one truth about the culprit, at one band. */
export const linesFor = (trait: TraitId, value: boolean, band: Band): ClueLine[] => BANK[band][trait][value ? "yes" : "no"];

/** The line for this clue: `roll` (0-1, from the game's seed) picks among the ways of saying it. */
export function clueLine(trait: TraitId, value: boolean, band: Band, roll: number): ClueLine {
  const lines = linesFor(trait, value, band);
  return lines[Math.min(lines.length - 1, Math.floor(roll * lines.length))];
}

/** {C} at the start of a sentence, {c} inside one. */
export function withCulprit(text: string, name: string): string {
  const inside = /^[A-Z]/.test(name) && !/^the /i.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return text.replace(/\{C\}/g, name.charAt(0).toUpperCase() + name.slice(1)).replace(/\{c\}/g, inside);
}

// ------------------------------------------------------------------ what a guest says about a clue (the last four try to trick the class)

/** A true thing a guest can say about themselves. */
export function iAm(trait: TraitId, value: boolean, band: Band): string {
  const lamp = band <= 1 ? "a lamp" : "a lantern";
  switch (trait) {
    case "hat": return value ? "I'm wearing a hat" : "I'm not wearing a hat";
    case "glasses": return value ? "I wear glasses" : "I don't wear glasses";
    case "scarf": return value ? "I have a red scarf" : "I don't have a scarf";
    case "coat": return value ? "My coat is green" : "My coat is purple";
    case "item": return value ? `I'm holding ${lamp}` : "I'm holding an umbrella";
    case "cat": return value ? "I have a cat" : "I don't have a cat";
    case "wet": return value ? "I'm wet" : "I'm dry";
  }
}

/** A lie a guest tells about what everyone can see: the class shouts back. */
export function fib(trait: TraitId, value: boolean, band: Band): string {
  const lamp = band <= 1 ? "lamp" : "lantern";
  switch (trait) {
    case "hat": return value ? "This isn't a hat. It's my hair!" : "I AM wearing a hat. It's invisible!";
    case "glasses": return value ? "These aren't glasses. They're tiny windows!" : "I do wear glasses! I left them in my room!";
    case "scarf": return value ? "This isn't a scarf. It's a very long tie!" : "I do have a scarf! It's under my coat!";
    case "coat": return value ? "My coat isn't green. It's light purple!" : "My coat isn't purple. It's dark green!";
    case "item": return value ? `This isn't a ${lamp}. It's a shiny umbrella!` : `This isn't an umbrella. It's a ${lamp} with no light!`;
    case "cat": return value ? "That's not a cat. It's a furry scarf!" : "I do have a cat! It's very, very small!";
    case "wet": return value ? "I'm not wet. I'm just shiny!" : "I am wet! I dried very fast!";
  }
}
