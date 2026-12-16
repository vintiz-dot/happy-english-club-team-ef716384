import * as THREE from "three";

export const HEC_NAVY = "#13203a";
export const HEC_GOLD = "#d9a441";

interface SharedAssets {
  badgeTex: THREE.CanvasTexture;
  navyMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  badgeMat: THREE.MeshStandardMaterial;
  scarfGeo: THREE.TorusGeometry;
  badgeGeo: THREE.CylinderGeometry;
  rimGeo: THREE.TorusGeometry;
  packGeo: THREE.ExtrudeGeometry;
  flapGeo: THREE.BoxGeometry;
  strapsGeo: THREE.BufferGeometry;
}

let cached: SharedAssets | null = null;

function createBadgeTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = HEC_NAVY;
  ctx.fillRect(0, 0, 128, 128);

  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = HEC_NAVY;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = HEC_GOLD;
  ctx.stroke();

  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = HEC_GOLD;
  ctx.font = "900 38px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HEC", 0, 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundedPackGeometry(): THREE.ExtrudeGeometry {
  const w = 0.25;
  const h = 0.28;
  const r = 0.04;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x0 + w - r, y0);
  shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  shape.lineTo(x0 + w, y0 + h - r);
  shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  shape.lineTo(x0 + r, y0 + h);
  shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  shape.lineTo(x0, y0 + r);
  shape.quadraticCurveTo(x0, y0, x0 + r, y0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  geo.center();
  return geo;
}

function twoStrapsGeometry(): THREE.BufferGeometry {
  // Twin gold shoulder straps that arch slightly over the collarbars (visible from front and back)
  const boxes = [
    [-0.12, 0.075, 0.08, 0.036, 0.028, 0.26],
    [0.12, 0.075, 0.08, 0.036, 0.028, 0.26],
  ].map(([tx, ty, tz, sx, sy, sz]) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(tx, ty, tz);
    return g;
  });

  const posA = boxes[0].attributes.position.array as Float32Array;
  const posB = boxes[1].attributes.position.array as Float32Array;
  const normA = boxes[0].attributes.normal.array as Float32Array;
  const normB = boxes[1].attributes.normal.array as Float32Array;
  const idxA = boxes[0].index!.array;
  const idxB = boxes[1].index!.array;

  const pos = new Float32Array(posA.length + posB.length);
  pos.set(posA, 0);
  pos.set(posB, posA.length);

  const norm = new Float32Array(normA.length + normB.length);
  norm.set(normA, 0);
  norm.set(normB, normA.length);

  const vCountA = posA.length / 3;
  const idx = new Uint16Array(idxA.length + idxB.length);
  idx.set(idxA, 0);
  for (let i = 0; i < idxB.length; i++) idx[idxA.length + i] = idxB[i] + vCountA;

  boxes.forEach((b) => b.dispose());

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function getAssets(): SharedAssets {
  if (cached) return cached;
  const badgeTex = createBadgeTexture();
  const navyMat = new THREE.MeshStandardMaterial({ color: HEC_NAVY, roughness: 0.65, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({ color: HEC_GOLD, roughness: 0.35, metalness: 0.45 });
  const badgeMat = badgeTex
    ? new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.45, metalness: 0.1 })
    : navyMat;

  cached = {
    badgeTex: badgeTex as THREE.CanvasTexture,
    navyMat,
    goldMat,
    badgeMat,
    scarfGeo: new THREE.TorusGeometry(0.226, 0.052, 10, 24),
    badgeGeo: new THREE.CylinderGeometry(0.068, 0.068, 0.016, 20),
    rimGeo: new THREE.TorusGeometry(0.069, 0.01, 8, 22),
    packGeo: roundedPackGeometry(),
    flapGeo: new THREE.BoxGeometry(0.265, 0.048, 0.155),
    strapsGeo: twoStrapsGeometry(),
  };
  return cached;
}

/**
 * Equips a freshly cloned KayKit adventurer rig (still at world origin) with the
 * Happy English Club uniform (crew-colour scarf, HEC chest badge, navy/gold backpack),
 * attached to the chest bone so all body animations carry it naturally.
 */
export function addUniform(body: THREE.Object3D, crew: THREE.Color): void {
  body.updateMatrixWorld(true);
  if (body.getObjectByName("hec-uniform")) return;

  const chest = body.getObjectByName("chest");
  const head = body.getObjectByName("head");
  if (!chest || !head) return;

  const chestPos = new THREE.Vector3();
  const headPos = new THREE.Vector3();
  chest.getWorldPosition(chestPos);
  head.getWorldPosition(headPos);
  const H = Math.max(0.5, headPos.y);

  const assets = getAssets();
  const root = new THREE.Group();
  root.name = "hec-uniform";

  const scarfMat = new THREE.MeshStandardMaterial({
    color: crew.clone(),
    roughness: 0.7,
    metalness: 0.04,
  });

  // (a) Crew scarf sitting cleanly around the neck/collar
  const scarf = new THREE.Mesh(assets.scarfGeo, scarfMat);
  scarf.name = "hec-scarf";
  scarf.scale.set(H * 1.06, H * 1.15, H * 0.65);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(chestPos.x, headPos.y - H * 0.058, chestPos.z + H * 0.028);
  root.add(scarf);

  // (b) Front chest badge on wearer's left chest facing +Z with thin gold rim
  const badgeX = chestPos.x + H * 0.088;
  const badgeY = chestPos.y + (headPos.y - chestPos.y) * 0.12;
  const badgeZ = chestPos.z + H * 0.264;
  const badge = new THREE.Mesh(assets.badgeGeo, assets.badgeMat);
  badge.name = "hec-badge";
  badge.scale.setScalar(H);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(badgeX, badgeY, badgeZ);
  root.add(badge);

  const rim = new THREE.Mesh(assets.rimGeo, assets.goldMat);
  rim.name = "hec-badge-rim";
  rim.scale.setScalar(H);
  rim.position.set(badgeX, badgeY, badgeZ + H * 0.004);
  root.add(rim);

  // (c) Navy backpack on the back (-Z) clear of capes with gold flap strip and shoulder straps
  const packY = chestPos.y + (headPos.y - chestPos.y) * 0.16;
  const packZ = chestPos.z - H * 0.285;
  const pack = new THREE.Mesh(assets.packGeo, assets.navyMat);
  pack.name = "hec-backpack";
  pack.scale.setScalar(H);
  pack.position.set(chestPos.x, packY, packZ);
  root.add(pack);

  const flap = new THREE.Mesh(assets.flapGeo, assets.goldMat);
  flap.name = "hec-backpack-flap";
  flap.scale.setScalar(H);
  flap.position.set(chestPos.x, packY + H * 0.088, packZ - H * 0.004);
  root.add(flap);

  const straps = new THREE.Mesh(assets.strapsGeo, assets.goldMat);
  straps.name = "hec-backpack-straps";
  straps.scale.setScalar(H);
  straps.position.set(chestPos.x, packY + H * 0.075, packZ + H * 0.105);
  root.add(straps);

  root.traverse((obj) => {
    obj.frustumCulled = false;
  });

  root.updateMatrixWorld(true);
  chest.attach(root);
}
