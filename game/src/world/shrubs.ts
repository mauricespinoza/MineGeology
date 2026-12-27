// The shrubs around the student: eight kinds, two or three to each environment (see treeplaces.ts), built of small
// clumps of leaves, stems, blades and flowers. Those nearby are drawn in full; the rest of the finely drawn ground
// carries a simpler dome of a few clumps, and the far chunks a plain stepped block that the mesher draws.

import * as THREE from "three";
import { type Grid, SUB, blockHeight, cellHash } from "./blocks";
import { type Part, type Vec3, crown, foliage, limb, merge, seeded } from "./foliage";
import { CHUNK } from "./mesher";
import { SHRUBS, SHRUB_LOOK, type Shrub, type ShrubKind, shrubAt } from "./treeplaces";

/** Shrubs are drawn in full within this distance of the student. */
export const NEAR_SHRUBS_M = 120;
/** The two sets are drawn up again when the student has moved this far. */
const REFRESH_M = 20;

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

/** A shrub drawn in full, in units of its width, and as tall as SHRUB_LOOK says. */
export function shrubGeometry(kind: ShrubKind): THREE.BufferGeometry {
  const g = shape(kind);
  g.computeBoundingBox();
  return g.scale(1, SHRUB_LOOK[kind].tall / g.boundingBox!.max.y, 1);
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

/** A shrub from farther away: a few clumps over a heart, in units of its width and height; coloured by its kind. */
function dome(): THREE.BufferGeometry {
  return merge(crown(seeded(7), { centre: [0, 0.45, 0], radii: [0.46, 0.5, 0.46], clumps: 5, size: [0.42, 0.56], colours: [0xffffff], from: -0.3, heart: 0.6 }));
}

interface Spot extends Shrub {
  ix: number;
  iy: number;
}

export class Shrubs {
  readonly group = new THREE.Group();
  /** Shrubs of each chunk, by the chunk's key in World. */
  private readonly byChunk = new Map<string, Spot[]>();
  private readonly near = new Map<ShrubKind, THREE.InstancedMesh>();
  private readonly middle: THREE.InstancedMesh;
  private readonly leaves = foliage(0.15, 0.05, 0.09);
  private last: { x: number; y: number } | null = null;
  private stale = true;

  constructor(private readonly grid: Grid) {
    const totals = new Map<ShrubKind, number>();
    for (let iy = 0; iy < grid.ny; iy++) {
      for (let ix = 0; ix < grid.nx; ix++) {
        const shrub = shrubAt(grid, ix, iy);
        if (!shrub) continue;
        const key = `${Math.floor(ix / CHUNK) * CHUNK},${Math.floor(iy / CHUNK) * CHUNK}`;
        if (!this.byChunk.has(key)) this.byChunk.set(key, []);
        this.byChunk.get(key)!.push({ ...shrub, ix, iy });
        totals.set(shrub.kind, (totals.get(shrub.kind) ?? 0) + 1);
      }
    }
    const mesh = (geometry: THREE.BufferGeometry, count: number) => {
      const m = new THREE.InstancedMesh(geometry, this.leaves.material, Math.max(count, 1));
      m.setColorAt(0, new THREE.Color(1, 1, 1)); // so that the first frame already compiles with colours
      m.count = 0;
      m.frustumCulled = false; // the instances move with the student; the mesh's own bounds would not
      this.group.add(m);
      return m;
    };
    for (const [kind] of SHRUBS[grid.environment]) if (totals.has(kind)) this.near.set(kind, mesh(shrubGeometry(kind), totals.get(kind)!));
    this.middle = mesh(dome(), [...totals.values()].reduce((a, b) => a + b, 0));
  }

  /** How many shrubs are drawn in full, and simply. */
  get counts(): { near: number; middle: number } {
    return { near: [...this.near.values()].reduce((n, m) => n + m.count, 0), middle: this.middle.count };
  }

  /** The finely drawn chunks, or the ground in them, have changed. */
  touch(): void {
    this.stale = true;
  }

  /** Draws the shrubs of the finely drawn chunks around x, y; cheap to call every frame. */
  update(x: number, y: number, isFine: (chunk: string) => boolean): void {
    if (!this.stale && this.last && Math.hypot(x - this.last.x, y - this.last.y) < REFRESH_M) return;
    this.stale = false;
    this.last = { x, y };
    for (const mesh of this.near.values()) mesh.count = 0;
    this.middle.count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), colour = new THREE.Color();
    for (const [key, spots] of this.byChunk) {
      if (!isFine(key)) continue;
      for (const s of spots) {
        const h = (salt: number) => cellHash(s.ix, s.iy, salt);
        const close = (s.x - x) ** 2 + (s.y - y) ** 2 < NEAR_SHRUBS_M * NEAR_SHRUBS_M;
        const mesh = close ? this.near.get(s.kind)! : this.middle;
        const look = SHRUB_LOOK[s.kind], shade = 0.86 + 0.26 * h(17), warm = 0.95 + 0.1 * h(18);
        const ground = blockHeight(this.grid, s.ix * SUB, s.iy * SUB, SUB); // it sinks with a block that is dug
        m.compose(new THREE.Vector3(s.x, ground, -s.y), q.setFromAxisAngle(up, 2 * Math.PI * h(19)), new THREE.Vector3(s.width, close ? s.height / look.tall : s.height, s.width));
        if (close) colour.setRGB(1, 1, 1);
        else colour.setHex(look.colour);
        mesh.setMatrixAt(mesh.count, m);
        mesh.setColorAt(mesh.count, colour.setRGB(colour.r * shade * warm, colour.g * shade, colour.b * shade * (2 - warm)));
        mesh.count += 1;
      }
    }
    for (const mesh of [...this.near.values(), this.middle]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** The wind. */
  animate(dt: number): void {
    this.leaves.time.value += dt;
  }

  /** Plain clumps from now on, on a device too slow for the leaves. */
  leavesOff(): void {
    this.leaves.leavesOff();
  }
}
