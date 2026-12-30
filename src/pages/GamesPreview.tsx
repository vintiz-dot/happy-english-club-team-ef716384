/**
 * /games-preview: the speaking games with no sign-in and nothing saved, for looking at how a game plays without
 * a child's account (the way /board-preview shows the class boards with made-up children).
 *
 *   ?book=od1 | od2 | od3 | rh3 | ielts   whose lessons the tasks come from (default od1)
 *   ?book=first                           the youngest classes' first words (photos; no lesson decks)
 *   ?unit=5                               the unit in play (default: the first)
 *   ?typed=1                              no microphone: a text box plays the voice
 *   ?vi=1                                 the Vietnamese beneath the English
 *
 * Team Showdown (the class game) is here too, with made-up children; the answers are judged by the two buttons
 * (or Y / N), as a teacher does in class, and nothing is saved.
 *
 * The page reads nothing from the database and never asks the school's speech key: it listens with the
 * browser's own speech recognition (Chrome, Safari), or the text box. The record (coins, streak, each task's
 * box) lives in the page and is gone on reload.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Page, PageHeader } from "@/components/aurelia";
import { SpeakGames } from "@/components/speakGames/SpeakGames";
import { TeamShowdown } from "@/components/speakGames/TeamShowdown";
import { BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import { START_SKILL } from "@/lib/speakGames/ladder";
import { readsAloud } from "@/lib/speakGames/level";
import { noEar } from "@/lib/speakGames/listen";
import { useClassBank } from "@/lib/speakGames/useClassBank";
import { SpeakWords, T } from "@/components/speakGames/text";
import { CATALOG } from "@/lib/lessonDecks/catalog.generated";
import { bookLabel, type BookChoice } from "@/lib/lessonDecks/views";
import { memoryStore } from "@/lib/speakGames/api";
import { previewPip } from "@/lib/speakGames/pip";
import { sw } from "@/lib/speakGames/copy";

const BOOKS: Record<string, { book: BookChoice | null; label?: string; ages: string; name: string }> = {
  // a class label with no decks, ages 5 to 6: the games fall back to the first words (wordSets.ts)
  first: { book: null, label: "Look 1", ages: "5-6", name: "First words (Stars, Stars 2, Mars)" },
  od1: { book: { curriculum: "oxford-discover-2e", level: 1 }, ages: "6-8", name: "Oxford Discover 1" },
  od2: { book: { curriculum: "oxford-discover-2e", level: 2 }, ages: "8-10", name: "Oxford Discover 2" },
  od3: { book: { curriculum: "oxford-discover-2e", level: 3 }, ages: "9-12", name: "Oxford Discover 3" },
  rh3: { book: { curriculum: "reach-higher", level: 3 }, ages: "9-12", name: "Reach Higher 3" },
  ielts: { book: { curriculum: "hec-ielts-sl", level: 1 }, ages: "13-16", name: "IELTS Year 1" },
};

// Invented names (the class boards' preview uses the same kind): no real child is shown here.
const KIDS = ["Linh Anh", "Minh Khoa", "Bao Ngoc", "Gia Huy", "Thu Trang", "Duc Anh", "Ha My", "Quang Minh"].map((name, i) => ({ id: `demo-${i}`, name, label: name }));

export default function GamesPreview() {
  const [params] = useSearchParams();
  const key = params.get("book") && BOOKS[params.get("book")!] ? params.get("book")! : "od1";
  const chosen = BOOKS[key];
  const unit = Number(params.get("unit"));
  const typed = params.get("typed") === "1";
  const vi = params.get("vi") === "1";
  const store = useMemo(() => memoryStore({ coins: 40 }), []);
  const pip = useMemo(() => previewPip(), []);
  // the unit in play: a deck of that unit stands for "what the teacher last presented"
  const deck = useMemo(() => {
    const entry = chosen.book && CATALOG.find((e) => e.curriculum === chosen.book!.curriculum && e.level === chosen.book!.level && e.unit === unit);
    return entry?.deckIds[0] ?? null;
  }, [chosen, unit]);
  const lead = sw("lead.child");
  const cls = useMemo(() => ({ id: `preview-${key}`, name: chosen.name, curriculum: chosen.book ? bookLabel(chosen.book) : chosen.label ?? null, ageRange: chosen.ages }), [key, chosen]);
  const book = useClassBank(cls, deck, null);
  const [showdown, setShowdown] = useState(false);
  const ear = useMemo(() => noEar(), []);

  if (showdown && book.status === "ready") {
    return (
      <SpeakWords vi={vi}>
        <TeamShowdown
          players={KIDS} bank={book.bank} skill={START_SKILL} focusUnit={book.focusUnit} readAloud={readsAloud(book.level)} ear={ear}
          onSave={async () => ({ saved: 0, skipped: 0 })} onClose={() => setShowdown(false)}
        />
      </SpeakWords>
    );
  }

  return (
    <div className="min-h-svh overflow-x-clip bg-hec-paper py-6 text-hec-ink">
      <Page variant="workspace">
        <SpeakWords vi={vi}>
          <PageHeader eyebrow={`Preview · ${chosen.name}`} title={<T k="title" viClassName="font-sans" />} description={lead.en} />
          <SpeakGames
            key={`${key}:${unit}`} store={store} pip={pip} storeKey={`preview:${key}`} preview typed={typed} nowDeckId={deck}
            cls={cls}
          />
          <p>
            <button type="button" className={BUTTON_SECONDARY} disabled={book.status !== "ready"} onClick={() => setShowdown(true)} data-showdown-preview>
              <T k="showdown.name" />
            </button>
          </p>
        </SpeakWords>
      </Page>
    </div>
  );
}
