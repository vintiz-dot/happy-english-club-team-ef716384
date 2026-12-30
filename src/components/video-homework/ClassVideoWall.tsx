/**
 * The class video wall: classmates' approved videos, shared by choice,
 * with hearts. It replaces posting to the Facebook group - parents still
 * see the class, and nobody's score is ever on it (the RPC never returns
 * one).
 *
 * Presentation: paper cards, 56 px targets and Vietnamese beneath for the two youngest bands, dates with the
 * year and no emoji for a teenager. An empty wall and a failed read each say one calm sentence.
 * C4 STU (R6/R7): every band reads the app's own date ("Sat 28 Nov", the year only when it is not this year), the
 * day of the school's clock (Hanoi), as the hand-in's saved result says it.
 * C11 FAM (R14-FAMILY Minors 1, 2): for a family login (forParent) no emoji before the wall's title (DESIGN_SYSTEM s.16;
 * on the two-line title it sat beside the Vietnamese), the title's Vietnamese in the sans as under every family title,
 * the wall's and each play button's spoken name and each video's date in both languages, a shaped skeleton while the
 * wall loads. The hearts are as before (whether a parent may send one as the child is the owner's decision).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { dayjs } from "@/lib/date";
import { signedVideoUrl, videoDb } from "@/lib/video/recorder";
import { SignedVideo } from "./SignedVideo";
import { SkeletonCard } from "@/components/aurelia";
import { LikeButton } from "@/components/fx/LikeButton";
import { PaperCard, PaperMedia } from "@/components/student/walls/PaperCard";
import { BiText } from "@/components/student/walls/BiText";
import { Emoji } from "@/components/student/walls/Emoji";
import { shortDate } from "@/components/student/homework/homeworkLook";
import { wallsCopy } from "@/lib/copy/studentWalls";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { dayEn, dayVi } from "@/components/family/familyDates";
import { fill } from "@/lib/copy/student";

interface WallItem {
  id: string;
  student_name: string;
  homework_title: string;
  video_path: string;
  poster_path: string | null;
  submitted_at: string;
  hearts: number;
  hearted: boolean;
  mine: boolean;
}

function Poster({ path }: { path: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    setLoaded(false);
    if (path) signedVideoUrl(path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [path]);
  return (
    <div className="compositing-group relative h-full w-full bg-hec-sunken">
      {path && !loaded ? (
        <span aria-hidden="true" className="hec-skeleton pointer-events-none absolute inset-0 bg-hec-sunken" />
      ) : null}
      {url ? (
        <img
          src={url}
          alt=""
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover transition-opacity duration-hec-overlay ease-hec ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      ) : null}
    </div>
  );
}

/**
 * `forParent` (C10 FAM, R13-FAMILY Minor 1): a family login reads the wall as the parent: "Videos the class chose to
 * share." (never "your classmates"), the child's own video under the child's name (never "You"), a failed read in the
 * parent's words. Hearts and everything else: as before.
 */
export function ClassVideoWall({
  classId,
  className,
  studentId,
  forParent = false,
}: {
  classId: string;
  className?: string;
  studentId: string;
  forParent?: boolean;
}) {
  const qc = useQueryClient();
  const [playing, setPlaying] = useState<string | null>(null);
  const key = ["class-video-wall", classId, studentId];

  const { data = [], isError, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await videoDb.rpc("get_class_video_wall", { p_class: classId, p_viewer_student: studentId });
      if (error) throw error;
      return (data ?? []) as WallItem[];
    },
    retry: false,
  });

  const heart = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await videoDb.rpc("toggle_video_heart", { p_video: id, p_student: studentId });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      qc.setQueryData<WallItem[]>(key, (items = []) =>
        items.map((i) => (i.id === id ? { ...i, hearted: !i.hearted, hearts: i.hearts + (i.hearted ? -1 : 1) } : i)),
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  if (isLoading) return forParent ? <SkeletonCard figure lines={1} label={biText("videos.loading")} /> : null;

  // the wall's name in one language (the section's spoken name for a parent is both)
  const wallName = (lang: "en" | "vi") =>
    className ? fill(wallsCopy["videos.wallTitle"][lang], { name: className }) : wallsCopy["videos.wallTitleBare"][lang];
  const titleVi = forParent ? "font-sans" : undefined;

  return (
    <section
      className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6"
      aria-label={forParent ? `${wallName("vi")} · ${wallName("en")}` : className ? `${className} videos` : "Class videos"}
    >
      <div className="space-y-1">
        <h2 className="break-words font-display text-hec-h3 font-medium text-hec-ink">
          {forParent ? null : <Emoji>🌟 </Emoji>}
          {className ? (
            <BiText entry={wallsCopy["videos.wallTitle"]} vars={{ name: className }} viClassName={titleVi} />
          ) : (
            <BiText entry={wallsCopy["videos.wallTitleBare"]} viClassName={titleVi} />
          )}
        </h2>
        {!isError && data.length > 0 && (
          <p className="break-words text-hec-small text-hec-ink-soft">
            {forParent ? <FamilyBi k="childPage.videos.wallHelp" viClassName="text-hec-caption" /> : <BiText entry={wallsCopy["videos.wallHelp"]} />}
          </p>
        )}
      </div>

      {isError ? (
        <p className="break-words text-hec-body text-hec-ink-soft">
          {forParent ? <FamilyBi k="childPage.videos.wallError" /> : <BiText entry={wallsCopy["videos.wallError"]} />}
        </p>
      ) : data.length === 0 ? (
        <p className="break-words text-hec-body text-hec-ink-soft"><BiText entry={wallsCopy["videos.wallEmpty"]} /></p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((v) => (
            <PaperCard key={v.id} className="flex flex-col">
              <PaperMedia className="aspect-video bg-hec-sunken">
                {playing === v.id ? (
                  <SignedVideo path={v.video_path} autoPlay className="h-full w-full object-contain" />
                ) : (
                  <button type="button" onClick={() => setPlaying(v.id)} className="absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring" aria-label={forParent ? biText("childPage.videos.play", { name: v.student_name }) : `Play ${v.student_name}'s video`}>
                    <Poster path={v.poster_path} />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="rounded-full bg-hec-action/80 p-3"><Play className="h-6 w-6 fill-current text-hec-on-action" /></span>
                    </span>
                  </button>
                )}
              </PaperMedia>
              <div className="flex items-start justify-between gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-normal break-words hyphens-none text-balance text-hec-body font-medium text-hec-ink">{v.mine && !forParent ? <BiText entry={wallsCopy["videos.you"]} /> : v.student_name}</p>
                  <p className="break-words text-hec-small text-hec-ink-soft">
                    {v.homework_title} ·{" "}
                    {forParent ? (
                      <>
                        <span lang="vi">{dayVi(v.submitted_at)}</span>
                        <span className="text-hec-ink-faint"> · {dayEn(v.submitted_at)}</span>
                      </>
                    ) : (
                      shortDate(dayjs(v.submitted_at).tz())
                    )}
                  </p>
                </div>
                <LikeButton
                  liked={v.hearted}
                  count={v.hearts}
                  disabled={v.mine}
                  label={v.hearted ? wallsCopy["videos.unheart"].en : wallsCopy["videos.heart"].en}
                  onToggle={() => !v.mine && heart.mutate(v.id)}
                />
              </div>
            </PaperCard>
          ))}
        </div>
      )}
    </section>
  );
}
