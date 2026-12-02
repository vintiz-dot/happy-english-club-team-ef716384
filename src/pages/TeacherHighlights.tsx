import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Film, Loader2, Send, Trash2, Upload, X } from "lucide-react";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { files } from "@/lib/files";
import { useTeacherClasses } from "@/hooks/useLanguageSupport";
import { videoExt } from "@/lib/receptionMedia";
import { VideoRecorder } from "@/components/video-homework/VideoRecorder";
import { ClipCard } from "@/components/classHighlights/ClipCard";
import { Bi, BiLabel } from "@/components/classHighlights/Bi";
import { canRecordHere, type RecordedTake } from "@/lib/video/recorder";
import { HIGHLIGHT_BUCKET, highlightQueue, useHighlightUploads } from "@/lib/highlightUploads";
import { canSendNow } from "@/lib/highlightUploads/words";
import type { ClipSource } from "@/lib/highlightUploads/queue";
import { hlEn } from "@/lib/copy/classHighlights";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const BUCKET = HIGHLIGHT_BUCKET;
// What the browser will read to shrink (a 4K phone clip of 90 s is ~400 MB).
const MAX_SOURCE_BYTES = 1024 * 1024 * 1024;
const MAX_SECONDS = 90;

type Row = {
  id: string; class_id: string; storage_path: string; title: string | null; status: "pending" | "approved" | "rejected";
  reject_reason: string | null; duration_seconds: number | null; created_at: string; classes?: { name: string } | null;
};

/** A line the teacher is told about adding a clip: a key of the copy file and its numbers. */
type Notice = { id: number; key: string; vars?: Record<string, string | number> };

/** Read a video's length in the browser; null when the browser cannot tell (or takes too long to say). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    let settled = false;
    const done = (n: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(t);
      URL.revokeObjectURL(url);
      resolve(n);
    };
    const t = window.setTimeout(() => done(null), 5000);
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.round(v.duration) : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

const STATUS_KEY: Record<Row["status"], string> = { pending: "mine.pending", approved: "mine.approved", rejected: "mine.rejected" };

/**
 * Class highlights: a teacher or TA films short clips of children from a lesson; an admin approves each one
 * (Admin > Reception) before the reception TV may show it. The database decides who may add what
 * (class_highlights RLS).
 *
 * Clips do not wait for each other or for this page (1 Dec 2026): each one is handed to the background queue
 * (src/lib/highlightUploads), which makes it ready for the TV and uploads it while the teacher films the next one or
 * goes to another page. A clip is recorded for approval once it is up AND the teacher pressed Send. Flow and layout
 * were set with Project Aurelia: Add clips first (one compact row once there are clips, so Record stays at the top of
 * a phone), the new clips newest first, then My clips. Words are in src/lib/copy/classHighlights.ts.
 */
