// Run with node scripts/pgtest/student-home-three.test.mjs.
//
// The child's home is three things (the UX check "What the HEC app needs next"; owner, 12 Dec 2026: "implement any
// fixes"): the next thing, the game the teacher set for home, and the child's stars with the class wallet, plus
// (owner, 21 Dec 2026) the full class leaderboard for each enrolled class on Grades 2+ (young, junior, teen). Early
// years (pre-school and Grade 1) keep the class stars line. What left the home stays on Me > Achievements (MeMore.tsx),
// by band, without duplicating the class leaderboards.
//
// Part 1 draws the four real homes and the real MeMore with every part replaced by a marker, and reads the ORDER of
// the markers: what is on each home, what is not, and that every part that left a home is drawn on Me for that band
// (age decides form, never access: brief E2). Part 2 draws the real NextThing and the real greeting: the older bands'
// "All homework" link (the list "Also open" left the home), the finish line naming the next class in every band but
// the youngest, and the sentence that used to say "7 things are open." saying what is open. Made-up ids; no database.
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const srcRoot = resolve(repo, "src");
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "https://fixture.test/student/dashboard",
  pretendToBeVisual: true,
});
for (const name of [
  "window", "document", "navigator", "localStorage", "HTMLElement", "Element", "Node", "NodeFilter", "Text",
  "DocumentFragment", "SVGElement", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
  "Event", "CustomEvent", "KeyboardEvent", "MouseEvent", "FocusEvent",
]) {
  if (dom.window[name] !== undefined) {
    Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
  }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { createRoot } = require("react-dom/client");
const { MemoryRouter } = require("react-router-dom");
const el = React.createElement;
const rootEl = document.getElementById("root");
const root = createRoot(rootEl);
let renders = 0;
/** Draws one tree from scratch (a new router each time, so no state is carried over) and gives the page's HTML. */
async function html(node) {
  renders += 1;
  await React.act(async () => root.render(el(MemoryRouter, { key: renders }, node)));
  return rootEl.innerHTML;
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// The band and the games the stubs answer with: set before each render.
globalThis.homeThree = { band: "junior", games: [] };

/** One bundle of real modules, with the listed ones replaced. A relative import inside src is matched by its "@/" name. */
async function bundleOf(entry, replacements, name) {
  const map = new Map(Object.entries(replacements));
  const out = await build({
    absWorkingDir: repo,
    stdin: { contents: entry, resolveDir: repo },
    jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
    define: { "import.meta.env": "{}" }, logLevel: "silent",
    plugins: [{ name: "home-three-fixtures", setup(builder) {
      builder.onResolve({ filter: /^(@\/|\.{1,2}\/)/ }, ({ path, importer, resolveDir, namespace }) => {
        let key = null;
        if (path.startsWith("@/")) key = path;
        else if (importer && namespace === "file") {
          const abs = resolve(dirname(importer), path);
          if (abs.startsWith(srcRoot + sep)) key = "@/" + relative(srcRoot, abs).split(sep).join("/");
        }
        if (key && map.has(key)) return { path: key, namespace: "fixture" };
        if (path.startsWith("@/")) return builder.resolve(resolve(srcRoot, path.slice(2)), { resolveDir, kind: "import-statement" });
        return undefined;
      });
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: map.get(path), loader: "jsx", resolveDir: repo }));
    } }],
  });
  const directory = mkdtempSync(join(repo, "node_modules", ".home-three-"));
  const modulePath = join(directory, `${name}.cjs`);
  writeFileSync(modulePath, out.outputFiles[0].contents);
  try {
    return require(modulePath);
  } finally {
    unlinkSync(modulePath);
    rmdirSync(directory);
  }
}

const BAND = `export const useAgeBand = () => {
  const band = globalThis.homeThree.band;
  return { band, viBeneath: band === "early" || band === "young" };
};`;
const SHARED = {
  "@/hooks/useAgeBand": BAND,
  "@/components/lessonDecks/speech": "export const useSpeech = () => ({ speak() {}, supported: true });",
  "@/components/student/looking/PageError": "export const PageError = () => <i data-part='error' />;",
  "@/components/student/home/DrawOncePerDay": "export const DrawOncePerDay = ({ children }) => <>{children}</>;",
};

