/**
 * StudentLessonDetail — everything about THIS student for one lesson.
 *
 * Keyed by a lesson_overviews id. Aggregates the student's own data for
 * that lesson: the shared overview (summary, materials, homework), their
 * personal participation from the transcript (contribution, teacher
 * feedback, next step, CEFR, talk share, questions), the grammar/vocab
 * points flagged for them, the points they earned that day, and any work
 * artifacts (theirs or their team's) from that lesson. RLS guarantees a
 * student only ever sees their own rows.
 *
 * Project Aurelia (STU-LOOKING): the lesson reads as one article at reading width: a serif title, the class and date
 * above it, then sections divided by hairlines (no stack of cards). The published text has a clear type ladder
 * (body for what we did, small for the rest). Pictures open in the lightbox. The queries are unchanged.
 *
 * STU-PAGES-R2: the participation fields (contribution, feedback, next step, CEFR, counts, talk share) are written by
 * analyze-transcript from a model's answer, so they sit under one heading that says so and are never labelled as
 * the teacher's words. Section titles carry the Vietnamese beneath for the younger bands. Every read stops on its
 * error.
 *
 * Not shown, because the row carries neither: "From <teacher>, <date>" (lesson_overviews has no teacher and no
 * published date: status file, "Needs backend"). Nothing is made up in its place.
 *
 * C11 STU (R14-STUDENT 2.4): the lesson's day carries its Vietnamese beneath for the bands that read it ("2/12/2026"),
 * the team-work label is in both languages, a failed read says Try again in the child's languages (PageError), and the
 * reads are quicker (m14: the first two together, each bucket's picture links in one request, kept ten minutes).
 */
import type * as React from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Compass, ExternalLink, NotebookPen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import {
  EmptyState, Page, PageHeader, Section, SkeletonText, StatusBadge, TextLink,
} from "@/components/aurelia";
import { studentLessonsCopy } from "@/lib/copy/studentLessons";
import { pageRef } from "@/components/student/looking/pageRef";
import { safeHttpUrl } from "@/lib/safeUrl";
import { useAgeBand } from "@/hooks/useAgeBand";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { BiLines } from "@/components/student/band/Bi";
import { LOOK_FIT } from "@/components/student/looking/frame";
import { PictureGrid, type PictureItem } from "@/components/student/looking/PictureGrid";
import { dayjs } from "@/lib/date";

