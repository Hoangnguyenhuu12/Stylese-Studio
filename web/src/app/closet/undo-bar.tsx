import type { ReactNode } from "react";

/** A short message with "Undo", kept in view after something was removed. Focus moves here, because the button used is gone. */
export function UndoBar({ message, language, onUndo, onDone, children }: { message: string; language: "vi" | "en"; onUndo?: () => void; onDone: () => void; children?: ReactNode }) {
  const vi = language === "vi";
  return <div className="undo-hide" role="status">{message && <div className="undo-bar" key={message}>
    <span>{message}</span>
    {children}
    {onUndo && <button type="button" className="look-action" autoFocus onClick={onUndo}>{vi ? "Hoàn tác" : "Undo"}</button>}
    <button type="button" className="look-action" onClick={onDone}>{vi ? "Đóng" : "Dismiss"}</button>
  </div>}</div>;
}
