/**
 * Handcrafted Storybook & Tactile Mechanical Diorama 3D Engine for HEC's 10 Conceptual Language Games.
 *
 * Each of the 10 BiomeKind worlds builds its own bespoke architectural & natural surroundings,
 * warm golden-hour lighting, per-biome camera framing signature, and tactile multi-part mechanical
 * monument (carved timber, antique brass gears, terracotta tile, travertine limestone, copper pipes,
 * wrought-iron glass conservatories, silk lanterns, canvas sails, and crown glass).
 *
 * Open-source MIT shader techniques adapted here (see public/arcade/CREDITS.txt):
 *   - Procedural Rayleigh/Mie golden-hour sky & domain-warped sunlit cumulus clouds
 *     (inspired by nimeshm05/sunset-shader, MIT)
 *   - Real-time multi-wave Gerstner coastal surface with Fresnel sky reflection & sun glints
 *     (inspired by achrefelouafi/WaterThreeJS, MIT)
 *   - Three.js EffectComposer + UnrealBloomPass + ACES Filmic tone mapping + warm storybook paper grain
 *
 * Shader safety (docs/agents/arcade.md):
 *   Every GLSL power call clamps its base >= 0.0001 so no interpolated triangle edge can ever
 *   emit a NaN pixel into UnrealBloomPass.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { BiomeKind, ConceptGameSpec } from "@/lib/arcade/conceptGames";

export type ConceptShot = "intro" | "ask" | "concept" | "celebrate" | "podium";
export type QualityTier = "high" | "medium" | "low";

export interface NeonWorldOptions {
  spec: ConceptGameSpec;
  quality?: QualityTier;
  calm?: boolean;
}

/* ------------------------------------------------------------------ GLSL Shaders (100% NaN-Safe) */

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = position / max(0.0001, length(position));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uResonance;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = vWorldDir / max(0.0001, length(vWorldDir));
    vec3 sDir = uSunDir / max(0.0001, length(uSunDir));
    float y = clamp(dir.y, -0.25, 1.0);

    // Warm storybook golden-hour sky bands enriched by cooperative class resonance
    vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.30, y));
    col = mix(col, uTop, smoothstep(0.26, 0.86, y));
    col = mix(col, col * vec3(1.16, 1.11, 1.03) + uSunColor * 0.16, uResonance * 0.58);

    // Sunlit disc + soft golden Mie halo
    float sunCos = max(0.0, dot(dir, sDir));
    float mieGlow = pow(max(0.0001, sunCos), 9.0) * 0.58 + pow(max(0.0001, sunCos), 96.0) * 1.25;
    float sunDisc = smoothstep(0.9980, 0.9993, sunCos);
    col += uSunColor * (mieGlow + sunDisc * 2.2);

    // Painted golden-hour cumulus clouds
    if (y > 0.02) {
      vec2 uv = dir.xz / (y + 0.20);
      vec2 flow = uv * 0.48 + vec2(uTime * 0.011, -uTime * 0.005);
      float warp = fbm(flow * 1.12);
      float clouds = fbm(flow + vec2(warp * 0.60, -warp * 0.36));
      float mask = smoothstep(0.45, 0.77, clouds) * smoothstep(0.02, 0.17, y) * smoothstep(0.86, 0.22, y);
      vec3 cloudBase = mix(uMid * 0.76, uHorizon * 1.12, pow(max(0.0001, sunCos), 2.6));
      vec3 cloudRim = mix(uHorizon, uSunColor, 0.72) * (0.78 + 0.36 * uResonance);
      col = mix(col, mix(cloudBase, cloudRim, smoothstep(0.48, 0.84, clouds) * 0.68), mask * 0.70);
    }

    // Gentle evening stars high near zenith before full daylight resonance
    if (y > 0.28) {
      vec2 sp = floor(dir.xz / max(0.28, y) * 115.0);
      float st = hash21(sp);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + st * 36.0);
      if (st > 0.9970) {
        col += vec3(1.0, 0.97, 0.90) * smoothstep(0.28, 0.68, y) * twinkle * (1.0 - uResonance * 0.55);
      }
    }

    gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
  }
`;

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec3 p = position;
    float w1 = sin(p.x * 0.10 + uTime * 1.05) * 0.28;
    float w2 = cos(p.z * 0.13 - uTime * 0.88) * 0.22;
    float w3 = sin((p.x + p.z) * 0.19 + uTime * 1.45) * 0.11;
    float w4 = cos((p.x * 0.28 - p.z * 0.24) + uTime * 1.85) * 0.06;
    p.y += w1 + w2 + w3 + w4;

    float dx = cos(p.x * 0.10 + uTime * 1.05) * 0.028 + cos((p.x + p.z) * 0.19 + uTime * 1.45) * 0.021;
    float dz = -sin(p.z * 0.13 - uTime * 0.88) * 0.029 + cos((p.x + p.z) * 0.19 + uTime * 1.45) * 0.021;
    vec3 nRaw = vec3(-dx, 1.0, -dz);
    vNormal = nRaw / max(0.0001, length(nRaw));

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uWarmTint;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec3 vRaw = cameraPosition - vWorldPos;
    vec3 V = vRaw / max(0.0001, length(vRaw));
    vec3 nPerturb = vNormal + vec3(
      sin(vWorldPos.x * 0.72 + uTime * 2.1) * 0.035,
      0.0,
      cos(vWorldPos.z * 0.80 - uTime * 1.85) * 0.035
    );
    vec3 N = nPerturb / max(0.0001, length(nPerturb));
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float oneMinusNdotV = 1.0 - ndotv;
    float fresnel = 0.05 + 0.95 * pow(max(0.0001, oneMinusNdotV), 3.8);

    vec3 base = mix(uDeep, uShallow, clamp(fresnel * 0.88, 0.0, 1.0));
    vec3 sDir = uSunDir / max(0.0001, length(uSunDir));
    vec3 hRaw = sDir + V;
    vec3 H = hRaw / max(0.0001, length(hRaw));
    float ndoth = max(0.0, dot(N, H));
    float spec = pow(max(0.0001, ndoth), 110.0) * 1.85;
    float broad = pow(max(0.0001, ndoth), 16.0) * 0.34;

    // Warm golden-hour coastal reflection path
    float distFade = exp(-length(vWorldPos.xz) * 0.0042);
    vec3 col = base + uSunColor * (spec + broad) + uWarmTint * fresnel * 0.16 * distFade;
    gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
  }
`;

