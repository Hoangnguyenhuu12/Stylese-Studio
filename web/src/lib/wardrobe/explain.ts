import type { Piece, Slots } from "./types";

/** HSL lightness, 0 to 1. */
function lightness(hex: string) {
  const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return (Math.max(...channels) + Math.min(...channels)) / 2;
}
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);

/** A title and one or two sentences about how the outfit works. Rule-based, no AI. */
export function explainLook(slots: Slots, language: "vi" | "en"): { title: string; reason: string } {
  const vi = language === "vi";
  const { top, bottom, dress, layer, over } = slots;
  const main = [dress ?? top, dress ? null : bottom].filter((piece): piece is Piece => piece !== null);
  const layers = [layer, over].filter((piece): piece is Piece => piece !== null);
  const title = [...main, ...layers].map((piece, index) => (index ? lowerFirst(piece.name) : piece.name)).join(" + ");

  const sentences: string[] = [];
  if (dress) {
    sentences.push(vi ? "Một món là đủ bộ, giày sẽ quyết định cảm giác chung." : "One piece and you are dressed; the shoes set the mood.");
  } else if (top && bottom) {
    const gap = lightness(top.hex) - lightness(bottom.hex);
    if (Math.abs(gap) < 0.1) sentences.push(vi ? "Trên dưới gần cùng độ sáng, nhìn liền mạch và gọn." : "Top and bottom are close in tone, so it reads as one quiet line.");
    else if (gap < 0) sentences.push(vi ? "Trên đậm, dưới sáng, cảm giác thoải mái." : "Darker on top, lighter below, for a relaxed feel.");
    else sentences.push(vi ? "Trên sáng, dưới đậm nên tổng thể vững mắt." : "Lighter on top, grounded by a darker bottom.");
  }
  const patterned = [...main, ...layers].filter((piece) => piece.patterned);
  if (patterned.length === 1 && main.length + layers.length > 1) sentences.push(vi ? `Họa tiết của ${lowerFirst(patterned[0].name)} là điểm nhấn, các món còn lại để trơn.` : `The pattern on ${lowerFirst(patterned[0].name)} is the focus; the rest stays plain.`);
  if (layer && over) sentences.push(vi ? `Mặc ${lowerFirst(layer.name)} ở giữa, cởi ${lowerFirst(over.name)} khi ấm lên.` : `Wear ${lowerFirst(layer.name)} in the middle and take off ${lowerFirst(over.name)} when it warms up.`);
  else if (layer) sentences.push(vi ? `Khoác ${lowerFirst(layer.name)} bên ngoài.` : `Put ${lowerFirst(layer.name)} on over it.`);
  return { title, reason: sentences.join(" ") };
}
