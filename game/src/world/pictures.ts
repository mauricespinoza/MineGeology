// Pictures of plants for the distance. Each kind's own model is drawn once, from eight sides and three heights, into
// an atlas: one picture of its colours and one of the directions its faces look. Far away a plant is a single
// rectangle turned to the eye that shows the picture from the right side, lit by the same sun as the model. So it
// keeps the shape, the colours and the shading of the model for two triangles instead of several hundred.

import * as THREE from "three";
import { BLEND_FROM, DITHER, LEAVES_FRAGMENT, LEAVES_VERTEX, VIEW } from "./foliage";

/** Sides of a plant and heights of the eye (0°, 30° and 60°) it is drawn from. */
export const SIDES = 8, HEIGHTS = 3;
const HEIGHT_STEP = Math.PI / 6;
/** Colours are kept with this gamma, to spend the eight bits where the eye needs them. */
const GAMMA = "2.2";

/** Half the width and height of the picture, and the height of its middle, in the units of the model. */
export function frameOf(g: THREE.BufferGeometry): { across: number; up: number; middle: number } {
  g.computeBoundingBox();
  const middle = g.boundingBox!.max.y / 2, pos = g.getAttribute("position");
  let across = 0, up = 0;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)), y = Math.abs(pos.getY(i) - middle);
    across = Math.max(across, r);
    for (let h = 0; h < HEIGHTS; h++) up = Math.max(up, y * Math.cos(h * HEIGHT_STEP) + r * Math.sin(h * HEIGHT_STEP));
  }
  return { across: across * 1.04, up: up * 1.04, middle };
}

/** Turns the model so that the eye at this side and height looks along -z. */
function turned(side: number, height: number): THREE.Matrix4 {
  const a = (side / SIDES) * 2 * Math.PI, e = height * HEIGHT_STEP;
  return new THREE.Matrix4().set(
    Math.cos(a), 0, -Math.sin(a), 0,
    -Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e), 0,
    Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e), 0,
    0, 0, 0, 1,
  );
}

const BAKE_VERTEX = `
attribute vec4 leaf;
attribute vec3 color;
uniform float uPerMetre, uAcross;
varying vec2 vLeaf;
flat varying vec2 vFace;
flat varying float vLevel;
varying vec3 vColour, vModelNormal;
${LEAVES_VERTEX}
void main() {
  vLeaf = leaf.xy * uPerMetre;
  vFace = leaf.zw * uPerMetre;
  vLevel = leafLevel(vFace, uAcross);
  vColour = color;
  vModelNormal = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BAKE_FRAGMENT = `
