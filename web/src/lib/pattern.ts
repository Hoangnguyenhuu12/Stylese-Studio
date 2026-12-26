/**
 * Tells a patterned fabric from a plain one, on RGBA pixels. A pattern changes color all over the item;
 * a printed picture, a logo, a pocket or a fold does so in a few places only.
 */
import { rgbToLab } from "./wardrobe/lab";

type Box = { left: number; top: number; width: number; height: number };

/** Longest side of the shrunken item, side of the squares it is judged by, and reach of the local average. */
const SIDE = 256, CELL = 16, REACH = 8;
/** Pixels this close to the outline are ignored, and a square needs this share of the others. */
const MARGIN = 3, FULL = 0.7;
/** With fewer squares it is a badly cut item, or a whole person, whose skin and other clothes would count too. */
const MIN_CELLS = 48;
/** The square that 40% of the others do not reach must differ this much from its surroundings, in CIELAB. */
const CALM_SHARE = 0.4, BUSY = 5.8;

/** Sums over any rectangle, from one pass over the values. */
function sums(values: Float64Array, width: number, height: number) {
  const table = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) for (let x = 0, row = 0; x < width; x++) {
    row += values[y * width + x];
    table[(y + 1) * (width + 1) + x + 1] = table[y * (width + 1) + x + 1] + row;
  }
  return (left: number, top: number, right: number, bottom: number) => {
    const x0 = Math.max(0, left), y0 = Math.max(0, top) * (width + 1), x1 = Math.min(width, right), y1 = Math.min(height, bottom) * (width + 1);
    return table[y1 + x1] - table[y0 + x1] - table[y1 + x0] + table[y0 + x0];
  };
}

/** How much a typical part differs from its surroundings, or undefined when too little is visible. A null box means the middle of the photo, ground and all. */
function busyness(data: Uint8ClampedArray, imageWidth: number, imageHeight: number, box: Box | null): number | undefined {
  const area = box ?? { left: Math.round(imageWidth * 0.3), top: Math.round(imageHeight * 0.3), width: Math.round(imageWidth * 0.4), height: Math.round(imageHeight * 0.4) };
  const scale = Math.max(1, Math.max(area.width, area.height) / SIDE);
  const width = Math.floor(area.width / scale), height = Math.floor(area.height / scale), size = width * height;
  if (width < CELL || height < CELL) return undefined;

  // Shrink by averaging, which also evens out noise and the weave.
  const solid = new Float64Array(size), lab = [new Float64Array(size), new Float64Array(size), new Float64Array(size)];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let red = 0, green = 0, blue = 0, count = 0, clear = false;
    for (let fromY = area.top + Math.floor(y * scale); fromY < area.top + Math.floor((y + 1) * scale); fromY++) for (let fromX = area.left + Math.floor(x * scale); fromX < area.left + Math.floor((x + 1) * scale); fromX++) {
      const at = (fromY * imageWidth + fromX) * 4;
      if (box && data[at + 3] < 250) clear = true;
      red += data[at]; green += data[at + 1]; blue += data[at + 2]; count++;
    }
    if (clear || !count) continue;
    const pixel = y * width + x, color = rgbToLab(red / count, green / count, blue / count);
    solid[pixel] = 1;
    for (let channel = 0; channel < 3; channel++) lab[channel][pixel] = color[channel];
  }

  const solidIn = sums(solid, width, height), labIn = lab.map((channel) => sums(channel, width, height));
  const cells: number[] = [];
  for (let top = 0; top + CELL <= height; top += CELL) for (let left = 0; left + CELL <= width; left += CELL) {
    let total = 0, count = 0;
    for (let y = top; y < top + CELL; y++) for (let x = left; x < left + CELL; x++) {
      if (solidIn(x - MARGIN, y - MARGIN, x + MARGIN + 1, y + MARGIN + 1) < (2 * MARGIN + 1) ** 2) continue;
      const around = [x - REACH, y - REACH, x + REACH + 1, y + REACH + 1] as const, near = solidIn(...around);
      for (let channel = 0; channel < 3; channel++) total += (lab[channel][y * width + x] - labIn[channel](...around) / near) ** 2;
      count++;
    }
    if (count >= CELL * CELL * FULL) cells.push(Math.sqrt(total / count));
  }
  return cells.length < MIN_CELLS ? undefined : cells.sort((a, b) => a - b)[Math.floor(cells.length * CALM_SHARE)];
}

/**
 * `box` is the cut-out item, or null without a cutout. Faint or very fine patterns count as plain.
 * A white item on a light ground often loses its fabric in the cutout; the middle of the photo is used then.
 */
export function looksPatterned(data: Uint8ClampedArray, width: number, height: number, box: Box | null): boolean {
  return ((box && busyness(data, width, height, box)) ?? busyness(data, width, height, null) ?? 0) > BUSY;
}
