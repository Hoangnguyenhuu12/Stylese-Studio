import { describe, expect, it } from "vitest";
import { findPins, isBoard, outfitColors, pictureMark, samePicture } from "./pins";

type Box = [x: number, y: number, width: number, height: number];
/** A board: colored, slightly noisy boxes on a flat page. */
function board(width: number, height: number, boxes: Box[], page = 255) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let at = 0; at < data.length; at += 4) data[at] = data[at + 1] = data[at + 2] = page;
  boxes.forEach(([left, top, across, tall], index) => {
    for (let y = Math.max(0, top); y < Math.min(height, top + tall); y++) for (let x = left; x < left + across; x++) {
      const at = (y * width + x) * 4;
      data[at] = 60 + index * 15 + ((x * y) % 7); data[at + 1] = 120; data[at + 2] = 90 + (y % 40);
    }
  });
  return data;
}
const boxes: Box[] = [[10, 10, 180, 240], [10, 262, 180, 300], [202, 10, 180, 300], [202, 322, 180, 200], [394, 10, 180, 200], [394, 222, 180, 260]];

describe("finding the pictures of a board", () => {
  for (const [name, page] of [["white", 255], ["dark", 18]] as const) it(`finds each picture on a ${name} page`, () => {
    const found = findPins(board(584, 640, boxes, page), 584, 640);
    expect(found).toHaveLength(6);
    expect(isBoard(found)).toBe(true);
    for (const [x, y, width, height] of boxes) {
      const match = found.find((pin) => Math.abs(pin.x - x) < 8 && Math.abs(pin.y - y) < 8)!;
      expect(Math.abs(match.width - width)).toBeLessThan(12);
      expect(Math.abs(match.height - height)).toBeLessThan(12);
      expect(match.cut).toBe(false);
    }
  });

  it("marks a picture that runs off the screenshot", () => {
    const found = findPins(board(584, 640, [...boxes.slice(0, 5), [394, 222, 180, 600]]), 584, 640);
    expect(found.filter((pin) => pin.cut)).toHaveLength(1);
  });

  it("leaves a single photo alone", () => {
    expect(isBoard(findPins(board(400, 500, [[0, 0, 400, 500]]), 400, 500))).toBe(false);
    expect(isBoard(findPins(board(400, 500, [[60, 60, 280, 380]]), 400, 500))).toBe(false);
    expect(isBoard(findPins(board(400, 500, []), 400, 500))).toBe(false);
  });

  it("does not take captions for pictures", () => {
    const spaced: Box[] = boxes.map(([x, y, width, height], index) => [x, index % 2 ? y + 30 : y, width, height]);
    const captions: Box[] = spaced.map(([x, y, width, height]) => [x, y + height + 9, width * 0.6, 12]);
    expect(findPins(board(584, 700, [...spaced, ...captions]), 584, 700)).toHaveLength(6);
  });
});

describe("guessing the clothes' colors", () => {
  it("reads the upper and the lower body", () => {
    const data = new Uint8ClampedArray(40 * 80 * 4).fill(255);
    for (let y = 16; y < 72; y++) for (let x = 10; x < 30; x++) data.set(y < 38 ? [200, 30, 40] : [20, 30, 90], (y * 40 + x) * 4);
    expect(outfitColors(data, 40, 80)).toEqual({ upper: "#c81e28", lower: "#141e5a" });
  });
});

describe("telling pictures apart", () => {
  const tiny = (value: (x: number, y: number) => number) => {
    const data = new Uint8ClampedArray(9 * 8 * 4).fill(255);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) data.fill(value(x, y), (y * 9 + x) * 4, (y * 9 + x) * 4 + 3);
    return pictureMark(data);
  };
  it("knows a brighter copy, and not another picture", () => {
    const one = tiny((x, y) => (x * 53 + y * 31) % 200), brighter = tiny((x, y) => ((x * 53 + y * 31) % 200) + 20);
    expect(one).toMatch(/^[0-9a-f]{28}$/);
    expect(samePicture(one, brighter)).toBe(true);
    expect(samePicture(one, tiny((x, y) => (x * 17 + y * 91) % 200))).toBe(false);
    expect(samePicture(one, "")).toBe(false);
  });

  it("does not take the same pose in another color for a copy", () => {
    const wearing = (color: number[]) => {
      const data = new Uint8ClampedArray(9 * 8 * 4).fill(220);
      for (let y = 0; y < 4; y++) for (let x = 3; x < 6; x++) data.set(color, (y * 9 + x) * 4);
      return pictureMark(data);
    };
    expect(wearing([30, 45, 90]).slice(0, 16)).toBe(wearing([110, 25, 40]).slice(0, 16));
    expect(samePicture(wearing([30, 45, 90]), wearing([110, 25, 40]))).toBe(false);
    expect(samePicture(wearing([30, 45, 90]), wearing([36, 50, 95]))).toBe(true);
  });
});
