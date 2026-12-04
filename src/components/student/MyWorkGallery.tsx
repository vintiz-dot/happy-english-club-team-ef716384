/**
 * MyWorkGallery — teacher-approved work belonging to the student, as a wall of paper cards.
 *
 * Shows approved `student_work` rows where the student is either the
 * individual owner OR a member of the team the work was attributed to.
 * Photos render from a signed URL (private bucket); link submissions render
 * as an "Open link" tile.
 *
 * Presentation by age band (brief G4-G6): early and young get 56 px targets and short words with the Vietnamese
 * beneath; a teenager reads it as a portfolio, newest first, grouped by month with the date up front.
 *
 * Project Aurelia (STU-LOOKING): every picture sits in a box of a fixed shape (no layout shift while it loads), opens
 * in the lightbox (keyboard, focus returns to the tile), the list loads as skeleton tiles, a failed read is an
 * ErrorState with Retry (it used to read as "nothing here yet") and an empty wall says why and what to do.
 * The queries and the share / withdraw writes are unchanged.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { useAuth } from "@/hooks/useAuth";
import { FileImage, MessageSquareHeart, Link2, Users, ExternalLink, Share2, Check, Clock } from "lucide-react";
import { EmptyState, Section, StatusBadge } from "@/components/aurelia";
import { safeHttpUrl } from "@/lib/safeUrl";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { PaperCard, PaperMedia } from "@/components/student/walls/PaperCard";
import { BiText } from "@/components/student/walls/BiText";
import { useWallBand } from "@/components/student/walls/useWallBand";
import { LkText } from "@/components/student/looking/LkText";
import { FadeImage, MediaBox, MediaGridSkeleton, TILE_BUTTON } from "@/components/student/looking/Media";
import { MediaLightbox, type LightboxItem } from "@/components/student/looking/Lightbox";
import { useCopy } from "@/lib/copy/useCopy";
import { wallsCopy, type WallsCopyKey } from "@/lib/copy/studentWalls";
import type { CopyEntry } from "@/lib/copy/student";
import { PageError } from "@/components/student/looking/PageError";

type Share = { id: string; source: string; source_id: string; status: "pending" | "approved" | "declined" };

/** Ask to put one piece of work in the class gallery; a teacher approves first. */
function ShareControl({ source, sourceId, share }: { source: "student_work" | "homework"; sourceId: string; share?: Share }) {
  const qc = useQueryClient();
  const { kid } = useWallBand();
  const { beneath } = useCopy();
  const done = () => qc.invalidateQueries({ queryKey: ["my-work"] });
  // C3 STU (R6 N4): the toasts say what happened and what to do in the school's words, the Vietnamese beneath for the
  // bands that read it; the server's own message goes to the console only.
  const say = (kind: "success" | "error", k: WallsCopyKey) => {
    const entry: CopyEntry = wallsCopy[k];
    if (kind === "success") toast.success(entry.en, beneath ? { description: entry.vi } : undefined);
    else toast.error(entry.en, beneath ? { description: entry.vi } : undefined);
  };
  const ask = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("request_work_share", { p_source: source, p_source_id: sourceId });
      if (error) throw error;
    },
    onSuccess: () => { say("success", "card.askSent"); done(); },
    onError: (e: unknown) => {
      console.error("Share not requested:", e);
      say("error", "card.shareFailed");
    },
  });
  const withdraw = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("withdraw_work_share", { p_share_id: share!.id });
      if (error) throw error;
    },
    onSuccess: done,
    onError: (e: unknown) => {
      console.error("Share not withdrawn:", e);
      say("error", "card.unshareFailed");
    },
  });
  const btn = cn("h-auto min-h-hec-target whitespace-normal text-left", kid && "px-4");

  if (share?.status === "approved") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-start gap-1 text-hec-caption text-hec-ink-soft"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={wallsCopy["card.shared"]} viClassName="text-hec-caption" /></span>
        <Button size="sm" variant="ghost" className={btn} disabled={withdraw.isPending} onClick={() => withdraw.mutate()}><BiText entry={wallsCopy["card.stopSharing"]} /></Button>
      </div>
    );
  }
  if (share?.status === "pending") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-start gap-1 text-hec-caption text-hec-ink-soft"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={wallsCopy["card.waiting"]} viClassName="text-hec-caption" /></span>
        <Button size="sm" variant="ghost" className={btn} disabled={withdraw.isPending} onClick={() => withdraw.mutate()}><BiText entry={wallsCopy["card.cancel"]} /></Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {share?.status === "declined" && <span className="text-hec-caption text-hec-ink-soft"><BiText entry={wallsCopy["card.declined"]} viClassName="text-hec-caption" /></span>}
      <Button size="sm" variant="outline" className={cn(btn, "ml-auto")} disabled={ask.isPending} onClick={() => ask.mutate()}>
        <Share2 className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={wallsCopy["card.share"]} />
      </Button>
    </div>
  );
}

