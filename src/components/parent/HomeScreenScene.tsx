/**
 * One frame of an "Add to Home Screen" clip: a small iPhone drawn in SVG, Safari's bar as that iOS version has it, a
 * finger that moves and presses, and what the press opens (owner, 10 Dec 2026: the steps "as a series of animated
 * motion clips", matched to the phone's iOS version). The steps and the phone's own button words come from
 * src/lib/iosHomeScreen.ts; HomeScreenSteps plays the clips.
 *
 * The drawing is a pure function of (variant, language, act, t): nothing here keeps time. The player's clock moves t
 * from 0 to 1 through each clip; a renderer that counts frames (Remotion, should the school ever want video files)
 * can drive the same component. Reduced motion draws t = 1, the clip's last frame: the button pressed, its result open.
 *
 * It is a diagram, not a copy of iOS: only what a parent must find is drawn in full (the button to press, the row to
 * choose, its words as the phone writes them); everything else is grey bars. Colours are fixed (a light phone screen)
 * whatever the page's theme, as a screenshot would be.
 */
import type { ReactNode } from "react";
import { ease, iosLabels, ICON_NAME, TAP, type ClipAct, type HomeScreenVariant, type PhoneLang } from "@/lib/iosHomeScreen";

const W = 280;
const H = 560;
const INK = "#1c1c1e";
const SOFT = "#8e8e93";
const LINE = "#d6d6db";
const BAR = "#ffffff";
const PAGE = "#f5f0e8";
const BLUE = "#0a64d6";
const SHEET = "#f2f2f7";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
interface Pt { x: number; y: number }
const between = (a: Pt, b: Pt, x: number): Pt => ({ x: lerp(a.x, b.x, x), y: lerp(a.y, b.y, x) });
/** 0 before `a`, 1 after `b`, eased between. */
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));
/** An SVG transform that scales about a point. */
const scaleAbout = (x: number, y: number, k: number) => `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`;

function Txt({ x, y, size = 11, weight = 400, fill = INK, anchor = "start", children }: {
  x: number; y: number; size?: number; weight?: number; fill?: string; anchor?: "start" | "middle" | "end"; children: ReactNode;
}) {
  return <text x={x} y={y} fontSize={size} fontWeight={weight} fill={fill} textAnchor={anchor} fontFamily={FONT}>{children}</text>;
}

/** The Share glyph: a square, open at the top, with an arrow going up. */
function ShareIcon({ x, y, s = 1, color = INK }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d="M-4 -2 H-6.5 V8 H6.5 V-2 H4" />
      <path d="M0 3 V-9 M-3.5 -5.5 L0 -9 L3.5 -5.5" />
    </g>
  );
}

/** "Add to Home Screen": a rounded square with a plus. */
function PlusSquare({ x, y, color = INK }: { x: number; y: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round">
      <rect x={-7.5} y={-7.5} width={15} height={15} rx={4} />
      <path d="M0 -3.5 V3.5 M-3.5 0 H3.5" />
    </g>
  );
}

