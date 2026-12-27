// Trees, still blocky but closer to the real woods of each environment.
//
// Forest (the Coastal Cordillera near Concepción): rectangular stands of planted radiata pine and eucalyptus,
// in rows, between patches of mixed native forest with broad, lumpy crowns. Temperate land (central Chile):
// a few sclerophyllous trees (quillay, peumo, litre) and small umbrella-shaped espinos among the shrubs.
// Desert: none.
//
// Each tree is turned, leaned and tinted on its own, and it sways a little in the wind. Beside the student it has a
// forking trunk and a crown of many clumps of leaves (see foliage.ts); some way off, a few boxes; farther away, a
// trunk and one crown box, so that tens of thousands of trees stay cheap.

import * as THREE from "three";
import { type Grid, cellHash, heightAt } from "./blocks";
import { type Part, type Vec3, crown, foliage, limb, merge, seeded } from "./foliage";
import { type Species, stand, treeAt } from "./treeplaces";

export type { Species };
const SPECIES: Species[] = ["pine", "eucalyptus", "native", "sclerophyll", "espino"];

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  species: Species;
  /** Height in metres. */
  height: number;
  /** Turn about the vertical and lean, in radians. */
  turn: number;
  leanX: number;
  leanZ: number;
  /** Multiplies the vertex colours: a little variety from tree to tree. */
  tint: [number, number, number];
}

/** Trees are drawn in full within CLOSE_TREES_M of the student, with fewer boxes up to NEAR_TREES_M, then simply. */
export const CLOSE_TREES_M = 95;
export const NEAR_TREES_M = 240;
/** The near sets are refreshed when the student has moved this far. */
const REFRESH_M = 35;

/** Every tree of the land, the same each time for the same scenario. */
export function treeSpots(grid: Grid): TreeSpot[] {
  const spots: TreeSpot[] = [];
  const h = (ix: number, iy: number, salt: number) => cellHash(ix, iy, salt);
  for (let iy = 0; iy < grid.ny; iy++) {
    for (let ix = 0; ix < grid.nx; ix++) {
      if (!treeAt(grid, ix, iy)) continue;
      let species: Species;
      if (grid.environment === "forest") {
        species = stand(ix, iy);
        if (species === "native" && h(ix, iy, 40) < 0.2) species = "sclerophyll";
      } else species = h(ix, iy, 40) < 0.72 ? "sclerophyll" : "espino";
      const planted = species === "pine" || species === "eucalyptus";
      // Plantations stand in rows; wild trees anywhere in the cell.
      const jx = planted ? 0.5 + 0.08 * (h(ix, iy, 8) - 0.5) : 0.15 + 0.7 * h(ix, iy, 8);
      const jy = planted ? 0.5 + 0.08 * (h(ix, iy, 9) - 0.5) : 0.15 + 0.7 * h(ix, iy, 9);
      const x = (ix + jx) * grid.cell, y = (iy + jy) * grid.cell;
      const range: Record<Species, [number, number]> = { pine: [17, 24], eucalyptus: [21, 29], native: [11, 18], sclerophyll: [5.5, 9.5], espino: [3, 5] };
      const [lo, hi] = range[species];
      const r = h(ix, iy, 10);
      const lean = planted ? 0.03 : species === "espino" ? 0.12 : 0.08;
      const shade = 0.82 + 0.3 * h(ix, iy, 12);
      const warm = 0.94 + 0.12 * h(ix, iy, 13);
      spots.push({
        x,
        y,
        z: heightAt(grid, x, y),
        species,
        height: lo + (hi - lo) * r,
        turn: 2 * Math.PI * h(ix, iy, 11),
        leanX: lean * (h(ix, iy, 14) - 0.5) * 2,
        leanZ: lean * (h(ix, iy, 15) - 0.5) * 2,
        tint: [shade * warm, shade, shade * (2 - warm)],
      });
    }
  }
  return spots;
}

// ---- geometry, in units of the height of the tree ----

