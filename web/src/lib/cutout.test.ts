import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { cutOut, isCutOut, visibleBox } from "./cutout";

type Color = [number, number, number];
type Paint = (x: number, y: number) => Color;
const W = 120, H = 90;

/** The original function, run unchanged from the kept source. */
const source = readFileSync(new URL("../../../third_party/every-outfit-you-own/index.html", import.meta.url), "utf8");
const start = source.indexOf("function cutOut(");
const original = runInNewContext(`${source.slice(start, source.indexOf("async function prep(", start))};cutOut`) as (image: { data: Uint8ClampedArray }, width: number, height: number) => boolean;

function photo(paint: Paint, noise = 0) {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const shift = random() * noise;
    data.set([...paint(x, y).map((value) => value + shift), 255], (y * W + x) * 4);
  }
  return data;
}
const inShirt = (x: number, y: number) => x >= 40 && x < 80 && y >= 20 && y < 70;
const alpha = (data: Uint8ClampedArray, x: number, y: number) => data[(y * W + x) * 4 + 3];
const shirtOn = (ground: Paint, shirt: Color = [30, 40, 90]): Paint => (x, y) => (inShirt(x, y) ? shirt : ground(x, y));
const wall: Paint = () => [225, 220, 210];

const cases: Record<string, Uint8ClampedArray> = {
  "plain ground": photo(shirtOn(wall)),
  "noisy ground": photo(shirtOn(wall), 16),
  "deep shadow": photo(shirtOn((x, y) => { const dark = Math.max(0, 40 - Math.hypot(x - 84, y - 60)); return [225 - dark, 220 - dark, 210 - dark]; }), 4),
  "soft shadow": photo(shirtOn((x, y) => { const dark = 0.5 * Math.max(0, 40 - Math.hypot(x - 84, y - 60)); return [225 - dark, 220 - dark, 210 - dark]; }), 4),
  "uneven light": photo(shirtOn((x) => [150 + x * 0.8, 148 + x * 0.8, 140 + x * 0.8]), 4),
  "slightly uneven light": photo(shirtOn((x) => [215 + x * 0.2, 212 + x * 0.2, 205 + x * 0.2]), 4),
  "checked blanket": photo(shirtOn((x, y) => ((x >> 3) + (y >> 3)) % 2 ? [200, 60, 60] : [240, 240, 240])),
  "white shirt on a white wall": photo(shirtOn(() => [245, 245, 245], [250, 250, 250]), 4),
  "item touching the edge": photo((x, y) => (x >= 50 && x < 70 && y > 30 ? [20, 20, 20] : [230, 230, 230])),
  "nothing but ground": photo(wall, 4),
};

describe("cutOut", () => {
  it.each(Object.entries(cases))("gives the same pixels as the original: %s", (_, data) => {
    const ours = data.slice(), theirs = data.slice();
    expect(cutOut(ours, W, H)).toBe(original({ data: theirs }, W, H));
    expect(ours).toEqual(theirs);
  });

  it("clears the ground and keeps the item", () => {
    for (const name of ["plain ground", "noisy ground", "soft shadow"]) {
      const data = cases[name].slice();
      expect(cutOut(data, W, H)).toBe(true);
      expect([alpha(data, 2, 2), alpha(data, 100, 45), alpha(data, 60, 45), alpha(data, 40, 45)]).toEqual([0, 0, 255, 130]);
      expect(visibleBox(data, W, H)).toEqual({ left: 40, top: 20, width: 40, height: 50 });
      expect(isCutOut(data)).toBe(true);
    }
  });

  it("keeps the darkest part of a deep shadow, like the original", () => {
    const data = cases["deep shadow"].slice();
    expect(cutOut(data, W, H)).toBe(true);
    expect([alpha(data, 84, 60), alpha(data, 115, 85)]).toEqual([255, 0]);
  });

  it("leaves the photo alone when it cannot tell the ground", () => {
    for (const name of ["checked blanket", "uneven light", "nothing but ground", "white shirt on a white wall"]) {
      const data = cases[name].slice();
      expect(cutOut(data, W, H)).toBe(false);
      expect(data).toEqual(cases[name]);
      expect(isCutOut(data)).toBe(false);
    }
  });

  it("finds no box in an empty picture", () => {
    expect(visibleBox(new Uint8ClampedArray(W * H * 4), W, H)).toBeNull();
  });
});
