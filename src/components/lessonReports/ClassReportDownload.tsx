/**
 * ClassReportDownload - for the staff of a lesson (teacher, TA, admin):
 * one PDF per child of an approved lesson report, exactly the family's view
 * (the class part plus that child's own part), downloaded together as one zip.
 * One child downloads as a bare PDF.
 *
 * Reads as the caller: lesson_reports / lesson_report_students under their
 * staff RLS, pictures through lesson-report-file, which asks the database as
 * the caller. staff_part is never read. Each child is fault-isolated: one
 * picture or one PDF failing never drops the others, and the toast says who.
 *
 * Rendering: HEC Docs first (the `class-report` template, the school's own
 * PDF design, real text), with pictures shrunk and inlined because the printer
 * has no network and takes at most 2 MB. Any failure there (offline, the free
 * allowance used up) falls back to the browser rasteriser below, per child.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import JSZip from "jszip";
import { Download, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { serverDetail } from "@/lib/lessonWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { attendanceLabel, hasLearned, metChip, type Bilingual, type LessonReportView } from "@/lib/lessonReportView";
import { childReports, classReportDocData, reportFileNames, zipName, type ChildReport, type LessonMeta } from "@/lib/lessonReportBatch";
import { tryMakeDocument } from "@/lib/hecDocs";
import { A4_CONTENT_WIDTH_PX, downloadBlob, nodeToPdfBlob } from "@/lib/reportPdf";

const db = supabase as any;

async function fileBlob(kind: "photo" | "work", id: string, studentId: string | null): Promise<Blob | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${getSupabaseBaseUrl()}/functions/v1/lesson-report-file`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: JSON.stringify(studentId ? { kind, id, student_id: studentId } : { kind, id }),
    });
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}

/** A picture as a JPEG data: URI no longer than `edge` px on its long side. */
async function jpegDataUrl(blob: Blob, edge: number, quality: number): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, edge / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * k));
    canvas.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}

/** Picture sizes, largest first: a report whose data is over the budget is remade with the next. */
const PICTURE_SIZES = [{ edge: 900, q: 0.72 }, { edge: 560, q: 0.6 }, { edge: 360, q: 0.55 }] as const;
/** The printer takes at most 2 MB of HTML; leave room for the page itself. */
const DOC_BUDGET = 1_600_000;

/** Everything the batch needs, read as the caller. Null when the lesson has no approved report. */
async function loadBatch(sessionId: string): Promise<{ lesson: LessonMeta; reports: ChildReport[] } | null> {
  const [{ data: report, error }, { data: s, error: sErr }] = await Promise.all([
    db.from("lesson_reports").select("id, session_id, class_part, photo_ids, review_homework_id").eq("session_id", sessionId).maybeSingle(),
    db.from("sessions").select("date, start_time, classes(name)").eq("id", sessionId).maybeSingle(),
  ]);
  if (error) throw error;
  if (sErr) throw sErr;
  if (!report) return null;
  const { data: parts, error: pErr } = await db.from("lesson_report_students").select("student_id, part").eq("report_id", report.id);
  if (pErr) throw pErr;
  const ids = (parts ?? []).map((p: any) => p.student_id);
  const names: Record<string, string> = {};
  if (ids.length) {
    const { data: st } = await db.from("students").select("id, full_name").in("id", ids);
    for (const x of st ?? []) names[x.id] = x.full_name ?? "";
  }
  const lesson: LessonMeta = { date: String(s?.date ?? "").slice(0, 10), start_time: s?.start_time ?? null, class_name: s?.classes?.name ?? "" };
  return { lesson, reports: childReports(report, parts ?? [], names, lesson) };
}

// ------------------------------------------------------------------ the printed page

function Bi({ text, big }: { text: Bilingual | null; big?: boolean }) {
  if (!text) return null;
  return (
    <div>
      <div style={{ fontSize: big ? 15 : 13, color: "#1f2328" }}>{text.en}</div>
      {text.vi && <div lang="vi" style={{ fontSize: 12, color: "#5b616b" }}>{text.vi}</div>}
    </div>
  );
}

