/**
 * Hushbreakers' world: the materials and the pictures made in code (nothing here is downloaded).
 *
 * The one idea that makes the city read as "silenced" is the COLOUR FRONTIER: every material is patched so that
 * beyond a radius from the riders it is drawn grey and its lights go out, with a bright rim on the edge. Breaking a
 * gate is that radius rushing outwards. `Frontier` holds the three numbers every patched material shares.
 *
 * Two shader lessons from the first pictures (11 Dec 2026), kept here so they are not learnt twice:
 *   - never pow() a value that can be negative (use x * x): on some drivers it is NaN and paints rainbow noise;
 *   - grade contrast AFTER tone mapping, on 0-1 values, never on the bright values before it.
 *   - the same for sqrt(): a value interpolated across a triangle can land a hair below zero at its edge, and ONE such
 *     pixel is spread by the bloom over the whole picture, which goes black (seen after a gate broke). Clamp first.
 */
import * as THREE from "three";
import { lookOf, type Look } from "@/lib/arcade/looks";

export interface Frontier {
  center: { value: THREE.Vector3 };
  radius: { value: number };
  rim: { value: THREE.Color };
}

export const makeFrontier = (): Frontier => ({
  center: { value: new THREE.Vector3(0, 0, 0) },
  radius: { value: 46 },
  rim: { value: new THREE.Color(1.0, 0.72, 0.25) },
});

/** Lit materials (standard): grey and unlit beyond the frontier. `kill` is how much of the emissive survives there. */
export function hush<T extends THREE.Material>(mat: T, f: Frontier, kill = 0.05): T {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uC = f.center; s.uniforms.uR = f.radius; s.uniforms.uRim = f.rim;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWP = (modelMatrix * wp4).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; uniform vec3 uC; uniform float uR; uniform vec3 uRim;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float dd = distance(vWP.xz, uC.xz) + sin(vWP.y * 0.9 + vWP.x * 0.35) * 0.55;
        float gH = smoothstep(uR - 0.4, uR + 0.9, dd);
        totalEmissiveRadiance *= mix(1.0, ${kill.toFixed(3)}, gH);`)
      .replace("#include <opaque_fragment>", `
        float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        vec3 grey = vec3(lum) * vec3(0.60, 0.64, 0.80) * 0.8;
        outgoingLight = mix(outgoingLight, grey, gH);
        float r1 = (dd - uR) / 0.7; float r2 = (dd - uR + 3.4) / 0.3;
        outgoingLight += uRim * (exp(-r1 * r1) * 1.7 + exp(-r2 * r2) * 0.35);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "hush" + kill;
  return mat;
}

