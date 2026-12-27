// Shrubs and trees: where they stand, how they are built, and what the mesher leaves to them.

import { describe, expect, it } from "vitest";
import { COVER, COVER_COLOURS, type Environment, type Grid, SUB, blockHeight, heightAt } from "../src/world/blocks";
import { Grass, grassAt, tile } from "../src/world/grass";
import { buildChunk } from "../src/world/mesher";
import { SIDES, frameOf } from "../src/world/pictures";
import { SHRUB_REACH_M, plantShrubs, shrubGeometry, shrubSpots } from "../src/world/shrubs";
import { SHRUBS, SHRUB_TALL, TALLEST_SHRUB_M, shrubAt, treeAt } from "../src/world/treeplaces";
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
        expect(g.boundingBox!.max.y).toBeCloseTo(SHRUB_TALL[kind], 5);
        expect(g.boundingBox!.max.x).toBeLessThan(0.75);
        const triangles = g.getAttribute("position").count / 3;
        expect(triangles).toBeGreaterThan(200);
        expect(triangles).toBeLessThan(1800);
      }
    }
  });

  it("are left to the plantings, not to the ground's mesh", () => {
    const grid = greenGrid("temperate"), bare = { ...grid, cover: new Uint8Array(grid.cover.length).fill(COVER.soil) };
    for (const sub of [1, SUB]) expect(buildChunk(grid, 0, 0, sub).indices.length).toBe(buildChunk(bare, 0, 0, sub).indices.length);
  });
});

describe("a planting", () => {
  it("sets out every model that may show around the student, and stands each plant on the ground as drawn", () => {
    const grid = greenGrid("temperate", 128);
    for (let i = 0; i < grid.elevation.length; i++) grid.elevation[i] = 100 + 0.37 * (i % 128);
    const planting = plantShrubs(grid)!, spots = shrubSpots(grid);
    planting.update(600, 600);
    const within = (r: number) => spots.filter((s) => Math.hypot(s.x - 600, s.y - 600) < r).length;
    expect(planting.modelCount).toBeGreaterThanOrEqual(within(SHRUB_REACH_M + 30));
    expect(planting.modelCount).toBeLessThan(within(SHRUB_REACH_M + 45));
    const i = spots.findIndex((s) => s.x < 320 && s.y < 320), s = spots[i]!;
    expect(planting.groundAt(i)).toBe(blockHeight(grid, Math.floor(s.x / 10), Math.floor(s.y / 10), 1));
    planting.settle("0,0", true);
    expect(planting.groundAt(i)).toBe(heightAt(grid, s.x, s.y));
  });

  it("frames its pictures around the whole model from every side", () => {
    const g = detailed("pine"), f = frameOf(g), pos = g.getAttribute("position");
    for (let side = 0; side < SIDES; side++) {
      const a = (side / SIDES) * 2 * Math.PI;
      for (let i = 0; i < pos.count; i++) {
        expect(Math.abs(pos.getX(i) * Math.cos(a) - pos.getZ(i) * Math.sin(a))).toBeLessThan(f.across);
        expect(Math.abs(pos.getY(i) - f.middle)).toBeLessThan(f.up);
      }
    }
    expect(f.across).toBeLessThan(0.3); // and no wider than it must be
  });
});

describe("grass", () => {
  it("grows on patches and vegetation, never on water, rock or stained ground", () => {
    const n = 4, base = { cover: new Uint8Array(n).fill(COVER.soil), environment: "temperate" as const };
    base.cover[1] = COVER.vegetation;
    base.cover[2] = COVER.rock;
    expect([0, 1, 2].map((i) => grassAt(base, i))).toEqual([0, 0.6, 0]);
    const grass = new Uint8Array(n).fill(1);
    expect(grassAt({ ...base, grass }, 0)).toBe(1);
    expect(grassAt({ ...base, grass, river: new Uint8Array(n).fill(1) }, 0)).toBe(0);
    expect(grassAt({ ...base, grass, stain: new Int32Array(n).fill(0xffcc00) }, 0)).toBe(0);
  });

  it("stays on its block and below the student's eyes, and is laid only nearby, not on dug blocks", () => {
    for (const environment of ENVIRONMENTS) {
      const g = tile(environment, 5);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeLessThan(1.3);
      expect(g.getAttribute("position").count / 3).toBeLessThan(1500);
      const feet = g.getAttribute("tuft");
      for (let i = 0; i < feet.count; i++) expect(Math.max(Math.abs(feet.getX(i)), Math.abs(feet.getY(i)))).toBeLessThanOrEqual(2.5);
    }
    const grid = greenGrid("forest"), grass = new Grass(grid);
    grass.update(320, 320);
    const { near, far } = grass.counts;
    expect(near).toBeGreaterThan(80);
    expect(near + far).toBeLessThan(800);
    grid.dug = new Uint16Array(64 * 64 * SUB * SUB);
    grid.dug[64 + 128 * 64] = 1;
    grass.touch();
    grass.update(320, 320);
    expect(grass.counts).toEqual({ near: near - 1, far });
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
