// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/**
 * Background removal by color, on RGBA pixels. `cutOut` works when the item lies on a plain ground of
 * another color. Where that tears an item in nearly the color of the ground, `pale` does it again. On a
 * busy or unevenly lit ground both give up, and `segment` takes over.
 */
import { clearGround, isTorn, paleGround } from "./pale";
import { looksPatterned } from "./pattern";
import { segment } from "./segment";

/** Distances in RGB space, and shares of the photo. */
const NEAR_EDGE = 34, NEAR = 20, FADING = 46, STEP = 6;
const PLAIN_EDGE = 0.85, MIN_GROUND = 0.08, MAX_GROUND = 0.95;
const SOFT_EDGE = 130;

/** Make the ground see-through, in place. Returns false, changing nothing, when there is no plain ground. */
export function cutOut(data: Uint8ClampedArray, width: number, height: number): boolean {
  const size = width * height;
  const border: number[] = [];
  for (let x = 0; x < width; x += 2) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y += 2) border.push(y * width, y * width + width - 1);
  const median = (channel: number) => border.map((pixel) => data[pixel * 4 + channel]).sort((a, b) => a - b)[border.length >> 1];
  const red = median(0), green = median(1), blue = median(2);
  // Squared distances: the same answers as the original's square roots, several times faster.
  const fromGround = (pixel: number) => (data[pixel * 4] - red) ** 2 + (data[pixel * 4 + 1] - green) ** 2 + (data[pixel * 4 + 2] - blue) ** 2;
  const between = (a: number, b: number) => (data[a * 4] - data[b * 4]) ** 2 + (data[a * 4 + 1] - data[b * 4 + 1]) ** 2 + (data[a * 4 + 2] - data[b * 4 + 2]) ** 2;
  const plain = border.filter((pixel) => fromGround(pixel) < NEAR_EDGE ** 2);
  if (plain.length < border.length * PLAIN_EDGE) return false;

  // Spread inwards from the border, through ground color or through slow changes such as shadows.
  const ground = new Uint8Array(size);
  const queue = new Int32Array(size);
  let found = 0;
  for (const pixel of plain) if (!ground[pixel]) { ground[pixel] = 1; queue[found++] = pixel; }
  for (let index = 0; index < found; index++) {
    const pixel = queue[index], x = pixel % width;
    for (let side = 0; side < 4; side++) {
      const next = side === 0 ? (x ? pixel - 1 : -1) : side === 1 ? (x < width - 1 ? pixel + 1 : -1) : side === 2 ? pixel - width : pixel + width;
      if (next < 0 || next >= size || ground[next]) continue;
      const distance = fromGround(next);
      if (distance < NEAR ** 2 || (distance < FADING ** 2 && between(pixel, next) < STEP ** 2)) { ground[next] = 1; queue[found++] = next; }
    }
  }
  if (found < size * MIN_GROUND || found > size * MAX_GROUND) return false;

  for (let pixel = 0; pixel < size; pixel++) {
    const x = pixel % width;
    if (ground[pixel]) data[pixel * 4 + 3] = 0;
    else if ((x && ground[pixel - 1]) || (x < width - 1 && ground[pixel + 1]) || ground[pixel - width] || ground[pixel + width]) data[pixel * 4 + 3] = SOFT_EDGE;
  }
  return true;
}

/** True for a picture that already has a see-through ground. */
export function isCutOut(data: Uint8ClampedArray): boolean {
  let clear = 0;
  for (let index = 3; index < data.length; index += 4) if (data[index] < 128) clear++;
  return clear > (data.length / 4) * 0.02;
}

/** The smallest box around everything visible, or null when nothing is. */
export function visibleBox(data: Uint8ClampedArray, width: number, height: number) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] <= 40) continue;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return right > left && bottom > top ? { left, top, width: right - left + 1, height: bottom - top + 1 } : null;
}

/** Average color of the item: of everything visible, or of the middle when the ground is still there. */
export function meanColor(data: Uint8ClampedArray, width: number, height: number, isCut: boolean): string {
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y * width + x) * 4;
    if (data[at + 3] <= 40 || (!isCut && (x <= width * 0.35 || x >= width * 0.65 || y <= height * 0.35 || y >= height * 0.65))) continue;
    for (let channel = 0; channel < 3; channel++) sum[channel] += data[at + channel];
    count++;
  }
  return "#" + sum.map((value) => Math.round(value / Math.max(1, count)).toString(16).padStart(2, "0")).join("");
}

export type CutResult = { box: ReturnType<typeof visibleBox>; hex: string; patterned: boolean };

/** Remove a plain ground, keeping fabric in nearly the same color. Returns false, changing nothing, when there is no plain ground. */
function cutPlain(data: Uint8ClampedArray, width: number, height: number): boolean {
  const isCut = cutOut(data, width, height), ground = paleGround(data, width, height);
  if (!ground || (isCut && !isTorn(data, width, height, ground))) return isCut;
  clearGround(data, width, ground);
  return true;
}

/** Cut an item out, in place. `box` is null when the photo should stay as it is. */
export function cutPixels(data: Uint8ClampedArray, width: number, height: number): CutResult {
  const isCut = isCutOut(data) || cutPlain(data, width, height) || segment(data, width, height);
  const box = isCut ? visibleBox(data, width, height) : null;
  return { box, hex: meanColor(data, width, height, isCut), patterned: looksPatterned(data, width, height, box) };
}
