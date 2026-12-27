// Where trees and shrubs stand: shared by the plants (trees.ts, shrubs.ts) and the mesher, which shades the ground
// under them and draws the shrubs of the far chunks.
// Kept free of three.js, as the mesher runs in a worker.

import { COVER, type Grid, SUB, cellHash } from "./blocks";

export type Species = "pine" | "eucalyptus" | "native" | "sclerophyll" | "espino";

/** The stand a forest cell belongs to: planted pine, planted eucalyptus or native forest, in blocks of 8 to 14 cells. */
export function stand(ix: number, iy: number): Species {
  const size = 8 + Math.floor(6 * cellHash(Math.floor(ix / 24), Math.floor(iy / 24), 31));
  const v = cellHash(Math.floor(ix / size), Math.floor(iy / size), 21);
  return v < 0.34 ? "pine" : v < 0.5 ? "eucalyptus" : "native";
}

/** Whether a tree stands on this cell. The mesher reads it too, to shade the ground under the canopy. */
export function treeAt(grid: Pick<Grid, "cover" | "nx" | "environment" | "river">, ix: number, iy: number): boolean {
  if (grid.cover[ix + grid.nx * iy] !== COVER.vegetation || grid.river?.[ix + grid.nx * iy]) return false;
  if (grid.environment === "forest") return cellHash(ix, iy, 7) <= (stand(ix, iy) === "native" ? 0.6 : 0.82);
  if (grid.environment === "temperate") return cellHash(ix, iy, 7) < 0.13;
  return false;
}

/**
 * Shrubs, by the land they grow in. Central Chile: litre (a dense dark dome), colliguay (upright, open, grey-green)
 * and romerillo (low, light green, with cream flowers). Desert: tola (a stiff grey-green bush) and coirón (a tussock of
 * straw-coloured grass). Forest: maqui (a leafy dome), chilco (arching, with red flowers) and fern.
 */
export type ShrubKind = "litre" | "colliguay" | "romerillo" | "tola" | "coiron" | "maqui" | "chilco" | "helecho";

/** Kinds of shrub of each environment, each with the share of the shrubs that are of it or of those before it. */
export const SHRUBS: Record<Grid["environment"], [ShrubKind, number][]> = {
  temperate: [["litre", 0.42], ["colliguay", 0.74], ["romerillo", 1]],
  desert: [["tola", 0.55], ["coiron", 1]],
  forest: [["maqui", 0.4], ["chilco", 0.62], ["helecho", 1]],
};

/** Main colour of each kind, and its height over its width. */
export const SHRUB_LOOK: Record<ShrubKind, { colour: number; tall: number }> = {
  litre: { colour: 0x64803f, tall: 0.8 },
  colliguay: { colour: 0x8b9a68, tall: 0.95 },
  romerillo: { colour: 0x86a24c, tall: 0.62 },
  tola: { colour: 0x8e9160, tall: 0.75 },
  coiron: { colour: 0xd6bb70, tall: 0.6 },
  maqui: { colour: 0x4f8a3c, tall: 0.85 },
  chilco: { colour: 0x5f9447, tall: 0.75 },
  helecho: { colour: 0x6da046, tall: 0.5 },
};

/** No shrub is taller than this, in metres, so that the student (eyes at 4.6 m) sees the rocks over them. */
export const TALLEST_SHRUB_M = 3.5;

export interface Shrub {
  /** Centre, metres from the south-west corner. */
  x: number;
  y: number;
  /** Width and height in metres. */
  width: number;
  height: number;
  kind: ShrubKind;
}

/** The shrub on a cell, if one grows there: always within the first near block of the cell. */
export function shrubAt(grid: Pick<Grid, "cover" | "nx" | "environment" | "river" | "cell">, ix: number, iy: number): Shrub | null {
  const i = ix + grid.nx * iy;
  if (grid.cover[i] !== COVER.vegetation || grid.river?.[i] || cellHash(ix, iy, 11) >= 0.45 || treeAt(grid, ix, iy)) return null;
  const width = grid.cell * (0.22 + 0.18 * cellHash(ix, iy, 12)), room = grid.cell / SUB - width;
  const pick = cellHash(ix, iy, 16);
  const kind = SHRUBS[grid.environment].find(([, share]) => pick < share)![0];
  return {
    x: ix * grid.cell + width / 2 + room * cellHash(ix, iy, 13),
    y: iy * grid.cell + width / 2 + room * cellHash(ix, iy, 14),
    width,
    height: Math.min(width * SHRUB_LOOK[kind].tall * (0.85 + 0.35 * cellHash(ix, iy, 15)), TALLEST_SHRUB_M),
    kind,
  };
}
