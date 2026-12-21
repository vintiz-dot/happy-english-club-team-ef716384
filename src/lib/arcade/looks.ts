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
    id: "lantern", name: "Old Quarter Lanterns", about: "Warm ochre shophouses under golden paper lanterns.",
    palette: [0xe69f3e, 0xd96b43, 0xf2c572, 0xc85a32, 0x3b7a6c, 0xe8b45a, 0xb84a39, 0x5c8a72],
    neon: [0xf4b942, 0xe86f4b, 0xfff1c9, 0x58b895, 0xf29f58],
    pavement: 0x4a3f37, road: [1.04, 0.96, 0.88], windows: 0xffe6b3, light: 0xe6b57e, glow: [1.0, 0.68, 0.34],
    night: { top: [0.07, 0.06, 0.11], mid: [0.19, 0.14, 0.2], horizon: [0.56, 0.31, 0.22], fog: [0.2, 0.16, 0.2] },
    day: { top: [0.2, 0.45, 0.78], mid: [0.52, 0.69, 0.9], horizon: [0.98, 0.74, 0.48], fog: [0.55, 0.5, 0.54] },
  },
  {
    id: "westlake", name: "West Lake Breeze", about: "Sunlit lotus-jade facades and terracotta roofs.",
    palette: [0x2f8f78, 0xe07a5f, 0xf2cc8f, 0x3d5a80, 0x52a68c, 0xd96b52, 0x81b29a, 0xe8a838],
    neon: [0xf2cc8f, 0x64c4a8, 0xf08a6c, 0xfff6dc, 0x7db3e8],
    pavement: 0x3d4d52, road: [0.95, 1.0, 0.96], windows: 0xfff1cc, light: 0x9ec9be, glow: [0.98, 0.78, 0.48],
    night: { top: [0.04, 0.08, 0.12], mid: [0.09, 0.2, 0.25], horizon: [0.34, 0.46, 0.42], fog: [0.11, 0.2, 0.23] },
    day: { top: [0.16, 0.5, 0.78], mid: [0.46, 0.76, 0.88], horizon: [0.95, 0.88, 0.72], fog: [0.48, 0.64, 0.66] },
  },
  {
    id: "dusk", name: "Echo at dusk", about: "Warm towers under a sunset sky.",
    palette: [0xe06d53, 0x2a9d8f, 0xe9c46a, 0x457b9d, 0xf4a261, 0x3d5a80, 0x52b788, 0xd95b43],
    neon: [0xf4b942, 0xe06d53, 0xfff1c9, 0x64c4a8, 0x7cb7e8],
    pavement: 0x464352, road: [1, 0.98, 0.94], windows: 0xfff2d6, light: 0xb8a398, glow: [1.0, 0.65, 0.34],
    night: { top: [0.05, 0.06, 0.13], mid: [0.16, 0.14, 0.26], horizon: [0.54, 0.3, 0.28], fog: [0.18, 0.16, 0.25] },
    day: { top: [0.14, 0.36, 0.74], mid: [0.42, 0.6, 0.9], horizon: [0.96, 0.68, 0.46], fog: [0.48, 0.48, 0.6] },
  },
  {
    id: "reef", name: "Coral Deep", about: "A sea-green harbour of coral and warm stone.",
    palette: [0x1c9c8e, 0x2fb392, 0x227c9d, 0x48b5c4, 0x19856c, 0x6bc9b5, 0xe87a64, 0x286e8e],
    neon: [0x7ce8d9, 0xf29479, 0xf7e38d, 0x8be0b8, 0x82bde8],
    pavement: 0x274e54, road: [0.85, 1.05, 1.02], windows: 0xd9fff5, light: 0x74c7bc, glow: [0.55, 0.92, 0.82],
    night: { top: [0.02, 0.06, 0.1], mid: [0.05, 0.18, 0.24], horizon: [0.16, 0.42, 0.43], fog: [0.07, 0.19, 0.24] },
    day: { top: [0.08, 0.44, 0.68], mid: [0.34, 0.74, 0.86], horizon: [0.82, 0.95, 0.84], fog: [0.4, 0.62, 0.66] },
  },
  {
    id: "candy", name: "Sugar Rush", about: "Bakery-pastel shophouses under a peach sky.",
    palette: [0xe88ca5, 0xf4b6c2, 0xb89cd9, 0xeda087, 0x8fd6b8, 0xf7d1ba, 0xc996cc, 0xf5d487],
    neon: [0xf28da8, 0x8fd8e8, 0xf7e688, 0xc7a4e8, 0xf4a261],
    pavement: 0x5c4863, road: [1.1, 0.96, 1.04], windows: 0xffe6f0, light: 0xdba3c4, glow: [1.0, 0.66, 0.68],
    night: { top: [0.09, 0.06, 0.14], mid: [0.24, 0.15, 0.29], horizon: [0.76, 0.44, 0.48], fog: [0.24, 0.17, 0.28] },
    day: { top: [0.38, 0.58, 0.94], mid: [0.74, 0.82, 0.98], horizon: [0.99, 0.84, 0.82], fog: [0.62, 0.58, 0.7] },
  },
  {
    id: "frost", name: "Frost Night", about: "Crisp winter-blue rooftops under a starry sky.",
    palette: [0x5ea8db, 0xc2def2, 0x457b9d, 0x8da9c4, 0x56b8c9, 0xe3eff7, 0x3b6998, 0x9ecae8],
    neon: [0x9ae3f2, 0xf5d487, 0xffffff, 0x85e0c5, 0x76b2eb],
    pavement: 0x364a6e, road: [0.85, 0.96, 1.18], windows: 0xfff3d1, light: 0x8ab4e8, glow: [0.68, 0.86, 0.98],
    night: { top: [0.02, 0.04, 0.1], mid: [0.06, 0.13, 0.26], horizon: [0.2, 0.38, 0.48], fog: [0.09, 0.15, 0.26] },
    day: { top: [0.18, 0.44, 0.82], mid: [0.54, 0.74, 0.95], horizon: [0.92, 0.95, 0.98], fog: [0.52, 0.62, 0.74] },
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