// ---- Part 1: what each home draws, and what Me draws --------------------------------------------------------------
const homes = await bundleOf(
  `export { EarlyHome } from "@/components/student/home/EarlyHome";
   export { YoungHome } from "@/components/student/home/YoungHome";
   export { JuniorHome } from "@/components/student/home/JuniorHome";
   export { TeenHome } from "@/components/student/home/TeenHome";
   export { MeMore } from "@/components/student/home/MeMore";`,
  {
    ...SHARED,
    "@/components/student/MascotCompanion": "export const MascotCompanion = () => <i data-part='pip' />;",
    "@/components/student/home/HomeGreeting":
      "export const HomeGreeting = ({ band, leading, below, trailing }) => <div data-part='greeting' data-band={band}>{leading}{below}{trailing}</div>;",
    "@/components/student/home/NextThing":
      "export const NextThing = ({ band, gameWaiting }) => <i data-part='next-thing' data-band={band} data-game-waiting={String(!!gameWaiting)} />;",
    "@/components/student/home/HomeGames": `
      export const useHomeGames = () => globalThis.homeThree.games;
      export const HomeGameCard = ({ lines, band }) => (lines.length ? <i data-part='game-card' data-band={band} /> : null);
      export const HomeGameDoor = ({ lines }) => (lines.length ? <i data-part='game-door' /> : null);`,
    "@/components/student/home/ClassWallets": "export const ClassWallets = ({ enrolledClasses }) => <i data-part='wallets' data-classes={String(enrolledClasses.length)} />;",
    "@/components/student/home/ClassBlocks": "export const ClassBlocks = ({ band }) => <i data-part='class' data-band={band} />;",
    "@/components/student/home/WeekStrip":
      "export const WeekStrip = ({ children, best, big, bare }) => <div data-part='week-strip' data-best={best === undefined ? '' : String(best)} data-big={String(!!big)} data-bare={String(!!bare)}>{children}</div>;",
    "@/components/student/home/WeekPath": "export const WeekPath = () => <i data-part='week-path' />;",
    "@/components/student/home/BadgeShelf": "export const BadgeShelf = () => <i data-part='badges' />;",
    "@/components/student/home/ProgressPanel": `
      export const ProgressRing = ({ band }) => <i data-part='ring' data-band={band} />;
      export const LevelJourney = ({ band }) => <i data-part='level-journey' data-band={band} />;`,
    "@/components/student/home/StarJar": "export const StarJar = () => <i data-part='stars' />;",
    "@/components/student/home/SoundToggle": "export const SoundToggle = () => <i data-part='sound' />;",
    "@/components/student/DailyChallengesCard": "export const DailyChallengesCard = ({ bare }) => <i data-part='challenges' data-bare={String(!!bare)} />;",
    "@/components/student/StudentClassLeaderboard": "export const StudentClassLeaderboard = ({ classId }) => <i data-part='class-board' data-class={classId} />;",
    "@/components/student/LessonOverviewsCard": "export const LessonOverviewsCard = () => <i data-part='recent-lessons' />;",
    "@/components/student/StudentWallet": "export const StudentWallet = () => <i data-part='wallet-one' />;",
    "@/components/fx/InkRing": "export const InkRing = ({ children }) => <span data-part='level-ring'>{children}</span>;",
  },
  "homes",
);

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const hw = (n, over = {}) => ({ id: `hw-${n}`, title: `Reading log ${n}`, due_date: day(4 + n), submission_type: "text", classes: { name: "Class A" }, ...over });
const CLASSES = [
  { id: "en-1", classes: { id: "class-a", name: "Class A", economy_mode: true, points_to_cash_rate: 50 } },
  { id: "en-2", classes: { id: "class-b", name: "Class B", economy_mode: false } },
];
/** A child with `open` pieces of homework, a lesson in three days, a streak, a level and two classes. */
function homeData(open = 7, over = {}) {
  const pending = Array.from({ length: open }, (_, i) => hw(i + 1));
  return {
    studentId: "kid-1", userId: "user-1", fullName: "Nguyen Anh", firstName: "Anh",
    level: 4, levelReady: true, levelAnswered: true, levelError: false, currentXp: 120, nextLevelXp: 300, progress: 40, totalXp: 420,
    streak: 3, longestStreak: 12, weekActivity: [true, true, false, false, false, false, false],
    streakReady: true, streakFailed: false, streakRetrying: false, onRetryStreak() {},
    homework: { loading: false, error: false, fetching: false, ready: true, todo: open, next: pending[0] ?? null, pending, groups: { late: [], next: pending, done: [] }, all: pending },
    sessions: [{ id: "s-1", date: day(3), start_time: "17:30:00", status: "Scheduled", classes: { name: "Class A" } }],
    enrolledClasses: CLASSES, isMonitor: false,
    challenges: [{ id: "ch-1" }, { id: "ch-2" }],
    achievement: { homeworkCompleted: 2, perfectWeeks: 0, classesAttended: 9 },
    featuredBadgeId: null, onFeatureBadge() {}, onOpenHomework() {}, onRetryHomework() {}, onEditProfile() {},
    classPoints: () => 420, classPointsFailed: false,
    achievementAnswered: true, achievementError: false, achievementRetrying: false, onRetryAchievement() {},
    ...over,
  };
}
const GAME = [{ key: "a-1", game: "lane_dash", name: "Hushbreakers: Lane Dash", classId: "class-a", set: "Unit 5: animals", dueOn: day(5), played: false }];
const draw = (Component, band, data, games = []) => {
  globalThis.homeThree = { band, games };
  return html(el(Component, { data }));
};
const parts = (html) => [...html.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]);
const has = (html, part) => parts(html).includes(part);
/** The parts in the order `names` gives, each found after the one before it. */
const inOrder = (html, names) => {
  let from = 0;
  return names.every((name) => {
    const at = html.indexOf(name, from);
    if (at < 0) return false;
    from = at + name.length;
    return true;
  });
};
const JOURNEY = 'href="/student/journey"';
const ACHIEVEMENTS = 'href="/student/dashboard?tab=achievements"';

