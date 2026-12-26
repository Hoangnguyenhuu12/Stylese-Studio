/**
 * Background removal for ordinary photos: uneven light, a creased sheet, a wooden floor.
 * It learns the colors of the ground from the edge of the photo and those of the item from the
 * rest, then looks for the border between them, a few rounds in a row. Works on a small copy,
 * and brings the result back to full size along the edges of the photo.
 */

const WORK_SIDE = 320;
const EDGE_COLORS = 7, ROUNDS = 4, SMOOTHING = 60;
const MIN_ITEM = 0.02, MAX_ITEM = 0.9, MAX_UNSEEN = 0.2;

type Cluster = { mean: [number, number, number]; spread: [number, number, number]; share: number };

/** Lightness and two color axes, spaced roughly the way people see differences. */
function toLab(red: number, green: number, blue: number): [number, number, number] {
  const line = (value: number) => { const v = value / 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
  const root = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);
  const r = line(red), g = line(green), b = line(blue);
  const x = root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = root(0.2126 * r + 0.7152 * g + 0.0722 * b), z = root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * Take the slow change of light across the ground out of the colors, going by the edge pixels.
 * `tone` is the lightness a pixel has of its own, so the boards of a floor are not taken for light.
 * More light multiplies L + 16, a and b by the same factor.
 */
function evenLight(lab: Float32Array, edge: number[], width: number, height: number, tone: (pixel: number) => number = () => 0) {
  const bright = (lightness: number) => Math.log(Math.max(1, lightness + 16));
  const terms = (pixel: number) => { const x = (pixel % width) / width - 0.5, y = Math.floor(pixel / width) / height - 0.5; return [1, x, y, x * x, x * y, y * y]; };
  const weights = new Float64Array(edge.length).fill(1);
  let fit = [0, 0, 0, 0, 0, 0];
  for (let round = 0; round < 6; round++) {
    const rows = Array.from({ length: 6 }, (_, i) => Array.from({ length: 7 }, (_, j) => (i === j ? 1e-3 * edge.length : 0)));
    edge.forEach((pixel, index) => { const t = terms(pixel); for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) rows[i][j] += weights[index] * t[i] * t[j]; rows[i][6] += weights[index] * t[i] * (bright(lab[pixel * 3]) - bright(tone(pixel))); } });
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) if (k !== i) { const by = rows[k][i] / rows[i][i]; for (let j = i; j < 7; j++) rows[k][j] -= by * rows[i][j]; }
    fit = rows.map((row, i) => row[6] / row[i]);
    edge.forEach((pixel, index) => { const off = bright(lab[pixel * 3]) - bright(tone(pixel)) - terms(pixel).reduce((sum, t, i) => sum + t * fit[i], 0); weights[index] = 1 / (1 + (off / 0.07) ** 2); });
  }
  for (let pixel = 0; pixel < width * height; pixel++) {
    const gain = Math.exp(-terms(pixel).reduce((sum, t, i) => (i ? sum + t * fit[i] : 0), 0));
    lab[pixel * 3] = (lab[pixel * 3] + 16) * gain - 16;
    lab[pixel * 3 + 1] *= gain;
    lab[pixel * 3 + 2] *= gain;
  }
}

