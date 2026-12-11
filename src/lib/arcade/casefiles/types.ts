/**
 * Case Files, the arcade's investigation game (owner, 11 Dec 2026, in the mystery game's thread: "an interactive
 * classroom investigation game, rather than simply putting a murder mystery story on a website ... students become
 * detective teams. They receive a case, investigate suspects, discover evidence, interrogate witnesses, reconstruct
 * events and eventually submit an accusation").
 *
 * This file is what a CASE is: content only. The owner's notes ask for exactly this split ("separate the mystery
 * content from the game engine"), so that a second case, or one a teacher writes, needs no new rules. The rules
 * are engine.ts; check.ts proves a case can be solved by reasoning and has one answer.
 *
 * A CaseFile is already written for ONE class level and ONE cover: the case's own file (cases/*.ts) holds the same
 * night told at several levels and builds the CaseFile asked for.
 *
 * Pure: types only.
 */
import type { Band } from "../levels";
import type { Bits, JobId, Look } from "../mystery/cast";

/** What happened in the library. `murder` only for the oldest classes (the owner's choice, see storyFor in mystery/case.ts). */
export type Cover = "theft" | "murder";

/** How a piece of evidence looks on the board. */
export type EvidenceKind = "letter" | "log" | "bill" | "photo" | "map" | "witness" | "note";

export interface CaseSuspect {
  id: string;
  name: string;
  /** "the gardener" */
  role: string;
  /** who they are, one or two sentences */
  about: string;
  /** what ties them to the victim: the reason the detectives look at them at all */
  link: string;
  /** their portrait (the hotel's own drawings, mystery/Portrait.tsx) */
  face: { job: JobId; bits: Bits; look: Look; voice: { pitch: number; rate: number } };
}

/** Something a suspect says. The first one of each suspect is public; the others are answers to interview questions. */
export interface Statement {
  id: string;
  by: string;
  /** the detectives' question; "" for the public statement */
  ask: string;
  text: string;
  /** evidence that must be on the board before this question can be asked ("present evidence and demand an explanation") */
  needs?: string[];
  /** the language the line turns on, for the report ("past continuous") */
  focus?: string;
}

export interface Evidence {
  id: string;
  kind: EvidenceKind;
  /** the name on the card before it is opened: says what it is, never what it proves */
  title: string;
  /** 0: lying at the scene, everybody starts with it. 1: costs a lead. 2: arrives half way, then costs a lead. */
  batch: 0 | 1 | 2;
  /** other evidence that must be found first */
  needs?: string[];
  /** letter, note, witness: who wrote or said it */
  from?: string;
  /** letter: who it is to */
  to?: string;
  /** the words on it */
  lines?: string[];
  /** log, bill: a time or a label, and what happened */
  rows?: [string, string][];
  /** photo, map: which drawing (components/arcade/casefiles/Art.tsx) */
  art?: string;
  /** photo, map: the words under it */
  caption?: string;
  /** one sentence: what a careful reader takes from it. Shown after it is read; said aloud in the reading classes. */
  gist: string;
  focus?: string;
}

/** A statement that a piece of evidence proves false. */
export interface Contradiction {
  id: string;
  statement: string;
  evidence: string;
  /** what it proves, one or two sentences */
  why: string;
  /** what the suspect says when faced with it */
  reply: string;
  /** true: this one breaks the culprit's alibi. A case has at least one. */
  key: boolean;
}

/** Evidence that proves a suspect could not have done it. Every innocent suspect has one. */
export interface Clear { suspect: string; evidence: string; why: string }

export interface Choice { id: string; text: string }

/** One line of the detective's report. A case leaves out the lines its level is too young for. */
export type ReportLine = "culprit" | "motive" | "evidence" | "alibi" | "timeline" | "say";

export interface CaseFile {
  id: string;
  title: string;
  cover: Cover;
  band: Band;
  /** the case, three or four short lines */
  brief: string[];
  /** what the detectives must find out, one line */
  mission: string;
  victim: { name: string; about: string };
  suspects: CaseSuspect[];
  statements: Statement[];
  evidence: Evidence[];
  contradictions: Contradiction[];
  clears: Clear[];
  culprit: string;
  /** one possible motive for each suspect; the report asks which is the true one */
  motives: (Choice & { suspect: string })[];
  /** evidence that supports the accusation: a report earns its points with any three of them */
  supports: string[];
  /** how the report explains the alibi: one right sentence among wrong ones */
  alibi: { ask: string; options: Choice[]; right: string };
  /** what happened, in true order; the report shows `timelineAsk` of them shuffled */
  timeline: { id: string; time: string; text: string; ask?: boolean }[];
  /** the accusation said aloud: a frame for the class, a sentence to build for a child alone */
  say: { frame: string; answer: string };
  /** the points of each line of the report; they add up to 40 */
  rubric: Partial<Record<ReportLine, number>>;
  confession: string;
  /** the Inspector's last word when the detectives name the right guest, and when they do not */
  caught: string;
  escaped: string;
  /** the Inspector, half way, when the second batch arrives */
  twist: string;
}
