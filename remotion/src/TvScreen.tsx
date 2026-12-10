import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, IFrame, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";

type Frames = { seek: (f: number) => boolean };
type TvWindow = Window & { HECFrames?: Frames };

// One reception TV screen, as the TV draws it: the display page itself (public/reception-tv)
// with made-up data, held on one scene, and moved to this frame by frames.js (HECFrames.seek).
export const TvScreen: React.FC<{ pick: string; at?: string }> = ({ pick, at }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [wait] = useState(() => delayRender("The TV page and its scene"));
  const src = staticFile("reception-tv/index.html") +
    `?demo=1&demomedia=local&capture=1&frames=seek&pick=${encodeURIComponent(pick)}` + (at ? `&at=${at}` : "");

  // The page builds its scenes from the demo feed after it loads; wait until the scene is on.
  useEffect(() => {
    let tries = 0;
    const t = setInterval(() => {
      const w = ref.current?.contentWindow as TvWindow | null;
      if (w?.HECFrames?.seek(0) || ++tries > 100) {
        clearInterval(t);
        // let the page's fonts and first layout settle
        setTimeout(() => { setReady(true); continueRender(wait); }, 600);
      }
    }, 100);
    return () => clearInterval(t);
  }, [wait]);

  useLayoutEffect(() => {
    if (!ready) return;
    const w = ref.current?.contentWindow as TvWindow | null;
    w?.HECFrames?.seek(frame);
  }, [frame, ready]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0b1630" }}>
      <IFrame ref={ref} src={src} style={{ width: 1920, height: 1080, border: 0 }} />
    </AbsoluteFill>
  );
};