/** The tree drawn in full: a tapering, forking trunk and a crown of many clumps of leaves. */
export function detailed(species: Species): THREE.BufferGeometry {
  const r = seeded(species.length * 977 + species.charCodeAt(1));
  switch (species) {
    case "pine": {
      // A straight, bare trunk with stubs of dead branches, and whorls of boughs that shorten toward the tip.
      const bark = 0x7a6350, parts: Part[] = [limb([0, -0.02, 0], [0, 0.4, 0], 0.036, bark), limb([0, 0.4, 0], [0, 0.92, 0], 0.022, 0x846c55)];
      for (let i = 0; i < 4; i++) parts.push(limb([0, 0.24 + 0.05 * i, 0], [0.055 * Math.cos(2.4 * i), 0.255 + 0.05 * i, 0.055 * Math.sin(2.4 * i)], 0.008, bark));
      const whorls = 8;
      for (let i = 0; i < whorls; i++) {
        const t = i / (whorls - 1), y = 0.44 + 0.48 * t, reach = 0.155 * (1 - t) + 0.025, n = i < 5 ? 5 : 4;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 2 * Math.PI + i * 0.9 + 0.3 * r(), w = reach * 0.78 + 0.018;
          const at: Vec3 = [0.62 * reach * Math.cos(a), y + 0.012 * (r() - 0.5), 0.62 * reach * Math.sin(a)];
          parts.push({ size: [w * 1.25, 0.05 + 0.012 * r(), w], at, colour: [0x3f613c, 0x486b44, 0x54794c][Math.floor(3 * r())]!, turn: -a, shade: 0.82 + 0.26 * t + 0.08 * r(), leaves: true, crown: [0, y - 0.1, 0] });
        }
        parts.push({ size: [reach * 0.8, 0.062, reach * 0.8], at: [0, y, 0], colour: 0x3f613c, turn: i, shade: 0.66, leaves: true, crown: [0, y - 0.1, 0] });
      }
      parts.push({ size: [0.036, 0.09, 0.036], at: [0, 0.955, 0], colour: 0x486b44, leaves: true, crown: [0, 0.8, 0] });
      return merge(parts);
    }
    case "eucalyptus": {
      // A tall, pale, slightly bent trunk shedding strips of bark, long limbs, and open clumps of hanging leaves.
      const pale = 0xcabfa8, parts: Part[] = [
        limb([0, -0.02, 0], [0.012, 0.34, 0], 0.034, 0xb5a68c),
        limb([0.012, 0.33, 0], [-0.004, 0.66, 0.008], 0.027, pale),
        limb([-0.004, 0.65, 0.008], [0.012, 0.93, 0], 0.016, pale),
      ];
      for (let i = 0; i < 6; i++) parts.push({ size: [0.012, 0.09 + 0.06 * r(), 0.004], at: [0.018 * Math.cos(2.1 * i), 0.1 + 0.075 * i, 0.018 * Math.sin(2.1 * i)], colour: 0x94765a, turn: -2.1 * i + Math.PI / 2 });
      const ends: Vec3[] = [[0.085, 0.72, 0.02], [-0.08, 0.76, -0.035], [0.02, 0.8, -0.085], [-0.035, 0.83, 0.075], [0.075, 0.88, -0.03], [-0.055, 0.92, -0.01], [0.015, 0.97, 0.015]];
      ends.forEach((end, i) => {
        parts.push(limb([0, end[1] - 0.13, 0], end, 0.009, pale));
        parts.push(...crown(r, { centre: end, radii: [0.055, 0.06, 0.055], clumps: 4, size: [0.05, 0.085], flat: 1.35, colours: [0x728f6b, 0x7d9a74, 0x8caa80, 0x9ab58a], from: -0.9, heart: i % 2 ? 0 : 0.6 }));
      });
      return merge(parts);
    }
    case "native": {
      // Mixed evergreen forest: a thick trunk forking into a broad crown of several rounded masses.
      const bark = 0x65503e, green = [0x457539, 0x4d8040, 0x588c47, 0x68a052];
      return merge([
        limb([0, -0.02, 0], [0.01, 0.36, 0], 0.062, bark),
        limb([0, 0.33, 0], [0.15, 0.6, 0.06], 0.034, bark),
        limb([0, 0.33, 0], [-0.15, 0.58, -0.05], 0.032, bark),
        limb([0.01, 0.35, 0], [0.0, 0.75, 0.02], 0.036, bark),
        ...crown(r, { centre: [0, 0.74, 0], radii: [0.24, 0.25, 0.24], clumps: 20, size: [0.12, 0.19], colours: green, from: -0.5 }),
        ...crown(r, { centre: [0.18, 0.6, 0.08], radii: [0.14, 0.12, 0.14], clumps: 9, size: [0.1, 0.15], colours: green }),
        ...crown(r, { centre: [-0.18, 0.59, -0.07], radii: [0.14, 0.12, 0.14], clumps: 9, size: [0.1, 0.15], colours: green }),
        ...crown(r, { centre: [0.03, 0.58, -0.19], radii: [0.12, 0.11, 0.12], clumps: 7, size: [0.1, 0.14], colours: green }),
      ]);
    }
    case "sclerophyll": {
      // Quillay, peumo or litre: a short trunk that splits low, and a wide, dense, dark crown.
      const bark = 0x74614e, green = [0x52683a, 0x5e7541, 0x6a814a, 0x7a9256];
      return merge([
        limb([0, -0.03, 0], [0.02, 0.24, 0], 0.095, bark),
        limb([0.02, 0.2, 0], [0.26, 0.54, 0.08], 0.055, bark),
        limb([0.01, 0.2, 0], [-0.25, 0.52, -0.1], 0.052, bark),
        limb([0.02, 0.2, 0], [0.0, 0.62, 0.16], 0.045, bark),
        ...crown(r, { centre: [0, 0.7, 0], radii: [0.42, 0.27, 0.4], clumps: 24, size: [0.18, 0.29], colours: green, from: -0.4, flat: 0.7 }),
        ...crown(r, { centre: [0.31, 0.57, 0.1], radii: [0.2, 0.15, 0.2], clumps: 8, size: [0.15, 0.22], colours: green, flat: 0.75 }),
        ...crown(r, { centre: [-0.3, 0.56, -0.12], radii: [0.2, 0.15, 0.2], clumps: 8, size: [0.15, 0.22], colours: green, flat: 0.75 }),
      ]);
    }
    case "espino": {
      // A small tree with crooked, forking limbs under a flat, umbrella-shaped crown of tiny leaves.
      const bark = 0x55453a, green = [0x72823f, 0x7d8d47, 0x8b9a4c, 0x9baa58], parts: Part[] = [limb([0, -0.04, 0], [0.08, 0.3, 0.02], 0.085, bark), limb([0.08, 0.27, 0.02], [0.02, 0.5, 0], 0.07, bark)];
      const ends: Vec3[] = [[0.38, 0.78, 0.1], [-0.36, 0.76, 0.14], [0.08, 0.8, -0.4], [-0.1, 0.82, 0.38], [0.02, 0.86, 0]];
      for (const end of ends) {
        parts.push(limb([0.03, 0.45, 0], [end[0] * 0.6, 0.68, end[2] * 0.45], 0.042, bark), limb([end[0] * 0.6, 0.66, end[2] * 0.45], end, 0.028, bark));
        parts.push(...crown(r, { centre: [end[0], end[1] + 0.03, end[2]], radii: [0.24, 0.09, 0.24], clumps: 7, size: [0.17, 0.27], flat: 0.38, colours: green, from: -0.35, heart: 0.5 }));
      }
      return merge(parts);
    }
  }
}

