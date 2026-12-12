import { pictureFor } from "@/lib/lessonDecks/pictures";
import type { AnswerBy, QType, Question, QuestionSet, Skill } from "@/lib/arcade/types";

export interface VocabSpec {
  word: string;
  meaning: string;
  /** Context sentence with `___` blank; must not contain the target word. */
  sentence: string;
  distractors: [string, string] | [string, string, string];
  level?: 1 | 2 | 3;
  accept?: string[];
  /** Set true when `pictures.ts` holds a homograph (e.g. shape vs instrument). */
  noPhoto?: boolean;
  explain?: string;
  trap?: string;
  trapWhy?: string;
}

export interface ExtraSpec {
  id: string;
  q: string;
  type: QType;
  answer: string;
  explain: string;
  skill: Skill;
  level: 1 | 2 | 3;
  accept?: string[];
  options?: string[];
  pictureWord?: string;
  by?: AnswerBy;
  keywords?: string[];
  seconds?: number | null;
  trap?: string;
  trapWhy?: string;
}

const VAULT_WORD = /^[a-z]{3,10}$/;

const toSlug = (text: string): string =>
  text.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const hashIndex = (key: string, mod: number): number => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % mod;
};

const placeOptions = (answer: string, distractors: string[], seed: string): string[] => {
  const unique = distractors.filter((d) => d.toLowerCase() !== answer.toLowerCase());
  const list = unique.slice(0, 3);
  const pos = hashIndex(seed, list.length + 1);
  list.splice(pos, 0, answer);
  return list;
};

const capFirst = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

const makeVocabExplain = (v: VocabSpec): string => {
  if (v.explain) return v.explain;
  const filled = v.sentence.replace(/\s*\([^)]*\)\s*$/, "").replace(/_{2,}/g, v.word);
  const full = `${capFirst(v.word)}: ${v.meaning}. ${filled}`;
  if (full.split(/\s+/).length <= 24) return full;
  const short = `${capFirst(v.word)}: ${v.meaning}.`;
  return short.split(/\s+/).slice(0, 24).join(" ");
};

export function vocabQuestions(items: VocabSpec[], defaultLevel: 1 | 2 | 3): Question[] {
  const out: Question[] = [];
  for (const v of items) {
    const clean = v.word.trim();
    const slug = toSlug(clean);
    const prefix = VAULT_WORD.test(clean) ? "w" : "v";
    const lvl = v.level ?? defaultLevel;
    const pic = v.noPhoto ? "" : (pictureFor(clean) ?? "");
    const explain = makeVocabExplain(v);
    const options = placeOptions(clean, [...v.distractors], slug);

    out.push({
      id: `${prefix}-${slug}-c`,
      q: pic ? `Look at the picture. Which word is it?` : `Which word means: ${v.meaning}?`,
      type: "choose",
      answer: clean,
      accept: v.accept ?? [],
      options,
      explain,
      picture: pic,
      level: lvl,
      seconds: null,
      keywords: [],
      by: "tap",
      skill: "vocabulary",
      ...(v.trap ? { trap: v.trap } : {}),
      ...(v.trapWhy ? { trapWhy: v.trapWhy } : {}),
    });

    out.push({
      id: `${prefix}-${slug}-s`,
      q: v.sentence,
      type: "say",
      answer: clean,
      accept: v.accept ?? [],
      options: [],
      explain,
      picture: pic,
      level: lvl,
      seconds: null,
      keywords: [],
      by: lvl === 1 ? "say" : null,
      skill: "vocabulary",
    });
  }
  return out;
}

export function extraQuestions(items: ExtraSpec[]): Question[] {
  return items.map((e) => {
    const pic = e.pictureWord ? (pictureFor(e.pictureWord) ?? "") : "";
    const options =
      e.type === "choose" && e.options && e.options.length > 0
        ? e.options
        : [];
    return {
      id: e.id,
      q: e.q,
      type: e.type,
      answer: e.answer,
      accept: e.accept ?? [],
      options,
      explain: e.explain,
      picture: pic,
      level: e.level,
      seconds: e.seconds ?? null,
      keywords: e.keywords ?? [],
      by: e.by ?? null,
      skill: e.skill,
      ...(e.trap ? { trap: e.trap } : {}),
      ...(e.trapWhy ? { trapWhy: e.trapWhy } : {}),
    };
  });
}

export function buildUnitSet(opts: {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  vocab: VocabSpec[];
  extras: ExtraSpec[];
}): QuestionSet {
  return {
    id: opts.id,
    title: opts.title,
    questions: [...vocabQuestions(opts.vocab, opts.level), ...extraQuestions(opts.extras)],
  };
}
