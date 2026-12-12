import { describe, expect, test } from "bun:test";
import { OD1_SETS } from "../src/content/arcadeSets/od1";
import * as boomShot from "../src/lib/arcade/boomShot";
import { lightsOut } from "../src/lib/arcade/casefiles/cases/lightsOut";
import * as caseFiles from "../src/lib/arcade/casefiles/engine";
import * as crewRun from "../src/lib/arcade/crewRun";
import * as laneDash from "../src/lib/arcade/laneDash";
import { planFor } from "../src/lib/arcade/levels";
import * as keep from "../src/lib/arcade/modes/keep";
import * as ring from "../src/lib/arcade/modes/ring";
import * as mystery from "../src/lib/arcade/mystery/case";
import { answerKey, spaceAnswers } from "../src/lib/arcade/order";
import type { Question } from "../src/lib/arcade/types";

const q = (o: Omit<Question, "accept" | "options" | "picture" | "seconds" | "keywords"> & Partial<Pick<Question, "options">>): Question => ({
  accept: [],
  options: [],
  picture: "",
  seconds: null,
  keywords: [],
  ...o,
});

const pairedSet: Question[] = [
  q({ id: "i1-c", q: "Look at the picture. Which instrument is this?", type: "choose", answer: "guitar", options: ["guitar", "piano", "drum", "violin"], explain: "It has six strings.", level: 1, by: "tap", skill: "vocabulary" }),
  q({ id: "i1-s", q: "She plays the ___.", type: "say", answer: "guitar", explain: "Guitar is a string instrument.", level: 1, by: "say", skill: "vocabulary" }),
  q({ id: "i2-c", q: "Look at the picture. Which instrument is this?", type: "choose", answer: "piano", options: ["piano", "guitar", "drum", "flute"], explain: "It has black and white keys.", level: 1, by: "tap", skill: "vocabulary" }),
  q({ id: "i2-s", q: "He plays the ___.", type: "say", answer: "piano", explain: "Piano has black and white keys.", level: 1, by: "say", skill: "vocabulary" }),
  q({ id: "i3-c", q: "Look at the picture. Which instrument is this?", type: "choose", answer: "drum", options: ["drum", "flute", "guitar", "piano"], explain: "You hit it with sticks.", level: 2, by: "tap", skill: "vocabulary" }),
  q({ id: "i3-s", q: "They beat the ___.", type: "say", answer: "drum", explain: "Drums make a beat.", level: 2, by: "say", skill: "vocabulary" }),
  q({ id: "i4-c", q: "Look at the picture. Which instrument is this?", type: "choose", answer: "flute", options: ["flute", "drum", "piano", "violin"], explain: "You blow air into it.", level: 2, by: "tap", skill: "vocabulary" }),
  q({ id: "i4-s", q: "She plays the ___.", type: "say", answer: "flute", explain: "A flute is a wind instrument.", level: 2, by: "say", skill: "vocabulary" }),
  q({ id: "i5-c", q: "What is it?", type: "choose", answer: "violin", options: ["violin", "drum", "piano", "flute"], explain: "A small string instrument.", level: 3, by: "tap", skill: "vocabulary" }),
  q({ id: "i5-s", q: "He plays the ___.", type: "say", answer: "violin", explain: "Use a bow on a violin.", level: 3, by: "say", skill: "vocabulary" }),
];

