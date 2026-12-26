"use client";
import { useState } from "react";
import { readSituation, type Situation } from "@/lib/wardrobe/situation";
import type { Piece } from "@/lib/wardrobe/types";
import { CONTEXT_LABELS, LAYER_LABELS, WEATHER_LABELS, type Language } from "./labels";

type Props = { pieces: Piece[]; language: Language; onRead: (situation: Situation) => void };

/** Sets the filters from a sentence. Read on this device; the filters show what was understood. */
export function SituationBox({ pieces, language, onRead }: Props) {
  const vi = language === "vi";
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = readSituation(text, pieces);
    const parts = [
      found.context && CONTEXT_LABELS[found.context][language],
      found.weather && WEATHER_LABELS[found.weather][language],
      found.layers && LAYER_LABELS[found.layers][language],
      ...found.keep.map((id) => pieces.find((piece) => piece.id === id)!.name),
    ].filter(Boolean);
    setAnswer(parts.length
      ? (vi ? `Đã chọn: ${parts.join(" · ")}. Chưa đúng thì sửa ở các ô bên dưới.` : `Selected: ${parts.join(" · ")}. If that is wrong, change it below.`)
      : (vi ? "Chưa đọc ra dịp hay thời tiết. Thử nói rõ hơn, ví dụ “đi làm, trời mưa”, hoặc chọn ở các ô bên dưới." : "No occasion or weather found. Try something like “office, rainy”, or choose below."));
    if (parts.length) onRead(found);
  }

  return <form className="situation-box" onSubmit={submit}>
    <label htmlFor="situation">{vi ? "Bạn sắp đi đâu?" : "Where are you going?"}</label>
    <div><input id="situation" className="form-input" value={text} maxLength={200} onChange={(event) => setText(event.target.value)} placeholder={vi ? "Ví dụ: Tối mai đi đám cưới, trời se lạnh" : "e.g. A wedding tomorrow evening, chilly"} /><button className="glass-primary" type="submit" disabled={!text.trim()}>{vi ? "Gợi ý cho tôi" : "Suggest outfits"}</button></div>
    <p role="status">{answer}</p>
  </form>;
}