export default function TeacherHighlights() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: classes = [], isLoading: classesLoading, isError: classesFailed, refetch: reloadClasses } = useTeacherClasses();
  const items = useHighlightUploads();
  const fileRef = useRef<HTMLInputElement>(null);

  const [classId, setClassId] = useState("");
  const [sessionId, setSessionId] = useState("none");
  const [recording, setRecording] = useState(false);
  const [recorderKey, setRecorderKey] = useState(0); // a new recorder after every clip: the camera is ready for the next one
  const [checking, setChecking] = useState(0); // files being looked at before they are handed over
  const [notices, setNotices] = useState<Notice[]>([]);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const noticeId = useRef(0);

  const uid = user?.id;
  // The queue is normally started at sign-in (HighlightUploadsBoot); asking again here is harmless.
  useEffect(() => { if (uid) void highlightQueue.start(uid); }, [uid]);
  useEffect(() => highlightQueue.onSent(() => { void qc.invalidateQueries({ queryKey: ["my-highlights"] }); }), [qc]);

  // While a take is being FILMED (the 3-2-1 and the recording), shrinks of clips chosen from the device wait (they would
  // make the take stutter and heat the phone); uploads and clips from the in-app camera carry on. Released the moment the
  // recording stops, the camera closes or the page is left.
  const [filming, setFilming] = useState(false);
  useEffect(() => { if (!recording) setFilming(false); }, [recording]);
  useEffect(() => {
    highlightQueue.holdHeavyPrepare(filming);
    return () => highlightQueue.holdHeavyPrepare(false);
  }, [filming]);

  // The class last used is chosen again; a teacher with one class does not have to choose.
  const classKey = uid ? `hec-class-highlights:class:${uid}` : null;
  useEffect(() => {
    if (classId || classes.length === 0) return;
    let remembered: string | null = null;
    try { remembered = classKey ? localStorage.getItem(classKey) : null; } catch { /* private mode */ }
    const pick = classes.find((c) => c.id === remembered) ?? (classes.length === 1 ? classes[0] : null);
    if (pick) setClassId(pick.id);
  }, [classes, classId, classKey]);
  const chooseClass = (v: string) => {
    setClassId(v);
    setSessionId("none");
    try { if (classKey) localStorage.setItem(classKey, v); } catch { /* private mode */ }
  };

  const sessions = useQuery({
    queryKey: ["highlight-sessions", classId],
    enabled: !!classId,
    queryFn: async () => {
      const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
      const { data } = await supabase.from("sessions").select("id, date, start_time")
        .eq("class_id", classId).neq("status", "Canceled").gte("date", since).lte("date", new Date().toISOString().slice(0, 10))
        .order("date", { ascending: false }).limit(15);
      return data ?? [];
    },
  });

  const mine = useQuery({
    queryKey: ["my-highlights", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await supabase.from("class_highlights" as any)
        .select("id, class_id, storage_path, title, status, reject_reason, duration_seconds, created_at, classes(name)")
        .eq("uploaded_by", user!.id).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  /**
   * Check each video, then hand it to the queue. Returns at once for each: the shrinking and the upload happen in the
   * background. What cannot be added is said in lines under the buttons (never a toast), once for each clip.
   */
  async function addFiles(list: File[], source: ClipSource = "library") {
    if (list.length === 0) return;
    const said: Notice[] = [];
    const say = (key: string, vars?: Notice["vars"]) => said.push({ id: ++noticeId.current, key, vars });
    setNotices([]);
    if (!classId) { setNotices([{ id: ++noticeId.current, key: "add.needClass" }]); return; }
    setChecking((n) => n + list.length);
    try {
      for (const f of list) {
        try {
          const ext = videoExt(f);
          if (!ext) { say("add.badType", { name: f.name }); continue; }
          if (f.size > MAX_SOURCE_BYTES) { say("add.tooBig", { name: f.name }); continue; }
          const d = await readDuration(f);
          if (d != null && d > MAX_SECONDS) { say("add.tooLong", { name: f.name, n: d, max: MAX_SECONDS }); continue; }
          await highlightQueue.add({ file: f, name: f.name, ext, classId, sessionId: sessionId === "none" ? null : sessionId, durationSeconds: d, source });
        } catch {
          say("add.failed", { name: f.name });
        } finally {
          setChecking((n) => n - 1);
        }
      }
    } finally {
      if (said.length) setNotices(said);
    }
  }

  /** A take from the in-app camera is added like a chosen file; the recorder then starts over, ready for the next one. */
  async function addTake(t: RecordedTake) {
    const ext = t.videoMime === "video/mp4" ? "mp4" : t.videoMime === "video/quicktime" ? "mov" : "webm";
    const f = new File([t.video], `highlight-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`, { type: t.videoMime });
    setRecorderKey((k) => k + 1);
    await addFiles([f], "camera");
  }

  const remove = useMutation({
    mutationFn: async (r: Row) => {
      // The file first: the rule that lets a teacher delete it is "its clip is still pending", which the row proves.
      await files.remove(BUCKET, [r.storage_path]);
      const { error } = await supabase.from("class_highlights" as any).delete().eq("id", r.id);
      if (error) throw new Error(error.message);
    },
    onMutate: () => setDeleteFailed(false),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["my-highlights"] }); },
    onError: () => setDeleteFailed(true),
  });

  const className = (id: string) => classes.find((c) => c.id === id)?.name;
  const compact = items.length > 0;
  const newestFirst = [...items].reverse(); // the queue works oldest first; the teacher sees the newest on top
  const sendable = items.filter(canSendNow);
  const classLabel = className(classId) ?? hlEn("add.classPlaceholder");

  const classPicker = (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label><Bi k="add.class" /></Label>
        <Select value={classId} onValueChange={chooseClass}>
          <SelectTrigger className="min-h-hec-target"><SelectValue placeholder={hlEn("add.classPlaceholder")} /></SelectTrigger>
          <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        {classesLoading && <p className="text-hec-small text-hec-ink-soft"><Bi k="add.classesLoading" /></p>}
        {classesFailed && (
          <div className="text-hec-small text-hec-danger">
            <Bi k="add.classesFailed" viClassName="text-hec-danger" />{" "}
            <button type="button" className="min-h-hec-target underline" onClick={() => void reloadClasses()}><Bi k="card.tryAgain" viClassName="text-hec-danger" /></button>
          </div>
        )}
        {!classesLoading && !classesFailed && classes.length === 0 && <p className="text-hec-small text-hec-ink-soft"><Bi k="add.noClasses" /></p>}
      </div>
      <div className="space-y-1.5">
        <Label><Bi k="add.lesson" /></Label>
        <Select value={sessionId} onValueChange={setSessionId} disabled={!classId}>
          <SelectTrigger className="min-h-hec-target"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{hlEn("add.noLesson")}</SelectItem>
            {(sessions.data ?? []).map((s: any) => <SelectItem key={s.id} value={s.id}>{s.date}{s.start_time ? ` ${String(s.start_time).slice(0, 5)}` : ""}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );

  const addButtons = (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
      {canRecordHere() && !recording && (
        <Button type="button" className="h-auto min-h-hec-target w-full whitespace-normal px-3 py-2 text-center sm:w-auto" disabled={!classId} onClick={() => setRecording(true)}>
          <Camera className="mr-2 h-4 w-4 shrink-0" aria-hidden /><BiLabel k="add.record" />
        </Button>
      )}
      <Button type="button" variant="outline" className="h-auto min-h-hec-target w-full whitespace-normal px-3 py-2 text-center sm:w-auto" disabled={!classId} onClick={() => fileRef.current?.click()}>
        <Upload className="mr-2 h-4 w-4 shrink-0" aria-hidden /><BiLabel k="add.choose" />
      </Button>
      {checking > 0 && <span className="col-span-2 flex items-center gap-2 text-hec-small text-hec-ink-soft"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /><Bi k="add.adding" /></span>}
    </div>
  );

  return (
    <Layout title={hlEn("page.title")}>
      <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-hec-md border border-hec-line bg-hec-sunken">
            <Film className="h-6 w-6 text-hec-ink-soft" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-hec-h1 font-medium text-hec-ink">{hlEn("page.title")}</h1>
            <p className="text-hec-small text-hec-ink-soft"><Bi k="page.intro" /></p>
          </div>
        </div>

        <Card>
          {!compact && (
            <CardHeader>
              <CardTitle><Bi k="add.title" viClassName="font-normal" /></CardTitle>
              <CardDescription className="space-y-2">
                <span className="block"><Bi k="add.help" /></span>
                <span className="block"><Bi k="add.appOpen" /></span>
              </CardDescription>
            </CardHeader>
          )}
          <CardContent className={compact ? "space-y-3 pt-4" : "space-y-4"}>
            <input
              ref={fileRef} type="file" multiple accept="video/mp4,video/quicktime,video/webm,video/*" className="hidden"
              onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ""; void addFiles(list); }}
            />
            {compact ? (
              <>
                {addButtons}
                <details className="rounded-hec-md border border-hec-line px-3 py-2">
                  <summary className="min-h-hec-target cursor-pointer py-1 text-hec-small text-hec-ink"><Bi k="add.classLine" vars={{ name: classLabel }} /></summary>
                  <div className="mt-3">{classPicker}</div>
                </details>
              </>
            ) : (
              <>
                {classPicker}
                {addButtons}
                {!classId && <p className="text-hec-small text-hec-ink-soft"><Bi k="add.needClass" /></p>}
                <p className="text-hec-small text-hec-ink-soft"><Bi k="add.shrinkNote" /></p>
              </>
            )}

            {recording && (
              <div className="space-y-2">
                <VideoRecorder key={recorderKey} maxSeconds={MAX_SECONDS} onUse={(t) => void addTake(t)} onPhaseChange={(p) => setFilming(p === "countdown" || p === "recording")} />
                <Button type="button" variant="ghost" className="min-h-hec-target" onClick={() => setRecording(false)}><BiLabel k="add.closeCamera" /></Button>
              </div>
            )}

            {notices.length > 0 && (
              <div role="alert" className="space-y-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
                {notices.map((n) => <p key={n.id}><Bi k={n.key} vars={n.vars} /></p>)}
                <Button type="button" variant="ghost" size="sm" className="min-h-hec-target" onClick={() => setNotices([])}><X className="mr-1 h-4 w-4" aria-hidden /><BiLabel k="add.dismiss" /></Button>
              </div>
            )}
          </CardContent>
        </Card>

        {items.length > 0 && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <CardTitle><Bi k="clips.title" vars={{ n: items.length }} viClassName="font-normal" /></CardTitle>
                  <CardDescription className="mt-1.5"><Bi k="clips.help" /></CardDescription>
                </div>
                {sendable.length > 1 && (
                  <div className="space-y-1">
                    <Button className="min-h-hec-target" onClick={() => sendable.forEach((i) => highlightQueue.send(i.id))}>
                      <Send className="mr-2 h-4 w-4" aria-hidden /><BiLabel k="clips.sendAll" vars={{ n: sendable.length }} />
                    </Button>
                    <p className="max-w-[16rem] text-hec-caption text-hec-ink-soft">{hlEn("clips.sendAllWhy")}</p>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {newestFirst.map((i) => <ClipCard key={i.id} item={i} className={className(i.classId)} />)}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle><Bi k="mine.title" viClassName="font-normal" /></CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {deleteFailed && <p role="alert" className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink"><Bi k="mine.deleteFailed" /></p>}
            {mine.isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              : (mine.data ?? []).length === 0 ? <p className="text-hec-small text-hec-ink-soft"><Bi k="mine.none" /></p>
              : (mine.data ?? []).map((r) => (
                <div key={r.id} className="flex items-center gap-3 rounded-hec-md border border-hec-line px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-hec-body text-hec-ink">{r.title || hlEn("mine.untitled")}</div>
                    <div className="text-hec-small text-hec-ink-soft">
                      {r.classes?.name ?? ""} · {new Date(r.created_at).toLocaleDateString()}{r.duration_seconds ? ` · ${r.duration_seconds}s` : ""}
                      {r.status === "rejected" && r.reject_reason ? ` · ${r.reject_reason}` : ""}
                    </div>
                  </div>
                  <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>{hlEn(STATUS_KEY[r.status])}</Badge>
                  {r.status === "pending" && (
                    <Button size="icon" variant="ghost" className="min-h-hec-target min-w-hec-target" aria-label={hlEn("mine.delete")} disabled={remove.isPending}
                      onClick={() => { if (window.confirm(hlEn("mine.deleteConfirm"))) remove.mutate(r); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
