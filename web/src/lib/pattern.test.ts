import { describe, expect, it } from "vitest";
import { cutPixels } from "./cutout";
import { looksPatterned } from "./pattern";

type Color = [number, number, number];
type Paint = (x: number, y: number) => Color;
const W = 600, H = 700;
const NAVY: Color = [30, 40, 90], WHITE: Color = [245, 245, 245], RED: Color = [190, 40, 50];

/** A shirt-sized rectangle on a plain wall, with a little noise like a real photo. */
function photo(shirt: Paint, wall: Color = [215, 205, 180]) {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const shift = random() * 6, color = x >= 100 && x < 500 && y >= 100 && y < 600 ? shirt(x, y) : wall;
    data.set([...color.map((value) => value + shift), 255], (y * W + x) * 4);
  }
  return data;
}
const guess = (shirt: Paint, wall?: Color) => cutPixels(photo(shirt, wall), W, H);
const inside = (x: number, y: number, left: number, top: number, side: number) => x >= left && x < left + side && y >= top && y < top + side;

describe("patterns in a photo", () => {
  it.each<[string, Paint]>([
    ["stripes", (_, y) => (y % 50 < 20 ? WHITE : NAVY)],
    ["checks", (x, y) => ((x % 40 < 20) !== (y % 40 < 20) ? WHITE : RED)],
    ["dots", (x, y) => (Math.hypot((x % 40) - 20, (y % 40) - 20) < 10 ? WHITE : NAVY)],
  ])("sees %s", (_, shirt) => expect(guess(shirt)).toMatchObject({ patterned: true, box: { width: 400, height: 500 } }));

  it.each<[string, Paint]>([
    ["a plain shirt", () => NAVY],
    ["soft folds", (x) => NAVY.map((value) => value + 18 * Math.sin(x / 25)) as Color],
    ["a printed picture", (x, y) => (inside(x, y, 220, 220, 160) && (x + y) % 30 < 15 ? WHITE : NAVY)],
    ["two halves", (x) => (x < 300 ? NAVY : WHITE)],
  ])("does not take %s for a pattern", (_, shirt) => expect(guess(shirt).patterned).toBe(false));

  it("uses the middle of the photo when the cutout lost the fabric", () => {
    const { box, patterned } = guess((_, y) => (y % 40 < 6 ? RED : WHITE), WHITE);
    expect(box).not.toBeNull();
    expect(patterned).toBe(true);
  });

  it("has no opinion on a tiny picture", () => expect(looksPatterned(new Uint8ClampedArray(8 * 8 * 4).fill(200), 8, 8, null)).toBe(false));
});
