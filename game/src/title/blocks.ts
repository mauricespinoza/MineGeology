// The blocks in the foreground of the title: 16 x 16 pixel textures, painted here, for the rocks a student meets.
// They sit in one atlas, so that the whole foreground is a single mesh.

import * as THREE from "three";
import { cellHash } from "../world/blocks";

export type BlockKind = "grass" | "grassSide" | "soil" | "sandstone" | "lava" | "redbed" | "limestone" | "ammonite" | "ore" | "conglomerate" | "tuff" | "andesite";
export const KINDS: BlockKind[] = ["grass", "grassSide", "soil", "sandstone", "lava", "redbed", "limestone", "ammonite", "ore", "conglomerate", "tuff", "andesite"];
const PX = 16, SIDE = 4;

type Rgb = [number, number, number];
const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const scale = (c: Rgb, f: number): Rgb => [c[0] * f, c[1] * f, c[2] * f];

/** An ammonite in 12 x 12 pixels: 1 the rib, 2 the groove between whorls. */
const AMMONITE = ["....1111....", "..11212111..", ".1121112121.", ".1212222111.", "112211112212", "121212212112", "112212112212", "121221222121", ".1121111121.", ".1212121211.", "..11112111..", "....1111...."];

/** The colour of pixel x, y (y down) of a block face. */
function texel(kind: BlockKind, x: number, y: number): Rgb {
  const salt = KINDS.indexOf(kind) * 31, h = cellHash(x, y, salt), broad = cellHash(x >> 1, y >> 1, salt + 7), patch = cellHash(x >> 2, y >> 2, salt + 11);
  const grain = 0.9 + 0.12 * h + 0.1 * broad;
  switch (kind) {
    case "grass":
      return scale(rgb(h < 0.12 ? 0xa5c955 : broad < 0.4 ? 0x6fa03c : 0x7fb246), 0.88 + 0.22 * h);
    case "grassSide":
      return y < 3 + Math.floor(3 * cellHash(x, 0, salt)) ? texel("grass", x, y) : texel("soil", x, y);
    case "soil":
      return scale(rgb(h < 0.07 ? 0xb9a688 : broad < 0.35 ? 0x7a5738 : 0x8e6745), grain);
    case "sandstone": {
      // Beds, with cross-lamination inside the thick one.
      const bed = y < 3 || y === 8 || y > 13;
      const lamina = y > 3 && y < 8 ? (x + 2 * y) % 5 === 0 : y > 8 && y < 13 ? (x + 32 - 2 * y) % 6 === 0 : false;
      return scale(rgb(bed ? 0xc99f48 : lamina ? 0xd0a850 : 0xe4c36c), 0.93 + 0.1 * h);
    }
    case "lava": {
      // Megaporphyritic lava: pale laths of plagioclase in a purple groundmass.
      const lath = [[2, 2, 4], [9, 1, 3], [6, 6, 5], [1, 10, 3], [11, 10, 4], [5, 13, 4], [13, 5, 2]].some(([a, b, n]) => y - b! >= 0 && y - b! < 2 && x - a! - (y - b!) >= 0 && x - a! - (y - b!) < n!);
      return scale(rgb(lath ? 0xd9cbd8 : patch < 0.4 ? 0x66496f : 0x775782), 0.9 + 0.16 * h);
    }
    case "redbed":
      return scale(rgb(y % 5 === 4 ? 0x86381f : y % 5 === 0 ? 0xd27a55 : 0xb5532f), 0.9 + 0.16 * h);
    case "limestone":
    case "ammonite": {
      if (kind === "ammonite") {
        const p = AMMONITE[y - 2]?.[x - 2];
        if (p === "1") return scale(rgb(0xe9d9ae), 0.94 + 0.1 * h);
        if (p === "2") return scale(rgb(0x7d6d50), 0.95 + 0.1 * h);
      }
      return scale(rgb(y === 5 && x > 2 ? 0x7c868d : patch < 0.45 ? 0x98a3aa : 0xa9b3b8), grain);
    }
    case "conglomerate": {
      // Rounded clasts of the older rocks in a sandy matrix.
      const clasts: [number, number, number, number][] = [[3, 3, 2.6, 0x775782], [10, 3, 3, 0xb5b0a6], [14, 9, 2.3, 0xb5532f], [6, 9, 3, 0x6b7f74], [2, 13, 2.2, 0xd8c080], [11, 13, 2.6, 0x8b929a]];
      for (const [cx, cy, r, hex] of clasts) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < r) return scale(rgb(hex), (d > r - 1 ? 0.8 : 1.05) * (0.94 + 0.1 * h));
      }
      return scale(rgb(0x9a7b5e), grain);
    }
    case "tuff":
      return scale(rgb(h < 0.12 ? 0xe9e4d2 : h > 0.93 ? 0x5a5f56 : 0x9fae92), 0.92 + 0.12 * broad);
    case "ore": {
      // Copper ore: chalcopyrite and malachite in grey rock.
      const clusters: [number, number][] = [[3, 3], [11, 2], [7, 7], [2, 11], [12, 10], [8, 13]];
      for (const [k, [cx, cy]] of clusters.entries()) {
        const dx = x - cx, dy = y - cy;
        if (Math.abs(dx) + Math.abs(dy) <= 2 && !(dx === 0 && dy === 2)) return dx + dy < 0 ? rgb(k % 2 ? 0xffe27a : 0x6ff0bb) : dx + dy > 1 ? rgb(k % 2 ? 0xb67a1c : 0x128a62) : rgb(k % 2 ? 0xf0b732 : 0x27c48b);
      }
      return texel("andesite", x, y);
    }
    case "andesite":
      return scale(rgb(patch < 0.4 ? 0x747a7e : broad < 0.3 ? 0x92989b : 0x858b8f), 0.9 + 0.16 * h);
  }
}

