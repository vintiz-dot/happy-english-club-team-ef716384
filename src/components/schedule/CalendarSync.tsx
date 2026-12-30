/**
 * "Lessons in your own calendar" (owner, 11 Dec 2026: "can you sync the school calendar with google or other types o
 * calendar like apple calendar?"). A person makes a link once; Google Calendar, Apple Calendar or Outlook then reads
 * it every few hours and shows their lessons and homework dates beside the rest of their life. Rules in
 * docs/agents/calendar-sync.md; the database side is 20261212030000_calendar_feeds.sql.
 *
 *   - "My link": the lessons of my own children, or the ones I teach (every lesson for an admin). Mine alone.
 *   - "A class's link" (teachers and admins): that class's lessons and whole-class homework dates, never a child's
 *     name, with a message ready to paste into the class's Zalo group.
 * A link is a secret address. Whoever made it can swap it for a new one (the old one stops) or stop it.
 *
 * `family` writes Vietnamese first with the English beneath and hides the class links. Nothing is drawn before the
 * migration is in.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Copy } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { IconSwap, TextSwap } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { OWN_HOSTS } from "@/lib/fileHost";
import { agoWords, classMessage, deviceOf, pageUrl } from "@/lib/calendarFeed/add";
import { feedAction, feedError, feedMissing, readMyFeeds, type ClassLink, type FeedAction, type FeedLink, type MyFeeds } from "@/lib/calendarFeed/api";
import { calendarName, type FeedLang } from "@/lib/calendarFeed/ics";
import { BUTTON, BUTTON_PARENT, ButtonWords, CalendarAddButtons, Line, type Words } from "./CalendarAddButtons";

const KEY = ["calendar-feeds", "mine"] as const;

const W = {
  title: { vi: "Lịch học trong lịch trên điện thoại", en: "Lessons in your own calendar" },
  intro: {
    vi: "Thêm lịch học và hạn nộp bài tập của con vào Lịch của iPhone, Google Calendar hoặc Outlook. Làm một lần; sau đó lịch tự cập nhật.",
    en: "Put your lessons and homework dates into Apple Calendar, Google Calendar or Outlook. You do it once; after that it keeps itself up to date.",
  },
  make: { vi: "Tạo đường dẫn lịch của tôi", en: "Make my calendar link" },
  secret: {
    vi: "Ai có đường dẫn này đều xem được các buổi học này. Nếu nó đến nhầm người, hãy tạo đường dẫn mới: đường cũ ngừng hoạt động.",
    en: "Anyone who has this link can see these lessons. If it reached the wrong person, make a new link: the old one stops working.",
  },
  reset: { vi: "Tạo đường dẫn mới", en: "Make a new link" },
  stop: { vi: "Ngừng đường dẫn", en: "Stop the link" },
  resetAsk: {
    vi: "Đường dẫn cũ sẽ ngừng hoạt động trên mọi máy đã thêm nó; cần thêm lại bằng đường mới.",
    en: "The old link stops on every device that added it; it has to be added again with the new one.",
  },
  stopAsk: {
    vi: "Lịch này sẽ không còn cập nhật trên các máy đã thêm nó.",
    en: "This calendar stops updating on every device that added it.",
  },
  yes: { vi: "Đồng ý", en: "Yes, do it" },
  no: { vi: "Giữ nguyên", en: "Keep it" },
  words: { vi: "Ngôn ngữ trong lịch", en: "Words in the calendar" },
} satisfies Record<string, Words>;

/** The school's own address for a link, except on a preview or a developer's machine, where the link must point back at it. */
function siteBase(): string | null {
  if (typeof window === "undefined") return null;
  return OWN_HOSTS.has(window.location.hostname) ? null : window.location.origin;
}

/** Whether a calendar app has read the link, and when: a badge for staff, a Vietnamese-first line for a family. */
function ReadBadge({ link, parent = false }: { link: FeedLink; parent?: boolean }) {
  const now = Date.now();
  const ago = agoWords(link.last_read_at, now);
  const en = ago ? `A calendar app read it ${ago}` : "Not added to a calendar yet";
  if (!parent) return <StatusBadge tone={ago ? "success" : "neutral"}>{en}</StatusBadge>;
  const vi = ago ? `Ứng dụng lịch đã đọc đường dẫn này ${agoWords(link.last_read_at, now, "vi")}` : "Chưa có ứng dụng lịch nào thêm đường dẫn này";
  return <p className="basis-full text-hec-small text-hec-ink-soft" data-calendar-read=""><Line w={{ vi, en }} parent /></p>;
}

