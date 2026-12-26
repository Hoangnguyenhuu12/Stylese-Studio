"use client";
import { useState } from "react";
import type { PhotoRef } from "@/lib/closet";
import { explainLook } from "@/lib/wardrobe/explain";
import type { Idea } from "@/lib/wardrobe/ideas";
import type { MatchRequest, Piece, Slots } from "@/lib/wardrobe/types";
import type { Language } from "./labels";
import { LookCard } from "./look-card";
import type { HiddenNow } from "./undo-hide";

type Props = { idea: Idea; pieces: Piece[]; photos: Map<string, PhotoRef>; language: Language; onEdit: (slots: Slots) => void; onHidden: (look: HiddenNow) => void; setting: Pick<MatchRequest, "context" | "weather"> };

/** One idea. A button goes through the look-alike pieces that would do just as well. */
export function IdeaCard({ idea: { looks }, language, onEdit, ...card }: Props) {
  const vi = language === "vi";
  const [turn, setTurn] = useState(0);
  const at = turn % looks.length;
  const { slots } = looks[at];
  const only = (slot: "top" | "bottom" | "dress") => looks.every((look) => (["top", "bottom", "dress", "layer", "over"] as const).every((other) => other === slot || look.slots[other] === slots[other]));
  const name = only("top") ? (vi ? "Áo khác" : "Another top") : only("bottom") ? (vi ? "Quần khác" : "Another bottom") : only("dress") ? (vi ? "Váy khác" : "Another dress") : (vi ? "Món tương tự" : "Similar pieces");
  const swap = looks.length > 1 && <button type="button" className="look-swap" onClick={() => setTurn((at + 1) % looks.length)} aria-label={`${name} (${at + 1}/${looks.length}): ${explainLook(slots, language).title}`}>{name} <span>{at + 1}/{looks.length}</span></button>;
  return <LookCard {...card} slots={slots} language={language} swap={swap} onEdit={() => onEdit(slots)} />;
}