/** All the block textures on one canvas, four to a row. */
export function blockAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PX * SIDE;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(canvas.width, canvas.height);
  KINDS.forEach((kind, n) => {
    const ox = (n % SIDE) * PX, oy = Math.floor(n / SIDE) * PX;
    for (let y = 0; y < PX; y++) {
      for (let x = 0; x < PX; x++) {
        const c = texel(kind, x, y);
        image.data.set([...c.map((v) => Math.min(255, Math.round(v))), 255], 4 * (ox + x + canvas.width * (oy + y)));
      }
    }
  });
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

interface Face {
  n: [number, number, number];
  /** The two directions along the face, `u` to the right of the texture and `v` up it. */
  u: [number, number, number];
  v: [number, number, number];
}
const FACES: Face[] = [
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];

/**
 * A mesh of unit blocks from a map "x,y,z" (the block's lower corner) to its kind. Hidden faces are left out, and
 * corners where blocks meet are darkened. Blocks in `solid` hide faces and cast shade without being drawn.
 */
export function blockGeometry(blocks: Map<string, BlockKind>, solid: Set<string> = new Set()): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], colour: number[] = [], uv: number[] = [], index: number[] = [];
  const full = (x: number, y: number, z: number) => blocks.has(`${x},${y},${z}`) || solid.has(`${x},${y},${z}`);
  for (const [key, kind] of blocks) {
    const [x, y, z] = key.split(",").map(Number) as [number, number, number];
    for (const { n, u, v } of FACES) {
      if (blocks.has(`${x + n[0]},${y + n[1]},${z + n[2]}`)) continue;
      const shown = kind === "grass" ? (n[1] > 0 ? "grass" : n[1] < 0 ? "soil" : "grassSide") : kind;
      const tile = KINDS.indexOf(shown), tx = tile % SIDE, ty = Math.floor(tile / SIDE);
      const base = position.length / 3, shades: number[] = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const p = [0, 1, 2].map((k) => 0.5 + 0.5 * n[k]! + 0.5 * a * u[k]! + 0.5 * b * v[k]!);
        position.push(x + p[0]!, y + p[1]!, z + p[2]!);
        normal.push(...n);
        const inset = 0.02;
        uv.push((tx + 0.5 + a * (0.5 - inset / 2)) / SIDE, 1 - (ty + 0.5 - b * (0.5 - inset / 2)) / SIDE);
        const ox = x + n[0], oy = y + n[1], oz = z + n[2];
        const s1 = full(ox + a * u[0], oy + a * u[1], oz + a * u[2]) ? 1 : 0, s2 = full(ox + b * v[0], oy + b * v[1], oz + b * v[2]) ? 1 : 0;
        const s3 = full(ox + a * u[0] + b * v[0], oy + a * u[1] + b * v[1], oz + a * u[2] + b * v[2]) ? 1 : 0;
        const shade = [1, 0.8, 0.64, 0.5][s1 && s2 ? 3 : s1 + s2 + s3]!;
        shades.push(shade);
        colour.push(shade, shade, shade);
      }
      // Split the face along the diagonal that keeps the shade smooth.
      if (shades[0]! + shades[2]! >= shades[1]! + shades[3]!) index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else index.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Cracks growing from the middle of a block in `stages` steps: one transparent texture for each. */
export function crackTextures(stages: number): THREE.CanvasTexture[] {
  const arms: [number, number][][] = [
    [[8, 8], [9, 7], [10, 7], [11, 6], [11, 5], [12, 4], [13, 3], [14, 3], [15, 2]],
    [[7, 8], [6, 7], [5, 7], [4, 6], [4, 5], [3, 4], [2, 3], [2, 2], [1, 1]],
    [[8, 9], [8, 10], [9, 11], [9, 12], [10, 13], [10, 14], [11, 15]],
    [[7, 9], [6, 10], [5, 10], [4, 11], [3, 12], [2, 12], [1, 13], [0, 14]],
    [[10, 8], [11, 9], [12, 9], [13, 10], [14, 11], [15, 11]],
    [[8, 6], [7, 5], [8, 4], [8, 3], [7, 2], [7, 1], [6, 0]],
  ];
  return Array.from({ length: stages }, (_, s) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PX;
    const g = canvas.getContext("2d")!;
    const reach = (s + 1) / stages;
    arms.slice(0, 2 + Math.ceil(4 * reach)).forEach((arm) => {
      arm.slice(0, Math.ceil(arm.length * reach)).forEach(([x, y]) => {
        g.fillStyle = "rgba(255,255,255,0.28)";
        g.fillRect(x + 1, y + 1, 1, 1);
        g.fillStyle = "rgba(24,16,12,0.85)";
        g.fillRect(x, y, 1, 1);
      });
    });
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  });
}
