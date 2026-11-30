// C1 STU-PAGES preview screens (register in screens/index or main.tsx as the lead wires the others).
//   student-lesson-checked   the lesson page when a teacher edited the notes: titled "Notes your teacher checked"
import { STUDENT_ID } from "../fixtures";
import type { ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";

export const C1_STU_PAGES_SCREENS: Record<string, ScreenDef> = {
  "student-lesson-checked": {
    role: "student",
    path: "/student/lessons/les-1",
    name: CHILD,
    build: () => ({
      tables: {
        transcript_speaker_metrics: [
          {
            id: "tsm-1",
            transcript_id: "tr-1",
            student_id: STUDENT_ID,
            utterance_count: 14,
            questions_asked: 3,
            participation_share: 0.22,
            edited_by_teacher: true,
            contribution: "You answered in full sentences today.",
            teacher_feedback: "Try to say the ending sounds clearly.",
            recommendation: "Ask one question in pairs next lesson.",
          },
        ],
      },
    }),
  },
};
