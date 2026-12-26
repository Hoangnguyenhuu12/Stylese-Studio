"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { photoOf, readImage, setPinItems, useClosetState, type Pin } from "@/lib/closet";
import { readOutfitColors } from "@/lib/pin-image";
import { toPiece } from "@/lib/wardrobe/attributes";
import { restoreLook } from "@/lib/wardrobe/edit";
import { rebuildLooks, type Colors } from "@/lib/wardrobe/rebuild";
import { coreKey, isWhole, slotPieces } from "@/lib/wardrobe/slots";
import { CONTEXTS, WEATHERS, type Slots, type WardrobeContext, type Weather } from "@/lib/wardrobe/types";
import { ClosetImage } from "../closet/closet-image";
import { LabelSelect } from "../closet/outfits/label-select";
import { CONTEXT_LABELS, WEATHER_LABELS } from "../closet/outfits/labels";
import { LookCard } from "../closet/outfits/look-card";
import { LookEditor } from "../closet/outfits/look-editor";
import { PinShop } from "./pin-shop";

type Props = { pin: Pin; label: string; language: "vi" | "en"; onRemove: () => void; onClose: () => void };

/** One inspiration picture, with the closet outfits that come closest to its colors. */
export function PinDialog({ pin, label, language, onRemove, onClose }: Props) {
  const vi = language === "vi";
  const dialog = useRef<HTMLDialogElement>(null);
  const { items } = useClosetState();
  const [context, setContext] = useState<WardrobeContext>("cafe_hangout");
  const [weather, setWeather] = useState<Weather>("mild");
  const [colors, setColors] = useState<Colors | null>(null);
  const [editing, setEditing] = useState<Slots | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let active = true;
    const fallback = { upper: "#f2f2f2", lower: "#2b2b2d" };
    readImage(pin.imageId).then((blob) => blob ? readOutfitColors(blob) : fallback).catch(() => fallback).then((found) => { if (active) setColors(found); });
    return () => { active = false; };
  }, [pin.imageId]);

  const pieces = useMemo(() => items.map(toPiece), [items]);
  const photos = useMemo(() => new Map(items.map((item) => [item.id, photoOf(item)])), [items]);
  const rebuilt = useMemo(() => colors && rebuildLooks(pieces, { context, weather }, colors), [pieces, context, weather, colors]);
  const chosen = restoreLook(pin.itemIds, pieces);
  const chosenKey = isWhole(chosen.slots) ? coreKey(chosen.slots) : "";
  const use = (slots: Slots | null) => { setPinItems(pin.id, slots ? slotPieces(slots).map((piece) => piece.id) : []).then(() => setFailed(false), () => setFailed(true)); };
  const linkButton = (slots: Slots) => {
    const ids = slotPieces(slots).map((piece) => piece.id);
    const used = ids.length === pin.itemIds.length && ids.every((id) => pin.itemIds.includes(id));
    return <button type="button" className="look-action pin-use" disabled={!isWhole(slots)} aria-pressed={used} onClick={() => use(used ? null : slots)}>{used ? (vi ? "Đang gắn với ảnh" : "Linked to picture") : (vi ? "Gắn với ảnh này" : "Link to picture")}</button>;
  };
  const card = { pieces, photos, language };
  const others = rebuilt?.looks.filter((slots) => coreKey(slots) !== chosenKey) ?? [];
  const far = rebuilt && [rebuilt.farUpper && (vi ? "áo" : "top"), rebuilt.farLower && (vi ? "quần hoặc chân váy" : "bottom")].filter(Boolean).join(vi ? " và " : " or ");

  return <>
    <dialog ref={dialog} className="look-editor pin-dialog" aria-labelledby="pin-heading" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="editor-body">
        <div className="editor-heading"><h2 id="pin-heading">{vi ? "Dựng lại từ tủ đồ của bạn" : "Rebuild it from your closet"}</h2><button type="button" className="glass-button" onClick={() => dialog.current?.close()}>{vi ? "Đóng" : "Close"}</button></div>
        <div className="editor-columns">
          <div className="editor-look">
            <div className="pin-picture"><ClosetImage imageId={pin.imageId} alt={label} fallback="" /></div>
            {colors && <fieldset className="pin-colors"><legend>{vi ? "Màu trong ảnh" : "Colors in the picture"}</legend>
              <label className="upload-color"><input type="color" value={colors.upper} onChange={(e) => setColors({ ...colors, upper: e.target.value })} />{vi ? "Áo" : "Top"}</label>
              <label className="upload-color"><input type="color" value={colors.lower} onChange={(e) => setColors({ ...colors, lower: e.target.value })} />{vi ? "Quần / váy" : "Bottom"}</label>
              <p>{vi ? "Đoán từ ảnh. Nếu chưa đúng, bấm vào ô màu để chọn lại." : "Guessed from the picture. If one is wrong, select it to change it."}</p>
            </fieldset>}
            <button type="button" className="look-action" onClick={() => { onRemove(); dialog.current?.close(); }}>{vi ? "Xóa ảnh này" : "Delete picture"}</button>
          </div>
          <div className="pin-results">
            <div className="closet-search outfit-filters">
              <LabelSelect label={vi ? "Dịp" : "Occasion"} value={context} values={CONTEXTS} labels={CONTEXT_LABELS} language={language} onChange={setContext} />
              <LabelSelect label={vi ? "Thời tiết" : "Weather"} value={weather} values={WEATHERS} labels={WEATHER_LABELS} language={language} onChange={setWeather} />
            </div>
            {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
            {far && others.length > 0 && <p className="pin-far" role="status">{vi ? `Tủ của bạn chưa có ${far} gần với màu trong ảnh. Đây là những bộ gần nhất, và bạn có thể tìm món màu đó ở shop bên dưới.` : `Your closet has no ${far} close to the color in the picture. These are the nearest outfits; you can look for that color in shops below.`}</p>}
            {rebuilt && !others.length && !chosenKey && <p className="pin-far">{vi ? "Tủ của bạn chưa ghép được bộ nào. " : "Your closet has no full outfit for this yet. "}<Link href="/closet">{vi ? "Thêm áo và quần vào tủ đồ" : "Add a top and a bottom"}</Link></p>}
            <ul className="pin-looks">
              {chosenKey && <li key="chosen"><LookCard {...card} slots={chosen.slots} missing={chosen.missing} tag={vi ? "Bộ bạn đã gắn" : "Your linked outfit"} swap={linkButton(chosen.slots)} onEdit={() => setEditing(chosen.slots)} /></li>}
              {others.map((slots) => <li key={coreKey(slots)}><LookCard {...card} slots={slots} swap={linkButton(slots)} onEdit={() => setEditing(slots)} /></li>)}
            </ul>
            {colors && <PinShop key={`${colors.upper}${colors.lower}${context}${weather}`} colors={colors} context={context} weather={weather} language={language} />}
          </div>
        </div>
      </div>
    </dialog>
    {editing && <LookEditor initial={editing} pieces={pieces} photos={photos} context={context} weather={weather} language={language} action={linkButton} onClose={() => setEditing(null)} />}
  </>;
}
