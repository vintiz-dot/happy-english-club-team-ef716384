/**
 * The looks of the Hushbreakers city (owner, 11 Dec 2026: "build more styles and themes like that so I can rotate
 * the options"). A look is the same street in other colours and under another sky; the game, the rules and the
 * questions do not change. Plain data, with no 3D code, so the teachers' Games page can list the looks without
 * loading the city. world/materials.ts and world/HushWorld.ts paint with it.
 *
 * `night` is the city while the Hush holds it, `day` is the city once it is awake (the end of a game).
 * Colours are 0-1 red, green, blue.
 */
export type Rgb = [number, number, number];
export interface Sky { top: Rgb; mid: Rgb; horizon: Rgb; fog: Rgb }
export interface Look {
  id: string;
  name: string;
  about: string;
  /** the colours of the buildings */
  palette: number[];
  /** the colours of the signs and the lit edges */
  neon: number[];
  pavement: number;
  /** a tint over the road, the colour of the lit windows, and the colour of the light from the sky */
  road: Rgb;
  windows: number;
  light: number;
  /** the glow round the low sun */
  glow: Rgb;
  night: Sky;
  day: Sky;
}

export const LOOKS: Look[] = [
  {
    id: "dusk", name: "Echo at dusk", about: "Warm towers under a violet evening.",
    palette: [0xff6b5e, 0x2ec4b6, 0xffb703, 0x8f5bff, 0xff5fa2, 0x3a86ff, 0x06d6a0, 0xf77f00],
    neon: [0x39e6ff, 0xff4fd8, 0xffd166, 0x7cff6b, 0xff7a45],
    pavement: 0x3b3f63, road: [1, 1, 1], windows: 0xffffff, light: 0x8a86d8, glow: [1.0, 0.62, 0.3],
    night: { top: [0.035, 0.04, 0.12], mid: [0.13, 0.11, 0.3], horizon: [0.5, 0.25, 0.34], fog: [0.15, 0.14, 0.28] },
    day: { top: [0.1, 0.3, 0.72], mid: [0.36, 0.56, 0.92], horizon: [0.95, 0.62, 0.42], fog: [0.45, 0.44, 0.62] },
  },
  {
    id: "reef", name: "Coral Deep", about: "A sea-green city of coral and glass.",
    palette: [0x12b5a6, 0x1fd6a3, 0x0e8fb0, 0x35c9e8, 0x0fa37f, 0x4fe3c1, 0xff7f6e, 0x1c7fa6],
    neon: [0x5ffbf1, 0xff8fb1, 0xfff07a, 0x7dffb0, 0x6fb7ff],
    pavement: 0x1f5a60, road: [0.7, 1.2, 1.15], windows: 0xa8fff0, light: 0x5fd0c4, glow: [0.45, 0.95, 0.85],
    night: { top: [0.0, 0.05, 0.1], mid: [0.02, 0.17, 0.25], horizon: [0.1, 0.42, 0.44], fog: [0.05, 0.19, 0.25] },
    day: { top: [0.04, 0.42, 0.68], mid: [0.3, 0.74, 0.88], horizon: [0.78, 0.96, 0.84], fog: [0.36, 0.62, 0.66] },
  },
  {
    id: "candy", name: "Sugar Rush", about: "Pastel towers under a pink sky.",
    palette: [0xff8fc7, 0xffb3de, 0xc9a7ff, 0xff9ecf, 0xa8f0d2, 0xffd1ec, 0xe2a6ff, 0xffe08a],
    neon: [0xff6fd8, 0x6fe9ff, 0xfff27a, 0xb98bff, 0xff9a6b],
    pavement: 0x6a4a80, road: [1.3, 0.9, 1.2], windows: 0xffc8ec, light: 0xe090d8, glow: [1.0, 0.6, 0.75],
    night: { top: [0.09, 0.04, 0.16], mid: [0.28, 0.12, 0.36], horizon: [0.82, 0.38, 0.55], fog: [0.26, 0.15, 0.32] },
    day: { top: [0.42, 0.62, 1.0], mid: [0.76, 0.84, 1.0], horizon: [1.0, 0.82, 0.9], fog: [0.62, 0.56, 0.74] },
  },
  {
    id: "frost", name: "Frost Night", about: "Ice-blue towers under a cold, clear sky.",
    palette: [0x6fc8ff, 0xcfeaff, 0x4d8dff, 0x9fb8ff, 0x5fe0f0, 0xe8f6ff, 0x3f74e0, 0xaee4ff],
    neon: [0x8ff3ff, 0xb9a8ff, 0xffffff, 0x6fffd9, 0x5fa8ff],
    pavement: 0x34508a, road: [0.75, 0.95, 1.4], windows: 0xc4e2ff, light: 0x7fb4ff, glow: [0.6, 0.85, 1.0],
    night: { top: [0.01, 0.03, 0.1], mid: [0.04, 0.12, 0.28], horizon: [0.16, 0.38, 0.5], fog: [0.08, 0.14, 0.28] },
    day: { top: [0.16, 0.42, 0.86], mid: [0.52, 0.74, 0.98], horizon: [0.9, 0.96, 1.0], fog: [0.5, 0.6, 0.76] },
  },
];

/** The look with this id; the first look when the id is unknown or missing. */
export const lookOf = (id?: string | null): Look => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** A teacher's choice: one look by id, or "surprise" for a different one from the last game (`pick` is 0 to 1). */
export function chooseLook(choice: string | null | undefined, last: string | null | undefined, pick: number): Look {
  if (choice && choice !== "surprise") return lookOf(choice);
  const others = LOOKS.filter((l) => l.id !== last);
  return others[Math.min(others.length - 1, Math.floor(Math.max(0, Math.min(0.999999, pick)) * others.length))];
}
