// The shrubs around the student: eight kinds, two or three to each environment (see treeplaces.ts), built of small
// clumps of leaves, stems, blades and flowers. Far away a picture of the same shrub takes its place (see planting.ts).

import * as THREE from "three";
import { type Grid, cellHash } from "./blocks";
import { type Part, type Vec3, crown, limb, merge, seeded } from "./foliage";
import { type Plant, Planting } from "./planting";
import { SHRUB_TALL, type ShrubKind, shrubAt } from "./treeplaces";

/** Shrubs are models up to this distance from the eye, and pictures of the same models beyond it. */
export const SHRUB_REACH_M = 85;

/** Stems fanning out from the foot to a ring of radius `reach` at height `top`. */
function stems(r: () => number, n: number, reach: number, top: number, thick: number, colour: number): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.6 * r()) / n) * 2 * Math.PI, d = reach * (0.6 + 0.4 * r());
    return limb([0.04 * Math.cos(a), -0.05, 0.04 * Math.sin(a)], [d * Math.cos(a), top * (0.85 + 0.3 * r()), d * Math.sin(a)], thick, colour);
  });
}

/** Small flowers scattered over the upper half of a dome. */
function flowers(r: () => number, n: number, centre: Vec3, radii: Vec3, size: number, colours: number[], low = 0.25): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const y = low + (0.95 - low) * ((i + 0.5) / n), ring = Math.sqrt(1 - y * y), a = i * 2.39996 + r();
    return {
      size: [size, size, size] as Vec3,
      at: [centre[0] + radii[0] * ring * Math.cos(a), centre[1] + radii[1] * y, centre[2] + radii[2] * ring * Math.sin(a)] as Vec3,
      colour: colours[i % colours.length]!,
      turn: r() * 3,
    };
  });
}

/** Blades or fronds arching out from the foot: each rises, then bends over and down. */
function arches(r: () => number, n: number, reach: [number, number], top: [number, number], wide: number, colours: number[], leafy: boolean): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + 0.4 * r(), d = reach[0] + (reach[1] - reach[0]) * r(), h = top[1] - (top[1] - top[0]) * (d / reach[1]) * r();
    const at = (along: number, y: number): Vec3 => [d * along * Math.cos(a), y, d * along * Math.sin(a)];
    const points = [at(0.1, -0.04), at(0.4, h * 0.68), at(0.78, h), at(1.1, h * 0.72)];
    const colour = colours[i % colours.length]!;
    for (let k = 0; k < 3; k++) {
      const w = wide * [0.75, 1, 0.55][k]!;
      parts.push({ ...limb(points[k]!, points[k + 1]!, w * 0.3, colour, w), shade: 0.72 + 0.16 * k, leaves: leafy && k > 0 });
    }
  }
  return parts;
}

/** A shrub drawn in full, in units of its width, and as tall as SHRUB_TALL says. */
export function shrubGeometry(kind: ShrubKind): THREE.BufferGeometry {
  const g = shape(kind);
  g.computeBoundingBox();
  return g.scale(1, SHRUB_TALL[kind] / g.boundingBox!.max.y, 1);
}