uniform bool uNormals;
varying vec2 vLeaf;
flat varying vec2 vFace;
flat varying float vLevel;
varying vec3 vColour, vModelNormal;
${LEAVES_FRAGMENT}
void main() {
  vec3 c = vColour;
  vec4 l = leafColour(vLeaf, vFace, vLevel);
  if (vFace.x > 0.0) {
    if (l.a < 0.5) discard;
    c *= l.rgb;
  }
  gl_FragColor = vec4(uNormals ? normalize(vModelNormal) * 0.5 + 0.5 : pow(clamp(c, 0.0, 1.0), vec3(1.0 / ${GAMMA})), 1.0);
}`;

export interface PictureOptions {
  /** Distance in metres at which the pictures have taken over from the models. */
  reach: number;
  leafM: number;
  /** Usual height of each kind in metres, for the size of the leaves in its pictures. */
  metres: number[];
}

/** The atlas of some kinds of plant, and the material that shows them. */
export class Pictures {
  readonly material = new THREE.MeshLambertMaterial();
  private readonly frames: { across: number; up: number; middle: number }[];
  private readonly colours = { value: null as THREE.Texture | null };
  private readonly normals = { value: null as THREE.Texture | null };
  private readonly tile = { value: 128 };
  private targets: THREE.WebGLRenderTarget[] = [];

  constructor(private readonly models: THREE.BufferGeometry[], private readonly options: PictureOptions) {
    this.frames = models.map(frameOf);
    const rows = models.length * HEIGHTS;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uReach: VIEW.reach,
        uPixels: VIEW.pixels,
        uTile: this.tile,
        uColours: this.colours,
        uNormals: this.normals,
        uFrames: { value: this.frames.map((f) => new THREE.Vector3(f.across, f.up, f.middle)) },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uReach, fogFar, uPixels, uTile;
          uniform vec3 uFrames[${models.length}];
          attribute vec4 place; // x, z, width and height
          attribute vec4 stance; // where the top leans to (x, z), turn, kind
          attribute vec3 tint;
          attribute float ground;
          varying vec2 vAt;
          flat varying vec4 vCells; // two sides and two heights to choose from
          flat varying vec4 vMix; // how much of the second side and height, share given over to the picture, turn
          flat varying vec4 vTint; // and the level of detail of the picture`,
        )
        .replace(
          "#include <begin_vertex>",
          `vec3 foot = vec3(place.x, ground, place.y);
          float away = distance(cameraPosition, foot);
          float shown = away > fogFar ? 0.0 : smoothstep(${BLEND_FROM}, 1.0, away / (uReach * ${options.reach.toFixed(1)}));
          vec3 frame = uFrames[int(stance.w + 0.5)];
          vec3 top = vec3(stance.x, sqrt(max(1.0 - dot(stance.xy, stance.xy), 0.0)), stance.y);
          vec3 middle = foot + top * frame.z * place.w;
          vec3 eye = cameraPosition - middle;
          eye.y = max(eye.y, 0.0); // from below it looks as from its own height
          eye = normalize(eye);
          vec3 right = normalize(cross(top, eye));
          vec3 up = cross(eye, right);
          vec3 transformed = shown > 0.0 ? middle + right * position.x * place.z * frame.x + up * position.y * place.w * frame.y : foot;
          transformed -= modelMatrix[3].xyz; // all of this is in the coordinates of the world
          vAt = position.xy * 0.5 + 0.5;
          float side = fract((atan(eye.x, eye.z) - stance.z) / 6.2831853) * ${SIDES}.0;
          float height = min(asin(clamp(eye.y, 0.0, 1.0)) / ${HEIGHT_STEP.toFixed(5)}, ${HEIGHTS - 1}.0);
          float low = min(floor(height), ${HEIGHTS - 2}.0), row = floor(stance.w + 0.5) * ${HEIGHTS}.0;
          vCells = vec4(mod(floor(side), ${SIDES}.0), mod(floor(side) + 1.0, ${SIDES}.0), row + low, row + low + 1.0);
          vMix = vec4(smoothstep(0.25, 0.75, fract(side)), smoothstep(0.25, 0.75, height - low), shown, stance.z);
          float pixels = projectionMatrix[1][1] * uPixels * frame.y * place.w / max(away, 1.0); // height of the card on the screen
          vTint = vec4(tint, max(log2(uTile / pixels), 0.0));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D uColours, uNormals;
          varying vec2 vAt;
          flat varying vec4 vCells;
          flat varying vec4 vMix;
          flat varying vec4 vTint;
          ${DITHER}
vec3 facing;`,
        )
        .replace(
          "#include <color_fragment>",
          `if (dither(gl_FragCoord.xy) >= vMix.z) discard;
          // Between two sides or two heights, some pixels show the one and some the other.
          float pick = dither(gl_FragCoord.yx + 17.0), other = fract(pick * 7.0 + 0.5);
          vec2 cell = vec2(pick < vMix.x ? vCells.y : vCells.x, other < vMix.y ? vCells.w : vCells.z);
          vec2 atlas = vec2(${SIDES}.0, ${rows}.0), at = (cell + vAt) / atlas;
          // Empty texels are zero, so in the smaller copies both pictures come already weighed by their cover.
          vec4 pictured = textureLod(uColours, at, vTint.w);
          if (pictured.a < 0.42) discard;
          facing = textureLod(uNormals, at, vTint.w).rgb * 2.0 - pictured.a;
          diffuseColor.rgb = pow(pictured.rgb / pictured.a, vec3(${GAMMA})) * vTint.rgb;`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `float turnS = sin(vMix.w), turnC = cos(vMix.w);
          facing = vec3(turnC * facing.x + turnS * facing.z, facing.y, turnC * facing.z - turnS * facing.x);
          normal = normalize((viewMatrix * vec4(facing, 0.0)).xyz + vec3(0.0, 0.0, 1e-4));`,
        );
    };
    this.material.customProgramCacheKey = () => `pictures-4-${models.length}-${options.reach}`;
  }

  /** Draws the atlas; again after the graphics chip has lost it. */
  take(renderer: THREE.WebGLRenderer): void {
    const rows = this.models.length * HEIGHTS;
    // Fine enough for the size a plant has where its picture takes over.
    const tile = (this.tile.value = VIEW.pixels.value > 900 ? 192 : 128);
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, SIDES, rows, 0, -2, 2);
    const uniforms = { uNormals: { value: false } };
    const materials = this.models.map((model, k) => {
      const metres = this.options.metres[k]!, { across, up, middle } = this.frames[k]!;
      const perMetre = metres / this.options.leafM;
      const material = new THREE.ShaderMaterial({
        vertexShader: BAKE_VERTEX,
        fragmentShader: BAKE_FRAGMENT,
        uniforms: { ...uniforms, uPerMetre: { value: perMetre }, uAcross: { value: (2 * up * perMetre) / tile } },
      });
      for (let height = 0; height < HEIGHTS; height++) {
        for (let side = 0; side < SIDES; side++) {
          const mesh = new THREE.Mesh(model, material);
          mesh.matrixAutoUpdate = false;
          mesh.frustumCulled = false;
          mesh.matrix
            .makeTranslation(side + 0.5, k * HEIGHTS + height + 0.5, 0)
            .multiply(new THREE.Matrix4().makeScale(0.5 / across, 0.5 / up, 0.5 / Math.max(across, up)))
            .multiply(turned(side, height))
            .multiply(new THREE.Matrix4().makeTranslation(0, -middle, 0));
          scene.add(mesh);
        }
      }
      return material;
    });
    this.targets.forEach((t) => t.dispose());
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), before = renderer.getRenderTarget();
    this.targets = [false, true].map((normals) => {
      const target = new THREE.WebGLRenderTarget(SIDES * tile, rows * tile, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      uniforms.uNormals.value = normals;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      return target;
    });
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    materials.forEach((m) => m.dispose());
    this.colours.value = this.targets[0]!.texture;
    this.normals.value = this.targets[1]!.texture;
  }
}
