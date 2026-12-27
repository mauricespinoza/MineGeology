// Shrubs and trees: where they stand, how they are built, and what the mesher leaves to them.

import { describe, expect, it } from "vitest";
import { COVER, COVER_COLOURS, type Environment, type Grid, SUB } from "../src/world/blocks";
import { CHUNK, buildChunk } from "../src/world/mesher";
import { NEAR_SHRUBS_M, Shrubs, shrubGeometry } from "../src/world/shrubs";
import { SHRUBS, SHRUB_LOOK, TALLEST_SHRUB_M, shrubAt, treeAt } from "../src/world/treeplaces";
import { type Species, detailed } from "../src/world/trees";

function greenGrid(environment: Environment, n = 64): Grid {
  return {
    nx: n,
    ny: n,
    cell: 10,
    elevation: new Float32Array(n * n).fill(100),
    cover: new Uint8Array(n * n).fill(COVER.vegetation),
    rock: new Int16Array(n * n).fill(-1),
    outcrop: new Int32Array(n * n).fill(-1),
    unitColours: [],
    coverColours: COVER_COLOURS,
    dirtColour: 0x8a7352,
    environment,
  };
}
const ENVIRONMENTS: Environment[] = ["temperate", "desert", "forest"];

describe("shrubs", () => {
  it("stand on vegetation only, clear of trees, within one near block, and low enough to see over", () => {
    for (const environment of ENVIRONMENTS) {
      const grid = greenGrid(environment), seen = new Set<string>();
      for (let i = 0; i < grid.cover.length; i += 2) grid.cover[i] = COVER.rock;
      for (let iy = 0; iy < grid.ny; iy++) {
        for (let ix = 0; ix < grid.nx; ix++) {
          const s = shrubAt(grid, ix, iy);
          if (!s) continue;
          seen.add(s.kind);
          expect(grid.cover[ix + grid.nx * iy]).toBe(COVER.vegetation);
          expect(treeAt(grid, ix, iy)).toBe(false);
          expect(s.x - s.width / 2).toBeGreaterThanOrEqual(ix * 10 - 1e-6);
          expect(s.x + s.width / 2).toBeLessThanOrEqual(ix * 10 + 10 / SUB + 1e-6);
          expect(s.y - s.width / 2).toBeGreaterThanOrEqual(iy * 10 - 1e-6);
          expect(s.y + s.width / 2).toBeLessThanOrEqual(iy * 10 + 10 / SUB + 1e-6);
          expect(s.height).toBeLessThanOrEqual(TALLEST_SHRUB_M);
        }
      }
      expect([...seen].sort()).toEqual(SHRUBS[environment].map(([kind]) => kind).sort());
    }
  });

  it("are built to their size and stay cheap", () => {
    for (const environment of ENVIRONMENTS) {
      for (const [kind] of SHRUBS[environment]) {
        const g = shrubGeometry(kind);
        g.computeBoundingBox();
        expect(g.boundingBox!.max.y).toBeCloseTo(SHRUB_LOOK[kind].tall, 5);
        expect(g.boundingBox!.max.x).toBeLessThan(0.75);
        const triangles = g.getAttribute("position").count / 3;
        expect(triangles).toBeGreaterThan(200);
        expect(triangles).toBeLessThan(1800);
      }
    }
  });

  it("are drawn in full nearby, simply farther on the fine chunks, and by the mesher on the coarse ones", () => {
    const grid = greenGrid("temperate"), shrubs = new Shrubs(grid);
    let all = 0, near = 0;
    for (let iy = 0; iy < grid.ny; iy++) {
      for (let ix = 0; ix < grid.nx; ix++) {
        const s = shrubAt(grid, ix, iy);
        if (s) ((all += 1), (near += Math.hypot(s.x - 300, s.y - 300) < NEAR_SHRUBS_M ? 1 : 0));
      }
    }
    shrubs.update(300, 300, () => true);
    expect(shrubs.counts).toEqual({ near, middle: all - near });
    shrubs.touch();
    shrubs.update(300, 300, () => false);
    expect(shrubs.counts).toEqual({ near: 0, middle: 0 });

    const bare = { ...grid, cover: new Uint8Array(grid.cover.length).fill(COVER.soil) };
    const size = (g: Grid, sub: number) => buildChunk(g, 0, 0, sub).indices.length;
    let first = 0;
    for (let iy = 0; iy < CHUNK; iy++) for (let ix = 0; ix < CHUNK; ix++) if (shrubAt(grid, ix, iy)) first += 1;
    expect(size(grid, 1) - size(bare, 1)).toBe(first * 2 * 5 * 6); // two boxes of five faces each
    expect(size(grid, SUB)).toBe(size(bare, SUB));
  });
});

describe("trees", () => {
  it("are one unit tall in full and stay cheap", () => {
    for (const species of ["pine", "eucalyptus", "native", "sclerophyll", "espino"] as Species[]) {
      const g = detailed(species);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeGreaterThan(0.9);
      expect(g.boundingBox!.max.y).toBeLessThan(1.12);
      expect(g.getAttribute("position").count / 3).toBeLessThan(1000);
    }
  });
});
