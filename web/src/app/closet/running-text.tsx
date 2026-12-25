"use client";
import { useEffect, useRef, useState } from "react";

/** Space between the end of the text and its next round, and how fast it moves (px, px per second). */
const GAP = 40, SPEED = 45;

/** One line of text. When it is too long, it runs round in a loop while the card is hovered or focused, or after a tap until the next one. */
export function RunningText({ as: Tag, children }: { as: "h3" | "p"; children: string }) {
  const line = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  const [tapped, setTapped] = useState(false);

  useEffect(() => {
    const box = line.current!;
    // Written straight to the element: the width is only known once the page is laid out.
    const measure = () => {
      const range = document.createRange();
      range.selectNodeContents(box.firstElementChild!);
      const width = range.getBoundingClientRect().width;
      box.toggleAttribute("data-long", width > box.clientWidth + 1);
      box.style.setProperty("--run-gap", `${GAP}px`);
      box.style.setProperty("--run-time", `${((width + GAP) / SPEED).toFixed(2)}s`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, [children]);

  useEffect(() => {
    if (!tapped) return;
    const stop = (event: PointerEvent) => { if (!line.current?.contains(event.target as Node)) setTapped(false); };
    document.addEventListener("pointerdown", stop);
    return () => document.removeEventListener("pointerdown", stop);
  }, [tapped]);

  return <Tag ref={line} className="running-text" data-tapped={tapped || undefined} onPointerUp={(event) => { if (event.pointerType !== "mouse") setTapped(!tapped); }}>
    <span data-text={children}>{children}</span>
  </Tag>;
}
