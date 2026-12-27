// Blades of grass around the eye, on the grass patches of the soil and, thinner, on the ground of the vegetation.
//
// One tile of tufts, the size of a near block, is laid on every grassy block nearby, turned four ways. Each tuft has
// a rank: the first ones reach far, the rest only a few steps, and at its own distance each shrinks into the ground.
// So the grass thins out little by little, and beyond it the pattern of the ground goes on (rockPattern.ts). Blades
// start in the colour of the ground they stand on and are lit like it.

import * as THREE from "three";
import { COVER, type Environment, type Grid, SUB, blockHeight, cellHash } from "./blocks";
import { VIEW, seeded } from "./foliage";
import { topColour } from "./mesher";

/** Tufts on one tile, and how many of them, the first in rank, reach far. */
const TUFTS = 64, FAR_TUFTS = 14;
/** Distances at which the tufts of near and far rank have shrunk away, metres. */
export const NEAR_GRASS_M = 26, FAR_GRASS_M = 64;
/** The tiles are laid again when the eye has moved this far. */
const REFRESH_M = 5;

/** The grass of each environment: height and width of a blade in metres, how far it bends, its flowers. */
const LOOK: Record<Environment, { tall: number; wide: number; bend: number; blades: number; tip: [number, number, number]; flowers: number[] }> = {
  // Annual grass of the central valleys, going to straw at the tips, with a few yellow and white flowers.
  temperate: { tall: 0.62, wide: 0.075, bend: 0.5, blades: 5, tip: [1.35, 1.2, 0.72], flowers: [0xf0c93a, 0xf4f0e2] },
  // Short, stiff, dry grass in tight tufts.
  desert: { tall: 0.42, wide: 0.055, bend: 0.32, blades: 6, tip: [1.6, 1.15, 0.8], flowers: [] },
  // Long, lush grass that arches over, with small violet flowers.
  forest: { tall: 0.78, wide: 0.085, bend: 0.75, blades: 5, tip: [1.08, 1.2, 0.62], flowers: [0xa58ad0] },
};

/** Whether grass grows on a cell, and how thickly (0 to 1). */
export function grassAt(grid: Pick<Grid, "cover" | "grass" | "river" | "stain" | "environment">, i: number): number {
  if (grid.river?.[i] || (grid.stain?.[i] ?? -1) >= 0) return 0; // ground stained by alteration stays in view
  if (grid.grass?.[i]) return 1;
  return grid.cover[i] === COVER.vegetation ? (grid.environment === "desert" ? 0.3 : 0.6) : 0;
}

