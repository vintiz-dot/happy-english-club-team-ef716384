/**
 * The arcade: two sets of sample questions, so a teacher can try a game before uploading anything (owner, 11 Dec
 * 2026: the owner tries it before any child sees it). They are written the way the template asks: a short
 * explanation with an example on every question, every type and every way of answering shown at least once.
 *
 * "First words" is for Stars, Stars 2 and Mars: every question has a real photo (the first-words photos, Wikimedia
 * Commons, credits on /deck-photos/credits.html) and can be played without reading. "Sentences" is for the
 * classes above. They are examples, not a syllabus: the teacher's own sets replace them.
 *
 * Pure.
 */
import type { AnswerBy, QType, Question, QuestionSet } from "./types";

type Row = [q: string, type: QType, answer: string, explain: string, more?: { accept?: string[]; options?: string[]; picture?: string; level?: 1 | 2 | 3; by?: AnswerBy; keywords?: string[]; seconds?: number }];

const make = (rows: Row[]): Question[] => rows.map(([q, type, answer, explain, m = {}], i) => ({
  id: `q${i + 1}`, q, type, answer, accept: m.accept ?? [], options: m.options ?? [], explain, picture: m.picture ? `/deck-photos/${m.picture}.jpg` : "",
  level: m.level ?? 2, seconds: m.seconds ?? null, keywords: m.keywords ?? [], by: m.by ?? null,
}));

const FIRST: Row[] = [
  ["What is it?", "say", "It's a cat.", "It's a cat. One cat, two cats.", { accept: ["a cat", "cat"], picture: "cat", level: 1 }],
  ["What is it?", "choose", "a dog", "It's a dog. Dogs say woof!", { options: ["a dog", "a pig", "a duck"], picture: "dog", level: 1 }],
  ["Jump like a monkey!", "act", "", "Monkeys jump. Jump, jump, jump!", { picture: "monkey", level: 1 }],
  ["What is it?", "say", "It's an apple.", "It's an apple. We say AN apple.", { accept: ["an apple", "apple"], picture: "apple", level: 2 }],
  ["What is it?", "choose", "a banana", "It's a banana. Bananas are yellow.", { options: ["a lemon", "a banana", "a carrot"], picture: "banana", level: 1 }],
  ["What is it?", "say", "It's a ball.", "It's a ball. I can kick a ball.", { accept: ["a ball", "ball"], picture: "ball", level: 1 }],
  ["What is it?", "choose", "a tiger", "It's a tiger. Tigers are big cats.", { options: ["a bear", "a giraffe", "a tiger"], picture: "tiger", level: 2 }],
  ["Walk like a duck!", "act", "", "Ducks walk like this. Quack, quack!", { picture: "duck", level: 1 }],
  ["What is it?", "say", "It's a car.", "It's a car. A red car, a blue car.", { accept: ["a car", "car"], picture: "car", level: 1 }],
  ["What is it?", "say", "It's an egg.", "It's an egg. We say AN egg.", { accept: ["an egg", "egg"], picture: "egg", level: 2 }],
  ["What is it?", "choose", "a book", "It's a book. I read a book.", { options: ["a pen", "a book", "a ruler"], picture: "book", level: 1 }],
  ["What is it?", "say", "It's a tree.", "It's a tree. Trees are green.", { accept: ["a tree", "tree"], picture: "tree", level: 1 }],
  ["What is it?", "say", "It's an umbrella.", "It's an umbrella. We use it in the rain.", { accept: ["an umbrella", "umbrella"], picture: "umbrella", level: 3 }],
  ["What is it?", "choose", "a turtle", "It's a turtle. Turtles are slow.", { options: ["a snake", "a turtle", "a spider"], picture: "turtle", level: 2 }],
  ["Sleep like a bear!", "act", "", "Bears sleep in winter. Shh!", { picture: "bear", level: 1 }],
  ["What is it?", "say", "It's a giraffe.", "It's a giraffe. A giraffe is tall.", { accept: ["a giraffe", "giraffe"], picture: "giraffe", level: 3 }],
];

const SENTENCES: Row[] = [
  ["What did she do yesterday?", "say", "She rode her bike to school.", "Yesterday is the past: ride becomes rode. I rode my bike.", { accept: ["she rode her bike", "she rode a bike to school"], level: 2 }],
  ["He go to school every day.", "fix", "He goes to school every day.", "He, she and it take s or es: he goes, she plays.", { level: 2 }],
  ["I ___ never been to Da Nang.", "choose", "have", "With I we use have: I have been, she has been.", { options: ["have", "has", "am"], level: 3 }],
  ["Put the words in order.", "order", "My brother is taller than me.", "Short words add er: tall, taller than.", { level: 2 }],
  ["What is the opposite of hot?", "say", "cold", "Hot and cold are opposites: hot tea, cold ice.", { accept: ["it's cold"], level: 1 }],
  ["Where do fish live?", "say", "They live in water.", "Fish live in water: in rivers and in the sea.", { accept: ["in water", "in the water", "in the sea"], level: 1, by: "tap" }],
  ["Yesterday I ___ football with my friends.", "choose", "played", "Yesterday is the past, so add ed: play, played.", { options: ["play", "played", "plays"], level: 2 }],
  ["How do you spell the animal that says moo?", "say", "cow", "C-O-W spells cow.", { level: 1, by: "type" }],
  ["She don't like carrots.", "fix", "She doesn't like carrots.", "He, she and it use doesn't: she doesn't, he doesn't.", { level: 2 }],
  ["How many days are in a week?", "say", "seven", "Monday to Sunday: seven days in a week.", { accept: ["there are seven", "seven days"], level: 1 }],
  ["Put the words in order.", "order", "We are going to visit our grandmother.", "Going to tells a plan: I am going to play.", { level: 3 }],
  ["What do you do before you eat?", "say", "I wash my hands.", "We wash our hands before we eat. Clean hands!", { accept: ["wash my hands", "we wash our hands", "wash your hands"], level: 2, by: "build" }],
  ["Which is bigger, an elephant or a mouse?", "say", "An elephant is bigger.", "Big, bigger: an elephant is bigger than a mouse.", { accept: ["an elephant", "the elephant", "an elephant is bigger than a mouse"], level: 2 }],
  ["There ___ two cats on the sofa.", "choose", "are", "One cat is, two cats are: there are two cats.", { options: ["is", "are", "am"], level: 2 }],
  ["Red lorry, yellow lorry.", "read", "Red lorry, yellow lorry.", "Two sounds to keep apart: r in red and l in lorry.", { level: 2 }],
  ["I am more taller than my sister.", "fix", "I am taller than my sister.", "Taller already means more tall: taller than, never more taller.", { level: 3 }],
  ["Why do we wear a coat in winter?", "say", "Because it is cold.", "A reason starts with because: because it is cold.", { accept: ["because it's cold", "because the weather is cold", "to keep warm", "because we are cold"], level: 3 }],
  ["Tell us about your favourite food.", "talk", "", "A strong answer says what it is, when you eat it and why you like it.", { level: 3, keywords: ["because", "favourite", "delicious"], seconds: 30 }],
];

export const SAMPLE_SETS: QuestionSet[] = [
  { id: "sample-first-words", title: "Sample: first words with photos", questions: make(FIRST) },
  { id: "sample-sentences", title: "Sample: sentences and grammar", questions: make(SENTENCES) },
];

/** The sample that fits a band: photos and single words for the youngest, sentences above. */
export const sampleFor = (band: number): QuestionSet => SAMPLE_SETS[band === 0 ? 0 : 1];