/** Unlit glowing things (neon, bulbs): dark beyond the frontier. */
export function hushGlow(mat: THREE.MeshBasicMaterial, f: Frontier): THREE.MeshBasicMaterial {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uC = f.center; s.uniforms.uR = f.radius;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; uniform vec3 uC; uniform float uR;")
      .replace("#include <opaque_fragment>", `
        float dd = distance(vWP.xz, uC.xz) + sin(vWP.y * 0.9 + vWP.x * 0.35) * 0.55;
        float gH = smoothstep(uR - 0.4, uR + 0.9, dd);
        float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        outgoingLight = mix(outgoingLight, vec3(lum) * vec3(0.10, 0.11, 0.16), gH);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "hushglow";
  return mat;
}

/** A small seeded random for the city, so every laptop builds the same street. */
export function seeded(seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  return { rnd, rr: (a: number, b: number) => a + (b - a) * rnd(), pick: <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)] };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}
function tex(c: HTMLCanvasElement, repeat = false, aniso = 4): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Tower walls: a pale wall with window frames, and which windows are lit. */
export function windowTextures(style: number, rnd: () => number): { map: THREE.Texture; emissiveMap: THREE.Texture } {
  const [c, x] = canvas(256, 512);
  const [e, y] = canvas(256, 512);
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, 256, 512); y.fillStyle = "#000"; y.fillRect(0, 0, 256, 512);
  const cols = style === 0 ? 6 : style === 1 ? 4 : 8, rows = style === 2 ? 20 : 14;
  const cw = 256 / cols, rh = 512 / rows;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const px = q * cw + cw * 0.16, py = r * rh + rh * 0.2, w = cw * 0.68, h = rh * 0.56;
    x.fillStyle = "#55597a"; x.fillRect(px, py, w, h);
    if (rnd() > 0.42) {
      const warm = rnd() > 0.35;
      y.fillStyle = warm ? `rgba(255,${(190 + rnd() * 50) | 0},${(110 + rnd() * 60) | 0},${0.55 + rnd() * 0.45})` : `rgba(${(120 + rnd() * 60) | 0},${(220 + rnd() * 30) | 0},255,${0.5 + rnd() * 0.5})`;
      y.fillRect(px, py, w, h);
    }
  }
  return { map: tex(c, true, 8), emissiveMap: tex(e, true, 8) };
}

/** The boulevard: warm cobblestone-edged tarmac, stone kerbs, painted tram markings. One tile is 16 units of road. */
export function roadTextures(rnd: () => number): { map: THREE.Texture; emissiveMap: THREE.Texture } {
  const [c, x] = canvas(1024, 1024);
  x.fillStyle = "#302e33"; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2800; i++) { x.fillStyle = `rgba(255,244,224,${rnd() * 0.06})`; x.fillRect(rnd() * 1024, rnd() * 1024, 2, 2); }
  x.fillStyle = "#6e655b"; x.fillRect(0, 0, 62, 1024); x.fillRect(962, 0, 62, 1024);
  x.fillStyle = "#e8c87a"; x.fillRect(72, 0, 8, 1024); x.fillRect(944, 0, 8, 1024);
  const [e, y] = canvas(1024, 1024);
  y.fillStyle = "#000"; y.fillRect(0, 0, 1024, 1024);
  y.fillStyle = "rgba(244, 196, 108, 0.45)"; y.fillRect(72, 0, 8, 1024); y.fillRect(944, 0, 8, 1024);
  y.fillStyle = "#f2c66d"; for (let i = 0; i < 4; i++) y.fillRect(507, i * 256 + 40, 10, 150);
  y.fillStyle = "rgba(255,246,225,0.5)"; for (let i = 0; i < 8; i++) { y.fillRect(292, i * 128 + 30, 6, 60); y.fillRect(726, i * 128 + 30, 6, 60); }
  return { map: tex(c, true, 16), emissiveMap: tex(e, true, 16) };
}

/** A hand-painted vintage Hanoi shophouse signboard (warm cream enamel, double border, brass corner rivets). */
export function signTexture(word: string, colour: number, font = '"Lilita One", "Arial Black", sans-serif'): THREE.Texture {
  const [c, x] = canvas(512, 256);
  const col = "#" + new THREE.Color(colour).getHexString();
  x.fillStyle = "#fbf3e0"; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = "#1f1b16"; x.lineWidth = 14; x.strokeRect(10, 10, 492, 236);
  x.strokeStyle = col; x.lineWidth = 8; x.strokeRect(26, 26, 460, 204);
  // Brass corner rivets
  x.fillStyle = "#c98b2e";
  for (const [rx, ry] of [[42, 42], [470, 42], [42, 214], [470, 214]]) {
    x.beginPath(); x.arc(rx, ry, 7, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = "#1f1b16"; x.textAlign = "center"; x.textBaseline = "middle";
  let fs = 132; x.font = `${fs}px ${font}`;
  while (x.measureText(word).width > 404 && fs > 30) { fs -= 6; x.font = `${fs}px ${font}`; }
  x.fillText(word, 258, 137);
  x.fillStyle = col;
  x.fillText(word, 254, 133);
  return tex(c, false, 8);
}

/** The gate's skin: a dark honeycomb. */
export function membraneTexture(): THREE.Texture {
  const [c, x] = canvas(1024, 512);
  x.fillStyle = "rgb(20,12,46)"; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = "rgba(170,120,255,0.42)"; x.lineWidth = 2;
  const R = 23;
  for (let row = -1; row < 16; row++) for (let col = -1; col < 28; col++) {
    const cx = col * R * 1.732 + (row % 2 ? R * 0.866 : 0), cy = row * R * 1.5;
    x.beginPath();
    for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i + Math.PI / 6; const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
    x.closePath(); x.stroke();
  }
  return tex(c, false, 8);
}

/** Cracks of light running out from the middle of the gate; the shader shows more of them as the answer comes. */
export function crackTexture(rnd: () => number): THREE.Texture {
  const [c, x] = canvas(1024, 512);
  x.clearRect(0, 0, 1024, 512);
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const hx = 512, hy = 256;
  const gr = x.createRadialGradient(hx, hy, 0, hx, hy, 300);
  gr.addColorStop(0, "rgba(255,244,214,1)"); gr.addColorStop(0.12, "rgba(255,214,120,0.95)"); gr.addColorStop(0.4, "rgba(255,150,90,0.35)"); gr.addColorStop(1, "rgba(255,150,90,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 1024, 512);
  x.lineCap = "round"; x.lineJoin = "round";
  const crack = (px: number, py: number, ang: number, len: number, wdt: number, depth: number) => {
    x.beginPath(); x.moveTo(px, py);
    let a = ang; const n = 5 + ((rnd() * 4) | 0); const pts: [number, number, number][] = [];
    for (let i = 0; i < n; i++) { a += rr(-0.55, 0.55); px += (Math.cos(a) * len) / n; py += (Math.sin(a) * len) / n; x.lineTo(px, py); pts.push([px, py, a]); }
    x.strokeStyle = "rgba(255,170,90,0.55)"; x.lineWidth = wdt * 3.2; x.stroke();
    x.strokeStyle = "rgba(255,246,220,1)"; x.lineWidth = wdt; x.stroke();
    if (depth > 0) for (const [qx, qy, qa] of pts) if (rnd() > 0.45) crack(qx, qy, qa + (rnd() > 0.5 ? 1 : -1) * rr(0.5, 1.1), len * 0.5, wdt * 0.6, depth - 1);
  };
  for (let i = 0; i < 11; i++) crack(hx, hy, (i / 11) * Math.PI * 2 + rr(-0.2, 0.2), rr(220, 520), rr(4, 7), 2);
  return tex(c, false, 8);
}

/** A soft round dot: sparks, motes, the shadow under a rider. */
export function dotTexture(): THREE.Texture {
  const [c, x] = canvas(64, 64);
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return tex(c);
}

/** The sky: a storm-grey dusk under the Hush that turns to a clear dawn when the Hush falls (`dawn` 0 to 1). */
export function skyMaterial(sun: THREE.Vector3, look: Look = lookOf()): THREE.ShaderMaterial {
  const v = (c: [number, number, number]) => ({ value: new THREE.Vector3(...c) });
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sun: { value: sun }, dawn: { value: 0 }, glow: v(look.glow),
      n0: v(look.night.top), n1: v(look.night.mid), n2: v(look.night.horizon), d0: v(look.day.top), d1: v(look.day.mid), d2: v(look.day.horizon),
    },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vD; uniform vec3 sun; uniform float dawn; uniform vec3 glow, n0, n1, n2, d0, d1, d2;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        float y = d.y;
        vec3 top = mix(n0, d0, dawn);
        vec3 mid = mix(n1, d1, dawn);
        vec3 hor = mix(n2, d2, dawn);
        vec3 c = mix(hor, mid, smoothstep(-0.02, 0.22, y));
        c = mix(c, top, smoothstep(0.18, 0.75, y));
        float sd = max(dot(d, sun), 0.0);
        float s2 = sd * sd; float s6 = s2 * s2 * s2; float s24 = s6 * s6 * s6 * s6;
        c += glow * s6 * (0.16 + dawn * 0.16);
        c += vec3(1.0, 0.80, 0.55) * s24 * s6 * (0.18 + dawn * 0.3);
        vec2 uv = vec2(atan(d.x, -d.z) * 2.2, y * 7.0);
        float cl = fbm(uv * vec2(1.6, 1.0) + vec2(0.0, 1.7));
        float band = smoothstep(0.50, 0.78, cl) * smoothstep(0.02, 0.16, y) * (1.0 - smoothstep(0.42, 0.8, y));
        vec3 cloudC = mix(mix(n1 * 1.15, mix(glow, vec3(1.0), 0.15), s2 * sd * 0.9), mix(d2, vec3(1.0), 0.5), dawn);
        c = mix(c, cloudC, band * mix(0.75, 0.5, dawn));
        vec2 sp = d.xz / (abs(d.y) + 0.35) * 90.0;
        float st = step(0.9965, h(floor(sp))) * smoothstep(0.25, 0.6, y) * (1.0 - dawn);
        c += vec3(st) * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** The last pass: a touch of colour fringe at the edges, a vignette, and a gentle contrast curve on 0-1 values. */
export const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, asp: { value: 16 / 9 }, flash: { value: 0 } },
  vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `varying vec2 vU; uniform sampler2D tDiffuse; uniform float asp; uniform float flash;
    void main(){ vec2 d = vU - 0.5; float r = length(d * vec2(1.0, 1.0/asp) * 1.25);
      float ca = 0.0016 * r * 2.0;
      vec3 c = vec3(texture2D(tDiffuse, vU + d*ca).r, texture2D(tDiffuse, vU).g, texture2D(tDiffuse, vU - d*ca).b);
      c *= mix(1.0, 0.42, smoothstep(0.32, 0.92, r));
      c = clamp(c, 0.0, 1.0); c = mix(c, c*c*(3.0-2.0*c), 0.30);
      c = mix(c, vec3(1.0, 0.96, 0.88), clamp(flash, 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0); }`,
};

export const PALETTE = [0xe69f3e, 0x2f8f78, 0xd96b43, 0x457b9d, 0xf2c572, 0xc85a32, 0x52a68c, 0xe07a5f];
export const NEON = [0xf4b942, 0xe06d53, 0xfff1c9, 0x64c4a8, 0x7cb7e8];
export const SIGN_WORDS = ["PHO HOT", "BANH MI", "HEC CLUB", "HO TAY", "BOOKSHOP", "TRA CHANH", "OLD QUARTER", "XIN CHAO", "CAFE SUA", "LANTERN", "BANYAN", "STORY ST"];
