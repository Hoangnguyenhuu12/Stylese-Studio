"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useClosetState, type PhotoRef } from "@/lib/closet";
import { inSlot, restackExtras, shuffleLook, slotOptions, togglePiece, type EditSlot } from "@/lib/wardrobe/edit";
import { explainLook } from "@/lib/wardrobe/explain";
import { coreKey, isWhole, slotPieces } from "@/lib/wardrobe/slots";
import type { Piece, Slots, WardrobeContext, Weather } from "@/lib/wardrobe/types";
import { localDate, recentWear } from "@/lib/wardrobe/wear";
import { ClosetImage } from "../closet-image";
import type { Label, Language } from "./labels";
import { useTaste } from "../../components/taste";
import { LookActions } from "./look-actions";
import { LookBoard } from "./look-board";
import { PieceGlyph } from "./piece-glyph";

const ROWS: { slot: EditSlot; label: Label }[] = [
  { slot: "top", label: { vi: "Áo", en: "Top" } }, { slot: "bottom", label: { vi: "Quần / chân váy", en: "Bottom" } }, { slot: "dress", label: { vi: "Váy liền", en: "Dress" } },
  { slot: "layer", label: { vi: "Lớp khoác (tối đa hai)", en: "Layers (up to two)" } }, { slot: "shoes", label: { vi: "Giày", en: "Shoes" } }, { slot: "extras", label: { vi: "Phụ kiện", en: "Accessories" } },
];
type Props = { initial: Slots; pieces: Piece[]; photos: Map<string, PhotoRef>; context: WardrobeContext; weather: Weather; language: Language; /** One more button for the outfit as it is now. */ action?: (slots: Slots) => ReactNode; onClose: () => void };

/** Change an outfit piece by piece. Nothing is stored until the user saves or wears it. */
export function LookEditor({ initial, pieces, photos, context, weather, language, action, onClose }: Props) {
  const vi = language === "vi";
  const dialog = useRef<HTMLDialogElement>(null);
  const [slots, setSlots] = useState(initial);
  useEffect(() => { dialog.current?.showModal(); }, []);
  // Ordered once, for the outfit as it was opened, so choices do not move while they are being picked.
  const taste = useTaste();
  const rows = useMemo(() => ROWS.map((row) => ({ ...row, options: slotOptions(initial, row.slot, pieces, { context, weather }) })), [initial, pieces, context, weather]);
  const { wears, hidden } = useClosetState();
  const [locked, setLocked] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [stuck, setStuck] = useState(false);
  const worn = slotPieces(slots);
  // A piece taken out of the outfit is no longer kept.
  const keep = locked.filter((id) => worn.some((piece) => piece.id === id));

  function edit(next: Slots) { setSlots(next); setStuck(false); }
  function toggleLock(id: string) { setLocked(keep.includes(id) ? keep.filter((other) => other !== id) : [...keep, id]); setStuck(false); }
  function restack() {
    const next = restackExtras(slots, pieces, { context, weather });
    if (next) edit(next);
  }
  function shuffle() {
    const shown = [...seen, coreKey(slots)];
    const next = shuffleLook(slots, shown, pieces, { context, weather, keep, worn: recentWear(wears, localDate()), taste }, new Set(hidden.map((look) => look.id)));
    if (!next) { setStuck(true); return; }
    // Every match has been shown: start a new round.
    setSeen(shown.includes(next.key) ? [] : shown);
    setLocked(keep);
    edit(next.slots);
  }
  const { title, reason } = explainLook(slots, language);

  return <dialog ref={dialog} className="look-editor" aria-labelledby="editor-heading" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="editor-body">
      <div className="editor-heading"><h2 id="editor-heading">{vi ? "Đổi món trong bộ" : "Change this outfit"}</h2><button type="button" className="glass-button" onClick={() => dialog.current?.close()}>{vi ? "Đóng" : "Close"}</button></div>
      <div className="editor-columns">
        <div className="editor-look">
          <LookBoard slots={slots} photos={photos} />
          <div className="outfit-text"><div aria-live="polite"><h3>{title || (vi ? "Chưa có món nào" : "Nothing chosen yet")}</h3><p>{isWhole(slots) ? reason : (vi ? "Chọn một áo và một quần hoặc chân váy, hay một chiếc váy liền." : "Choose a top and a bottom, or a dress.")}</p></div>
            {worn.length > 0 && <div className="lock-row" role="group" aria-labelledby="lock-heading"><h3 id="lock-heading">{vi ? "Giữ lại khi trộn" : "Keep when shuffling"}</h3><div className="look-actions">{worn.map((piece) => <button key={piece.id} type="button" className="look-action" aria-pressed={keep.includes(piece.id)} onClick={() => toggleLock(piece.id)}>{piece.name}</button>)}</div></div>}
            <button type="button" className="glass-button shuffle-button" onClick={shuffle}>{keep.length ? (vi ? "Trộn phần còn lại" : "Shuffle the rest") : (vi ? "Trộn cả bộ" : "Shuffle everything")}</button>
            <p role="status">{stuck && (vi ? "Không còn bộ nào khác với những món đang giữ. Bỏ giữ một món rồi thử lại nhé." : "No other outfit works with the pieces you kept. Release one and try again.")}</p>
            <LookActions slots={slots} pieces={pieces} title={title} language={language} />{action?.(slots)}</div>
        </div>
        <div className="editor-slots">{rows.map(({ slot, label, options }) => {
          const current = inSlot(slots, slot);
          const shown = options.filter((piece) => slot !== "layer" || piece !== slots.top);
          return shown.length > 0 && <div key={slot} role="group" aria-label={label[language]}><h3>{label[language]}</h3>
            {slot === "extras" && isWhole(slots) && <div className="look-actions"><button type="button" className="look-action" disabled={!restackExtras(slots, pieces, { context, weather })} onClick={restack}>{vi ? "Đổi bộ phụ kiện" : "Try another set"}</button><button type="button" className="look-action" disabled={!slots.extras.length} onClick={() => edit({ ...slots, extras: [] })}>{vi ? "Bỏ hết" : "Take all off"}</button></div>}
            <div className="keep-strip">{shown.map((piece) => <button key={piece.id} type="button" className="keep-item" aria-pressed={current.includes(piece)} onClick={() => edit(togglePiece(slots, slot, piece))}><span className="look-tile"><ClosetImage {...photos.get(piece.id)} alt="" fallback={<PieceGlyph piece={piece} />} /></span><span>{piece.name}{piece.inWash && (vi ? " (đang giặt)" : " (in the wash)")}</span></button>)}</div></div>;
        })}</div>
      </div>
    </div>
  </dialog>;
}