/**
 * The workflow tag in the same casing as the other badges ("General", "Link", like "Homework"), never the stored
 * lower-case or an upper-case shout (R1-STUDENT-PAGES minor 14). Presentation only.
 */
const workflowWord = (value: string) => {
  const text = String(value).replace(/[_-]+/g, " ").trim().toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
};

/** The date of a card: small on the right for children, the lead line of a portfolio entry for a teenager. */
const dateOf = (iso: string) => dayjs(iso).format("D MMM YYYY");

/** One thing on the wall, in the order it is drawn (the lightbox follows the same order). */
interface WallEntry {
  key: string;
  at: string;
  kind: "work" | "homework";
  row: any;
  url: string | null;
  alt: string;
}

function WorkCard({ w, share, onOpen }: { w: any; share?: Share; onOpen?: () => void }) {
  const { teen } = useWallBand();
  const { en } = useCopy();
  const when = w.approved_at || w.created_at;
  const link = safeHttpUrl(w.external_url);
  return (
    <PaperCard className="flex h-full flex-col">
      <PaperMedia>
        {w.url ? (
          <button type="button" className={TILE_BUTTON} aria-haspopup="dialog" title={en("lk.openPicture")} onClick={onOpen}>
            <MediaBox><FadeImage src={w.url} alt={`My work, ${dateOf(when)}`} missing={en("lk.pictureMissing")} /></MediaBox>
          </button>
        ) : link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring"
          >
            <MediaBox className="flex flex-col items-center justify-center gap-2 hover:bg-hec-line">
              <Link2 className="h-9 w-9 text-hec-ink-soft" aria-hidden="true" />
              <span className="flex items-center gap-1 text-hec-small font-medium text-hec-brass">
                <BiText entry={wallsCopy["card.openLink"]} className="text-center" /> <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </span>
            </MediaBox>
          </a>
        ) : (
          <MediaBox className="flex items-center justify-center">
            <FileImage className="h-8 w-8 text-hec-ink-faint" aria-hidden="true" />
            <span className="sr-only">{en("lk.pictureMissing")}</span>
          </MediaBox>
        )}
      </PaperMedia>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {teen && <p className="text-hec-body font-medium tabular-nums text-hec-ink">{dateOf(when)}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {w.workflow ? <StatusBadge tone="neutral" icon={null}>{workflowWord(w.workflow)}</StatusBadge> : null}
            {w.is_teamwork && (
              <StatusBadge tone="neutral" icon={Users}><BiText entry={wallsCopy["card.team"]} viClassName="text-hec-caption" /></StatusBadge>
            )}
          </div>
          {!teen && <span className="shrink-0 text-hec-caption tabular-nums text-hec-ink-soft">{dateOf(when)}</span>}
        </div>
        {w.teacher_notes && (
          <p className="flex gap-1.5 break-words text-hec-small text-hec-ink-soft">
            <MessageSquareHeart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            <span className="min-w-0">{w.teacher_notes}</span>
          </p>
        )}
        {w.class_id !== null && (w.storage_path || w.external_url) && (
          <div className="mt-auto pt-1">
            <ShareControl source="student_work" sourceId={w.id} share={share} />
          </div>
        )}
      </div>
    </PaperCard>
  );
}

