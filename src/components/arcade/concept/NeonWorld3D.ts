/**
 * Next-Gen AAA WebGL2 / Three.js 3D Engine for HEC's 10 Conceptual Language Games.
 *
 * Open-source MIT shader techniques adapted here (see public/arcade/CREDITS.txt):
 *   - Procedural Rayleigh/Mie dusk sky & domain-warped volumetric clouds
 *     (inspired by nimeshm05/sunset-shader, MIT)
 *   - Real-time multi-wave Gerstner ocean surface with Fresnel sky reflection & sun glints
 *     (inspired by achrefelouafi/WaterThreeJS, MIT)
 *   - Neon skyline emissive grids, wet-surface specular gloss & volumetric light shafts
 *     (inspired by klmtseng/cyberpunk-room & craftedbygc/stylized-webgl-components, MIT)
 *   - Three.js EffectComposer + UnrealBloomPass + ACES Filmic tone mapping + RoomEnvironment PBR IBL
 *
 * Shader safety (docs/agents/arcade.md):
 *   Every sqrt() and pow() clamps its base >= 0.0001 so no interpolated triangle edge can ever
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
    vWorldDir = normalize(position);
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
      p = p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = clamp(dir.y, -0.25, 1.0);

    // Rayleigh-style multi-band sunset sky enriched by class resonance
    vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.28, y));
    col = mix(col, uTop, smoothstep(0.24, 0.85, y));
    col = mix(col, col * vec3(1.18, 1.12, 1.05) + uSunColor * 0.14, uResonance * 0.55);

    // HDR Solar Disc + Mie forward scattering halo
    float sunCos = max(0.0, dot(dir, normalize(uSunDir)));
    float mieGlow = pow(max(0.0001, sunCos), 10.0) * 0.65 + pow(max(0.0001, sunCos), 120.0) * 1.4;
    float sunDisc = smoothstep(0.9982, 0.9994, sunCos);
    col += uSunColor * (mieGlow + sunDisc * 2.6);

    // Domain-warped volumetric cloud banks above horizon
    if (y > 0.02) {
      vec2 uv = dir.xz / (y + 0.18);
      vec2 flow = uv * 0.55 + vec2(uTime * 0.014, -uTime * 0.006);
      float warp = fbm(flow * 1.15);
      float clouds = fbm(flow + vec2(warp * 0.65, -warp * 0.4));
      float mask = smoothstep(0.46, 0.78, clouds) * smoothstep(0.02, 0.16, y) * smoothstep(0.85, 0.2, y);
      vec3 cloudBase = mix(uMid * 0.6, uHorizon * 1.15, pow(max(0.0001, sunCos), 3.0));
      vec3 cloudRim = uSunColor * (0.65 + 0.45 * uResonance);
      col = mix(col, mix(cloudBase, cloudRim, smoothstep(0.5, 0.85, clouds) * 0.65), mask * 0.72);
    }

    // Subtle twilight stars near zenith
    if (y > 0.25) {
      vec2 sp = floor(dir.xz / max(0.25, y) * 130.0);
      float st = hash21(sp);
      float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + st * 40.0);
      if (st > 0.9965) col += vec3(0.95, 0.98, 1.0) * smoothstep(0.25, 0.65, y) * twinkle * (1.0 - uResonance * 0.45);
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
    // Four-cascade Gerstner-inspired swell
    float w1 = sin(p.x * 0.11 + uTime * 1.15) * 0.34;
    float w2 = cos(p.z * 0.14 - uTime * 0.95) * 0.28;
    float w3 = sin((p.x + p.z) * 0.21 + uTime * 1.65) * 0.14;
    float w4 = cos((p.x * 0.31 - p.z * 0.27) + uTime * 2.1) * 0.08;
    p.y += w1 + w2 + w3 + w4;

    float dx = cos(p.x * 0.11 + uTime * 1.15) * 0.037 + cos((p.x + p.z) * 0.21 + uTime * 1.65) * 0.029;
    float dz = -sin(p.z * 0.14 - uTime * 0.95) * 0.039 + cos((p.x + p.z) * 0.21 + uTime * 1.65) * 0.029;
    vNormal = normalize(vec3(-dx, 1.0, -dz));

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
  uniform vec3 uAccent;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vNormal + vec3(
      sin(vWorldPos.x * 0.8 + uTime * 2.4) * 0.04,
      0.0,
      cos(vWorldPos.z * 0.9 - uTime * 2.1) * 0.04
    ));
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.04 + 0.96 * pow(max(0.0001, 1.0 - ndotv), 4.0);

    vec3 base = mix(uDeep, uShallow, clamp(fresnel * 0.9, 0.0, 1.0));
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(max(0.0001, dot(N, H)), 140.0) * 2.4;
    float broad = pow(max(0.0001, dot(N, H)), 18.0) * 0.35;

    // Subtle neon coastal sheen
    float distFade = exp(-length(vWorldPos.xz) * 0.0045);
    vec3 col = base + uSunColor * (spec + broad) + uAccent * fresnel * 0.18 * distFade;
    gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
  }
`;

const CINEMA_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uPulse: { value: 0 },
    uVignette: { value: 0.34 },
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
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      // Subtle anamorphic edge RGB split only during breakthrough surge
      float shift = uPulse * 0.0045 * clamp(r2 * 4.0, 0.0, 1.0);
      float r = texture2D(tDiffuse, vUv + vec2(shift, 0.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - vec2(shift, 0.0)).b;
      vec3 col = max(vec3(0.0), vec3(r, g, b));
      // Warm filmic shadow lift & vignette
      float vig = clamp(1.0 - r2 * uVignette * 2.2, 0.48, 1.0);
      col *= vig;
      col += vec3(0.08, 0.05, 0.02) * uPulse * 0.45;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/* ------------------------------------------------------------------ Procedural Canvas Textures */

