// Class highlights (1 Dec 2026): the teacher's page where clips upload in the background (src/pages/TeacherHighlights.tsx,
// src/lib/highlightUploads). Made-up people only. Registered in screens/index.ts (`...CLASS_HIGHLIGHT_SCREENS`); the page's
// route is mounted by main.tsx.
//
//   class-highlights   /teacher/highlights: the signed-in teacher (three classes, as the other teacher screens)
//                      &mine=none     nothing sent yet (default: three clips already sent, one waiting, one approved,
//                                     one not approved with its reason)
//   To add clips without a camera, press "Choose videos" and pick any video file, or from the console:
//     window.__hlAddClips(3)   makes three tiny made-up videos and adds them as the page's file picker would
//   &upload=fail-once | fail   (fakeFiles.ts) the first upload, or every upload, fails: the card's retry and its failure panel
//
// Every screen takes &state=error|empty|loading and &theme=dark; at phone width use the frame:
// /phone.html?w=390&h=844&q=screen%3Dclass-highlights
import { iso, param } from "../helpers";
import { TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";
import { ME } from "../fixtures";

const TEACHER = "Cô Trần Thu Hà";
const CLASS_1 = { id: "cls-t1", name: "Movers Sparks (Tue/Thu)" };
const CLASS_2 = { id: "cls-t2", name: "Flyers Comets" };

const sent = (id: string, cls: { id: string; name: string }, title: string | null, status: "pending" | "approved" | "rejected", daysAgo: number, reason: string | null = null) => ({
  id, class_id: cls.id, session_id: null, storage_path: `${cls.id}/${id}.mp4`, title, caption_vi: null, caption_en: null, student_ids: [],
  duration_seconds: 28 + daysAgo, status, reject_reason: reason, uploaded_by: ME.userId, approved_by: status === "approved" ? "admin-1" : null,
  approved_at: status === "approved" ? iso(-daysAgo + 1) : null, show_until: null, created_at: iso(-daysAgo), classes: { name: cls.name },
});

function build(): DbPart {
  const base = TEACHER_SCREENS["teacher-class"].build();
  const none = param("mine") === "none";
  return {
    ...base,
    tables: {
      ...base.tables,
      // the shell's own reads (header, account menu, bell): empty is right for this page
      families: [], profiles: [], notifications: [],
      class_highlights: none ? [] : [
        sent("hl-1", CLASS_1, "Show and tell", "pending", 0),
        sent("hl-2", CLASS_2, "Our weather song", "approved", 2),
        sent("hl-3", CLASS_1, null, "rejected", 4, "A child at the back was not in the lesson."),
      ],
    },
  };
}

export const CLASS_HIGHLIGHT_SCREENS: Record<string, ScreenDef> = {
  "class-highlights": { role: "teacher", path: "/teacher/highlights", name: TEACHER, build },
};

/**
 * Made-up videos for the preview: a few seconds of coloured frames, recorded from a canvas in the browser (no camera,
 * no real people). `window.__hlAddClips(n)` hands n of them to the page's own file picker, so the whole path runs: the
 * checks, the queue, the shrink where the browser can, the (fake) upload.
 */
async function madeUpVideo(n: number): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 640; canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(15);
  const type = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: type });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start();
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = performance.now() - t0;
      ctx.fillStyle = `hsl(${(n * 70 + t / 12) % 360} 55% 60%)`;
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#fff"; ctx.font = "48px sans-serif"; ctx.fillText(`Made-up clip ${n}`, 40, 190);
      if (t < 1500) requestAnimationFrame(tick); else resolve();
    };
    tick();
  });
  rec.stop();
  await done;
  const ext = type.includes("mp4") ? "mp4" : "webm";
  return new File(chunks, `IMG_${4100 + n}.${ext === "mp4" ? "MP4" : "webm"}`, { type: type.split(";")[0] });
}

if (typeof window !== "undefined") {
  (window as unknown as { __hlAddClips: (n?: number) => Promise<number> }).__hlAddClips = async (n = 3) => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]');
    if (!input) throw new Error("the page's file picker is not on screen (choose a class first)");
    const dt = new DataTransfer();
    for (let i = 1; i <= n; i++) dt.items.add(await madeUpVideo(i));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return dt.files.length;
  };
}
