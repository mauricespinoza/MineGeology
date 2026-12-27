// Turns one chunk of the heightfield into triangles. Pure: it runs in a worker and in tests.
// World axes follow three.js: x east, y up, z south (so north is -z).

import { COVER, COVER_COLOURS, COVER_PATTERNS, DIRT_COLOUR, GRASS_COLOUR, type Grid, SUB, UNKNOWN_ROCK_COLOUR, WATER_COLOUR, blockHeight, cellHash } from "./blocks";
import { PATTERN } from "./rockPattern";
import { SHRUB_LOOK, shrubAt, treeAt } from "./treeplaces";

/** Chunk size in scenario cells. */
export const CHUNK = 32;
const SKIRT_M = 30;
/** White water where a stream falls over a step. */
const FOAM = 0xc4dbe6;

export interface ChunkMesh {
  positions: Float32Array;
  normals: Float32Array;
  colours: Float32Array;
  /** Surface pattern of each vertex (see rockPattern.ts). */
  patterns: Float32Array;
  indices: Uint32Array;
}

class Builder {
  positions: number[] = [];
  normals: number[] = [];
  colours: number[] = [];
  patterns: number[] = [];
  indices: number[] = [];

  /** A quad a-b-c-d (any winding) that must face along `normal`. */
  quad(a: number[], b: number[], c: number[], d: number[], normal: [number, number, number], colour: number, shade = 1, pattern = 0): void {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!;
    const vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    const facing = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2];
    const corners = facing >= 0 ? [a, b, c, d] : [a, d, c, b];
    const base = this.positions.length / 3;
    const r = (((colour >> 16) & 255) / 255) * shade, g = (((colour >> 8) & 255) / 255) * shade, bl = ((colour & 255) / 255) * shade;
    for (const p of corners) {
      this.positions.push(p[0]!, p[1]!, p[2]!);
      this.normals.push(normal[0], normal[1], normal[2]);
      this.colours.push(r, g, bl);
      this.patterns.push(pattern);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** An axis-aligned box standing on y0, for the far shrubs. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: number, pattern = 0): void {
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], colour, 1, pattern);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], colour, 0.85, pattern);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], colour, 0.85, pattern);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], colour, 0.75, pattern);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], colour, 0.75, pattern);
  }

  finish(): ChunkMesh {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colours: new Float32Array(this.colours),
      patterns: new Float32Array(this.patterns),
      indices: new Uint32Array(this.indices),
    };
  }
}

/** Halfway between two colours. */
export function mix(a: number, b: number): number {
  const half = (shift: number) => ((((a >> shift) & 255) + ((b >> shift) & 255)) >> 1) << shift;
  return half(16) | half(8) | half(0);
}

