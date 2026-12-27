// What trees (trees.ts) and shrubs (shrubs.ts) are built of: boxes of wood and clumps of leaves merged into one
// geometry, and the material that draws leaves on the clumps and sways them in the wind.
//
// The leaves are not a texture: the shader works them out from the position on the face, so they stay sharp at any
// distance and zoom. Each clump shows small square leaves of many tones, dark gaps between them and a ragged edge.

import * as THREE from "three";

export type Vec3 = [number, number, number];

export interface Part {
  /** Size and centre, in units of the plant (x, z across; y up from the foot). */
  size: Vec3;
  at: Vec3;
  colour: number;
  /** Turn of the box about the vertical, and tilt about x, in radians. */
  turn?: number;
  tilt?: number;
  /** Orientation of a limb; replaces turn and tilt. */
  along?: THREE.Quaternion;
  /** A clump of leaves (drawn with leaves and a ragged edge) rather than wood, a blade or a flower. */
  leaves?: boolean;
  /** Centre of the crown a clump belongs to: its faces are lit partly as the round crown they make up. */
  crown?: Vec3;
  /** Without its top and bottom faces, where they are never seen. */
  open?: boolean;
  /** Multiplies the colour: deep in the crown darker, at its top lighter. */
  shade?: number;
}

/** Deterministic pseudo-random numbers in [0, 1), so that every plant is the same on every visit. */
export function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Merges the parts into one geometry with shaded vertex colours. */
export function merge(parts: Part[]): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], colours: number[] = [], leaves: number[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3();
  const out = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  for (const p of parts) {
    const box = new THREE.BoxGeometry(...p.size).toNonIndexed();
    if (p.along) q.copy(p.along);
    else q.setFromEuler(e.set(p.tilt ?? 0, p.turn ?? 0, 0));
    m.compose(new THREE.Vector3(...p.at), q, one);
    const pos = box.getAttribute("position"), nor = box.getAttribute("normal"), uv = box.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) {
      if (p.open && Math.abs(nor.getY(i)) > 0.5) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      n.fromBufferAttribute(nor, i);
      // Width and height of this face, for the leaves drawn on it.
      const [w, h] = Math.abs(n.x) > 0.5 ? [p.size[2], p.size[1]] : Math.abs(n.y) > 0.5 ? [p.size[0], p.size[2]] : [p.size[0], p.size[1]];
      if (p.leaves) leaves.push(uv.getX(i) * w, uv.getY(i) * h, w, h);
      else leaves.push(0, 0, 0, 0);
      n.applyQuaternion(q);
      const up = n.y;
      if (p.crown) n.lerp(out.set(v.x - p.crown[0], v.y - p.crown[1], v.z - p.crown[2]).normalize(), 0.5).normalize();
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      // Darker below, lighter on top: a cheap ambient occlusion, softer on the many small clumps of a crown.
      const local = pos.getY(i) / p.size[1] + 0.5; // 0 at the bottom of the box, 1 at its top
      const f = (p.crown ? 0.86 + 0.18 * local : 0.72 + 0.34 * local) + (up > 0.5 ? 0.08 : 0);
      c.setHex(p.colour).multiplyScalar(f * (p.shade ?? 1));
      colours.push(c.r, c.g, c.b);
    }
    box.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  g.setAttribute("leaf", new THREE.Float32BufferAttribute(leaves, 4));
  return g;
}

/** A straight piece of wood, or a blade, from a to b. */
export function limb(a: Vec3, b: Vec3, thick: number, colour: number, wide = thick): Part {
  const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), length = d.length();
  const at = from.addScaledVector(d, 0.5);
  return { size: [wide, length, thick], at: [at.x, at.y, at.z], colour, along: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()) };
}

export interface CrownShape {
  centre: Vec3;
  /** Half-axes of the ellipsoid the clumps sit on. */
  radii: Vec3;
  clumps: number;
  /** Width of the smallest and the largest clump, and their height over their width. */
  size: [number, number];
  flat?: number;
  colours: number[];
  /** Lowest clump, from -1 (the bottom of the ellipsoid) to 1. */
  from?: number;
  /** Size of the dark heart that fills the crown, as a part of the ellipsoid; 0 for an open crown. */
  heart?: number;
}

/** A rounded crown: clumps of leaves of several sizes and tones over an ellipsoid, around a dark heart. */
export function crown(r: () => number, s: CrownShape): Part[] {
  const parts: Part[] = [];
  const { centre: [cx, cy, cz], radii: [rx, ry, rz], colours } = s, from = s.from ?? -0.6, heart = s.heart ?? 0.62;
  if (heart > 0) parts.push({ size: [rx * 2 * heart, ry * 2 * heart, rz * 2 * heart], at: [cx, cy, cz], colour: colours[0]!, shade: 0.6, leaves: true, crown: s.centre });
  for (let i = 0; i < s.clumps; i++) {
    const y = from + (0.96 - from) * ((i + 0.5) / s.clumps); // evenly over the ellipsoid, in a spiral
    const ring = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.5 * r(), reach = 0.7 + 0.2 * r();
    const w = s.size[0] + (s.size[1] - s.size[0]) * r(), h = w * (s.flat ?? 0.8) * (0.85 + 0.3 * r());
    parts.push({
      size: [w, h, w * (0.8 + 0.4 * r())],
      at: [cx + rx * reach * ring * Math.cos(a), cy + ry * reach * y, cz + rz * reach * ring * Math.sin(a)],
      colour: colours[Math.floor(r() * colours.length)]!,
      turn: r() * Math.PI,
      tilt: (r() - 0.5) * 0.5,
      shade: 0.84 + 0.22 * ((y - from) / (1 - from)) + 0.1 * (r() - 0.5),
      leaves: true,
      crown: s.centre,
    });
  }
  return parts;
}