console.log("Grades 4 to 6 (junior): the next thing, the teacher's game, progress, wallets, and class leaderboards");
{
  const page = await draw(homes.JuniorHome, "junior", homeData());
  eq("the parts, in order: greeting with Pip, the next thing, the level ring, the class wallets, the class boards",
    parts(page), ["greeting", "pip", "next-thing", "ring", "wallets", "class-board", "class-board"]);
  ok("the boards are the child's two classes, under one Leaderboard heading",
    /Leaderboard/.test(page) && /data-class="class-a"/.test(page) && /data-class="class-b"/.test(page));
  ok("My journey and Achievements are the two links under the ring, before the wallets",
    inOrder(page, ['data-part="ring"', JOURNEY, ACHIEVEMENTS, 'data-part="wallets"', 'data-part="class-board"']));
  ok("none of what stayed on Me: the other work, the coming lessons, the challenges, the level journey, the week, the compact class block",
    !/Also open|Up next/.test(page) && ["challenges", "level-journey", "week-strip", "class", "week-path", "badges"].every((p) => !has(page, p)));
  ok("with no game set the next thing is not told a game waits, and no game card is drawn",
    /data-part="next-thing" data-band="junior" data-game-waiting="false"/.test(page) && !has(page, "game-card"));
  const withGame = await draw(homes.JuniorHome, "junior", homeData(), GAME);
  eq("a game the teacher set for home follows the next thing", parts(withGame), ["greeting", "pip", "next-thing", "game-card", "ring", "wallets", "class-board", "class-board"]);
  ok("and the next thing knows it waits (so the home never says all done over it)", /data-game-waiting="true"/.test(withGame));
  const empty = await draw(homes.JuniorHome, "junior", homeData(7, { enrolledClasses: [] }));
  ok("a child in no class: no empty Leaderboard heading or board", !/Leaderboard/.test(empty) && !has(empty, "class-board"));
  const duped = await draw(homes.JuniorHome, "junior", homeData(7, { enrolledClasses: [...CLASSES, { id: "en-3", classes: { id: "class-a", name: "Class A" } }] }));
  eq("duplicate enrollment rows for one class draw that board once", duped.match(/data-class="class-a"/g)?.length ?? 0, 1);
}