function HecIcon({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2})`}>
      <rect width={size} height={size} rx={size * 0.23} fill="#1b2340" />
      <text x={size / 2} y={size * 0.62} fontSize={size * 0.34} fontWeight={700} fill="#f5e6c4" textAnchor="middle" fontFamily={FONT}>HEC</text>
    </g>
  );
}

/** The child's report page, as grey bars under the school's name. */
function ReportPage({ lang }: { lang: PhoneLang }) {
  return (
    <g>
      <rect x={8} y={8} width={W - 16} height={H - 16} fill={PAGE} />
      <Txt x={W / 2} y={62} size={8} weight={600} fill={SOFT} anchor="middle">HAPPY ENGLISH CLUB</Txt>
      <Txt x={W / 2} y={76} size={9.5} weight={600} fill={INK} anchor="middle">
        {lang === "vi" ? "Báo cáo buổi học" : "Lesson report"}
      </Txt>
      <rect x={95} y={88} width={90} height={7} rx={3.5} fill="#ddd6c8" />
      <rect x={24} y={114} width={232} height={96} rx={12} fill="#fffdf8" stroke="#e4ddcf" />
      <circle cx={46} cy={138} r={10} fill="#ece5d6" />
      <rect x={64} y={131} width={130} height={8} rx={4} fill="#cfc8ba" />
      <rect x={64} y={145} width={90} height={6} rx={3} fill="#ddd6c8" />
      <rect x={38} y={168} width={200} height={6} rx={3} fill="#e4ddcf" />
      <rect x={38} y={182} width={170} height={6} rx={3} fill="#e4ddcf" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={24} y={232 + i * 18} width={i % 3 === 2 ? 150 : 232} height={7} rx={3.5} fill="#e4ddcf" />
      ))}
    </g>
  );
}

/** Where Safari's buttons are, per iOS version (the finger's targets). */
const SPOT = {
  pageMenu: { x: 82, y: 512 },
  more: { x: 240, y: 512 },
  shareBar: { x: 140, y: 524 },
};

function SafariBar({ variant }: { variant: HomeScreenVariant }) {
  if (variant === "ios18") {
    return (
      <g>
        <rect x={8} y={456} width={W - 16} height={96} fill="#f7f7f9" />
        <line x1={8} y1={456} x2={W - 8} y2={456} stroke={LINE} />
        <rect x={20} y={464} width={240} height={32} rx={10} fill="#e9e9ee" />
        <Txt x={34} y={484} size={10} fill={INK}>AA</Txt>
        <Txt x={W / 2} y={484.5} size={11} fill={INK} anchor="middle">hanoienglish.com</Txt>
        <g fill="none" stroke={BLUE} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M44 517 L37 524 L44 531" />
          <path d="M86 517 L93 524 L86 531" opacity={0.35} />
          <path d="M183 517 h14 v14 h-14 z M190 517 v14" />
          <rect x={232} y={519} width={11} height={11} rx={2.5} />
          <path d="M236 516 h10 v10" />
        </g>
        <ShareIcon x={SPOT.shareBar.x} y={SPOT.shareBar.y} color={BLUE} />
      </g>
    );
  }
  const glass = { fill: BAR, stroke: LINE, strokeWidth: 1 };
  return (
    <g>
      <circle cx={40} cy={512} r={17} {...glass} />
      <path d="M43 505 L36 512 L43 519" fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={66} y={495} width={148} height={34} rx={17} {...glass} />
      {variant === "ios27" ? (
        <g stroke={INK} strokeWidth={1.8} strokeLinecap="round">
          <path d="M76 507 H88 M76 512 H88 M76 517 H84" />
        </g>
      ) : (
        <g fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round">
          <rect x={76} y={506} width={12} height={12} rx={3} />
          <path d="M79 510 H85 M79 514 H83" />
        </g>
      )}
      <Txt x={144} y={516} size={10.5} fill={INK} anchor="middle">hanoienglish.com</Txt>
      <path d="M204 508 a5.5 5.5 0 1 0 2 6 M206 505 v4 h-4" fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={240} cy={512} r={17} {...glass} />
      {variant === "ios27" ? (
        <g fill="none" stroke={INK} strokeWidth={1.5} strokeLinejoin="round">
          <rect x={233} y={508} width={11} height={11} rx={2.5} />
          <path d="M237 505 h10 v10" strokeLinecap="round" />
        </g>
      ) : (
        <g fill={INK}>
          <circle cx={233} cy={512} r={1.9} /><circle cx={240} cy={512} r={1.9} /><circle cx={247} cy={512} r={1.9} />
        </g>
      )}
    </g>
  );
}

/** The menu a press on the Page Menu (iOS 27) or More (iOS 26) button opens: Share first, the rest grey. */
function Menu({ variant, lang, show, pressed }: { variant: HomeScreenVariant; lang: PhoneLang; show: number; pressed: number }) {
  if (show <= 0) return null;
  const L = iosLabels(variant, lang);
  const left = variant === "ios27" ? 24 : 96;
  const w = variant === "ios27" ? 190 : 168;
  const top = 318;
  const from = variant === "ios27" ? SPOT.pageMenu.x : SPOT.more.x;
  return (
    <g opacity={show} transform={scaleAbout(from, 490, lerp(0.86, 1, show))}>
      <rect x={left} y={top} width={w} height={166} rx={18} fill={BAR} stroke={LINE} />
      <rect x={left + 6} y={top + 6} width={w - 12} height={36} rx={12} fill={BLUE} opacity={0.14 + 0.22 * pressed} />
      <ShareIcon x={left + 24} y={top + 25} s={0.85} color={BLUE} />
      <Txt x={left + 42} y={top + 28.5} size={12.5} weight={600} fill={BLUE}>{L.share}</Txt>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <line x1={left + 12} y1={top + 48 + i * 39} x2={left + w - 12} y2={top + 48 + i * 39} stroke="#ececf0" />
          <circle cx={left + 24} cy={top + 67 + i * 39} r={7} fill="#e3e3e8" />
          <rect x={left + 42} y={top + 63 + i * 39} width={[92, 70, 104][i]} height={8} rx={4} fill="#e3e3e8" />
        </g>
      ))}
    </g>
  );
}

const SHEET_TOP = 236;
/** The "Add to Home Screen" row's place in the list once it has been scrolled into view. */
const LIST_TOP = 178;
const LIST_SCROLL = 110;
const ADD_ROW = { x: W / 2, y: SHEET_TOP + LIST_TOP + 4 * 40 - LIST_SCROLL };

/** The share sheet. `up` slides it in; `scroll` moves its list up until "Add to Home Screen" shows; `pressed` lights it. */
function ShareSheet({ variant, lang, up, scroll, pressed }: { variant: HomeScreenVariant; lang: PhoneLang; up: number; scroll: number; pressed: number }) {
  if (up <= 0) return null;
  const L = iosLabels(variant, lang);
  const y0 = lerp(H, SHEET_TOP, up);
  const shift = -LIST_SCROLL * scroll;
  const rowY = (i: number) => LIST_TOP + i * 40 + shift;
  return (
    <g>
      <rect x={8} y={8} width={W - 16} height={H - 16} fill="#000" opacity={0.22 * up} />
      <g transform={`translate(0 ${y0})`}>
        <rect x={8} y={0} width={W - 16} height={H} rx={22} fill={SHEET} />
        <rect x={122} y={7} width={36} height={4.5} rx={2.25} fill="#c7c7cc" />
        <HecIcon x={38} y={38} size={30} />
        <Txt x={62} y={35} size={11.5} weight={600}>Happy English Club</Txt>
        <Txt x={62} y={49} size={9.5} fill={SOFT}>hanoienglish.com</Txt>
        <line x1={20} y1={64} x2={W - 20} y2={64} stroke={LINE} />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <circle cx={46 + i * 62} cy={92} r={19} fill="#dedee4" />
            <rect x={30 + i * 62} y={117} width={32} height={5} rx={2.5} fill="#dedee4" />
          </g>
        ))}
        <clipPath id="hss-list"><rect x={8} y={132} width={W - 16} height={H} /></clipPath>
        <g clipPath="url(#hss-list)">
          <rect x={20} y={rowY(0) - 18} width={W - 40} height={240} rx={14} fill={BAR} />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <Txt x={34} y={rowY(i) + 4} size={12} fill={i === 0 ? INK : SOFT}>{i === 0 ? L.copy : i === 1 ? L.bookmark : i === 2 ? L.find : ""}</Txt>
              {i === 3 ? <rect x={34} y={rowY(i) - 4} width={96} height={8} rx={4} fill="#e3e3e8" /> : null}
              <circle cx={W - 38} cy={rowY(i)} r={7} fill="#e3e3e8" />
              <line x1={34} y1={rowY(i) + 20} x2={W - 20} y2={rowY(i) + 20} stroke="#ececf0" />
            </g>
          ))}
          {/* the row to choose: drawn in full, lit when pressed */}
          <rect x={20} y={rowY(4) - 20} width={W - 40} height={40} fill={BLUE} opacity={0.1 + 0.22 * pressed} />
          <Txt x={34} y={rowY(4) + 4} size={12} weight={600} fill={INK}>{L.addToHome}</Txt>
          <PlusSquare x={W - 38} y={rowY(4)} />
        </g>
      </g>
    </g>
  );
}

/** The last sheet: the icon and its name, the web-app switch (iOS 26 and later), and Add at the top right. */
function AddSheet({ variant, lang, up, pressed }: { variant: HomeScreenVariant; lang: PhoneLang; up: number; pressed: number }) {
  if (up <= 0) return null;
  const L = iosLabels(variant, lang);
  const y0 = lerp(H, 60, up);
  return (
    <g>
      <rect x={8} y={8} width={W - 16} height={H - 16} fill="#000" opacity={0.22 * up} />
      <g transform={`translate(0 ${y0})`}>
        <rect x={8} y={0} width={W - 16} height={H} rx={22} fill={SHEET} />
        <Txt x={24} y={30} size={12} fill={BLUE}>{L.cancel}</Txt>
        <rect x={W - 70} y={12} width={52} height={28} rx={14} fill={BLUE} opacity={0.12 + 0.3 * pressed} />
        <Txt x={W - 44} y={30} size={12.5} weight={700} fill={BLUE} anchor="middle">{L.add}</Txt>
        <rect x={20} y={56} width={W - 40} height={74} rx={14} fill={BAR} />
        <HecIcon x={52} y={93} size={44} />
        <Txt x={86} y={88} size={12.5} weight={600}>{ICON_NAME}</Txt>
        <Txt x={86} y={104} size={9.5} fill={SOFT}>hanoienglish.com/r/…</Txt>
        {variant !== "ios18" ? (
          <g>
            <rect x={20} y={144} width={W - 40} height={44} rx={14} fill={BAR} />
            <Txt x={34} y={170} size={lang === "vi" ? 10.5 : 12}>{L.webApp}</Txt>
            <rect x={W - 74} y={154} width={40} height={24} rx={12} fill="#34c759" />
            <circle cx={W - 46} cy={166} r={10} fill="#fff" />
          </g>
        ) : null}
      </g>
    </g>
  );
}

/** The Home Screen with the new icon, then the page opened from it with its Turn on alerts button. */
function HomeScreen({ lang, pop, pressed, opened }: { lang: PhoneLang; pop: number; pressed: number; opened: number }) {
  const cell = (i: number) => ({ x: 50 + (i % 4) * 60, y: 96 + Math.floor(i / 4) * 78 });
  const mine = cell(6);
  return (
    <g>
      <rect x={8} y={8} width={W - 16} height={H - 16} fill="#3d5a80" />
      {Array.from({ length: 10 }, (_, i) => i).filter((i) => i !== 6).map((i) => (
        <g key={i}>
          <rect x={cell(i).x - 22} y={cell(i).y - 22} width={44} height={44} rx={11} fill="#ffffff" opacity={0.28} />
          <rect x={cell(i).x - 16} y={cell(i).y + 28} width={32} height={5} rx={2.5} fill="#ffffff" opacity={0.3} />
        </g>
      ))}
      <g opacity={pop} transform={scaleAbout(mine.x, mine.y, lerp(0.4, 1, pop) * (1 - 0.08 * pressed))}>
        <HecIcon x={mine.x} y={mine.y} size={46} />
        <Txt x={mine.x} y={mine.y + 36} size={8.5} weight={600} fill="#fff" anchor="middle">{ICON_NAME}</Txt>
      </g>
      {opened > 0 ? (
        <g opacity={opened} transform={scaleAbout(mine.x, mine.y, lerp(0.2, 1, opened))}>
          <ReportPage lang={lang} />
          <rect x={24} y={114} width={232} height={96} rx={12} fill="#fffdf8" stroke="#e4ddcf" />
          <rect x={58} y={142} width={164} height={40} rx={20} fill="#1b2340" />
          <path d="M84 168 a6 6 0 0 1 12 0 M82 168 h16 M88 171.5 a2 2 0 0 0 4 0 M90 154.5 v-1.5 M84 168 v-5.5 a6 6 0 0 1 12 0 v5.5" fill="none" stroke="#f5e6c4" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          <Txt x={150} y={166.5} size={12} weight={700} fill="#f5e6c4" anchor="middle">{lang === "vi" ? "Bật thông báo" : "Turn on alerts"}</Txt>
        </g>
      ) : null}
    </g>
  );
}

/** The finger: a soft disc at (x, y), with a ring that spreads from it while it presses (press 0..1). */
function Finger({ x, y, press }: { x: number; y: number; press: number }) {
  const down = press > 0 && press < 1 ? 1 - Math.abs(press * 2 - 1) : 0;
  return (
    <g>
      {press > 0 && press < 1 ? <circle cx={x} cy={y} r={lerp(13, 30, press)} fill="none" stroke={BLUE} strokeWidth={2.5} opacity={1 - press} /> : null}
      <circle cx={x} cy={y} r={13 - 2 * down} fill="#14141e" opacity={0.3} />
      <circle cx={x} cy={y} r={13 - 2 * down} fill="none" stroke="#fff" strokeWidth={2} opacity={0.9} />
    </g>
  );
}

/** A ring that breathes around the button to find, until the finger presses it. */
function Halo({ at, t, r = 21 }: { at: Pt; t: number; r?: number }) {
  if (t >= TAP) return null;
  const beat = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 4);
  return <circle cx={at.x} cy={at.y} r={r + 2 * beat} fill="none" stroke={BLUE} strokeWidth={2.5} opacity={0.45 + 0.45 * beat} />;
}

export interface SceneProps { variant: HomeScreenVariant; lang: PhoneLang; act: ClipAct; t: number }

export function HomeScreenScene({ variant, lang, act, t }: SceneProps) {
  const REST = { x: 212, y: 404 };
  // The usual clock of a clip: the finger travels, presses at TAP, and the result opens and stays.
  const move = seg(t, 0.08, TAP - 0.05);
  const press = (t - TAP) / 0.2;
  const result = seg(t, TAP + 0.06, TAP + 0.26);
  let body: ReactNode;

  if (act === "page-menu" || act === "more-menu") {
    const to = act === "page-menu" ? SPOT.pageMenu : SPOT.more;
    body = (
      <>
        <ReportPage lang={lang} />
        <SafariBar variant={variant} />
        <Menu variant={variant} lang={lang} show={result} pressed={0} />
        <Halo at={to} t={t} r={act === "page-menu" ? 13 : 21} />
        <Finger {...between(REST, to, move)} press={press} />
      </>
    );
  } else if (act === "menu-share") {
    const left = variant === "ios27" ? 24 : 96;
    const to = { x: left + 80, y: 343 };
    body = (
      <>
        <ReportPage lang={lang} />
        <SafariBar variant={variant} />
        <Menu variant={variant} lang={lang} show={1 - seg(t, TAP + 0.1, TAP + 0.24)} pressed={seg(t, TAP, TAP + 0.08)} />
        <ShareSheet variant={variant} lang={lang} up={seg(t, TAP + 0.16, TAP + 0.4)} scroll={0} pressed={0} />
        <Finger {...between({ x: 200, y: 440 }, to, move)} press={press} />
      </>
    );
  } else if (act === "share-button") {
    body = (
      <>
        <ReportPage lang={lang} />
        <SafariBar variant={variant} />
        <ShareSheet variant={variant} lang={lang} up={result} scroll={0} pressed={0} />
        <Halo at={{ x: SPOT.shareBar.x, y: SPOT.shareBar.y - 1 }} t={t} r={17} />
        <Finger {...between(REST, SPOT.shareBar, move)} press={press} />
      </>
    );
  } else if (act === "sheet-add") {
    // Its own clock: the finger drags the list up, then goes to the row and presses it.
    const drag = seg(t, 0.1, 0.38);
    const go = seg(t, 0.42, 0.6);
    const tap = 0.64;
    const dragFrom = { x: 150, y: 470 };
    const dragTo = { x: 150, y: 384 };
    const at = go > 0 ? between(dragTo, ADD_ROW, go) : between(dragFrom, dragTo, drag);
    body = (
      <>
        <ReportPage lang={lang} />
        <SafariBar variant={variant} />
        <ShareSheet variant={variant} lang={lang} up={1} scroll={drag} pressed={seg(t, tap, tap + 0.08)} />
        <Finger {...at} press={(t - tap) / 0.2} />
      </>
    );
  } else if (act === "confirm-add") {
    const to = { x: W - 44, y: 88 };
    body = (
      <>
        <ReportPage lang={lang} />
        <SafariBar variant={variant} />
        <AddSheet variant={variant} lang={lang} up={1 - seg(t, TAP + 0.2, TAP + 0.42)} pressed={seg(t, TAP, TAP + 0.08)} />
        <Finger {...between({ x: 150, y: 330 }, to, move)} press={press} />
      </>
    );
  } else {
    const pop = seg(t, 0.04, 0.2);
    const go = seg(t, 0.24, 0.42);
    const tap = 0.46;
    body = (
      <>
        <HomeScreen lang={lang} pop={pop} pressed={seg(t, tap, tap + 0.06) - seg(t, tap + 0.06, tap + 0.14)} opened={seg(t, tap + 0.12, tap + 0.32)} />
        {t < tap + 0.3 ? <Finger {...between({ x: 200, y: 380 }, { x: 170, y: 174 }, go)} press={(t - tap) / 0.2} /> : null}
      </>
    );
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true" className="h-auto w-full">
      <clipPath id="hss-screen"><rect x={8} y={8} width={W - 16} height={H - 16} rx={34} /></clipPath>
      <rect x={1} y={1} width={W - 2} height={H - 2} rx={40} fill="#16161a" />
      <g clipPath="url(#hss-screen)">{body}</g>
      <rect x={104} y={18} width={72} height={20} rx={10} fill="#16161a" />
    </svg>
  );
}