function Heading({ en, vi }: { en: string; vi: string }) {
  return (
    <div style={{ marginTop: 18, marginBottom: 6, borderBottom: "1px solid #e3ddd0", paddingBottom: 3 }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#7a5a1e" }}>{en}</span>
      <span lang="vi" style={{ fontSize: 12, color: "#8a8f98" }}> · {vi}</span>
    </div>
  );
}

const box = { border: "1px solid #e3ddd0", borderRadius: 6, padding: "6px 10px", marginBottom: 6 } as const;

function List({ items }: { items: Bilingual[] }) {
  return <ul style={{ margin: 0, paddingLeft: 18 }}>{items.map((t, i) => <li key={i} style={{ marginBottom: 4 }}><Bi text={t} /></li>)}</ul>;
}

export function LessonReportPrint({ name, v, pictures }: { name: string; v: LessonReportView; pictures: Record<string, string | null> }) {
  const c = v.child;
  const img = (id: string, h: number): ReactNode => pictures[id]
    ? <img src={pictures[id]!} alt="" style={{ width: "100%", height: h, objectFit: "cover", borderRadius: 6, border: "1px solid #e3ddd0" }} />
    : null;
  const photos = v.photos.filter((p) => pictures[p.id]);
  const works = (c?.workIds ?? []).filter((id) => pictures[id]);
  return (
    <div style={{ width: A4_CONTENT_WIDTH_PX, padding: 32, background: "#fff", fontFamily: "Inter, Arial, sans-serif", color: "#1f2328", lineHeight: 1.4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "2px solid #7a5a1e", paddingBottom: 10 }}>
        <img src="/images/hec_logo.png" alt="" style={{ height: 40 }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: "#5b616b" }}>Happy English Club · Class report · <span lang="vi">Báo cáo buổi học</span></div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{name}</div>
          <div style={{ fontSize: 12, color: "#5b616b" }}>{v.className} · {v.date}{v.startTime ? ` · ${v.startTime}` : ""}</div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{v.title.en}</div>
        {v.title.vi && <div lang="vi" style={{ fontSize: 13, color: "#5b616b" }}>{v.title.vi}</div>}
        {v.summary && <div style={{ marginTop: 6 }}><Bi text={v.summary} /></div>}
      </div>

      {c && (
        <div style={{ marginTop: 16, border: "1px solid #d9c49a", background: "#faf6ee", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#7a5a1e" }}>
            Your child today <span lang="vi" style={{ fontWeight: 400, textTransform: "none", color: "#8a8f98" }}>· Con hôm nay</span>
          </div>
          <div style={{ fontSize: 12, color: "#5b616b", margin: "4px 0 6px" }}>
            {c.attendance && <>{attendanceLabel(c.attendance).en} · <span lang="vi">{attendanceLabel(c.attendance).vi}</span></>}
            {c.points !== null && c.points !== 0 && <>{c.attendance ? "   ·   " : ""}{c.points > 0 ? `+${c.points}` : c.points} points</>}
          </div>
          {c.highlight && <Bi text={c.highlight} big />}
          {c.progress && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 11, color: "#7a5a1e", fontWeight: 600 }}>Moving forward · <span lang="vi">Tiến bộ</span></div>
              <Bi text={c.progress} />
            </div>
          )}
          {works.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 8 }}>
              {works.map((id) => <div key={id}>{img(id, 120)}</div>)}
            </div>
          )}
          {c.teacherComment && (
            <div style={{ ...box, background: "#fff", marginTop: 8 }}>
              <div style={{ fontSize: 11, color: "#7a5a1e", fontWeight: 600 }}>From the teacher · <span lang="vi">Lời cô/thầy</span></div>
              <Bi text={c.teacherComment} />
            </div>
          )}
          {c.focusNext && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 11, color: "#7a5a1e", fontWeight: 600 }}>Next focus · <span lang="vi">Cần chú ý</span></div>
              <Bi text={c.focusNext} />
            </div>
          )}
          {c.home && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 11, color: "#7a5a1e", fontWeight: 600 }}>At home · <span lang="vi">Ở nhà</span></div>
              <Bi text={c.home} />
            </div>
          )}
        </div>
      )}

      {v.objectives.length > 0 && (
        <>
          <Heading en="Today's goals" vi="Mục tiêu hôm nay" />
          {v.objectives.map((o, i) => (
            <div key={i} style={{ ...box, display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}><Bi text={o.text} /></div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#7a5a1e", whiteSpace: "nowrap" }}>{metChip(o.met).label.en}</div>
            </div>
          ))}
        </>
      )}

      {hasLearned(v) && (
        <>
          <Heading en="What we learned" vi="Chúng con đã học" />
          {v.taught.map((t, i) => <div key={i} style={{ marginBottom: 4 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{t.topic}</div><Bi text={t.detail} /></div>)}
          {v.words.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "6px 0" }}>
              {v.words.map((w, i) => (
                <div key={i} style={{ border: "1px solid #e3ddd0", background: "#f6f4ef", borderRadius: 6, padding: "3px 8px" }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{w.en}</div>
                  {w.vi && <div lang="vi" style={{ fontSize: 11, color: "#5b616b" }}>{w.vi}</div>}
                </div>
              ))}
            </div>
          )}
          {v.structures.map((s, i) => (
            <div key={i} style={box}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{s.pattern}</div>
              {s.example && <div style={{ fontSize: 12, fontStyle: "italic", color: "#5b616b" }}>“{s.example}”</div>}
            </div>
          ))}
          {v.activities.map((a, i) => <div key={i} style={{ marginBottom: 4 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{a.name}</div><Bi text={a.description} /></div>)}
        </>
      )}

      {photos.length > 0 && (
        <>
          <Heading en="Photos from class" vi="Hình ảnh buổi học" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {photos.map((p) => <div key={p.id}>{img(p.id, 150)}{p.caption && <div style={{ marginTop: 2 }}><Bi text={p.caption} /></div>}</div>)}
          </div>
        </>
      )}

      {v.classFocus.length > 0 && <><Heading en="What the class is working on" vi="Cả lớp đang luyện" /><List items={v.classFocus} /></>}
      {v.tips.length > 0 && <><Heading en="Tips for home" vi="Gợi ý ở nhà" /><List items={v.tips} /></>}
      {v.askYourChild.length > 0 && <><Heading en="Ask your child" vi="Hỏi con" /><List items={v.askYourChild} /></>}
      {(v.homework.length > 0 || v.reviewHomeworkId) && (
        <>
          <Heading en="Homework" vi="Bài tập về nhà" />
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {v.homework.map((h, i) => <li key={i}>{h.title}{h.dueDate ? ` · due ${h.dueDate}` : ""}</li>)}
            {v.reviewHomeworkId && <li>Review quiz in the app · <span lang="vi">Bài ôn tập trong ứng dụng</span></li>}
          </ul>
        </>
      )}
      {v.nextLesson && <><Heading en="Next lesson" vi="Buổi học tới" /><Bi text={v.nextLesson} /></>}
    </div>
  );
}

// ------------------------------------------------------------------ the batch

export type BatchProgress = { done: number; total: number; current: string };

/**
 * Builds and downloads every child's report for one lesson. Returns how many
 * files went out and who failed. Throws only when nothing could be read.
 */
export async function downloadClassReports(
  sessionId: string,
  stage: HTMLElement,
  onProgress?: (p: BatchProgress) => void,
): Promise<{ files: number; failed: string[] }> {
  const batch = await loadBatch(sessionId);
  if (!batch) throw new Error("This lesson has no approved report yet");
  const { lesson, reports } = batch;
  if (!reports.length) throw new Error("The approved report has no child parts");

  // Class photos are the same for every child: fetch each once.
  const blobs: Record<string, Blob | null> = {};
  const photoIds = [...new Set(reports.flatMap((r) => r.view.photos.map((p) => p.id)))];
  await Promise.all(photoIds.map(async (id) => { blobs[id] = await fileBlob("photo", id, null); }));
  const sized = new Map<string, Promise<string | null>>();
  const picture = (id: string, size: number) => {
    const key = `${id}@${size}`;
    if (!sized.has(key)) {
      const b = blobs[id];
      const { edge, q } = PICTURE_SIZES[size];
      sized.set(key, b ? jpegDataUrl(b, edge, q) : Promise.resolve(null));
    }
    return sized.get(key)!;
  };
  const picturesFor = async (ids: string[], size: number) => {
    const out: Record<string, string | null> = {};
    await Promise.all(ids.map(async (id) => { out[id] = await picture(id, size); }));
    return out;
  };

  const names = reportFileNames(reports, lesson);
  const files: { name: string; blob: Blob }[] = [];
  const failed: string[] = [];
  for (let i = 0; i < reports.length; i++) {
    const r = reports[i];
    onProgress?.({ done: i, total: reports.length, current: r.name });
    const workIds = r.view.child?.workIds ?? [];
    await Promise.all(workIds.filter((id) => !(id in blobs)).map(async (id) => { blobs[id] = await fileBlob("work", id, r.studentId); }));
    const ids = [...r.view.photos.map((p) => p.id), ...workIds];

    // HEC Docs: the school's own PDF design. Smaller pictures until the data fits.
    let made: Blob | null = null;
    let own: Record<string, string | null> = {};
    for (let size = 0; size < PICTURE_SIZES.length && !made; size++) {
      own = await picturesFor(ids, size);
      const data = classReportDocData(r, own);
      if (JSON.stringify(data).length > DOC_BUDGET && size < PICTURE_SIZES.length - 1) continue;
      made = (await tryMakeDocument("class-report", data, { bulk: reports.length > 1 }))?.blob ?? null;
      break;
    }
    if (made) { files.push({ name: names[i], blob: made }); continue; }

    // Fallback: the browser rasteriser.
    const host = document.createElement("div");
    stage.appendChild(host);
    const root = createRoot(host);
    try {
      flushSync(() => root.render(<LessonReportPrint name={r.name} v={r.view} pictures={own} />));
      await new Promise((res) => setTimeout(res, 120));
      await (document as any).fonts?.ready?.catch?.(() => {});
      files.push({ name: names[i], blob: await nodeToPdfBlob(host) });
    } catch {
      failed.push(r.name);
    } finally {
      root.unmount();
      host.remove();
    }
  }
  onProgress?.({ done: reports.length, total: reports.length, current: "" });

  if (files.length === 1) downloadBlob(files[0].blob, files[0].name);
  else if (files.length > 1) {
    const zip = new JSZip();
    for (const f of files) zip.file(f.name, f.blob);
    downloadBlob(await zip.generateAsync({ type: "blob" }), zipName(lesson));
  }
  return { files: files.length, failed };
}

/** Off-screen stage: html2canvas cannot measure a display:none subtree. */
export function ReportStage({ stageRef }: { stageRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div ref={stageRef} aria-hidden
      style={{ position: "fixed", left: -10000, top: 0, width: A4_CONTENT_WIDTH_PX, pointerEvents: "none" }} />
  );
}

/**
 * The download's busy words, ONE wording for the editor's header and every list row (Aurelia C4, R7 Minor 10): "Building
 * 3 of 12…" while the PDFs are made, "Preparing the reports…" before the count is known. Never a bare "3/12".
 */
export function downloadBusyLabel(progress: BatchProgress | null): string {
  if (progress?.total) {
    const n = Math.min(progress.total, progress.done + (progress.done < progress.total ? 1 : 0));
    return `Building ${n} of ${progress.total}…`;
  }
  return "Preparing the reports…";
}

/** What a failed download says on the page: the house's words, and the server's own message for "Details". */
export interface DownloadFailure { detail: string | null }

/** The run, with its toasts, for a button or an automatic start after approval. */
export function useClassReportDownload() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [failure, setFailure] = useState<DownloadFailure | null>(null);
  const run = async (sessionId: string) => {
    if (progress || !stageRef.current) return;
    setProgress({ done: 0, total: 0, current: "" });
    setFailure(null);
    try {
      const { files, failed } = await downloadClassReports(sessionId, stageRef.current, setProgress);
      if (!files) toast.error("No report could be made", { description: failed.join(", ") });
      else toast.success(`Downloaded ${files} child report${files === 1 ? "" : "s"}`,
        failed.length ? { description: `Not included: ${failed.join(", ")}` } : undefined);
    } catch (e: unknown) {
      // The house's words in the toast; the server's own message waits behind "Details" where the button is (C4, R7
      // Minor 10: it used to be toasted raw).
      toast.error("The reports could not be downloaded", { description: "Nothing was changed. Try again; if it keeps failing, tell the office." });
      setFailure({ detail: serverDetail(e) });
    } finally {
      setProgress(null);
    }
  };
  return { stageRef, progress, run, busy: progress !== null, failure };
}