/** What the plants need to know of the view, shared by all their materials. */
export const VIEW = {
  /** Height of the picture in device pixels. */
  pixels: { value: 900 },
  /** Shrinks the distances at which plants are drawn as models and grass blades grow, on a slow device. */
  reach: { value: 1 },
};

/**
 * Leaves, for any shader. `leafLevel` says how large to draw them: 0 as they are, 1 twice as wide and so on, so that
 * a leaf always covers about two pixels, as far as the clump has room for a few; between two levels they blend. So a
 * crown keeps the same leafy look at every distance instead of turning plain.
 */
export const LEAVES_VERTEX = `
float leafLevel(vec2 face, float leavesAcross) {
  float room = min(face.x, face.y);
  return room > 0.0 ? clamp(min(log2(2.2 * leavesAcross), log2(room / 4.0)), 0.0, 3.0) : 0.0;
}`;
export const LEAVES_FRAGMENT = `
float leafHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// x: below zero in the gaps along the ragged edge; y: tone; z: how yellow.
vec3 leafAt(vec2 p, vec2 face) {
  vec2 one = floor(p), seed = floor(face * 7.0);
  float a = leafHash(one + seed), b = leafHash(floor(p / 3.0) + seed + 5.3);
  vec2 edge = min(p, face - p);
  float rim = min(edge.x, edge.y);
  float cut = rim < 1.0 ? 0.5 : rim < 2.0 ? 0.16 : 0.0;
  return vec3(a - cut, (a < 0.2 ? 0.58 : 0.82 + 0.42 * a) * (0.88 + 0.24 * b), step(0.86, a));
}
// Colour of the leaf at p on a face, both counted in leaves; alpha 0 where there is a gap.
vec4 leafColour(vec2 p, vec2 face, float level) {
  float s = exp2(-floor(level));
  vec3 l = mix(leafAt(p * s, face * s), leafAt(p * s * 0.5, face * s * 0.5), fract(level));
  vec2 spread = fwidth(p) * s;
  float fade = 1.0 - smoothstep(0.7, 1.8, max(spread.x, spread.y)); // edge-on, leaves thinner than a pixel melt away
  return vec4(mix(vec3(1.0), l.y * mix(vec3(1.0), vec3(1.14, 1.1, 0.92), l.z), fade), l.x + 1.0 - fade < 0.0 ? 0.0 : 1.0);
}`;
/** The pattern in which a plant's model and its far picture replace one another, pixel by pixel. */
export const DITHER = `
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/** Share of a plant's reach (1 at the outer end) over which its model gives way to its picture. */
export const BLEND_FROM = 0.78;

export interface Foliage {
  material: THREE.MeshLambertMaterial;
  time: { value: number };
}

/**
 * A vertex-coloured material that draws leaves and sways a little in the wind: more toward the top of the plant,
 * out of step from one to the next. `still` is the height, as a part of the plant, below which nothing moves,
 * `leafM` the side of one leaf in metres (the world is drawn large against the student, and so are its leaves) and
 * `reach` the distance in metres at which the plant has given way to its picture (see pictures.ts).
 */
export function foliage(still: number, sway: number, leafM: number, reach: number): Foliage {
  const time = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uPixels = VIEW.pixels;
    shader.uniforms.uReach = VIEW.reach;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime, uPixels, uReach;
        attribute vec4 leaf;
        varying vec2 vLeaf;
        flat varying vec2 vFace;
        flat varying vec2 vPlant; // level of the leaves, and how far the model has given way to its picture
        ${LEAVES_VERTEX}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float perMetre = length(instanceMatrix[1].xyz) / ${leafM.toFixed(3)};
          vLeaf = leaf.xy * perMetre;
          vFace = leaf.zw * perMetre;
          float away = distance(cameraPosition, instanceMatrix[3].xyz);
          float pixelsPerMetre = projectionMatrix[1][1] * uPixels * 0.5 / max(away, 1.0);
          vPlant = vec2(leafLevel(vFace, 1.0 / (pixelsPerMetre * ${leafM.toFixed(3)})), smoothstep(${BLEND_FROM}, 1.0, away / (uReach * ${reach.toFixed(1)})));
          float phase = instanceMatrix[3].x * 0.071 + instanceMatrix[3].z * 0.053;
          float bend = max(transformed.y - ${still.toFixed(3)}, 0.0);
          float gust = 0.6 + 0.4 * sin(uTime * 0.37 + phase * 0.3);
          transformed.x += bend * bend * ${sway.toFixed(4)} * gust * sin(uTime * 1.6 + phase);
          transformed.z += bend * bend * ${(sway * 0.71).toFixed(4)} * gust * sin(uTime * 1.25 + phase * 1.3);
          if (vPlant.y >= 1.0) transformed = vec3(0.0); // nothing to draw: only its picture is left
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vLeaf;
        flat varying vec2 vFace;
        flat varying vec2 vPlant;
        ${LEAVES_FRAGMENT}
        ${DITHER}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (dither(gl_FragCoord.xy) < vPlant.y) discard;
        vec4 leafy = leafColour(vLeaf, vFace, vPlant.x);
        if (vFace.x > 0.0) { // zero on wood
          if (leafy.a < 0.5) discard;
          diffuseColor.rgb *= leafy.rgb;
        }`,
      );
  };
  material.customProgramCacheKey = () => `foliage-2-${still}-${sway}-${leafM}-${reach}`;
  return { material, time };
}