function LinkTools({
  link, classId, parent, busy, run,
}: {
  link: FeedLink; classId: string | null; parent: boolean; busy: boolean;
  run: (classId: string | null, action: FeedAction, lang?: FeedLang) => void;
}) {
  const [ask, setAsk] = useState<"reset" | "stop" | null>(null);
  const id = `calendar-words-${classId ?? "mine"}`;
  const size = parent ? BUTTON_PARENT : BUTTON;
  return (
    <div className="space-y-3 border-t border-hec-line pt-3">
      <p className="text-hec-small text-hec-ink-soft"><Line w={W.secret} parent={parent} /></p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-hec-small text-hec-ink-soft">{parent ? `${W.words.vi} · ${W.words.en}` : W.words.en}</label>
        <select
          id={id} value={link.lang === "en" ? "en" : "vi"} disabled={busy}
          onChange={(e) => run(classId, "make", e.target.value === "en" ? "en" : "vi")}
          className={`min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-surface px-3 text-hec-body text-hec-ink ${FOCUS}`}
        >
          <option value="vi">Tiếng Việt</option>
          <option value="en">English</option>
        </select>
        <Button size="sm" variant="outline" className={size} disabled={busy} onClick={() => setAsk("reset")}><ButtonWords w={W.reset} parent={parent} /></Button>
        <Button size="sm" variant="outline" className={size} disabled={busy} onClick={() => setAsk("stop")}><ButtonWords w={W.stop} parent={parent} /></Button>
      </div>
      {ask ? (
        <div role="group" aria-label={ask === "reset" ? W.reset.en : W.stop.en} className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-3">
          <p className="text-hec-body text-hec-ink"><Line w={ask === "reset" ? W.resetAsk : W.stopAsk} parent={parent} /></p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className={size} disabled={busy} onClick={() => { run(classId, ask); setAsk(null); }}><ButtonWords w={W.yes} parent={parent} /></Button>
            <Button size="sm" variant="outline" className={size} onClick={() => setAsk(null)}><ButtonWords w={W.no} parent={parent} /></Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ClassLinks({ classes, busy, run }: { classes: ClassLink[]; busy: boolean; run: (classId: string | null, action: FeedAction, lang?: FeedLang) => void }) {
  const [picked, setPicked] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const cls = classes.find((c) => c.id === picked) ?? null;
  const site = siteBase();
  return (
    <div className="space-y-3 border-t border-hec-line pt-4">
      <div className="space-y-1">
        <h3 className="text-hec-body font-medium text-hec-ink">A link for a whole class</h3>
        <p className="text-hec-small text-hec-ink-soft">
          For the class's Zalo group. It shows that class's lessons and the homework set for the whole class, and never a child's name. Parents need no account.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="calendar-class" className="sr-only">Class</label>
        <select
          id="calendar-class" value={picked} onChange={(e) => { setPicked(e.target.value); setCopied(false); }}
          className={`min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-surface px-3 text-hec-body text-hec-ink ${FOCUS}`}
        >
          <option value="">Choose a class</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.token ? " (has a link)" : ""}</option>)}
        </select>
        {cls && !cls.token ? (
          <Button className="min-h-hec-target" disabled={busy} onClick={() => run(cls.id, "make", "vi")}>Make {cls.name}'s link</Button>
        ) : null}
        {cls?.token ? <ReadBadge link={cls} /> : null}
      </div>
      {cls?.token ? (
        <div className="space-y-3">
          <pre className="whitespace-pre-wrap break-words rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-3 font-sans text-hec-small text-hec-ink" data-calendar-class-message="">
            {classMessage(cls.name, cls.token, site)}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-hec-target" onClick={async () => {
              try { await navigator.clipboard.writeText(classMessage(cls.name, cls.token ?? "", site)); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
            }}>
              <IconSwap stateKey={copied}>
                {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              </IconSwap>
              <TextSwap stateKey={copied ? "copied" : "copy"} live>
                {copied ? "Copied" : "Copy the message for Zalo"}
              </TextSwap>
            </Button>
            <Button asChild variant="outline" className="min-h-hec-target">
              <a href={pageUrl(cls.token, site)} target="_blank" rel="noopener noreferrer">See the page parents open</a>
            </Button>
          </div>
          <LinkTools link={cls} classId={cls.id} parent={false} busy={busy} run={run} />
        </div>
      ) : null}
    </div>
  );
}

export function CalendarSync({ family = false }: { family?: boolean }) {
  const qc = useQueryClient();
  const feeds = useQuery({
    queryKey: KEY, retry: false, staleTime: 30_000,
    queryFn: async (): Promise<MyFeeds | null> => {
      try { return await readMyFeeds(); } catch (e) { if (feedMissing(e)) return null; throw e; }
    },
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const data = feeds.data;
  if (!data) return null;

  const run = async (classId: string | null, action: FeedAction, lang?: FeedLang) => {
    setBusy(true);
    setNote(null);
    try {
      await feedAction(classId, action, lang ?? null);
    } catch (e) {
      setNote(feedError(e));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: KEY });
    }
  };

  const mine = data.mine?.token ? data.mine : null;
  const device = deviceOf(typeof navigator === "undefined" ? "" : navigator.userAgent);
  const myLang: FeedLang = family ? "vi" : "en";

  return (
    <Surface as="section" padding="lg" aria-labelledby="calendar-sync-title" className="space-y-4" data-calendar-sync="">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="calendar-sync-title" className="flex items-center gap-2 font-display text-hec-h3 font-medium text-hec-ink">
          <CalendarClock aria-hidden="true" className="h-5 w-5 shrink-0" />
          <Line w={W.title} parent={family} />
        </h2>
        {mine ? <ReadBadge link={mine} parent={family} /> : null}
      </div>
      <p className="text-hec-body text-hec-ink"><Line w={W.intro} parent={family} /></p>
      {mine ? (
        <>
          <CalendarAddButtons token={mine.token ?? ""} name={calendarName({ kind: "user", lang: mine.lang ?? myLang })} device={device} parent={family} site={siteBase()} />
          <LinkTools link={mine} classId={null} parent={family} busy={busy} run={run} />
        </>
      ) : (
        <Button className={family ? BUTTON_PARENT : BUTTON} disabled={busy} onClick={() => run(null, "make", myLang)}>
          <ButtonWords w={W.make} parent={family} />
        </Button>
      )}
      {!family && data.classes.length > 0 ? <ClassLinks classes={data.classes} busy={busy} run={run} /> : null}
      {note ? <p role="alert" className="text-hec-small text-hec-danger">{note}</p> : null}
    </Surface>
  );
}