/** A failed download, said beside its button: the house's words, the server's own behind "Details". */
export function DownloadFailed({ failure, className }: { failure: DownloadFailure | null; className?: string }) {
  if (!failure) return null;
  return (
    <div role="alert" className={`space-y-0.5 text-hec-small ${className ?? ""}`}>
      <p className="text-hec-danger">The reports were not downloaded. Nothing was changed; try again.</p>
      <ServerDetails detail={failure.detail} />
    </div>
  );
}

export default function ClassReportDownloadButton({ sessionId, size = "default", label = "Download all children's reports", context }: {
  sessionId: string; size?: "default" | "sm"; label?: string;
  /** Which lesson, for the spoken name where the button repeats down a list ("Download reports, Kindy, 30 Nov 2026"). */
  context?: string;
}) {
  const d = useClassReportDownload();
  // No spinner (C4, R7 Minor 10): a still hourglass and the editor's own words, "Building 3 of 12…".
  return (
    <>
      <Button type="button" variant="outline" size={size} disabled={d.busy} aria-busy={d.busy || undefined}
        aria-label={!d.busy && context ? `${label}, ${context}` : undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); void d.run(sessionId); }}>
        {d.busy ? <Hourglass aria-hidden="true" className="h-4 w-4 mr-2" /> : <Download aria-hidden="true" className="h-4 w-4 mr-2" />}
        {d.busy ? downloadBusyLabel(d.progress) : label}
      </Button>
      <DownloadFailed failure={d.failure} className="basis-full" />
      <ReportStage stageRef={d.stageRef} />
    </>
  );
}