console.log("Grade 7 and above (teen): the same home with the full class leaderboards");
{
  const page = await draw(homes.TeenHome, "teen", homeData());
  eq("the parts, in order", parts(page), ["greeting", "pip", "next-thing", "ring", "wallets", "class-board", "class-board"]);
  ok("My journey and Achievements under the ring, before wallets and leaderboards",
    inOrder(page, ['data-part="ring"', JOURNEY, ACHIEVEMENTS, 'data-part="wallets"', 'data-part="class-board"']));
  ok("the boards are the child's two classes, under one Leaderboard heading",
    /Leaderboard/.test(page) && /data-class="class-a"/.test(page) && /data-class="class-b"/.test(page));
  ok("the week, the level journey and the recent lessons are not on the home",
    !/aria-pressed/.test(page) && ["week-strip", "level-journey", "recent-lessons", "wallet-one", "class"].every((p) => !has(page, p)) && !/Also open|Up next/.test(page));
  ok("the class wallets are given every enrolled class (the wallet stays on the home in every band)", /data-part="wallets" data-classes="2"/.test(page));
  eq("with a game from the teacher", parts(await draw(homes.TeenHome, "teen", homeData(), GAME)), ["greeting", "pip", "next-thing", "game-card", "ring", "wallets", "class-board", "class-board"]);
}

console.log("Grades 2 and 3 (young): the next thing, the teacher's game, the stars, and class leaderboards");
{
  const page = await draw(homes.YoungHome, "young", homeData());
  eq("the parts, in order: greeting with the level ribbon, Pip beside the next thing, the week's stickers, the wallets, the class boards",
    parts(page), ["greeting", "level-ring", "sound", "pip", "next-thing", "week-strip", "wallets", "class-board", "class-board"]);
  ok("the week's stickers keep the best run as a quiet fact", /data-part="week-strip" data-best="12"/.test(page));
  ok("the leaderboards show English and Vietnamese beneath on young", /Leaderboard/.test(page) && /Bảng xếp hạng/.test(page));
  ok("the week's path, the badge shelf and the compact class block are not on the home", ["week-path", "badges", "class"].every((p) => !has(page, p)));
  eq("with a game from the teacher", parts(await draw(homes.YoungHome, "young", homeData(), GAME)),
    ["greeting", "level-ring", "sound", "pip", "next-thing", "game-card", "week-strip", "wallets", "class-board", "class-board"]);
}

console.log("Pre-school and Grade 1 (early): three doors, as before");
{
  const video = homeData(2);
  video.homework.all = [hw(1, { submission_type: "video" }), hw(2)];
  const page = await draw(homes.EarlyHome, "early", video, GAME);
  eq("the parts, in order: the next thing, the game door, the stars, the week, the class line, the wallets",
    parts(page), ["greeting", "pip", "sound", "next-thing", "game-door", "stars", "week-strip", "class", "wallets"]);
  ok("Make my video is a door when there is video homework, between the game and the stars",
    inOrder(page, ['data-part="game-door"', 'href="/student/record"', 'data-part="stars"']));
  ok("without video homework that door is not drawn", !/href="\/student\/record"/.test(await draw(homes.EarlyHome, "early", homeData(2))));
}