/** The tree from some way off: a few boxes of leaves. */
function middle(species: Species): THREE.BufferGeometry {
  switch (species) {
    case "pine": {
      // A straight, bare trunk and a narrow crown of tiers, as in a plantation.
      const bark = 0x7a6350, needles = 0x41623d, parts: Part[] = [{ size: [0.035, 0.62, 0.035], at: [0, 0.31, 0], colour: bark }];
      const tiers = [[0.3, 0.5], [0.27, 0.62], [0.22, 0.73], [0.16, 0.83], [0.09, 0.93]] as const;
      tiers.forEach(([w, y], i) => parts.push({ size: [w, 0.13, w], at: [0, y, 0], colour: i % 2 ? 0x4a6d47 : needles, leaves: true, turn: i % 2 ? Math.PI / 4 : 0 }));
      return merge(parts);
    }
    case "eucalyptus": {
      // A tall, pale trunk shedding its bark, and a high, open crown of a few hanging clumps.
      const leaves = 0x7d9a74;
      return merge([
        { size: [0.03, 0.78, 0.03], at: [0, 0.39, 0], colour: 0xb9ae99 },
        { size: [0.032, 0.18, 0.032], at: [0, 0.2, 0], colour: 0x8c7a62 },
        { size: [0.018, 0.22, 0.018], at: [0.05, 0.74, 0], colour: 0xb9ae99, tilt: 0, turn: 0 },
        { size: [0.16, 0.2, 0.13], at: [0.06, 0.86, 0.02], colour: leaves, leaves: true },
        { size: [0.12, 0.17, 0.12], at: [-0.07, 0.8, -0.03], colour: 0x728f6b, leaves: true },
        { size: [0.1, 0.14, 0.11], at: [0.01, 0.94, -0.05], colour: 0x8caa80, leaves: true },
        { size: [0.09, 0.12, 0.08], at: [-0.03, 0.7, 0.07], colour: leaves, leaves: true },
      ]);
    }
    case "native": {
      // Mixed evergreen forest: a thick trunk forking into a broad, lumpy crown.
      const bark = 0x65503e, leaf = 0x4d8040;
      return merge([
        { size: [0.06, 0.5, 0.06], at: [0, 0.25, 0], colour: bark },
        { size: [0.035, 0.22, 0.035], at: [0.06, 0.52, 0], colour: bark, turn: 0, tilt: 0 },
        { size: [0.03, 0.2, 0.03], at: [-0.05, 0.54, 0.03], colour: bark },
        { size: [0.46, 0.28, 0.44], at: [0, 0.66, 0], colour: leaf, leaves: true },
        { size: [0.3, 0.24, 0.28], at: [0.2, 0.62, 0.1], colour: 0x457539, leaves: true },
        { size: [0.28, 0.22, 0.3], at: [-0.19, 0.6, -0.08], colour: 0x46773a, leaves: true },
        { size: [0.26, 0.22, 0.24], at: [0.05, 0.6, -0.21], colour: 0x528644, leaves: true },
        { size: [0.3, 0.2, 0.3], at: [-0.04, 0.84, 0.03], colour: 0x5f954c, leaves: true },
        { size: [0.16, 0.12, 0.16], at: [0.1, 0.95, -0.04], colour: 0x6ba355, leaves: true },
      ]);
    }
    case "sclerophyll": {
      // Quillay, peumo or litre: a short trunk that splits, and a wide, dense, dark crown.
      const bark = 0x74614e, leaf = 0x5e7541;
      return merge([
        { size: [0.09, 0.36, 0.09], at: [0, 0.18, 0], colour: bark },
        { size: [0.06, 0.3, 0.06], at: [0.08, 0.42, 0], colour: bark, tilt: 0 },
        { size: [0.05, 0.28, 0.05], at: [-0.07, 0.42, 0.03], colour: bark },
        { size: [0.8, 0.32, 0.72], at: [0, 0.62, 0], colour: leaf, leaves: true },
        { size: [0.5, 0.28, 0.46], at: [0.32, 0.56, 0.12], colour: 0x556a3a, leaves: true },
        { size: [0.46, 0.26, 0.5], at: [-0.3, 0.58, -0.14], colour: 0x586d3a, leaves: true },
        { size: [0.52, 0.22, 0.5], at: [0.02, 0.84, 0.02], colour: 0x6d844a, leaves: true },
      ]);
    }
    case "espino": {
      // A small tree with a crooked trunk and a flat, umbrella-shaped crown.
      const bark = 0x55453a;
      return merge([
        { size: [0.08, 0.6, 0.08], at: [0.03, 0.3, 0], colour: bark, tilt: 0.12 },
        { size: [0.06, 0.3, 0.06], at: [-0.1, 0.62, 0], colour: bark, tilt: -0.5 },
        { size: [1.1, 0.16, 1.0], at: [0, 0.8, 0], colour: 0x7d8d47, leaves: true },
        { size: [0.7, 0.12, 0.7], at: [0.08, 0.92, -0.05], colour: 0x8b9a4c, leaves: true, turn: Math.PI / 4 },
      ]);
    }
  }
}

