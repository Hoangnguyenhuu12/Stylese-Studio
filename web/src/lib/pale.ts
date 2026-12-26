/**
 * Background removal for an item in nearly the color of its plain ground, such as a white shirt on a
 * light wall. `cutOut` treats such fabric as ground and tears it. This pass allows only as much difference
 * as the ground itself shows, and does not let the ground in through narrow gaps in the item's outline.
 */

/** Distances in RGB space. A noisier ground needs a tolerance that would take the fabric with it. */
const PLAIN = 34, PLAIN_EDGE = 0.85, MIN_REACH = 4, MAX_REACH = 14;
/** A shadow is the ground's color, down to this brightness, and changes by less than this over two pixels. */
const DARKEST = 0.8, SHADOW_TINT = 3, SHADOW_STEP = 9;
/** Shares of the photo's longest side: half the width of the narrowest way in, and the shadow line taken off the item. */
const GAP = 0.004, PEEL = 0.007;
/** Shares of the photo, and how long the outline may be for the size of the item before it counts as torn. */
const MIN_GROUND = 0.08, MAX_GROUND = 0.95, MIN_HOLE = 0.001, MAX_OUTLINE = 10;
/** Share of an enclosed part that has the very color of the ground. Real ground measured 0.86 and up, white fabric 0.81 and down. */
const MIN_EVEN = 0.85;
/** Fabric missing between parts of the item, and missing altogether, before the first cutout counts as torn. */
const MAX_MISSING = 0.04, MAX_LOST = 0.28;

/** 1 for ground and 0 for the item, or null when this way does not work for the photo. Ignores transparency. */
export function paleGround(data: Uint8ClampedArray, width: number, height: number): Uint8Array | null {
  const size = width * height;
  const border: number[] = [];
  for (let x = 0; x < width; x += 2) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y += 2) border.push(y * width, y * width + width - 1);
  const [red, green, blue] = [0, 1, 2].map((channel) => border.map((pixel) => data[pixel * 4 + channel]).sort((a, b) => a - b)[border.length >> 1]);
  /** Distance to the ground color at a given brightness. */
  const off = (pixel: number, light = 1) => Math.hypot(data[pixel * 4] - light * red, data[pixel * 4 + 1] - light * green, data[pixel * 4 + 2] - light * blue);
  const plain = border.map((pixel) => off(pixel)).filter((distance) => distance < PLAIN).sort((a, b) => a - b);
  if (plain.length < border.length * PLAIN_EDGE) return null;
  const noise = plain[Math.floor(plain.length * 0.9)], reach = Math.max(MIN_REACH, 1.5 * noise);
  if (reach > MAX_REACH) return null;

  const strength = Math.max(1, red ** 2 + green ** 2 + blue ** 2);
  const shadow = new Uint8Array(size), like = new Uint8Array(size);
  const light = (pixel: number) => data[pixel * 4] + data[pixel * 4 + 1] + data[pixel * 4 + 2];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const pixel = y * width + x;
    if (off(pixel) <= reach) { like[pixel] = 1; continue; }
    const share = (data[pixel * 4] * red + data[pixel * 4 + 1] * green + data[pixel * 4 + 2] * blue) / strength;
    if (share >= 1 || share <= DARKEST || off(pixel, share) > Math.max(SHADOW_TINT, noise)) continue;
    shadow[pixel] = 1;
    const beside = x + 2 < width ? pixel + 2 : pixel - 2, under = y + 2 < height ? pixel + 2 * width : pixel - 2 * width;
    if (Math.abs(light(pixel) - light(beside)) < SHADOW_STEP && Math.abs(light(pixel) - light(under)) < SHADOW_STEP) like[pixel] = 1;
  }

  // Where the ground is wide enough to spread: nearly everything around is ground too.
  const gap = Math.max(1, Math.round(Math.max(width, height) * GAP)), row = width + 1;
  const sums = new Int32Array(row * (height + 1)), wide = new Uint8Array(size);
  for (let y = 0; y < height; y++) for (let x = 0, sum = 0; x < width; x++) { sum += like[y * width + x]; sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + sum; }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const left = Math.max(0, x - gap), top = Math.max(0, y - gap), right = Math.min(width, x + gap + 1), bottom = Math.min(height, y + gap + 1);
    if (sums[bottom * row + right] - sums[top * row + right] - sums[bottom * row + left] + sums[top * row + left] >= (right - left) * (bottom - top) * 0.97) wide[y * width + x] = 1;
  }

  const ground = new Uint8Array(size), queue = new Int32Array(size);
  let found = 0;
  /** Spread from the queued pixels into those allowed, at most `steps` pixels far. */
  const spread = (from: number, allowed: Uint8Array, steps = Infinity) => {
    for (let step = 0, end = found; step < steps && from < end; step++, end = found) for (; from < end; from++) {
      const pixel = queue[from], x = pixel % width;
      for (let side = 0; side < 4; side++) {
        const next = side === 0 ? (x ? pixel - 1 : -1) : side === 1 ? (x < width - 1 ? pixel + 1 : -1) : side === 2 ? pixel - width : pixel + width;
        if (next >= 0 && next < size && !ground[next] && allowed[next]) { ground[next] = 1; queue[found++] = next; }
      }
    }
  };
  for (const pixel of border) if (wide[pixel] && !ground[pixel]) { ground[pixel] = 1; queue[found++] = pixel; }
  spread(0, wide);
  // Up to the item's edge again, then through the line of shadow it throws.
  spread(0, like, gap + 1);
  for (let pixel = 0; pixel < size; pixel++) if (like[pixel]) shadow[pixel] = 1;
  spread(0, shadow, Math.round(Math.max(width, height) * PEEL));

  // Ground the item encloses, as inside a bag strap, is as even as the rest of the ground. Fabric is not.
  const seen = new Uint8Array(size);
  for (let start = 0; start < size; start++) {
    if (seen[start] || ground[start] || !like[start]) continue;
    const part = [start];
    seen[start] = 1;
    let even = 0;
    for (let index = 0; index < part.length; index++) {
      const pixel = part[index], x = pixel % width;
      if (off(pixel) <= noise + 1) even++;
      for (let side = 0; side < 4; side++) {
        const next = side === 0 ? (x ? pixel - 1 : -1) : side === 1 ? (x < width - 1 ? pixel + 1 : -1) : side === 2 ? pixel - width : pixel + width;
        if (next >= 0 && next < size && !seen[next] && !ground[next] && like[next]) { seen[next] = 1; part.push(next); }
      }
    }
    if (part.length > size * MIN_HOLE && even > part.length * MIN_EVEN) { for (const pixel of part) ground[pixel] = 1; found += part.length; }
  }

  if (found < size * MIN_GROUND || found > size * MAX_GROUND) return null;
  let outline = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const pixel = y * width + x;
    if (!ground[pixel] && (ground[pixel - 1] || ground[pixel + 1] || ground[pixel - width] || ground[pixel + width])) outline++;
  }
  return outline > MAX_OUTLINE * Math.sqrt(size - found) ? null : ground;
}

