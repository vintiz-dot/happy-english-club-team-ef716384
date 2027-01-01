"""Naming by mic first, JUDGED against the hand-checked test set (owner, 11 Dec 2026, the outside review of the voice
work: 300 hand-checked turns, two people, 99 % of the names right and none wrong, before anything names a child by
itself). Prints numbers only: no name, no child id, no moment of a lesson.

  PY scripts/lesson-monitor/gold_score.py --decisions /var/lib/hec-monitor/gold/decisions.jsonl [--model shown]

What it compares:
  the rule    micfirst.decisions, one row per clip outside the children's own turns, kept in a file ON THE LESSON
              SERVER by micfirst_probe.py --decisions-file (that file names children; this script reads it there and
              copies nothing out). A rule change needs a new probe run: the rows are the rule's answers, not audio.
  the truth   the FINAL turns of the test set (voice_gold_export, admins only): a turn two people answered the same
              way without seeing each other, or that a third person decided.

A hand-checked turn is a clip's when both are at the same mic of the same lesson and the clip covers half of the turn
or more; of several such clips the one that covers most. Each turn is then ONE of:
  no_decision      no clip of the rule covers it (inside a child's own turn, or the rule never saw speech there)
  unnamed          the rule gave no name: never wrong, only less reach
  right            named, and both people heard that child
  wrong            named, and it is another child, the teacher, not speech, or a child without voice consent
  several_other    named, the people heard several at once and did NOT tick that child: counted as a wrong name
  several_among    named, several at once, and that child is one of those ticked: not right and not wrong, shown apart
  unjudged         named, and the people could not tell whose voice it is: left out, counted

Before anything names a child by itself: tuning lessons left out (--exclude-rec) and "held_out" passing, 4 lessons in 5.

The bar (settings below): no wrong name at all, 99 % of the judged names right, and at least 300 final turns.
precision = right / (right + wrong + several_other). precision_low_pct beside it is the lowest true precision those
names still allow (95 % certain): shown, not part of the bar.

The lesson service must be stopped while this runs if it signs in as the job account (a refresh token works once),
exactly as for micfirst_probe.py.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

BAR = {"precision_pct": 99.0, "wrong_names": 0, "final_turns": 300}
# Held-out lessons (owner's decision list, 31 Dec 2026): lessons never used to tune the rule (the others go in
# --exclude-rec). One passes with no wrong name, 99 % right and at least this many judged names, so a lesson where the
# rule said almost nothing does not count as a pass. Of at least 5 such lessons, 4 in 5 must pass.
HELD_OUT = {"lessons": 5, "share": 0.8, "judged_names": 10}
WRONG_KINDS = ("teacher", "not_speech", "no_consent_child")
OUTCOMES = ("no_decision", "unnamed", "right", "wrong", "several_other", "several_among", "unjudged")


def read_decisions(path: Path) -> list[dict]:
    """The decisions file's rows; a line cut short by a stopped run is skipped."""
    rows = []
    for ln in Path(path).read_text().splitlines():
        try:
            r = json.loads(ln)
        except ValueError:
            continue
        if isinstance(r, dict) and r.get("rec") and r.get("mic") and r.get("a") is not None and r.get("e") is not None:
            rows.append(r)
    return rows


def for_model(rows: list[dict], model: str) -> list[dict]:
    """One voice model's rows (a clip has one row per model), and the rows of a lesson with no voice at all."""
    return [r for r in rows if r.get("model") in (model, None)]


def _overlap(a0: float, a1: float, b0: float, b1: float) -> float:
    return max(0.0, min(a1, b1) - max(a0, b0))


def match(turn: dict, rows_at: list[dict]) -> dict | None:
    """The rule's clip for a hand-checked turn: same lesson and mic (rows_at), covering half of the turn or more;
    the one covering most, the earliest on a tie."""
    ta, te = float(turn["a"]), float(turn["e"])
    need = (te - ta) / 2.0
    best, best_o = None, 0.0
    for r in sorted(rows_at, key=lambda r: float(r["a"])):
        o = _overlap(ta, te, float(r["a"]), float(r["e"]))
        if o + 1e-9 >= need and (best is None or o > best_o + 1e-9):
            best, best_o = r, o
    return best


def outcome(turn: dict, row: dict | None) -> str:
    if row is None:
        return "no_decision"
    if not row.get("named"):
        return "unnamed"
    who = row.get("who")
    kind = turn.get("kind")
    if kind == "child":
        return "right" if who is not None and str(who) == str(turn.get("who")) else "wrong"
    if kind == "several":
        return "several_among" if who is not None and str(who) in {str(x) for x in (turn.get("among") or [])} else "several_other"
    if kind in WRONG_KINDS:
        return "wrong"
    return "unjudged"


def _tally() -> dict:
    return {k: 0 for k in OUTCOMES}


def precision_low_pct(right: int, judged: int) -> float | None:
    """What the names prove, not what they show: the true share right is at least this with 95 % certainty (scipy's
    exact binomial, one-sided). 133 right of 133 proves 97.8 %; 99 % needs 299 judged names with none wrong."""
    if judged <= 0:
        return None
    from scipy.stats import binomtest
    return round(100.0 * float(binomtest(right, judged, alternative="greater").proportion_ci(0.95, method="exact").low), 1)