/** One tile of tufts, `size` metres wide, centred; the tufts in the order of their rank. */
export function tile(environment: Environment, size: number): THREE.BufferGeometry {
  const look = LOOK[environment], r = seeded(environment.length * 31);
  const positions: number[] = [], shades: number[] = [], tufts: number[] = [];
  const c = new THREE.Color();
  for (let t = 0; t < TUFTS; t++) {
    const cx = (r() - 0.5) * (size - 0.7), cz = (r() - 0.5) * (size - 0.7), scale = 0.65 + 0.6 * r(), tone = 0.86 + 0.28 * r();
    const put = (x: number, y: number, z: number, colour: number[], own = 0) => {
      positions.push(x, y, z);
      shades.push(colour[0]!, colour[1]!, colour[2]!, own); // own 1: a colour of its own; 0: times the ground's
      tufts.push(cx, cz, t / TUFTS);
    };
    for (let b = 0; b < look.blades; b++) {
      const a = (b / look.blades + 0.25 * r()) * 2 * Math.PI, h = look.tall * scale * (0.7 + 0.45 * r()), w = look.wide * (0.8 + 0.4 * r());
      const dx = Math.cos(a), dz = Math.sin(a), out = look.bend * h * (0.5 + 0.7 * r()), s = 0.06 + 0.05 * r();
      // Seen from above and from the side alike: the blade's width lies across the way it bends.
      const at = (along: number, y: number, side: number): [number, number, number] => [cx + dx * (s + out * along) - dz * side, y, cz + dz * (s + out * along) + dx * side];
      const foot = [0.42 * tone, 0.52 * tone, 0.36 * tone], half = [0.74 * tone, 0.88 * tone, 0.55 * tone], tip = look.tip.map((v) => v * tone);
      const [f1, f2, m1, m2, top] = [at(0, -0.05, -w / 2), at(0, -0.05, w / 2), at(0.32, h * 0.62, -w * 0.42), at(0.32, h * 0.62, w * 0.42), at(1, h, 0)];
      for (const [p, col] of [[f1, foot], [f2, foot], [m2, half], [f1, foot], [m2, half], [m1, half], [m1, half], [m2, half], [top, tip]] as const) put(...p!, col);
    }
    if (look.flowers.length && t % 6 === 1) {
      // A flower on a stalk: a small square looking up and a little to one side.
      c.setHex(look.flowers[(t / 6) % look.flowers.length | 0]!);
      const own = [c.r, c.g, c.b], stalk = [0.8, 0.85, 0.75], y = look.tall * scale * 1.05, q = 0.055;
      put(cx - 0.012, 0, cz, stalk), put(cx + 0.012, 0, cz, stalk), put(cx, y, cz, stalk);
      const corner = (u: number, v: number) => put(cx + u * q, y + v * q * 0.5, cz + v * q, own, 1);
      corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, -1), corner(1, 1), corner(-1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // Lit from above, as the ground is, so that the blades belong to it.
  g.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("shade", new THREE.Float32BufferAttribute(shades, 4));
  g.setAttribute("tuft", new THREE.Float32BufferAttribute(tufts, 3));
  return g;
}

function grassMaterial(time: { value: number }): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const cut = (FAR_TUFTS / TUFTS).toFixed(4);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uReach = VIEW.reach;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime, uReach;
        attribute vec4 shade;
        attribute vec3 tuft; // its foot on the tile, and its rank from 0 to 1
        attribute vec4 lawn; // colour of the ground, and how thickly the grass grows
        varying vec3 vShade;`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 foot = (instanceMatrix * vec4(tuft.x, 0.0, tuft.y, 1.0)).xyz;
        float rank = tuft.z;
        // The higher its rank, the sooner a tuft is gone; it shrinks over the last third of its way.
        float gone = uReach * (rank < ${cut} ? mix(${FAR_GRASS_M.toFixed(1)}, ${(FAR_GRASS_M * 0.55).toFixed(1)}, rank / ${cut}) : mix(${NEAR_GRASS_M.toFixed(1)}, ${(NEAR_GRASS_M * 0.6).toFixed(1)}, (rank - ${cut}) / (1.0 - ${cut})));
        // A thin lawn lacks tufts of near and far rank alike.
        float there = step(fract(rank * 7.31 + instanceMatrix[3].x * 0.137), lawn.a);
        float grown = there * (1.0 - smoothstep(0.66, 1.0, distance(cameraPosition, foot) / gone));
        vec3 transformed = vec3(tuft.x, 0.0, tuft.y) + (position - vec3(tuft.x, 0.0, tuft.y)) * grown;
        float phase = foot.x * 0.23 + foot.z * 0.17;
        float wave = sin(uTime * 1.9 + phase) * (0.6 + 0.4 * sin(uTime * 0.41 + phase * 0.2));
        transformed.xz += vec2(0.13, 0.08) * wave * transformed.y * transformed.y * grown;
        vShade = mix(shade.rgb * lawn.rgb, shade.rgb, shade.a);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vShade;")
      .replace("#include <normal_fragment_maps>", "normal = normalize(vNormal); // the same light on both sides of a blade");
  };
  material.customProgramCacheKey = () => "grass-1";
  return material;
}

export class Grass {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly near: THREE.InstancedMesh;
  private readonly far: THREE.InstancedMesh;
  private last: { x: number; y: number } | null = null;
  private readonly size: number;

  constructor(private readonly grid: Grid) {
    this.size = grid.cell / SUB;
    const full = tile(grid.environment, this.size), first = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "shade", "tuft"]) first.setAttribute(name, full.getAttribute(name));
    const ranks = full.getAttribute("tuft");
    let end = 0;
    while (end < ranks.count && ranks.getZ(end) < FAR_TUFTS / TUFTS - 1e-6) end += 1;
    first.setDrawRange(0, end);
    const material = grassMaterial(this.time);
    const mesh = (g: THREE.BufferGeometry, reach: number) => {
      const across = 2 * Math.ceil(this.reachOf(reach) / this.size) + 2, most = across * across;
      g.setAttribute("lawn", new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4));
      const m = new THREE.InstancedMesh(g, material, most);
      m.count = 0;
      m.frustumCulled = false; // the tiles move with the eye; the mesh's own bounds would not
      this.group.add(m);
      return m;
    };
    this.near = mesh(full, NEAR_GRASS_M);
    this.far = mesh(first, FAR_GRASS_M);
  }

  /** A tile belongs to a set when any of its tufts may show before the tiles are laid again. */
  private reachOf(metres: number): number {
    return metres + REFRESH_M + this.size * 0.71;
  }

  /** Tiles with all their tufts, and with the far ones only. */
  get counts(): { near: number; far: number } {
    return { near: this.near.count, far: this.far.count };
  }

  /** The ground has changed: a block was dug. */
  touch(): void {
    this.last = null;
  }

  /** Lays the tiles around the eye at x, y; cheap to call every frame. */
  update(x: number, y: number): void {
    if (this.last && Math.hypot(x - this.last.x, y - this.last.y) < REFRESH_M) return;
    this.last = { x, y };
    const { grid, size } = this, wide = grid.nx * SUB, deep = grid.ny * SUB;
    const outer = this.reachOf(FAR_GRASS_M * VIEW.reach.value), inner = this.reachOf(NEAR_GRASS_M * VIEW.reach.value);
    const m = new THREE.Matrix4();
    this.near.count = this.far.count = 0;
    for (let by = Math.max(0, Math.floor((y - outer) / size)); by <= Math.min(deep - 1, Math.floor((y + outer) / size)); by++) {
      for (let bx = Math.max(0, Math.floor((x - outer) / size)); bx <= Math.min(wide - 1, Math.floor((x + outer) / size)); bx++) {
        const ix = Math.floor(bx / SUB), iy = Math.floor(by / SUB), thick = grassAt(grid, ix + grid.nx * iy);
        if (!thick || grid.dug?.[bx + wide * by]) continue;
        const cx = (bx + 0.5) * size, cy = (by + 0.5) * size, d = Math.hypot(cx - x, cy - y);
        if (d > outer) continue;
        const mesh = d < inner ? this.near : this.far, k = mesh.count++;
        m.makeRotationY((Math.floor(4 * cellHash(bx, by, 51)) * Math.PI) / 2).setPosition(cx, blockHeight(grid, bx, by, SUB), -cy);
        mesh.setMatrixAt(k, m);
        // The ground's colours are plain numbers in the mesher too (see its Builder).
        const colour = topColour(grid, ix, iy), shade = 0.93 + 0.14 * cellHash(bx, by, SUB);
        (mesh.geometry.getAttribute("lawn") as THREE.InstancedBufferAttribute).setXYZW(k, (((colour >> 16) & 255) / 255) * shade, (((colour >> 8) & 255) / 255) * shade, ((colour & 255) / 255) * shade, thick);
      }
    }
    for (const mesh of [this.near, this.far]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.getAttribute("lawn").needsUpdate = true;
    }
  }

  /** The wind. */
  animate(dt: number): void {
    this.time.value += dt;
  }
}