console.log("Me > Achievements holds what left the home, by band (without duplicating the leaderboards)");
{
  eq("early: nothing (its home kept everything)", await draw(homes.MeMore, "early", homeData()), "");
  const young = await draw(homes.MeMore, "young", homeData());
  eq("young: the week's path only (the leaderboards are on the home)", parts(young), ["week-path"]);

  const junior = await draw(homes.MeMore, "junior", homeData());
  eq("junior: the week, the challenges, the level journey (the leaderboards are on the home)", parts(junior), ["week-strip", "challenges", "level-journey"]);
  ok("the streak is said in the week's card: N days in a row, and the best run", /data-part="week-strip"[^>]*>.*3 days in a row.*Best: 12 days/s.test(junior));
  ok("the week and the challenges are cards here (not the bare forms of the old progress column)",
    /data-part="week-strip" data-best="" data-big="false" data-bare="false"/.test(junior) && /data-part="challenges" data-bare="false"/.test(junior));
  ok("no challenge today: that card is not drawn", !has(await draw(homes.MeMore, "junior", homeData(7, { challenges: [] })), "challenges"));
  const noLevel = [await draw(homes.MeMore, "junior", homeData(7, { levelError: true })), await draw(homes.MeMore, "junior", homeData(7, { levelReady: false }))];
  ok("the level could not be read, or is not read yet: no level journey made up", noLevel.every((page) => !has(page, "level-journey")));
  ok("after a break the week says welcome back, never that a streak was lost",
    /Welcome back\. Your best is 12 days\./.test(await draw(homes.MeMore, "junior", homeData(7, { streak: 0 }))));

  const teen = await draw(homes.MeMore, "teen", homeData());
  eq("teen: the week and the level journey (the leaderboards are on the home)", parts(teen), ["week-strip", "level-journey"]);
  ok("a teenager gets no daily challenges, no wallet and no duplicate leaderboard here",
    !has(teen, "challenges") && !has(teen, "wallets") && !has(teen, "wallet-one") && !has(teen, "class-board"));
}

console.log("nothing a child could see is lost: every part that left a home is on Me for that band");
{
  const moved = { young: ["week-path"], junior: ["week-strip", "challenges", "level-journey"], teen: ["week-strip", "level-journey"] };
  const HOME = { young: homes.YoungHome, junior: homes.JuniorHome, teen: homes.TeenHome };
  for (const [band, names] of Object.entries(moved)) {
    const home = parts(await draw(HOME[band], band, homeData()));
    const me = parts(await draw(homes.MeMore, band, homeData()));
    ok(`${band}: ${names.join(", ")} are on Me and not on the home`, names.every((n) => me.includes(n) && !home.includes(n)), `home ${home.join(" ")} | me ${me.join(" ")}`);
  }
  // the young home keeps the week's stickers (its stars); the path of the week is what moved
  ok("young: the stickers stay on the home, the path is on Me",
    has(await draw(homes.YoungHome, "young", homeData()), "week-strip") && !has(await draw(homes.MeMore, "young", homeData()), "week-strip"));
}

// ---- Part 2: the real next thing and the real greeting -------------------------------------------------------------
const real = await bundleOf(
  `export { NextThing } from "@/components/student/home/NextThing";
   export { HomeGreeting } from "@/components/student/home/HomeGreeting";
   export { studentCopy } from "@/lib/copy/student";`,
  {
    ...SHARED,
    "@/components/fx/Welcome": "export const Welcome = ({ lines, children }) => <div data-part='welcome'><h1>{lines}</h1>{children}</div>;",
    "@/components/fx/Seal": "export const Seal = () => <i data-part='seal' />;",
    "@/components/fx/InkCheck": "export const InkCheck = () => <i data-part='tick' />;",
  },
  "next-thing",
);
const drawNext = (band, data, gameWaiting = false) => {
  globalThis.homeThree = { band, games: [] };
  return html(el(real.NextThing, { data, band, gameWaiting }));
};
const drawGreeting = (band, data) => {
  globalThis.homeThree = { band, games: [] };
  return html(el(real.HomeGreeting, { data, band }));
};
const BANDS = ["early", "young", "junior", "teen"];
/** One drawing per band, in order. */
const perBand = async (drawOne) => {
  const out = {};
  for (const band of BANDS) out[band] = await drawOne(band);
  return out;
};
const ALL = /<a[^>]*href="\/student\/assignments"[^>]*>(?:(?!<\/a>).)*All homework/s;

