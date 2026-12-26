/** Written advice from a model on the user's own computer. The API answers "off" unless they started it. */
import { API_URL } from "./api";
import type { ClosetCategory } from "./closet-db";
import { FORMALITIES, WARMTHS, type Piece, type WardrobeContext, type Weather } from "./wardrobe/types";
import type { Verdict } from "./wardrobe/worth";

type AdvicePiece = { name: string; category: ClosetCategory; formality: (typeof FORMALITIES)[number]; warmth: (typeof WARMTHS)[number] };
type Language = "vi" | "en";
export type AdviceRequest =
  | { kind: "look"; language: Language; pieces: AdvicePiece[]; context?: WardrobeContext; weather?: Weather }
  | { kind: "buy"; language: Language; piece: AdvicePiece; verdict: Verdict; outfits: number; alike: string[]; opens: WardrobeContext[] };

/** Only what the model needs: no id, no photo, no folder. */
export const advicePiece = (piece: Piece): AdvicePiece => ({ name: piece.name.trim().slice(0, 200) || piece.category, category: piece.category, formality: FORMALITIES[piece.formality - 1], warmth: WARMTHS[piece.warmth - 1] });

const KEEP_MS = 20_000;
let asked = 0;
let answer: Promise<boolean> | undefined;
/** Whether the local model is on. Many cards share one question. */
export function localAiReady(): Promise<boolean> {
  if (!answer || Date.now() - asked > KEEP_MS) {
    asked = Date.now();
    answer = fetch(`${API_URL}/api/wardrobe/advice`, { cache: "no-store" })
      .then(async (reply) => reply.ok && (await reply.json()).available === true)
      .catch(() => false);
  }
  return answer;
}

/** Calls `onText` with the whole answer so far. Rejects if the model stops before the end. */
export async function readAdvice(request: AdviceRequest, onText: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const reply = await fetch(`${API_URL}/api/wardrobe/advice`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), signal });
  if (!reply.ok || !reply.body) throw new Error(`HTTP ${reply.status}`);
  const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
  let [waiting, text] = ["", ""];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error("The answer was cut off");
    const events = (waiting + value).split("\n\n");
    waiting = events.pop() ?? "";
    for (const event of events) {
      const kind = /^event: (\w+)/.exec(event)?.[1];
      if (kind === "done") return;
      if (kind === "error") throw new Error("The model stopped");
      if (kind === "text") onText(text += JSON.parse(event.slice(event.indexOf("data: ") + 6)));
    }
  }
}
