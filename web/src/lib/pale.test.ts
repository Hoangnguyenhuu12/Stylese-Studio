import { describe, expect, it } from "vitest";
import { cutOut, cutPixels } from "./cutout";
import { isTorn, paleGround } from "./pale";

type Color = [number, number, number];
const W = 400, H = 500, WALL: Color = [234, 234, 234];

/** `paint` gives the item's color, or null for the wall. */
function photo(paint: (x: number, y: number) => Color | null) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...(paint(x, y) ?? WALL), 255], (y * W + x) * 4);
  return data;
}
const inShirt = (x: number, y: number) => x >= 80 && x < 320 && y >= 60 && y < 440;
const near = (x: number, y: number, side: number) => x < 80 + side || x >= 320 - side || y < 60 + side || y >= 440 - side;
/** White cloth: a little lighter than the wall, uneven, with a shaded outline that is open for a few pixels, and a dark hem. */
const cloth = (x: number, y: number): Color => { const light = 244 + 3 * Math.sin(x / 9) + 3 * Math.sin(y / 7); return [light, light, light + 3]; };
const whiteShirt = (x: number, y: number) => (!inShirt(x, y) ? null : y >= 400 ? [40, 50, 80] as Color : near(x, y, 4) && !(y > 200 && y < 203) ? [190, 195, 215] as Color : cloth(x, y));
const visible = (data: Uint8ClampedArray, x: number, y: number) => data[(y * W + x) * 4 + 3] > 40;
const kept = (data: Uint8ClampedArray) => { let count = 0; for (let y = 60; y < 440; y++) for (let x = 80; x < 320; x++) if (visible(data, x, y)) count++; return count / (240 * 380); };

describe("a white item on a light wall", () => {
  it("is torn by the color cutout and whole afterwards", () => {
    const before = photo(whiteShirt), after = photo(whiteShirt);
    cutOut(before, W, H);
    expect(kept(before)).toBeLessThan(0.2);
    expect(cutPixels(after, W, H).box).toEqual({ left: 80, top: 60, width: 240, height: 380 });
    expect(kept(after)).toBeGreaterThan(0.98);
    expect(visible(after, 40, 250)).toBe(false);
  });

  it("keeps the cloth around a printed picture", () => {
    const data = photo((x, y) => (x >= 160 && x < 240 && y >= 160 && y < 240 ? [180, 30, 40] : whiteShirt(x, y)));
    cutPixels(data, W, H);
    expect(kept(data)).toBeGreaterThan(0.98);
  });

  it("still sees the wall through a bag strap", () => {
    const data = photo((x, y) => {
      if (y >= 260 && inShirt(x, y)) return near(x, y, 4) ? [150, 140, 130] : cloth(x, y);
      const off = Math.hypot(x - 200, y - 260);
      return y < 260 && off < 110 && off > 96 ? [150, 140, 130] : null;
    });
    cutPixels(data, W, H);
    expect(visible(data, 200, 210)).toBe(false);
    expect(visible(data, 200, 350)).toBe(true);
  });
});

it("leaves a good cutout exactly as it was", () => {
  const paint = (x: number, y: number) => (inShirt(x, y) ? [30, 40, 90] as Color : null);
  const first = photo(paint), second = photo(paint);
  cutOut(first, W, H);
  expect(isTorn(first, W, H, paleGround(photo(paint), W, H)!)).toBe(false);
  cutPixels(second, W, H);
  expect(second).toEqual(first);
});

it("does not try on a noisy or busy ground", () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const noisy = photo((x, y) => (inShirt(x, y) ? cloth(x, y) : [220 + random() * 40, 220 + random() * 40, 220 + random() * 40]));
  const boards = photo((x, y) => (inShirt(x, y) ? cloth(x, y) : (y >> 5) % 2 ? [120, 80, 50] : [180, 140, 100]));
  expect([paleGround(noisy, W, H), paleGround(boards, W, H)]).toEqual([null, null]);
});