console.log("the next thing: the rest of the open homework is one link away");
{
  const junior = await drawNext("junior", homeData(7));
  ok("junior with more homework open: the card opens the next piece", /href="\/student\/assignments\?homework=hw-1"/.test(junior) && /Open my homework/.test(junior));
  ok("and ends with All homework, a link to the homework page", ALL.test(junior));
  ok("teen the same", ALL.test(await drawNext("teen", homeData(3))));
  ok("only one piece open: no All homework link (there is nothing more to list)",
    !ALL.test(await drawNext("junior", homeData(1))) && !ALL.test(await drawNext("teen", homeData(1))));
  const young = await drawNext("young", homeData(7));
  ok("young: the card says how many more, in both languages, and has no second link",
    /6 more pieces of homework to do/.test(young) && /Còn 6 bài tập nữa/.test(young) && !ALL.test(young));
  ok("young with two open: 1 more piece", /1 more piece of homework to do/.test(await drawNext("young", homeData(2))));
  const early = await drawNext("early", homeData(7));
  ok("early: one piece at a time, no count and no list", !/more piece/.test(early) && !ALL.test(early));
  const cards = await perBand((band) => drawNext(band, homeData(7)));
  ok("no card says things are open any more", BANDS.every((b) => !/things? (is|are) open/.test(cards[b])));
}

console.log("the finish line names the next class (Up next left the home)");
{
  const done = homeData(0);
  const when = /Next class: \w{3} \d{1,2} \w{3} 17:30/;
  const finish = await perBand((band) => drawNext(band, done));
  ok("junior: Nothing left today, and the next class", /Nothing left today\./.test(finish.junior) && when.test(finish.junior));
  ok("teen: You're up to date, and the next class", /You're up to date\./.test(finish.teen) && when.test(finish.teen));
  ok("young: as before", /You finished everything for today\./.test(finish.young) && when.test(finish.young));
  ok("early: Pip waves, no time on the card", /All done! See you in class\./.test(finish.early) && !when.test(finish.early));
  ok("no lesson in the coming week: the line alone", !/Next class/.test(await drawNext("junior", homeData(0, { sessions: [] }))));
  const waiting = await perBand((band) => drawNext(band, done, true));
  ok("a game from the teacher still waits: no finish line at all (the game card is the next thing)", BANDS.every((b) => waiting[b] === ""));
  const today = homeData(0, { sessions: [{ id: "s-0", date: day(0), start_time: "17:30:00", status: "Scheduled", classes: { name: "Class A" } }] });
  const lesson = await drawNext("junior", today, true);
  ok("a lesson today is the next thing, game or no game", /Class A/.test(lesson) && /17:30/.test(lesson));
}

console.log("the greeting's sentence says what is open");
{
  const many = await drawGreeting("junior", homeData(7));
  const one = await drawGreeting("teen", homeData(1));
  ok("seven open: 7 pieces of homework to do, then when the next is due", /7 pieces of homework to do\. The next is due /.test(many));
  ok("one open: One piece of homework to do.", /One piece of homework to do\./.test(one));
  ok("it never says things are open", !/things? (is|are) open/.test(many) && !/things? (is|are) open/.test(one));
  ok("the two youngest bands have no such sentence (Pip and the next thing say it)",
    !/homework to do/.test(await drawGreeting("young", homeData(7))) && !/homework to do/.test(await drawGreeting("early", homeData(7))));
  const keys = ["status.openOne", "status.openMany", "next.moreOne", "next.moreMany"];
  ok("each of the four lines has its Vietnamese, marked as a draft for a Vietnamese reader",
    keys.every((k) => real.studentCopy[k].vi && /bài tập/.test(real.studentCopy[k].vi) && real.studentCopy[k].draft === true));
  ok("class.leaderboard has Vietnamese marked as a draft",
    Boolean(real.studentCopy["class.leaderboard"].vi) && real.studentCopy["class.leaderboard"].draft === true);
}

await React.act(async () => root.unmount());
dom.window.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
