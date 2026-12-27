// Trees, still blocky but closer to the real woods of each environment.
//
// Forest (the Coastal Cordillera near Concepción): rectangular stands of planted radiata pine and eucalyptus,
// in rows, between patches of mixed native forest with broad, lumpy crowns. Temperate land (central Chile):
// a few sclerophyllous trees (quillay, peumo, litre) and small umbrella-shaped espinos among the shrubs.
// Desert: none.
//
// Each tree is turned, leaned and tinted on its own, and it sways a little in the wind. It has a forking
// trunk and a crown of many clumps of leaves (see foliage.ts); far away, a picture of that same tree takes its
// place (see planting.ts and pictures.ts), so that tens of thousands of trees stay cheap.

import * as THREE from "three";
import { type Grid, cellHash } from "./blocks";
import { type Part, type Vec3, crown, limb, merge, seeded } from "./foliage";
import { type Plant, Planting } from "./planting";
import { type Species, stand, treeAt } from "./treeplaces";

export type { Species };

/** Trees are models up to this distance from the eye, and pictures of the same models beyond it. */
export const TREE_REACH_M = 130;

/** Every tree of the land, the same each time for the same scenario. */
export function treeSpots(grid: Grid): Plant<Species>[] {
  const spots: Plant<Species>[] = [];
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
      const height = lo + (hi - lo) * r;
      const lean = planted ? 0.03 : species === "espino" ? 0.12 : 0.08;
      const shade = 0.82 + 0.3 * h(ix, iy, 12);
      const warm = 0.94 + 0.12 * h(ix, iy, 13);
      spots.push({
        x,
        y,
        kind: species,
        width: height,
        height,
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

/** The trees of the land; null where there are none. */
export function plantTrees(grid: Grid): Planting<Species> | null {
  const spots = treeSpots(grid);
  return spots.length ? new Planting(grid, spots, detailed, { reach: TREE_REACH_M, still: 0.35, sway: 0.035, leafM: 0.15 }) : null;
}
