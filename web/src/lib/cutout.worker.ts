/** Runs the slow pixel work away from the page, so it stays usable while many photos are prepared. */
import { cutPixels } from "./cutout";

export type CutRequest = { id: number; data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

addEventListener("message", ({ data: { id, data, width, height } }: MessageEvent<CutRequest>) => {
  const result = cutPixels(data, width, height);
  postMessage({ id, data, ...result }, { transfer: [data.buffer] });
});
