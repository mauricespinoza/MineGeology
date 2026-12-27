// Plants set out over the land: each a model near the eye and, far away, a picture of that same model (pictures.ts).
// Between the two the one gives way to the other pixel by pixel, on the graphics chip and by the plant's own
// distance, so nothing jumps as the student walks. Trees and shrubs share it.

import * as THREE from "three";
import { type Grid, SUB, blockHeight, heightAt } from "./blocks";
import { VIEW, foliage } from "./foliage";
import { CHUNK } from "./mesher";
import { Pictures } from "./pictures";

export interface Plant<Kind extends string> {
  /** Metres from the south-west corner. */
  x: number;
  y: number;
  kind: Kind;
  /** Metres to one unit of the model, across and up. */
  width: number;
  height: number;
  /** Turn about the vertical and lean, in radians. */
  turn: number;
  leanX: number;
  leanZ: number;
  /** Multiplies the vertex colours: a little variety from plant to plant. */
  tint: [number, number, number];
}

export interface PlantingOptions {
  /** Distance from the eye at which pictures have taken over, metres. */
  reach: number;
  /** See `foliage`. */
  still: number;
  sway: number;
  leafM: number;
}

/** The set of models is drawn up again when the student has moved this far. */
const REFRESH_M = 20;
/** The eye may stand this far from the student, in third person. */
const EYE_M = 20;

export class Planting<Kind extends string> {
  readonly group = new THREE.Group();
  private readonly models = new Map<Kind, THREE.InstancedMesh>();
  private readonly leaves;
  private readonly pictures: Pictures;
  /** Height of the ground under each plant. */
  private readonly ground: Float32Array;
  /** The plants of each chunk, by the chunk's key in World: their indices and their pictures. */
  private readonly byChunk = new Map<string, { indices: number[]; ground: THREE.InstancedBufferAttribute }>();
  private last: { x: number; y: number } | null = null;

  constructor(private readonly grid: Grid, readonly spots: Plant<Kind>[], shape: (kind: Kind) => THREE.BufferGeometry, private readonly options: PlantingOptions) {
    this.leaves = foliage(options.still, options.sway, options.leafM, options.reach);
    const kinds = [...new Set(spots.map((s) => s.kind))].sort();
    const shapes = kinds.map(shape), n = spots.length;
    const totals = kinds.map(() => 0), metres = kinds.map(() => 0), size = CHUNK * grid.cell;
    this.ground = new Float32Array(n);
    const chunks = new Map<string, number[]>();
    spots.forEach((s, i) => {
      const k = kinds.indexOf(s.kind);
      totals[k]! += 1;
      metres[k]! += s.height;
      const key = `${Math.floor(s.x / size) * CHUNK},${Math.floor(s.y / size) * CHUNK}`;
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key)!.push(i);
    });
    this.pictures = new Pictures(shapes, { reach: options.reach, leafM: options.leafM, metres: metres.map((m, k) => m / totals[k]!) });
    const card = new THREE.PlaneGeometry(2, 2), top = new THREE.Vector3(), e = new THREE.Euler();
    for (const [key, indices] of chunks) {
      // One mesh to a chunk, so that what lies behind the student is left out and the nearer woods hide the farther.
      const far = new THREE.InstancedBufferGeometry(), add = (name: string, per: number, of: (s: Plant<Kind>) => number[]) =>
        far.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(indices.flatMap((i) => of(spots[i]!))), per));
      far.index = card.index;
      for (const name of ["position", "normal", "uv"]) far.setAttribute(name, card.getAttribute(name));
      add("place", 4, (s) => [s.x, -s.y, s.width, s.height]);
      add("stance", 4, (s) => (top.set(0, 1, 0).applyEuler(e.set(s.leanX, s.turn, s.leanZ)), [top.x, top.z, s.turn, kinds.indexOf(s.kind)]));
      add("tint", 3, (s) => s.tint);
      const ground = new THREE.InstancedBufferAttribute(new Float32Array(indices.length), 1);
      far.setAttribute("ground", ground);
      far.instanceCount = indices.length;
      this.byChunk.set(key, { indices, ground });
      this.settle(key, false);
      const box = new THREE.Box3();
      for (const i of indices) box.expandByPoint(top.set(spots[i]!.x, this.ground[i]!, -spots[i]!.y));
      const cards = new THREE.Mesh(far, this.pictures.material);
      box.getCenter(cards.position);
      // Room for the crowns, and for the ground to move a step when it is drawn finely.
      far.boundingSphere = new THREE.Sphere(new THREE.Vector3(), box.getSize(top).length() / 2 + 40);
      cards.renderOrder = 1; // after the ground, which hides many of them
      this.group.add(cards);
    }
    kinds.forEach((kind, k) => {
      const mesh = new THREE.InstancedMesh(shapes[k], this.leaves.material, totals[k]!);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1)); // so that the first frame already compiles with colours
      mesh.count = 0;
      mesh.frustumCulled = false; // the instances move with the student; the mesh's own bounds would not
      this.models.set(kind, mesh);
      this.group.add(mesh);
    });
  }

  /** How many models are set out around the student. */
  get modelCount(): number {
    return [...this.models.values()].reduce((sum, m) => sum + m.count, 0);
  }

  /** Height of the ground under plant i. */
  groundAt(i: number): number {
    return this.ground[i]!;
  }

  /** Draws the pictures for the distance: once at the start, and again if the graphics chip loses them. */
  takePictures(renderer: THREE.WebGLRenderer): void {
    this.pictures.take(renderer);
  }

  /** Sets the plants of a chunk on its ground, which stands a little differently in fine and in coarse blocks. */
  settle(chunk: string, fine: boolean): void {
    const plants = this.byChunk.get(chunk);
    if (!plants) return;
    plants.indices.forEach((i, k) => {
      const { x, y } = this.spots[i]!, { cell } = this.grid;
      this.ground[i] = fine ? heightAt(this.grid, x, y) : blockHeight(this.grid, Math.floor(x / cell), Math.floor(y / cell), 1);
      plants.ground.setX(k, this.ground[i]!);
    });
    plants.ground.needsUpdate = true;
    this.last = null;
  }

  /** Sets out the models around the student at x, y; cheap to call every frame. */
  update(x: number, y: number): void {
    if (this.last && Math.hypot(x - this.last.x, y - this.last.y) < REFRESH_M) return;
    this.last = { x, y };
    for (const mesh of this.models.values()) mesh.count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), colour = new THREE.Color();
    const r = this.options.reach * VIEW.reach.value + REFRESH_M + EYE_M, half = (CHUNK * this.grid.cell) / 2;
    for (const [key, { indices }] of this.byChunk) {
      const [cx, cy] = key.split(",").map((v) => Number(v) * this.grid.cell + half) as [number, number];
      if (Math.abs(cx - x) > half + r || Math.abs(cy - y) > half + r) continue;
      for (const i of indices) {
        const s = this.spots[i]!;
        if ((s.x - x) ** 2 + (s.y - y) ** 2 > r * r) continue;
        const mesh = this.models.get(s.kind)!;
        m.compose(new THREE.Vector3(s.x, this.ground[i]!, -s.y), q.setFromEuler(e.set(s.leanX, s.turn, s.leanZ)), new THREE.Vector3(s.width, s.height, s.width));
        mesh.setMatrixAt(mesh.count, m);
        mesh.setColorAt(mesh.count, colour.setRGB(...s.tint));
        mesh.count += 1;
      }
    }
    for (const mesh of this.models.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** The wind. */
  animate(dt: number): void {
    this.leaves.time.value += dt;
  }
}
