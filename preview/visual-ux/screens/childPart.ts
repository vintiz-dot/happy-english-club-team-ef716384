// Each child's part of the lesson report (2 Jan 2027): the Report region with the cases a teacher meets, all made up.
//   child-part-review   a real line the app used, little heard, nothing heard, absent, and taps already saved
//                       (&blank=1: no draft yet and nothing tapped)
// The lesson, the class and the teacher are screens/teacher.ts's; nobody here is real.
import { params } from "../helpers";
import { C1LI_SCREENS } from "./c1li";
import type { ScreenDef } from "./types";

const lesson = C1LI_SCREENS["c1li-lesson"];
const BLANK = params.get("blank") === "1";
const none = { level: "none", by: "none", focus_by: "", used: [], maybe: [], recall: [], note: "Nothing of this child was heard clearly. Tap what you saw." };
const CASES: Record<string, unknown>[] = [
  { highlight: "Pip said: “A dolphin can swim fast.”", highlight_vi: "Pip nói: “A dolphin can swim fast.”", focus_next: "Say a full sentence with can't.", focus_next_vi: "Nói cả câu với can't.",
    evidence: { level: "rich", by: "model", focus_by: "model", used: [{ t: 912, quote: "A dolphin can swim fast.", how: "named", after: "What can a dolphin do?" }], maybe: [], recall: [{ t: 940, text: "Good, you said the whole sentence.", how: "teacher" }], note: "" } },
  { evidence: { level: "thin", by: "none", focus_by: "", used: [], maybe: [{ t: 1310, text: "the penguin no fly" }], recall: [{ t: -1, text: "I like whales because they are big.", how: "work" }], note: "Only a little of this child was heard." } },
  { attendance: "Absent", evidence: { ...none, level: "absent", note: "" } },
  { evidence: none },
  { evidence: none },
];

export const CHILD_PART_SCREENS: Record<string, ScreenDef> = {
  "child-part-review": {
    role: "teacher", path: lesson.path, name: "Cô Trần Thu Hà", query: { view: "report" },
    build: () => {
      const p = lesson.build();
      const t = { ...(p.tables ?? {}) };
      const draft = (t.lesson_report_drafts ?? [])[0];
      const kids: Record<string, unknown>[] = draft?.body?.students ?? [];
      const students = kids.map((s, i) => ({ ...s, highlight: "", highlight_vi: "", attendance: "Present", evidence: none, ...(BLANK ? {} : CASES[i] ?? {}) }));
      t.lesson_report_drafts = draft && !BLANK ? [{ ...draft, body: { ...draft.body, students } }] : [];
      t.lesson_child_taps = BLANK || !kids[3] ? [] : [
        { session_id: draft.session_id, student_id: kids[3].student_id, position: 1, chip: "read_aloud", target: "", tapped_by: null, tapped_at: draft.finished_at },
      ];
      return { ...p, tables: t, rpcs: { ...(p.rpcs ?? {}), set_lesson_child_taps: () => ({ ok: true }) } };
    },
  },
};
