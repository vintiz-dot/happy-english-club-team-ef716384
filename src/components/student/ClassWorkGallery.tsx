/**
 * ClassWorkGallery - what children shared with their class, after a teacher
 * approved it. For a child and for their family (the selected child).
 *
 * class_work_gallery returns names and a title, never a path: a classmate's
 * file arrives only through the work-gallery-file function, which asks the
 * database (as this person) before it reads anything.
 *
 * Project Aurelia (STU-LOOKING): fixed-shape picture boxes (no layout shift), the lightbox on a click (keyboard, focus
 * returns to the tile), skeleton tiles while loading, an ErrorState with Retry when the read fails (it used to be a
 * one-line note) and an EmptyState that says why it is empty. A classmate's name is shown in full, never truncated.
 * Classmates appear as a name and their shared piece only: no scores, no notes (AGENTS.md, "Who may see and write what").
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileText, Link2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { safeHttpUrl } from "@/lib/safeUrl";
import { EmptyState, ErrorState, Section } from "@/components/aurelia";
import { AvatarGroup, Tilt3D } from "@/components/fx";
import { PaperCard, PaperMedia } from "@/components/student/walls/PaperCard";
import { BiText } from "@/components/student/walls/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { FadeImage, MediaBox, MediaGridSkeleton, TILE_BUTTON } from "@/components/student/looking/Media";
import { MediaLightbox } from "@/components/student/looking/Lightbox";
import { useCopy } from "@/lib/copy/useCopy";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { studentPagesCopy } from "@/lib/copy/studentPages";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { FamilyBi } from "@/components/family/FamilyBi";
import { dayjs } from "@/lib/date";
import { isImagePath, studentNames, type ClassWorkItem } from "@/lib/workGallery";

async function fetchSharedFile(shareId: string): Promise<Blob> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${getSupabaseBaseUrl()}/functions/v1/work-gallery-file`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
      Authorization: `Bearer ${session?.access_token ?? ""}`,
    },
    body: JSON.stringify({ share_id: shareId }),
  });
  if (!res.ok) throw new Error(`file ${res.status}`);
  return await res.blob();
}

function SharedPicture({ item, onOpenBig }: { item: ClassWorkItem; onOpenBig: (url: string) => void }) {
  const { en } = useCopy();
  const image = isImagePath(item.file_name);
  const { data: url, isLoading, isError } = useQuery({
    queryKey: ["class-work-file", item.share_id],
    enabled: item.kind === "file",
    staleTime: 10 * 60_000,
    queryFn: async () => URL.createObjectURL(await fetchSharedFile(item.share_id)),
  });
  const alt = `${item.title}, ${studentNames(item.students)}`;
  if (item.external_url) {
    const href = safeHttpUrl(item.external_url);
    if (href) {
      return (
        <a href={href} target="_blank" rel="noreferrer"
          className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring">
          <MediaBox className="flex flex-col items-center justify-center gap-2 hover:bg-hec-line">
            <Link2 className="h-9 w-9 text-hec-ink-soft" aria-hidden="true" />
            <span className="flex items-center gap-1 text-hec-small font-medium text-hec-brass"><BiText entry={wallsCopy["card.openLink"]} className="text-center" /> <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></span>
          </MediaBox>
        </a>
      );
    }
  }
  if (url && image) {
    return (
      <button type="button" className={TILE_BUTTON} aria-haspopup="dialog" title={en("lk.openPicture")} onClick={() => onOpenBig(url)}>
        <MediaBox><FadeImage src={url} alt={alt} missing={en("lk.pictureMissing")} /></MediaBox>
      </button>
    );
  }
  if (url) {
    return (
      <a href={url} target="_blank" rel="noreferrer"
        className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring">
        <MediaBox className="flex flex-col items-center justify-center gap-2">
          <FileText className="h-9 w-9 text-hec-ink-soft" aria-hidden="true" />
          <span className="text-hec-small text-hec-brass"><BiText entry={wallsCopy["card.openFile"]} className="text-center" /></span>
        </MediaBox>
      </a>
    );
  }
  if (item.kind === "file" && isLoading && !isError) {
    return (
      <MediaBox>
        <span className="hec-skeleton absolute inset-0 bg-hec-sunken" role="status"><span className="sr-only">{en("lk.loading")}</span></span>
      </MediaBox>
    );
  }
  return (
    <MediaBox className="flex flex-col items-center justify-center gap-1 text-hec-caption text-hec-ink-soft">
      <FileText className="h-6 w-6" aria-hidden="true" />
      <span>{en("lk.pictureMissing")}</span>
    </MediaBox>
  );
}

/**
 * `forParent` (C10 FAM, R13-FAMILY Minor 1): a family login reads the empty gallery in the parent's words ("a teacher
 * says yes", both languages), never "your teacher". Everything else: as before.
 */