function HomeworkCard({ h, share, onOpen }: { h: any; share?: Share; onOpen?: () => void }) {
  const { teen } = useWallBand();
  const { en } = useCopy();
  const when = h.submitted_at || h.created_at;
  return (
    <PaperCard className="flex h-full flex-col">
      <PaperMedia>
        {h.url ? (
          <button type="button" className={TILE_BUTTON} aria-haspopup="dialog" title={en("lk.openPicture")} onClick={onOpen}>
            <MediaBox><FadeImage src={h.url} alt={h.homeworks?.title ?? "Homework"} missing={en("lk.pictureMissing")} /></MediaBox>
          </button>
        ) : (
          <MediaBox className="flex items-center justify-center">
            <FileImage className="h-8 w-8 text-hec-ink-faint" aria-hidden="true" />
            <span className="sr-only">{en("lk.pictureMissing")}</span>
          </MediaBox>
        )}
      </PaperMedia>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {teen && <p className="text-hec-body font-medium tabular-nums text-hec-ink">{dateOf(when)}</p>}
        <div className="flex items-center justify-between gap-2">
          <StatusBadge tone="neutral" icon={null}><BiText entry={wallsCopy["card.homework"]} viClassName="text-hec-caption" /></StatusBadge>
          {!teen && <span className="text-hec-caption tabular-nums text-hec-ink-soft">{dateOf(when)}</span>}
        </div>
        <p className="break-words text-hec-small text-hec-ink">{h.homeworks?.title ?? h.file_name}</p>
        <div className="mt-auto pt-1">
          <ShareControl source="homework" sourceId={h.id} share={share} />
        </div>
      </div>
    </PaperCard>
  );
}

