"use client";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { colorName } from "@/lib/photo-details";
import { readTaste, type ReadableStyle, type Taste } from "@/lib/wardrobe/taste";

const STYLES: Record<ReadableStyle, { vi: string; en: string }> = {
  minimalist: { vi: "tối giản", en: "minimalist" }, elegant: { vi: "thanh lịch", en: "elegant" }, casual: { vi: "thường ngày", en: "casual" },
  sporty: { vi: "thể thao", en: "sporty" }, streetwear: { vi: "đường phố", en: "streetwear" },
};

function subscribe(changed: () => void) {
  window.addEventListener("storage", changed);
  return () => window.removeEventListener("storage", changed);
}
function saved() {
  try { return localStorage.getItem("quiz_answers"); } catch { return null; }
}

/** The quiz answers as saved on this device, or null. */
export const useSavedAnswers = () => useSyncExternalStore(subscribe, saved, () => null);

/** The user's taste from the quiz or profile, or null. Stays on this device. */
export function useTaste(): Taste | null {
  const answers = useSavedAnswers();
  return useMemo(() => readTaste(answers), [answers]);
}

/** Says which quiz answers move outfits up, and where to change them. */
export function TasteNote({ taste, language }: { taste: Taste | null; language: "vi" | "en" }) {
  const vi = language === "vi";
  const parts = taste && [...taste.colors.map((hex) => colorName(hex, language)), ...taste.styles.map((style) => STYLES[style][language])];
  return <p>{parts ? (vi ? `Ưu tiên nhẹ theo gu của bạn: ${parts.join(", ")}. ` : `Slightly favors your taste: ${parts.join(", ")}. `) : (vi ? "Thêm màu và phong cách bạn thích để những bộ hợp gu lên trước. " : "Add your favorite colors and styles to see outfits in your taste first. ")}<Link href="/profile" className="inline-action">{parts ? (vi ? "Sửa gu" : "Edit") : (vi ? "Đến hồ sơ" : "Go to your profile")}</Link></p>;
}