const CINEMA_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uPulse: { value: 0 },
    uResonance: { value: 0 },
    uTime: { value: 0 },
    uVignette: { value: 0.28 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uPulse;
    uniform float uResonance;
    uniform float uTime;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec3 col = max(vec3(0.0), texture2D(tDiffuse, vUv).rgb);

      // Warm storybook sunlit bloom lift & cozy parchment shadow cushion (zero RGB split)
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 parchmentShadow = vec3(0.032, 0.022, 0.013) * (1.0 - smoothstep(0.0, 0.42, luma));
      col = col * vec3(1.035, 1.01, 0.965) + parchmentShadow;
      col += vec3(0.095, 0.068, 0.030) * (uPulse * 0.42 + uResonance * 0.14);

      // Subtle tactile storybook paper grain
      vec2 grainUv = vUv * vec2(680.0, 382.0) + vec2(floor(uTime * 5.0) * 0.17, 0.0);
      float gSeed = fract(sin(dot(grainUv, vec2(12.9898, 78.233))) * 43758.5453);
      float midWeight = 0.35 + 0.65 * (1.0 - abs(luma - 0.5));
      float grain = (gSeed - 0.5) * 0.016 * midWeight;
      col += vec3(grain, grain * 0.94, grain * 0.86);

      // Warm sepia-edged storybook vignette
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float vig = clamp(1.0 - r2 * uVignette * 1.85, 0.62, 1.0);
      col = mix(col * vec3(0.80, 0.72, 0.62), col, vig);

      gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
    }
  `,
};

/* ------------------------------------------------------------------ Per-Biome Camera Signatures */

interface BiomeCameraSignature {
  azimuth: number;
  elevation: number;
  distance: number;
  lookAt: [number, number, number];
  swayAmp: number;
  swayFreq: number;
  fov: number;
}

const BIOME_CAMERAS: Record<BiomeKind, BiomeCameraSignature> = {
  harbour_domino: {
    azimuth: -0.28,
    elevation: 8.8,
    distance: 29.5,
    lookAt: [0.4, 4.7, -3.2],
    swayAmp: 0.14,
    swayFreq: 0.22,
    fov: 43,
  },
  skyline_prism: {
    azimuth: 0.34,
    elevation: 11.8,
    distance: 26.5,
    lookAt: [0, 6.6, -1.6],
    swayAmp: 0.16,
    swayFreq: 0.20,
    fov: 41,
  },
  neon_foundry: {
    azimuth: -0.16,
    elevation: 7.6,
    distance: 24.5,
    lookAt: [0, 4.4, -2.0],
    swayAmp: 0.11,
    swayFreq: 0.24,
    fov: 45,
  },
  verdict_scales: {
    azimuth: 0.09,
    elevation: 8.2,
    distance: 28.5,
    lookAt: [0, 7.2, -2.0],
    swayAmp: 0.12,
    swayFreq: 0.19,
    fov: 42,
  },
  suspension_bridge: {
    azimuth: -0.38,
    elevation: 11.2,
    distance: 34.0,
    lookAt: [0, 5.8, -2.0],
    swayAmp: 0.15,
    swayFreq: 0.18,
    fov: 47,
  },
  chrono_maglev: {
    azimuth: 0.40,
    elevation: 9.8,
    distance: 31.0,
    lookAt: [-0.8, 5.5, -2.6],
    swayAmp: 0.13,
    swayFreq: 0.23,
    fov: 44,
  },
  morph_biodome: {
    azimuth: -0.22,
    elevation: 8.9,
    distance: 23.8,
    lookAt: [0, 5.1, -1.2],
    swayAmp: 0.14,
    swayFreq: 0.21,
    fov: 46,
  },
  plaza_rings: {
    azimuth: 0.30,
    elevation: 14.2,
    distance: 28.5,
    lookAt: [0, 3.9, -1.2],
    swayAmp: 0.17,
    swayFreq: 0.20,
    fov: 44,
  },
  cinema_lot: {
    azimuth: -0.33,
    elevation: 9.2,
    distance: 27.2,
    lookAt: [0.4, 5.1, -2.2],
    swayAmp: 0.13,
    swayFreq: 0.25,
    fov: 43,
  },
  lighthouse_vault: {
    azimuth: 0.25,
    elevation: 10.6,
    distance: 31.8,
    lookAt: [-1.4, 6.7, -3.0],
    swayAmp: 0.15,
    swayFreq: 0.19,
    fov: 45,
  },
};

/* ------------------------------------------------------------------ Procedural Handcrafted Textures */

function makeMasonryTexture(baseHex: string, mortarHex: string, rows = 8, cols = 4): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, 256, 256);
    const rh = 256 / rows;
    const cw = 256 / cols;
    let seed = 911;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const base = new THREE.Color(baseHex);
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let q = -1; q <= cols; q++) {
        const shade = 0.90 + rnd() * 0.20;
        const col = base.clone().multiplyScalar(shade);
        ctx.fillStyle = `#${col.getHexString()}`;
        ctx.fillRect(q * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeWoodPlankTexture(baseHex: string, seamHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    const base = new THREE.Color(baseHex);
    const planks = 6;
    const ph = 256 / planks;
    let seed = 313;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < planks; i++) {
      const shade = 0.91 + rnd() * 0.18;
      const col = base.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(0, i * ph, 256, ph - 2);
      ctx.fillStyle = seamHex;
      ctx.fillRect(0, (i + 1) * ph - 2, 256, 2);
      // Subtle grain streaks
      ctx.fillStyle = "rgba(55, 30, 12, 0.10)";
      for (let g = 0; g < 5; g++) {
        ctx.fillRect(0, i * ph + 4 + rnd() * (ph - 10), 256, 1.5);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeTownhouseFacadeTexture(
  wallHex: string,
  shutterHex: string,
  lampHex: string,
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const x = c.getContext("2d");

  const e = document.createElement("canvas");
  e.width = 256;
  e.height = 256;
  const y = e.getContext("2d");

  if (x && y) {
    x.fillStyle = wallHex;
    x.fillRect(0, 0, 256, 256);
    y.fillStyle = "#000000";
    y.fillRect(0, 0, 256, 256);

    // Warm plaster cornice bands
    x.fillStyle = "rgba(255, 245, 228, 0.35)";
    x.fillRect(0, 0, 256, 10);
    x.fillRect(0, 84, 256, 6);
    x.fillRect(0, 168, 256, 6);

    let seed = 733;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const cols = 3;
    const rows = 3;
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const cx = q * cw + cw * 0.5;
        const py = r * rh + 20;
        const ww = 28;
        const wh = 46;
        // Wooden shutters flanking window
        x.fillStyle = shutterHex;
        x.fillRect(cx - ww * 0.5 - 9, py, 8, wh);
        x.fillRect(cx + ww * 0.5 + 1, py, 8, wh);
        // Window frame & warm candlelit glass
        const lit = rnd() > 0.28;
        x.fillStyle = lit ? lampHex : "#4a3e35";
        x.fillRect(cx - ww * 0.5, py, ww, wh);
        // Mullion crossbars
        x.fillStyle = "#5c432e";
        x.fillRect(cx - 1.5, py, 3, wh);
        x.fillRect(cx - ww * 0.5, py + wh * 0.45, ww, 3);

        if (lit) {
          y.fillStyle = lampHex;
          y.fillRect(cx - ww * 0.5 + 2, py + 2, ww - 4, wh - 4);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping;
  return { map, emissive };
}

function makeGlowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255,250,235,1)");
    g.addColorStop(0.38, "rgba(255,232,185,0.65)");
    g.addColorStop(1, "rgba(255,220,160,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ Shared Material Kit */

interface StorybookKit {
  brass: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  verdigris: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  timberWarm: THREE.MeshStandardMaterial;
  timberLight: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  sandstone: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  ivory: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  foliageLush: THREE.MeshStandardMaterial;
  sailCream: THREE.MeshStandardMaterial;
  sailCoral: THREE.MeshStandardMaterial;
  sailSage: THREE.MeshStandardMaterial;
  jadeGlass: THREE.MeshPhysicalMaterial;
  amberGlass: THREE.MeshPhysicalMaterial;
  lanternWarm: THREE.MeshStandardMaterial;
  lanternAccent: THREE.MeshStandardMaterial;
  lanternSec: THREE.MeshStandardMaterial;
}

/* ------------------------------------------------------------------ 3D World Class */

export class NeonWorld3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 1200);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private envTex: THREE.Texture | null = null;
  private textures: THREE.Texture[] = [];
  private kit!: StorybookKit;

  private skyMat!: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial | null = null;
  private particles!: THREE.Points;
  private particleVel!: Float32Array;
  private envGroup = new THREE.Group();
  private heroGroup = new THREE.Group();
  private beams: THREE.Mesh[] = [];
  private burstParticles!: THREE.Points;
  private burstVel!: Float32Array;
  private burstLife = 0;

  private envAnimators: ((t: number, dt: number, resonance: number, pulse: number) => void)[] = [];
  private heroAnimators: ((t: number, dt: number, breakthroughs: number, resonance: number, pulse: number) => void)[] = [];

  private spec: ConceptGameSpec;
  private quality: QualityTier;
  private calm: boolean;
  private paused = false;
  private disposed = false;
  private raf = 0;
  private lastAt = 0;
  private t = 0;

  private shot: ConceptShot = "intro";
  private camPos = new THREE.Vector3(0, 12, 34);
  private camLook = new THREE.Vector3(0, 5, 0);
  private resonance = 0;
  private targetResonance = 0;
  private pulse = 0;
  private breakthroughs = 0;
  private scaleTilt = 0;
  private fpsSamples: number[] = [];

  constructor(canvas: HTMLCanvasElement, opts: NeonWorldOptions) {
    this.spec = opts.spec;
    this.calm = !!opts.calm;
    this.quality = opts.quality ?? "high";

    const camSig = BIOME_CAMERAS[this.spec.biome];
    this.camera.fov = camSig.fov;
    this.camera.updateProjectionMatrix();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality === "high",
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === "high" ? 1.75 : 1.25));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch {
      // Fallback cleanly on headless/software WebGL
    }

    const pal = this.spec.palette;
    this.scene.fog = new THREE.FogExp2(new THREE.Color(pal.fog), 0.0046);

    this.kit = this.createMaterialKit();
    this.buildSky();
    this.buildLights();
    this.scene.add(this.envGroup);
    this.scene.add(this.heroGroup);
    this.buildBiomeEnvironment(this.spec.biome);
    this.buildBiomeHero(this.spec.biome);
    this.buildParticles();
    this.buildBurst();

    // Seed initial camera position cleanly from this biome's signature
    this.updateCamera(1);

    this.setupPostProcessing();
    this.resize();
    this.lastAt = performance.now();
    this.loop(this.lastAt);
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private createMaterialKit(): StorybookKit {
    const pal = this.spec.palette;
    const sunCol = new THREE.Color(pal.sun);
    const accentCol = new THREE.Color(pal.accent);
    const secCol = new THREE.Color(pal.secondary);

    const woodTex = this.trackTex(makeWoodPlankTexture("#7c4f2b", "#4a2c15"));
    woodTex.repeat.set(2, 2);
    const darkWoodTex = this.trackTex(makeWoodPlankTexture("#58361f", "#341e0f"));
    darkWoodTex.repeat.set(2, 2);
    const brickTex = this.trackTex(makeMasonryTexture("#9e4a33", "#6b3829", 8, 4));
    brickTex.repeat.set(2, 2);
    const stoneTex = this.trackTex(makeMasonryTexture("#e6dcc6", "#bfb39b", 6, 3));
    stoneTex.repeat.set(2, 2);

    return {
      brass: new THREE.MeshStandardMaterial({ color: "#d6a34a", metalness: 0.82, roughness: 0.24 }),
      darkIron: new THREE.MeshStandardMaterial({ color: "#3b352f", metalness: 0.68, roughness: 0.42 }),
      copper: new THREE.MeshStandardMaterial({ color: "#c46e42", metalness: 0.76, roughness: 0.28 }),
      verdigris: new THREE.MeshStandardMaterial({ color: "#4f8d7a", metalness: 0.42, roughness: 0.50 }),
      timberDark: new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.76, metalness: 0.05 }),
      timberWarm: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.74, metalness: 0.05 }),
      timberLight: new THREE.MeshStandardMaterial({ color: "#cfa676", roughness: 0.72, metalness: 0.04 }),
      terracotta: new THREE.MeshStandardMaterial({ color: "#bd583a", roughness: 0.78, metalness: 0.04 }),
      brick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.82, metalness: 0.04 }),
      limestone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.68, metalness: 0.04 }),
      sandstone: new THREE.MeshStandardMaterial({ color: "#8e6950", roughness: 0.88, metalness: 0.03 }),
      slate: new THREE.MeshStandardMaterial({ color: "#4b5663", roughness: 0.58, metalness: 0.12 }),
      ivory: new THREE.MeshStandardMaterial({ color: "#f6efe0", roughness: 0.38, metalness: 0.04 }),
      foliageDeep: new THREE.MeshStandardMaterial({ color: "#2f5b3d", roughness: 0.84 }),
      foliageLush: new THREE.MeshStandardMaterial({ color: "#4e8050", roughness: 0.80 }),
      sailCream: new THREE.MeshStandardMaterial({ color: "#f4e8d1", roughness: 0.85, side: THREE.DoubleSide }),
      sailCoral: new THREE.MeshStandardMaterial({ color: "#d6694a", roughness: 0.85, side: THREE.DoubleSide }),
      sailSage: new THREE.MeshStandardMaterial({ color: "#5d967e", roughness: 0.85, side: THREE.DoubleSide }),
      jadeGlass: new THREE.MeshPhysicalMaterial({
        color: "#69ba96",
        roughness: 0.16,
        metalness: 0.08,
        transmission: 0.42,
        transparent: true,
        opacity: 0.88,
        emissive: "#2c6b52",
        emissiveIntensity: 0.22,
      }),
      amberGlass: new THREE.MeshPhysicalMaterial({
        color: "#f2b857",
        roughness: 0.14,
        metalness: 0.10,
        transmission: 0.38,
        transparent: true,
        opacity: 0.90,
        emissive: sunCol,
        emissiveIntensity: 0.28,
      }),
      lanternWarm: new THREE.MeshStandardMaterial({
        color: "#ffe4a3",
        emissive: "#f5b654",
        emissiveIntensity: 1.05,
        roughness: 0.32,
      }),
      lanternAccent: new THREE.MeshStandardMaterial({
        color: accentCol,
        emissive: accentCol,
        emissiveIntensity: 0.88,
        roughness: 0.34,
      }),
      lanternSec: new THREE.MeshStandardMaterial({
        color: secCol,
        emissive: secCol,
        emissiveIntensity: 0.84,
        roughness: 0.34,
      }),
    };
  }

  private setupPostProcessing() {
    if (this.quality === "low") {
      this.composer = null;
      return;
    }
    const w = Math.max(2, this.renderer.domElement.clientWidth || 1280);
    const h = Math.max(2, this.renderer.domElement.clientHeight || 720);
    const comp = new EffectComposer(this.renderer);
    comp.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      this.quality === "high" ? 0.28 : 0.20,
      0.44,
      0.90,
    );
    comp.addPass(bloom);
    const grade = new ShaderPass(CINEMA_GRADE_SHADER);
    comp.addPass(grade);
    comp.addPass(new OutputPass());
    this.composer = comp;
    this.bloom = bloom;
    this.grade = grade;
  }

  private buildSky() {
    const pal = this.spec.palette;
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(pal.skyTop) },
        uMid: { value: new THREE.Color(pal.skyMid) },
        uHorizon: { value: new THREE.Color(pal.skyHorizon) },
        uSunColor: { value: new THREE.Color(pal.sun) },
        uSunDir: { value: new THREE.Vector3(0.22, 0.19, -1.0).normalize() },
        uTime: { value: 0 },
        uResonance: { value: 0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 24), this.skyMat);
    this.scene.add(dome);
  }

  private buildLights() {
    const pal = this.spec.palette;
    this.scene.add(new THREE.HemisphereLight(new THREE.Color(pal.skyHorizon), new THREE.Color("#4a3828"), 1.15));

    const sun = new THREE.DirectionalLight(new THREE.Color(pal.sun), 2.25);
    sun.position.set(26, 38, -56);
    this.scene.add(sun);

    const warmFill = new THREE.PointLight(new THREE.Color("#ffd48a"), 28, 95, 1.4);
    warmFill.position.set(-16, 13, 15);
    this.scene.add(warmFill);

    const accentFill = new THREE.PointLight(new THREE.Color(pal.accent), 24, 90, 1.5);
    accentFill.position.set(17, 12, 13);
    this.scene.add(accentFill);
  }

  /* ------------------------------------------------------------------ Reusable Handcrafted Prop Builders */

  private addWaterSurface(yLevel = -0.6) {
    const pal = this.spec.palette;
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uDeep: { value: new THREE.Color(pal.waterDeep) },
        uShallow: { value: new THREE.Color(pal.waterShallow) },
        uSunColor: { value: new THREE.Color(pal.sun) },
        uSunDir: { value: new THREE.Vector3(0.22, 0.19, -1.0).normalize() },
        uWarmTint: { value: new THREE.Color(pal.skyHorizon) },
        uTime: { value: 0 },
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
    });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(520, 520, 68, 68), this.waterMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = yLevel;
    this.envGroup.add(ocean);
  }

  private addSunbeams(positions: [number, number, number, number][], opacity = 0.055) {
    const pal = this.spec.palette;
    const beamGeo = new THREE.ConeGeometry(6.8, 38, 18, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.sun),
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const [x, y, z, rz] of positions) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.position.set(x, y, z);
      m.rotation.z = rz;
      this.envGroup.add(m);
      this.beams.push(m);
    }
  }

  private makeGear(radius: number, thickness: number, teeth: number, mat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, Math.max(16, teeth * 2)), mat);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    const toothW = Math.max(0.14, (radius * 2 * Math.PI) / (teeth * 2.3));
    const toothH = Math.max(0.18, radius * 0.18);
    const toothGeo = new THREE.BoxGeometry(toothW, toothH, thickness * 0.92);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, mat);
      tooth.position.set(Math.cos(a) * (radius + toothH * 0.38), Math.sin(a) * (radius + toothH * 0.38), 0);
      tooth.rotation.z = a - Math.PI / 2;
      g.add(tooth);
    }
    return g;
  }

  private makeLantern(glowMat: THREE.Material, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * scale, 0.32 * scale, 0.72 * scale, 10), glowMat);
    const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.48 * scale, 0.24 * scale, 10), this.kit.darkIron);
    capTop.position.y = 0.44 * scale;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * scale, 0.22 * scale, 0.12 * scale, 10), this.kit.brass);
    capBot.position.y = -0.40 * scale;
    g.add(body, capTop, capBot);
    return g;
  }

  private makeTree(kind: "cypress" | "banyan" | "pine" | "olive", scale = 1): THREE.Group {
    const g = new THREE.Group();
    if (kind === "cypress") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.26 * scale, 2.2 * scale, 7), this.kit.timberDark);
      trunk.position.y = 1.1 * scale;
      const crownA = new THREE.Mesh(new THREE.ConeGeometry(1.05 * scale, 6.4 * scale, 9), this.kit.foliageDeep);
      crownA.position.y = 4.6 * scale;
      const crownB = new THREE.Mesh(new THREE.ConeGeometry(0.78 * scale, 4.4 * scale, 9), this.kit.foliageLush);
      crownB.position.y = 6.2 * scale;
      g.add(trunk, crownA, crownB);
    } else if (kind === "pine") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * scale, 0.34 * scale, 2.8 * scale, 7), this.kit.timberDark);
      trunk.position.y = 1.4 * scale;
      g.add(trunk);
      for (let i = 0; i < 3; i++) {
        const tier = new THREE.Mesh(
          new THREE.ConeGeometry((1.9 - i * 0.42) * scale, (2.6 - i * 0.3) * scale, 8),
          i % 2 === 0 ? this.kit.foliageDeep : this.kit.foliageLush,
        );
        tier.position.y = (2.8 + i * 1.45) * scale;
        g.add(tier);
      }
    } else if (kind === "banyan") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * scale, 0.85 * scale, 3.6 * scale, 9), this.kit.timberDark);
      trunk.position.y = 1.8 * scale;
      g.add(trunk);
      // Aerial roots
      for (let r = 0; r < 4; r++) {
        const a = (r / 4) * Math.PI * 2 + 0.4;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 3.0 * scale, 6), this.kit.timberWarm);
        root.position.set(Math.cos(a) * 1.1 * scale, 1.5 * scale, Math.sin(a) * 1.1 * scale);
        root.rotation.z = -Math.cos(a) * 0.18;
        g.add(root);
      }
      const pods: [number, number, number, number][] = [
        [0, 4.4, 0, 2.3],
        [-1.5, 3.9, 0.6, 1.65],
        [1.5, 4.0, -0.5, 1.7],
        [0.4, 4.1, 1.3, 1.5],
      ];
      pods.forEach(([x, y, z, rad], idx) => {
        const canopy = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rad * scale, 1),
          idx % 2 === 0 ? this.kit.foliageLush : this.kit.foliageDeep,
        );
        canopy.scale.y = 0.68;
        canopy.position.set(x * scale, y * scale, z * scale);
        g.add(canopy);
      });
    } else {
      // Potted Mediterranean olive tree
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * scale, 0.46 * scale, 0.85 * scale, 10), this.kit.terracotta);
      pot.position.y = 0.42 * scale;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.8 * scale, 7), this.kit.timberWarm);
      trunk.position.y = 1.4 * scale;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25 * scale, 1), this.kit.foliageLush);
      crown.scale.y = 0.82;
      crown.position.y = 2.7 * scale;
      g.add(pot, trunk, crown);
    }
    return g;
  }

  private makeGabledBuilding(w: number, h: number, d: number, facadeMat: THREE.Material, roofMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    body.position.y = h * 0.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, h * 0.34, 4), roofMat);
    roof.position.y = h + h * 0.17;
    roof.rotation.y = Math.PI / 4;
    g.add(body, roof);
    return g;
  }

  /* ------------------------------------------------------------------ 10 Bespoke Biome Environments */

  private buildBiomeEnvironment(biome: BiomeKind) {
    switch (biome) {
      case "harbour_domino":
        this.buildHarbourEnvironment();
        break;
      case "skyline_prism":
        this.buildSkylineEnvironment();
        break;
      case "neon_foundry":
        this.buildFoundryEnvironment();
        break;
      case "verdict_scales":
        this.buildVerdictEnvironment();
        break;
      case "suspension_bridge":
        this.buildBridgeEnvironment();
        break;
      case "chrono_maglev":
        this.buildChronoEnvironment();
        break;
      case "morph_biodome":
        this.buildBiodomeEnvironment();
        break;
      case "plaza_rings":
        this.buildPlazaEnvironment();
        break;
      case "cinema_lot":
        this.buildCinemaEnvironment();
        break;
      case "lighthouse_vault":
        this.buildLighthouseEnvironment();
        break;
    }
  }

  /** 1. Domino Harbour: timber pier boardwalk, oak pilings, swaying wooden sailboats & gabled quay warehouses */
  private buildHarbourEnvironment() {
    this.addWaterSurface(-0.65);

    // Curved timber harbour boardwalk wharf & oak pilings
    const wharf = new THREE.Group();
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.55, 11), this.kit.timberWarm);
    mainDeck.position.set(0, 0.35, -3.5);
    wharf.add(mainDeck);

    for (let ix = -5; ix <= 5; ix++) {
      for (const pz of [2.1, -9.1]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.6, 10), this.kit.timberDark);
        piling.position.set(ix * 3.3, -0.35, pz);
        const ropeRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 8, 16), this.kit.timberLight);
        ropeRing.rotation.x = Math.PI / 2;
        ropeRing.position.set(ix * 3.3, 1.15, pz);
        wharf.add(piling, ropeRing);
      }
    }

    // Timber lantern arches along the back boardwalk
    for (const lx of [-13.5, -4.5, 4.5, 13.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.8, 8), this.kit.timberDark);
      post.position.set(lx, 2.8, -8.5);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), this.kit.timberDark);
      arm.position.set(lx + 0.45, 5.05, -8.5);
      const lantern = this.makeLantern(this.kit.lanternWarm, 0.9);
      lantern.position.set(lx + 0.85, 4.55, -8.5);
      wharf.add(post, arm, lantern);
    }
    this.envGroup.add(wharf);

    // Gabled terracotta-roofed harbour warehouses on stone seawall quay
    const quayTex = makeTownhouseFacadeTexture("#e5CFA8", "#517369", "#ffd88a");
    this.trackTex(quayTex.map);
    this.trackTex(quayTex.emissive);
    const quayMat = new THREE.MeshStandardMaterial({
      map: quayTex.map,
      emissive: "#ffffff",
      emissiveMap: quayTex.emissive,
      emissiveIntensity: 0.65,
      roughness: 0.78,
    });
    const seawall = new THREE.Mesh(new THREE.BoxGeometry(64, 2.8, 14), this.kit.limestone);
    seawall.position.set(-16, 0.4, -27);
    this.envGroup.add(seawall);

    const houseSpots: [number, number, number, number, number][] = [
      [-34, -26, 8.5, 10.5, 7.5],
      [-23, -27, 9.2, 12.0, 8.0],
      [-12, -26, 7.8, 9.5, 7.2],
      [28, -29, 9.0, 11.0, 7.6],
      [39, -27, 8.0, 9.8, 7.2],
    ];
    for (const [hx, hz, w, h, d] of houseSpots) {
      const b = this.makeGabledBuilding(w, h, d, quayMat, this.kit.terracotta);
      b.position.set(hx, 1.7, hz);
      this.envGroup.add(b);
    }

    // 4 Wooden sailboats drifting gently on the golden-hour bay
    const boats: { group: THREE.Group; baseY: number; phase: number }[] = [];
    const sailMats = [this.kit.sailCream, this.kit.sailCoral, this.kit.sailSage, this.kit.sailCream];
    const boatSpots: [number, number, number, number][] = [
      [-18, -16, 0.35, 1.15],
      [15, -18, -0.42, 1.25],
      [26, -12, -0.75, 0.95],
      [-27, -9, 0.62, 1.0],
    ];
    boatSpots.forEach(([bx, bz, rotY, sc], idx) => {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * sc, 0.65 * sc, 4.6 * sc, 10), this.kit.timberDark);
      hull.rotation.z = Math.PI / 2;
      hull.scale.set(1, 1, 0.48);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.11 * sc, 5.6 * sc, 7), this.kit.timberLight);
      mast.position.y = 2.8 * sc;
      const sailShape = new THREE.ConeGeometry(1.85 * sc, 4.4 * sc, 3);
      const sail = new THREE.Mesh(sailShape, sailMats[idx % sailMats.length]);
      sail.scale.z = 0.12;
      sail.position.set(0.35 * sc, 3.1 * sc, 0);
      boat.add(hull, mast, sail);
      boat.position.set(bx, -0.35, bz);
      boat.rotation.y = rotY;
      this.envGroup.add(boat);
      boats.push({ group: boat, baseY: -0.35, phase: idx * 1.7 });
    });

    this.envAnimators.push((t) => {
      for (const b of boats) {
        b.group.position.y = b.baseY + Math.sin(t * 1.3 + b.phase) * 0.16;
        b.group.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.055;
        b.group.rotation.x = Math.cos(t * 0.9 + b.phase) * 0.04;
      }
    });

    this.addSunbeams([[-12, 17, -14, 0.22], [11, 18, -16, -0.20]]);
  }

  /** 2. Mirror Skyline: slate rooftop observatory terrace, stone balustrade, olive trees & terracotta colonial townhouses */
  private buildSkylineEnvironment() {
    // Slate rooftop terrace floor (matt enough to avoid blinding road/terrace glare)
    const slateFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({ color: "#3d4854", roughness: 0.62, metalness: 0.16 }),
    );
    slateFloor.rotation.x = -Math.PI / 2;
    slateFloor.position.y = -0.05;
    this.envGroup.add(slateFloor);

    // Octagonal limestone observatory courtyard & inlaid brass compass meridian
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17.2, 0.5, 16), this.kit.limestone);
    terrace.position.y = 0.15;
    this.envGroup.add(terrace);

    for (const r of [8.5, 13.8]) {
      const inlay = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 8, 48), this.kit.brass);
      inlay.rotation.x = Math.PI / 2;
      inlay.position.y = 0.42;
      this.envGroup.add(inlay);
    }

    // Turned stone balustrade parapet & potted Mediterranean olive trees
    for (let i = 0; i < 13; i++) {
      const ang = -Math.PI * 0.88 + (i / 12) * Math.PI * 0.76;
      const px = Math.cos(ang) * 16.2;
      const pz = Math.sin(ang) * 16.2;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.5, 0.65), this.kit.limestone);
      post.position.set(px, 1.15, pz);
      this.envGroup.add(post);
      if (i % 3 === 0) {
        const olive = this.makeTree("olive", 0.95);
        olive.position.set(Math.cos(ang) * 14.6, 0.4, Math.sin(ang) * 14.6);
        this.envGroup.add(olive);
      }
    }

    // Semi-circular neighborhood of warm stucco & terracotta-roofed colonial townhouses
    const palettes: [string, string][] = [
      ["#e6c79c", "#4d6e60"],
      ["#d99b72", "#3f5366"],
      ["#eadbc2", "#7a4934"],
    ];
    const facadeMats = palettes.map(([wall, shutter]) => {
      const tex = makeTownhouseFacadeTexture(wall, shutter, "#ffd992");
      this.trackTex(tex.map);
      this.trackTex(tex.emissive);
      return new THREE.MeshStandardMaterial({
        map: tex.map,
        emissive: "#ffffff",
        emissiveMap: tex.emissive,
        emissiveIntensity: 0.72,
        roughness: 0.76,
      });
    });

    for (let i = 0; i < 16; i++) {
      const ang = -Math.PI * 0.94 + (i / 15) * Math.PI * 0.88;
      const dist = 30 + (i % 3) * 6.5;
      const w = 6.8 + (i % 4) * 1.1;
      const h = 11 + ((i * 5) % 9);
      const d = 6.8;
      const house = this.makeGabledBuilding(w, h, d, facadeMats[i % facadeMats.length], this.kit.terracotta);
      // Brick chimney on roof
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.4, 0.85), this.kit.brick);
      chimney.position.set(w * 0.24, h + 1.4, 0);
      house.add(chimney);
      house.position.set(Math.cos(ang) * dist, -3.2, Math.sin(ang) * dist - 4);
      house.rotation.y = -ang - Math.PI / 2;
      this.envGroup.add(house);
    }

    this.addSunbeams([[-9, 18, -10, 0.18], [9, 18, -10, -0.18]]);
  }

  /** 3. Spectrum Foundry: herringbone brick hall, vaulted brick kiln arches, glowing fireboxes & riveted copper pipes */
  private buildFoundryEnvironment() {
    const floorTex = this.trackTex(makeMasonryTexture("#7a4434", "#4d2b22", 12, 8));
    floorTex.repeat.set(18, 18);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.80, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.envGroup.add(floor);

    // Semi-circular arcade of 9 vaulted red-brick kiln arches with warm glowing hearth interiors
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI * 0.88 + (i / 8) * Math.PI * 0.76;
      const dist = 23.5;
      const kiln = new THREE.Group();

      const pierL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 9.5, 3.2), this.kit.brick);
      pierL.position.set(-2.6, 4.75, 0);
      const pierR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 9.5, 3.2), this.kit.brick);
      pierR.position.set(2.6, 4.75, 0);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.95, 10, 24, Math.PI), this.kit.brick);
      arch.position.set(0, 9.4, 0);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 12.2, 1.0), this.kit.brick);
      backWall.position.set(0, 6.1, -1.5);
      const hearthGlow = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 3.2, 14), this.kit.lanternWarm);
      hearthGlow.position.set(0, 1.8, -0.5);
      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 6.5, 12), this.kit.copper);
      flue.position.set(0, 14.5, -0.6);

      kiln.add(pierL, pierR, arch, backWall, hearthGlow, flue);
      kiln.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 2);
      kiln.rotation.y = -ang - Math.PI / 2;
      this.envGroup.add(kiln);
    }

    // Overhead riveted copper steam pipes & brass pressure rings spanning the forge hall
    for (const py of [11.8, 14.2]) {
      const pipe = new THREE.Mesh(new THREE.TorusGeometry(21.5, 0.34, 10, 48, Math.PI * 0.82), this.kit.copper);
      pipe.rotation.x = Math.PI / 2;
      pipe.rotation.z = -Math.PI * 0.91;
      pipe.position.set(0, py, -2);
      this.envGroup.add(pipe);
    }

    // Artisan timber sorting benches & stacked terracotta moulds along the sides
    for (const sx of [-14.5, 14.5]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.5, 2.2), this.kit.timberDark);
      bench.position.set(sx, 0.75, 3.5);
      bench.rotation.y = sx < 0 ? 0.45 : -0.45;
      this.envGroup.add(bench);
    }

    this.addSunbeams([[-8, 17, -6, 0.16], [0, 18, -10, 0], [8, 17, -6, -0.16]], 0.065);
  }

  /** 4. Verdict Tower: sunlit bay, stepped travertine marble amphitheatre, fluted Doric colonnade & domed courthouse */
  private buildVerdictEnvironment() {
    this.addWaterSurface(-1.8);

    // Concentric stepped travertine marble civic terrace
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(
        new THREE.CylinderGeometry(18.5 - s * 1.8, 19.2 - s * 1.8, 0.55, 36),
        this.kit.limestone,
      );
      step.position.y = -0.65 + s * 0.48;
      this.envGroup.add(step);
    }

    // Classical semi-circular Doric colonnade (12 fluted limestone columns + carved entablature)
    const colRadius = 16.4;
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.86 + (i / 11) * Math.PI * 0.72;
      const cx = Math.cos(ang) * colRadius;
      const cz = Math.sin(ang) * colRadius - 1.5;

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.5, 1.45), this.kit.limestone);
      base.position.set(cx, 0.55, cz);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 9.2, 14), this.kit.ivory);
      shaft.position.set(cx, 5.4, cz);
      const capital = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 1.4), this.kit.limestone);
      capital.position.set(cx, 10.2, cz);
      this.envGroup.add(base, shaft, capital);
    }

    const architrave = new THREE.Mesh(
      new THREE.TorusGeometry(colRadius, 0.65, 8, 44, Math.PI * 0.74),
      this.kit.limestone,
    );
    architrave.rotation.x = Math.PI / 2;
    architrave.rotation.z = -Math.PI * 0.87;
    architrave.position.set(0, 10.85, -1.5);
    this.envGroup.add(architrave);

    // Background domed civic rotunda & cypress grove
    const rotunda = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.0, 9.5, 24), this.kit.limestone);
    drum.position.y = 4.5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(7.4, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), this.kit.copper);
    dome.position.y = 9.2;
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 2.4, 12), this.kit.ivory);
    cupola.position.y = 16.8;
    rotunda.add(drum, dome, cupola);
    rotunda.position.set(0, -0.4, -31);
    this.envGroup.add(rotunda);

    for (const [tx, tz] of [[-20, -14], [-16, -23], [16, -23], [20, -14]]) {
      const tree = this.makeTree("cypress", 1.25);
      tree.position.set(tx, -0.4, tz);
      this.envGroup.add(tree);
    }

    // Bronze flame braziers flanking the terrace
    for (const bx of [-11.5, 11.5]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 2.4, 10), this.kit.darkIron);
      stand.position.set(bx, 1.5, 3.2);
      const flame = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), this.kit.lanternWarm);
      flame.position.set(bx, 2.95, 3.2);
      this.envGroup.add(stand, flame);
    }
  }

  /** 5. Skyline Spans: emerald canyon river, twin terraced red-sandstone cliffs, stone abutments & pine forests */
  private buildBridgeEnvironment() {
    this.addWaterSurface(-1.2);

    // Twin layered sandstone canyon cliffs left & right
    for (const side of [-1, 1]) {
      const cliff = new THREE.Group();
      const tiers: [number, number, number, number, number][] = [
        [side * 22, 1.8, -2, 15, 7.5],
        [side * 26, 5.2, -5, 14, 11.5],
        [side * 31, 8.5, -9, 16, 16.5],
        [side * 20, 2.4, 7, 11, 6.5],
      ];
      for (const [cx, cy, cz, rad, h] of tiers) {
        const bluff = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.72, rad, h, 8), this.kit.sandstone);
        bluff.position.set(cx, cy, cz);
        bluff.rotation.y = side * 0.35;
        cliff.add(bluff);
      }

      // Masonry bridge abutment built into the cliff edge
      const abutment = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.6, 7.2), this.kit.limestone);
      abutment.position.set(side * 16.5, 1.8, -2);
      cliff.add(abutment);

      // Coastal pines & wooden builder's crane derrick atop the cliff
      for (const [px, pz, sc] of [[side * 19, -7, 1.0], [side * 23, -1, 1.2], [side * 21, 5, 0.9]]) {
        const pine = this.makeTree("pine", sc);
        pine.position.set(px, 5.2, pz);
        cliff.add(pine);
      }
      this.envGroup.add(cliff);
    }

    // Distant misty canyon mountain ridges
    for (let i = 0; i < 7; i++) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(18 + (i % 3) * 6, 26 + (i % 2) * 9, 6), this.kit.sandstone);
      peak.position.set(-54 + i * 18, 9, -68 - (i % 2) * 12);
      this.envGroup.add(peak);
    }

    this.addSunbeams([[0, 19, -18, 0.08]]);
  }

  /** 6. Chrono Express: cobblestone valley, 8-arch brick railway viaduct, clocktower station & cypress trees */
  private buildChronoEnvironment() {
    const cobbleTex = this.trackTex(makeMasonryTexture("#5a6354", "#3e463a", 10, 6));
    cobbleTex.repeat.set(22, 22);
    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.78, metalness: 0.08 }),
    );
    valley.rotation.x = -Math.PI / 2;
    valley.position.y = -0.1;
    this.envGroup.add(valley);

    // Grand 8-arch red-brick & limestone railway viaduct spanning across the valley
    const viaduct = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(66, 0.9, 5.4), this.kit.brick);
    deck.position.set(0, 3.6, -2.2);
    const parapetF = new THREE.Mesh(new THREE.BoxGeometry(66, 0.55, 0.35), this.kit.limestone);
    parapetF.position.set(0, 4.2, 0.35);
    const parapetB = new THREE.Mesh(new THREE.BoxGeometry(66, 0.55, 0.35), this.kit.limestone);
    parapetB.position.set(0, 4.2, -4.75);
    viaduct.add(deck, parapetF, parapetB);

    // Timber railway sleepers & gleaming brass rails
    const railF = new THREE.Mesh(new THREE.BoxGeometry(66, 0.18, 0.16), this.kit.brass);
    railF.position.set(0, 4.14, -1.2);
    const railB = new THREE.Mesh(new THREE.BoxGeometry(66, 0.18, 0.16), this.kit.brass);
    railB.position.set(0, 4.14, -3.2);
    viaduct.add(railF, railB);

    for (let i = -4; i <= 4; i++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.6, 5.0), this.kit.brick);
      pier.position.set(i * 7.2, 1.7, -2.2);
      viaduct.add(pier);
      if (i < 4) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.55, 8, 18, Math.PI), this.kit.limestone);
        arch.position.set(i * 7.2 + 3.6, 1.1, 0.1);
        viaduct.add(arch);
      }
    }
    this.envGroup.add(viaduct);

    // Heritage Brick Clocktower Station rising behind the viaduct
    const stationTex = makeTownhouseFacadeTexture("#c97955", "#3d5a52", "#ffe29e");
    this.trackTex(stationTex.map);
    this.trackTex(stationTex.emissive);
    const stationMat = new THREE.MeshStandardMaterial({
      map: stationTex.map,
      emissive: "#ffffff",
      emissiveMap: stationTex.emissive,
      emissiveIntensity: 0.72,
      roughness: 0.76,
    });

    const stationHall = this.makeGabledBuilding(18, 9.5, 8.5, stationMat, this.kit.slate);
    stationHall.position.set(-4, 0, -14.5);
    this.envGroup.add(stationHall);

    const tower = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 18.5, 5.2), this.kit.brick);
    shaft.position.y = 9.25;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.0, 5.8, 4), this.kit.verdigris);
    spire.position.y = 21.4;
    spire.rotation.y = Math.PI / 4;
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.25, 24), this.kit.ivory);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 14.8, 2.62);
    const clockRim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.16, 10, 28), this.kit.brass);
    clockRim.position.set(0, 14.8, 2.72);

    const minutePivot = new THREE.Group();
    minutePivot.position.set(0, 14.8, 2.8);
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.08), this.kit.darkIron);
    minHand.position.y = 0.62;
    minutePivot.add(minHand);

    const hourPivot = new THREE.Group();
    hourPivot.position.set(0, 14.8, 2.84);
    const hrHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.98, 0.08), this.kit.darkIron);
    hrHand.position.y = 0.42;
    hourPivot.add(hrHand);

    tower.add(shaft, spire, clockFace, clockRim, minutePivot, hourPivot);
    tower.position.set(8.5, 0, -14.2);
    this.envGroup.add(tower);

    this.envAnimators.push((t, _dt, resonance) => {
      minutePivot.rotation.z = -t * (0.45 + resonance * 0.5);
      hourPivot.rotation.z = -t * 0.08 - 0.9;
    });

    // Cypress avenue & vintage cast-iron platform lamps
    for (const [tx, tz] of [[-22, -13], [-16, -15], [16, -14], [22, -12], [-18, 7], [18, 7]]) {
      const cyp = this.makeTree("cypress", 1.15);
      cyp.position.set(tx, 0, tz);
      this.envGroup.add(cyp);
    }
    for (const lx of [-15, -5, 5, 15]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 3.2, 8), this.kit.darkIron);
      post.position.set(lx, 5.6, -4.5);
      const lamp = this.makeLantern(this.kit.lanternWarm, 0.68);
      lamp.position.set(lx, 7.3, -4.5);
      this.envGroup.add(post, lamp);
    }
  }

  /** 7. Morph Lab: curved wrought-iron & glass Victorian botanical conservatory ribs, lily pond & lush garden beds */
  private buildBiodomeEnvironment() {
    this.addWaterSurface(-0.75);

    // Circular terracotta-and-limestone conservatory island floor
    const island = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 19.8, 1.1, 36), this.kit.limestone);
    island.position.y = -0.25;
    this.envGroup.add(island);

    const tileFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(16.8, 16.8, 0.16, 36),
      new THREE.MeshStandardMaterial({ color: "#b66849", roughness: 0.72, metalness: 0.06 }),
    );
    tileFloor.position.y = 0.34;
    this.envGroup.add(tileFloor);

    // Curved Victorian wrought-iron & glass conservatory cathedral ribs
    const conservatory = new THREE.Group();
    const ironMat = this.kit.verdigris;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(16.2, 0.22, 10, 44, Math.PI), ironMat);
      rib.rotation.y = ang;
      rib.position.y = 0.4;
      conservatory.add(rib);
    }
    for (const hRing of [5.2, 10.4, 14.2]) {
      const rad = Math.max(2.5, (16.2 * 16.2 - (hRing - 0.4) * (hRing - 0.4)) ** 0.5);
      const purlin = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.15, 8, 48), ironMat);
      purlin.rotation.x = Math.PI / 2;
      purlin.position.y = hRing;
      conservatory.add(purlin);
    }
    // Cupola lantern crown atop the glasshouse
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 2.2, 16, 1, true), ironMat);
    cupola.position.y = 17.2;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.8, 16), this.kit.brass);
    finial.position.y = 19.0;
    conservatory.add(cupola, finial);
    this.envGroup.add(conservatory);

    // 6 Raised brick botanical garden beds overflowing with ferns & tropical foliage
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.70;
      const bx = Math.cos(ang) * 12.6;
      const bz = Math.sin(ang) * 12.6;
      const bed = new THREE.Group();
      const planter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 2.6), this.kit.brick);
      planter.position.y = 0.9;
      bed.add(planter);
      for (let f = -1; f <= 1; f++) {
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.15 + (f === 0 ? 0.35 : 0), 1),
          f === 0 ? this.kit.foliageLush : this.kit.foliageDeep,
        );
        bush.position.set(f * 1.25, 1.9, 0);
        bed.add(bush);
      }
      bed.position.set(bx, 0, bz);
      bed.rotation.y = -ang + Math.PI / 2;
      this.envGroup.add(bed);
    }

    this.addSunbeams([[-5, 16, -4, 0.20], [5, 16, -4, -0.20], [0, 17, -6, 0]], 0.06);
  }

  /** 8. Crossroads Plaza: radial cobblestone avenues, Hanoi tiled market pavilions, banyan trees & silk lantern festoons */
  private buildPlazaEnvironment() {
    const plazaTex = this.trackTex(makeMasonryTexture("#8c7a65", "#665847", 10, 6));
    plazaTex.repeat.set(20, 20);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.76, metalness: 0.06 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.envGroup.add(ground);

    // 8 Radial limestone avenues converging on the town crossroads
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const road = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 28), this.kit.limestone);
      road.position.set(Math.cos(ang) * 18, 0.04, Math.sin(ang) * 18);
      road.rotation.y = -ang + Math.PI / 2;
      this.envGroup.add(road);
    }

    // 6 Hanoi-inspired ochre heritage shophouses & carved timber market pavilions
    const hanoiTex = makeTownhouseFacadeTexture("#e8b85c", "#3e6b54", "#ffe39f");
    this.trackTex(hanoiTex.map);
    this.trackTex(hanoiTex.emissive);
    const hanoiMat = new THREE.MeshStandardMaterial({
      map: hanoiTex.map,
      emissive: "#ffffff",
      emissiveMap: hanoiTex.emissive,
      emissiveIntensity: 0.75,
      roughness: 0.74,
    });

    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.88 + (i / 5) * Math.PI * 0.76;
      const dist = 24.5;
      const pav = new THREE.Group();
      const lower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.2, 5.8), hanoiMat);
      lower.position.y = 2.6;
      const eaveLower = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.8, 4), this.kit.terracotta);
      eaveLower.position.y = 5.9;
      eaveLower.rotation.y = Math.PI / 4;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.6, 4.4), hanoiMat);
      upper.position.y = 7.6;
      const eaveUpper = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.1, 4), this.kit.terracotta);
      eaveUpper.position.y = 10.2;
      eaveUpper.rotation.y = Math.PI / 4;
      pav.add(lower, eaveLower, upper, eaveUpper);
      pav.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 1.5);
      pav.rotation.y = -ang - Math.PI / 2;
      this.envGroup.add(pav);
    }

    // 4 Spreading Banyan trees around the square
    for (const [bx, bz] of [[-17.5, 4.5], [17.5, 4.5], [-16.5, -13.5], [16.5, -13.5]]) {
      const banyan = this.makeTree("banyan", 1.15);
      banyan.position.set(bx, 0, bz);
      this.envGroup.add(banyan);
    }

    // Overhead silk lantern festoons swaying gently in the evening breeze
    const swayingLanterns: { mesh: THREE.Group; phase: number }[] = [];
    const lanternMats = [this.kit.lanternWarm, this.kit.lanternAccent, this.kit.lanternSec];
    for (let s = 0; s < 12; s++) {
      const ang = -Math.PI * 0.90 + (s / 11) * Math.PI * 0.80;
      const lantern = this.makeLantern(lanternMats[s % lanternMats.length], 0.92);
      lantern.position.set(Math.cos(ang) * 14.8, 7.6 + Math.sin(s * 0.9) * 0.5, Math.sin(ang) * 14.8 - 1);
      this.envGroup.add(lantern);
      swayingLanterns.push({ mesh: lantern, phase: s * 0.8 });
    }

    this.envAnimators.push((t) => {
      for (const l of swayingLanterns) {
        l.mesh.rotation.z = Math.sin(t * 1.5 + l.phase) * 0.09;
        l.mesh.rotation.x = Math.cos(t * 1.2 + l.phase) * 0.06;
      }
    });
  }

  /** 9. Cinema Coast: planked pine soundstage over sunset bay, timber-braced painted flats & tripod Fresnel lamps */
  private buildCinemaEnvironment() {
    this.addWaterSurface(-1.4);

    // Wide planked-pine coastal soundstage platform
    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.0, 24), this.kit.timberWarm);
    stageDeck.position.set(0, -0.35, -3);
    this.envGroup.add(stageDeck);

    // 5 Painted theatrical Mediterranean scenic backdrop flats braced with timber A-frames
    const flatColors = ["#e8c396", "#d9896c", "#f0dec0", "#c99b68", "#e2b586"];
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.78 + (i / 4) * Math.PI * 0.56;
      const dist = 16.5;
      const flatGroup = new THREE.Group();
      const facadeTex = makeTownhouseFacadeTexture(flatColors[i], "#4a6b5d", "#ffe19c");
      this.trackTex(facadeTex.map);
      this.trackTex(facadeTex.emissive);
      const flatMat = new THREE.MeshStandardMaterial({
        map: facadeTex.map,
        emissive: "#ffffff",
        emissiveMap: facadeTex.emissive,
        emissiveIntensity: 0.55,
        roughness: 0.78,
      });

      const h = 9.5 + (i % 2) * 2.2;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(5.8, h, 0.32), flatMat);
      panel.position.y = h * 0.5;
      // Visible wooden stage scaffolding braces behind the painted flat
      for (const sx of [-2.1, 2.1]) {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), this.kit.timberLight);
        upright.position.set(sx, h * 0.5, -0.3);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, h * 0.88, 0.22), this.kit.timberLight);
        brace.position.set(sx, h * 0.4, -1.8);
        brace.rotation.x = 0.36;
        flatGroup.add(upright, brace);
      }
      flatGroup.add(panel);
      flatGroup.position.set(Math.cos(ang) * dist, 0.15, Math.sin(ang) * dist - 1.5);
      flatGroup.rotation.y = -ang - Math.PI / 2;
      this.envGroup.add(flatGroup);
    }

    // 4 Tall tripod studio Fresnel spotlights with brass barn-door housings panning gently
    const lampHeads: { head: THREE.Group; baseRot: number; phase: number }[] = [];
    const lampSpots: [number, number, number][] = [
      [-13.5, 3.8, -0.55],
      [13.5, 3.8, 0.55],
      [-11.0, -9.5, -0.25],
      [11.0, -9.5, 0.25],
    ];
    lampSpots.forEach(([lx, lz, rot], idx) => {
      const rig = new THREE.Group();
      for (let leg = 0; leg < 3; leg++) {
        const a = (leg / 3) * Math.PI * 2;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 6.4, 7), this.kit.timberDark);
        strut.position.set(Math.cos(a) * 0.65, 3.1, Math.sin(a) * 0.65);
        strut.rotation.z = -Math.cos(a) * 0.16;
        strut.rotation.x = Math.sin(a) * 0.16;
        rig.add(strut);
      }
      const head = new THREE.Group();
      head.position.y = 6.4;
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.48, 1.25, 12), this.kit.darkIron);
      can.rotation.x = Math.PI / 2;
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.14, 14), this.kit.lanternWarm);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = 0.64;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.08, 8, 16), this.kit.brass);
      rim.position.z = 0.64;
      head.add(can, lens, rim);
      head.rotation.y = rot;
      rig.add(head);
      rig.position.set(lx, 0.15, lz);
      this.envGroup.add(rig);
      lampHeads.push({ head, baseRot: rot, phase: idx * 1.4 });
    });

    this.envAnimators.push((t) => {
      for (const l of lampHeads) {
        l.head.rotation.y = l.baseRot + Math.sin(t * 0.7 + l.phase) * 0.22;
      }
    });

    this.addSunbeams([[-11, 14, 2, 0.32], [11, 14, 2, -0.32]], 0.07);
  }

  /** 10. Paradox Island: rocky granite cove, wooden boat dock, keeper's stone cottage & striped coastal lighthouse */
  private buildLighthouseEnvironment() {
    this.addWaterSurface(-0.75);

    // Sculpted granite island headland & outlying sea stacks
    const rockSpots: [number, number, number, number, number][] = [
      [-10.5, -0.6, -6.5, 8.2, 3.2],
      [2.2, -0.7, -2.5, 11.5, 2.4],
      [-19.5, 0.5, -14.0, 5.2, 5.8],
      [18.5, 0.4, -15.5, 5.8, 6.2],
      [24.0, -0.2, -6.0, 4.0, 3.4],
    ];
    for (const [rx, ry, rz, rad, h] of rockSpots) {
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.72, rad, h, 9), this.kit.sandstone);
      rock.position.set(rx, ry, rz);
      rock.rotation.y = rx * 0.2;
      this.envGroup.add(rock);
    }

    // Weathered wooden boat jetty dock extending into the cove
    const dock = new THREE.Group();
    const planks = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 11.5), this.kit.timberWarm);
    planks.position.set(-4.2, 0.45, 7.2);
    dock.add(planks);
    for (const dz of [2.5, 6.2, 9.8, 12.4]) {
      for (const dx of [-6.0, -2.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.6, 8), this.kit.timberDark);
        post.position.set(dx, -0.1, dz);
        dock.add(post);
      }
    }
    const dockLantern = this.makeLantern(this.kit.lanternWarm, 0.78);
    dockLantern.position.set(-2.4, 1.8, 12.4);
    dock.add(dockLantern);
    this.envGroup.add(dock);

    // Keeper's stone cottage with slate roof & coastal pine trees
    const cottageTex = makeTownhouseFacadeTexture("#e6dec8", "#486573", "#ffd88e");
    this.trackTex(cottageTex.map);
    this.trackTex(cottageTex.emissive);
    const cottageMat = new THREE.MeshStandardMaterial({
      map: cottageTex.map,
      emissive: "#ffffff",
      emissiveMap: cottageTex.emissive,
      emissiveIntensity: 0.75,
      roughness: 0.75,
    });
    const cottage = this.makeGabledBuilding(5.8, 4.4, 4.8, cottageMat, this.kit.slate);
    cottage.position.set(-15.2, 0.85, -5.2);
    cottage.rotation.y = 0.38;
    this.envGroup.add(cottage);

    for (const [px, pz, sc] of [[-15.8, -10.2, 1.0], [11.8, -7.8, 1.1], [14.2, -3.5, 0.85]]) {
      const pine = this.makeTree("pine", sc);
      pine.position.set(px, 0.6, pz);
      this.envGroup.add(pine);
    }

    // Towering red-and-cream striped masonry Lighthouse on the western crag + rotating Fresnel beacon
    const lh = new THREE.Group();
    const bandCount = 5;
    for (let b = 0; b < bandCount; b++) {
      const rBot = 2.45 - b * 0.22;
      const rTop = 2.45 - (b + 1) * 0.22;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 2.7, 18),
        b % 2 === 0 ? this.kit.ivory : this.kit.terracotta,
      );
      seg.position.y = 1.35 + b * 2.7;
      lh.add(seg);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.55, 0.45, 18), this.kit.darkIron);
    gallery.position.y = 13.7;
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.0, 16), this.kit.lanternWarm);
    lanternGlass.position.y = 14.9;
    const cupola = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.7, 16), this.kit.copper);
    cupola.position.y = 16.7;
    lh.add(gallery, lanternGlass, cupola);

    // Dual sweeping golden Fresnel beacon cones
    const beaconPivot = new THREE.Group();
    beaconPivot.position.y = 14.9;
    const coneGeo = new THREE.ConeGeometry(3.4, 28, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.spec.palette.sun),
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const dir of [-1, 1]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.rotation.z = dir * (Math.PI / 2);
      cone.position.x = dir * 14.5;
      beaconPivot.add(cone);
    }
    lh.add(beaconPivot);
    lh.position.set(-10.2, 0.9, -6.2);
    this.envGroup.add(lh);

    this.envAnimators.push((t) => {
      beaconPivot.rotation.y = t * 0.55;
    });
  }

  /* ------------------------------------------------------------------ 10 Tactile Mechanical Hero Monuments */

  private buildBiomeHero(biome: BiomeKind) {
    switch (biome) {
      case "harbour_domino":
        this.buildHarbourHero();
        break;
      case "skyline_prism":
        this.buildSkylineHero();
        break;
      case "neon_foundry":
        this.buildFoundryHero();
        break;
      case "verdict_scales":
        this.buildVerdictHero();
        break;
      case "suspension_bridge":
        this.buildBridgeHero();
        break;
      case "chrono_maglev":
        this.buildChronoHero();
        break;
      case "morph_biodome":
        this.buildBiodomeHero();
        break;
      case "plaza_rings":
        this.buildPlazaHero();
        break;
      case "cinema_lot":
        this.buildCinemaHero();
        break;
      case "lighthouse_vault":
        this.buildLighthouseHero();
        break;
    }
  }

  /** 1. Domino Harbour Hero: Curved oak trestle track, swinging brass trigger hammer, 9 hinged wood-and-ivory dominoes & bell */
  private buildHarbourHero() {
    // Raised curved brass-trimmed oak domino track
    const railBase = new THREE.Mesh(new THREE.BoxGeometry(27, 0.45, 3.6), this.kit.timberDark);
    railBase.position.set(0, 0.85, -3.5);
    const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.14, 3.8), this.kit.brass);
    brassTrim.position.set(0, 1.12, -3.5);
    this.heroGroup.add(railBase, brassTrim);

    // Swinging brass trigger pendulum hammer on left end
    const gantry = new THREE.Group();
    gantry.position.set(-12.6, 1.1, -3.5);
    const postF = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 8.2, 10), this.kit.timberDark);
    postF.position.set(0, 4.1, 1.3);
    const postB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 8.2, 10), this.kit.timberDark);
    postB.position.set(0, 4.1, -1.3);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.0, 10), this.kit.brass);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = 8.0;

    const pendulum = new THREE.Group();
    pendulum.position.y = 8.0;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8), this.kit.brass);
    rod.position.y = -2.3;
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), this.kit.copper);
    bob.rotation.z = Math.PI / 2;
    bob.position.y = -4.6;
    pendulum.add(rod, bob);
    gantry.add(postF, postB, bar, pendulum);
    this.heroGroup.add(gantry);

    // 9 Carved mahogany & ivory-inlaid domino tiles hinged at their base
    const dominoes: THREE.Group[] = [];
    for (let i = 0; i < 9; i++) {
      const pivot = new THREE.Group();
      const x = -10.2 + i * 2.55;
      const z = -3.5 - Math.sin((i / 8) * Math.PI) * 1.1;
      pivot.position.set(x, 1.18, z);

      const tile = new THREE.Group();
      tile.position.y = 3.5;
      const woodBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 7.0, 3.4), this.kit.timberWarm);
      const ivoryFront = new THREE.Mesh(new THREE.BoxGeometry(0.78, 6.4, 2.95), this.kit.ivory);
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 3.05), this.kit.brass);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.30, 3.5), i % 2 === 0 ? this.kit.brass : this.kit.copper);
      crown.position.y = 3.55;
      tile.add(woodBody, ivoryFront, divider, crown);

      // Carved brass domino pips
      const pipPositions: [number, number][] = [
        [1.6, -0.7],
        [1.6, 0.7],
        [-1.6, 0],
        ...(i % 2 === 0 ? [[-2.3, -0.7], [-0.9, 0.7]] as [number, number][] : []),
      ];
      for (const [py, pz] of pipPositions) {
        const pip = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.86, 10), this.kit.brass);
        pip.rotation.z = Math.PI / 2;
        pip.position.set(0, py, pz);
        tile.add(pip);
      }

      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.6, 10), this.kit.brass);
      hinge.rotation.x = Math.PI / 2;
      pivot.add(tile, hinge);
      this.heroGroup.add(pivot);
      dominoes.push(pivot);
    }

    // Harbour brass bell tower at the right end of the cascade
    const bellFrame = new THREE.Group();
    bellFrame.position.set(12.6, 1.1, -3.5);
    const bPostF = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 8.6, 10), this.kit.timberDark);
    bPostF.position.set(0, 4.3, 1.3);
    const bPostB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 8.6, 10), this.kit.timberDark);
    bPostB.position.set(0, 4.3, -1.3);
    const bRoof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.6, 4), this.kit.terracotta);
    bRoof.position.y = 9.3;
    bRoof.rotation.y = Math.PI / 4;
    const bellPivot = new THREE.Group();
    bellPivot.position.y = 7.9;
    const bellCone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.05, 1.5, 16), this.kit.brass);
    bellCone.position.y = -0.8;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), this.kit.lanternWarm);
    clapper.position.y = -1.6;
    bellPivot.add(bellCone, clapper);
    bellFrame.add(bPostF, bPostB, bRoof, bellPivot);
    this.heroGroup.add(bellFrame);

    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      pendulum.rotation.z = Math.sin(t * 2.1) * 0.32 + pulse * 0.45;
      dominoes.forEach((dom, i) => {
        const tipped = i < breakthroughs;
        const targetTilt = tipped ? -0.42 : Math.sin(t * 1.2 + i * 0.45) * 0.025;
        dom.rotation.z += (targetTilt - dom.rotation.z) * Math.min(1, dt * 4.5);
      });
      bellPivot.rotation.z = Math.sin(t * 4.5) * (0.06 + pulse * 0.55);
    });
  }

  /** 2. Mirror Skyline Hero: Stepped walnut-and-brass camera obscura plinth, meshing gears, gimbals, 3 spyglasses & crown prism */
  private buildSkylineHero() {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 1.4, 16), this.kit.timberDark);
    plinth.position.set(0, 0.9, -1.6);
    this.heroGroup.add(plinth);

    // Flat meshing brass azimuth gear around the observatory base
    const baseGear = this.makeGear(5.2, 0.36, 22, this.kit.brass);
    baseGear.rotation.x = Math.PI / 2;
    baseGear.position.set(0, 1.72, -1.6);
    const sidePinion = this.makeGear(1.65, 0.42, 10, this.kit.copper);
    sidePinion.rotation.x = Math.PI / 2;
    sidePinion.position.set(6.95, 1.72, -1.6);
    this.heroGroup.add(baseGear, sidePinion);

    // Twin brass meridian cradle pillars
    for (const sx of [-4.8, 4.8]) {
      const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 6.2, 12), this.kit.brass);
      cradle.position.set(sx, 4.6, -1.6);
      this.heroGroup.add(cradle);
    }

    // Nested brass gimbal rings + crown-glass optical prism
    const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.20, 12, 48), this.kit.brass);
    gimbalOuter.position.set(0, 7.2, -1.6);

    const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.16, 12, 48), this.kit.copper);
    gimbalInner.position.set(0, 7.2, -1.6);

    const prismGroup = new THREE.Group();
    prismGroup.position.set(0, 7.2, -1.6);
    const amberCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.35, 0), this.kit.amberGlass);
    const jadeShell = new THREE.Mesh(new THREE.OctahedronGeometry(2.85, 0), this.kit.jadeGlass);
    jadeShell.rotation.y = Math.PI / 4;
    const brassFrame = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.92, 0),
      new THREE.MeshStandardMaterial({ color: "#d6a34a", metalness: 0.85, roughness: 0.25, wireframe: true }),
    );
     brassFrame.rotation.y = Math.PI / 4;
    prismGroup.add(amberCore, jadeShell, brassFrame);
    this.heroGroup.add(gimbalOuter, gimbalInner, prismGroup);

    // 3 Articulated brass viewfinder spyglasses orbiting the plinth
    const turret = new THREE.Group();
    turret.position.set(0, 3.2, -1.6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const arm = new THREE.Group();
      arm.rotation.y = a;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.24), this.kit.darkIron);
      strut.position.set(5.4, 1.1, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 2.5, 14), this.kit.brass);
      barrel.rotation.z = Math.PI / 3.2;
      barrel.position.set(5.1, 2.4, 0);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 14), this.kit.lanternWarm);
      lens.rotation.z = Math.PI / 3.2;
      lens.position.set(4.1, 3.05, 0);
      arm.add(strut, barrel, lens);
      turret.add(arm);
    }
    this.heroGroup.add(turret);

    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      const gearRate = 0.28 + pulse * 1.4;
      baseGear.rotation.z += dt * gearRate;
      sidePinion.rotation.z -= dt * gearRate * (22 / 10);
      gimbalOuter.rotation.y = t * 0.45 + breakthroughs * 0.52;
      gimbalInner.rotation.x = t * 0.62;
      gimbalInner.rotation.z = Math.sin(t * 0.8) * 0.4;
      prismGroup.rotation.y += dt * (0.65 + pulse * 2.2);
      prismGroup.position.y = 7.2 + Math.sin(t * 1.5) * 0.28;
      const targetTurret = (breakthroughs * Math.PI * 2) / 3;
      turret.rotation.y += (targetTurret - turret.rotation.y) * Math.min(1, dt * 3.2);
    });
  }

  /** 3. Spectrum Foundry Hero: Toothed brass sorting table, 3 copper crucibles, blacksmith anvil, trip-hammer & bellows */
  private buildFoundryHero() {
    const hearth = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.4, 1.1, 24), this.kit.limestone);
    hearth.position.set(0, 0.55, -2.0);
    this.heroGroup.add(hearth);

    const rotaryGear = this.makeGear(6.8, 0.38, 26, this.kit.brass);
    rotaryGear.rotation.x = Math.PI / 2;
    rotaryGear.position.set(0, 1.25, -2.0);
    this.heroGroup.add(rotaryGear);

    // 3 Hammered-copper & ceramic sorting crucibles with glowing molten amber cores
    const crucibles: THREE.Group[] = [];
    const glowMats = [this.kit.lanternWarm, this.kit.amberGlass, this.kit.lanternAccent];
    for (let i = -1; i <= 1; i++) {
      const unit = new THREE.Group();
      unit.position.set(i * 5.6, 1.45, -2.2 + Math.abs(i) * 0.8);

      // Cast-iron trunnion A-frame stands
      for (const sx of [-2.1, 2.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.45), this.kit.darkIron);
        leg.position.set(sx, 1.8, 0);
        unit.add(leg);
      }

      const potPivot = new THREE.Group();
      potPivot.position.y = 3.1;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.35, 3.1, 18), this.kit.copper);
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.14, 10, 28), this.kit.brass);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.7;
      const molten = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.45, 18), glowMats[i + 1]);
      molten.position.y = 1.42;
      potPivot.add(pot, band, molten);
      unit.add(potPivot);
      this.heroGroup.add(unit);
      crucibles.push(potPivot);
    }

    // Foreground blacksmith's anvil & mechanical trip-hammer on left, breathing bellows on right
    const anvilGroup = new THREE.Group();
    anvilGroup.position.set(-4.2, 1.1, 2.8);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 1.5, 12), this.kit.timberDark);
    stump.position.y = 0.75;
    const anvilBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.95), this.kit.darkIron);
    anvilBody.position.y = 1.9;
    const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 10), this.kit.darkIron);
    anvilHorn.rotation.z = -Math.PI / 2;
    anvilHorn.position.set(1.55, 1.98, 0);
    const hammerPivot = new THREE.Group();
    hammerPivot.position.set(-2.4, 2.6, 0);
    const haft = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.24), this.kit.timberLight);
    haft.position.x = 1.2;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.1, 0.65), this.kit.brass);
    head.position.set(2.35, -0.25, 0);
    hammerPivot.add(haft, head);
    anvilGroup.add(stump, anvilBody, anvilHorn, hammerPivot);
    this.heroGroup.add(anvilGroup);

    const bellows = new THREE.Group();
    bellows.position.set(4.6, 1.8, 2.8);
    bellows.rotation.y = -0.5;
    const bBot = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4), this.kit.timberDark);
    bBot.rotation.z = Math.PI / 2;
    bBot.scale.y = 0.25;
    const bTop = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4), this.kit.timberWarm);
    bTop.rotation.z = Math.PI / 2;
    bTop.scale.y = 0.25;
    bTop.position.y = 0.45;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 10), this.kit.brass);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.x = -1.6;
    bellows.add(bBot, bTop, nozzle);
    this.heroGroup.add(bellows);

    this.heroAnimators.push((t, dt, _bt, _res, pulse) => {
      rotaryGear.rotation.z += dt * (0.18 + pulse * 1.1);
      crucibles.forEach((c, idx) => {
        c.rotation.x = Math.sin(t * 1.5 + idx * 1.6) * 0.14 + pulse * 0.26;
      });
      hammerPivot.rotation.z = Math.abs(Math.sin(t * 2.4)) * 0.42 - pulse * 0.35;
      bTop.rotation.z = Math.PI / 2 + Math.sin(t * 2.2) * 0.16;
      bTop.position.y = 0.45 + Math.sin(t * 2.2) * 0.14;
    });
  }

  /** 4. Verdict Tower Hero: Stepped marble pedestal, visible escapement wheel & dial, brass balance beam & plumb pans */
  private buildVerdictHero() {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.1, 1.8, 20), this.kit.limestone);
    pedestal.position.set(0, 1.1, -2.0);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, 9.2, 16), this.kit.brass);
    column.position.set(0, 6.4, -2.0);
    this.heroGroup.add(pedestal, column);

    // Engraved ivory verdict dial & toothed brass escapement gear at fulcrum
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.22, 24), this.kit.ivory);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 11.1, -1.55);
    const escapement = this.makeGear(2.25, 0.24, 18, this.kit.copper);
    escapement.position.set(0, 11.1, -1.85);
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 6), this.kit.terracotta);
    needle.position.set(0, 11.1, -1.35);
    this.heroGroup.add(dial, escapement, needle);

    // Articulated brass balance beam + gravity-plumb hanging pans
    const beam = new THREE.Group();
    beam.position.set(0, 11.1, -2.0);
    const mainBar = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.46, 0.48), this.kit.brass);
    const archBrace = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 8, 24, Math.PI), this.kit.brass);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), this.kit.amberGlass);
    finial.position.y = 3.1;
    beam.add(mainBar, archBrace, finial);

    const makePanAssembly = (xPos: number, weightMat: THREE.Material) => {
      const hanger = new THREE.Group();
      hanger.position.set(xPos, 0, 0);
      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * Math.PI * 2;
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.4, 6), this.kit.brass);
        chain.position.set(Math.cos(a) * 0.9, -2.1, Math.sin(a) * 0.9);
        chain.rotation.z = Math.cos(a) * 0.36;
        chain.rotation.x = -Math.sin(a) * 0.36;
        hanger.add(chain);
      }
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.55, 0.46, 20), this.kit.copper);
      dish.position.y = -4.2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.11, 8, 28), this.kit.brass);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -4.0;
      const weightA = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.65, 0.95, 12), weightMat);
      weightA.position.set(-0.45, -3.6, 0.2);
      const weightB = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.72, 12), this.kit.ivory);
      weightB.position.set(0.55, -3.7, -0.25);
      hanger.add(dish, rim, weightA, weightB);
      return hanger;
    };

    const panL = makePanAssembly(-6.6, this.kit.jadeGlass);
    const panR = makePanAssembly(6.6, this.kit.amberGlass);
    beam.add(panL, panR);
    this.heroGroup.add(beam);

    this.heroAnimators.push((t, dt, _bt, _res, pulse) => {
      const target = this.scaleTilt + Math.sin(t * 1.05) * 0.055;
      beam.rotation.z += (target - beam.rotation.z) * Math.min(1, dt * 3.4);
      // Keep hanging pans vertical under gravity!
      panL.rotation.z = -beam.rotation.z;
      panR.rotation.z = -beam.rotation.z;
      needle.rotation.z = beam.rotation.z * 1.8;
      escapement.rotation.z = -beam.rotation.z * 2.4 + pulse * 0.5;
    });
  }

  /** 5. Skyline Spans Hero: Twin stone towers, parabolic catenary brass cables, keystone arch & counterweight gears */
  private buildBridgeHero() {
    // Twin stone & riveted-iron suspension towers
    const winchGears: THREE.Group[] = [];
    for (const sx of [-10.2, 10.2]) {
      const tower = new THREE.Group();
      tower.position.set(sx, 0, -2.0);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 6.2), this.kit.limestone);
      pier.position.y = 1.4;
      const legF = new THREE.Mesh(new THREE.BoxGeometry(1.35, 13.5, 1.35), this.kit.limestone);
      legF.position.set(0, 9.2, 2.0);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(1.35, 13.5, 1.35), this.kit.limestone);
      legB.position.set(0, 9.2, -2.0);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 5.8), this.kit.terracotta);
      lintel.position.set(0, 14.8, 0);
      const saddleF = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 12), this.kit.brass);
      saddleF.rotation.x = Math.PI / 2;
      saddleF.position.set(0, 15.8, 2.0);
      const saddleB = saddleF.clone();
      saddleB.position.z = -2.0;

      const gear = this.makeGear(1.35, 0.30, 12, this.kit.brass);
      gear.position.set(0, 5.4, 2.85);
      winchGears.push(gear);

      tower.add(pier, legF, legB, lintel, saddleF, saddleB, gear);
      this.heroGroup.add(tower);
    }

    // Timber-planked truss bridge deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.65, 4.8), this.kit.timberWarm);
    deck.position.set(0, 3.4, -2.0);
    this.heroGroup.add(deck);

    // Parabolic catenary brass main cables & vertical suspender rods
    const suspenders: THREE.Mesh[] = [];
    const span = 20.4;
    const steps = 12;
    for (const sz of [-0.05, -3.95]) {
      for (let i = 0; i < steps; i++) {
        const u0 = i / steps - 0.5;
        const u1 = (i + 1) / steps - 0.5;
        const x0 = u0 * span;
        const x1 = u1 * span;
        const y0 = 6.2 + 9.4 * (4 * u0 * u0);
        const y1 = 6.2 + 9.4 * (4 * u1 * u1);
        const dx = x1 - x0;
        const dy = y1 - y0;
        const segLen = (dx * dx + dy * dy) ** 0.5;
        const cableSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, segLen, 8), this.kit.brass);
        cableSeg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, sz);
        cableSeg.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
        this.heroGroup.add(cableSeg);

        if (i > 0) {
          const rodH = y0 - 3.7;
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, rodH, 6), this.kit.copper);
          rod.position.set(x0, 3.7 + rodH * 0.5, sz);
          this.heroGroup.add(rod);
          suspenders.push(rod);
        }
      }
    }

    // Central brass Keystone Arch & sequential bridge lanterns
    const keystone = new THREE.Group();
    keystone.position.set(0, 3.8, -2.0);
    const archF = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.24, 10, 28, Math.PI), this.kit.brass);
    archF.position.z = 2.1;
    const archB = archF.clone();
    archB.position.z = -2.1;
    const keystoneGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), this.kit.amberGlass);
    keystoneGem.position.y = 3.35;
    keystone.add(archF, archB, keystoneGem);
    this.heroGroup.add(keystone);

    const lanterns: THREE.Group[] = [];
    for (let l = 0; l < 7; l++) {
      const lan = this.makeLantern(l % 2 === 0 ? this.kit.lanternWarm : this.kit.lanternAccent, 0.65);
      lan.position.set(-9 + l * 3.0, 4.35, 0.25);
      this.heroGroup.add(lan);
      lanterns.push(lan);
    }

    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      winchGears.forEach((g, idx) => {
        g.rotation.z += dt * (0.4 + pulse * 1.8) * (idx === 0 ? 1 : -1);
      });
      keystoneGem.rotation.y += dt * (0.9 + pulse * 2.5);
      keystone.position.y = 3.8 + Math.sin(t * 1.6) * 0.08 + pulse * 0.22;
      suspenders.forEach((r, idx) => {
        const wave = 1 + Math.sin(t * 2.2 + idx * 0.5) * 0.02 + pulse * 0.05;
        r.scale.set(wave, 1, wave);
      });
      lanterns.forEach((lan, idx) => {
        const lit = idx <= breakthroughs;
        lan.scale.setScalar(lit ? 1.12 : 0.85);
      });
    });
  }

  /** 6. Chrono Express Hero: Heritage mahogany & brass tramcar on 6 spoked spinning wheels + 3 semaphore signal posts */
  private buildChronoHero() {
    const tram = new THREE.Group();
    tram.position.set(0, 4.7, -2.2);

    // Varnished mahogany lower coach, cream window band, copper clerestory roof & brass cowcatcher
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.45, 2.55), this.kit.darkIron);
    chassis.position.y = 0.25;
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.25, 2.45), this.kit.timberDark);
    lowerPanel.position.y = 1.05;
    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.1, 2.38), this.kit.ivory);
    windowBand.position.y = 2.15;
    // Glowing coach windows
    for (let w = -3; w <= 3; w++) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.76, 2.44), this.kit.lanternWarm);
      pane.position.set(w * 1.28, 2.15, 0);
      tram.add(pane);
    }
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.32, 10.4, 12), this.kit.copper);
    roof.rotation.z = Math.PI / 2;
    roof.scale.x = 0.36;
    roof.position.y = 2.85;
    const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.35, 14), this.kit.lanternWarm);
    headlamp.rotation.z = Math.PI / 2;
    headlamp.position.set(5.25, 1.35, 0);
    const pantograph = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 6, 4), this.kit.brass);
    pantograph.position.set(0, 3.8, 0);
    tram.add(chassis, lowerPanel, windowBand, roof, headlamp, pantograph);

    // 6 Spoked brass railway wheels (3 axles)
    const wheels: THREE.Group[] = [];
    for (const wx of [-3.6, 0, 3.6]) {
      for (const wz of [-1.05, 1.05]) {
        const wheel = this.makeGear(0.54, 0.16, 8, this.kit.brass);
        wheel.position.set(wx, 0.06, wz);
        tram.add(wheel);
        wheels.push(wheel);
      }
    }
    this.heroGroup.add(tram);

    // 3 Mechanical railway semaphore signal posts (Past / Now / Next) along the viaduct
    const semaphoreArms: THREE.Group[] = [];
    for (let s = -1; s <= 1; s++) {
      const post = new THREE.Group();
      post.position.set(s * 9.5, 4.1, 0.25);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 8), this.kit.darkIron);
      mast.position.y = 2.6;
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 8), this.kit.brass);
      finial.position.y = 5.4;
      const armPivot = new THREE.Group();
      armPivot.position.set(0, 4.6, 0.16);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 0.10), this.kit.terracotta);
      blade.position.x = 0.85;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.12), this.kit.ivory);
      stripe.position.x = 1.35;
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.16, 12), this.kit.lanternWarm);
      lens.rotation.x = Math.PI / 2;
      armPivot.add(blade, stripe, lens);
      post.add(mast, finial, armPivot);
      this.heroGroup.add(post);
      semaphoreArms.push(armPivot);
    }

    let travel = 24;
    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      const spd = 7.5 + pulse * 18;
      travel += dt * spd;
      const span = 50;
      tram.position.x = (travel % span) - span * 0.5;
      for (const w of wheels) {
        w.rotation.z -= (dt * spd) / 0.54;
      }
      semaphoreArms.forEach((arm, idx) => {
        const cleared = breakthroughs > idx;
        const targetAngle = cleared ? 0.58 : -0.15 + Math.sin(t * 1.4 + idx) * 0.05;
        arm.rotation.z += (targetAngle - arm.rotation.z) * Math.min(1, dt * 4.0);
      });
    });
  }

  /** 7. Morph Lab Hero: Walnut apothecary turntable, 3 bubbling glass alembics, copper coils & 8-petal blooming jade lotus */
  private buildBiodomeHero() {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.5, 1.1, 24), this.kit.timberDark);
    pedestal.position.set(0, 0.9, -1.2);
    const valveGear = this.makeGear(5.4, 0.28, 24, this.kit.brass);
    valveGear.rotation.x = Math.PI / 2;
    valveGear.position.set(0, 1.56, -1.2);
    this.heroGroup.add(pedestal, valveGear);

    // 3 Blown-glass Alembic Flasks (Prefix, Root, Suffix) connected by copper distillation tubes
    const elixirMats = [this.kit.jadeGlass, this.kit.amberGlass, this.kit.lanternAccent];
    const flaskBubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const fx = Math.cos(a) * 4.4;
      const fz = -1.2 + Math.sin(a) * 4.4;

      const stand = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.45, 14), this.kit.brass);
      stand.position.set(fx, 1.85, fz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.35, 18, 16), elixirMats[i]);
      bulb.position.set(fx, 3.1, fz);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 1.7, 12), elixirMats[i]);
      neck.position.set(fx, 4.5, fz);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.10, 8, 18), this.kit.copper);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(fx, 5.2, fz);

      // Copper coil feeding toward central lotus
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.5, 8), this.kit.copper);
      tube.position.set(fx * 0.5, 4.9, -1.2 + Math.sin(a) * 2.2);
      tube.rotation.z = Math.cos(a) * 1.35;
      tube.rotation.x = -Math.sin(a) * 1.35;

      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), this.kit.lanternWarm);
      bubble.position.set(fx, 3.1, fz);
      flaskBubbles.push(bubble);

      this.heroGroup.add(stand, bulb, neck, collar, tube, bubble);
    }

    // Central 8-petal articulated Jade-and-Amber Botanical Crystal Lotus
    const lotusGroup = new THREE.Group();
    lotusGroup.position.set(0, 5.4, -1.2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, 3.8, 12), this.kit.verdigris);
    stem.position.y = -1.9;
    const stamen = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), this.kit.lanternWarm);
    stamen.position.y = 0.65;
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.12, 10, 44), this.kit.brass);
    haloRing.rotation.x = Math.PI / 2.3;
    lotusGroup.add(stem, stamen, haloRing);

    const petals: THREE.Group[] = [];
    for (let p = 0; p < 8; p++) {
      const ang = (p / 8) * Math.PI * 2;
      const holder = new THREE.Group();
      holder.rotation.y = ang;
      const hinge = new THREE.Group();
      hinge.position.set(0.65, 0.1, 0);
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.88, 3.1, 5),
        p % 2 === 0 ? this.kit.jadeGlass : this.kit.amberGlass,
      );
      blade.scale.z = 0.32;
      blade.position.y = 1.55;
      hinge.add(blade);
      holder.add(hinge);
      lotusGroup.add(holder);
      petals.push(hinge);
    }
    this.heroGroup.add(lotusGroup);

    this.heroAnimators.push((t, dt, _bt, resonance, pulse) => {
      valveGear.rotation.z += dt * (0.25 + pulse * 1.2);
      lotusGroup.rotation.y += dt * 0.35;
      haloRing.rotation.z -= dt * 0.55;
      stamen.scale.setScalar(1 + Math.sin(t * 2.4) * 0.08 + pulse * 0.25);
      const openAngle = -0.32 - resonance * 0.58 - pulse * 0.22;
      petals.forEach((pet, idx) => {
        pet.rotation.z = openAngle + Math.sin(t * 1.6 + idx * 0.7) * 0.05;
      });
      flaskBubbles.forEach((b, idx) => {
        const cycle = ((t * 0.85 + idx * 0.33) % 1);
        b.position.y = 2.6 + cycle * 2.2;
        b.scale.setScalar(0.6 + Math.sin(cycle * Math.PI) * 0.65);
      });
    });
  }

  /** 8. Crossroads Plaza Hero: Octagonal stone dais, 3 concentric brass compass rings, compass needle & 6 lantern obelisks */
  private buildPlazaHero() {
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.6, 0.85, 8), this.kit.limestone);
    dais.position.set(0, 0.42, -1.2);
    this.heroGroup.add(dais);

    // 3 Concentric counter-rotating engraved brass & verdigris compass sundial rings
    const rings: THREE.Object3D[] = [];
    const ringConfigs: [number, number, THREE.Material][] = [
      [3.1, 14, this.kit.brass],
      [5.1, 20, this.kit.verdigris],
      [7.1, 26, this.kit.copper],
    ];
    for (const [rad, teeth, mat] of ringConfigs) {
      const rGear = this.makeGear(rad, 0.22, teeth, mat);
      rGear.rotation.x = Math.PI / 2;
      rGear.position.set(0, 0.96, -1.2);
      this.heroGroup.add(rGear);
      rings.push(rGear);
    }

    // Central carved timber & brass Compass Spire + giant balanced brass compass needle
    const spire = new THREE.Group();
    spire.position.set(0, 0.9, -1.2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 2.8, 8), this.kit.timberDark);
    hub.position.y = 1.4;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.2, 8), this.kit.terracotta);
    cap.position.y = 3.4;

    const needlePivot = new THREE.Group();
    needlePivot.position.y = 4.25;
    const northPtr = new THREE.Mesh(new THREE.ConeGeometry(0.46, 3.6, 4), this.kit.brass);
    northPtr.rotation.z = -Math.PI / 2;
    northPtr.position.x = 1.8;
    const southPtr = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.8, 4), this.kit.copper);
    southPtr.rotation.z = Math.PI / 2;
    southPtr.position.x = -1.4;
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), this.kit.lanternWarm);
    needlePivot.add(northPtr, southPtr, jewel);

    spire.add(hub, cap, needlePivot);
    this.heroGroup.add(spire);

    // 6 District avenue lantern obelisks around the compass perimeter
    const obeliskLanterns: THREE.Group[] = [];
    const lMats = [this.kit.lanternWarm, this.kit.lanternAccent, this.kit.lanternSec];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const ox = Math.cos(ang) * 8.2;
      const oz = -1.2 + Math.sin(ang) * 8.2;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 4.4, 8), this.kit.timberDark);
      pillar.position.set(ox, 2.6, oz);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.72, 4), this.kit.terracotta);
      roof.position.set(ox, 5.2, oz);
      roof.rotation.y = Math.PI / 4;
      const lan = this.makeLantern(lMats[i % lMats.length], 0.95);
      lan.position.set(ox, 4.1, oz);
      this.heroGroup.add(pillar, roof, lan);
      obeliskLanterns.push(lan);
    }

    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      rings.forEach((r, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        r.rotation.z += dt * (0.16 + idx * 0.06 + pulse * 0.8) * dir;
      });
      const targetHeading = (breakthroughs * Math.PI) / 3 + Math.sin(t * 1.3) * 0.08;
      needlePivot.rotation.y += (targetHeading - needlePivot.rotation.y) * Math.min(1, dt * 3.5);
      obeliskLanterns.forEach((lan, idx) => {
        const active = idx < breakthroughs;
        const targetY = active ? 4.45 : 3.85;
        lan.position.y += (targetY - lan.position.y) * Math.min(1, dt * 3.5);
      });
    });
  }

  /** 9. Cinema Coast Hero: Oak dolly turntable, vintage mahogany-and-brass film camera, twin spoked reels & hinged clapperboard */
  private buildCinemaHero() {
    const turntable = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.2, 0.65, 28), this.kit.timberDark);
    turntable.position.set(0, 0.45, -2.2);
    const brassTrack = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.14, 10, 48), this.kit.brass);
    brassTrack.rotation.x = Math.PI / 2;
    brassTrack.position.set(0, 0.80, -2.2);
    this.heroGroup.add(turntable, brassTrack);

    // Vintage Mahogany & Brass Motion-Picture Camera on oak tripod
    const camRig = new THREE.Group();
    camRig.position.set(-2.8, 0.8, -2.0);
    for (let leg = 0; leg < 3; leg++) {
      const a = (leg / 3) * Math.PI * 2;
      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.4, 8), this.kit.timberWarm);
      lMesh.position.set(Math.cos(a) * 1.1, 2.1, Math.sin(a) * 1.1);
      lMesh.rotation.z = -Math.cos(a) * 0.24;
      lMesh.rotation.x = Math.sin(a) * 0.24;
      camRig.add(lMesh);
    }

    const camHead = new THREE.Group();
    camHead.position.y = 4.8;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.2), this.kit.timberDark);
    const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.5, 16), this.kit.brass);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.z = 2.1;
    const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.18, 16), this.kit.lanternWarm);
    lensGlass.rotation.x = Math.PI / 2;
    lensGlass.position.z = 2.86;

    const reelFront = this.makeGear(1.35, 0.28, 12, this.kit.brass);
    reelFront.rotation.y = Math.PI / 2;
    reelFront.position.set(0, 2.1, 0.85);
    const reelBack = this.makeGear(1.35, 0.28, 12, this.kit.copper);
    reelBack.rotation.y = Math.PI / 2;
    reelBack.position.set(0, 2.1, -0.95);

    camHead.add(box, lensBarrel, lensGlass, reelFront, reelBack);
    camHead.rotation.y = 0.25;
    camRig.add(camHead);
    this.heroGroup.add(camRig);

    // Giant striped wood-and-chalk Director's Clapperboard with working hinged top clap-stick
    const clapperGroup = new THREE.Group();
    clapperGroup.position.set(3.4, 3.6, -2.2);
    clapperGroup.rotation.y = -0.22;

    const slateBoard = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.36), this.kit.slate);
    const frameRim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.26, 0.42), this.kit.timberLight);
    frameRim.position.y = -1.95;
    // Lower striped bar
    const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.52, 0.42), this.kit.darkIron);
    lowerBar.position.y = 2.12;
    for (let s = -2; s <= 2; s++) {
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.54, 0.45), this.kit.ivory);
      chevron.position.set(s * 1.1, 2.12, 0);
      chevron.rotation.z = 0.35;
      clapperGroup.add(chevron);
    }

    // Hinged top clap-stick pivoting on left brass hinge pin
    const clapHinge = new THREE.Group();
    clapHinge.position.set(-2.8, 2.38, 0);
    const topStick = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.52, 0.42), this.kit.darkIron);
    topStick.position.set(2.85, 0.26, 0);
    clapHinge.add(topStick);
    for (let s = 0; s < 5; s++) {
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.54, 0.45), this.kit.ivory);
      chevron.position.set(0.65 + s * 1.1, 0.26, 0);
      chevron.rotation.z = -0.35;
      clapHinge.add(chevron);
    }
    const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 12), this.kit.brass);
    hingePin.rotation.x = Math.PI / 2;
    clapHinge.add(hingePin);

    clapperGroup.add(slateBoard, frameRim, lowerBar, clapHinge);
    this.heroGroup.add(clapperGroup);

    this.heroAnimators.push((t, dt, _bt, _res, pulse) => {
      const spin = 1.1 + pulse * 3.2;
      reelFront.rotation.z += dt * spin;
      reelBack.rotation.z += dt * spin;
      camHead.rotation.y = 0.25 + Math.sin(t * 0.7) * 0.12;
      // Snaps closed sharply when pulse fires, otherwise hovers cocked open ready for "Action!"
      const openAngle = Math.max(0.02, 0.38 * (1 - pulse * 1.3) + Math.sin(t * 1.8) * 0.04);
      clapHinge.rotation.z = openAngle;
    });
  }

  /** 10. Paradox Island Hero: Carved stone vault archway, 4 concentric toothed brass astrolabe rings, tumblers & sunstone */
  private buildLighthouseHero() {
    const vaultCenter = new THREE.Vector3(2.4, 6.4, -2.4);

    // Rusticated limestone archway anchoring the coastal astrolabe vault
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 1.4, 16), this.kit.limestone);
    plinth.position.set(2.4, 0.8, -2.4);
    const outerArch = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.85, 10, 32, Math.PI * 1.25), this.kit.limestone);
    outerArch.rotation.z = -Math.PI * 0.125;
    outerArch.position.copy(vaultCenter);
    this.heroGroup.add(plinth, outerArch);

    // 4 Concentric toothed-brass & verdigris-copper Astrolabe Gimbal Cipher Rings
    const astrolabeRings: THREE.Group[] = [];
    const ringSpecs: [number, number, THREE.Material][] = [
      [5.2, 24, this.kit.brass],
      [4.1, 18, this.kit.verdigris],
      [3.0, 14, this.kit.copper],
      [2.0, 10, this.kit.brass],
    ];
    for (const [rad, teeth, mat] of ringSpecs) {
      const ring = this.makeGear(rad, 0.28, teeth, mat);
      // Hollow out center visually by adding a matching inner torus rim
      ring.children[0].visible = false;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.20, 12, 44), mat);
      ring.add(torus);
      ring.position.copy(vaultCenter);
      this.heroGroup.add(ring);
      astrolabeRings.push(ring);
    }

    // Central faceted warm-amber Sunstone Core
    const sunstone = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), this.kit.amberGlass);
    sunstone.position.copy(vaultCenter);
    this.heroGroup.add(sunstone);

    // 6 Sliding brass combination tumbler bolts mounted around the stone arch
    const bolts: { mesh: THREE.Mesh; ang: number }[] = [];
    for (let b = 0; b < 6; b++) {
      const ang = (b / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.5, 10), this.kit.brass);
      bolt.rotation.z = ang - Math.PI / 2;
      this.heroGroup.add(bolt);
      bolts.push({ mesh: bolt, ang });
    }

    this.heroAnimators.push((t, dt, breakthroughs, _res, pulse) => {
      astrolabeRings.forEach((ring, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z += dt * (0.35 + i * 0.14 + pulse * 1.6) * dir;
        ring.rotation.y = Math.sin(t * 0.55 + i * 0.9) * (0.22 + i * 0.08);
        ring.rotation.x = Math.cos(t * 0.42 + i * 0.7) * (0.14 * i);
      });
      sunstone.rotation.y += dt * (0.9 + pulse * 2.4);
      sunstone.scale.setScalar(1 + Math.sin(t * 2.2) * 0.06 + pulse * 0.28);

      bolts.forEach((b, idx) => {
        const locked = idx < breakthroughs;
        const r = locked ? 5.35 : 6.15;
        b.mesh.position.set(
          vaultCenter.x + Math.cos(b.ang) * r,
          vaultCenter.y + Math.sin(b.ang) * r,
          vaultCenter.z + 0.35,
        );
      });
    });
  }

  /* ------------------------------------------------------------------ Ambient & Celebration Particles */

  private buildParticles() {
    const pal = this.spec.palette;
    const biome = this.spec.biome;
    const isRain = pal.hasRain;
    const isEmber = biome === "neon_foundry" || biome === "plaza_rings";
    const count = isRain ? 380 : 180;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = Math.random() * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
      if (isRain) {
        vel[i * 3] = -1.8;
        vel[i * 3 + 1] = -24;
        vel[i * 3 + 2] = 0;
      } else if (isEmber) {
        vel[i * 3] = (Math.random() - 0.5) * 0.7;
        vel[i * 3 + 1] = 0.75 + Math.random() * 1.1;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
      } else {
        vel[i * 3] = (Math.random() - 0.5) * 0.45;
        vel[i * 3 + 1] = 0.25 + Math.random() * 0.55;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const disc = this.trackTex(makeGlowDiscTexture());
    const colorHex = isRain ? "#e8dec8" : isEmber ? "#ffbe6b" : pal.sun;
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(colorHex),
      map: disc,
      alphaTest: 0.02,
      size: isRain ? 0.30 : 0.56,
      transparent: true,
      opacity: isRain ? 0.46 : 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particleVel = vel;
    this.scene.add(this.particles);
  }

  private buildBurst() {
    const count = 140;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(this.spec.palette.sun),
      map: this.trackTex(makeGlowDiscTexture()),
      alphaTest: 0.02,
      size: 0.80,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.burstParticles = new THREE.Points(geo, mat);
    this.burstVel = vel;
    this.scene.add(this.burstParticles);
  }

  /* ------------------------------------------------------------------ Public Controls */

  setShot(shot: ConceptShot) {
    this.shot = shot;
  }

  setResonance(r: number) {
    this.targetResonance = Math.max(0, Math.min(1, r));
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  triggerBreakthrough(success: boolean) {
    this.pulse = success ? 1.0 : 0.35;
    if (success) {
      this.breakthroughs++;
      this.scaleTilt = this.breakthroughs % 2 === 0 ? 0.24 : -0.24;
      this.spawnBurst();
    }
  }

  private spawnBurst() {
    const camSig = BIOME_CAMERAS[this.spec.biome];
    const attr = this.burstParticles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] = camSig.lookAt[0];
      arr[i * 3 + 1] = camSig.lookAt[1] + 0.5;
      arr[i * 3 + 2] = camSig.lookAt[2];
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 12;
      this.burstVel[i * 3] = Math.cos(a) * spd;
      this.burstVel[i * 3 + 1] = 2.8 + Math.random() * 10.5;
      this.burstVel[i * 3 + 2] = Math.sin(a) * spd;
    }
    attr.needsUpdate = true;
    this.burstLife = 1.55;
  }

  resize() {
    if (this.disposed) return;
    const el = this.renderer.domElement;
    const w = Math.max(2, el.clientWidth || window.innerWidth);
    const h = Math.max(2, el.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloom?.setSize(w, h);
  }

  stats() {
    return {
      biome: this.spec.biome,
      quality: this.quality,
      resonance: this.resonance,
      breakthroughs: this.breakthroughs,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  /* ------------------------------------------------------------------ Animation Loop */

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastAt) / 1000;
    this.lastAt = now;
    if (this.paused) return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.step(dt);

    // Gentle auto-downgrade if classroom laptop dips below 26 fps
    if (this.quality !== "low" && rawDt > 0.004) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length >= 45) {
        const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
        this.fpsSamples = [];
        if (avg < 26) {
          this.quality = this.quality === "high" ? "medium" : "low";
          this.renderer.setPixelRatio(1);
          if (this.quality === "low") this.composer = null;
        }
      }
    }
  };

  step(dt: number) {
    const speed = this.calm ? 0.35 : 1.0;
    this.t += dt * speed;
    this.resonance += (this.targetResonance - this.resonance) * Math.min(1, dt * 1.8);
    this.pulse = Math.max(0, this.pulse - dt * 1.35);

    this.skyMat.uniforms.uTime.value = this.t;
    this.skyMat.uniforms.uResonance.value = this.resonance;
    if (this.waterMat) this.waterMat.uniforms.uTime.value = this.t;
    if (this.grade) {
      this.grade.uniforms.uPulse.value = this.pulse;
      this.grade.uniforms.uResonance.value = this.resonance;
      this.grade.uniforms.uTime.value = this.t;
    }
    if (this.bloom) {
      this.bloom.strength = (this.quality === "high" ? 0.28 : 0.20) + this.pulse * 0.16 + this.resonance * 0.10;
    }

    // Gentle golden sunbeam drift
    this.beams.forEach((b, i) => {
      b.rotation.z = Math.sin(this.t * 0.34 + i * 1.9) * 0.26;
    });

    this.animateHero(dt * speed);
    this.animateParticles(dt * speed);
    this.updateCamera(dt);

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private animateHero(dt: number) {
    for (const fn of this.envAnimators) fn(this.t, dt, this.resonance, this.pulse);
    for (const fn of this.heroAnimators) fn(this.t, dt, this.breakthroughs, this.resonance, this.pulse);
  }

  private animateParticles(dt: number) {
    const attr = this.particles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const rain = this.spec.palette.hasRain;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] += this.particleVel[i * 3] * dt;
      arr[i * 3 + 1] += this.particleVel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.particleVel[i * 3 + 2] * dt;
      if (rain && arr[i * 3 + 1] < 0) {
        arr[i * 3 + 1] = 30;
        arr[i * 3] = (Math.random() - 0.5) * 78;
      } else if (!rain && arr[i * 3 + 1] > 30) {
        arr[i * 3 + 1] = 0.5;
      }
    }
    attr.needsUpdate = true;

    if (this.burstLife > 0) {
      this.burstLife = Math.max(0, this.burstLife - dt);
      const bAttr = this.burstParticles.geometry.getAttribute("position") as THREE.BufferAttribute;
      const bArr = bAttr.array as Float32Array;
      for (let i = 0; i < bArr.length / 3; i++) {
        bArr[i * 3] += this.burstVel[i * 3] * dt;
        bArr[i * 3 + 1] += this.burstVel[i * 3 + 1] * dt;
        bArr[i * 3 + 2] += this.burstVel[i * 3 + 2] * dt;
        this.burstVel[i * 3 + 1] -= 9.2 * dt;
      }
      bAttr.needsUpdate = true;
      (this.burstParticles.material as THREE.PointsMaterial).opacity = Math.min(1, this.burstLife);
    }
  }

  private updateCamera(dt: number) {
    const sig = BIOME_CAMERAS[this.spec.biome];
    const sway = this.calm ? 0 : Math.sin(this.t * sig.swayFreq) * sig.swayAmp;

    let az = sig.azimuth + sway;
    let dist = sig.distance;
    let elev = sig.elevation;
    let lookX = sig.lookAt[0];
    let lookY = sig.lookAt[1];
    const lookZ = sig.lookAt[2];

    if (this.shot === "intro") {
      az = sig.azimuth + (this.calm ? 0 : Math.sin(this.t * 0.18) * 0.28);
      dist = sig.distance * 1.10;
      elev = sig.elevation + 1.8;
    } else if (this.shot === "ask") {
      // Shift monument slightly left so right-hand QuestionGate card frames the diorama cleanly
      az = sig.azimuth - 0.12 + sway * 0.45;
      dist = sig.distance * 0.92;
      elev = sig.elevation * 0.92;
      lookX += 3.0;
    } else if (this.shot === "concept") {
      az = sig.azimuth - 0.08 + sway * 0.35;
      dist = sig.distance * 0.80;
      elev = sig.elevation * 0.88;
      lookX += 2.2;
      lookY += 0.3;
    } else if (this.shot === "celebrate") {
      az = sig.azimuth + sway * 0.75;
      dist = sig.distance * 0.86;
      elev = sig.elevation + 0.6;
      lookY += 0.5;
    } else if (this.shot === "podium") {
      az = sig.azimuth + (this.calm ? 0 : Math.sin(this.t * 0.28) * 0.38);
      dist = sig.distance * 1.06;
      elev = sig.elevation + 2.4;
      lookY += 0.4;
    }

    const targetPos = new THREE.Vector3(
      sig.lookAt[0] + Math.sin(az) * dist,
      elev,
      sig.lookAt[2] + Math.cos(az) * dist,
    );
    const targetLook = new THREE.Vector3(lookX, lookY, lookZ);

    const k = Math.min(1, dt * 2.4);
    this.camPos.lerp(targetPos, k);
    this.camLook.lerp(targetLook, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    for (const tex of this.textures) tex.dispose();
    this.textures = [];
    this.envTex?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
