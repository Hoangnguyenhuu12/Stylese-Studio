"use client";
import { unhideLook } from "@/lib/closet";
import type { Language } from "./labels";

export type HiddenNow = { key: string; title: string };

/** Shown right after hiding an outfit. The hidden card is gone, so focus moves here. */
export function UndoHide({ hidden, language, onDone }: { hidden: HiddenNow | null; language: Language; onDone: () => void }) {
  const vi = language === "vi";
  return <div className="undo-hide" role="status">{hidden && <div className="undo-bar" key={hidden.key}>
    <span>{vi ? "Đã ẩn bộ: " : "Hidden: "}{hidden.title}</span>
    <button type="button" className="look-action" autoFocus onClick={() => { unhideLook(hidden.key).then(onDone, () => undefined); }}>{vi ? "Hoàn tác" : "Undo"}</button>
    <button type="button" className="look-action" onClick={onDone}>{vi ? "Đóng" : "Dismiss"}</button>
  </div>}</div>;
}
