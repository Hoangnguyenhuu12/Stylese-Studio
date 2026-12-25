/** First guesses for an item from its photo and file name. The user checks them before saving. */
import type { ClosetCategory } from "./closet-db";
import { colorToHex, guessCategory } from "./wardrobe/attributes";

type Language = "vi" | "en";

/** Words that cameras, chat apps and screenshots put in file names. */
const NOISE = new Set("img image images photo photos pic picture dsc dscn dscf pxl mvimg fb whatsapp screenshot screen shot received signal zalo snapchat snap at am pm copy edited final scan download downloads untitled unnamed ảnh hình chụp màn anh chup man hinh burst cover portrait original large small thumb jpg jpeg png webp heic".split(" "));

/** A readable name from a file name, or "" when the file name says nothing, like "IMG_1234.jpg". */
export function nameFromFile(fileName: string): string {
  const words = fileName.normalize("NFC").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\(\d+\)\s*$/, "").split(/[\s_\-.,()[\]]+/).filter(Boolean);
  const telling = words.some((word) => /^\p{L}{2,}$/u.test(word) && !NOISE.has(word.toLowerCase()) && !(words.length > 1 && /^[0-9a-f]{4,}$/i.test(word) && words.some((other) => /\d/.test(other))));
  if (!telling) return "";
  const name = words.join(" ").slice(0, 100).trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Color names to choose from. Their values come from the matcher's own table. */
const COLOR_NAMES: [vi: string, en: string][] = [
  ["đen", "black"], ["trắng", "white"], ["kem", "cream"], ["be", "beige"], ["xám", "gray"], ["xám than", "charcoal"], ["nâu", "brown"], ["nâu bò", "tan"],
  ["đỏ", "red"], ["đỏ đô", "burgundy"], ["đỏ gạch", "rust"], ["hồng", "pink"], ["cam", "orange"], ["vàng", "yellow"], ["vàng mù tạt", "mustard"], ["vàng nhạt", "light yellow"],
  ["tím", "purple"], ["tím nhạt", "lilac"], ["xanh dương", "blue"], ["xanh nhạt", "sky blue"], ["xanh navy", "navy"], ["xanh lá", "green"], ["xanh cổ vịt", "forest green"], ["xanh rêu", "olive"], ["xanh ngọc", "teal"], ["xanh mint", "mint"],
];

/** CIELAB, where distance is close to how different two colors look. */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => { const v = parseInt(hex.slice(at, at + 2), 16) / 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const NAMED = [...COLOR_NAMES.map(([vi, en]) => ({ vi, en, at: lab(colorToHex(vi)!) })), { vi: "xanh jean", en: "denim blue", at: lab("#4d6c92") }];

/** The name of the closest known color. */
export function colorName(hex: string, language: Language): string {
  const at = lab(hex);
  // Lightness counts less, because a photo is often darker or lighter than the real thing.
  const distance = (named: number[]) => 0.5 * (named[0] - at[0]) ** 2 + (named[1] - at[1]) ** 2 + (named[2] - at[2]) ** 2;
  return NAMED.reduce((best, next) => (distance(next.at) < distance(best.at) ? next : best))[language];
}

const NOUNS: Record<ClosetCategory, [vi: string, en: string]> = { top: ["Áo", "top"], bottom: ["Quần", "bottoms"], dress: ["Váy liền", "dress"], outerwear: ["Áo khoác", "jacket"], shoes: ["Giày", "shoes"], accessory: ["Phụ kiện", "accessory"] };

/** A plain name for an item nobody has named yet, such as "Áo trắng". */
export function plainName(category: ClosetCategory, hex: string, language: Language): string {
  const color = colorName(hex, language);
  return language === "vi" ? `${NOUNS[category][0]} ${color}` : `${color.charAt(0).toUpperCase()}${color.slice(1)} ${NOUNS[category][1]}`;
}

/** The type named by the file, else a guess from the shape of the cut-out item: tall is trousers, wide is shoes. */
export function firstCategory(name: string, ratio?: number): ClosetCategory {
  return guessCategory(name) ?? (ratio === undefined ? "top" : ratio < 0.72 ? "bottom" : ratio > 1.5 ? "shoes" : "top");
}

export const isPhotoFile = (file: { name: string; type: string }) => /^image\//.test(file.type) || /\.(heic|heif|jpe?g|png|webp|avif)$/i.test(file.name);
