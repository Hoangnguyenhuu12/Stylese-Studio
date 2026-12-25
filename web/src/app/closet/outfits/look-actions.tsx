"use client";
import { useState } from "react";
import { hideLook, removeLook, removeWear, saveLook, setWear, unhideLook, useClosetState } from "@/lib/closet";
import { restoreLook } from "@/lib/wardrobe/edit";
import { coreKey, isWhole, slotPieces } from "@/lib/wardrobe/slots";
import type { Piece, Slots } from "@/lib/wardrobe/types";
import { localDate } from "@/lib/wardrobe/wear";
import type { Language } from "./labels";
import type { HiddenNow } from "./undo-hide";

const sameItems = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** Save an outfit and mark it as worn today. An outfit is named by its clothes, not its shoes or accessories. */
export function LookActions({ slots, pieces, title, language, onEdit, onHidden }: { slots: Slots; pieces: Piece[]; title: string; language: Language; onEdit?: () => void; onHidden?: (look: HiddenNow) => void }) {
  const vi = language === "vi";
  const { looks, wears, hidden } = useClosetState();
  const [failed, setFailed] = useState(false);
  const today = localDate();
  const key = coreKey(slots);
  const ids = slotPieces(slots).map((piece) => piece.id);
  const saved = looks.find((look) => look.id === key);
  const isHidden = hidden.some((look) => look.id === key);
  const wornToday = wears.find((wear) => wear.date === today);
  const isWorn = Boolean(wornToday && coreKey(restoreLook(wornToday.itemIds, pieces).slots) === key);
  // In the editor, new shoes or accessories can be stored over the saved version.
  const canUpdate = !onEdit && saved && !sameItems(saved.itemIds, ids);
  const canUpdateWorn = !onEdit && isWorn && !sameItems(wornToday!.itemIds, ids);

  function run(change: Promise<unknown>) { change.then(() => setFailed(false), () => setFailed(true)); }
  return <div className="look-actions">
    <button type="button" className="look-action" disabled={!isWhole(slots)} aria-pressed={Boolean(saved)} aria-label={`${vi ? "Lưu bộ" : "Save outfit"}: ${title}`} onClick={() => run(saved ? removeLook(key) : saveLook(key, ids))}>{saved ? (vi ? "Đã lưu" : "Saved") : (vi ? "Lưu" : "Save")}</button>
    <button type="button" className="look-action" disabled={!isWhole(slots)} aria-pressed={isWorn} aria-label={`${vi ? "Mặc hôm nay" : "Wear today"}: ${title}`} onClick={() => run(isWorn ? removeWear(today) : setWear(today, ids))}>{isWorn ? (vi ? "Đang mặc hôm nay" : "Wearing today") : (vi ? "Mặc hôm nay" : "Wear today")}</button>
    {onEdit && <button type="button" className="look-action" aria-label={`${vi ? "Đổi món" : "Change pieces"}: ${title}`} onClick={onEdit}>{vi ? "Đổi món" : "Change"}</button>}
    {isHidden ? <button type="button" className="look-action" aria-label={`${vi ? "Gợi ý lại" : "Suggest again"}: ${title}`} onClick={() => run(unhideLook(key))}>{vi ? "Gợi ý lại" : "Suggest again"}</button>
      : onHidden && <button type="button" className="look-action" aria-label={`${vi ? "Ẩn bộ" : "Hide outfit"}: ${title}`} onClick={() => run(hideLook(key, ids).then(() => onHidden({ key, title })))}>{vi ? "Ẩn" : "Hide"}</button>}
    {(canUpdate || canUpdateWorn) && <button type="button" className="look-action" onClick={() => run(Promise.all([canUpdate && saveLook(key, ids), canUpdateWorn && setWear(today, ids)]))}>{vi ? "Cập nhật giày, phụ kiện" : "Update shoes and accessories"}</button>}
    {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
  </div>;
}