const players = [
  { id: "p1", name: "An" },
  { id: "p2", name: "Binh" },
  { id: "p3", name: "Chi" },
  { id: "p4", name: "Dung" },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertNoBackToBack(asked: Question[], label: string) {
  for (let i = 1; i < asked.length; i++) {
    const prev = answerKey(asked[i - 1]);
    const curr = answerKey(asked[i]);
    if (prev && curr) {
      expect(curr, `${label} repeated "${curr}" at turns ${i - 1} and ${i} (${asked[i - 1].id} -> ${asked[i].id})`).not.toBe(prev);
    }
  }
}

describe("arcade answer ordering avoids back-to-back repeats across teams", () => {
  test("spaceAnswers separates paired vocabulary answers on OD1_SETS[0] and pairedSet", () => {
    const spacedUnseeded = spaceAnswers(OD1_SETS[0].questions);
    assertNoBackToBack(spacedUnseeded, "OD1 unseeded");
    for (let seed = 1; seed <= 30; seed++) {
      const spaced = spaceAnswers(pairedSet, mulberry32(seed));
      assertNoBackToBack(spaced, `pairedSet seed=${seed}`);
    }
  });

  test("Crew Run never serves two matching answers in a row", () => {
    const plan = planFor(2, 0);
    let s = crewRun.begin(crewRun.start({ players, crews: 2, questions: pairedSet, plan, answers: "question", mic: false, gates: 10, seed: 7 }));
    const asked: Question[] = [];
    for (let guard = 0; guard < 40 && s.phase !== "podium"; guard++) {
      if (s.phase === "ride") s = crewRun.arrive(s);
      else if (s.phase === "gate" && s.current) {
        asked.push(s.current.q);
        s = crewRun.answer(s, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
      } else if (s.phase === "echo") s = crewRun.proceed(s);
      else if (s.phase === "crate") s = crewRun.pick(s, 0);
      else if (s.phase === "prize") s = crewRun.proceed(s);
      else if (s.phase === "shout") s = crewRun.shouted(s);
    }
    expect(asked.length).toBeGreaterThanOrEqual(8);
    assertNoBackToBack(asked, "CrewRun");
  });

  test("Lane Dash and Boom Shot never serve two matching answers in a row", () => {
    const plan = planFor(2, 0);
    for (const seed of [1, 2, 3, 4, 5]) {
      let ld = laneDash.begin(laneDash.start({ players, crews: 2, questions: pairedSet, plan, answers: "question", gates: 10, seed }));
      const ldAsked: Question[] = [];
      for (let g = 0; g < 30 && ld.phase !== "podium"; g++) {
        if (ld.phase === "ask" && ld.current) {
          ldAsked.push(ld.current.q);
          ld = laneDash.answered(ld, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
        } else if (ld.phase === "dash") ld = laneDash.dashed(ld, 2);
        else if (ld.phase === "echo") ld = laneDash.released(ld);
      }
      assertNoBackToBack(ldAsked, `LaneDash seed=${seed}`);

      let bs = boomShot.begin(boomShot.start({ players, crews: 2, questions: pairedSet, plan, answers: "question", gates: 10, seed }));
      const bsAsked: Question[] = [];
      for (let g = 0; g < 30 && bs.phase !== "podium"; g++) {
        if (bs.phase === "ask" && bs.current) {
          bsAsked.push(bs.current.q);
          bs = boomShot.answered(bs, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
        } else if (bs.phase === "aim") bs = boomShot.landed(bs, 1);
        else if (bs.phase === "echo") bs = boomShot.released(bs);
      }
      assertNoBackToBack(bsAsked, `BoomShot seed=${seed}`);
    }
  });

  test("Loudling Keep and Roar Ring never serve two matching answers in a row", () => {
    const plan = planFor(2, 0);
    let ks = keep.begin(keep.start({ players, crews: 2, questions: pairedSet, plan, answers: "question", gates: 10, seed: 11 }));
    const kAsked: Question[] = [];
    for (let g = 0; g < 50 && ks.phase !== "podium"; g++) {
      if (ks.phase === "ask" && ks.current) {
        kAsked.push(ks.current.q);
        ks = keep.answered(ks, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
      } else if (ks.phase === "shop") ks = keep.leaveShop(ks);
      else if (ks.phase === "wave") ks = keep.waveDone(ks);
      else if (ks.phase === "roar") ks = keep.roarDone(ks);
      else if (ks.phase === "shout") ks = keep.shouted(ks);
    }
    expect(kAsked.length).toBeGreaterThanOrEqual(8);
    assertNoBackToBack(kAsked, "LoudlingKeep");

    let rs = ring.begin(ring.start({ players, crews: 2, questions: pairedSet, plan, answers: "question", gates: 10, seed: 11 }));
    const rAsked: Question[] = [];
    for (let g = 0; g < 50 && rs.phase !== "podium"; g++) {
      if (rs.phase === "meet") rs = ring.met(rs);
      else if (rs.phase === "ask" && rs.current) {
        rAsked.push(rs.current.q);
        rs = ring.answered(rs, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
      } else if (rs.phase === "roar") rs = ring.roarDone(rs);
      else if (rs.phase === "woke") rs = ring.wokeDone(rs);
      else if (rs.phase === "shout") rs = ring.shouted(rs);
    }
    expect(rAsked.length).toBeGreaterThanOrEqual(8);
    assertNoBackToBack(rAsked, "RoarRing");
  });

  test("Midnight Guest and Case Files never serve two matching answers in a row", () => {
    const plan = planFor(2, 0);
    let ms = mystery.begin(mystery.start({ players, crews: 2, questions: pairedSet, plan, gates: 10, seed: 9, tone: "thriller" }));
    const mAsked: Question[] = [];
    for (let g = 0; g < 60 && ms.phase !== "podium"; g++) {
      if (ms.phase === "lock" && ms.current) {
        if (ms.current.claim && !ms.current.claim.ruled) {
          ms = mystery.rule(ms, "trust");
        }
        if (ms.current) {
          mAsked.push(ms.current.q);
          ms = mystery.resolve(ms, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
        }
      } else if (ms.phase === "clue" && ms.clue) {
        if (ms.clue.accuse) ms = mystery.accuse(ms, ms.still[0]);
        else {
          const keepVal = ms.cast.suspects[ms.cast.culprit].bits[ms.clue!.trait];
          const safeGrp = ms.clue.groups.find((gr) => gr.value !== keepVal)!;
          ms = mystery.release(ms, safeGrp.value);
        }
      } else if (["echo", "sweep", "pleas", "scare", "ending"].includes(ms.phase)) {
        ms = mystery.proceed(ms);
      }
    }
    expect(mAsked.length).toBeGreaterThanOrEqual(6);
    assertNoBackToBack(mAsked, "MidnightGuest");

    let cs = caseFiles.begin(caseFiles.start({ players, crews: 2, file: lightsOut(2, "theft"), questions: pairedSet, plan, gates: 10, seed: 9 }));
    const cAsked: Question[] = [];
    for (let g = 0; g < 80 && cs.phase !== "podium" && cs.phase !== "report"; g++) {
      if (cs.phase === "lock" && cs.current) {
        cAsked.push(cs.current.q);
        cs = caseFiles.resolve(cs, { ok: true, tryNo: 1, by: "tap", together: false, teacher: true, skipped: false });
      } else if (cs.phase === "pick") {
        const av = caseFiles.available(cs);
        if (av.evidence.length) cs = caseFiles.open(cs, av.evidence[0].id);
        else if (av.questions.length) cs = caseFiles.ask(cs, av.questions[0].id);
        else break;
      } else if (cs.phase === "read") cs = caseFiles.pass(cs);
      else if (["scene", "lineup", "caught", "twist", "scare"].includes(cs.phase)) cs = caseFiles.proceed(cs);
      else break;
    }
    expect(cAsked.length).toBeGreaterThanOrEqual(6);
    assertNoBackToBack(cAsked, "CaseFiles");
  });
});
