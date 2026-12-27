// The MineGeology title: heavy block letters carved in cracked stone, standing out of the screen in perspective.
// Drawn on a canvas from a small font of its own, pixel by pixel, so it needs no picture and works offline.
// One letter carries the game's own mark: an O that is a geode, broken open to show its crystals.

/** Each letter on 8 rows of stone blocks; strokes are two blocks thick. */
const GLYPHS: Record<string, string[]> = {
  M: ["11000011", "11100111", "11111111", "11111111", "11011011", "11000011", "11000011", "11000011"],
  I: ["11", "11", "11", "11", "11", "11", "11", "11"],
  N: ["1100011", "1110011", "1111011", "1111111", "1101111", "1100111", "1100011", "1100011"],
  E: ["111111", "111111", "110000", "111110", "111110", "110000", "111111", "111111"],
  G: ["0111111", "1111111", "1100000", "1100111", "1100111", "1100011", "1111111", "0111110"],
  O: ["0111110", "1111111", "1100011", "1100011", "1100011", "1100011", "1111111", "0111110"],
  L: ["110000", "110000", "110000", "110000", "110000", "110000", "111111", "111111"],
  Y: ["110011", "110011", "110011", "111111", "011110", "001100", "001100", "001100"],
};
const ROWS = 8;
/** Texels to a block, and blocks between letters. */
const TEXELS = 4, GAP = 1;

function hash(x: number, y: number, salt: number): number {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(salt + 1, 974634777);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Brightness of the stone at a texel, 0 to 1: irregular cobbles with dark cracks between them. */
function stone(x: number, y: number): number {
  const size = 5.5, i = Math.floor(x / size), j = Math.floor(y / size);
  let d1 = 99, d2 = 99, id = 0;
  for (let b = -1; b <= 1; b++) {
    for (let a = -1; a <= 1; a++) {
      const cx = (i + a + 0.15 + 0.7 * hash(i + a, j + b, 1)) * size, cy = (j + b + 0.15 + 0.7 * hash(i + a, j + b, 2)) * size;
      const d = Math.hypot((x + 0.5 - cx) * 0.85, y + 0.5 - cy);
      if (d < d1) ((d2 = d1), (d1 = d), (id = hash(i + a, j + b, 3)));
      else if (d < d2) d2 = d;
    }
  }
  if (d2 - d1 < 0.7) return 0.4 + 0.08 * hash(x, y, 4);
  return 0.64 + 0.2 * id + 0.09 * hash(x, y, 5) + (d2 - d1 > 2.6 ? 0.05 : 0);
}

const CRYSTALS = ["#5b2a86", "#8443b8", "#a867dd", "#cf9cf5", "#f0dcff"];

/** The lines of the title as flat pixel art, one canvas pixel to a texel. `geode` gives the letter that carries it. */
function face(word: string, geode: number, salt: number): HTMLCanvasElement {
  const widths = [...word].map((ch) => GLYPHS[ch]![0]!.length);
  const canvas = document.createElement("canvas");
  canvas.width = (widths.reduce((a, b) => a + b, 0) + GAP * (word.length - 1)) * TEXELS;
  canvas.height = ROWS * TEXELS;
  const g = canvas.getContext("2d")!;
  let left = 0;
  [...word].forEach((ch, n) => {
    const glyph = GLYPHS[ch]!, w = widths[n]! * TEXELS;
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && glyph[Math.floor(y / TEXELS)]?.[Math.floor(x / TEXELS)] === "1";
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y)) {
          // The hollow of the geode, lined with crystals that grow inwards.
          if (n === geode && x >= TEXELS && x < w - TEXELS && y >= TEXELS && y < canvas.height - TEXELS) {
            const edge = Math.min(x - 2 * TEXELS, w - 1 - 2 * TEXELS - x, y - 2 * TEXELS, canvas.height - 1 - 2 * TEXELS - y);
            const shine = edge < 1 ? 1 : edge < 3 ? 2 + Math.floor(3 * hash(x, y, 8)) : hash(x, y, 9) < 0.3 ? 2 : hash(x, y, 9) < 0.6 ? 1 : 0;
            g.fillStyle = CRYSTALS[shine]!;
            g.fillRect(left + x, y, 1, 1);
          }
          continue;
        }
        let v = stone(left + x + salt, y + salt);
        // A lit edge above and to the left, a shaded one below and to the right, as on a carved block.
        if (!solid(x, y - 1)) v += 0.2;
        else if (!solid(x - 1, y)) v += 0.1;
        else if (!solid(x, y + 1) || !solid(x + 1, y)) v -= 0.14;
        v *= 1.06 - 0.12 * (y / canvas.height);
        const c = Math.max(0, Math.min(255, 255 * v));
        g.fillStyle = `rgb(${c},${c},${Math.min(255, c * 1.015)})`;
        g.fillRect(left + x, y, 1, 1);
      }
    }
    left += w + GAP * TEXELS;
  });
  return canvas;
}

/** A copy of a flat drawing in one colour, or multiplied by it. */
function tinted(source: HTMLCanvasElement, colour: string, multiply: boolean): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const g = out.getContext("2d")!;
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = multiply ? "multiply" : "source-in";
  g.fillStyle = colour;
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(source, 0, 0);
  return out;
}

/**
 * The title as a canvas. `stacked` sets "Mine" over "Geology", for an upright screen; otherwise it is one line.
 * Its size on the page comes from the style sheet.
 */
export function logoCanvas(stacked: boolean): HTMLCanvasElement {
  const lines = stacked ? [face("MINE", -1, 0), face("GEOLOGY", 2, 40)] : [face("MINEGEOLOGY", 6, 0)];
  const px = stacked ? 7 : 5; // canvas pixels to a texel
  const width = Math.max(...lines.map((l) => l.width)) * px;
  const depth = (stacked ? 6 : 5) * px, outline = Math.round(1.3 * px), pad = outline + 2;
  const canvas = document.createElement("canvas");
  canvas.width = width + 2 * pad;
  // The short word is drawn larger, so that both lines are nearly as wide.
  const scales = lines.map((l) => (stacked ? Math.min(1.22, (width * 0.86) / (l.width * px)) : 1));
  const heights = lines.map((l, i) => l.height * px * scales[i]!);
  const gap = depth + outline;
  canvas.height = heights.reduce((a, b) => a + b, 0) + gap * lines.length + 2 * pad;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  let y = pad;
  lines.forEach((line, i) => {
    const w = line.width * px * scales[i]!, h = heights[i]!, x = (canvas.width - w) / 2;
    const steps = depth, dark = tinted(line, "#17130f", false);
    // Layers from the back to the front: each one a little lower and narrower, towards a point under the title.
    const layer = (img: HTMLCanvasElement, t: number, grow: number) => {
      const s = 1 - 0.055 * t;
      const lw = w * s, lh = h * (1 - 0.05 * t);
      if (!grow) return g.drawImage(img, x + (w - lw) / 2, y + h - lh + depth * t, lw, lh);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 2 * Math.PI;
        g.drawImage(img, x + (w - lw) / 2 + Math.round(grow * Math.cos(a)), y + h - lh + depth * t + Math.round(grow * Math.sin(a)), lw, lh);
      }
    };
    for (const t of [1, 0.66, 0.33, 0]) layer(dark, t, outline);
    const near = tinted(line, "#77716c", true), far = tinted(line, "#4a4542", true);
    for (let k = steps; k > 0; k--) layer(k > steps * 0.45 ? far : near, k / steps, 0);
    layer(line, 0, 0);
    y += h + gap;
  });
  canvas.className = "logo";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "MineGeology");
  return canvas;
}
