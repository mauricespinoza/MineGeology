// The 3D model behind the title: a voxel cut of a real scenario, its beds in sight along the front face.
// The data come from tools/make-title-landscape.mjs, a few kilobytes, so the title never waits for a scenario.

import * as THREE from "three";
import { COVER_COLOURS, cellHash } from "../world/blocks";

/** Size in voxels of 20 m: east, north and up. */
export const LANDSCAPE = { nx: 128, ny: 88, nz: 48 } as const;
/** What tops a column, after the cover classes of blocks.ts: water, or bare rock of unit `top - TOP_ROCK`. */
export const TOP_WATER = 8;
export const TOP_ROCK = 16;
/** Colours of the units of the model, a little brighter than on the map, to carry through the haze. */
const UNITS = [0x46585a, 0xa8674f, 0x7d5f8d, 0xe0c65c, 0xca5f3f, 0x6f8a76];
const VEGETATION = 4;

export interface Landscape {
  heights: Uint8Array;
  tops: Uint8Array;
  rock: Uint8Array;
}

/** Splits the unpacked file into its three arrays. */
export function readLandscape(bytes: Uint8Array): Landscape {
  const { nx, ny, nz } = LANDSCAPE, area = nx * ny;
  if (bytes.length !== area * (2 + nz)) throw new Error("landscape.bin does not have the size in landscape.ts");
  return { heights: bytes.subarray(0, area), tops: bytes.subarray(area, 2 * area), rock: bytes.subarray(2 * area) };
}

/**
 * One mesh, in voxel units: x east from the middle, y up from the base, and the cut face at z = 0 with the land
 * going back towards -z. Corners are darkened where blocks meet, and the tops of tall ground catch more light.
 */
export function landscapeGeometry(land: Landscape): THREE.BufferGeometry {
  const { nx, ny } = LANDSCAPE;
  const position: number[] = [], normal: number[] = [], colour: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  const height = (i: number, j: number) => (i < 0 || i >= nx || j >= ny ? 0 : j < 0 ? 0 : land.heights[i + nx * j]!);
  const quad = (corners: number[][], n: number[], hex: number, shades: number[]) => {
    const base = position.length / 3;
    c.setHex(hex);
    corners.forEach((p, k) => {
      position.push(p[0]! - nx / 2, p[1]!, p[2]!);
      normal.push(n[0]!, n[1]!, n[2]!);
      colour.push(c.r * shades[k]!, c.g * shades[k]!, c.b * shades[k]!);
    });
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const at = i + nx * j, h = land.heights[at]!, top = land.tops[at]!;
      const speckle = 0.9 + 0.2 * cellHash(i, j, 3);
      const hex = top >= TOP_ROCK ? UNITS[top - TOP_ROCK]! : top === TOP_WATER ? 0x3f8fc4 : COVER_COLOURS[top]!;
      // Each corner of the top is shaded by the higher columns that touch it.
      const occlusion = (di: number, dj: number) => {
        const a = height(i + di, j) > h ? 1 : 0, b = height(i, j + dj) > h ? 1 : 0, d = height(i + di, j + dj) > h ? 1 : 0;
        return speckle * (1 - 0.16 * (a && b ? 3 : a + b + d));
      };
      const x0 = i, x1 = i + 1, z0 = -j, z1 = -j - 1;
      quad([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], hex, [occlusion(-1, -1), occlusion(1, -1), occlusion(1, 1), occlusion(-1, 1)]);
      // The sides show the rock of the model, voxel by voxel, down to the neighbour's ground (or the base, on the cut).
      const side = (low: number, a: number[], b: number[], n: number[], shade: number) => {
        for (let k = low; k < h; k++) {
          const unit = land.rock[at + nx * ny * k]!;
          const s = shade * (0.9 + 0.2 * cellHash(i * 7 + j, k, 5)), foot = k === low && low > 0 ? 0.72 : 1;
          const dressed = k === h - 1 && top < TOP_ROCK && top !== TOP_WATER && low > 0; // soil hangs over the edge
          quad([[a[0]!, k, a[1]!], [b[0]!, k, b[1]!], [b[0]!, k + 1, b[1]!], [a[0]!, k + 1, a[1]!]], n, dressed ? COVER_COLOURS[top]! : UNITS[unit] ?? 0x888888, [s * foot, s * foot, s, s]);
        }
      };
      side(height(i, j - 1), [x0, z0], [x1, z0], [0, 0, 1], 1);
      side(height(i + 1, j), [x1, z0], [x1, z1], [1, 0, 0], 0.92);
      side(height(i - 1, j), [x0, z1], [x0, z0], [-1, 0, 0], 0.92);
      if (top === VEGETATION && cellHash(i, j, 21) < 0.5) {
        const r = 0.24 + 0.16 * cellHash(i, j, 22), up = h + 0.5 + 0.5 * cellHash(i, j, 23), cx = i + 0.5, cz = -j - 0.5;
        const leaf = [0x4d7a3a, 0x5b8a41, 0x6c9a4a][Math.floor(3 * cellHash(i, j, 24))]!;
        quad([[cx - r, up, cz + r], [cx + r, up, cz + r], [cx + r, up, cz - r], [cx - r, up, cz - r]], [0, 1, 0], leaf, [1.1, 1.1, 1.1, 1.1]);
        quad([[cx - r, h, cz + r], [cx + r, h, cz + r], [cx + r, up, cz + r], [cx - r, up, cz + r]], [0, 0, 1], leaf, [0.7, 0.7, 1, 1]);
        quad([[cx + r, h, cz + r], [cx + r, h, cz - r], [cx + r, up, cz - r], [cx + r, up, cz + r]], [1, 0, 0], leaf, [0.6, 0.6, 0.9, 0.9]);
        quad([[cx - r, h, cz - r], [cx - r, h, cz + r], [cx - r, up, cz + r], [cx - r, up, cz - r]], [-1, 0, 0], leaf, [0.6, 0.6, 0.9, 0.9]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colour), 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}
