/**
 * Admin > Reception: what the reception TV shows.
 *
 * Content   - announcements, awards, success figures, events, photos and
 *             extra programme cards (reception_items).
 * Feedback  - what families send from the QR form. Only messages the sender
 *             agreed to show AND an admin approved reach the screen.
 * Screen    - timing, which sections play, the QR links, the display token
 *             and a live preview of the screen.
 *
 * The leaderboards, champions, courses and figures are live from HEC; nothing
 * here prices or ranks anything. The TV reads it all through reception-feed.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMotionLevel } from "@/components/fx/motion";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ExternalLink, Award, CalendarDays, CheckCircle2, Copy, Eye, EyeOff, Film, GraduationCap, Image as ImageIcon, Images, ImagePlus, Loader2, Megaphone, MonitorPlay, Pencil, Plus, RefreshCw, Star, Trash2, TrendingUp, Upload, Volume2, VolumeX, Youtube, Power, PowerOff, type LucideIcon } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  ErrorState,
  EmptyState,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  StatusBadge,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { MAX_VIDEO_BYTES, VIDEO_BUCKET, looksLikeDriveLink, uploadForTv, uploadPhotoForTv, videoExt } from "@/lib/receptionMedia";
import { parseYoutubeId } from "@/lib/auditClips";
import { dayjs, nowBangkok } from "@/lib/date";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import HighlightsReview from "@/components/admin/reception/HighlightsReview";
import ReceptionMusic from "@/components/admin/reception/ReceptionMusic";
import ReceptionHolidaysCard from "@/components/admin/reception/ReceptionHolidaysCard";
import NowOnTv from "@/components/admin/reception/NowOnTv";

// The tables are newer than the generated types.
const db = supabase as any;
const KEY = ["reception"] as const;

type Kind = "announcement" | "award" | "course" | "success" | "event" | "photo" | "album" | "video";
type AlbumImage = { url: string; caption?: string | null };
type VideoSource = "upload" | "drive" | "youtube";
type Item = {
  id: string; kind: Kind; title_en: string; title_vi: string | null; body_en: string | null; body_vi: string | null;
  stat_value: string | null; image_url: string | null; student_id: string | null; starts_on: string | null;
  ends_on: string | null; sort_order: number; is_active: boolean; created_at: string;
  images: AlbumImage[]; video_source: VideoSource | null; video_url: string | null; youtube_id: string | null;
  source_url: string | null; play_seconds: number | null; sound: boolean;
};
type Feedback = {
  id: string; name: string | null; relation: string; rating: number | null; message: string; contact: string | null;
  may_show: boolean; approved_at: string | null; created_at: string;
};
type Settings = {
  display_token: string; feedback_url: string | null; zalo_url: string; google_review_url: string;
  scene_seconds: number; sections: Record<string, boolean>; last_seen_at: string | null; youtube_every_minutes: number;
  // Power buttons (migration 20261121090000); absent until it is pasted.
  tv_command?: "on" | "off" | "show" | null; tv_command_at?: string | null; tv_command_done_at?: string | null;
  tv_command_result?: string | null; helper_seen_at?: string | null;
};

const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: "announcement", label: "Announcement", hint: "News for families: a holiday, a showcase, a new class." },
  { value: "event", label: "Event", hint: "Something with a date: set the start date and it shows the day." },
  { value: "award", label: "Student award", hint: "Pick the student; their name and photo appear with the award." },
  { value: "success", label: "Success figure", hint: "A big number and what it means, e.g. 21 - Summer Camp campers." },
  { value: "album", label: "Picture album", hint: "Several pictures played as a slideshow with a slow pan, each with its own caption." },
  { value: "video", label: "Video", hint: "Upload a video, copy one from Google Drive, or link a YouTube video." },
  { value: "photo", label: "Photo", hint: "A full-screen photo with a caption. Needs an image." },
  { value: "course", label: "Programme feature", hint: "A spotlight card for a programme, on top of the live class list." },
];
/**
 * When something happened, on the school's clock (Hanoi, 24 hours, day before month), in the house style, never the
 * browser's own order (C2, R5 Major R2: "11/30/2026, 10:00:00 AM ago"; on 1 December a Vietnamese reader takes
 * "12/1/2026" for 12 January). Null when the value is not a time.
 *   phrase  "at 10:00 today", "yesterday at 18:42", "on 29 Nov at 18:42", "on 29 Nov 2025 at 18:42"
 *   stamp   "Today, 10:00", "Yesterday, 18:42", "29 Nov, 18:42", "29 Nov 2025, 18:42"
 *   time    "10:00"
 */
function whenOf(at: string | null | undefined): { phrase: string; stamp: string; time: string } | null {
  if (!at) return null;
  const t = dayjs(at);
  if (!t.isValid()) return null;
  const h = t.tz();
  const now = nowBangkok();
  const time = h.format("HH:mm");
  const day = h.format("YYYY-MM-DD");
  if (day === now.format("YYYY-MM-DD")) return { phrase: `at ${time} today`, stamp: `Today, ${time}`, time };
  if (day === now.subtract(1, "day").format("YYYY-MM-DD")) {
    return { phrase: `yesterday at ${time}`, stamp: `Yesterday, ${time}`, time };
  }
  const date = h.format(h.year() === now.year() ? "D MMM" : "D MMM YYYY");
  return { phrase: `on ${date} at ${time}`, stamp: `${date}, ${time}`, time };
}

