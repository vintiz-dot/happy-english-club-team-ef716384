import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  arcadeMcqHearPlan,
  createSpokenMcqChoiceGate,
  judgeSaid,
  judgeSpokenMcq,
  spokenMcqLetterIndex,
} from "../src/lib/arcade/judge";
import { planFor } from "../src/lib/arcade/levels";
import type { Question } from "../src/lib/arcade/types";

const REPO = resolve(import.meta.dir, "..");

const Q = (o: Partial<Question> = {}): Question => ({
  id: "mcq-1",
  q: "She ___ to school every day.",
  type: "choose",
  answer: "goes",
  accept: [],
  options: ["go", "goes", "going", "gone"],
  explain: "He, she, and it take -es in the present simple.",
  picture: "",
  level: 2,
  seconds: null,
  keywords: [],
  by: null,
  ...o,
});

describe("MCQ voice letter selection (A, B, C, D)", () => {
  const older = planFor(4);
  const young = planFor(0);

  it("recognizes direct letters, ASR homophones, and explicit letter/option/choice/answer phrases", () => {
    const opts = ["go", "goes", "going", "gone"];
    expect(spokenMcqLetterIndex(opts, "A")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "ay")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "B.")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "um, bee please")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "bi")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "C")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "see")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "sea")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "D!")).toBe(3);
    expect(spokenMcqLetterIndex(opts, "dee")).toBe(3);
    expect(spokenMcqLetterIndex(opts, "Option B")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "letter c")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "I choose D")).toBe(3);
    expect(spokenMcqLetterIndex(opts, "I think option A")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "It's B")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "The answer is C")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "B, goes")).toBe(1);
  });

  it("matches against the shuffled on-screen A/B/C/D order and returns the picked option", () => {
    const q = Q({ answer: "goes", options: ["go", "goes", "going", "gone"] });
    // Shuffled on screen so C (index 2) is "goes"
    const screenOptions = ["going", "go", "goes", "gone"];

    const rightByLetter = judgeSpokenMcq(q, screenOptions, { text: "C", clarity: 88 }, older);
    expect(rightByLetter.ok).toBe(true);
    expect(rightByLetter.picked).toBe("goes");
    expect(rightByLetter.letterIndex).toBe(2);
    expect(rightByLetter.stars).toBe(3);

    const rightByPrefix = judgeSpokenMcq(q, screenOptions, { text: "Option C" }, older);
    expect(rightByPrefix.ok).toBe(true);
    expect(rightByPrefix.picked).toBe("goes");

    const rightByWord = judgeSpokenMcq(q, screenOptions, { text: "goes" }, older);
    expect(rightByWord.ok).toBe(true);
    expect(rightByWord.picked).toBe("goes");

    const wrongByLetter = judgeSpokenMcq(q, screenOptions, { text: "Option A" }, older);
    expect(wrongByLetter.ok).toBe(false);
    expect(wrongByLetter.why).toBe("other-option");
    expect(wrongByLetter.picked).toBe("going");
    expect(wrongByLetter.letterIndex).toBe(0);
  });

  it("also works on borrowed-option tap questions (non-'choose' questions displayed as A/B/C/D)", () => {
    const sayQ = Q({
      type: "say",
      q: "What animal is it?",
      answer: "It's a cat.",
      accept: ["a cat", "cat"],
      options: [],
    });
    const borrowed = ["It's a dog.", "It's a bird.", "It's a fish.", "It's a cat."];

    expect(judgeSpokenMcq(sayQ, borrowed, { text: "D" }, young)).toMatchObject({
      ok: true,
      picked: "It's a cat.",
      letterIndex: 3,
    });
    expect(judgeSpokenMcq(sayQ, borrowed, { text: "Letter D" }, older)).toMatchObject({
      ok: true,
      picked: "It's a cat.",
      letterIndex: 3,
    });
    expect(judgeSpokenMcq(sayQ, borrowed, { text: "D, it's a cat" }, older)).toMatchObject({
      ok: true,
      picked: "It's a cat.",
      letterIndex: 3,
    });
  });

  it("prevents false positives on articles ('It's a...', 'a/an/the'), vocab collisions ('see'), multi-letter guesses, and struck options", () => {
    const animalOpts = ["a cat", "a dog", "a bird"];
    // Saying "It's a" mid-sentence or "a dog" must NEVER trigger Letter A ("a cat")
    expect(spokenMcqLetterIndex(animalOpts, "It's a")).toBeNull();
    expect(spokenMcqLetterIndex(animalOpts, "a dog")).toBeNull();
    // Saying "A, a cat" or bare "A" DOES select Letter A
    expect(spokenMcqLetterIndex(animalOpts, "A, a cat")).toBe(0);
    expect(spokenMcqLetterIndex(animalOpts, "A")).toBe(0);

    // Article grammar MCQ where Option A is "an" (right) and Option B is "a" (wrong)
    const articleQ = Q({
      q: "She ate ___ apple.",
      answer: "an",
      options: ["an", "a", "the"],
    });
    expect(spokenMcqLetterIndex(articleQ.options, "a")).toBeNull();
    expect(judgeSpokenMcq(articleQ, articleQ.options, { text: "a" }, older).ok).toBe(false);
    expect(judgeSpokenMcq(articleQ, articleQ.options, { text: "Option A" }, older).ok).toBe(true);
    expect(judgeSpokenMcq(articleQ, articleQ.options, { text: "Letter A" }, older).ok).toBe(true);

    // Vocab MCQ where Option A is "see" (wrong) and Option C is "watch" (right)
    const vocabQ = Q({
      q: "Let's ___ TV tonight.",
      answer: "watch",
      options: ["see", "look", "watch"],
    });
    expect(spokenMcqLetterIndex(vocabQ.options, "see")).toBeNull();
    expect(judgeSpokenMcq(vocabQ, vocabQ.options, { text: "see" }, older).ok).toBe(false);
    expect(judgeSpokenMcq(vocabQ, vocabQ.options, { text: "Option C" }, older).ok).toBe(true);

    // Multi-letter hedged guesses ("A or B", "Option A or Option B") are rejected
    expect(spokenMcqLetterIndex(["go", "goes", "going"], "A or B")).toBeNull();
    expect(spokenMcqLetterIndex(["go", "goes", "going"], "Option A or Option B")).toBeNull();
    expect(spokenMcqLetterIndex(["go", "goes", "going"], "D")).toBeNull(); // out of range for 3 options

    // Struck options cannot be selected by letter
    const q = Q({ answer: "goes", options: ["go", "goes", "going"] });
    expect(judgeSpokenMcq(q, ["go", "goes", "going"], { text: "B" }, older, ["goes"]).ok).toBe(false);

    // Direct judgeSaid on type === 'choose' also accepts spoken letters
    expect(judgeSaid(q, { text: "Option B" }, older).ok).toBe(true);
    expect(judgeSaid(q, { text: "Option A" }, older).ok).toBe(false);
  });

  it("includes unstruck letter cues and option phrases in arcadeMcqHearPlan and wires QuestionPanel", () => {
    const q = Q({ answer: "goes", options: ["go", "goes", "going"] });
    const hp = arcadeMcqHearPlan(q, older, ["go", "goes", "going"], ["go"]);
    expect(hp.kind).toBe("name");
    expect(hp.scripted).toBe(false);
    expect(hp.phrases).toContain("B");
    expect(hp.phrases).toContain("Option B");
    expect(hp.phrases).toContain("Letter C");
    expect(hp.phrases).toContain("goes");
    expect(hp.phrases).not.toContain("Option A"); // "go" at index 0 is struck

    const panelSrc = readFileSync(resolve(REPO, "src/components/arcade/QuestionPanel.tsx"), "utf8");
    expect(panelSrc).toContain("judgeSpokenMcq");
    expect(panelSrc).toContain("arcadeMcqHearPlan");
    expect(panelSrc).toContain("data-voice-picked");
  });

  it("matches natural classroom answers: keywords, multi-word sentences, numbers, repeats, and chatter", () => {
    // Short article-prefixed options: keyword matches right & wrong with letterIndex
    const petQ = Q({
      q: "What animal is it?",
      answer: "a dog",
      options: ["a cat", "a dog", "a bird", "a pig"],
    });
    expect(judgeSpokenMcq(petQ, petQ.options, { text: "dog" }, young)).toMatchObject({
      ok: true,
      picked: "a dog",
      letterIndex: 1,
    });
    expect(judgeSpokenMcq(petQ, petQ.options, { text: "pig" }, young)).toMatchObject({
      ok: false,
      why: "other-option",
      picked: "a pig",
      letterIndex: 3,
    });
    expect(spokenMcqLetterIndex(petQ.options, "A, dog")).toBeNull();
    expect(spokenMcqLetterIndex(["a dog", "a cat"], "A, dog")).toBe(0);

    // Multi-word / sentence options with minor omission
    const sentOpts = [
      "Yes, friends care about each other.",
      "No, we should stay alone all day.",
      "Maybe tomorrow is sunny outside.",
    ];
    const sentQ = Q({
      q: "Should friends help each other?",
      answer: sentOpts[0],
      options: sentOpts,
    });
    expect(judgeSpokenMcq(sentQ, sentOpts, { text: "Yes friends care each other" }, older)).toMatchObject({
      ok: true,
      picked: sentOpts[0],
      letterIndex: 0,
    });

    // "The answer is A" works on final, blocked on partial
    const opts = ["go", "goes", "going", "gone"];
    expect(spokenMcqLetterIndex(opts, "The answer is A", { partial: false })).toBe(0);
    expect(spokenMcqLetterIndex(opts, "The answer is A", { partial: true })).toBeNull();
    expect(spokenMcqLetterIndex(opts, "My answer is A")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "My answer is A", { partial: true })).toBeNull();

    // Natural phrases, repeats, "eh", numbers/ordinals, classroom chatter
    expect(spokenMcqLetterIndex(opts, "I think it's B")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "B, B")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "A A A")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "eh")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "eh", { partial: true })).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Option eh")).toBe(0);
    expect(spokenMcqLetterIndex(opts, "Number 2")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "Second one")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "Yes, C")).toBe(2);
    expect(spokenMcqLetterIndex(opts, "Teacher, D")).toBe(3);
    expect(spokenMcqLetterIndex(opts, "B is right")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "Anna, what is it? Option C")).toBe(2);

    // Safety guards still hold
    expect(spokenMcqLetterIndex(["a cat", "a dog", "a bird"], "It's a")).toBeNull();
    expect(spokenMcqLetterIndex(["a cat", "a dog", "a bird"], "a dog")).toBeNull();
    expect(spokenMcqLetterIndex(["a cat", "a dog", "a bird"], "I think it is a")).toBeNull();
    expect(spokenMcqLetterIndex(["go", "goes", "going"], "A or B")).toBeNull();
    expect(spokenMcqLetterIndex(["two", "one", "three"], "one")).toBeNull();
    expect(spokenMcqLetterIndex(["two", "one", "three"], "first one")).toBeNull();

    // Exact endings still enforced on verb forms
    const verbQ = Q({ q: "Yesterday I ___ soccer.", answer: "played", options: ["play", "played", "plays"] });
    expect(judgeSpokenMcq(verbQ, verbQ.options, { text: "play" }, older)).toMatchObject({
      ok: false,
      picked: "play",
      letterIndex: 0,
    });
    expect(judgeSpokenMcq(verbQ, verbQ.options, { text: "plays" }, older)).toMatchObject({
      ok: false,
      picked: "plays",
      letterIndex: 2,
    });
    expect(judgeSpokenMcq(verbQ, verbQ.options, { text: "played" }, older)).toMatchObject({
      ok: true,
      picked: "played",
      letterIndex: 1,
    });

    // Hear plan includes keyword + Number 1 cues
    const petPlan = arcadeMcqHearPlan(petQ, young, petQ.options);
    expect(petPlan.phrases).toContain("Number 1");
    expect(petPlan.phrases).toContain("dog");
    expect(petPlan.phrases).toContain("cat");

    // listen.ts closes audioConfig and checks latest segment first for kind === "name"
    const listenSrc = readFileSync(resolve(REPO, "src/lib/speakGames/listen.ts"), "utf8");
    expect(listenSrc).toContain("audioConfig.close()");
    expect(listenSrc).toContain('o.kind === "name" && seg && o.enough?.(seg, false)');
    expect(listenSrc).toContain('if (!o.preview) {');
    expect(listenSrc).toContain('o.kind !== "fix" && o.kind !== "join"');
  });

  it("Step 14: stops accepting 'hey' as A and allows only one spoken choice per question", () => {
    const opts = ["goes", "go", "going", "gone"];

    // 1. "hey" is never accepted as Letter A
    expect(spokenMcqLetterIndex(opts, "hey")).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Hey!")).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Option hey")).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Letter hey")).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Answer hey")).toBeNull();
    expect(spokenMcqLetterIndex(opts, "Hey teacher")).toBeNull();
    expect(judgeSpokenMcq(Q({ answer: "goes", options: opts }), opts, { text: "Hey!" }, older).ok).toBe(false);
    // "Hey" as leading chatter before an actual explicit choice still works for that choice
    expect(spokenMcqLetterIndex(opts, "Hey, Option B")).toBe(1);
    expect(spokenMcqLetterIndex(opts, "Hey, C")).toBe(2);

    // 2. Saying A, B, C in turn (single breath/transcript) scores ONLY when the first answer (A) is right
    const qAIsRight = Q({ answer: "goes", options: ["goes", "go", "going", "gone"] });
    const qBIsRight = Q({ answer: "goes", options: ["go", "goes", "going", "gone"] });
    const qCIsRight = Q({ answer: "goes", options: ["going", "go", "goes", "gone"] });

    for (const phrase of ["A, B, C", "A B C", "Option A, Option B, Option C", "A, no B, no C"]) {
      expect(judgeSpokenMcq(qAIsRight, qAIsRight.options, { text: phrase }, older)).toMatchObject({
        ok: true,
        picked: "goes",
        letterIndex: 0,
      });
      expect(judgeSpokenMcq(qBIsRight, qBIsRight.options, { text: phrase }, older)).toMatchObject({
        ok: false,
        picked: "go",
        letterIndex: 0,
      });
      expect(judgeSpokenMcq(qCIsRight, qCIsRight.options, { text: phrase }, older)).toMatchObject({
        ok: false,
        picked: "going",
        letterIndex: 0,
      });
    }

    // Saying option words in turn ("go, goes, going") also judges only the first option spoken
    expect(judgeSpokenMcq(qBIsRight, qBIsRight.options, { text: "go, goes, going" }, older)).toMatchObject({
      ok: false,
      picked: "go",
      letterIndex: 0,
    });
    expect(judgeSpokenMcq(qAIsRight, qAIsRight.options, { text: "goes, go, going" }, older)).toMatchObject({
      ok: true,
      picked: "goes",
      letterIndex: 0,
    });

    // Noun homophones preceded by article "a" ("a bee") still match the "a bee" option rather than Letter A + Letter B
    const insectQ = Q({ q: "What insect is it?", answer: "a bee", options: ["a cat", "a dog", "a bee"] });
    expect(judgeSpokenMcq(insectQ, insectQ.options, { text: "a bee" }, young)).toMatchObject({
      ok: true,
      picked: "a bee",
      letterIndex: 2,
    });

    // 3. Saying A, then B, then C across separate sequential utterances (per-question gate)
    //    scores ONLY when the first spoken choice (A) is right!
    const gateWhenARight = createSpokenMcqChoiceGate();
    expect(gateWhenARight.hear(qAIsRight, qAIsRight.options, { text: "A" }, older)).toMatchObject({
      ok: true,
      picked: "goes",
      locked: true,
    });

    const gateWhenBRight = createSpokenMcqChoiceGate();
    // Non-choice filler ("um") does not consume the child's one choice
    expect(gateWhenBRight.hear(qBIsRight, qBIsRight.options, { text: "um" }, older).locked).toBe(false);
    // First spoken choice is "A" (wrong): locks the question's spoken choice
    expect(gateWhenBRight.hear(qBIsRight, qBIsRight.options, { text: "A" }, older)).toMatchObject({
      ok: false,
      picked: "go",
      letterIndex: 0,
      locked: true,
    });
    // Subsequent utterances "B" and "C" cannot score once "A" was chosen
    expect(gateWhenBRight.hear(qBIsRight, qBIsRight.options, { text: "B" }, older)).toMatchObject({
      ok: false,
      picked: "go",
      letterIndex: 0,
      locked: true,
    });
    expect(gateWhenBRight.hear(qBIsRight, qBIsRight.options, { text: "C" }, older)).toMatchObject({
      ok: false,
      picked: "go",
      letterIndex: 0,
      locked: true,
    });

    const gateWhenCRight = createSpokenMcqChoiceGate();
    expect(gateWhenCRight.hear(qCIsRight, qCIsRight.options, { text: "A" }, older).ok).toBe(false);
    expect(gateWhenCRight.hear(qCIsRight, qCIsRight.options, { text: "B" }, older).ok).toBe(false);
    expect(gateWhenCRight.hear(qCIsRight, qCIsRight.options, { text: "C" }, older).ok).toBe(false);

    // QuestionPanel and ConceptGame both wire createSpokenMcqChoiceGate
    const panelSrc = readFileSync(resolve(REPO, "src/components/arcade/QuestionPanel.tsx"), "utf8");
    const conceptSrc = readFileSync(resolve(REPO, "src/components/arcade/concept/ConceptGame.tsx"), "utf8");
    expect(panelSrc).toContain("createSpokenMcqChoiceGate");
    expect(conceptSrc).toContain("createSpokenMcqChoiceGate");
  });
});
