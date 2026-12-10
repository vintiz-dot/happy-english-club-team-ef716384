import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, IFrame, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

type Frames = { seek: (f: number) => boolean };
type Clock = { set: (ms: number) => number };
type TvWindow = Window & { HECFrames?: Frames; __hecClock?: Clock; Image: typeof Image };

// The pictures a scene shows are CSS backgrounds, which the browser may still be decoding
// when the frame is taken: every new one is decoded first.
const picturesOf = (w: TvWindow): string[] => {
  const urls: string[] = [];
  w.document.querySelectorAll<HTMLElement>('#scenes [style*="background-image"]').forEach((e) => {
    const m = /url\(["']?([^"')]+)["']?\)/.exec(e.style.backgroundImage || "");
    if (m && !urls.includes(m[1])) urls.push(m[1]);
  });
  return urls;
};

// One reception TV screen, as the TV draws it: the display page itself (public/reception-tv)
// with made-up data, held on one scene. Each frame sets the page's own time (the preview
// clock in demo-loader.js: the ticker, an album's slides, CSS animations) and then the
// frame engine (HECFrames.seek), so a second of video is a second on the TV.
export const TvScreen: React.FC<{ pick: string; at?: string }> = ({ pick, at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ref = useRef<HTMLIFrameElement>(null);
  const seen = useRef<Set<string>>(new Set());
  const last = useRef(0);
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  const src = staticFile("reception-tv/index.html") +
    `?demo=1&demomedia=local&capture=1&frames=seek&clock=seek&pick=${encodeURIComponent(pick)}` + (at ? `&at=${at}` : "") + `&run=${run}`;

  // The page builds its scenes from the demo feed after it loads; wait until the scene is on.
  useEffect(() => {
    const wait = delayRender("The TV page and its scene");
    let tries = 0, done = false;
    const t = setInterval(() => {
      const w = ref.current?.contentWindow as TvWindow | null;
      if ((w?.__hecClock && w.HECFrames?.seek(0)) || ++tries > 100) {
        clearInterval(t);
        // let the page's fonts, pictures and first layout settle
        setTimeout(() => { done = true; seen.current = new Set(); setReady(true); continueRender(wait); }, 600);
      }
    }, 100);
    return () => { clearInterval(t); if (!done) continueRender(wait); };
  }, [run]);

  useLayoutEffect(() => {
    if (!ready) return;
    const w = ref.current?.contentWindow as TvWindow | null;
    if (!w?.__hecClock) return;
    // back at the start (the timeline looped, or was rewound): the page's time only goes
    // forward, so load the page again
    if (frame === 0 && last.current > 0) { last.current = 0; setReady(false); setRun((n) => n + 1); return; }
    last.current = frame;
    w.__hecClock.set((frame * 1000) / fps);
    w.HECFrames?.seek(frame);
    const fresh = picturesOf(w).filter((u) => !seen.current.has(u));
    if (!fresh.length) return;
    fresh.forEach((u) => seen.current.add(u));
    const hold = delayRender("A picture new in this frame");
    let open = true;
    const go = () => { if (open) { open = false; continueRender(hold); } };
    Promise.all(fresh.map((u) => { const i = new w.Image(); i.src = u; return i.decode().catch(() => undefined); }))
      .then(() => requestAnimationFrame(() => requestAnimationFrame(go)));
    const giveUp = setTimeout(go, 8000);
    return () => { clearTimeout(giveUp); go(); };
  }, [frame, ready, fps]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0b1630" }}>
      <IFrame key={run} ref={ref} src={src} style={{ width: 1920, height: 1080, border: 0 }} />
    </AbsoluteFill>
  );
};
