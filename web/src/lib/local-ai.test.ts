import { afterEach, describe, expect, it, vi } from "vitest";
import { advicePiece, readAdvice, type AdviceRequest } from "./local-ai";
import { toPiece } from "./wardrobe/attributes";

const piece = toPiece({ id: "secret-id", name: "Áo sơ mi trắng", category: "top", color: "", createdAt: "", order: 0 });
const request: AdviceRequest = { kind: "look", language: "vi", pieces: [advicePiece(piece)] };
/** Answers with these bytes, cut at the given places. */
function answer(text: string, ...cuts: number[]) {
  const bytes = new TextEncoder().encode(text);
  const edges = [0, ...cuts, bytes.length];
  const body = new ReadableStream({ start(controller) { edges.slice(1).forEach((end, index) => controller.enqueue(bytes.slice(edges[index], end))); controller.close(); } });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
}
afterEach(() => vi.unstubAllGlobals());

describe("advice from the local model", () => {
  it("sends no id or photo", () => {
    expect(advicePiece(piece)).toEqual({ name: "Áo sơ mi trắng", category: "top", formality: "smart_casual", warmth: "light" });
  });

  it("puts the parts together, also when a letter is cut in half", async () => {
    answer('event: text\ndata: "Hợp "\n\nevent: text\ndata: "lắm."\n\nevent: done\ndata: {}\n\n', 21, 40);
    const seen: string[] = [];
    await readAdvice(request, (text) => seen.push(text));
    expect(seen).toEqual(["Hợp ", "Hợp lắm."]);
  });

  it("fails when the model stops or the answer is cut off", async () => {
    answer('event: text\ndata: "Hợp"\n\nevent: error\ndata: "The model stopped"\n\n');
    await expect(readAdvice(request, () => {})).rejects.toThrow();
    answer('event: text\ndata: "Hợp"\n\n');
    await expect(readAdvice(request, () => {})).rejects.toThrow();
  });
});
