import { useCallback, useEffect, useRef } from "react";

interface Guard { run: () => void; left: number; since: number; id: ReturnType<typeof setTimeout> | null }

/**
 * Safety timers for a move the drawing should end by itself (a ride, a dash, a shot). They stand still while the game
 * is paused: a plain timeout ran on and ended the move behind the pause screen. Returns `guard(run, ms)`, which starts
 * one and gives back its stop.
 */
export function useGuards(paused: boolean) {
  const all = useRef(new Set<Guard>());
  const held = useRef(paused);
  const start = useCallback((g: Guard) => {
    g.since = Date.now();
    g.id = setTimeout(() => { all.current.delete(g); g.run(); }, g.left);
  }, []);
  useEffect(() => {
    held.current = paused;
    for (const g of all.current) {
      if (paused && g.id !== null) { clearTimeout(g.id); g.id = null; g.left = Math.max(0, g.left - (Date.now() - g.since)); }
      else if (!paused && g.id === null) start(g);
    }
  }, [paused, start]);
  useEffect(() => { const mine = all.current; return () => { for (const g of mine) if (g.id !== null) clearTimeout(g.id); mine.clear(); }; }, []);
  return useCallback((run: () => void, ms: number) => {
    const g: Guard = { run, left: ms, since: 0, id: null };
    all.current.add(g);
    if (!held.current) start(g);
    return () => { if (g.id !== null) clearTimeout(g.id); all.current.delete(g); };
  }, [start]);
}