/** Group colors. Starts from far-apart colors, so the same photo always gives the same groups. */
function group(lab: Float32Array, pixels: number[], count: number): Cluster[] {
  const step = Math.max(1, Math.floor(pixels.length / 3000));
  const sample = pixels.filter((_, index) => index % step === 0);
  if (!sample.length) return [];
  const far = (pixel: number, center: number[]) => (lab[pixel * 3] - center[0]) ** 2 + (lab[pixel * 3 + 1] - center[1]) ** 2 + (lab[pixel * 3 + 2] - center[2]) ** 2;
  const at = (pixel: number) => [lab[pixel * 3], lab[pixel * 3 + 1], lab[pixel * 3 + 2]];
  const centers = [at(sample[sample.length >> 1])];
  const nearest = sample.map((pixel) => far(pixel, centers[0]));
  while (centers.length < count) {
    // The 95th percentile, not the farthest: a single odd pixel is not a color of its own.
    const order = nearest.map((distance, index) => [distance, index]).sort((a, b) => a[0] - b[0]);
    const [distance, index] = order[Math.floor(order.length * 0.95)];
    if (distance < 16) break;
    const center = at(sample[index]);
    centers.push(center);
    sample.forEach((pixel, i) => { nearest[i] = Math.min(nearest[i], far(pixel, center)); });
  }
  const member = new Uint8Array(sample.length);
  for (let round = 0; round < 8; round++) {
    sample.forEach((pixel, i) => { let best = Infinity; centers.forEach((center, c) => { const d = far(pixel, center); if (d < best) { best = d; member[i] = c; } }); });
    centers.forEach((center, c) => { const own = sample.filter((_, i) => member[i] === c); if (own.length) for (let k = 0; k < 3; k++) center[k] = own.reduce((sum, pixel) => sum + lab[pixel * 3 + k], 0) / own.length; });
  }
  return centers.flatMap((center, c): Cluster[] => {
    const own = sample.filter((_, i) => member[i] === c);
    if (own.length < sample.length * 0.01) return [];
    const spread = [0, 1, 2].map((k) => own.reduce((sum, pixel) => sum + (lab[pixel * 3 + k] - center[k]) ** 2, 0) / own.length + (k ? 5 : 14));
    return [{ mean: center as Cluster["mean"], spread: spread as Cluster["spread"], share: own.length / sample.length }];
  });
}

/** How badly a color fits a set of groups; 0 is a perfect fit. */
function misfit(lab: Float32Array, pixel: number, clusters: Cluster[], withShare = true): number {
  let best = Infinity;
  for (const { mean, spread, share } of clusters) {
    let cost = withShare ? Math.log(spread[0] * spread[1] * spread[2]) - 2 * Math.log(share) : 0;
    for (let k = 0; k < 3; k++) cost += (lab[pixel * 3 + k] - mean[k]) ** 2 / spread[k];
    if (cost < best) best = cost;
  }
  return best;
}

/** Drop specks and fill pinholes. Keeps every part of a fair size, such as both shoes of a pair. */
function tidy(item: Uint8Array, width: number, height: number) {
  for (const value of [1, 0]) {
    const seen = new Uint8Array(item.length), parts: number[][] = [];
    for (let start = 0; start < item.length; start++) {
      if (seen[start] || item[start] !== value) continue;
      const part = [start];
      seen[start] = 1;
      for (let index = 0; index < part.length; index++) {
        const pixel = part[index], x = pixel % width;
        for (const next of [x ? pixel - 1 : -1, x < width - 1 ? pixel + 1 : -1, pixel - width, pixel + width]) if (next >= 0 && next < width * height && !seen[next] && item[next] === value) { seen[next] = 1; part.push(next); }
      }
      parts.push(part);
    }
    const largest = Math.max(0, ...parts.map((part) => part.length));
    for (const part of parts) if (part.length < (value ? largest * 0.12 : item.length * 0.002)) for (const pixel of part) item[pixel] = 1 - value;
  }
}

/** Average over a square around each pixel. */
function blur(values: Float32Array, width: number, height: number, reach: number): Float32Array {
  let from = values;
  for (const [length, lines, along, across] of [[width, height, 1, width], [height, width, width, 1]]) {
    const to = new Float32Array(values.length);
    for (let line = 0; line < lines; line++) {
      const start = line * across;
      let sum = 0, count = 0;
      for (let i = 0; i < Math.min(reach, length); i++) { sum += from[start + i * along]; count++; }
      for (let i = 0; i < length; i++) {
        if (i + reach < length) { sum += from[start + (i + reach) * along]; count++; }
        if (i - reach - 1 >= 0) { sum -= from[start + (i - reach - 1) * along]; count--; }
        to[start + i * along] = sum / count;
      }
    }
    from = to;
  }
  return from;
}

