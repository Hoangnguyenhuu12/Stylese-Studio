"use client";
import { useEffect, useRef, useState } from "react";
import type { CutPin, NewPin } from "@/lib/pin-image";
import { BlobImage } from "../closet/blob-image";

export type FoundPin = CutPin & { saved: boolean };
type Props = { pins: FoundPin[]; wholes: NewPin[]; language: "vi" | "en"; onAdd: (pins: NewPin[]) => void; onClose: () => void };

/** Choose which pictures of a board screenshot to keep. */
export function CutDialog({ pins, wholes, language, onAdd, onClose }: Props) {
  const vi = language === "vi";
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const [chosen, setChosen] = useState(() => pins.map((pin) => !pin.cut && !pin.saved));
  const count = chosen.filter(Boolean).length;
  const saved = pins.filter((pin) => pin.saved).length, cut = pins.filter((pin) => pin.cut && !pin.saved).length;
  const finish = (list: NewPin[]) => { onAdd(list); dialog.current?.close(); };

  return <dialog ref={dialog} className="look-editor cut-dialog" aria-labelledby="cut-heading" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="editor-body">
      <div className="editor-heading"><h2 id="cut-heading">{vi ? "Chọn ảnh muốn giữ" : "Choose the pictures to keep"}</h2><button type="button" className="glass-button" onClick={() => dialog.current?.close()}>{vi ? "Đóng" : "Close"}</button></div>
      <p className="cut-note">{vi ? `Tìm thấy ${pins.length} ảnh trong ảnh chụp màn hình.` : `Found ${pins.length} pictures in the screenshot.`}{saved > 0 && (vi ? ` ${saved} ảnh đã có trong bảng.` : ` ${saved} already on your board.`)}{cut > 0 && (vi ? ` ${cut} ảnh bị cắt ở mép, chỉ chọn nếu vẫn thấy rõ bộ đồ.` : ` ${cut} cut off at the edge; choose those only if the outfit still shows.`)}</p>
      <ul className="cut-grid">{pins.map((pin, index) => <li key={index}><label>
        <input type="checkbox" checked={chosen[index]} onChange={(e) => setChosen(chosen.map((value, at) => at === index ? e.target.checked : value))} />
        <BlobImage blob={pin.blob} alt={vi ? `Ảnh ${index + 1}` : `Picture ${index + 1}`} />
        {(pin.saved || pin.cut) && <span className="pin-tag">{pin.saved ? (vi ? "Đã có" : "Already saved") : (vi ? "Bị cắt" : "Cut off")}</span>}
      </label></li>)}</ul>
    </div>
    <div className="guide-footer"><div className="closet-actions">
      <button type="button" className="glass-button" onClick={() => finish(wholes)}>{vi ? "Giữ nguyên ảnh chụp" : "Keep the screenshot whole"}</button>
      <button type="button" className="glass-primary" disabled={!count} onClick={() => finish(pins.filter((_, index) => chosen[index]))}>{vi ? `Thêm ${count} ảnh` : `Add ${count} ${count === 1 ? "picture" : "pictures"}`}</button>
    </div></div>
  </dialog>;
}
