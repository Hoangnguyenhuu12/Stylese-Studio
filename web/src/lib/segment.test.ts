import { describe, expect, it } from "vitest";
import { cutPixels } from "./cutout";
import { segment } from "./segment";

type Color = [number, number, number];
type Paint = (x: number, y: number) => Color;
const W = 450, H = 600;
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const fade = (color: Color, by: number): Color => [color[0] * by, color[1] * by, color[2] * by];

const within = (x: number, y: number, left: number, top: number, right: number, bottom: number) => x >= left && x < right && y >= top && y < bottom;
const shirt = (x: number, y: number) => within(x, y, 150, 130, 300, 470) || (y >= 130 && y < 290 && Math.abs(x - 225) < 75 + (y - 130) * 0.55 && Math.abs(x - 225) > 20 + (y - 200) * 0.9);
const shoes = (x: number, y: number) => ((x - 150) / 55) ** 2 + ((y - 300) / 130) ** 2 < 1 || ((x - 300) / 55) ** 2 + ((y - 310) / 130) ** 2 < 1;

const corners = (x: number, y: number) => 1.05 - 0.55 * (((x - 190) / W) ** 2 + ((y - 240) / H) ** 2) * 1.6;
/** Even in the middle, then falling off: not the smooth curve the code assumes. */
const pool = (x: number, y: number) => 1.05 - 0.55 * Math.max(0, Math.hypot(x - 180, y - 210) - 110) / 380;
/** A photo with darker corners, a cast shadow and grain. */
function photo(ground: Paint, item: Paint, shape = shirt, light = corners, soft = false) {
  seed = 7;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let near = 0;
    if (!shape(x, y)) {
      // A sharp shadow close to the item, or a wide one that fades out on every side.
      if (soft) { for (let v = -24; v <= 24; v += 8) for (let u = -24; u <= 24; u += 8) if (shape(x - 10 + u, y - 12 + v)) near += 1 / 49; }
      else for (let step = 2; step <= 14; step += 3) if (shape(x - step, y - step)) near = Math.max(near, 1 - step / 16);
    }
    const grain = (random() - 0.5) * 14;
    data.set([...fade(shape(x, y) ? item(x, y) : ground(x, y), light(x, y) * (1 - 0.35 * near)).map((value) => value + grain), 255], (y * W + x) * 4);
  }
  return data;
}
/** Shared pixels over all pixels of either: 1 is a perfect cutout. */
function overlap(data: Uint8ClampedArray, shape = shirt) {
  let both = 0, either = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const got = data[(y * W + x) * 4 + 3] > 127, want = shape(x, y); if (got && want) both++; if (got || want) either++; }
  return both / either;
}

const sheet: Paint = (x, y) => { const fold = 14 * Math.sin(x / 31 + y / 47) + 9 * Math.sin(y / 19 - x / 60); return [214 + fold, 208 + fold, 200 + fold]; };
const wood: Paint = (x, y) => { const plank = Math.floor(x / 64), tone = 1 + 0.12 * Math.sin(plank * 2.4) + 0.05 * Math.sin(x / 2.5 + Math.sin(y / 70) * 3); return x % 64 < 2 ? [80, 52, 30] : fade([186, 140, 95], tone); };
const tiles: Paint = (x, y) => (x % 150 < 4 || y % 150 < 4 ? [150, 148, 142] : [206, 202, 194]);
const plain = (...color: Color): Paint => () => color;
const denim: Paint = (x, y) => fade([62, 84, 122], 1 + 0.12 * Math.sin(x * 1.3 + y * 1.3));

const photos: Record<string, [Paint, Paint, typeof shirt, typeof corners?, boolean?]> = {
  "navy on a creased sheet": [sheet, plain(43, 74, 127), shirt],
  "red on a wooden floor": [wood, plain(170, 35, 45), shirt],
  "white on a wooden floor": [wood, plain(238, 236, 230), shirt],
  "black on tiles": [tiles, plain(28, 28, 30), shirt],
  "denim on a wooden floor": [wood, denim, shirt],
  "stripes on a creased sheet": [sheet, (_, y) => (y % 40 < 20 ? [30, 45, 90] : [235, 232, 226]), shirt],
  "stripes on a wooden floor": [wood, (_, y) => (y % 40 < 20 ? [30, 45, 90] : [235, 232, 226]), shirt],
  "beige on a wooden floor": [wood, plain(226, 214, 190), shirt],
  "grey on a creased sheet": [sheet, plain(128, 128, 132), shirt],
  "navy on a wall with a soft shadow": [plain(217, 212, 203), plain(43, 74, 127), shirt, pool, true],
  "dark red on a creased sheet with a soft shadow": [sheet, plain(138, 31, 45), shirt, pool, true],
  "white on a wooden floor with a soft shadow": [wood, plain(240, 238, 232), shirt, corners, true],
  "black on a creased sheet in a pool of light": [sheet, plain(27, 27, 29), shirt, pool],
  "a pair of shoes on tiles": [tiles, plain(95, 58, 36), shoes],
};

/** A little of a soft shadow may stay on. */
const MATCH = 0.9;

describe("segment", () => {
  it.each(Object.entries(photos))("cuts out %s", (_, [ground, item, shape, light, soft]) => {
    const data = photo(ground, item, shape, light, soft);
    expect(segment(data, W, H)).toBe(true);
    expect(overlap(data, shape)).toBeGreaterThan(MATCH);
  });

  it("changes nothing when there is no item, or it cannot be told from the ground", () => {
    for (const [ground, item] of [[sheet, sheet], [wood, wood], [plain(240, 240, 238), plain(243, 243, 241)]]) {
      const data = photo(ground, item, item === ground ? () => false : shirt), before = data.slice();
      expect(segment(data, W, H)).toBe(false);
      expect(data.every((value, index) => value === before[index])).toBe(true);
    }
  });

  it("takes over when the ground is not plain", () => {
    expect(cutPixels(photo(...photos["red on a wooden floor"]), W, H).box).not.toBeNull();
  });
});
