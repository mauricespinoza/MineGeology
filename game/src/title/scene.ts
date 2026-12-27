// The title in 3D: the student's own geologist close up, mining a wall of rock, over the voxel model of a real
// scenario. It draws on its own canvas with little work for a phone: a few merged meshes and one small shadow.

import * as THREE from "three";
import type { Avatar } from "../state/avatar";
import { type AvatarModel, buildAvatar } from "../world/avatar";
import { cellHash } from "../world/blocks";
import { type BlockKind, blockAtlas, blockGeometry, crackTextures } from "./blocks";
import { type Landscape, LANDSCAPE, landscapeGeometry } from "./landscape";
import { BLOWS, GONE_S, mining } from "./swing";

const HAZE = 0xf3d9b4;
/** The block being mined, by its lower corner. */
const TARGET: [number, number, number] = [1, 1, 0];

/** The rock of the wall: beds dipping east, as in the model behind, so each step east goes up the sequence. */
function bed(x: number, y: number, z: number): BlockKind {
  const level = Math.floor(y - 0.5 * x + 0.01) + 20;
  const beds: BlockKind[] = ["andesite", "conglomerate", "sandstone", "lava", "redbed", "limestone"];
  const kind = beds[((level % beds.length) + beds.length) % beds.length]!;
  return kind === "limestone" && cellHash(x, y + 9, z) < 0.6 ? "ammonite" : kind;
}

/** Height of the ground, in blocks, over each cell of the foreground; the cliff rises to the east and the north. */
function groundAt(x: number, z: number): number {
  if (x < 1) return 0;
  const row: Record<number, number[]> = { 2: [0, 0, 1, 2, 2, 3], 1: [0, 1, 2, 3, 3, 4], 0: [2, 3, 4, 4, 5, 5], [-1]: [3, 4, 5, 5, 6, 6], [-2]: [2, 4, 5, 6, 6, 7] };
  return row[z]?.[Math.min(x - 1, 5)] ?? (z > 2 ? 0 : 3);
}

