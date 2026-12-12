/**
 * The three display boards with made-up children, for checking how a
 * board looks and moves without a class: /board-preview/star,
 * /board-preview/arcade, /board-preview/night.
 *
 * Every name here is invented, so the page needs no sign-in and reads
 * nothing from the database. `?live=1` awards a few made-up points every
 * four seconds, so the live count-up and "+N" can be watched; `?still=1`
 * shows the board with motion off, as a reduced-motion viewer sees it.
 */
import { lazy, useEffect, useMemo, useState, type ComponentType } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { BoardPlayer } from "@/components/leaderboard/remotion/BoardPlayer";
import { ObsidianBoard } from "@/components/leaderboard/ObsidianBoard";
import { BoardErrorBoundary } from "@/components/leaderboard/BoardErrorBoundary";
import {
  BOARD_CATEGORIES,
  colorFor,
  initialOf,
  shortNameOf,
  type BoardCategory,
  type BoardExtras,
  type BoardRow,
  type BoardStyle,
  type BoardViewProps,
} from "@/components/leaderboard/types";

const StarBoard = lazy(() => import("@/components/leaderboard/StarBoard").then((m) => ({ default: m.StarBoard })));
const HighScores = lazy(() => import("@/components/leaderboard/HighScores").then((m) => ({ default: m.HighScores })));
const NightLeague = lazy(() => import("@/components/leaderboard/NightLeague").then((m) => ({ default: m.NightLeague })));

const VIEWS: Record<Exclude<BoardStyle, "podium">, ComponentType<BoardViewProps>> = {
  star: StarBoard,
  arcade: HighScores,
  night: NightLeague,
};

const KIDS: Array<[string, string | null, number[]]> = [
  ["Linh Anh", "Sunny", [60, 25, 80, 50, 20, 30]],
  ["Minh Khoa", null, [50, 20, 70, 50, 40, 20]],
  ["Bao Ngoc", "Pearl", [40, 30, 60, 50, 10, 25]],
  ["Gia Huy", null, [45, 0, 55, 50, 30, 15]],
  ["Thu Trang", null, [30, 15, 50, 25, 20, 10]],
  ["Duc Anh", "Rocket", [20, 10, 45, 25, 0, 20]],
  ["Ha My", null, [25, 0, 30, 25, 10, 5]],
  ["Quang Minh", null, [10, 10, 25, 0, 5, 10]],
];

function buildRows(bonus: Record<string, number>, category: BoardCategory["key"] | null): BoardRow[] {
  const keys = BOARD_CATEGORIES.map((c) => c.key);
  const base = KIDS.map(([name, nickname, pts], i) => {
    const id = `demo-${i}`;
    const categories = Object.fromEntries(keys.map((k, j) => [k, pts[j] + (k === "participation" ? bonus[id] ?? 0 : 0)])) as BoardRow["categories"];
    const total = Object.values(categories).reduce((a, b) => a + b, 0);
    return { id, name, nickname, categories, points: category ? categories[category] : total };
  });
  const sorted = [...base].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let rank = 0;
  let prev = -1;
  const third = sorted[2]?.points ?? 0;
  return sorted.map((k, i) => {
    if (k.points !== prev) rank = i + 1;
    prev = k.points;
    const tied = sorted.filter((o) => o.points === k.points).length > 1;
    return {
      studentId: k.id,
      name: k.name,
      shortName: shortNameOf(k.name),
      nickname: k.nickname,
      initial: initialOf(k.name),
      rank,
      tied,
      points: k.points,
      level: 3 + ((k.points * 7) % 5),
      levelPct: (k.points * 13) % 100,
      categories: k.categories,
      toPodium: i < 3 ? 0 : Math.max(1, third - k.points + 1),
      color: colorFor(k.id),
    };
  });
}

function buildExtras(rows: BoardRow[]): BoardExtras {
  const pick = (r: BoardRow) => ({ studentId: r.studentId, name: r.name, color: r.color, initial: r.initial });
  return {
    climber: rows[3] ? { ...pick(rows[3]), gain: 45 } : null,
    streak: rows[1] ? { ...pick(rows[1]), days: 9 } : null,
    champions: BOARD_CATEGORIES.map((category) => {
      const best = [...rows].sort((a, b) => b.categories[category.key] - a.categories[category.key])[0];
      return { category, ...pick(best), points: best.categories[category.key] };
    }),
    ledgerAvailable: true,
  };
}

export default function BoardPreview() {
  const { style = "arcade" } = useParams<{ style: string }>();
  const [params] = useSearchParams();
  const live = params.get("live") === "1";
  const still = params.get("still") === "1";
  const [category, setCategory] = useState<BoardCategory["key"] | null>(null);
  const [revealKey, setRevealKey] = useState(0);
  const [bonus, setBonus] = useState<Record<string, number>>({});

  useEffect(() => {
    document.title = "Board preview · Happy English Club";
  }, []);

  // Made-up awards: a different child every four seconds, after the entrance.
  useEffect(() => {
    if (!live) return;
    let n = 0;
    const order = [4, 1, 6, 2, 0, 3];
    const id = window.setInterval(() => {
      const who = `demo-${order[n % order.length]}`;
      n += 1;
      setBonus((b) => ({ ...b, [who]: (b[who] ?? 0) + 5 * (1 + (n % 3)) }));
    }, 4000);
    return () => window.clearInterval(id);
  }, [live]);

  const rows = useMemo(() => buildRows(bonus, category), [bonus, category]);
  const extras = useMemo(() => buildExtras(rows), [rows]);

  if (style === "obsidian" || style === "podium") {
    const emptyPending = new Map<string, number>();
    const emptySelection = new Map<string, { id: string; name: string; avatarUrl?: string | null }>();
    return (
      <div className="min-h-screen overflow-y-auto bg-[#040509] p-3 sm:p-6">
        <div className="mx-auto max-w-5xl">
          <BoardErrorBoundary>
            <ObsidianBoard
              title="Jupiter Standings"
              periodLabel="December 2026"
              rows={rows}
              entries={[]}
              extras={extras}
              activeCategory={category}
              onCategoryChange={setCategory}
              classId="demo-class"
              canManagePoints={params.get("teacher") === "1"}
              currentStudentId={params.get("student") === "1" ? "demo-3" : undefined}
              isEconomyMode={false}
              economyCash={undefined}
              pendingByStudent={emptyPending}
              selectedStudents={emptySelection}
              onToggleSelect={() => {}}
              onOpenAnalytics={() => {}}
              onDemoAward={(id, amt) => setBonus((b) => ({ ...b, [id]: (b[id] ?? 0) + amt }))}
            />
          </BoardErrorBoundary>
        </div>
      </div>
    );
  }

  const View = VIEWS[style as keyof typeof VIEWS] ?? HighScores;

  const view: BoardViewProps = {
    title: "Jupiter",
    periodLabel: "December 2026",
    rows,
    extras,
    activeCategory: category,
    onCategoryChange: setCategory,
    revealKey,
    onReveal: () => setRevealKey((k) => k + 1),
    motion: !still,
  };

  return (
    <div className="fixed inset-0 bg-black">
      <BoardErrorBoundary>
        <BoardPlayer
          key={revealKey}
          style={(style in VIEWS ? style : "arcade") as BoardStyle}
          View={View}
          view={view}
          fullscreen
        />
      </BoardErrorBoundary>
    </div>
  );
}
