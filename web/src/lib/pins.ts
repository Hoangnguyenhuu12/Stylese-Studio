// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** Finds the separate pictures in a screenshot of a picture board, and tells whether two pictures are the same. */

export type PinBox = { x: number; y: number; width: number; height: number; column: number; /** Runs off the edge of the screenshot. */ cut: boolean };

/** How far a channel may differ from the page color and still be page. */
const NEAR_PAGE = 6;

/** The page color: the most common near-white or near-black, when there is enough of it. */
function pageColor(data: Uint8ClampedArray): number[] | null {
  const counts = new Map<number, number>();
  for (let at = 0; at < data.length; at += 12) {
    const high = Math.max(data[at], data[at + 1], data[at + 2]), low = Math.min(data[at], data[at + 1], data[at + 2]);
    if (low < 235 && high > 50) continue;
    const key = (data[at] >> 1) * 16384 + (data[at + 1] >> 1) * 128 + (data[at + 2] >> 1);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best = -1, most = 0;
  for (const [key, count] of counts) if (count > most) { best = key; most = count; }
  if (most < (data.length / 12) * 0.04) return null;
  return [best >> 14, (best >> 7) & 127, best & 127].map((half) => (half * 2 >= 254 ? 255 : half * 2 + 1));
}

/** Boards show pictures in columns on one flat color: find the empty strips between columns, then the pictures in each. */
export function findPins(data: Uint8ClampedArray, width: number, height: number): PinBox[] {
  const page = pageColor(data);
  if (!page) return [];
  const filled = new Uint8Array(width * height);
  for (let pixel = 0; pixel < filled.length; pixel++) {
    if (page.some((value, channel) => Math.abs(data[pixel * 4 + channel] - value) > NEAR_PAGE)) filled[pixel] = 1;
  }

  // A strip between columns stays empty for a long stretch, give or take two pixels.
  const empty = Array.from({ length: width }, (_, x) => {
    let run = 0, longest = 0, missed = 0;
    for (let y = 0; y < height; y++) {
      if (filled[y * width + x]) { if (++missed > 2) run = 0; }
      else { missed = 0; longest = Math.max(longest, ++run); }
    }
    return longest >= height * 0.38;
  });
  let columns: [left: number, right: number][] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    if (x < width && !empty[x]) { if (start < 0) start = x; }
    else if (start >= 0) { if (x - start > width * 0.09) columns.push([start, x - 1]); start = -1; }
  }
  if (columns.length < 2) return [];
  const usual = columns.map(([left, right]) => right - left).sort((a, b) => a - b)[columns.length >> 1];
  columns = columns.filter(([left, right]) => Math.abs(right - left - usual) < usual * 0.3);
  if (columns.length < 2) return [];
  const gap = Math.max(3, Math.min(...columns.slice(1).map(([left], index) => left - columns[index][1])));

  const found: { left: number; right: number; top: number; bottom: number; column: number; roundTop: boolean; roundBottom: boolean }[] = [];
  columns.forEach(([left, right], column) => {
    const across = right - left + 1;
    const share = Array.from({ length: height }, (_, y) => {
      let count = 0;
      for (let x = left; x <= right; x++) count += filled[y * width + x];
      return count / across;
    });
    const add = (top: number, bottom: number) => {
      const tall = bottom - top + 1;
      const mean = share.slice(top, bottom + 1).reduce((sum, value) => sum + value, 0) / tall;
      // Captions are short or mostly page color.
      if (tall < across * 0.42 || tall > across * 4.5 || mean < 0.5) return;
      const inset = Math.max(1, Math.round(across * 0.012));
      const isPage = (x: number, y: number) => !filled[y * width + x];
      found.push({
        left, right, top, bottom, column,
        roundTop: isPage(left + inset, top + 1) || isPage(right - inset, top + 1) || isPage(left, top),
        roundBottom: isPage(left + inset, bottom - 1) || isPage(right - inset, bottom - 1) || isPage(right, bottom),
      });
    };
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) if (share[y] > 0.3) {
      if (top >= 0 && y - bottom > Math.max(2, gap * 0.45)) { add(top, bottom); top = -1; }
      if (top < 0) top = y;
      bottom = y;
    }
    if (top >= 0) add(top, bottom);
  });

  // Where pictures have round corners, a square one was cut off. Otherwise go by the edge of the screenshot.
  const round = found.filter((pin) => pin.roundTop).length + found.filter((pin) => pin.roundBottom).length >= found.length;
  return found.map(({ left, right, top, bottom, column, roundTop, roundBottom }) => {
    // Trim the round corners.
    const trim = (right - left + 1) * 0.022;
    return {
      x: left + trim, y: top + trim, width: right - left + 1 - 2 * trim, height: bottom - top + 1 - 2 * trim, column,
      cut: round ? !roundTop || !roundBottom : top <= 1 || bottom >= height - 2,
    };
  }).sort((a, b) => Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x);
}

