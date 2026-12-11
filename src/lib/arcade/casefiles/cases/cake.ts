/**
 * The youngest classes' case: "Who Took the Cake?" (written by Claude, 11 Dec 2026). Three guests, four pictures,
 * one short sentence each, and the screen reads every word aloud. Nobody is hurt and nothing is frightening: a
 * cake is gone and a cat left its paw prints. The report has three lines: who, the pictures that show it, and
 * the answer said together.
 */
import type { CaseFile } from "../types";

export function cake(): CaseFile {
  return {
    id: "cake", title: "Who Took the Cake?", cover: "theft", band: 0,
    brief: ["It is a birthday at Hotel Midnight.", "Oh no! The big cake is gone!", "Who took it?"],
    mission: "Find out who took the cake.",
    victim: { name: "The birthday cake", about: "A big cake with pink cream." },
    suspects: [
      { id: "ada", name: "Ada", role: "the baker", about: "Ada makes the cakes.", link: "She made the cake.",
        face: { job: "baker", bits: { hat: true, glasses: false, scarf: false, coat: false, item: true, cat: false, wet: false }, look: { skin: 2, hair: 2, hairStyle: 1, hatStyle: 0, face: 1, brow: 0, mouth: 0, nose: 0, back: 1 }, voice: { pitch: 1.3, rate: 0.9 } } },
      { id: "gus", name: "Gus", role: "the gardener", about: "Gus grows the apples.", link: "He was near the door.",
        face: { job: "gardener", bits: { hat: true, glasses: true, scarf: true, coat: true, item: true, cat: false, wet: true }, look: { skin: 4, hair: 0, hairStyle: 2, hatStyle: 1, face: 0, brow: 1, mouth: 1, nose: 1, back: 2 }, voice: { pitch: 0.8, rate: 0.9 } } },
      { id: "ned", name: "Ned", role: "the sailor", about: "Ned has a little cat.", link: "He loves cake.",
        face: { job: "sailor", bits: { hat: false, glasses: false, scarf: true, coat: false, item: false, cat: true, wet: false }, look: { skin: 0, hair: 3, hairStyle: 3, hatStyle: 2, face: 2, brow: 2, mouth: 2, nose: 2, back: 0 }, voice: { pitch: 1.05, rate: 0.9 } } },
    ],
    statements: [
      { id: "ada-says", by: "ada", ask: "", text: "I was in the kitchen.", focus: "I was in ..." },
      { id: "ada-cat", by: "ada", ask: "Who has a cat?", text: "Ned has a cat.", focus: "has" },
      { id: "gus-says", by: "gus", ask: "", text: "I was in the garden.", focus: "I was in ..." },
      { id: "gus-like", by: "gus", ask: "Do you like cake?", text: "No. I like apples.", focus: "like" },
      { id: "ned-says", by: "ned", ask: "", text: "I was in my bed.", focus: "I was in ..." },
      { id: "ned-like", by: "ned", ask: "Do you like cake?", text: "Yes! I love cake!", focus: "like / love" },
    ],
    evidence: [
      { id: "paws", kind: "photo", title: "The table", batch: 0, art: "paws", caption: "Look! Little paw prints.", gist: "A cat was here.", focus: "a / plural" },
      { id: "bed", kind: "photo", title: "Ned's bed", batch: 1, art: "bed", caption: "Nobody is in the bed.", gist: "Ned was not in his bed.", focus: "nobody" },
      { id: "garden", kind: "photo", title: "The garden", batch: 1, art: "greenhouse", caption: "Gus is in the garden.", gist: "Gus was in the garden.", focus: "is in" },
      { id: "tea", kind: "witness", title: "Inspector Wick", batch: 1, from: "Inspector Wick", lines: ["Ada was with me.", "We were in the kitchen."], gist: "Ada was in the kitchen.", focus: "was / were" },
    ],
    contradictions: [
      { id: "k-bed", statement: "ned-says", evidence: "bed", key: true, why: "Ned was not in his bed!", reply: "Oh... I was hungry." },
    ],
    clears: [
      { suspect: "ada", evidence: "tea", why: "Ada was with the Inspector." },
      { suspect: "gus", evidence: "garden", why: "Gus was in the garden." },
    ],
    culprit: "ned",
    motives: [
      { id: "m-ada", suspect: "ada", text: "Ada wanted the cake." },
      { id: "m-gus", suspect: "gus", text: "Gus wanted the cake." },
      { id: "m-ned", suspect: "ned", text: "Ned wanted the cake." },
    ],
    supports: ["paws", "bed"],
    alibi: { ask: "Who was not in bed?", right: "a-ned", options: [{ id: "a-ned", text: "Ned." }, { id: "a-ada", text: "Ada." }, { id: "a-gus", text: "Gus." }] },
    timeline: [
      { id: "t-1", time: "1", text: "The cake is on the table." },
      { id: "t-2", time: "2", text: "Ned and his cat come in." },
      { id: "t-3", time: "3", text: "The cake is gone!" },
    ],
    say: { frame: "It was ___!", answer: "{name} took the cake." },
    rubric: { culprit: 20, evidence: 10, say: 10 },
    confession: "I am sorry. My cat and I ate it all!",
    caught: "Ned makes a new cake for everybody.",
    escaped: "It was Ned! He and his cat tiptoe away.",
    twist: "",
  };
}
