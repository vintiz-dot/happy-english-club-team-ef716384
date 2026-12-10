/**
 * /games-preview: the speaking games with no sign-in and nothing saved, for looking at how a game plays without
 * a child's account (the way /board-preview shows the class boards with made-up children).
 *
 *   ?book=od1 | od2 | od3 | rh3 | ielts   whose lessons the tasks come from (default od1)
 *   ?unit=5                               the unit in play (default: the first)
 *   ?typed=1                              no microphone: a text box plays the voice
 *   ?vi=1                                 the Vietnamese beneath the English
 *
 * The page reads nothing from the database and never asks the school's speech key: it listens with the
 * browser's own speech recognition (Chrome, Safari), or the text box. The record (coins, streak, each task's
 * box) lives in the page and is gone on reload.
 */
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Page, PageHeader } from "@/components/aurelia";
import { SpeakGames } from "@/components/speakGames/SpeakGames";
import { SpeakWords, T } from "@/components/speakGames/text";
import { CATALOG } from "@/lib/lessonDecks/catalog.generated";
import { bookLabel, type BookChoice } from "@/lib/lessonDecks/views";
import { memoryStore } from "@/lib/speakGames/api";
import { sw } from "@/lib/speakGames/copy";

const BOOKS: Record<string, { book: BookChoice; ages: string; name: string }> = {
  od1: { book: { curriculum: "oxford-discover-2e", level: 1 }, ages: "6-8", name: "Oxford Discover 1" },
  od2: { book: { curriculum: "oxford-discover-2e", level: 2 }, ages: "8-10", name: "Oxford Discover 2" },
  od3: { book: { curriculum: "oxford-discover-2e", level: 3 }, ages: "9-12", name: "Oxford Discover 3" },
  rh3: { book: { curriculum: "reach-higher", level: 3 }, ages: "9-12", name: "Reach Higher 3" },
  ielts: { book: { curriculum: "hec-ielts-sl", level: 1 }, ages: "13-16", name: "IELTS Year 1" },
};

export default function GamesPreview() {
  const [params] = useSearchParams();
  const key = params.get("book") && BOOKS[params.get("book")!] ? params.get("book")! : "od1";
  const chosen = BOOKS[key];
  const unit = Number(params.get("unit"));
  const typed = params.get("typed") === "1";
  const vi = params.get("vi") === "1";
  const store = useMemo(() => memoryStore({ coins: 40 }), []);
  // the unit in play: a deck of that unit stands for "what the teacher last presented"
  const deck = useMemo(() => {
    const entry = CATALOG.find((e) => e.curriculum === chosen.book.curriculum && e.level === chosen.book.level && e.unit === unit);
    return entry?.deckIds[0] ?? null;
  }, [chosen, unit]);
  const lead = sw("lead.child");

  return (
    <div className="min-h-screen bg-hec-paper py-6 text-hec-ink">
      <Page variant="workspace">
        <SpeakWords vi={vi}>
          <PageHeader eyebrow={`Preview · ${chosen.name}`} title={<T k="title" viClassName="font-sans" />} description={lead.en} />
          <SpeakGames
            key={`${key}:${unit}`} store={store} storeKey={`preview:${key}`} preview typed={typed} nowDeckId={deck}
            cls={{ id: `preview-${key}`, name: chosen.name, curriculum: bookLabel(chosen.book), ageRange: chosen.ages }}
          />
        </SpeakWords>
      </Page>
    </div>
  );
}