/** Make the ground see-through, in place. Returns false, changing nothing, when item and ground look too much alike. */
export function segment(data: Uint8ClampedArray, fullWidth: number, fullHeight: number): boolean {
  const scale = Math.min(1, WORK_SIDE / Math.max(fullWidth, fullHeight));
  const width = Math.max(1, Math.round(fullWidth * scale)), height = Math.max(1, Math.round(fullHeight * scale)), size = width * height;
  if (width < 24 || height < 24) return false;

  const lab = new Float32Array(size * 3), grey = new Float32Array(size);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x0 = Math.floor((x * fullWidth) / width), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * fullWidth) / width)), y0 = Math.floor((y * fullHeight) / height), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * fullHeight) / height));
    let r = 0, g = 0, b = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const at = (v * fullWidth + u) * 4; r += data[at]; g += data[at + 1]; b += data[at + 2]; }
    const n = (x1 - x0) * (y1 - y0);
    lab.set(toLab(r / n, g / n, b / n), (y * width + x) * 3);
    grey[y * width + x] = (0.299 * r + 0.587 * g + 0.114 * b) / n / 255;
  }

  // Neighbours of a like color belong together. Measured before the light is evened out.
  const alike = (a: number, b: number) => 0.02 + Math.exp(-((lab[a * 3] - lab[b * 3]) ** 2 + (lab[a * 3 + 1] - lab[b * 3 + 1]) ** 2 + (lab[a * 3 + 2] - lab[b * 3 + 2]) ** 2) / 40);
  const right = new Float32Array(size), below = new Float32Array(size);
  for (let pixel = 0; pixel < size; pixel++) { if ((pixel + 1) % width) right[pixel] = alike(pixel, pixel + 1); if (pixel + width < size) below[pixel] = alike(pixel, pixel + width); }

  const rim = Math.max(2, Math.round(Math.min(width, height) * 0.03));
  const all = Array.from({ length: size }, (_, pixel) => pixel);
  const onEdge = (pixel: number) => { const x = pixel % width, y = (pixel - x) / width; return x < rim || y < rim || x >= width - rim || y >= height - rim; };
  const edge = all.filter(onEdge);
  evenLight(lab, edge, width, height);
  let ground = group(lab, edge, EDGE_COLORS);
  for (let round = 0; round < 4; round++) {
    const tones = new Map(edge.map((pixel) => {
      let best = Infinity, tone = 0;
      for (const cluster of ground) { const cost = misfit(lab, pixel, [cluster], false); if (cost < best) { best = cost; tone = cluster.mean[0]; } }
      return [pixel, tone];
    }));
    evenLight(lab, edge, width, height, (pixel) => tones.get(pixel)!);
    ground = group(lab, edge, EDGE_COLORS);
  }
  // An item that runs off the photo also colors the edge: leave out what is far more common inside.
  const inside = all.filter((pixel) => !onEdge(pixel));
  const inner = ground.map(({ mean, spread }) => inside.filter((pixel) => [0, 1, 2].reduce((sum, k) => sum + (lab[pixel * 3 + k] - mean[k]) ** 2 / spread[k], 0) < 9).length / inside.length);
  const kept = ground.filter(({ share }, index) => share > 0.2 || inner[index] < share * 2.5);
  if (kept.length) ground = kept;
  const start = ground;

  // How unlike the edge each pixel is, whatever the later rounds learn.
  const strange = Float32Array.from(all, (pixel) => Math.max(-4, Math.min(3, (misfit(lab, pixel, start, false) - 10) / 2)));

  let item = new Uint8Array(size);
  for (const pixel of inside) if (misfit(lab, pixel, ground, false) > 14) item[pixel] = 1;
  const amount = () => item.reduce((sum, value) => sum + value, 0);
  const chance = new Float32Array(size).fill(0.5);
  for (let round = 0; round < ROUNDS; round++) {
    if (amount() < size * MIN_ITEM) return false;
    // A color that also lies along the edge is ground, however much of it is in the middle.
    const own = group(lab, all.filter((pixel) => item[pixel]), 6).filter(({ mean }) => misfit(Float32Array.from(mean), 0, start, false) > 7);
    ground = [...start, ...group(lab, all.filter((pixel) => !item[pixel]), 6)].map((cluster) => ({ ...cluster, share: cluster.share / 2 }));
    if (!own.length) return false;
    const pull = new Float32Array(size);
    for (const pixel of all) {
      const x = (pixel % width) / width - 0.5, y = Math.floor(pixel / width) / height - 0.5;
      const middle = 1.5 - 6 * (x * x + y * y) - (onEdge(pixel) ? 1.5 : 0);
      const lean = Math.max(-6, Math.min(6, (misfit(lab, pixel, ground) - misfit(lab, pixel, own)) / 2 + middle + strange[pixel]));
      pull[pixel] = 1 / (1 + Math.exp(-lean));
    }
    // Settle each pixel between its own color and its neighbours'.
    for (let pass = 0; pass < SMOOTHING; pass++) for (let color = 0; color < 2; color++) for (let y = 0; y < height; y++) for (let x = (y + color) % 2; x < width; x += 2) {
      const pixel = y * width + x;
      let sum = 0.06 * pull[pixel], weight = 0.06;
      if (x) { const w = right[pixel - 1]; sum += w * chance[pixel - 1]; weight += w; }
      if (x < width - 1) { const w = right[pixel]; sum += w * chance[pixel + 1]; weight += w; }
      if (y) { const w = below[pixel - width]; sum += w * chance[pixel - width]; weight += w; }
      if (y < height - 1) { const w = below[pixel]; sum += w * chance[pixel + width]; weight += w; }
      chance[pixel] += 1.6 * (sum / weight - chance[pixel]);
    }
    item = Uint8Array.from(chance, (value) => (value > 0.5 ? 1 : 0));
  }
  tidy(item, width, height);

  // Give up rather than return a torn item.
  const area = amount();
  if (area < size * MIN_ITEM || area > size * MAX_ITEM) return false;
  if (edge.filter((pixel) => item[pixel]).length > edge.length * 0.4) return false;
  const distinct = all.filter((pixel) => item[pixel] && misfit(lab, pixel, start, false) > 7).length;
  if (distinct < area * 0.5) return false;
  // The cut must run along lines one can see. Where it crosses even ground, some ground was left on.
  let cuts = 0, unseen = 0;
  for (const pixel of all) for (const [next, link] of [[pixel + 1, right[pixel]], [pixel + width, below[pixel]]]) if (link && item[pixel] !== item[next]) { cuts++; if (link > 0.6) unseen++; }
  if (unseen > cuts * MAX_UNSEEN) return false;

  // Follow the photo's own edges at full size.
  const mask = Float32Array.from(item), reach = 3;
  const mean = blur(grey, width, height, reach), meanMask = blur(mask, width, height, reach);
  const both = blur(grey.map((value, i) => value * mask[i]), width, height, reach), square = blur(grey.map((value) => value * value), width, height, reach);
  const slope = mean.map((value, i) => (both[i] - value * meanMask[i]) / (square[i] - value * value + 1e-3));
  const slopes = blur(slope, width, height, 1), offsets = blur(meanMask.map((value, i) => value - slope[i] * mean[i]), width, height, 1);
  const read = (values: Float32Array, x: number, y: number) => {
    const u = Math.max(0, Math.min(width - 1, x)), v = Math.max(0, Math.min(height - 1, y)), x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1), a = u - x0, b = v - y0;
    return (values[y0 * width + x0] * (1 - a) + values[y0 * width + x1] * a) * (1 - b) + (values[y1 * width + x0] * (1 - a) + values[y1 * width + x1] * a) * b;
  };
  for (let y = 0; y < fullHeight; y++) for (let x = 0; x < fullWidth; x++) {
    const u = ((x + 0.5) * width) / fullWidth - 0.5, v = ((y + 0.5) * height) / fullHeight - 0.5, at = (y * fullWidth + x) * 4;
    let alpha = read(mask, u, v);
    if (alpha > 0.02 && alpha < 0.98) alpha = 0.5 * alpha + 0.5 * (read(slopes, u, v) * (0.299 * data[at] + 0.587 * data[at + 1] + 0.114 * data[at + 2]) / 255 + read(offsets, u, v));
    data[at + 3] = 255 * Math.max(0, Math.min(1, (alpha - 0.35) / 0.4));
  }
  return true;
}