export function ClassWorkGallery({ studentId, forParent = false }: { studentId?: string; forParent?: boolean }) {
  const { en } = useCopy();
  const { isHydrated } = useStudentProfile();
  const [big, setBig] = useState<{ url: string; alt: string; caption: string } | null>(null);
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["class-work-gallery", studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        "class_work_gallery" as never,
        { p_student_id: studentId } as never,
      );
      if (error) throw error;
      return (data ?? []) as ClassWorkItem[];
    },
  });

  // STU-PAGES-R2 (minor 23): no child chosen is a state of its own, not an endless skeleton. Before the saved choice
  // of child has been read, wait; after it, ask for a child (as the videos and class reports pages do).
  if (!studentId) {
    return isHydrated
      ? <EmptyState kind="none" title={<BiText entry={studentPagesCopy["gallery.pick"]} />} body={<BiText entry={studentPagesCopy["gallery.pickBody"]} />} />
      : <MediaGridSkeleton label={en("lk.loading")} />;
  }
  if (isLoading) return <MediaGridSkeleton label={en("lk.loading")} />;
  if (isError) {
    return (
      <ErrorState
        title={<LkText k="lk.gallery.errorTitle" />}
        body={<LkText k="lk.loadFailedBody" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }
  if (!data?.length) {
    return (
      <EmptyState
        kind="none"
        title={<LkText k="lk.emptyTitle" />}
        body={forParent ? <FamilyBi k="childPage.gallery.emptyBody" viClassName="text-hec-caption" /> : <LkText k="lk.gallery.emptyBody" />}
      />
    );
  }

  const byClass = new Map<string, { name: string; items: ClassWorkItem[] }>();
  for (const i of data) {
    const g = byClass.get(i.class_id) ?? { name: i.class_name ?? "Class", items: [] };
    g.items.push(i);
    byClass.set(i.class_id, g);
  }
  const groups = [...byClass.values()].sort((a, b) => a.name.localeCompare(b.name));

  const grid = (items: ClassWorkItem[]) => (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <li key={i.share_id} className="h-full min-w-0">
          <Tilt3D maxTilt={3} glare={false} className="h-full">
          <PaperCard className="flex h-full flex-col">
            <PaperMedia>
              <SharedPicture
                item={i}
                onOpenBig={(url) => setBig({
                  url,
                  alt: `${i.title}, ${studentNames(i.students)}`,
                  caption: `${studentNames(i.students)} · ${i.title}`,
                })}
              />
            </PaperMedia>
            <div className="space-y-1.5 p-3">
              {i.students.length > 1 ? (
                <AvatarGroup
                  members={i.students.map((s, idx) => ({
                    id: s.id ?? `${i.share_id}-${idx}`,
                    name: s.name,
                    avatarUrl: s.avatar_url ?? null,
                  }))}
                  size="sm"
                />
              ) : null}
              <p className="flex items-start gap-1 whitespace-normal break-words text-hec-small font-medium text-hec-ink">
                {i.is_teamwork && <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-label="Team" />}
                <span className="min-w-0">{studentNames(i.students)}</span>
              </p>
              <p className="whitespace-normal break-words text-hec-caption text-hec-ink-soft">{i.title} · {dayjs(i.work_at).format("D MMM YYYY")}</p>
            </div>
          </PaperCard>
          </Tilt3D>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-8">
      {groups.map((g, idx) =>
        groups.length > 1 ? (
          <Section key={g.name} title={g.name} as="h2" size="md" divided={idx > 0}>{grid(g.items)}</Section>
        ) : (
          <section key={g.name} aria-label={g.name}>{grid(g.items)}</section>
        ),
      )}
      <MediaLightbox
        items={big ? [{ id: big.url, src: big.url, alt: big.alt, caption: big.caption }] : []}
        index={big ? 0 : null}
        onIndexChange={() => {}}
        onClose={() => setBig(null)}
        title={big?.alt ?? ""}
        closeLabel={en("lk.close")}
        prevLabel={en("lk.prevPicture")}
        nextLabel={en("lk.nextPicture")}
        countLabel={() => ""}
      />
    </div>
  );
}