export class TitleScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  private readonly figure: AvatarModel;
  private readonly block: THREE.Mesh;
  private readonly cracks: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly crackMaps = crackTextures(BLOWS);
  private readonly ore: THREE.Mesh;
  private readonly chips: { mesh: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private readonly clouds = new THREE.Group();
  private readonly condor = new THREE.Group();
  private readonly wings: THREE.Group[] = [];
  private readonly grip: THREE.Object3D;
  private time = 0;
  private blows = 0;
  private frame = 0;
  private last = 0;
  private slow = 0;
  private jolt = 0;
  /** 0 on the title, 1 on the choice of scenarios; `view` follows it smoothly. */
  private goal = 0;
  private view = 0;
  /**
   * With "reduce motion" set on the device the geologist still digs, a small movement in one place, but the camera
   * and the sky keep still: those are the movements that make people dizzy.
   */
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly canvas: HTMLCanvasElement, avatar: Avatar, land: Landscape | null) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog(HAZE, 14, 120);
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x9a7a55, 1.5));
    const sun = new THREE.DirectionalLight(0xffe2b0, 3.1);
    sun.position.set(-5, 8.5, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -5, right: 6, top: 6, bottom: -4, near: 1, far: 24 });
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    if (land) this.addLandscape(land);
    const material = new THREE.MeshLambertMaterial({ map: blockAtlas(), vertexColors: true });
    this.addGround(material);

    // The block being mined, its cracks, and the ore that comes out of it.
    const [tx, ty, tz] = TARGET, centre = new THREE.Vector3(tx + 0.5, ty + 0.5, tz + 0.5);
    const one = (kind: BlockKind) => blockGeometry(new Map([["0,0,0", kind]])).translate(-0.5, -0.5, -0.5);
    this.block = new THREE.Mesh(one("ore"), material);
    this.cracks = new THREE.Mesh(new THREE.BoxGeometry(1.004, 1.004, 1.004), new THREE.MeshBasicMaterial({ transparent: true, map: this.crackMaps[0]!, depthWrite: false }));
    this.ore = new THREE.Mesh(one("ore"), material);
    for (const m of [this.block, this.cracks, this.ore]) m.position.copy(centre);
    this.block.castShadow = this.block.receiveShadow = this.ore.castShadow = true;
    this.ore.visible = this.cracks.visible = false;
    this.scene.add(this.block, this.cracks, this.ore);

    this.figure = buildAvatar(avatar);
    this.figure.group.traverse((o) => o instanceof THREE.Mesh && (o.castShadow = o.receiveShadow = true));
    this.figure.group.position.set(0.1, 0, 0.16);
    this.figure.group.rotation.set(0, -2.42, 0);
    this.figure.legL.rotation.x = 0.3;
    this.figure.legR.rotation.x = -0.24;
    // The hammer larger than life, turned so that its pick meets the rock.
    this.grip = this.figure.armR.children.at(-1)!;
    this.grip.rotation.y = -Math.PI / 2;
    this.grip.scale.setScalar(1.55);
    this.scene.add(this.figure.group);

    this.addSky();
    this.resize();
    window.addEventListener("resize", this.onResize);
    // iPhones do not always tell of every return to the page in the same way.
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("pageshow", this.onVisible);
    window.addEventListener("focus", this.onVisible);
    this.pose();
    this.run();
  }

  private readonly onResize = () => this.resize();
  private readonly onVisible = () => (document.hidden ? this.stop() : this.run());

  private addLandscape(land: Landscape): void {
    const mesh = new THREE.Mesh(landscapeGeometry(land), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.scale.setScalar(0.42);
    mesh.position.set(-8, -7.6, -19);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
  }

  private addGround(material: THREE.Material): void {
    const blocks = new Map<string, BlockKind>();
    for (let x = -7; x < 9; x++) {
      for (let z = -2; z < 4; z++) {
        if (x < 0 && z < -1) continue; // the ledge ends here, over the valley
        const h = groundAt(x, z);
        for (let y = -4; y < h; y++) {
          const depth = h - 1 - y;
          blocks.set(`${x},${y},${z}`, depth === 0 && (h === 0 || h > 3) ? "grass" : depth === 0 && x < 1 ? "grass" : depth === 1 && h === 0 ? "soil" : bed(x, y, z));
        }
      }
    }
    const target = TARGET.join(",");
    blocks.delete(target);
    // Ore shows again behind the block, so the hole is worth digging.
    blocks.set("2,1,0", "ore");
    const mesh = new THREE.Mesh(blockGeometry(blocks), material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    // Tufts of grass and small flowers.
    const tuft = new THREE.BoxGeometry(1, 1, 1);
    const greens = [0x6f9a3c, 0x86b54a, 0x9cc95c].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    const petals = [0xf5d24a, 0xe8667a, 0xf4efe2].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    for (let k = 0; k < 46; k++) {
      const x = -4 + 5 * cellHash(k, 1, 61), z = -0.9 + 4.7 * cellHash(k, 2, 61);
      if (Math.hypot(x, z - 0.1) < 0.6) continue;
      const h = 0.1 + 0.2 * cellHash(k, 3, 61), m = new THREE.Mesh(tuft, greens[k % 3]);
      m.scale.set(0.045, h, 0.045);
      m.position.set(x, groundAt(Math.floor(x), Math.floor(z)) + h / 2, z);
      m.castShadow = true;
      this.scene.add(m);
      if (k % 5) continue;
      const p = new THREE.Mesh(tuft, petals[(k / 5) % 3]);
      p.scale.setScalar(0.09);
      p.position.set(x, m.position.y + h / 2 + 0.03, z);
      this.scene.add(p);
    }
  }

  private addSky(): void {
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (let k = 0; k < 9; k++) {
      const cloud = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const part = new THREE.Mesh(box, white);
        part.scale.set(8 + 9 * cellHash(k, i, 71), 1.6, 5);
        part.position.set((i - 1.5) * 5, (i % 2) * 1.6, i * 0.7);
        cloud.add(part);
      }
      cloud.position.set(-110 + 27 * k, 16 + 30 * cellHash(k, 9, 72), -120 - 20 * cellHash(k, 8, 72));
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
    // A condor, gliding.
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2624, fog: false }), pale = new THREE.MeshLambertMaterial({ color: 0xf1ede4, fog: false });
    const part = (parent: THREE.Object3D, m: THREE.Material, s: [number, number, number], p: [number, number, number]) => {
      const mesh = new THREE.Mesh(box, m);
      mesh.scale.set(...s);
      mesh.position.set(...p);
      parent.add(mesh);
    };
    part(this.condor, dark, [1.5, 0.34, 0.42], [0, 0, 0]);
    part(this.condor, dark, [0.5, 0.1, 0.5], [-0.95, 0, 0]);
    part(this.condor, pale, [0.18, 0.36, 0.44], [0.8, 0.02, 0]); // the ruff
    part(this.condor, new THREE.MeshLambertMaterial({ color: 0xb9776a, fog: false }), [0.36, 0.22, 0.22], [1.02, 0.04, 0]);
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      part(wing, dark, [0.85, 0.09, 1.5], [0, 0, side * 0.85]);
      part(wing, pale, [0.4, 0.1, 1.2], [-0.2, 0.03, side * 0.95]);
      part(wing, dark, [0.6, 0.07, 1.1], [-0.08, 0.02, side * 2.1]);
      this.wings.push(wing);
      this.condor.add(wing);
    }
    this.scene.add(this.condor);
  }

  /** Moves the camera to the framing of the choice of scenarios, or back. */
  setPicking(on: boolean): void {
    this.goal = on ? 1 : 0;
    if (this.calm) this.view = this.goal;
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pose();
  }

  /** The camera for this shape of screen: the figure under the logo when upright, beside it when wide. */
  private aim(): void {
    const upright = this.camera.aspect < 1, half = Math.tan((this.camera.fov * Math.PI) / 360);
    // The figure and the block fill this much of the view.
    const distance = upright ? Math.max(2.5 / (2 * half * this.camera.aspect), 4.6 / (2 * half)) : 3.1 / (2 * half);
    const centre = upright ? new THREE.Vector3(0.36, 1.62, 0.4) : new THREE.Vector3(0.1 - 0.43 * this.camera.aspect, 1.42, 0.4);
    const sway = this.calm ? 0 : Math.sin(this.time * 0.35) * 0.09, e = this.view * this.view * (3 - 2 * this.view);
    const angle = -0.2 + sway, d = distance * (1 + 0.5 * e);
    this.camera.position.set(centre.x + Math.sin(angle) * d, centre.y + 0.35 + 1.6 * e, centre.z + Math.cos(angle) * d);
    if (this.jolt > 0 && !this.calm) this.camera.position.y += Math.sin(this.jolt * 90) * this.jolt * 0.12;
    this.camera.lookAt(centre.x, centre.y + 0.9 * e, centre.z);
  }

  /** Puts everything where it is at `time`. */
  private pose(): void {
    const s = mining(this.time), f = this.figure;
    f.armR.rotation.x = 1.42 + 1.35 * s.raised;
    f.armR.rotation.z = 0.2 * s.raised;
    f.armL.rotation.x = 0.55 - 0.35 * s.raised;
    f.armL.rotation.z = -0.16;
    f.group.rotation.x = 0;
    f.group.position.y = 0.012 * Math.sin(this.time * 2.2);
    const standing = s.broken < 0, back = s.broken > GONE_S - 0.35 ? 1 - (GONE_S - s.broken) / 0.35 : 0;
    this.block.visible = standing || back > 0;
    this.block.scale.setScalar(standing ? 1 : Math.max(0.01, Math.min(back, 1)));
    this.cracks.visible = standing && s.blows > 0;
    if (this.cracks.visible) this.cracks.material.map = this.crackMaps[s.blows - 1]!;
    // The ore hops out, turns in the air, and goes to the geologist.
    const out = s.broken / (GONE_S - 0.5);
    this.ore.visible = !standing && out < 1;
    if (this.ore.visible) {
      const taken = Math.max(0, (out - 0.7) / 0.3);
      this.ore.scale.setScalar(0.36 * (1 - 0.8 * taken));
      this.ore.rotation.y = this.time * 2.4;
      this.ore.position.set(1.45 - 0.35 * Math.min(1, out * 3) - 0.9 * taken, 1.42 + 0.5 * Math.sin(Math.min(1, out * 3) * Math.PI) * 0.6 + 0.05 * Math.sin(this.time * 4), 0.62 + 0.5 * Math.min(1, out * 3));
    }
    const sky = this.calm ? 0 : this.time;
    this.clouds.position.x = ((sky * 0.5 + 27) % 54) - 27;
    const a = sky * 0.11 + 2.2;
    this.condor.position.set(-3 + 17 * Math.cos(a), 11.5 + 1.2 * Math.sin(a * 2), -30 + 8 * Math.sin(a));
    this.condor.rotation.set(0, -a - Math.PI / 2, 0);
    const flap = 0.16 + 0.1 * Math.sin(sky * 1.3) + (sky % 9 < 1.5 ? 0.3 * Math.sin(sky * 9) : 0);
    this.wings.forEach((w, i) => (w.rotation.x = i ? -flap : flap));
    this.aim();
  }

  /** Chips fly from the rock at each blow, many when the block breaks. */
  private chip(n: number, force: number): void {
    const colours = [0x858b8f, 0x747a7e, 0x27c48b, 0xf0b732];
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this.chipGeometry, (this.chipMaterials[i % 4] ??= new THREE.MeshLambertMaterial({ color: colours[i % 4] })));
      mesh.position.set(force > 1 ? 1.1 + 0.8 * Math.random() : 0.98, 1.25 + 0.6 * Math.random(), 0.3 + 0.75 * Math.random());
      mesh.scale.setScalar(0.5 + Math.random() * force);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.chips.push({ mesh, v: new THREE.Vector3(-1.8 * Math.random() - 0.3, 1.2 + 2.2 * Math.random(), 0.4 + 1.6 * Math.random()), life: 0 });
    }
  }
  private readonly chipGeometry = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  private readonly chipMaterials: THREE.Material[] = [];

  /** Moves the title on by `dt` seconds and draws it. */
  step(dt: number): void {
    this.time += dt;
    this.jolt = Math.max(0, this.jolt - dt);
    const goalStep = dt / 0.9;
    this.view += Math.max(-goalStep, Math.min(goalStep, this.goal - this.view));
    const { blows } = mining(this.time);
    if (blows > this.blows) {
      this.chip(blows === BLOWS ? 26 : 7, blows === BLOWS ? 1.5 : 0.7);
      this.jolt = blows === BLOWS ? 0.28 : 0.14;
    }
    this.blows = blows;
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i]!;
      c.life += dt;
      c.v.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.v, dt);
      if (c.mesh.position.y < 0.04 && c.mesh.position.z < 4) {
        c.mesh.position.y = 0.04;
        c.v.set(c.v.x * 0.4, Math.abs(c.v.y) * 0.3, c.v.z * 0.4);
      }
      c.mesh.rotation.x += dt * 7;
      if (c.life > 1.3) {
        this.scene.remove(c.mesh);
        this.chips.splice(i, 1);
      }
    }
    this.pose();
    this.renderer.render(this.scene, this.camera);
  }

  private run(): void {
    if (this.frame) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      // The first frame may be stamped before the scene was built: time never runs backwards.
      const dt = Math.min(Math.max((now - this.last) / 1000, 0), 0.1);
      this.last = now;
      this.step(dt);
      // A slow phone gets fewer pixels, and then no shadows, before it gets a jerky title.
      if (dt > 0.04) this.slow += dt;
      else this.slow = Math.max(0, this.slow - dt);
      if (this.slow > 1.5) this.lighten();
    };
    this.frame = requestAnimationFrame(tick);
  }

  private lighten(): void {
    this.slow = 0;
    if (this.renderer.getPixelRatio() > 1) this.renderer.setPixelRatio(1);
    else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      this.scene.traverse((o) => o instanceof THREE.Mesh && ((o.material as THREE.Material).needsUpdate = true));
    } else return;
    this.resize();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