/** Enough separate pictures to be a board and not one photo. */
export const isBoard = (pins: PinBox[]) => pins.length >= 4 && new Set(pins.map((pin) => pin.column)).size > 1;

export const MARK_WIDTH = 9, MARK_HEIGHT = 8;

/** Length of the light and dark part of a fingerprint; two colors follow it. */
const PATTERN = 16;

/**
 * A fingerprint of a picture that was shrunk to 9 × 8 pixels: where it gets darker from left to right,
 * then the middle color of the upper and the lower half. The original has no colors, which made
 * the same pose in other clothes pass for a copy.
 */
export function pictureMark(data: Uint8ClampedArray): string {
  const light = (index: number) => data[index * 4] * 0.3 + data[index * 4 + 1] * 0.59 + data[index * 4 + 2] * 0.11;
  let mark = "";
  for (let row = 0; row < MARK_HEIGHT; row++) {
    let bits = 0;
    for (let x = 0; x < MARK_WIDTH - 1; x++) bits = bits * 2 + (light(row * MARK_WIDTH + x) > light(row * MARK_WIDTH + x + 1) ? 1 : 0);
    mark += bits.toString(16).padStart(2, "0");
  }
  for (const from of [0, MARK_HEIGHT / 2]) for (let channel = 0; channel < 3; channel++) {
    let sum = 0;
    for (let row = from; row < from + MARK_HEIGHT / 2; row++) for (let x = 3; x < 6; x++) sum += data[(row * MARK_WIDTH + x) * 4 + channel];
    mark += Math.round(sum / (3 * MARK_HEIGHT / 2)).toString(16).padStart(2, "0");
  }
  return mark;
}

/** The same picture, perhaps from another screenshot: at most 9 of the 64 bits differ, and the colors are close. */
export function samePicture(a: string, b: string): boolean {
  if (a.length !== PATTERN + 12 || b.length !== a.length) return false;
  for (let at = PATTERN; at < a.length; at += 2) if (Math.abs(parseInt(a.slice(at, at + 2), 16) - parseInt(b.slice(at, at + 2), 16)) > 24) return false;
  let different = 0;
  for (let at = 0; at < PATTERN; at += 2) for (let bits = parseInt(a.slice(at, at + 2), 16) ^ parseInt(b.slice(at, at + 2), 16); bits; bits >>= 1) different += bits & 1;
  return different <= 9;
}

/** The middle color of the upper and the lower body, for a picture of a standing person. A first guess that the user can change. */
export function outfitColors(data: Uint8ClampedArray, width: number, height: number): { upper: string; lower: string } {
  const middle = (from: number, to: number) => {
    const channels: number[][] = [[], [], []];
    for (let y = Math.floor(height * from); y < height * to; y++) for (let x = Math.floor(width * 0.38); x < width * 0.62; x++) channels.forEach((list, channel) => list.push(data[(y * width + x) * 4 + channel]));
    return "#" + channels.map((list) => (list.sort((a, b) => a - b)[list.length >> 1] ?? 128).toString(16).padStart(2, "0")).join("");
  };
  return { upper: middle(0.24, 0.42), lower: middle(0.56, 0.78) };
}