export default function StudentLessonDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const carryNavigate = useCarryNavigate();
  const { band } = useAgeBand();

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-lesson-detail", id, user?.id],
    enabled: !!id && !!user?.id,
    // C11 STU (m14): a published lesson does not change while it is read, and its picture links last an hour; a tab
    // brought back to the front within ten minutes keeps them instead of signing every picture again
    staleTime: 10 * 60_000,
    queryFn: async () => {
      // Aurelia STU-PAGES-R2 (ruling 3): every read stops on its error, so a failed read shows the ErrorState
      // with Retry instead of "this lesson isn't available" or an empty section. Tables, filters and columns
      // are as they were.
      // C11 STU (R14, m14): the two first reads do not depend on each other, so they run together (the same reads)
      const [studentRes, overviewRes] = await Promise.all([
        supabase.from("students").select("id, full_name").eq("linked_user_id", user!.id).maybeSingle(),
        (supabase as any)
          .from("lesson_overviews")
          .select("*, classes(name)")
          .eq("id", id)
          .maybeSingle(),
      ]);
      const { data: student, error: studentError } = studentRes;
      if (studentError) throw studentError;
      if (!student) return null;
      const { data: overview, error: overviewError } = overviewRes as { data: any; error: unknown };
      if (overviewError) throw overviewError;
      if (!overview) return { student, overview: null };

      const [metricsRes, errorsRes, pointsRes, workRes, resourcesRes] = await Promise.all([
        overview.transcript_id
          ? (supabase as any)
              .from("transcript_speaker_metrics")
              .select("*")
              .eq("transcript_id", overview.transcript_id)
              .eq("student_id", student.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        overview.transcript_id
          ? (supabase as any)
              .from("student_error_log")
              .select("error_text, corrected_text, error_type, cefr_topic")
              .eq("source", "transcript")
              .eq("source_id", overview.transcript_id)
              .eq("student_id", student.id)
          : Promise.resolve({ data: [] }),
        (supabase as any)
          .from("point_transactions")
          .select("points, type, notes")
          .eq("student_id", student.id)
          .eq("class_id", overview.class_id)
          .eq("date", overview.lesson_date),
        (supabase as any)
          .from("student_work")
          .select("id, storage_path, external_url, is_teamwork, teacher_notes, workflow, approved_at, created_at")
          .eq("status", "approved")
          .eq("class_id", overview.class_id)
          .or(`student_id.eq.${student.id},member_student_ids.cs.{${student.id}}`)
          .gte("created_at", `${overview.lesson_date}T00:00:00`)
          .lte("created_at", `${overview.lesson_date}T23:59:59`),
        overview.transcript_id
          ? (supabase as any)
              .from("lesson_resources")
              .select("id, storage_path, caption")
              .eq("transcript_id", overview.transcript_id)
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [] }),
      ]);
      for (const res of [metricsRes, errorsRes, pointsRes, workRes, resourcesRes] as any[]) {
        if (res?.error) throw res.error;
      }

      // C11 STU (R14, m14): each bucket's links are asked for ONCE, for all of its paths together (they were one
      // request per picture), and the two buckets at the same time. Same paths, same hour; a picture whose link could
      // not be made shows without one, as before; a failed student-work read still fails the page, as before.
      const resourceRows = (((resourcesRes as any).data as any[]) || []);
      const workRows = (workRes.data as any[]) || [];
      const resourcePaths = [...new Set(resourceRows.map((r) => r.storage_path).filter(Boolean))] as string[];
      const workPaths = [...new Set(workRows.map((w) => w.storage_path).filter(Boolean))] as string[];
      const [resourceUrls, workUrls] = await Promise.all([
        resourcePaths.length
          ? supabase.storage
              .from("lesson-resources")
              .createSignedUrls(resourcePaths, 3600)
              .then(({ data: signedList }) => {
                const out: Record<string, string> = {};
                for (const d of signedList ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
                return out;
              })
          : Promise.resolve({} as Record<string, string>),
        workPaths.length ? fileStore.signedUrls("student-work", workPaths, 3600) : Promise.resolve({} as Record<string, string>),
      ]);
      // Signed URLs for the resource images the teacher attached.
      const resources = resourceRows.map((r) => ({ ...r, url: (r.storage_path && resourceUrls[r.storage_path]) || null }));
      // Signed URLs for any photo artifacts.
      const work = workRows.map((w) => ({ ...w, url: (w.storage_path && workUrls[w.storage_path]) || null }));

      return {
        student,
        overview,
        metric: metricsRes.data,
        errors: (errorsRes.data as any[]) || [],
        points: (pointsRes.data as any[]) || [],
        work,
        resources,
      };
    },
  });

  const back = (
    <TextLink onClick={() => carryNavigate("/student/lessons")}>
      <span className="inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" aria-hidden="true" /><BiText k="lesson.back" /></span>
    </TextLink>
  );

  if (isLoading) {
    return (
      <Layout title="Lesson">
        <Page variant="reading" className={LOOK_FIT}>
          <SkeletonText heading lines={5} label="Opening your lesson" />
        </Page>
      </Layout>
    );
  }

  const overview = data?.overview;
  if (!overview) {
    return (
      <Layout title="Lesson">
        <Page variant="reading" className={LOOK_FIT}>
          {back}
          {isError ? (
            <PageError
              title={<BiText k="lesson.error" />}
              body={<LkText k="lk.loadFailedBody" />}
              onRetry={() => { void refetch(); }}
              retrying={isFetching}
            />
          ) : (
            <EmptyState
              kind="none"
              title={<BiText k="lesson.unavailable" />}
              action={<TextLink onClick={() => carryNavigate("/student/lessons")} arrow><BiText k="lesson.backToList" /></TextLink>}
            />
          )}
        </Page>
      </Layout>
    );
  }

  const m = data?.metric;
  const points: any[] = data?.points || [];
  const errors: any[] = data?.errors || [];
  const totalPoints = points.reduce((s: number, p: any) => s + (p.points || 0), 0);
  // The early band sees no percentage of the class and no red: the same facts, in a calmer tone.
  const calmTone = band === "early";
  const materials: any[] = Array.isArray(overview.materials) ? overview.materials : [];
  const hasWhatWeDid = !!overview.summary || materials.length > 0 || !!overview.homework;
  const lessonDay = overview.lesson_date ? dayjs(overview.lesson_date) : null;
  const dateText = lessonDay?.isValid() ? lessonDay.format("dddd D MMMM YYYY") : "";
  /** C11 STU: the same day for the Vietnamese line beneath, in the portal's form (2/12/2026) */
  const dateVi = lessonDay?.isValid() ? lessonDay.format("D/M/YYYY") : "";
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

  const resourceItems: PictureItem[] = ((data?.resources as any[]) || []).map((r: any) => ({
    id: r.id,
    url: r.url,
    alt: r.caption || "Picture used in class",
    caption: r.caption || undefined,
  }));

  // Work: a photo opens in the lightbox, a link opens through safeHttpUrl, nothing else is drawn as a picture.
  const workRows: any[] = data?.work || [];
  const workPictures: PictureItem[] = workRows
    .filter((w: any) => w.url || !w.external_url)
    .map((w: any) => ({
      id: w.id,
      url: w.url,
      alt: `Your work${w.workflow ? `, ${w.workflow}` : ""}`,
      caption: (w.is_teamwork || w.teacher_notes) ? (
        <span className="space-y-1">
          {w.is_teamwork ? <span className="block"><StatusBadge tone="neutral"><BiText k="lesson.teamWork" viClassName="text-hec-caption" /></StatusBadge></span> : null}
          {w.teacher_notes ? <span className="block">{w.teacher_notes}</span> : null}
        </span>
      ) : undefined,
    }));
  const workLinks = workRows.filter((w: any) => !w.url && w.external_url && safeHttpUrl(w.external_url));

  return (
    <Layout title="Lesson">
      <Page variant="reading" className={LOOK_FIT}>
        <div className="-mb-4">{back}</div>

        <PageHeader
          // C2 STU (R5 m14): two plain lines (class, then date) in their own case, not one uppercase line that wraps
          eyebrow={
            overview.classes?.name || dateText ? (
              <>
                {overview.classes?.name ? <span className="block break-words normal-case tracking-normal">{overview.classes.name}</span> : null}
                {dateText ? (
                  <BiLines
                    en={dateText}
                    vi={dateVi}
                    className="block normal-case tracking-normal tabular-nums"
                    viClassName="text-hec-caption font-medium"
                  />
                ) : null}
              </>
            ) : undefined
          }
          title={<span style={{ viewTransitionName: carry(`lesson-${id}`) }}>{overview.title || "Lesson"}</span>}
        />

        {hasWhatWeDid && (
          <Section title={<BiText k="lesson.whatWeDid" />} divided={false}>
            <div className="space-y-4">
              {overview.summary && <p className="max-w-prose whitespace-pre-line break-words text-hec-body text-hec-ink">{overview.summary}</p>}
              {materials.length > 0 && (
                <div className="space-y-1">
                  <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft"><LkText k="lk.lesson.materials" /></p>
                  <ul className="space-y-1 text-hec-small text-hec-ink">
                    {materials.map((mat: any, i: number) => (
                      <li key={i} className="break-words">{mat.name}{pageRef(mat.pages) ? <span className="tabular-nums text-hec-ink-soft"> · {pageRef(mat.pages)}</span> : null}</li>
                    ))}
                  </ul>
                </div>
              )}
              {overview.homework && (
                <div className="flex items-start gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-4 py-3">
                  <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
                  <p className="min-w-0 break-words text-hec-small text-hec-ink">
                    <span className="block font-medium"><BiText k="lesson.homeworkLabel" /></span>{overview.homework}
                  </p>
                </div>
              )}
            </div>
          </Section>
        )}

        {resourceItems.length > 0 && (
          <Section title={<BiText k="lesson.usedInClass" />}>
            <PictureGrid items={resourceItems} title={studentLessonsCopy["lesson.usedInClass"].en} />
          </Section>
        )}

        {/* Aurelia STU-PAGES-R2 (ruling 1, R1-STUDENT-PAGES finding 1). Everything in this block was written or counted
            by analyze-transcript from the model's answer (transcript_speaker_metrics), so it is never shown as the
            teacher's words: one heading says it is the computer's notes from the recording, not checked by the
            teacher, and may be wrong. The counted figures are back at the size and place they had before Aurelia
            (small tiles at the top of this block, a553c4d7), labelled as the computer's estimate, and are never the
            page's lead figure. Rows a teacher edited (edited_by_teacher) are titled as checked by the teacher; the counted figures stay labelled as the computer's estimate. No model-made level is shown. Same row,
            same reader; whether a child should see it at all is the owner's decision (status file). */}
        {m && (
          <Section
            title={<BiText k={m.edited_by_teacher ? "lesson.machine.titleChecked" : "lesson.machine.title"} />}
            description={<BiText k={m.edited_by_teacher ? "lesson.machine.bodyChecked" : "lesson.machine.body"} />}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText k="lesson.machine.estimate" /></p>
                <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-3">
                  <MachineFigure value={m.utterance_count ?? 0} label={<BiText k="lesson.machine.spoke" />} />
                  <MachineFigure value={m.questions_asked ?? 0} label={<BiText k="lesson.machine.questions" />} />
                  {!calmTone && (
                    <MachineFigure
                      value={`${Math.round((m.participation_share || 0) * 100)}%`}
                      label={<BiText k="lesson.machine.share" />}
                    />
                  )}
                  {/* The model's level estimate (m.cefr_estimate) is NOT shown to a child: a model-made level is a
                      staff-only draft until a teacher approves it (AGENTS.md, "Who may see and write what"). Before
                      Aurelia this page showed it as "Your level this lesson". The row is still readable by the
                      child's login; closing that is a policy change for the owner (KNOWN_ISSUES.md A19). */}
                </div>
              </div>
              {m.contribution && <p className="max-w-prose break-words text-hec-body text-hec-ink-soft">{m.contribution}</p>}
              {m.teacher_feedback && <p className="max-w-prose break-words text-hec-body text-hec-ink-soft">{m.teacher_feedback}</p>}
              {m.recommendation && (
                <p className="flex max-w-prose items-start gap-2 text-hec-body">
                  <Compass className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    <span className="block font-medium text-hec-ink"><BiText k="lesson.machine.tryNext" /></span>
                    <span className="text-hec-ink-soft">{m.recommendation}</span>
                  </span>
                </p>
              )}
            </div>
          </Section>
        )}

        {points.length > 0 && (
          <Section
            title={<BiText k="lesson.points" />}
            action={<span className="text-hec-body font-semibold tabular-nums text-hec-ink">{signed(totalPoints)}</span>}
          >
            <ul className="divide-y divide-hec-line">
              {points.map((p: any, i: number) => (
                <li key={i} className="flex items-baseline gap-4 py-2 text-hec-body">
                  <span className="w-12 shrink-0 font-semibold tabular-nums text-hec-ink">{signed(p.points || 0)}</span>
                  <span className="min-w-0 break-words text-hec-ink-soft">{p.notes || p.type}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {errors.length > 0 && (
          <Section title={<BiText k="lesson.practice" />} description={<BiText k="lesson.practiceHelp" />}>
            <ul className="space-y-3">
              {errors.map((e: any, i: number) => (
                <li key={i} className="space-y-1 border-l-2 border-hec-line pl-4">
                  <p className="flex flex-wrap items-center gap-2 text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <span>{String(e.error_type || "").replace(/_/g, " ")}</span>
                    {e.cefr_topic ? <span>· {e.cefr_topic}</span> : null}
                  </p>
                  <p className="break-words text-hec-small text-hec-ink-soft line-through"><span className="sr-only">You said: </span>{e.error_text}</p>
                  <p className="break-words text-hec-body text-hec-ink"><span className="sr-only">Better: </span>{e.corrected_text}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {workRows.length > 0 && (
          <Section title={<BiText k="lesson.yourWork" />}>
            <div className="space-y-4">
              {workPictures.length > 0 && <PictureGrid items={workPictures} title={studentLessonsCopy["lesson.yourWork"].en} />}
              {workLinks.length > 0 && (
                <ul className="space-y-1">
                  {workLinks.map((w: any) => (
                    <li key={w.id}>
                      <TextLink href={safeHttpUrl(w.external_url)} external>
                        <span className="inline-flex items-center gap-1"><BiText k="lesson.openLink" /><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></span>
                      </TextLink>
                      {w.teacher_notes ? <p className="break-words text-hec-caption text-hec-ink-soft">{w.teacher_notes}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        )}
      </Page>
    </Layout>
  );
}

/** One counted figure from the recording: the small sunken tile these figures had before Aurelia (a553c4d7). */
function MachineFigure({ value, label }: { value: React.ReactNode; label: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-hec-md bg-hec-sunken p-3">
      <p className="font-sans text-hec-h3 font-medium tabular-nums text-hec-ink">{value}</p>
      <p className="text-hec-caption text-hec-ink-soft">{label}</p>
    </div>
  );
}