/** A YYYY-MM-DD day in the house short form ("27 Nov 2026"); anything else is shown as it is. */
const dayLabel = (day: string) => {
  const d = new Date(`${day.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** The thumbnail when an item has no picture: one icon per kind. */
const KIND_ICON: Partial<Record<Kind, LucideIcon>> = {
  announcement: Megaphone,
  event: CalendarDays,
  award: Award,
  success: TrendingUp,
  album: Images,
  video: Film,
  photo: ImageIcon,
  course: GraduationCap,
};
// optIn: a section that plays only once an admin switches it on (the others play unless switched off).
const SECTIONS: { key: string; label: string; optIn?: boolean }[] = [
  { key: "welcome", label: "Welcome" },
  { key: "parents", label: "For parents (why HEC, Zalo, short messages)" },
  { key: "leaderboard", label: "Centre leaderboard" },
  { key: "classes", label: "Class stars" },
  { key: "awards", label: "Champions & awards" },
  { key: "success", label: "Our success" },
  { key: "courses", label: "Programmes" },
  { key: "albums", label: "Picture albums" },
  { key: "videos", label: "Videos" },
  { key: "photos", label: "Photos" },
  { key: "announcements", label: "News & events" },
  { key: "feedback", label: "Feedback & QR codes" },
  // public/reception-tv/motion.js: twenty 10-second animations, one after every two scenes (owner, 9 Dec 2026)
  { key: "motion", label: "Short animations between scenes (20 kinds, shuffled)" },
  { key: "holidays", label: "Seasonal & holiday celebrations (auto-adapts to 22 holidays)" },
  { key: "lesson_highlights", label: "Lesson highlights at pick-up", optIn: true },
];

const blank = (): Partial<Item> => ({ kind: "announcement", title_en: "", title_vi: "", body_en: "", body_vi: "", stat_value: "", image_url: null, student_id: null, starts_on: null, ends_on: null, sort_order: 0, is_active: true, images: [], video_source: "upload", video_url: null, youtube_id: null, source_url: null, play_seconds: null, sound: false });
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
const nullIfBlank = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

/** The Feedback panel's section, which "Review the messages" brings into view and focuses. */
const FEEDBACK_PANEL_ID = "reception-feedback-panel";

export default function ReceptionTab() {
  const qc = useQueryClient();
  // The tab strip is controlled so the desk queue can open the Feedback tab.
  const [view, setView] = useState("content");
  // C3 (R6 Major N4): "Review the messages" used to switch a tab strip that sat below the desk rows (off a phone's
  // screen, at a desktop's fold), so the press looked dead. It now opens the tab, then, once the panel is drawn,
  // brings the strip to the top of the screen and moves focus to the Feedback panel (its heading is its name).
  const tabsRef = useRef<HTMLDivElement>(null);
  const [revealFeedback, setRevealFeedback] = useState(0);
  const revealHandled = useRef(0);
  const motionLevel = useMotionLevel();
  useEffect(() => {
    if (revealFeedback === revealHandled.current || view !== "feedback") return;
    revealHandled.current = revealFeedback;
    const reduce =
      motionLevel !== "full" ||
      (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    tabsRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    document.getElementById(FEEDBACK_PANEL_ID)?.focus({ preventScroll: true });
    // Only on a press: switching tabs by hand never scrolls or moves focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealFeedback, view]);
  const openFeedback = () => {
    setView("feedback");
    setRevealFeedback((n) => n + 1);
  };

  // Enrolment requests waiting: a head count of the rows an admin would decide on that page.
  const waiting = useQuery({
    queryKey: [...KEY, "enrolment-waiting"],
    retry: false,
    queryFn: async () => {
      const { count, error: e } = await db.from("enrollment_requests").select("id", { count: "exact", head: true }).eq("status", "pending");
      if (e) throw e;
      return (count ?? 0) as number;
    },
  });

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: [...KEY, "all"],
    retry: false,
    queryFn: async () => {
      const [items, feedback, settings, students] = await Promise.all([
        db.from("reception_items").select("*").order("kind").order("sort_order").order("created_at", { ascending: false }),
        db.from("reception_feedback").select("*").order("created_at", { ascending: false }).limit(200),
        db.from("reception_settings").select("*").eq("id", true).maybeSingle(),
        db.from("students").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      const err = items.error || feedback.error || settings.error || students.error;
      if (err) throw err;
      return {
        items: items.data as Item[],
        feedback: feedback.data as Feedback[],
        settings: settings.data as Settings | null,
        students: students.data as { id: string; full_name: string }[],
      };
    },
  });

  if (isLoading) {
    return (
      <Page variant="workspace">
        {/* C4 (R7-ADMIN Minor): the page's title is the menu's and the breadcrumb's, "Reception TV". */}
        <PageHeader eyebrow="Front desk" title="Reception TV" description="What the TV in reception shows." />
        <SkeletonRows rows={5} label="Loading the reception display" />
      </Page>
    );
  }
  if (error || !data) {
    const msg = (error as any)?.message ?? "";
    const notInstalled = /schema cache|does not exist/i.test(msg);
    return (
      <Page variant="workspace">
        <PageHeader eyebrow="Front desk" title="Reception TV" description="What the TV in reception shows." />
        <ErrorState
          title={notInstalled ? "The reception tables are not installed yet" : "The reception display could not be loaded"}
          body={notInstalled
            ? "Paste supabase/migrations/20261116090000_reception_display.sql into the Supabase SQL editor, then try again. Nothing was changed."
            : `${msg ? `${msg}. ` : ""}Nothing was changed.`}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      </Page>
    );
  }

  const pending = data.feedback.filter((f) => !f.approved_at).length;
  const awaitingApproval = data.feedback.filter((f) => !f.approved_at && f.may_show).length;
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="Front desk"
        title="Reception TV"
        description="What the TV in reception shows. Leaderboards, champions, programmes and figures update on their own from HEC."
        meta={<ScreenStatus settings={data.settings} />}
      />
      <DeskQueue
        enrolment={{ count: waiting.data, failed: waiting.isError, loading: waiting.isLoading, retry: () => { void waiting.refetch(); } }}
        feedbackWaiting={awaitingApproval}
        unread={pending}
        onOpenFeedback={openFeedback}
      />
      <UnderlineTabs
        ref={tabsRef}
        // Room above the strip for the shell's top bar when it is brought into view.
        className="scroll-mt-20"
        // C5 (R8-ADMIN Minor R3): the page's own name, "Reception TV", as its title, the menu and the crumb say it.
        label="Reception TV"
        value={view}
        onValueChange={setView}
        listClassName="max-sm:flex-wrap max-sm:gap-x-4"
        items={[
          // C8 (R11-ADMIN carried consistency): one count grammar in the strip, a number and what it counts, as
          // Feedback's "2 unread" ("On the screen 1" read as a different kind of figure beside it).
          {
            value: "content",
            label: "On the screen",
            count: data.items.length,
            countSuffix: data.items.length === 1 ? "item" : "items",
          },
          { value: "highlights", label: "Class highlights" },
          {
            value: "feedback",
            // C3 (R6 Minor): the count says what it counts, so it does not read against the desk's "to approve".
            label: "Feedback",
            count: pending > 0 ? pending : undefined,
            countSuffix: "unread",
          },
          { value: "screen", label: "The screen" },
        ]}
      >
        <UnderlineTabsContent value="content" className="space-y-8">
          <ContentPanel items={data.items} students={data.students} onChange={refresh} />
        </UnderlineTabsContent>
        <UnderlineTabsContent value="highlights">
          <HighlightsReview />
        </UnderlineTabsContent>
        <UnderlineTabsContent value="feedback">
          <FeedbackPanel feedback={data.feedback} onChange={refresh} />
        </UnderlineTabsContent>
        <UnderlineTabsContent value="screen" className="space-y-8">
          {data.settings
            ? <>
                <TvPowerCard settings={data.settings} onChange={refresh} />
                <ReceptionHolidaysCard enabled={data.settings.sections?.holidays !== false} />
                <ReceptionMusic token={data.settings.display_token} />
                <ScreenPanel settings={data.settings} onChange={refresh} />
              </>
            : <EmptyState kind="none" title="No screen settings yet" body="The settings row has not been created. Paste the reception migration into the Supabase SQL editor." />}
        </UnderlineTabsContent>
      </UnderlineTabs>
    </Page>
  );
}

/**
 * The next things to do at the front desk, one row each, with the count read from the data. A count that could not be
 * read says so (and offers a retry); it never reads as "none waiting". Access cards have no queue to count: they are
 * issued on request, so that row is a way in, not a number.
 */
function DeskQueue({ enrolment, feedbackWaiting, unread, onOpenFeedback }: {
  enrolment: { count: number | undefined; failed: boolean; loading: boolean; retry: () => void };
  feedbackWaiting: number;
  /** Messages not read yet, whether or not they may go on the screen (the Feedback tab's count). */
  unread: number;
  onOpenFeedback: () => void;
}) {
  const rowClass = "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3";
  return (
    <Section title="Next at the desk" description="What is waiting for a person, with the page where it is done.">
      <ul className="divide-y divide-hec-line">
        <li className={rowClass}>
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium text-hec-ink">Enrolment requests</p>
            <p className="text-hec-small text-hec-ink-soft" role="status">
              {enrolment.loading ? "Counting..."
                : enrolment.failed ? "Could not be counted. This is a failed read, not an empty queue."
                : enrolment.count === 0 ? "No request is waiting."
                : <><span className="tabular-nums font-medium text-hec-ink">{enrolment.count}</span> {enrolment.count === 1 ? "family is" : "families are"} waiting for a decision.</>}
            </p>
          </div>
          {enrolment.failed
            ? <Button variant="outline" className="min-h-hec-target" onClick={enrolment.retry}>Try again</Button>
            : <Button asChild variant={enrolment.count ? "default" : "outline"} className="min-h-hec-target"><Link to="/admin/enrollment-requests">Open the requests</Link></Button>}
        </li>
        <li className={rowClass}>
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium text-hec-ink">Feedback waiting for approval</p>
            <p className="text-hec-small text-hec-ink-soft">
              {/* C3 (R6 Minor): both counts, each named, so "1 to approve" and the tab's "2 unread" agree. */}
              {feedbackWaiting === 0
                ? <>No message waits to go on the screen. Only messages whose sender agreed to show them can.{unread > 0 ? <> <span className="tabular-nums font-medium text-hec-ink">{unread}</span> unread in the Feedback tab.</> : " Unread messages are in the Feedback tab."}</>
                : <><span className="tabular-nums font-medium text-hec-ink">{feedbackWaiting}</span> to approve for the screen (the sender agreed to show {feedbackWaiting === 1 ? "it" : "them"}); <span className="tabular-nums font-medium text-hec-ink">{unread}</span> unread in all.</>}
            </p>
          </div>
          {/* One filled button in the list (C2, R5 Minor): only the first row with something waiting. */}
          <Button
            variant={feedbackWaiting && !(enrolment.count && !enrolment.failed) ? "default" : "outline"}
            className="min-h-hec-target"
            onClick={onOpenFeedback}
          >
            Review the messages
          </Button>
        </li>
        <li className={rowClass}>
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium text-hec-ink">Access cards</p>
            {/* C2 (R5 Major R1): the card tool is "Student access and recovery" in Data > Sign-in accounts; the link
                opens that tab (Data's tab is in the address now), not Export and import. */}
            <p className="text-hec-small text-hec-ink-soft">Issued when a family asks. Opens Data &gt; Sign-in accounts, Student access and recovery, to issue or print one.</p>
          </div>
          <Button asChild variant="outline" className="min-h-hec-target"><Link to="/admin?tab=data&sub=users">Open access cards</Link></Button>
        </li>
        <li className={rowClass}>
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium text-hec-ink">Visitor feedback form</p>
            <p className="text-hec-small text-hec-ink-soft">The page behind the QR code on the screen, in English and Vietnamese. Anyone can send a message without signing in.</p>
          </div>
          <Button asChild variant="outline" className="min-h-hec-target">
            <Link to="/feedback" target="_blank" rel="noopener noreferrer">Open the feedback form<ExternalLink className="ml-2 h-4 w-4" aria-hidden /><span className="sr-only"> (opens in a new tab)</span></Link>
          </Button>
        </li>
      </ul>
    </Section>
  );
}

function ScreenStatus({ settings }: { settings: Settings | null }) {
  // C3 (R6 Minor): the chip ages. It was worked out once at load, so "Screen on now" stayed on a desk page left open
  // all morning after the TV dropped. The screen's last check-in (that one column of the row this page already
  // reads) is read again every minute while the page is open and in front; each answer re-renders the chip, so the
  // minutes are worked out afresh, and a TV that comes back reads "on" again.
  const seenRead = useQuery({
    queryKey: [...KEY, "screen-seen"],
    enabled: !!settings,
    retry: false,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data: row, error: e } = await db.from("reception_settings").select("last_seen_at").eq("id", true).maybeSingle();
      if (e) throw e;
      return ((row as { last_seen_at?: string | null } | null)?.last_seen_at ?? null) as string | null;
    },
  });
  // Reading the answer's time makes each minute's answer re-render the chip, even when the value is unchanged.
  void seenRead.dataUpdatedAt;
  const lastSeen = seenRead.data !== undefined ? seenRead.data : settings?.last_seen_at ?? null;
  const seen = lastSeen ? new Date(lastSeen) : null;
  const minutes = seen && !Number.isNaN(seen.getTime()) ? Math.round((Date.now() - seen.getTime()) / 60000) : null;
  const live = minutes !== null && minutes <= 10;
  const when = whenOf(lastSeen);
  // "Screen on now"; "Screen last checked in 25 min ago" under two hours; else "... at 10:00 today" / "... on 29 Nov
  // at 18:42" (C2 R2: it read "<date> ago" in the browser's own order).
  const words =
    minutes === null || !when
      ? "Screen has not checked in yet"
      : live
        ? "Screen on now"
        : minutes < 120
          ? `Screen last checked in ${minutes} min ago`
          : `Screen last checked in ${when.phrase}`;
  return <StatusBadge tone={live ? "success" : "neutral"}>{words}</StatusBadge>;
}

// ------------------------------------------------------------------ content
function ContentPanel({ items, students, onChange }: { items: Item[]; students: { id: string; full_name: string }[]; onChange: () => void }) {
  const [editing, setEditing] = useState<Partial<Item> | null>(null);
  const studentName = useMemo(() => new Map(students.map((s) => [s.id, s.full_name])), [students]);
  const today = new Date().toISOString().slice(0, 10);

  const toggle = useMutation({
    mutationFn: async (i: Item) => {
      const { error } = await db.from("reception_items").update({ is_active: !i.is_active, updated_at: new Date().toISOString() }).eq("id", i.id);
      if (error) throw error;
    },
    onSuccess: onChange,
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (i: Item) => {
      const { error } = await db.from("reception_items").delete().eq("id", i.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Removed from the screen."); onChange(); },
    onError: (e: any) => toast.error(e.message),
  });

  const [deleting, setDeleting] = useState<Item | null>(null);

  const renderRow = (i: Item) => {
    // Same rule as reception-feed: an event shows until its day (or "show until") has passed.
    const last = i.kind === "event" ? i.ends_on ?? i.starts_on : i.ends_on;
    const out = (last && last < today) || (i.kind !== "event" && i.starts_on && i.starts_on > today);
    const kindLabel = KINDS.find((k) => k.value === i.kind)?.label;
    const meta = [i.kind === "success" && i.stat_value ? String(i.stat_value) : null,
      i.student_id ? studentName.get(i.student_id) : null,
      i.kind === "album" ? `${i.images.length} picture${i.images.length === 1 ? "" : "s"}` : null,
      i.kind === "video" ? `${i.video_source === "youtube" ? "YouTube" : i.video_source === "drive" ? "from Drive" : "uploaded"} · ${i.play_seconds ? `${i.play_seconds}s` : "to the end"} · ${i.sound ? "sound on" : "muted"}` : null,
      i.title_vi, i.starts_on && `from ${dayLabel(i.starts_on)}`, i.ends_on && `until ${dayLabel(i.ends_on)}`].filter(Boolean).join(" · ");
    const stateBadge = !i.is_active
      ? <StatusBadge tone="neutral">Hidden</StatusBadge>
      : out ? <StatusBadge tone="warn">Outside its dates</StatusBadge> : <StatusBadge tone="success">Showing</StatusBadge>;
    return (
      <RowItem
        key={i.id}
        title={i.title_en}
        // On a phone the state sits under the title, so it does not squeeze the title into a narrow column
        // (review R2 m2); from `sm` it is beside it.
        description={<><span className="mb-1 flex sm:hidden">{stateBadge}</span>{kindLabel}{meta ? ` · ${meta}` : ""}</>}
        leading={(i.image_url || i.images?.[0]?.url)
          ? <img src={i.image_url || i.images[0].url} alt="" className="h-12 w-16 rounded-hec-sm object-cover" />
          : <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-hec-sm bg-hec-sunken text-hec-ink-soft" aria-hidden>
              {/* An icon per kind, never a word: the kind is already written in the line under the title. */}
              {(() => {
                const KindIcon = i.kind === "video" ? (i.video_source === "youtube" ? Youtube : Film) : KIND_ICON[i.kind] ?? Megaphone;
                return <KindIcon className="h-5 w-5" />;
              })()}
            </div>}
        trailing={<span className="hidden sm:inline-flex">{stateBadge}</span>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => toggle.mutate(i)} disabled={toggle.isPending}>
              {i.is_active ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />} {i.is_active ? "Hide from the screen" : "Show on the screen"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(i)}><Pencil className="h-4 w-4" aria-hidden /> Edit</Button>
            <Button size="sm" variant="destructive-quiet" onClick={() => setDeleting(i)}><Trash2 className="h-4 w-4" aria-hidden /> Delete</Button>
          </div>
        }
      />
    );
  };

  const media = items.filter((i) => i.kind === "album" || i.kind === "video");
  const rest = items.filter((i) => i.kind !== "album" && i.kind !== "video");

  return (
    <>
      <Section
        title="What is on the screen now"
        description="Each item plays as its own scene (news and events three at a time). Dated items show only between their dates."
        divided={false}
        action={<Button onClick={() => setEditing(blank())}><Plus className="h-4 w-4" aria-hidden /> Add to the screen</Button>}
      >
        {items.length === 0
          ? <EmptyState kind="none" title="Nothing added yet" body="The screen still plays the live leaderboards, champions, programmes and figures." />
          : rest.length === 0
            ? <EmptyState kind="none" compact title="No news, events, awards or photos added" body="Albums and videos are listed below." />
            : <RowList>{rest.map(renderRow)}</RowList>}
      </Section>
      <Section title="Albums and videos" description="Pictures are shrunk to TV size before upload. Videos play inside the display.">
        {media.length === 0
          ? <EmptyState kind="none" compact title="No albums or videos yet" />
          : <RowList>{media.map(renderRow)}</RowList>}
      </Section>
      {editing && <ItemDialog item={editing} students={students} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange(); }} />}
      <ConfirmDestructiveDialog
        open={deleting !== null}
        onOpenChange={(o) => { if (!o) setDeleting(null); }}
        title={`Delete "${deleting?.title_en ?? ""}"?`}
        description="It is removed from the reception screen for good. Hide it instead if you may want it again."
        keepLabel="Keep it"
        actionLabel="Delete it"
        busyLabel="Deleting..."
        onConfirm={() => { if (deleting) remove.mutate(deleting); }}
      />
    </>
  );
}

function ItemDialog({ item, students, onClose, onSaved }: { item: Partial<Item>; students: { id: string; full_name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Partial<Item>>(item);
  const [uploading, setUploading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const set = (k: keyof Item, v: any) => setF((x) => ({ ...x, [k]: v }));
  const kind = KINDS.find((k) => k.value === f.kind)!;

  // Pictures are shrunk to TV size in the browser first (src/lib/receptionMedia.ts).
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastPicked, setLastPicked] = useState<File | null>(null);
  const upload = async (picked: File) => {
    setUploading(true);
    setUploadError(null);
    setLastPicked(picked);
    try {
      set("image_url", await uploadPhotoForTv(picked));
    } catch (e: any) {
      setUploadError(e.message ?? "Upload failed.");
      toast.error(e.message ?? "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!f.title_en?.trim()) throw new Error("An English title is needed.");
      if (f.kind === "photo" && !f.image_url) throw new Error("A photo item needs an image.");
      if (f.kind === "award" && !f.student_id) throw new Error("Pick the student for this award.");
      if (f.kind === "album" && !(f.images?.length)) throw new Error("Add at least one picture to the album.");
      // 1 Dec 2026: "Sky 1's play" was uploaded as a video, the kind was then changed and the save dropped the
      // video without a word; the TV showed an empty Notice card. Never drop an uploaded video silently.
      if (f.kind !== "video" && f.video_source !== "youtube" && f.video_url)
        throw new Error("This item has an uploaded video that would be lost. Set the type back to Video to show it on the TV.");
      if (f.kind === "video") {
        if (f.video_source === "youtube" && !f.youtube_id) throw new Error("Paste the YouTube link.");
        if (f.video_source === "youtube" && !f.play_seconds) throw new Error("For a YouTube video, enter how many seconds to play (the TV cannot tell when it ends).");
        if (f.video_source !== "youtube" && !f.video_url) throw new Error(f.video_source === "drive" ? "Copy the video from Drive first." : "Upload the video first.");
      }
      const isVideo = f.kind === "video";
      const row = {
        kind: f.kind, title_en: f.title_en.trim(), title_vi: nullIfBlank(f.title_vi), body_en: nullIfBlank(f.body_en), body_vi: nullIfBlank(f.body_vi),
        stat_value: nullIfBlank(f.stat_value), image_url: f.image_url ?? null, student_id: f.kind === "award" ? f.student_id : null,
        starts_on: f.starts_on || null, ends_on: f.ends_on || null, sort_order: Number(f.sort_order) || 0, is_active: f.is_active ?? true,
        images: f.kind === "album" ? (f.images ?? []).map((m) => ({ url: m.url, caption: nullIfBlank(m.caption ?? null) })) : [],
        video_source: isVideo ? f.video_source : null,
        video_url: isVideo && f.video_source !== "youtube" ? f.video_url : null,
        youtube_id: isVideo && f.video_source === "youtube" ? f.youtube_id : null,
        source_url: isVideo ? nullIfBlank(f.source_url) : null,
        play_seconds: isVideo && f.play_seconds ? Number(f.play_seconds) : null,
        sound: isVideo ? !!f.sound : false,
        updated_at: new Date().toISOString(),
      };
      const { error } = f.id
        ? await db.from("reception_items").update(row).eq("id", f.id)
        : await db.from("reception_items").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved. The screen picks it up within 3 minutes."); onSaved(); },
    onError: (e: any) => toast.error(e.message),
  });

  const matches = students.filter((s) => s.full_name.toLowerCase().includes(studentSearch.toLowerCase())).slice(0, 50);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{f.id ? "Edit" : "Add to the screen"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={f.kind} onValueChange={(v) => set("kind", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{kind.hint}</p>
          </div>
          {f.kind === "award" && (
            <div className="space-y-1.5">
              <Label>Student</Label>
              <Input placeholder="Search a name…" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} />
              <Select value={f.student_id ?? ""} onValueChange={(v) => set("student_id", v)}>
                <SelectTrigger><SelectValue placeholder="Choose the student" /></SelectTrigger>
                <SelectContent>{matches.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Title (English)</Label><Input maxLength={120} value={f.title_en ?? ""} onChange={(e) => set("title_en", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Title (Tiếng Việt)</Label><Input maxLength={160} value={f.title_vi ?? ""} onChange={(e) => set("title_vi", e.target.value)} /></div>
          </div>
          {f.kind === "success" ? (
            <div className="space-y-1.5"><Label>The figure</Label><Input maxLength={24} placeholder="e.g. 21, 360+, 95%" value={f.stat_value ?? ""} onChange={(e) => set("stat_value", e.target.value)} /></div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Text (English)</Label><Textarea maxLength={600} rows={4} value={f.body_en ?? ""} onChange={(e) => set("body_en", e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Text (Tiếng Việt)</Label><Textarea maxLength={800} rows={4} value={f.body_vi ?? ""} onChange={(e) => set("body_vi", e.target.value)} /></div>
            </div>
          )}
          {f.kind === "album" && <AlbumEditor images={f.images ?? []} onChange={(v) => set("images", v)} />}
          {f.kind === "video" && <VideoEditor f={f} set={set} />}
          {f.kind !== "success" && f.kind !== "album" && f.kind !== "video" && (
            <div className="space-y-1.5">
              <Label>Image {f.kind === "photo" ? "" : "(optional)"}</Label>
              <div className="flex items-center gap-3">
                {f.image_url && <img src={f.image_url} alt="" className="h-20 w-32 rounded object-cover border" />}
                <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                <Button type="button" variant="outline" disabled={uploading} onClick={() => file.current?.click()}>
                  {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-1" />} {uploading ? "Shrinking and uploading..." : f.image_url ? "Replace the picture" : "Upload a picture"}
                </Button>
                {f.image_url && <Button type="button" variant="ghost" onClick={() => set("image_url", null)}>Remove the picture</Button>}
              </div>
              <p role="status" className="text-hec-small text-hec-ink-soft">
                {uploading ? "Shrinking the picture to TV size, then uploading it." : uploadError ? null : f.image_url ? "Picture saved. It shows on the screen once you save this item." : "No picture yet."}
              </p>
              {uploadError && !uploading && (
                <p role="alert" className="text-hec-small text-hec-danger">
                  Upload failed: {uploadError}{" "}
                  {lastPicked && <button type="button" className="font-medium underline underline-offset-2" onClick={() => upload(lastPicked)}>Try again</button>}
                </p>
              )}
              <p className="text-xs text-muted-foreground">Landscape photos look best (the screen is 16:9). Anyone with the link can open an uploaded image.</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5"><Label>{f.kind === "event" ? "Event date" : "Show from"}</Label><Input type="date" value={f.starts_on ?? ""} onChange={(e) => set("starts_on", e.target.value || null)} /></div>
            <div className="space-y-1.5"><Label>Show until</Label><Input type="date" value={f.ends_on ?? ""} onChange={(e) => set("ends_on", e.target.value || null)} /></div>
            <div className="space-y-1.5"><Label>Order</Label><Input type="number" value={f.sort_order ?? 0} onChange={(e) => set("sort_order", e.target.value)} /></div>
          </div>
          {f.kind === "event" && <p className="text-xs text-muted-foreground">An event shows from today until its "show until" date; the event date is printed on the card.</p>}
          <div className="flex items-center gap-2"><Switch checked={f.is_active ?? true} onCheckedChange={(v) => set("is_active", v)} /><Label>Show on the screen</Label></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || uploading}>{save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} {save.isPending ? "Saving..." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ album
function AlbumEditor({ images, onChange }: { images: AlbumImage[]; onChange: (v: AlbumImage[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const latest = useRef(images);
  latest.current = images;

  const [failed, setFailed] = useState<File[]>([]);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const addFiles = async (list: File[]) => {
    if (!list.length) return;
    if (images.length + list.length > 80) return toast.error("An album holds up to 80 pictures.");
    setBusy({ done: 0, total: list.length });
    setFailed([]);
    setSavedCount(null);
    const notSaved: File[] = [];
    let saved = 0;
    for (const file of list) {
      try {
        const url = await uploadPhotoForTv(file, "albums");
        latest.current = [...latest.current, { url, caption: "" }];
        onChange(latest.current);
        saved += 1;
      } catch (e: any) {
        notSaved.push(file);
        toast.error(e.message ?? `${file.name}: upload failed.`);
      }
      setBusy((b) => (b ? { ...b, done: b.done + 1 } : b));
    }
    setBusy(null);
    setFailed(notSaved);
    setSavedCount(saved);
  };
  const add = async (files: FileList | null) => {
    const list = Array.from(files ?? []);
    if (input.current) input.current.value = "";
    await addFiles(list);
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Pictures ({images.length})</Label>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={(e) => add(e.target.files)} />
        <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Images className="h-4 w-4 mr-1" />}
          {busy ? `Shrinking and uploading ${Math.min(busy.done + 1, busy.total)} of ${busy.total}` : "Add pictures"}
        </Button>
      </div>
      {busy && <Progress value={(busy.done / busy.total) * 100} aria-label="Album upload progress" />}
      <p role="status" className="text-hec-small text-hec-ink-soft">
        {!busy && savedCount !== null && savedCount > 0 ? `${savedCount} picture${savedCount === 1 ? "" : "s"} saved to the album. They show once you save this item.` : ""}
      </p>
      {failed.length > 0 && !busy && (
        <p role="alert" className="text-hec-small text-hec-danger">
          {failed.length} picture{failed.length === 1 ? "" : "s"} did not upload ({failed.map((x) => x.name).join(", ")}).{" "}
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => addFiles(failed)}>Try again</button>
        </p>
      )}
      {images.length === 0 && !busy && <p className="text-xs text-muted-foreground">Pick several pictures at once. They are shrunk to TV size before upload, so phone photos are fine.</p>}
      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {images.map((m, i) => (
          <div key={m.url} className="flex items-center gap-2 rounded border p-2">
            <img src={m.url} alt="" className="h-14 w-24 rounded object-cover" />
            <Input className="flex-1" maxLength={140} placeholder="Caption (optional)" value={m.caption ?? ""}
              onChange={(e) => onChange(images.map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))} />
            <Button type="button" size="icon" variant="ghost" title="Move earlier" aria-label={`Move picture ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
            <Button type="button" size="icon" variant="ghost" title="Move later" aria-label={`Move picture ${i + 1} later`} disabled={i === images.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
            <Button type="button" size="icon" variant="ghost" title="Remove from the album" aria-label={`Remove picture ${i + 1} from the album`} onClick={() => onChange(images.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Each picture shows for about 6 seconds with a slow pan; the album title and your captions show along the bottom.</p>
    </div>
  );
}

// ------------------------------------------------------------------ video
function VideoEditor({ f, set }: { f: Partial<Item>; set: (k: keyof Item, v: any) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [link, setLink] = useState(f.source_url ?? "");
  const [copying, setCopying] = useState(false);
  const source = (f.video_source ?? "upload") as VideoSource;

  const [videoError, setVideoError] = useState<string | null>(null);
  const [lastVideo, setLastVideo] = useState<File | null>(null);
  const pick = async (file?: File) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    setVideoError(null);
    setLastVideo(file);
    const ext = videoExt(file);
    if (!ext) return toast.error(`${file.name}: use an MP4, MOV (iPhone) or WebM video.`);
    if (file.size > MAX_VIDEO_BYTES) return toast.error(`${file.name} is ${Math.round(file.size / 1048576)} MB; the limit is 250 MB.`);
    setPct(0);
    try {
      const type = ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "video/mp4";
      const url = await uploadForTv(VIDEO_BUCKET, "uploads", file, type, ext, setPct);
      set("video_url", url);
      set("source_url", null);
      toast.success("Video uploaded.");
    } catch (e: any) {
      setVideoError(e.message ?? "Upload failed.");
      toast.error(e.message ?? "Upload failed.");
    } finally {
      setPct(null);
    }
  };

  const copyFromDrive = async () => {
    if (!looksLikeDriveLink(link)) return toast.error("Paste a Google Drive file link (drive.google.com/file/d/…).");
    setCopying(true);
    try {
      const { data, error } = await supabase.functions.invoke("reception-drive-import", { body: { link: link.trim() } });
      if (error) {
        let msg = error.message;
        try { msg = (await (error as any).context?.json?.())?.error ?? msg; } catch { /* keep the message */ }
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      set("video_url", data.url);
      set("source_url", link.trim());
      toast.success(`Copied from Drive${data.bytes ? ` (${Math.round(data.bytes / 1048576)} MB)` : ""}.`);
    } catch (e: any) {
      toast.error(e.message ?? "Could not copy the video from Drive.");
    } finally {
      setCopying(false);
    }
  };

  const setYoutube = (v: string) => {
    setLink(v);
    set("source_url", v.trim() || null);
    set("youtube_id", parseYoutubeId(v));
  };

  const choose = (v: VideoSource) => {
    if (v === source) return;
    set("video_source", v);
    set("video_url", null);
    set("youtube_id", null);
    set("source_url", null);
    setLink("");
  };

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={source === "upload" ? "default" : "outline"} onClick={() => choose("upload")}><Upload className="h-4 w-4 mr-1" /> Upload a file</Button>
        <Button type="button" size="sm" variant={source === "drive" ? "default" : "outline"} onClick={() => choose("drive")}><Film className="h-4 w-4 mr-1" /> Google Drive link</Button>
        {/* YouTube links are retired (owner, 16 Nov): the TV's YouTube app asks for a sign-in.
            Download your own videos from YouTube Studio and upload them instead. Shown only to edit an old one. */}
        {source === "youtube" && <Button type="button" size="sm" variant="default"><Youtube className="h-4 w-4 mr-1" /> YouTube link</Button>}
      </div>

      {source === "upload" && (
        <div className="space-y-2">
          <input ref={input} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <Button type="button" variant="outline" disabled={pct !== null} onClick={() => input.current?.click()}>
            {pct !== null ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
            {pct !== null ? `Uploading ${pct}%` : f.video_url ? "Replace the video" : "Choose a video"}
          </Button>
          {pct !== null && <Progress value={pct} aria-label="Video upload progress" />}
          <p role="status" className="text-hec-small text-hec-ink-soft">
            {pct !== null ? "Uploading. Keep this window open." : videoError ? "" : f.video_url ? "Video saved. It shows once you save this item." : ""}
          </p>
          {videoError && pct === null && (
            <p role="alert" className="text-hec-small text-hec-danger">
              Upload failed: {videoError}{" "}
              {lastVideo && <button type="button" className="font-medium underline underline-offset-2" onClick={() => pick(lastVideo)}>Try again</button>}
            </p>
          )}
          <p className="text-xs text-muted-foreground">MP4, iPhone MOV or WebM, up to 250 MB. Keep this window open until it reaches 100%. A video on HEC's YouTube channel: download it from YouTube Studio (Content › ⋮ › Download) and upload it here.</p>
        </div>
      )}

      {source === "drive" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input placeholder="https://drive.google.com/file/d/…" value={link} onChange={(e) => setLink(e.target.value)} />
            <Button type="button" onClick={copyFromDrive} disabled={copying}>{copying && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Copy video</Button>
          </div>
          <p className="text-xs text-muted-foreground">In Drive, set Share › General access to "Anyone with the link". The TV cannot run Drive's own player, so the video is copied into HEC once (up to 250 MB); a big file takes a minute or two.</p>
        </div>
      )}

      {source === "youtube" && (
        <div className="space-y-2">
          <Input placeholder="https://www.youtube.com/watch?v=…" value={link || f.source_url || ""} onChange={(e) => setYoutube(e.target.value)} />
          {(link || f.source_url) && !f.youtube_id && <p className="text-hec-small text-hec-danger">That is not a YouTube video link.</p>}
          <p className="text-xs text-muted-foreground">
            The TV's 2016 browser cannot play YouTube inside the display, so the helper on the centre's computer switches the TV to its YouTube app
            for this video, then brings the display back. YouTube videos take turns, one every few minutes (set under Screen).
          </p>
        </div>
      )}

      {f.video_url && source !== "youtube" && <video src={f.video_url} controls muted className="w-full max-h-56 rounded-hec-md bg-hec-ink" />}
      {f.youtube_id && source === "youtube" && <img src={`https://i.ytimg.com/vi/${f.youtube_id}/hqdefault.jpg`} alt="" className="w-full max-h-56 rounded object-cover" />}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Play for (seconds){source === "youtube" ? "" : " - blank plays to the end"}</Label>
          <Input type="number" min={5} max={3600} placeholder={source === "youtube" ? "e.g. 90" : "to the end"} value={f.play_seconds ?? ""}
            onChange={(e) => set("play_seconds", e.target.value ? Number(e.target.value) : null)} />
        </div>
        <div className="space-y-1.5">
          <Label>Sound</Label>
          <div className="flex items-center gap-2 h-10 text-sm">
            <Switch checked={!!f.sound} onCheckedChange={(v) => set("sound", v)} />
            {f.sound ? <><Volume2 className="h-4 w-4" /> Plays with sound</> : <><VolumeX className="h-4 w-4" /> Muted</>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ feedback
function FeedbackPanel({ feedback, onChange }: { feedback: Feedback[]; onChange: () => void }) {
  const set = useMutation({
    mutationFn: async ({ f, approve }: { f: Feedback; approve: boolean }) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await db.from("reception_feedback")
        .update(approve ? { approved_at: new Date().toISOString(), approved_by: u.user?.id ?? null } : { approved_at: null, approved_by: null })
        .eq("id", f.id);
      if (error) throw error;
    },
    onSuccess: onChange,
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (f: Feedback) => {
      const { error } = await db.from("reception_feedback").delete().eq("id", f.id);
      if (error) throw error;
    },
    onSuccess: onChange,
    onError: (e: any) => toast.error(e.message),
  });

  const [deleting, setDeleting] = useState<Feedback | null>(null);

  return (
    <Section
      // Focused (not tabbable) when the desk's "Review the messages" opens it: a screen reader hears its heading.
      id={FEEDBACK_PANEL_ID}
      tabIndex={-1}
      className="rounded-hec-sm focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
      title="Feedback from visitors"
      description="Visitors can send a message using the HEC feedback form. You can approve a message for the reception screen when its sender has agreed to share it."
      divided={false}
    >
      <Button asChild variant="outline" className="mb-4 min-h-hec-target">
        <Link to="/feedback" target="_blank" rel="noopener noreferrer">Open visitor feedback form<span className="sr-only"> (opens in a new tab)</span></Link>
      </Button>
      {feedback.length === 0
        ? <EmptyState kind="none" title="No feedback yet" body="Messages sent from the QR code on the screen appear here." />
        : (
          <ul className="divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface">
            {feedback.map((f) => (
              <li key={f.id} className="space-y-3 px-4 py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-hec-small">
                  <span className="text-hec-body font-medium text-hec-ink">{f.name || "No name"}</span>
                  <span className="text-hec-ink-soft">{f.relation}</span>
                  {f.rating ? (
                    <span className="flex items-center text-hec-brass" role="img" aria-label={`${f.rating} of 5 stars`}>
                      {Array.from({ length: f.rating }, (_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />)}
                    </span>
                  ) : null}
                  <time className="tabular-nums text-hec-ink-soft sm:ml-auto" dateTime={f.created_at}>{whenOf(f.created_at)?.stamp ?? f.created_at}</time>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!f.approved_at && <StatusBadge tone="neutral">Unread</StatusBadge>}
                  {f.may_show
                    ? <StatusBadge tone="neutral">Sender agreed to show it</StatusBadge>
                    : <StatusBadge tone="neutral">Private: the sender did not agree to show it</StatusBadge>}
                  {f.approved_at && (f.may_show ? <StatusBadge tone="success">On the screen</StatusBadge> : <StatusBadge tone="neutral">Read</StatusBadge>)}
                </div>
                <p className="whitespace-pre-wrap text-hec-body text-hec-ink">{f.message}</p>
                {f.contact && <p className="text-hec-small text-hec-ink-soft">Contact (for staff only): {f.contact}</p>}
                <div className="flex flex-wrap gap-2">
                  {f.approved_at
                    ? <Button size="sm" variant="outline" onClick={() => set.mutate({ f, approve: false })}>{f.may_show ? "Take off the screen" : "Mark unread"}</Button>
                    : <Button size="sm" onClick={() => set.mutate({ f, approve: true })}><CheckCircle2 className="h-4 w-4 mr-1" aria-hidden /> {f.may_show ? "Approve for the screen" : "Mark read"}</Button>}
                  <Button size="sm" variant="destructive-quiet" onClick={() => setDeleting(f)}><Trash2 className="h-4 w-4 mr-1" aria-hidden /> Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      <ConfirmDestructiveDialog
        open={deleting !== null}
        onOpenChange={(o) => { if (!o) setDeleting(null); }}
        title="Delete this feedback?"
        description="The message is removed for good, from this list and from the screen. This cannot be undone."
        keepLabel="Keep it"
        actionLabel="Delete it"
        busyLabel="Deleting..."
        onConfirm={() => { if (deleting) remove.mutate(deleting); }}
      />
    </Section>
  );
}

// ------------------------------------------------------------------ TV power
// The admin page cannot reach the TV, so a button leaves a command in
// reception_settings; the helper on the centre's computer picks it up within
// 20 seconds (scripts/reception-tv.mjs) and writes back what happened.
const COMMAND_LABEL: Record<string, string> = { on: "Turn on", off: "Turn off", show: "Show the display" };

function TvPowerCard({ settings, onChange }: { settings: Settings; onChange: () => void }) {
  const qc = useQueryClient();
  const installed = "tv_command" in settings || "helper_seen_at" in settings;
  const helperSeen = settings.helper_seen_at ? new Date(settings.helper_seen_at) : null;
  // 5 minutes: outside opening hours the ESP32 and the helper ask every 2 minutes (Supabase quota, 7 Dec 2026).
  const helperLive = !!helperSeen && Date.now() - helperSeen.getTime() < 5 * 60 * 1000;
  const at = settings.tv_command_at ? Date.parse(settings.tv_command_at) : 0;
  const done = settings.tv_command_done_at ? Date.parse(settings.tv_command_done_at) : 0;
  const pending = !!settings.tv_command && at > done && Date.now() - at < 15 * 60 * 1000;
  const expired = !!settings.tv_command && at > done && !pending;

  // While a command waits, look again every 4 s for the helper's answer.
  useQuery({
    queryKey: [...KEY, "power-poll", settings.tv_command_at],
    enabled: pending,
    refetchInterval: 4000,
    queryFn: async () => { await qc.invalidateQueries({ queryKey: [...KEY, "all"] }); return Date.now(); },
  });

  const send = useMutation({
    mutationFn: async (command: "on" | "off" | "show") => {
      const { error } = await db.from("reception_settings")
        .update({ tv_command: command, tv_command_at: new Date().toISOString(), tv_command_result: null })
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: (_d, c) => { toast.success(`${COMMAND_LABEL[c]}: sent to the reception computer.`); onChange(); },
    onError: (e: any) => toast.error(/tv_command|schema cache|column/i.test(e.message ?? "")
      ? "The power buttons are not installed yet: paste migration 20261121090000_reception_tv_commands.sql in Supabase."
      : e.message),
  });

  const [offOpen, setOffOpen] = useState(false);

  return (
    <Section
      title="Reception TV power"
      description="Switch the TV from here. The computer at the centre does it within about 20 seconds; it switches the TV on and off by itself at opening and closing times too."
      divided={false}
      action={
        <StatusBadge tone={helperLive ? "success" : "neutral"}>
          {helperLive
            ? "Reception computer connected"
            : helperSeen && whenOf(settings.helper_seen_at)
              ? `Reception computer last seen ${whenOf(settings.helper_seen_at)!.phrase}`
              : "Reception computer not connected"}
        </StatusBadge>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => send.mutate("on")} disabled={send.isPending || pending}><Power className="h-4 w-4 mr-1" aria-hidden /> Turn on</Button>
          <Button variant="outline" onClick={() => send.mutate("show")} disabled={send.isPending || pending}><MonitorPlay className="h-4 w-4 mr-1" aria-hidden /> Show the display</Button>
          <Button variant="outline" onClick={() => setOffOpen(true)} disabled={send.isPending || pending}>
            <PowerOff className="h-4 w-4 mr-1" aria-hidden /> Turn off
          </Button>
        </div>
        {!installed && <p className="text-hec-small text-hec-ink-soft">Not installed yet: paste migration 20261121090000_reception_tv_commands.sql in Supabase.</p>}
        {pending && (
          <p role="status" className="flex items-center gap-2 text-hec-small text-hec-ink"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {COMMAND_LABEL[settings.tv_command!]}: waiting for the reception computer{helperLive ? "…" : " (it has not checked in recently, so this may not happen)."}
          </p>
        )}
        {!pending && settings.tv_command_result && (
          <p className="text-hec-small text-hec-ink-soft">
            Last: {COMMAND_LABEL[settings.tv_command ?? ""] ?? settings.tv_command} · {settings.tv_command_result}
            {whenOf(settings.tv_command_done_at) ? ` (${whenOf(settings.tv_command_done_at)!.stamp})` : ""}
          </p>
        )}
        {expired && <p role="alert" className="text-hec-small text-hec-danger">The reception computer did not pick up the last command within 15 minutes. Check it is switched on and signed in.</p>}
        {installed && !helperLive && (
          <p className="text-hec-small text-hec-ink-soft">The buttons work while the computer at the centre is on and signed in (later, the Raspberry Pi).</p>
        )}
      </div>
      <ConfirmDestructiveDialog
        open={offOpen}
        onOpenChange={setOffOpen}
        title="Turn the reception TV off?"
        description="It stays off until its next opening time. Use Turn on to bring it back sooner."
        keepLabel="Keep it on"
        actionLabel="Turn it off"
        busyLabel="Sending..."
        onConfirm={() => { send.mutate("off"); }}
      />
    </Section>
  );
}

// ------------------------------------------------------------------ screen
function ScreenPanel({ settings, onChange }: { settings: Settings; onChange: () => void }) {
  const defaultFeedbackUrl = `${window.location.origin}/feedback`;
  const [f, setF] = useState({
    scene_seconds: settings.scene_seconds,
    sections: { ...Object.fromEntries(SECTIONS.map((s) => [s.key, !s.optIn])), ...(settings.sections ?? {}) } as Record<string, boolean>,
    feedback_url: settings.feedback_url ?? defaultFeedbackUrl,
    zalo_url: settings.zalo_url,
    google_review_url: settings.google_review_url,
    youtube_every_minutes: settings.youtube_every_minutes ?? 10,
  });
  const [showToken, setShowToken] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  // The full-screen link runs the display itself; the preview here follows the TV (#follow=1): it shows the scene
  // the TV last reported, not a loop of its own (owner, 3 Dec 2026: the preview was not what the TV showed).
  const previewUrl = `/reception-tv/index.html#token=${settings.display_token}`;
  const followUrl = `/reception-tv/index.html#token=${settings.display_token}&follow=1`;

  const save = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      for (const k of ["feedback_url", "zalo_url", "google_review_url"]) {
        if (k in patch && !/^https:\/\//.test(String(patch[k]))) throw new Error("Links must start with https://");
      }
      const { error } = await db.from("reception_settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved. The screen picks it up within 3 minutes."); onChange(); setPreviewKey((k) => k + 1); },
    onError: (e: any) => toast.error(e.message),
  });

  const [tokenOpen, setTokenOpen] = useState(false);

  return (
    <Section title="The screen and its link" description="Timing, sections, the three QR codes and the key the TV uses.">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4">
        <p className="min-w-0 flex-1 basis-60 text-hec-small text-hec-ink-soft">
          <span className="font-medium text-hec-ink">Visitor feedback form.</span> The page the feedback QR code opens. Open it to see what a visitor sees.
        </p>
        <Button asChild variant="outline" className="min-h-hec-target">
          <Link to="/feedback" target="_blank" rel="noopener noreferrer">Open the feedback form<ExternalLink className="ml-2 h-4 w-4" aria-hidden /><span className="sr-only"> (opens in a new tab)</span></Link>
        </Button>
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <div className="space-y-1.5">
            <Label htmlFor="rc-scene-seconds">Seconds per scene</Label>
            <Input id="rc-scene-seconds" type="number" min={6} max={120} value={f.scene_seconds} onChange={(e) => setF({ ...f, scene_seconds: Number(e.target.value) })} />
            <p className="text-hec-small text-hec-ink-soft">The leaderboard, programmes and feedback scenes stay a little longer.</p>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-hec-ink">Sections that play</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SECTIONS.map((s) => (
                <label key={s.key} className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
                  <Switch checked={s.optIn ? f.sections[s.key] === true : f.sections[s.key] !== false} onCheckedChange={(v) => setF({ ...f, sections: { ...f.sections, [s.key]: v } })} /> {s.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5"><Label htmlFor="rc-feedback-url">Feedback form link</Label><Input id="rc-feedback-url" value={f.feedback_url} onChange={(e) => setF({ ...f, feedback_url: e.target.value })} />
            <p className="text-hec-small text-hec-ink-soft">Normally {defaultFeedbackUrl}</p></div>
          <div className="space-y-1.5"><Label htmlFor="rc-zalo-url">Zalo link</Label><Input id="rc-zalo-url" value={f.zalo_url} onChange={(e) => setF({ ...f, zalo_url: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="rc-google-url">Google review link</Label><Input id="rc-google-url" value={f.google_review_url} onChange={(e) => setF({ ...f, google_review_url: e.target.value })} /></div>
          <Button onClick={() => save.mutate(f)} disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} {save.isPending ? "Saving..." : "Save settings"}</Button>

          <div className="space-y-2 border-t border-hec-line pt-6">
            <Label htmlFor="rc-token">Display token</Label>
            <p className="text-hec-small text-hec-ink-soft">The TV's key to the feed. It is built into the LG app when it is installed; changing it disconnects the TV until the app is reinstalled with the new one.</p>
            <Input id="rc-token" readOnly value={showToken ? settings.display_token : "•".repeat(24)} className="font-mono text-xs tabular-nums" />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setShowToken((s) => !s)}>{showToken ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />} {showToken ? "Hide the token" : "Show the token"}</Button>
              <Button variant="outline" onClick={() => { navigator.clipboard.writeText(settings.display_token); toast.success("Copied."); }}><Copy className="h-4 w-4" aria-hidden /> Copy the token</Button>
              <Button variant="outline" onClick={() => setTokenOpen(true)}><RefreshCw className="h-4 w-4" aria-hidden /> Make a new token</Button>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <NowOnTv />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-hec-h3 text-hec-ink">The TV's screen</h3>
              <p className="text-hec-small text-hec-ink-soft">Follows the TV: it changes when the TV changes scene. "Open full screen" runs the display in this browser instead.</p>
            </div>
            <Button variant="outline" asChild><a href={previewUrl} target="_blank" rel="noreferrer"><MonitorPlay className="h-4 w-4 mr-1" aria-hidden /> Open full screen</a></Button>
          </div>
          <div className="relative w-full overflow-hidden rounded-hec-md border border-hec-line bg-hec-ink" style={{ aspectRatio: "16 / 9" }}>
            <iframe key={previewKey} title="What the reception TV is showing" src={followUrl} className="absolute inset-0 h-full w-full" />
          </div>
        </div>
      </div>
      <ConfirmDestructiveDialog
        open={tokenOpen}
        onOpenChange={setTokenOpen}
        title="Make a new display token?"
        description="The TV stops updating until the app is reinstalled on it with the new token. The old token stops working at once."
        keepLabel="Keep the current token"
        actionLabel="Make a new token"
        busyLabel="Saving..."
        onConfirm={() => { save.mutate({ display_token: newToken() }); }}
      />
    </Section>
  );
}
