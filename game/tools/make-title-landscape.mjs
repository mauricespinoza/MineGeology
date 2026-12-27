// Writes src/title/landscape.bin: the 3D model behind the title, a light cut of a baked scenario.
//
//   node tools/make-title-landscape.mjs
//
// The ground and the lithology block of the scenario are thinned to voxels of 20 m, and the block is cut along a
// west-east section at its front, so that the title shows the beds of the real model without downloading a scenario.
// Layout after gunzip, with the sizes in landscape.ts: heights (voxels), tops (cover, water or rock), lithology.

import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createServer } from "vite";

const SCENARIO = "quebrada-los-litres-a";
/** First row of scenario cells shown, counted from the south: where the section is cut. */
const SOUTH = 80;
const THIN = 2;

const root = new URL("..", import.meta.url);
const vite = await createServer({ root: root.pathname, configFile: false, server: { middlewareMode: true }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
try {
  const loader = await vite.ssrLoadModule("/src/format/loader.ts");
  const { buildGrid, COVER } = await vite.ssrLoadModule("/src/world/blocks.ts");
  const { LANDSCAPE, TOP_WATER, TOP_ROCK } = await vite.ssrLoadModule("/src/title/landscape.ts");
  const read = async (path) => new Uint8Array(readFileSync(new URL(`../baked/${SCENARIO}/${path}`, root)));
  const scenario = await loader.loadScenario(read);
  const litho = await loader.loadPracticeLitho(read, scenario.manifest);
  const grid = buildGrid(scenario);
  const { nx, ny, nz, cell_size_m: cell, origin } = scenario.manifest.grid;
  const mx = nx / THIN, my = Math.floor((ny - SOUTH) / THIN), mz = nz / THIN;
  if (mx !== LANDSCAPE.nx || my !== LANDSCAPE.ny || mz !== LANDSCAPE.nz) throw new Error(`landscape.ts must say ${mx} x ${my} x ${mz}`);
  const heights = new Uint8Array(mx * my), tops = new Uint8Array(mx * my), rock = new Uint8Array(mx * my * mz);
  for (let j = 0; j < my; j++) {
    for (let i = 0; i < mx; i++) {
      const cells = [];
      for (let b = 0; b < THIN; b++) for (let a = 0; a < THIN; a++) cells.push(i * THIN + a + nx * (SOUTH + j * THIN + b));
      const mean = cells.reduce((s, c) => s + grid.elevation[c], 0) / cells.length;
      heights[i + mx * j] = Math.min(Math.max(Math.round((mean - origin.elevation) / (cell.z * THIN)), 1), mz);
      const bare = cells.find((c) => grid.cover[c] === COVER.rock && grid.rock[c] >= 0);
      const wet = cells.some((c) => grid.river[c]);
      const kinds = cells.map((c) => grid.cover[c]);
      tops[i + mx * j] = wet ? TOP_WATER : bare !== undefined ? TOP_ROCK + grid.rock[bare] : kinds.includes(COVER.vegetation) ? COVER.vegetation : kinds[0];
      for (let k = 0; k < mz; k++) rock[i + mx * (j + my * k)] = litho[cells[0] + nx * ny * k * THIN];
    }
  }
  const packed = gzipSync(Buffer.concat([heights, tops, rock]), { level: 9 });
  writeFileSync(new URL("src/title/landscape.bin", root), packed);
  console.log(`landscape.bin: ${mx} x ${my} x ${mz} voxels, ${packed.length} bytes; units ${scenario.units.map((u) => `${u.key} ${u.colour}`).join(", ")}`);
} finally {
  await vite.close();
}
