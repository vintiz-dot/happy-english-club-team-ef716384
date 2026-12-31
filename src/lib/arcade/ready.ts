import {
  READY_BOOKS,
  READY_SETS_BY_BOOK,
  type ReadyBookKey,
  type ReadyBookMeta,
} from "@/content/arcadeSets";
import { oneWord } from "@/lib/arcade/spellVault";
import type { Question, QuestionSet } from "@/lib/arcade/types";
import { classBook } from "@/lib/lessonDecks/views";

export { READY_BOOKS, type ReadyBookKey, type ReadyBookMeta };

export interface ReadySetEntry {
  id: string;
  title: string;
  book: ReadyBookKey;
  bookLabel: string;
  unit: number;
  level: 1 | 2 | 3;
  questionCount: number;
  wordCount: number;
  set: QuestionSet;
}

const BOOK_META = new Map<ReadyBookKey, ReadyBookMeta>(READY_BOOKS.map((b) => [b.key, b]));

const unitNumberOf = (id: string, fallback: number): number => {
  const m = /-u(\d+)$/i.exec(id);
  return m ? Number(m[1]) : fallback;
};

const ALL_ENTRIES: ReadySetEntry[] = READY_BOOKS.flatMap((meta) =>
  (READY_SETS_BY_BOOK[meta.key] ?? []).map((set, index) => ({
    id: set.id,
    title: set.title,
    book: meta.key,
    bookLabel: meta.label,
    unit: unitNumberOf(set.id, index + 1),
    level: meta.band,
    questionCount: set.questions.length,
    wordCount: new Set(
      set.questions
        .filter((q) => q.skill === "vocabulary")
        .map((q) => oneWord(q.answer))
        .filter((w): w is string => !!w),
    ).size,
    set,
  })),
);

const BY_ID = new Map<string, ReadySetEntry>(ALL_ENTRIES.map((e) => [e.id, e]));

/** Metadata for one ready-made book, or null if the key is unknown. */
export function readyBookMeta(book: ReadyBookKey): ReadyBookMeta | null {
  return BOOK_META.get(book) ?? null;
}

/** List ready-made question set entries, optionally filtered to one book. */
export function listReadySets(book?: ReadyBookKey): ReadySetEntry[] {
  return book ? ALL_ENTRIES.filter((e) => e.book === book) : ALL_ENTRIES;
}

/** Look up a ready-made QuestionSet by id (e.g. "od1-u01", "rh3-u04"). */
export function getReadySet(id: string | null | undefined): QuestionSet | null {
  if (!id) return null;
  return BY_ID.get(id)?.set ?? null;
}

/** The id of the teacher's own copy of a ready-made set (same title, same questions), so sending it home twice keeps one. */
export function readyCopy(ready: QuestionSet, own: QuestionSet[]): string | null {
  const ids = (s: QuestionSet) => s.questions.map((q) => q.id).join(",");
  return own.find((s) => s.title === ready.title && ids(s) === ids(ready))?.id ?? null;
}

/** Questions from earlier units of the same book as `setId`, in unit order. */
export function earlierReadyQuestions(setId: string): Question[] {
  const target = BY_ID.get(setId);
  if (!target) return [];
  return ALL_ENTRIES
    .filter((e) => e.book === target.book && e.unit < target.unit)
    .flatMap((e) => e.set.questions);
}

/** Map `classes.curriculum` (canonical label or short legacy text) to a ready book key. */
export function curriculumToBookKey(curriculum: string | null | undefined): ReadyBookKey | null {
  const bk = classBook(curriculum);
  if (bk?.curriculum === "oxford-discover-2e" && bk.level >= 1 && bk.level <= 4) {
    return `od${bk.level}` as ReadyBookKey;
  }
  if (bk?.curriculum === "reach-higher" && bk.level === 3) {
    return "rh3";
  }
  const raw = (curriculum ?? "").trim().toLowerCase();
  if (!raw) return null;
  const od = /\b(?:oxford\s*discover(?:\s*2e)?|od(?:\s*2e)?)\s*([1-4])\b/.exec(raw);
  if (od) return `od${od[1]}` as ReadyBookKey;
  if (/\b(?:reach\s*higher|rh)\s*3\b/.test(raw)) return "rh3";
  return null;
}