function shape(kind: ShrubKind): THREE.BufferGeometry {
  const r = seeded(kind.charCodeAt(0) * 131 + kind.length);
  switch (kind) {
    case "litre": // a dense, dark, rounded bush down to the ground, new leaves lighter
      return merge([
        ...stems(r, 4, 0.2, 0.3, 0.045, 0x6a5744),
        ...crown(r, { centre: [0, 0.38, 0], radii: [0.5, 0.42, 0.5], clumps: 24, size: [0.2, 0.33], colours: [0x5b773a, 0x64803f, 0x6d8a45, 0x7d9a4e], from: -0.7 }),
      ]);
    case "colliguay": // several bare stems showing under open, upright tufts of grey-green leaves
      return merge([
        ...stems(r, 7, 0.3, 0.55, 0.035, 0x7c6a55),
        ...crown(r, { centre: [0, 0.56, 0], radii: [0.46, 0.4, 0.46], clumps: 19, size: [0.15, 0.25], flat: 1.25, colours: [0x7c8c5b, 0x8b9a68, 0x98a675], from: -0.45, heart: 0.42 }),
      ]);
    case "romerillo": // low and light green, dotted with cream flowers
      return merge([
        ...stems(r, 5, 0.25, 0.25, 0.03, 0x74603f),
        ...crown(r, { centre: [0, 0.26, 0], radii: [0.52, 0.34, 0.52], clumps: 23, size: [0.15, 0.25], flat: 1, colours: [0x76933f, 0x86a24c, 0x95b05a], from: -0.55 }),
        ...flowers(r, 20, [0, 0.27, 0], [0.5, 0.38, 0.5], 0.045, [0xf3ecd0, 0xe9dc9c]),
      ]);
    case "tola": // stiff upright twigs with small, resinous, grey-green tufts
      return merge([
        ...stems(r, 9, 0.34, 0.5, 0.03, 0x6f5c45),
        ...crown(r, { centre: [0, 0.38, 0], radii: [0.46, 0.38, 0.46], clumps: 24, size: [0.11, 0.2], flat: 1.5, colours: [0x7d8052, 0x8e9160, 0x9c9d6c, 0xa9a46a], from: -0.5, heart: 0.5 }),
      ]);
    case "coiron": // a tussock of straw, green at the heart, with a few seed heads above it
      return merge([
        ...arches(r, 34, [0.22, 0.52], [0.3, 0.52], 0.045, [0xd6bb70, 0xe3cd8c, 0xc6aa62, 0xa9a862], false),
        ...stems(r, 26, 0.3, 0.55, 0.026, 0xd6bb70),
        ...stems(r, 14, 0.4, 0.46, 0.026, 0xc6aa62),
        ...stems(r, 7, 0.22, 0.72, 0.014, 0xead79c),
      ]);
    case "maqui": // a tall, leafy dome of bright, fresh green
      return merge([
        ...stems(r, 5, 0.24, 0.35, 0.045, 0x6b4a36),
        ...crown(r, { centre: [0, 0.44, 0], radii: [0.5, 0.44, 0.5], clumps: 25, size: [0.2, 0.34], colours: [0x447a35, 0x4f8a3c, 0x5c9a46, 0x6fae52], from: -0.65 }),
      ]);
    case "chilco": // arching branches of small leaves hung with red flowers, as by the streams of the south
      return merge([
        ...arches(r, 15, [0.3, 0.52], [0.42, 0.68], 0.17, [0x55873f, 0x5f9447, 0x72a654], true),
        ...crown(r, { centre: [0, 0.36, 0], radii: [0.36, 0.3, 0.36], clumps: 11, size: [0.16, 0.26], colours: [0x4c7d39, 0x5f9447], from: -0.3 }),
        ...flowers(r, 22, [0, 0.3, 0], [0.5, 0.34, 0.5], 0.036, [0xd0304a, 0xb8285f], 0.05),
      ]);
    case "helecho": // fronds in a rosette
      return merge([
        ...arches(r, 15, [0.46, 0.56], [0.2, 0.3], 0.17, [0x5f9040, 0x6da046], true),
        ...arches(r, 13, [0.3, 0.42], [0.34, 0.46], 0.15, [0x6da046, 0x7bad50], true),
        ...arches(r, 6, [0.12, 0.2], [0.44, 0.54], 0.1, [0x93c060], true),
      ]);
  }
}

/** Every shrub of the land, the same each time for the same scenario. */
export function shrubSpots(grid: Grid): Plant<ShrubKind>[] {
  const spots: Plant<ShrubKind>[] = [];
  for (let iy = 0; iy < grid.ny; iy++) {
    for (let ix = 0; ix < grid.nx; ix++) {
      const s = shrubAt(grid, ix, iy);
      if (!s) continue;
      const h = (salt: number) => cellHash(ix, iy, salt), shade = 0.86 + 0.26 * h(17), warm = 0.95 + 0.1 * h(18);
      spots.push({ x: s.x, y: s.y, kind: s.kind, width: s.width, height: s.height / SHRUB_TALL[s.kind], turn: 2 * Math.PI * h(19), leanX: 0, leanZ: 0, tint: [shade * warm, shade, shade * (2 - warm)] });
    }
  }
  return spots;
}

/** The shrubs of the land; null where there are none. */
export function plantShrubs(grid: Grid): Planting<ShrubKind> | null {
  const spots = shrubSpots(grid);
  return spots.length ? new Planting(grid, spots, shrubGeometry, { reach: SHRUB_REACH_M, still: 0.15, sway: 0.05, leafM: 0.09 }) : null;
}
