"use client";
import type { RemovedItem } from "@/lib/closet";

type Props = { removed: RemovedItem[]; language: "vi" | "en"; onUndo: (last: RemovedItem) => void; onDone: () => void };

/** Shown after deleting items; "Undo" brings them back one by one, the last first. The deleted card is gone, so focus moves here. */
export function UndoRemove({ removed, language, onUndo, onDone }: Props) {
  const vi = language === "vi";
  const last = removed.at(-1), others = removed.length - 1;
  return <div className="undo-hide" role="status">{last && <div className="undo-bar" key={last.item.id}>
    <span>{vi ? "Đã xóa: " : "Deleted: "}{last.item.name}{others > 0 && (vi ? ` và ${others} món trước đó` : ` and ${others} before it`)}</span>
    <button type="button" className="look-action" autoFocus onClick={() => onUndo(last)}>{vi ? "Hoàn tác" : "Undo"}</button>
    <button type="button" className="look-action" onClick={onDone}>{vi ? "Đóng" : "Dismiss"}</button>
  </div>}</div>;
}
