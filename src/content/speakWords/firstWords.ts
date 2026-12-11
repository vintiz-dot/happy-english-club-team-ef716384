/**
 * First words for the youngest classes' speaking games (owner, 11 Dec 2026: chose "Use common first words" for
 * Stars, Stars 2 and Mars, whose books have no lesson decks in the app).
 *
 * Everyday words a child of four to seven meets first, in small themes. They are NOT taken from Oxford Phonics
 * or Look 1: the school's own word pages can replace these themes later, in the same shape.
 *
 * Rules for this file:
 *  - Every word needs a REAL photo (lessonDecks/pictures.ts, or photos.ts beside this file), chosen by eye, that a small child would name with
 *    that word and no other (a man in shorts is "a man"; a person in the rain is "an umbrella"). A word without
 *    such a photo is left out, not drawn. speak-first-words.test.mjs fails on a word with no photo.
 *  - `say` is the whole sentence the child says back, in American English as the school teaches it.
 *  - The sentence matches what the photo shows: two dogs are "They are dogs.", not "It's a dog."
 *  - `accept` holds other right words ("bike") and true sound-alikes the listening may write for one word said
 *    alone ("flour" for flower). Never a common word a child says anyway ("I" for eye).
 *  - No names of people, nothing that needs reading.
 */
import type { WordSet } from "@/lib/speakGames/wordSets";

const a = (word: string, more: Partial<WordSet["words"][number]> = {}) => ({ word, say: `It's ${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}.`, ...more });
const some = (word: string, more: Partial<WordSet["words"][number]> = {}) => ({ word, say: `It's ${word}.`, ...more });
const many = (word: string, more: Partial<WordSet["words"][number]> = {}) => ({ word, say: `They are ${word}.`, ask: "What are they?", ...more });

export const FIRST_WORDS: WordSet[] = [
  { unit: 1, title: "Pets and farm animals", ask: "What is it?", words: [
    a("cat"), many("dogs", { photo: "dog" }), a("bird"), a("fish"), a("rabbit"), many("ducks", { photo: "duck" }), a("cow"), a("horse"), a("pig"), many("sheep"),
  ] },
  { unit: 2, title: "Zoo animals", ask: "What is it?", words: [
    a("lion"), a("tiger"), a("elephant"), a("monkey"), a("bear", { accept: ["bare"] }), a("zebra"), a("giraffe"), a("snake"),
  ] },
  { unit: 3, title: "Small animals", ask: "What is it?", words: [
    a("frog"), a("turtle"), a("mouse"), a("bee", { accept: ["be"] }), a("butterfly"), a("ant", { accept: ["aunt"] }), a("spider"), many("chickens", { photo: "chicken" }), a("goat"),
  ] },
  { unit: 4, title: "Colors", ask: "What color is it?", words: [
    some("red", { accept: ["read"] }), some("blue", { accept: ["blew"] }), some("green"), some("yellow"), some("black"), some("white"), some("pink"), some("purple"), some("brown"),
  ] },
  { unit: 5, title: "Fruit and vegetables", ask: "What is it?", words: [
    a("apple"), many("bananas", { photo: "banana" }), a("orange"), many("grapes"), a("lemon"), many("carrots", { photo: "carrot" }), many("tomatoes", { photo: "tomato" }),
  ] },
  { unit: 6, title: "Food", ask: "What is it?", words: [
    some("bread"), some("rice"), many("noodles"), some("soup"), a("egg"), some("cheese"), a("sandwich"), a("pizza"),
  ] },
  { unit: 7, title: "Treats and drinks", ask: "What is it?", words: [
    a("cake"), a("cookie", { accept: ["cookies"] }), some("candy"), some("ice cream"), some("milk"), some("juice", { accept: ["orange juice"], photo: "orange juice" }),
  ] },
  { unit: 8, title: "Toys", ask: "What is it?", words: [
    a("ball", { accept: ["soccer ball", "football"] }), a("kite"), a("teddy bear", { accept: ["teddy", "bear"] }), a("robot"), a("balloon", { accept: ["balloons"] }), a("puzzle"), many("blocks"), a("drum"), a("doll", { photo: "rag doll" }),
  ] },
  { unit: 9, title: "Things that go", ask: "What is it?", words: [
    a("car"), a("bus"), a("train"), a("bicycle", { accept: ["bike"] }), a("boat"), a("airplane", { accept: ["plane"] }), a("truck"),
  ] },
  { unit: 10, title: "School things", ask: "What is it?", words: [
    a("book"), a("backpack", { accept: ["bag", "school bag"] }), a("pencil"), a("pen"), a("ruler"), a("eraser"), many("crayons", { photo: "crayon" }),
    many("scissors"), a("chair"), a("desk"), a("table"),
  ] },
  { unit: 11, title: "My body", ask: "What is it?", words: [
    a("eye"), a("ear"), a("nose", { accept: ["knows"] }), a("hand", { accept: ["hands"] }), a("leg"), a("arm"), many("teeth"),
  ] },
  { unit: 12, title: "Clothes", ask: "What is it?", words: [
    a("hat", { accept: ["hats"] }), a("shirt"), a("t-shirt"), a("dress"), many("pants"), a("skirt"), a("jacket"), many("shoes", { accept: ["shoe"] }), many("socks", { accept: ["sock"] }),
  ] },
  { unit: 13, title: "At home", ask: "What is it?", words: [
    a("house"), a("door"), a("window"), a("bed"), a("lamp"), a("clock"), a("key"), a("cup"), many("spoons", { photo: "spoon" }), a("bottle"), a("box"), a("phone"), a("umbrella"),
  ] },
  { unit: 14, title: "Outside", ask: "What is it?", words: [
    a("tree"), a("flower", { accept: ["flour"] }), a("leaf"), { word: "moon", say: "It's the moon." }, a("cloud"), some("snow"), a("rainbow"), a("mountain"), a("beach"),
  ] },
];
