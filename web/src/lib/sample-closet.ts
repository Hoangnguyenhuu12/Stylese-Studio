/** A made-up closet to try the outfit features with, before adding one's own clothes. */
import type { ClosetCategory, ClosetDraft } from "./closet-db";

const SAMPLE: [category: ClosetCategory, vi: string, en: string][] = [
  ["top", "Áo thun trắng", "White T-shirt"], ["top", "Áo thun đen", "Black T-shirt"], ["top", "Áo sơ mi xanh nhạt", "Light blue shirt"], ["top", "Áo sơ mi trắng", "White shirt"], ["top", "Áo polo xanh rêu", "Olive polo"], ["top", "Áo thể thao xám", "Gray sport top"],
  ["bottom", "Quần jean xanh", "Blue jeans"], ["bottom", "Quần kaki be", "Beige chinos"], ["bottom", "Quần tây đen", "Black dress pants"], ["bottom", "Quần short đen", "Black shorts"], ["bottom", "Quần short thể thao đen", "Black sport shorts"], ["bottom", "Chân váy nâu", "Brown skirt"],
  ["dress", "Váy liền xanh navy", "Navy dress"],
  ["outerwear", "Blazer xám", "Gray blazer"], ["outerwear", "Áo khoác gió đen", "Black windbreaker"],
  ["shoes", "Giày sneaker trắng", "White sneakers"], ["shoes", "Giày lười nâu", "Brown loafers"], ["shoes", "Giày chạy bộ đen", "Black running shoes"],
  ["accessory", "Đồng hồ đen", "Black watch"], ["accessory", "Thắt lưng nâu", "Brown belt"], ["accessory", "Túi tote be", "Beige tote bag"], ["accessory", "Vòng tay bạc", "Silver bracelet"], ["accessory", "Dây chuyền bạc", "Silver necklace"],
];

export const sampleDrafts = (language: "vi" | "en"): ClosetDraft[] => SAMPLE.map(([category, vi, en]) => ({ category, name: language === "vi" ? vi : en, color: "" }));