/** The tree from afar: a trunk and one crown box, narrower at the top, in units of height and crown width. */
function simple(): THREE.BufferGeometry {
  const g = merge([
    { size: [0.14, 0.5, 0.14], at: [0, 0.25, 0], colour: 0x6b5a48, open: true },
    { size: [1, 0.62, 1], at: [0, 0.69, 0], colour: 0xffffff },
  ]);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.9) pos.setXYZ(i, pos.getX(i) * 0.66, pos.getY(i), pos.getZ(i) * 0.66);
  return g;
}

/** Crown width over height, and the colour of a distant crown, by species. */
const FAR: Record<Species, { width: number; colour: number }> = {
  pine: { width: 0.26, colour: 0x466842 },
  eucalyptus: { width: 0.18, colour: 0x7d9a74 },
  native: { width: 0.5, colour: 0x50823f },
  sclerophyll: { width: 0.85, colour: 0x5e7541 },
  espino: { width: 1.0, colour: 0x7d8d47 },
};

export class Forest {
  readonly group = new THREE.Group();
  private readonly leaves = foliage(0.35, 0.035, 0.15);
  private readonly far: THREE.InstancedMesh;
  private readonly close = new Map<Species, THREE.InstancedMesh>();
  private readonly near = new Map<Species, THREE.InstancedMesh>();
  private readonly farMatrices: THREE.Matrix4[] = [];
  private readonly nearSet = new Set<number>();
  private last: { x: number; y: number; fine: boolean } | null = null;
  private static readonly ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(readonly spots: TreeSpot[]) {
    const material = this.leaves.material;
    this.far = new THREE.InstancedMesh(simple(), material, Math.max(spots.length, 1));
    this.far.count = spots.length;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), colour = new THREE.Color();
    spots.forEach((s, i) => {
      const w = FAR[s.species].width * s.height;
      m.compose(new THREE.Vector3(s.x, s.z, -s.y), q.setFromEuler(e.set(s.leanX, s.turn, s.leanZ)), new THREE.Vector3(w, s.height, w));
      this.farMatrices.push(m.clone());
      this.far.setMatrixAt(i, m);
      colour.setHex(FAR[s.species].colour);
      this.far.setColorAt(i, colour.setRGB(colour.r * s.tint[0], colour.g * s.tint[1], colour.b * s.tint[2]));
    });
    this.group.add(this.far);
    for (const species of SPECIES) {
      const total = spots.filter((s) => s.species === species).length;
      if (!total) continue;
      for (const [set, geometry] of [[this.close, detailed(species)], [this.near, middle(species)]] as const) {
        const mesh = new THREE.InstancedMesh(geometry, material, total);
        mesh.count = 0;
        mesh.frustumCulled = false; // the instances move with the student; the mesh's own bounds would not
        set.set(species, mesh);
        this.group.add(mesh);
      }
    }
    this.far.frustumCulled = false;
  }

  /** How many trees around the student are drawn better than the far ones. */
  get nearCount(): number {
    return this.nearSet.size;
  }

  /** Draws the trees around x, y in full (unless seen from high up) and the rest simply; cheap to call every frame. */
  update(x: number, y: number, fine = true): void {
    if (this.last && this.last.fine === fine && Math.hypot(x - this.last.x, y - this.last.y) < REFRESH_M) return;
    this.last = { x, y, fine };
    for (const mesh of [...this.close.values(), ...this.near.values()]) mesh.count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), colour = new THREE.Color();
    const r2 = NEAR_TREES_M ** 2, full2 = fine ? CLOSE_TREES_M ** 2 : 0;
    this.spots.forEach((s, i) => {
      const d2 = (s.x - x) ** 2 + (s.y - y) ** 2, near = d2 < r2;
      if (near !== this.nearSet.has(i)) {
        this.far.setMatrixAt(i, near ? Forest.ZERO : this.farMatrices[i]!);
        if (near) this.nearSet.add(i);
        else this.nearSet.delete(i);
      }
      if (!near) return;
      const mesh = (d2 < full2 ? this.close : this.near).get(s.species)!;
      const k = mesh.count++;
      m.compose(new THREE.Vector3(s.x, s.z, -s.y), q.setFromEuler(e.set(s.leanX, s.turn, s.leanZ)), new THREE.Vector3(s.height, s.height, s.height));
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, colour.setRGB(s.tint[0], s.tint[1], s.tint[2]));
    });
    this.far.instanceMatrix.needsUpdate = true;
    for (const mesh of [...this.close.values(), ...this.near.values()]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** The wind. */
  animate(dt: number): void {
    this.leaves.time.value += dt;
  }

  /** Plain crowns from now on, on a device too slow for the leaves. */
  leavesOff(): void {
    this.leaves.leavesOff();
  }
}
