"use client";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { photoOf, useClosetState } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { usePreferences } from "../components/preferences";
import { ClosetTabs } from "./closet-tabs";
import type { Label } from "./outfits/labels";

/** The closet as the matcher sees it, with the photos to show. */
export function useClosetPieces() {
  const state = useClosetState();
  const { items, wishes } = state;
  const pieces = useMemo(() => items.map(toPiece), [items]);
  const photos = useMemo(() => new Map([...wishes, ...items].map((item) => [item.id, photoOf(item)])), [items, wishes]);
  return { ...state, pieces, photos };
}

/** Heading and tabs of a closet page. The children only show once the closet is open. */
export function ClosetShell({ title, intro, children }: { title: Label; intro: Label; children: ReactNode }) {
  const { language } = usePreferences();
  const { status } = useClosetState();
  const vi = language === "vi";
  return <main className="site-shell"><div className="workspace closet-workspace">
    <div className="workspace-heading"><div><h1>{title[language]}</h1><p>{intro[language]}</p></div></div>
    <ClosetTabs language={language} />
    {status === "ready" ? children
      : status === "loading" ? <p className="storage-note" role="status">{vi ? "Đang mở tủ đồ…" : "Opening your closet…"}</p>
      : <p className="form-error" role="alert">{vi ? "Trình duyệt không mở được nơi lưu tủ đồ. Đồ của bạn chưa bị xóa. Hãy tải lại trang." : "This browser could not open the closet storage. Nothing was deleted. Reload the page."}</p>}
  </div></main>;
}

/** Shown when the closet cannot make a single outfit. */
export function TooFewPieces({ language }: { language: "vi" | "en" }) {
  const vi = language === "vi";
  return <div className="empty-closet glass-panel"><div className="empty-mark" aria-hidden="true" /><h2>{vi ? "Cần thêm vài món để phối" : "Add a few more pieces"}</h2><p>{vi ? "Thêm ít nhất một áo và một quần hoặc chân váy, hay một chiếc váy liền. Bạn cũng có thể thử với tủ đồ mẫu." : "Add at least one top and one bottom, or a dress. You can also try the sample closet."}</p><Link className="glass-button" href="/closet">{vi ? "Đến tủ đồ" : "Go to your closet"}</Link></div>;
}
