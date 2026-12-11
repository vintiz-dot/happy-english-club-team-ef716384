# No Lovable
- The owner does not use Lovable anymore. A change here is live only once it is pushed to main (Cloudflare builds the site); see the top of the root `AGENTS.md`.

# Class display boards
- The fixed-canvas boards (Star Board, High Scores, Night League) page the students below the podium through `useRestPaging` rather than letting the one-row strip clip them, and each board derives its page size from the pixels its own strip draws with (`restPaging.ts`); a new board passes its real card/row metrics in instead of trusting a constant.

# The display boards play on Remotion (owner, 10 Dec 2026)
- Star Board, High Scores and Night League are Remotion compositions played by `@remotion/player` (`remotion/BoardPlayer.tsx`, lazy-loaded from `StyledClassBoard`, so phones and the classic board never download it). Every ENTRANCE move is drawn from `useCurrentFrame()`: a board keeps its CSS `@keyframes` text, `remotion/keyframes.ts` reads it, and `makeAnimator` returns the style for a move at a moment. Landing moves (rise, drop, pop) run on Remotion's `spring()`: bouncy on the two children's boards, critically damped on Night League. Do not add a new entrance as a CSS `animation:` string; add its `@keyframes` and call the board's animator.
- IDLE loops (twinkles, bulbs, beams swaying, spinning stars) stay CSS on purpose: the Player only plays while something moves (`hold(ms)` in `remotion/clock.tsx`) and pauses otherwise, so a board on a projector costs nothing between changes.
- Scores use `useLiveNumber`: they count up on the entrance, and points that arrive in a lesson count from the old number with a "+N" badge. Put the filter tab in its `id`, or a tab switch shows as an award. A child who moves onto a podium step drops in again (`useSinceChange`).
- The Player must stay `initiallyMuted` (without it, it waits for a click to allow audio and sits on frame 0 on a projector) and must ignore clicks and the space bar. A Reveal press starts a new Player (key on `revealKey`), which is what shows the confetti.
- Licence: Remotion's Free Licence covers HEC while it has 3 people or fewer in total (owner, 10 Dec 2026: 1 person). Past that, embedding the Player needs the Company Licence, "Remotion for Automators" ($100 a month minimum); the $25 Creators seat does not cover it. Say so to the owner before HEC grows past 3.
- `/board-preview/star|arcade|night` shows each board with made-up children (no sign-in; `?live=1` awards points every 4 s, `?still=1` is reduced motion). Test: `scripts/pgtest/leaderboard-remotion.test.mjs`.
