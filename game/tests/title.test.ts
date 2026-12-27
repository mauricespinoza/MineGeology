import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { THEME_BARS, THEME_STEPS, themeStep } from "../src/audio/theme";
import { LANDSCAPE, landscapeGeometry, readLandscape } from "../src/title/landscape";
import { BLOWS, GONE_S, ROUND_S, landing, mining } from "../src/title/swing";

describe("the mining on the title", () => {
  it("lands each blow with the hammer on the rock, cracks the block and breaks it with the last", () => {
    for (let k = 0; k < BLOWS; k++) {
      expect(mining(landing(k) - 0.01).blows).toBe(k);
      expect(mining(landing(k) + 0.001).blows).toBe(k + 1);
      expect(mining(landing(k)).raised).toBeLessThan(0.05);
    }
    expect(mining(landing(BLOWS - 1) - 0.01).broken).toBe(-1);
    expect(mining(landing(BLOWS - 1) + 0.5).broken).toBeCloseTo(0.5);
  });

  it("begins again with a whole block, which is back before the round ends", () => {
    expect(mining(ROUND_S + 0.1)).toEqual(mining(0.1));
    expect(mining(0.1)).toEqual({ raised: 0, blows: 0, broken: -1 });
    expect(mining(ROUND_S - 0.001).broken).toBeGreaterThan(GONE_S - 0.35);
  });
});

describe("the land behind the title", () => {
  it("is a small file that matches landscape.ts and meshes into finite triangles", () => {
    const packed = readFileSync(new URL("../src/title/landscape.bin", import.meta.url));
    expect(packed.length).toBeLessThan(20_000);
    const land = readLandscape(new Uint8Array(gunzipSync(packed)));
    expect(Math.max(...land.heights)).toBeLessThanOrEqual(LANDSCAPE.nz);
    const g = landscapeGeometry(land), box = g.boundingSphere!;
    expect(Number.isFinite(box.radius)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(80_000);
  });

  it("refuses a file of another size", () => {
    expect(() => readLandscape(new Uint8Array(10))).toThrow();
  });
});

describe("the tune of the title", () => {
  it("has full bars and repeats", () => {
    for (const [, melody] of THEME_BARS) expect(melody).toHaveLength(8);
    expect(themeStep(20)).toEqual(themeStep(20 + THEME_STEPS));
  });

  it("keeps the melody in G major", () => {
    for (const [, melody] of THEME_BARS) for (const m of melody) if (m) expect([7, 9, 11, 0, 2, 4, 6]).toContain(m % 12);
  });
});