export function MyWorkGallery() {
  const { user } = useAuth();
  const { teen } = useWallBand();
  const { en } = useCopy();
  const [open, setOpen] = useState<number | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["my-work", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      // STU-PAGES-R2 (ruling 3): every read stops on its error, so a failed read is the ErrorState with Retry and
      // never an empty wall. Same tables, filters and columns.
      const { data: student, error: studentError } = await supabase
        .from("students").select("id").eq("linked_user_id", user!.id).maybeSingle();
      if (studentError) throw studentError;
      if (!student) return { work: [], homework: [], shares: [] as Share[] };

      // Individual work (student_id) OR teamwork the student is a member of.
      const { data: work, error: workError } = await (supabase as any)
        .from("student_work")
        .select("id, class_id, storage_path, external_url, is_teamwork, member_student_ids, teacher_notes, workflow, ocr_text, approved_at, created_at")
        .eq("status", "approved")
        .or(`student_id.eq.${student.id},member_student_ids.cs.{${student.id}}`)
        .order("approved_at", { ascending: false })
        .limit(30);
      if (workError) throw workError;

      const { data: shareRows, error: sharesError } = await (supabase as any).from("work_shares").select("id, source, source_id, status");
      if (sharesError) throw sharesError;
      const { data: hw, error: hwError } = await (supabase as any)
        .from("homework_submissions")
        .select("id, storage_key, file_name, submitted_at, created_at, homeworks(title, class_id)")
        .eq("student_id", student.id)
        .not("storage_key", "is", null)
        .order("created_at", { ascending: false })
        .limit(30);
      if (hwError) throw hwError;
      const homework = await Promise.all(
        (hw || []).map(async (h: any) => ({
          ...h,
          url: /\.(jpe?g|png|webp|gif|heic)$/i.test(h.storage_key)
            ? await fileStore.signedUrl("homework", h.storage_key, 3600) : null,
        })),
      );

      const rows = work || [];
      const withUrls = await Promise.all(
        rows.map(async (w: any) => {
          if (!w.storage_path) return { ...w, url: null };
          const signed = { signedUrl: await fileStore.signedUrl("student-work", w.storage_path, 3600) };
          return { ...w, url: signed?.signedUrl ?? null };
        }),
      );
      return { work: withUrls, homework, shares: (shareRows || []) as Share[] };
    },
  });
  const shareOf = (source: string, id: string) => data?.shares.find((x) => x.source === source && x.source_id === id);

  // The order things are drawn in; the lightbox steps through the pictures in the same order.
  const entries: WallEntry[] = useMemo(() => {
    if (!data) return [];
    const list: WallEntry[] = [
      ...data.work.map((w: any): WallEntry => ({
        key: `w-${w.id}`, at: w.approved_at || w.created_at, kind: "work", row: w, url: w.url ?? null,
        alt: `My work, ${dateOf(w.approved_at || w.created_at)}`,
      })),
      ...data.homework.map((h: any): WallEntry => ({
        key: `h-${h.id}`, at: h.submitted_at || h.created_at, kind: "homework", row: h, url: h.url ?? null,
        alt: h.homeworks?.title ?? "Homework",
      })),
    ];
    // A portfolio for a teenager: newest first. Same items, same data; only the order and the grouping differ.
    return teen ? [...list].sort((a, b) => String(b.at).localeCompare(String(a.at))) : list;
  }, [data, teen]);
  const pictures: LightboxItem[] = useMemo(
    () => entries.filter((e) => !!e.url).map((e) => ({ id: e.key, src: e.url as string, alt: e.alt })),
    [entries],
  );
  const openEntry = (key: string) => {
    const at = pictures.findIndex((p) => p.id === key);
    if (at >= 0) setOpen(at);
  };
  const card = (e: WallEntry) =>
    e.kind === "work"
      ? <WorkCard w={e.row} share={shareOf("student_work", e.row.id)} onOpen={() => openEntry(e.key)} />
      : <HomeworkCard h={e.row} share={shareOf("homework", e.row.id)} onOpen={() => openEntry(e.key)} />;

  if (isLoading) return <MediaGridSkeleton label={en("lk.loading")} />;

  if (isError) {
    return (
      <PageError
        title={<LkText k="lk.myWork.errorTitle" />}
        body={<LkText k="lk.loadFailedBody" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (!entries.length) {
    return (
      <EmptyState
        kind="none"
        title={<LkText k="lk.emptyTitle" />}
        body={<LkText k="lk.myWork.emptyBody" />}
      />
    );
  }

  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
  const lightbox = (
    <MediaLightbox
      items={pictures}
      index={open}
      onIndexChange={setOpen}
      onClose={() => setOpen(null)}
      title={en("nav.myWork")}
      closeLabel={en("lk.close")}
      prevLabel={en("lk.prevPicture")}
      nextLabel={en("lk.nextPicture")}
      countLabel={(n, total) => en("lk.pictureOf", { n, total })}
    />
  );

  if (teen) {
    const months: { label: string; items: WallEntry[] }[] = [];
    for (const e of entries) {
      const label = dayjs(e.at).format("MMMM YYYY");
      const last = months[months.length - 1];
      if (last && last.label === label) last.items.push(e);
      else months.push({ label, items: [e] });
    }
    return (
      <div className="space-y-8">
        {months.map((m, i) => (
          <Section key={m.label} title={m.label} as="h2" size="md" divided={i > 0}>
            <div className={grid}>
              {m.items.map((e) => <div key={e.key} className="h-full">{card(e)}</div>)}
            </div>
          </Section>
        ))}
        {lightbox}
      </div>
    );
  }

  return (
    <>
      <div className={grid}>
        {entries.map((e) => <div key={e.key} className="h-full">{card(e)}</div>)}
      </div>
      {lightbox}
    </>
  );
}
