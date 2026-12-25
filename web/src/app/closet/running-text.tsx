"use client";
import { useState } from "react";

/** One line of text. When it is too long, the rest slides into view while the card is hovered, focused or tapped. */
export function RunningText({ as: Tag, children }: { as: "h3" | "p"; children: string }) {
  const [tapped, setTapped] = useState(false);
  return <Tag className="running-text" data-tapped={tapped || undefined} onPointerUp={(event) => { if (event.pointerType !== "mouse") setTapped(true); }}>
    <span onAnimationEnd={() => setTapped(false)}>{children}</span>
  </Tag>;
}
