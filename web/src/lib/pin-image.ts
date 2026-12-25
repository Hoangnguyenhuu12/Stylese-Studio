import { encode, fitWithin } from "./image";
import { findPins, isBoard, MARK_HEIGHT, MARK_WIDTH, outfitColors, pictureMark } from "./pins";

export type NewPin = { blob: Blob; ratio: number; mark: string };
export type CutPin = NewPin & { cut: boolean };
/** Width when looking for pictures, and longest side of a stored picture. */
const SCAN_WIDTH = 900, PIN_SIDE = 1100, MAX_FILE_BYTES = 40 * 1024 * 1024;

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is not available");
  context.imageSmoothingQuality = "high";
  return [canvas, context];
}

async function crop(source: ImageBitmap, x: number, y: number, width: number, height: number): Promise<NewPin> {
  const size = fitWithin(width, height, PIN_SIDE);
  const [canvas, context] = canvasOf(size.width, size.height);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(source, x, y, width, height, 0, 0, size.width, size.height);
  // In two steps, so every pixel counts in the tiny copy.
  const [middle, middleContext] = canvasOf(72, 64);
  middleContext.drawImage(canvas, 0, 0, 72, 64);
  const [, tiny] = canvasOf(MARK_WIDTH, MARK_HEIGHT);
  tiny.drawImage(middle, 0, 0, MARK_WIDTH, MARK_HEIGHT);
  const mark = pictureMark(tiny.getImageData(0, 0, MARK_WIDTH, MARK_HEIGHT).data);
  const blob = (await encode(canvas, "image/webp", 0.86)) ?? (await encode(canvas, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not encode the image");
  return { blob, ratio: Math.round((size.width / size.height) * 1000) / 1000, mark };
}

/**
 * Read one image file, on this device. `pins` holds the separate pictures when it is a screenshot
 * of a board, and is empty for a single picture. Throws when the browser cannot read the file.
 */
export async function readPins(file: Blob): Promise<{ whole: NewPin; pins: CutPin[] }> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Image file is too large");
  const source = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, SCAN_WIDTH / source.width);
    const width = Math.round(source.width * scale), height = Math.round(source.height * scale);
    const [, context] = canvasOf(width, height);
    context.drawImage(source, 0, 0, width, height);
    const boxes = findPins(context.getImageData(0, 0, width, height).data, width, height);
    const pins: CutPin[] = [];
    if (isBoard(boxes)) for (const box of boxes) pins.push({ ...(await crop(source, box.x / scale, box.y / scale, box.width / scale, box.height / scale)), cut: box.cut });
    return { whole: await crop(source, 0, 0, source.width, source.height), pins };
  } finally { source.close(); }
}

/** First guess of the clothes' colors in a stored picture. */
export async function readOutfitColors(picture: Blob) {
  const source = await createImageBitmap(picture);
  try {
    const { width, height } = fitWithin(source.width, source.height, 120);
    const [, context] = canvasOf(width, height);
    context.drawImage(source, 0, 0, width, height);
    return outfitColors(context.getImageData(0, 0, width, height).data, width, height);
  } finally { source.close(); }
}