def _rates(t: dict) -> dict:
    wrong = t["wrong"] + t["several_other"]
    judged = t["right"] + wrong
    named = judged + t["several_among"] + t["unjudged"]
    return dict(t, turns=sum(t[k] for k in OUTCOMES), named=named, wrong_names=wrong,
                precision_pct=None if judged == 0 else round(100.0 * t["right"] / judged, 1),
                precision_low_pct=precision_low_pct(t["right"], judged))


def held_out(lessons: dict[str, dict], bar: dict = BAR) -> dict:
    """How many of the lessons (each one's _rates, tuning lessons already left out) pass on their own."""
    def ok(r: dict) -> bool:
        judged = r["right"] + r["wrong"] + r["several_other"]
        return judged >= HELD_OUT["judged_names"] and r["wrong_names"] <= bar["wrong_names"] and r["precision_pct"] >= bar["precision_pct"]
    passed = sum(ok(r) for r in lessons.values())
    return {"lessons": len(lessons), "passed": passed,
            "passes": len(lessons) >= HELD_OUT["lessons"] and passed >= HELD_OUT["share"] * len(lessons)}


def score(decisions: list[dict], gold: list[dict], model: str = "shown", bar: dict = BAR,
          exclude_recs: set[str] | None = None) -> dict:
    """Numbers only. decisions: the file's rows (all models); gold: voice_gold_export's rows.
    exclude_recs: optional set of recording ids used to tune thresholds, excluded so evaluation runs strictly on
    held-out new lessons."""
    excluded = {str(x).strip() for x in (exclude_recs or set()) if str(x).strip()}
    if excluded:
        decisions = [r for r in decisions if str(r.get("rec")) not in excluded]
        gold = [t for t in gold if str(t.get("rec")) not in excluded]
    rows = for_model(decisions, model)
    at: dict[tuple, list[dict]] = {}
    for r in rows:
        at.setdefault((str(r["rec"]), r["mic"]), []).append(r)
    total = _tally()
    by: dict[str, dict[str, dict]] = {"stratum": {}, "band": {}, "rule": {}, "kind": {}, "lesson": {}}
    per_lesson: dict[str, dict] = {}   # by the whole recording id; never printed
    child_turns = child_right = 0
    for t in gold:
        row = match(t, at.get((str(t["rec"]), t["mic"]), []))
        o = outcome(t, row)
        total[o] += 1
        per_lesson.setdefault(str(t["rec"]), _tally())[o] += 1
        keys = {"stratum": t.get("stratum") or "other", "kind": t.get("kind") or "?", "lesson": str(t["rec"])[:8],
                "band": (row or {}).get("band") or "none", "rule": (row or {}).get("rule") or ("none" if row is None else "no_rule")}
        for dim, key in keys.items():
            by[dim].setdefault(str(key), _tally())[o] += 1
        if t.get("kind") == "child":
            child_turns += 1
            child_right += o == "right"
    out = _rates(total)
    out["model"] = model
    out["lessons_with_decisions"] = len({rec for rec, _ in at})
    out["clips"] = len(rows)
    out["final_turns"] = len(gold)
    out["child_turns"] = child_turns
    out["reach_pct"] = None if child_turns == 0 else round(100.0 * child_right / child_turns, 1)
    out["by"] = {dim: {k: _rates(v) for k, v in sorted(d.items())} for dim, d in by.items()}
    out["bar"] = dict(bar)
    missing = []
    if out["wrong_names"] > bar["wrong_names"]:
        missing.append("wrong_names")
    if out["precision_pct"] is None or out["precision_pct"] < bar["precision_pct"]:
        missing.append("precision")
    if out["final_turns"] < bar["final_turns"]:
        missing.append("final_turns")
    if excluded:
        out["excluded_recordings"] = len(excluded)
        out["held_out"] = held_out({k: _rates(v) for k, v in per_lesson.items()}, bar)
        if not out["held_out"]["passes"]:
            missing.append("held_out_lessons")
    out["passes"] = not missing
    out["missing"] = missing
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--decisions", type=Path, required=True, help="the decisions file made by micfirst_probe.py --decisions-file (on this server)")
    ap.add_argument("--model", default="shown", choices=("shown", "second"), help="which voice model's rows to judge")
    ap.add_argument("--exclude-rec", action="append", default=[], help="recording id to exclude (e.g. a tuning lesson); may be repeated")
    ap.add_argument("--exclude-recs-file", type=Path, default=None, help="file of recording ids (one per line) to exclude as tuning lessons")
    a = ap.parse_args(argv)
    import pilot_common as pc
    pc.check_root()
    import supa
    excluded = {r.strip() for r in a.exclude_rec if r and r.strip()}
    if a.exclude_recs_file is not None and a.exclude_recs_file.exists():
        excluded |= {ln.strip() for ln in a.exclude_recs_file.read_text(encoding="utf-8").splitlines()
                     if ln.strip() and not ln.strip().startswith("#")}
    decisions = read_decisions(a.decisions)
    api = supa.open_api(False)
    gold = api.rpc("voice_gold_export") or []
    out = score(decisions, gold, a.model, exclude_recs=excluded or None)
    print("GOLD_JSON " + json.dumps(out, separators=(",", ":")), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