function makeSkylineTextures(accentHex: string, secondaryHex: string): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const x = c.getContext("2d")!;
  x.fillStyle = "#181c30";
  x.fillRect(0, 0, 256, 512);

  const e = document.createElement("canvas");
  e.width = 256;
  e.height = 512;
  const y = e.getContext("2d")!;
  y.fillStyle = "#000000";
  y.fillRect(0, 0, 256, 512);

  let s = 1337;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  const cols = 6;
  const rows = 18;
  const cw = 256 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const px = q * cw + 5;
      const py = r * rh + 6;
      const w = cw - 10;
      const h = rh - 12;
      x.fillStyle = "#262c48";
      x.fillRect(px, py, w, h);
      const roll = rnd();
      if (roll > 0.36) {
        y.fillStyle = roll > 0.8 ? accentHex : roll > 0.62 ? secondaryHex : "#ffd68a";
        y.fillRect(px, py, w, h);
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
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.65)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

  private skyMat!: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial | null = null;
  private particles!: THREE.Points;
  private particleVel!: Float32Array;
  private heroGroup = new THREE.Group();
  private beams: THREE.Mesh[] = [];
  private heroParts: THREE.Object3D[] = [];
  private burstParticles!: THREE.Points;
  private burstVel!: Float32Array;
  private burstLife = 0;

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
  private trainZ = 0;
  private scaleTilt = 0;
  private fpsSamples: number[] = [];

  constructor(canvas: HTMLCanvasElement, opts: NeonWorldOptions) {
    this.spec = opts.spec;
    this.calm = !!opts.calm;
    this.quality = opts.quality ?? "high";

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality === "high",
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === "high" ? 1.75 : 1.25));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // PBR Environment reflections (chrome, glass, neon highlights)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch {
      // Fallback cleanly on headless/software WebGL
    }

    const pal = this.spec.palette;
    this.scene.fog = new THREE.FogExp2(new THREE.Color(pal.fog), 0.0052);

    this.buildSky();
    this.buildLights();
    this.buildEnvironment();
    this.buildBiomeHero(this.spec.biome);
    this.buildParticles();
    this.buildBurst();
    this.scene.add(this.heroGroup);

    this.setupPostProcessing();
    this.resize();
    this.lastAt = performance.now();
    this.loop(this.lastAt);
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
      this.quality === "high" ? 0.36 : 0.26,
      0.48,
      0.88,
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
        uSunDir: { value: new THREE.Vector3(0.18, 0.16, -1.0).normalize() },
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
    this.scene.add(new THREE.HemisphereLight(new THREE.Color(pal.skyHorizon), new THREE.Color(pal.waterDeep), 1.05));
    const sun = new THREE.DirectionalLight(new THREE.Color(pal.sun), 2.1);
    sun.position.set(22, 34, -60);
    this.scene.add(sun);

    const rimA = new THREE.PointLight(new THREE.Color(pal.accent), 36, 95, 1.5);
    rimA.position.set(-18, 12, 14);
    this.scene.add(rimA);

    const rimB = new THREE.PointLight(new THREE.Color(pal.secondary), 32, 95, 1.5);
    rimB.position.set(18, 14, 12);
    this.scene.add(rimB);
  }

  private buildEnvironment() {
    const pal = this.spec.palette;
    const accentCol = new THREE.Color(pal.accent);
    const secCol = new THREE.Color(pal.secondary);

    if (pal.hasOcean) {
      this.waterMat = new THREE.ShaderMaterial({
        uniforms: {
          uDeep: { value: new THREE.Color(pal.waterDeep) },
          uShallow: { value: new THREE.Color(pal.waterShallow) },
          uSunColor: { value: new THREE.Color(pal.sun) },
          uSunDir: { value: new THREE.Vector3(0.18, 0.16, -1.0).normalize() },
          uAccent: { value: accentCol },
          uTime: { value: 0 },
        },
        vertexShader: WATER_VERT,
        fragmentShader: WATER_FRAG,
      });
      const ocean = new THREE.Mesh(new THREE.PlaneGeometry(520, 520, 72, 72), this.waterMat);
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.y = -0.6;
      this.scene.add(ocean);
    } else {
      // Wet-asphalt reflective boulevard floor (matt enough to avoid blinding glare per arcade.md)
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(460, 460),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(pal.waterDeep),
          roughness: pal.hasRain ? 0.28 : 0.58,
          metalness: pal.hasRain ? 0.55 : 0.25,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.1;
      this.scene.add(floor);
    }

    // Instanced distant neon skyline ring (GTA-VI Vice-Coast metropolitan horizon)
    const { map, emissive } = makeSkylineTextures(pal.accent, pal.secondary);
    const bldgMat = new THREE.MeshStandardMaterial({
      color: "#222640",
      map,
      emissive: "#ffffff",
      emissiveMap: emissive,
      emissiveIntensity: 1.15,
      roughness: 0.42,
      metalness: 0.55,
    });
    const count = 56;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const skyline = new THREE.InstancedMesh(box, bldgMat, count);
    const dummy = new THREE.Object3D();
    let s = 409;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.92 + (i / (count - 1)) * Math.PI * 0.84;
      const dist = 78 + rnd() * 58;
      const h = 14 + rnd() * 44;
      const w = 5.5 + rnd() * 7;
      dummy.position.set(Math.cos(ang) * dist, h * 0.5 - 1, Math.sin(ang) * dist - 14);
      dummy.scale.set(w, h, w);
      dummy.rotation.y = rnd() * 0.4;
      dummy.updateMatrix();
      skyline.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(skyline);

    // Coastal palm silhouettes flanking ocean biomes
    if (pal.hasOcean) {
      const palmGroup = new THREE.Group();
      const trunkMat = new THREE.MeshStandardMaterial({ color: "#1d1424", roughness: 0.9 });
      const frondMat = new THREE.MeshStandardMaterial({ color: "#151d2b", emissive: accentCol, emissiveIntensity: 0.14, roughness: 0.8 });
      const spots = [[-19, 8], [-23, -4], [19, 8], [23, -4], [-16, 17], [16, 17]];
      for (const [px, pz] of spots) {
        const palm = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 8.5, 7), trunkMat);
        trunk.position.y = 4.2;
        trunk.rotation.z = px < 0 ? -0.14 : 0.14;
        palm.add(trunk);
        for (let f = 0; f < 6; f++) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.8, 4), frondMat);
          const a = (f / 6) * Math.PI * 2;
          frond.position.set(Math.cos(a) * 1.4, 8.3, Math.sin(a) * 1.4);
          frond.rotation.z = Math.cos(a) * 1.1;
          frond.rotation.x = -Math.sin(a) * 1.1;
          palm.add(frond);
        }
        palm.position.set(px, 0, pz);
        palmGroup.add(palm);
      }
      this.scene.add(palmGroup);
    }

    // Subtle volumetric god-ray light cones
    const beamGeo = new THREE.ConeGeometry(7.5, 42, 20, 1, true);
    const beamMatA = new THREE.MeshBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMatB = new THREE.MeshBasicMaterial({
      color: secCol,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamPositions: [number, number, number, number][] = [
      [-14, 18, -12, 0.25],
      [14, 18, -12, -0.25],
      [0, 21, -24, 0],
    ];
    beamPositions.forEach(([x, y, z, rz], i) => {
      const m = new THREE.Mesh(beamGeo, i % 2 === 0 ? beamMatA : beamMatB);
      m.position.set(x, y, z);
      m.rotation.z = rz;
      this.scene.add(m);
      this.beams.push(m);
    });
  }

  private buildBiomeHero(biome: BiomeKind) {
    const pal = this.spec.palette;
    const accent = new THREE.Color(pal.accent);
    const sec = new THREE.Color(pal.secondary);
    const sun = new THREE.Color(pal.sun);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#c8ecff",
      roughness: 0.12,
      metalness: 0.15,
      transmission: 0.45,
      transparent: true,
      opacity: 0.85,
      emissive: sec,
      emissiveIntensity: 0.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: "#dbe6ff", metalness: 0.92, roughness: 0.14 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: "#1c2238", metalness: 0.72, roughness: 0.32 });
    const neonAccent = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.35, roughness: 0.22 });
    const neonSec = new THREE.MeshStandardMaterial({ color: sec, emissive: sec, emissiveIntensity: 1.25, roughness: 0.22 });
    const goldMat = new THREE.MeshStandardMaterial({ color: sun, emissive: sun, emissiveIntensity: 0.28, metalness: 0.88, roughness: 0.2 });

    // Central illuminated deck / pier platform
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 15.2, 1.2, 32), darkMetal);
    deck.position.y = 0.2;
    this.heroGroup.add(deck);
    const deckRim = new THREE.Mesh(new THREE.TorusGeometry(13.7, 0.16, 12, 64), neonAccent);
    deckRim.rotation.x = Math.PI / 2;
    deckRim.position.y = 0.82;
    this.heroGroup.add(deckRim);

    if (biome === "harbour_domino") {
      // 8 towering glass-and-neon domino arches extending over the sunset bay
      for (let i = 0; i < 8; i++) {
        const arch = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 8.2, 0.75), glassMat.clone());
        const trim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 0.88), i % 2 === 0 ? neonAccent : neonSec);
        trim.position.y = 4.0;
        arch.add(frame, trim);
        arch.position.set((i - 3.5) * 3.1, 4.9, -4 - Math.abs(i - 3.5) * 1.4);
        this.heroGroup.add(arch);
        this.heroParts.push(arch);
      }
    } else if (biome === "skyline_prism") {
      // Giant floating faceted crystal prism + dual holographic laser rings
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(4.4, 0), glassMat);
      prism.position.y = 7.4;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.14, 14, 64), neonAccent);
      ringA.position.y = 7.4;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.12, 14, 64), neonSec);
      ringB.position.y = 7.4;
      ringB.rotation.x = Math.PI / 3;
      this.heroGroup.add(prism, ringA, ringB);
      this.heroParts.push(prism, ringA, ringB);
    } else if (biome === "neon_foundry") {
      // Three luminous plasma crucibles with orbiting sparks
      for (let i = -1; i <= 1; i++) {
        const pod = new THREE.Group();
        const vat = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 4.5, 20), darkMetal);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 3.6, 20), i === 0 ? neonAccent : neonSec);
        core.position.y = 0.7;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.12, 12, 40), goldMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 2.6;
        pod.add(vat, core, halo);
        pod.position.set(i * 6.4, 3.0, -2);
        this.heroGroup.add(pod);
        this.heroParts.push(pod);
      }
    } else if (biome === "verdict_scales") {
      // Monumental Golden Scales of Justice on marble pillars
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 11.5, 20), goldMat);
      pillar.position.y = 6.2;
      const beam = new THREE.Group();
      beam.position.y = 11.4;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.45, 0.55), goldMat);
      const panL = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 0.5, 24), neonSec);
      panL.position.set(-6.0, -3.4, 0);
      const panR = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 0.5, 24), neonAccent);
      panR.position.set(6.0, -3.4, 0);
      const cordL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), chromeMat);
      cordL.position.set(-6.0, -1.7, 0);
      const cordR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), chromeMat);
      cordR.position.set(6.0, -1.7, 0);
      beam.add(bar, panL, panR, cordL, cordR);
      this.heroGroup.add(pillar, beam);
      this.heroParts.push(beam);
    } else if (biome === "suspension_bridge") {
      // Twin cyber-coastal suspension bridge towers + glowing cables
      for (const sx of [-9.5, 9.5]) {
        const tower = new THREE.Group();
        const legL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 16, 1.1), chromeMat);
        legL.position.set(0, 8, -2.5);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 16, 1.1), chromeMat);
        legR.position.set(0, 8, 2.5);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 6.2), neonAccent);
        cross.position.set(0, 13.5, 0);
        tower.add(legL, legR, cross);
        tower.position.x = sx;
        this.heroGroup.add(tower);
      }
      const road = new THREE.Mesh(new THREE.BoxGeometry(36, 0.6, 5.2), darkMetal);
      road.position.y = 3.2;
      this.heroGroup.add(road);
      for (let i = 0; i < 7; i++) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 10.5, 8), i % 2 === 0 ? neonSec : neonAccent);
        cable.position.set(-7.5 + i * 2.5, 8.2, 0);
        this.heroGroup.add(cable);
        this.heroParts.push(cable);
      }
    } else if (biome === "chrono_maglev") {
      // Elevated glowing maglev track + aerodynamic express train
      const track = new THREE.Mesh(new THREE.BoxGeometry(58, 0.7, 4.4), darkMetal);
      track.position.set(0, 3.6, -2);
      const railL = new THREE.Mesh(new THREE.BoxGeometry(58, 0.22, 0.22), neonAccent);
      railL.position.set(0, 4.05, -0.1);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(58, 0.22, 0.22), neonAccent);
      railR.position.set(0, 4.05, -3.9);
      this.heroGroup.add(track, railL, railR);

      const train = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 9.5, 8, 18), chromeMat);
      body.rotation.z = Math.PI / 2;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 2.56), neonSec);
      train.add(body, stripe);
      train.position.set(0, 5.3, -2);
      this.heroGroup.add(train);
      this.heroParts.push(train);

      for (let i = -2; i <= 2; i++) {
        const gate = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.16, 12, 32, Math.PI), neonSec);
        gate.position.set(i * 9.5, 4.1, -2);
        this.heroGroup.add(gate);
        this.heroParts.push(gate);
      }
    } else if (biome === "morph_biodome") {
      // Geodesic glass bio-dome housing an orbital 3D crystal molecule
      const domeWire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(10.2, 1),
        new THREE.MeshStandardMaterial({ color: sec, emissive: sec, emissiveIntensity: 0.45, wireframe: true }),
      );
      domeWire.position.y = 5.5;
      const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), neonAccent);
      nucleus.position.y = 6.5;
      const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.16, 14, 64), neonSec);
      orbit1.position.y = 6.5;
      const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.14, 14, 64), goldMat);
      orbit2.position.y = 6.5;
      orbit2.rotation.x = Math.PI / 2.4;
      this.heroGroup.add(domeWire, nucleus, orbit1, orbit2);
      this.heroParts.push(nucleus, orbit1, orbit2, domeWire);
    } else if (biome === "plaza_rings") {
      // Miniature downtown crossroads towers + concentric golden power rings
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const h = 6 + (i % 3) * 3.4;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.6), darkMetal);
        tower.position.set(Math.cos(ang) * 7.8, h * 0.5 + 0.8, Math.sin(ang) * 7.8);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.35, 2.7), i % 2 === 0 ? neonAccent : neonSec);
        cap.position.set(Math.cos(ang) * 7.8, h + 0.9, Math.sin(ang) * 7.8);
        this.heroGroup.add(tower, cap);
        this.heroParts.push(cap);
      }
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2 + r * 3.2, 0.16, 12, 64), goldMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 1.1 + r * 0.18;
        this.heroGroup.add(ring);
        this.heroParts.push(ring);
      }
    } else if (biome === "cinema_lot") {
      // Coastal Hollywood film arch + glowing golden cinema rings
      const arch = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.55, 16, 64, Math.PI), goldMat);
      arch.position.set(0, 1.2, -3);
      const reelL = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.28, 14, 36), neonAccent);
      reelL.position.set(-4.6, 6.2, -2);
      const reelR = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.28, 14, 36), neonSec);
      reelR.position.set(4.6, 6.2, -2);
      const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), goldMat);
      starCore.position.set(0, 6.4, -1.5);
      this.heroGroup.add(arch, reelL, reelR, starCore);
      this.heroParts.push(starCore, reelL, reelR);
    } else {
      // lighthouse_vault: Towering coastal lighthouse + 4 giant concentric vault rings
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 14, 20), chromeMat);
      tower.position.set(-8.5, 7.5, -5);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 18), goldMat);
      lantern.position.set(-8.5, 15.2, -5);
      this.heroGroup.add(tower, lantern);

      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.2 + i * 1.45, 0.26, 14, 48),
          i % 2 === 0 ? goldMat : neonSec,
        );
        ring.position.set(2.2, 6.8, -2);
        this.heroGroup.add(ring);
        this.heroParts.push(ring);
      }
    }
  }

  private buildParticles() {
    const pal = this.spec.palette;
    const count = pal.hasRain ? 500 : 220;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      if (pal.hasRain) {
        vel[i * 3] = -2.2;
        vel[i * 3 + 1] = -28;
        vel[i * 3 + 2] = 0;
      } else {
        vel[i * 3] = (Math.random() - 0.5) * 0.6;
        vel[i * 3 + 1] = 0.4 + Math.random() * 0.9;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const disc = makeGlowDiscTexture();
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(pal.hasRain ? pal.secondary : pal.sun),
      map: disc,
      alphaTest: 0.02,
      size: pal.hasRain ? 0.36 : 0.62,
      transparent: true,
      opacity: pal.hasRain ? 0.62 : 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particleVel = vel;
    this.scene.add(this.particles);
  }

  private buildBurst() {
    const count = 160;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(this.spec.palette.sun),
      map: makeGlowDiscTexture(),
      alphaTest: 0.02,
      size: 0.85,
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
    const attr = this.burstParticles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] = 0;
      arr[i * 3 + 1] = 6.5;
      arr[i * 3 + 2] = -2;
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.burstVel[i * 3] = Math.cos(a) * spd;
      this.burstVel[i * 3 + 1] = 3 + Math.random() * 12;
      this.burstVel[i * 3 + 2] = Math.sin(a) * spd;
    }
    attr.needsUpdate = true;
    this.burstLife = 1.6;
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
    if (this.grade) this.grade.uniforms.uPulse.value = this.pulse;
    if (this.bloom) this.bloom.strength = (this.quality === "high" ? 0.36 : 0.26) + this.pulse * 0.18 + this.resonance * 0.12;

    // Volumetric light sweep
    this.beams.forEach((b, i) => {
      b.rotation.z = Math.sin(this.t * 0.42 + i * 2.1) * 0.34;
    });

    // Biome-specific hero animations
    this.animateHero(dt * speed);
    this.animateParticles(dt * speed);
    this.animateCamera(dt);

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private animateHero(dt: number) {
    const b = this.spec.biome;
    if (b === "harbour_domino") {
      this.heroParts.forEach((p, i) => {
        const active = i < this.breakthroughs;
        const targetRot = active ? 0.26 : Math.sin(this.t * 1.1 + i * 0.5) * 0.03;
        p.rotation.z += (targetRot - p.rotation.z) * Math.min(1, dt * 4);
        p.position.y = 4.9 + (active ? 0.55 : 0) + Math.sin(this.t * 1.6 + i) * 0.14;
      });
    } else if (b === "skyline_prism") {
      if (this.heroParts[0]) {
        this.heroParts[0].rotation.y += dt * (0.65 + this.pulse * 2.5);
        this.heroParts[0].position.y = 7.4 + Math.sin(this.t * 1.5) * 0.45;
      }
      if (this.heroParts[1]) this.heroParts[1].rotation.z += dt * 0.5;
      if (this.heroParts[2]) this.heroParts[2].rotation.y -= dt * 0.65;
    } else if (b === "neon_foundry") {
      this.heroParts.forEach((p, i) => {
        p.position.y = 3.0 + Math.sin(this.t * 1.8 + i * 1.7) * 0.28 + this.pulse * 0.6;
        p.rotation.y += dt * (0.35 + i * 0.15);
      });
    } else if (b === "verdict_scales") {
      if (this.heroParts[0]) {
        const target = this.scaleTilt * Math.exp(-this.t * 0.02) + Math.sin(this.t * 0.9) * 0.06;
        this.heroParts[0].rotation.z += (target - this.heroParts[0].rotation.z) * Math.min(1, dt * 3);
      }
    } else if (b === "suspension_bridge") {
      this.heroParts.forEach((p, i) => {
        p.scale.y = 1 + Math.sin(this.t * 2.4 + i * 0.7) * 0.05 + this.pulse * 0.15;
      });
    } else if (b === "chrono_maglev") {
      if (this.heroParts[0]) {
        this.trainZ += dt * (9.5 + this.pulse * 26);
        const span = 52;
        this.heroParts[0].position.x = ((this.trainZ % span) - span * 0.5);
      }
    } else if (b === "morph_biodome") {
      if (this.heroParts[0]) {
        this.heroParts[0].rotation.y += dt * 0.8;
        this.heroParts[0].rotation.x += dt * 0.4;
        const sc = 1 + this.pulse * 0.28 + this.resonance * 0.18;
        this.heroParts[0].scale.setScalar(sc);
      }
      if (this.heroParts[1]) this.heroParts[1].rotation.z += dt * 0.9;
      if (this.heroParts[2]) this.heroParts[2].rotation.y -= dt * 0.75;
      if (this.heroParts[3]) this.heroParts[3].rotation.y += dt * 0.12;
    } else if (b === "plaza_rings") {
      this.heroParts.forEach((p, i) => {
        if (i >= 6) {
          const s = 1 + Math.sin(this.t * 1.9 + i) * 0.06 + this.pulse * 0.22;
          p.scale.set(s, s, 1);
        }
      });
    } else if (b === "cinema_lot") {
      if (this.heroParts[0]) this.heroParts[0].rotation.y += dt * 1.1;
      if (this.heroParts[1]) this.heroParts[1].rotation.z += dt * 0.8;
      if (this.heroParts[2]) this.heroParts[2].rotation.z -= dt * 0.8;
    } else {
      this.heroParts.forEach((p, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        p.rotation.z += dt * (0.42 + i * 0.14 + this.pulse * 1.8) * dir;
        p.rotation.y = Math.sin(this.t * 0.5 + i) * 0.24;
      });
    }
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
        arr[i * 3 + 1] = 32;
        arr[i * 3] = (Math.random() - 0.5) * 85;
      } else if (!rain && arr[i * 3 + 1] > 32) {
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
        this.burstVel[i * 3 + 1] -= 9.5 * dt;
      }
      bAttr.needsUpdate = true;
      (this.burstParticles.material as THREE.PointsMaterial).opacity = Math.min(1, this.burstLife);
    }
  }

  private animateCamera(dt: number) {
    const orbit = this.calm ? 0 : Math.sin(this.t * 0.24) * 5.2;
    let targetPos = new THREE.Vector3(orbit, 10.5, 31);
    let targetLook = new THREE.Vector3(0, 6.2, -2);

    if (this.shot === "intro") {
      targetPos = new THREE.Vector3(Math.sin(this.t * 0.2) * 14, 12.5, 34);
      targetLook = new THREE.Vector3(0, 6.4, -2);
    } else if (this.shot === "ask") {
      // Shift stage slightly left so right-hand QuestionGate card has dramatic framing
      targetPos = new THREE.Vector3(-4.5 + orbit * 0.4, 9.2, 27);
      targetLook = new THREE.Vector3(3.5, 5.8, -2);
    } else if (this.shot === "concept") {
      targetPos = new THREE.Vector3(-3.2 + orbit * 0.35, 8.2, 22.5);
      targetLook = new THREE.Vector3(2.8, 6.4, -2);
    } else if (this.shot === "celebrate") {
      targetPos = new THREE.Vector3(orbit * 0.8, 11.2, 25);
      targetLook = new THREE.Vector3(0, 7.0, -2);
    } else if (this.shot === "podium") {
      targetPos = new THREE.Vector3(Math.sin(this.t * 0.32) * 16, 13.5, 31);
      targetLook = new THREE.Vector3(0, 6.8, -2);
    }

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
    this.envTex?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
