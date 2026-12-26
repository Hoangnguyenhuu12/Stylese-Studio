import { cutPixels, type CutResult } from "./cutout";
import type { CutRequest } from "./cutout.worker";

/** Longest side of a stored closet photo, in pixels. */
export const MAX_SIDE = 1200;
const MAX_FILE_BYTES = 40 * 1024 * 1024;

/** Size that fits inside `max` on both sides. Never enlarges. */
export function fitWithin(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Draw a picture on a canvas, no larger than `MAX_SIDE`. Throws when the browser cannot read it. */
async function draw(file: Blob): Promise<[HTMLCanvasElement, CanvasRenderingContext2D]> {
  const url = URL.createObjectURL(file);
  try {
    // Drawing an <img> follows the photo's own rotation.
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Image has no size");
    const canvas = document.createElement("canvas");
    Object.assign(canvas, fitWithin(image.naturalWidth, image.naturalHeight));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return [canvas, context];
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Shrink a photo for storage. Always re-encodes, which also drops hidden data such as
 * the place a phone photo was taken. Throws when the browser cannot read the file.
 */
export async function shrinkImage(file: Blob): Promise<Blob> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Image file is too large");
  const [canvas, context] = await draw(file);
  const webp = await encode(canvas, "image/webp", 0.85);
  if (webp?.type === "image/webp") return webp;
  // Browsers that cannot write WebP get JPEG, which needs a solid background.
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const jpeg = await encode(canvas, "image/jpeg", 0.87);
  if (!jpeg) throw new Error("Could not encode the image");
  return jpeg;
}

/** Width divided by height, or undefined when the picture cannot be read. */
export async function pictureRatio(picture: Blob): Promise<number | undefined> {
  try {
    const bitmap = await createImageBitmap(picture);
    const ratio = bitmap.width / bitmap.height;
    bitmap.close();
    return Math.round(ratio * 1000) / 1000;
  } catch { return undefined; }
}

type CutPixels = CutResult & { data: Uint8ClampedArray<ArrayBuffer> };
type Waiting = { resolve: (result: CutPixels) => void; reject: (cause: Error) => void };
/** Null once the browser has failed to run it. */
let worker: Worker | null | undefined;
let requests = 0;
const waiting = new Map<number, Waiting>();

/** Does the pixel work in a worker. The pixels move there, so `data` is empty afterwards. */
function cutInWorker({ data, width, height }: ImageData): Promise<CutPixels> {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL("./cutout.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data: result }: MessageEvent<CutPixels & { id: number }>) => {
        waiting.get(result.id)?.resolve(result);
        waiting.delete(result.id);
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
        for (const { reject } of waiting.values()) reject(new Error("The worker failed"));
        waiting.clear();
      };
    } catch { worker = null; }
  }
  const target = worker;
  if (!target) return Promise.reject(new Error("Workers are not available"));
  return new Promise((resolve, reject) => {
    const request: CutRequest = { id: ++requests, data: data as Uint8ClampedArray<ArrayBuffer>, width, height };
    waiting.set(request.id, { resolve, reject });
    target.postMessage(request, [request.data.buffer]);
  });
}

/**
 * Cut the item out of its background and trim the empty space around it. Runs on this device.
 * `cut` is null when the background is not plain enough; the photo itself is then the best picture.
 * `hex` is the item's average color, `patterned` a guess whether its fabric has a pattern.
 */
export async function cutPhoto(photo: Blob): Promise<{ cut: Blob | null; hex: string; patterned: boolean }> {
  const [canvas, context] = await draw(photo);
  const { width, height } = canvas;
  const read = () => context.getImageData(0, 0, width, height);
  const { data, box, hex, patterned } = await cutInWorker(read()).catch((): CutPixels => {
    const pixels = read().data as Uint8ClampedArray<ArrayBuffer>;
    return { data: pixels, ...cutPixels(pixels, width, height) };
  });
  if (!box) return { cut: null, hex, patterned };
  // Resizing also clears the canvas.
  Object.assign(canvas, { width: box.width, height: box.height });
  context.putImageData(new ImageData(data, width, height), -box.left, -box.top);
  const webp = await encode(canvas, "image/webp", 0.88);
  // PNG where WebP is missing: JPEG has no transparency.
  return { cut: webp?.type === "image/webp" ? webp : await encode(canvas, "image/png", 1), hex, patterned };
}