/** Whether a cutout lost fabric that `ground` leaves on the item. */
export function isTorn(data: Uint8ClampedArray, width: number, height: number, ground: Uint8Array): boolean {
  const kept = (pixel: number) => data[pixel * 4 + 3] > 40;
  const left = new Int32Array(height).fill(width), right = new Int32Array(height).fill(-1), top = new Int32Array(width).fill(height), bottom = new Int32Array(width).fill(-1);
  let visible = 0, whole = 0, lost = 0, missing = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!kept(y * width + x)) continue;
    visible++;
    left[y] = Math.min(left[y], x); right[y] = x;
    top[x] = Math.min(top[x], y); bottom[x] = y;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const pixel = y * width + x;
    if (ground[pixel]) continue;
    whole++;
    if (kept(pixel)) continue;
    lost++;
    if (x > left[y] && x < right[y] && y > top[x] && y < bottom[x]) missing++;
  }
  return missing > visible * MAX_MISSING || lost > whole * MAX_LOST;
}

/** Make the ground see-through, in place, with a soft edge like that of `cutOut`. */
export function clearGround(data: Uint8ClampedArray, width: number, ground: Uint8Array) {
  for (let pixel = 0; pixel < ground.length; pixel++) {
    const x = pixel % width;
    data[pixel * 4 + 3] = ground[pixel] ? 0 : (x && ground[pixel - 1]) || (x < width - 1 && ground[pixel + 1]) || ground[pixel - width] || ground[pixel + width] ? 130 : 255;
  }
}