/** A colour as three.js reads it on the plants, for the ground's plain vertex colours: far shrubs match the near ones. */
function linear(colour: number): number {
  const ch = (shift: number) => Math.round((((colour >> shift) & 255) / 255) ** 2.2 * 255) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** Surface pattern of a cell: its cover's, or its rock's where the rock is bare. */
export function topPattern(grid: Grid, ix: number, iy: number): number {
  const i = ix + grid.nx * iy;
  const cover = grid.cover[i]!;
  if (grid.grass?.[i]) return COVER_PATTERNS[COVER.vegetation]!;
  if (cover !== COVER.rock) return COVER_PATTERNS[cover] ?? 0;
  const unit = grid.rock[i]!;
  return unit >= 0 ? (grid.unitPatterns?.[unit] ?? 0) : COVER_PATTERNS[COVER.scree]!;
}

export function topColour(grid: Grid, ix: number, iy: number): number {
  const i = ix + grid.nx * iy;
  const stain = grid.stain?.[i] ?? -1;
  if (stain >= 0) return stain;
  if (grid.grass?.[i]) return GRASS_COLOUR[grid.environment ?? "temperate"];
  const cover = grid.cover[i]!;
  const colours = grid.coverColours ?? COVER_COLOURS;
  if (cover !== COVER.rock) return colours[cover] ?? colours[COVER.soil]!;
  const unit = grid.rock[i]!;
  return unit >= 0 ? grid.unitColours[unit]! : UNKNOWN_ROCK_COLOUR;
}

/**
 * Mesh of the cells [cx0, cx0 + CHUNK) x [cy0, cy0 + CHUNK), clipped to the grid, with each cell drawn
 * as sub x sub blocks.
 */
export function buildChunk(grid: Grid, cx0: number, cy0: number, sub: number): ChunkMesh {
  const { nx, ny } = grid;
  const size = grid.cell / sub;
  const bx0 = cx0 * sub, by0 = cy0 * sub;
  const bx1 = Math.min(cx0 + CHUNK, nx) * sub, by1 = Math.min(cy0 + CHUNK, ny) * sub;
  const out = new Builder();
  if (bx1 <= bx0 || by1 <= by0) return out.finish(); // the chunk lies outside the grid
  // Heights of the chunk's blocks and of one ring around it, for the side faces.
  const w = bx1 - bx0 + 2;
  const heights = new Float32Array(w * (by1 - by0 + 2));
  for (let by = by0 - 1; by <= by1; by++) {
    for (let bx = bx0 - 1; bx <= bx1; bx++) {
      const inside = bx >= 0 && bx < nx * sub && by >= 0 && by < ny * sub;
      heights[bx - bx0 + 1 + w * (by - by0 + 1)] = inside ? blockHeight(grid, bx, by, sub) : Number.NaN;
    }
  }
  const sides: [number, number, [number, number, number]][] = [
    [1, 0, [1, 0, 0]],
    [-1, 0, [-1, 0, 0]],
    [0, 1, [0, 0, -1]], // north is -z
    [0, -1, [0, 0, 1]],
  ];
  for (let by = by0; by < by1; by++) {
    for (let bx = bx0; bx < bx1; bx++) {
      const ix = Math.floor(bx / sub), iy = Math.floor(by / sub);
      const i = ix + nx * iy;
      const k = bx - bx0 + 1 + w * (by - by0 + 1);
      const h = heights[k]!;
      const x0 = bx * size, x1 = x0 + size;
      const z0 = -by * size, z1 = z0 - size; // z0 south edge, z1 north edge
      const tree = treeAt(grid, ix, iy);
      // A shrub stands on the first block of some vegetated cells.
      const shrub = bx % sub === 0 && by % sub === 0 ? shrubAt(grid, ix, iy) : null;
      // The ground under a crown lies in its shade, and a little under a shrub.
      const shade = (0.93 + 0.14 * cellHash(bx, by, sub)) * (tree ? 0.74 : shrub && sub === SUB ? 0.88 : 1);
      const wet = grid.river?.[i] ?? 0;
      // Water over the bed of a stream; where it steps down, it falls over the step as a little cascade.
      const top = wet ? WATER_COLOUR[grid.environment] : topColour(grid, ix, iy);
      const pattern = wet ? PATTERN.water : topPattern(grid, ix, iy);
      out.quad([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [0, 1, 0], top, wet ? 1 : shade, pattern);

      const cover = grid.cover[i]!;
      const bare = wet > 0 || cover === COVER.rock || cover === COVER.alluvium || cover === COVER.faultZone;
      const wall = wet ? FOAM : bare ? top : mix(top, grid.dirtColour ?? DIRT_COLOUR);
      const wallShade = wet ? 1.15 : shade; // the white water of a fall catches the light
      const wallPattern = bare ? pattern : COVER_PATTERNS[COVER.soil]!;
      for (const [dx, dy, normal] of sides) {
        const neighbour = heights[k + dx + w * dy]!;
        const low = Number.isNaN(neighbour) ? h - SKIRT_M : neighbour;
        if (low >= h) continue;
        const a = dx !== 0 ? (dx > 0 ? x1 : x0) : dy > 0 ? z1 : z0;
        if (dx !== 0) out.quad([a, low, z0], [a, low, z1], [a, h, z1], [a, h, z0], normal, wall, wallShade * 0.8, wallPattern);
        else out.quad([x0, low, a], [x1, low, a], [x1, h, a], [x0, h, a], normal, wall, wallShade * 0.72, wallPattern);
      }

      // Up close the shrubs are drawn by shrubs.ts; from afar, two steps in the colour of their kind.
      if (shrub && sub !== SUB) {
        const c = linear(SHRUB_LOOK[shrub.kind].colour), pattern = COVER_PATTERNS[COVER.vegetation]!;
        const r = shrub.width / 2, up = shrub.height;
        out.box(shrub.x - r, shrub.x + r, h, h + up * 0.6, -shrub.y - r, -shrub.y + r, c, pattern);
        out.box(shrub.x - r * 0.65, shrub.x + r * 0.65, h + up * 0.6, h + up, -shrub.y - r * 0.65, -shrub.y + r * 0.65, c, pattern);
      }
    }
  }
  return out.finish();
}
