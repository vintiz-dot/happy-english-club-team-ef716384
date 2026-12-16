import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { HEC_GOLD, HEC_NAVY, addUniform } from "../src/components/arcade/world/uniform";

function makeFakeRig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = "hips";
  hips.position.y = 0.4;
  const chest = new THREE.Bone();
  chest.name = "chest";
  chest.position.y = 0.8; // world y = 1.2
  const head = new THREE.Bone();
  head.name = "head";
  head.position.y = 0.6; // world y = 1.8
  chest.add(head);
  hips.add(chest);
  root.add(hips);
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.3), new THREE.MeshStandardMaterial());
  root.add(bodyMesh);
  return { root, chest, head };
}

describe("HEC rider uniform and Pip cards", () => {
  it("adds one hec-uniform group under chest bone with crew scarf and navy/gold accessories", () => {
    const { root, chest } = makeFakeRig();
    const crew = new THREE.Color("#39e6ff");
    addUniform(root, crew);

    const groups: THREE.Object3D[] = [];
    chest.traverse((o) => {
      if (o.name === "hec-uniform") groups.push(o);
    });
    expect(groups.length).toBe(1);
    const uniformGroup = groups[0];
    expect(uniformGroup.parent).toBe(chest);

    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    expect(meshes.length).toBeLessThanOrEqual(8);

    const scarf = uniformGroup.getObjectByName("hec-scarf") as THREE.Mesh | undefined;
    expect(scarf).toBeDefined();
    expect((scarf!.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(crew.getHexString());

    const uniformMats = new Set<string>();
    uniformGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        expect(o.frustumCulled).toBe(false);
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
        uniformMats.add("#" + mat.color.getHexString());
      }
    });
    expect(uniformMats.has(HEC_NAVY)).toBe(true);
    expect(uniformMats.has(HEC_GOLD)).toBe(true);
  });

  it("does not duplicate uniform when called twice", () => {
    const { root, chest } = makeFakeRig();
    const crew = new THREE.Color("#ff4fd8");
    addUniform(root, crew);
    addUniform(root, crew);

    let count = 0;
    chest.traverse((o) => {
      if (o.name === "hec-uniform") count++;
    });
    expect(count).toBe(1);
  });

  it("leaves a rig without chest or head bones untouched without throwing", () => {
    const bare = new THREE.Group();
    bare.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    expect(() => addUniform(bare, new THREE.Color("#ffd166"))).not.toThrow();
    expect(bare.getObjectByName("hec-uniform")).toBeUndefined();
  });

  it("wires addUniform into HushWorld.dress() and PipImage into QuestionPanel and SpellVault", () => {
    const repo = join(import.meta.dir, "..");
    const hush = readFileSync(join(repo, "src/components/arcade/world/HushWorld.ts"), "utf8");
    const dressMatch = hush.match(/private dress\([\s\S]*?\n  \}/);
    expect(dressMatch).not.toBeNull();
    const dressBody = dressMatch![0];
    const uniformIdx = dressBody.indexOf("addUniform(o, r.colour)");
    const posIdx = dressBody.indexOf("o.position.y");
    expect(uniformIdx).toBeGreaterThan(-1);
    expect(posIdx).toBeGreaterThan(uniformIdx);

    const qp = readFileSync(join(repo, "src/components/arcade/QuestionPanel.tsx"), "utf8");
    expect(qp).toContain('from "@/components/fx/PipImage"');
    expect(qp).toContain("<PipImage");

    const sv = readFileSync(join(repo, "src/components/arcade/SpellVault.tsx"), "utf8");
    expect(sv).toContain('from "@/components/fx/PipImage"');
    expect(sv).toContain("<PipImage");
  });
});
