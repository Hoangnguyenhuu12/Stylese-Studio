import type { ReactNode } from "react";
import type { PhotoRef } from "@/lib/closet";
import { explainLook } from "@/lib/wardrobe/explain";
import { advicePiece } from "@/lib/local-ai";
import { slotPieces } from "@/lib/wardrobe/slots";
import type { MatchRequest, Piece, Slots } from "@/lib/wardrobe/types";
import { AiAdvice } from "../../components/ai-advice";
import type { Language } from "./labels";
import { LookActions } from "./look-actions";
import { LookBoard } from "./look-board";
import type { HiddenNow } from "./undo-hide";

type Props = { slots: Slots; pieces: Piece[]; photos: Map<string, PhotoRef>; language: Language; onEdit: () => void; onHidden?: (look: HiddenNow) => void; tag?: string; missing?: number; swap?: ReactNode; /** What the outfit is for, when known. */ setting?: Pick<MatchRequest, "context" | "weather"> };

export function LookCard({ slots, pieces, photos, language, onEdit, onHidden, tag, missing = 0, swap, setting }: Props) {
  const vi = language === "vi";
  const { title, reason } = explainLook(slots, language);
  const others = [slots.shoes, ...slots.extras].filter((piece) => piece !== null);
  return <article className="outfit-card glass-panel">
    <LookBoard slots={slots} photos={photos} />
    <div className="outfit-text">
      {tag && <p className="outfit-tag">{tag}</p>}
      <h3>{title || others.map((piece) => piece.name).join(", ") || (vi ? "Bộ đồ trống" : "Empty outfit")}</h3>
      {reason && <p>{reason}</p>}
      {title && others.length > 0 && <p>{vi ? "Đi cùng: " : "With: "}{others.map((piece) => piece.name).join(", ")}</p>}
      {title && !slots.shoes && !missing && <p>{vi ? "Chưa có giày cho bộ này." : "No shoes with this one yet."}</p>}
      {missing > 0 && <p>{vi ? `${missing} món trong bộ này đã bị xóa khỏi tủ.` : `${missing} of its items ${missing === 1 ? "is" : "are"} no longer in your closet.`}</p>}
      {swap}
      <LookActions slots={slots} pieces={pieces} title={title} language={language} onEdit={onEdit} onHidden={onHidden} />
      {title && !missing && <AiAdvice label={vi ? "AI nhận xét" : "Ask the AI"} about={title} request={{ kind: "look", language, pieces: slotPieces(slots).slice(0, 12).map(advicePiece), context: setting?.context, weather: setting?.weather }} />}
    </div>
  </article>;
}
