/** Works out what the outfit matcher needs to know about an item from its name, type and color. */
import type { ClosetCategory, ClosetItem } from "../closet-db";
import { FORMALITIES, WARMTHS, type AccessoryKind, type Cut, type Formality, type Piece, type Warmth } from "./types";

export type Described = Pick<ClosetItem, "name" | "category" | "color">;
export type GuessedAttributes = { colorHex: string; formality: Formality; warmth: Warmth; wearableOpen: boolean; patterned: boolean };

export const UNKNOWN_COLOR = "#8c8c8c";
const DENIM = "#4d6c92";

// ---------- finding Vietnamese and English words ----------

export type Words = { words: string[]; plain: boolean };
const strip = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

export function read(value: string): Words {
  const text = value.normalize("NFC").toLowerCase();
  return { words: text.split(/[^\p{L}\p{N}]+/u).filter(Boolean), plain: strip(text) === text.normalize("NFD") };
}

/**
 * Where a phrase starts, matching whole words, or -1. Accents only become optional when the
 * whole text was typed without them, so "cổ" is never read as "có" and "tay" is not "tây".
 * A leading "=" keeps the accents required, for words that turn into another one without them.
 */
export function indexOf({ words, plain }: Words, term: string): number {
  const exact = term.startsWith("=");
  const wanted = (exact ? term.slice(1) : term).split(" ");
  const loose = plain && !exact;
  return words.findIndex((_, start) => wanted.every((word, i) => {
    const found = words[start + i];
    return found === word || (loose && found === strip(word));
  }));
}
const split = (list: string) => list.split("|");
const has = (text: Words, list: string) => split(list).some((term) => indexOf(text, term) >= 0);

// ---------- color ----------

const COLORS: [names: string, hex: string][] = [
  ["đen|black", "#1c1c1e"],
  ["trắng|white", "#f7f7f5"],
  ["trắng kem|trắng ngà|kem|cream|ivory|off white", "#f0e6d0"],
  ["be|beige|nude|màu da", "#d9c4a3"],
  ["ghi|xám|grey|gray", "#8e9094"],
  ["xám than|xám chì|ghi đậm|charcoal", "#44474c"],
  ["bạc|silver", "#c3c6ca"],
  ["nâu|brown|cà phê|coffee|socola|chocolate", "#6b4630"],
  ["nâu bò|tan|camel|nâu da bò|màu da bò", "#b07d4b"],
  ["đỏ|red", "#c3272f"],
  ["đỏ đô|đỏ rượu|đỏ rượu vang|rượu vang|đỏ mận|đỏ bordeaux|bordeaux|burgundy|maroon|wine", "#6d1f2e"],
  ["đỏ gạch|cam đất|nâu đỏ|terracotta|rust", "#a34a2f"],
  ["hồng|pink", "#ec9db4"],
  ["hồng đất|hồng khô|dusty pink", "#c08a86"],
  ["hồng phấn|hồng nhạt|hồng pastel|baby pink", "#f5cdd6"],
  ["hồng cánh sen|hồng đậm|hot pink|fuchsia", "#d6297c"],
  ["cam|orange", "#e6762b"],
  ["san hô|coral", "#f0806a"],
  ["vàng|yellow", "#efc53a"],
  ["vàng gold|vàng đồng|gold|golden", "#c9a24a"],
  ["vàng bò|vàng nâu|vàng mù tạt|mù tạt|mustard", "#c7922e"],
  ["vàng nhạt|vàng bơ|vàng kem", "#f5e6a8"],
  ["tím|purple|violet", "#7b4a9e"],
  ["tím than", "#262b48"],
  ["lavender|tím nhạt|lilac", "#c4b1dc"],
  ["xanh|xanh dương|xanh nước biển|xanh lam|xanh biển|xanh coban|blue", "#2f66b0"],
  ["xanh da trời|xanh nhạt|xanh biển nhạt|sky blue|baby blue", "#a5c8e6"],
  ["xanh navy|xanh than|xanh đen|xanh đậm|navy|navy blue", "#1f2a48"],
  ["xanh lá|xanh lá cây|xanh lục|green", "#3b7d4a"],
  ["xanh lá đậm|xanh lá cây đậm|xanh cổ vịt|forest green", "#1f4a3a"],
  ["xanh rêu|rêu|olive|xanh quân đội|xanh lính|army green", "#5d6440"],
  ["xanh ngọc|teal|turquoise", "#2a9d97"],
  ["xanh mint|mint|bạc hà|xanh bạc hà|xanh pastel", "#b4e0cf"],
  ["xanh bơ|xanh cốm|xanh nõn chuối", "#bcd07a"],
];
/** Fabrics that hint at a color. Used only when no color is named: "kaki đen" is black. */
const FABRIC_COLORS: [names: string, hex: string][] = [
  ["jean|jeans|denim|quần bò|áo bò|khoác bò|váy bò|yếm bò", DENIM],
  ["kaki|khaki|chino|chinos", "#b9a37d"],
  ["da bò", "#9a673d"],
];
const DARKER = ["đậm", "sẫm", "tối", "dark", "deep"];
const LIGHTER = ["nhạt", "sáng", "pastel", "light", "pale"];

function mix(hex: string, target: number, amount: number) {
  return "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + target * amount).toString(16).padStart(2, "0")).join("");
}

function findColor(text: Words, table: [string, string][]) {
  let best: { start: number; length: number; hex: string } | undefined;
  for (const [names, hex] of table) for (const name of split(names)) {
    const start = indexOf(text, name);
    const length = name.split(" ").length;
    // The color named first is the main one; "xanh rêu" beats plain "xanh" at the same place.
    if (start >= 0 && (!best || start < best.start || (start === best.start && length > best.length))) best = { start, length, hex };
  }
  if (!best) return undefined;
  const near = [text.words[best.start + best.length], text.words[best.start - 1]].filter(Boolean);
  const is = (list: string[]) => near.some((word) => list.includes(word) || (text.plain && list.some((entry) => strip(entry) === word)));
  if (is(DARKER)) return mix(best.hex, 0, 0.35);
  if (is(LIGHTER)) return mix(best.hex, 255, 0.5);
  return best.hex;
}

function readColor(value: string): Words {
  const text = read(value);
  if (!text.plain) return text;
  // Without accents "do" is both "đỏ" (red) and "đồ" (clothes), as in "do ngu".
  const cleaned = text.words.join(" ").replace(/\bdo (?=(ngu|bo|the|lam|boi|lot|tap|mac)\b)/g, "");
  return { ...text, words: cleaned.split(" ") };
}

/** The main color named in a text, as "#rrggbb", or undefined when it names none. */
export function colorToHex(value: string): string | undefined {
  return writtenColor(value) ?? findColor(readColor(value), FABRIC_COLORS);
}

const writtenColor = (value: string) => /#[0-9a-f]{6}(?![0-9a-f])/i.exec(value)?.[0].toLowerCase() ?? findColor(readColor(value), COLORS);

/** True when a text says what color the item is. A fabric only hints at it: jeans can be black. */
export const namesColor = (value: string) => writtenColor(value) !== undefined;

function guessColor({ name, color }: Described): string {
  const isDenim = has(read(name), FABRIC_COLORS[0][0]);
  // On jeans, plain "blue" means denim blue.
  if (isDenim && ["xanh", "blue"].includes(color.trim().normalize("NFC").toLowerCase())) return DENIM;
  if (isDenim && !colorToHex(color) && /(^|\s)(xanh|blue)$/i.test(name.trim())) return DENIM;
  return colorToHex(color) ?? colorToHex(name) ?? UNKNOWN_COLOR;
}

// ---------- kind of garment ----------

type Rule = [names: string, formality: Formality, warmth: Warmth];
const SPORT = "thể thao|tập gym|gym|yoga|chạy bộ|đá bóng|bóng đá|bóng rổ|training|running|sport|sports|workout|jersey|athletic";
const JEANS = "jean|jeans|denim|quần bò|áo bò|khoác bò|váy bò|yếm bò";
const CHINOS = "kaki|khaki|chino|chinos";

/** First match wins, so the more telling words come first. */
const RULES: Record<ClosetCategory, Rule[]> = {
  top: [
    [SPORT, "athletic", "light"],
    ["hoodie|hoodies|nỉ|sweatshirt", "casual", "medium"],
    ["cardigan|gile|ghi lê|cổ lọ|turtleneck", "smart_casual", "medium"],
    ["len|sweater|knit|jumper|pullover", "smart_casual", "warm"],
    ["giữ nhiệt|heattech|thermal", "casual", "medium"],
    ["flannel|dạ kẻ|" + JEANS, "casual", "medium"],
    ["polo", "smart_casual", "light"],
    ["thun|phông|tee|t shirt|tshirt|ba lỗ|hai dây|tank|tank top|croptop|crop top", "casual", "light"],
    ["dress shirt|tuxedo", "formal", "light"],
    ["sơ mi|somi|shirt|oxford|blouse|kiểu|lụa|silk", "smart_casual", "light"],
  ],
  bottom: [
    [SPORT + "|legging|leggings", "athletic", "light"],
    ["short|shorts|quần ngắn|quần cộc|đùi|soóc|sooc|lửng|ngố", "casual", "light"],
    ["jogger|joggers|nỉ|sweatpants", "casual", "medium"],
    ["quần tây|quần âu|tây|slacks|dress pants|suit", "formal", "light"],
    [JEANS, "casual", "medium"],
    ["nhung tăm|corduroy|len|=dạ|wool", "smart_casual", "medium"],
    [CHINOS + "|trousers|ống rộng|ống suông|culottes", "smart_casual", "light"],
    ["chân váy|váy|skirt", "smart_casual", "light"],
  ],
  dress: [
    ["dạ hội|dự tiệc|evening|cocktail|gown|cưới", "formal", "light"],
    ["len|knit|sweater", "smart_casual", "warm"],
    [JEANS + "|yếm", "casual", "medium"],
    ["thun|ngủ|mặc nhà|hai dây|đi biển|t shirt|tee|sundress", "casual", "light"],
    ["", "smart_casual", "light"],
  ],
  outerwear: [
    ["phao|puffer|lông vũ|lông cừu|parka|down jacket|béo", "casual", "warm"],
    [SPORT, "athletic", "medium"],
    ["chống nắng|áo gió|khoác gió|khoác dù|windbreaker|áo mưa|raincoat", "casual", "light"],
    ["trench|trench coat", "smart_casual", "medium"],
    ["măng tô|=dạ|coat|overcoat|wool", "smart_casual", "warm"],
    ["vest|suit|com lê|comple|tuxedo", "formal", "medium"],
    ["blazer|cardigan|gile|ghi lê|len", "smart_casual", "medium"],
    ["", "casual", "medium"],
  ],
  shoes: [
    ["chạy bộ|chạy|đá bóng|bóng đá|bóng rổ|tập gym|gym|running|training", "athletic", "light"],
    ["giày tây|oxford|derby|cao gót|gót nhọn|heels|heel|pumps|stiletto", "formal", "light"],
    ["boot|boots|bốt|chelsea", "smart_casual", "medium"],
    ["loafer|loafers|giày lười|mule|mules|búp bê|ballet|flats|giày da", "smart_casual", "light"],
  ],
  accessory: [
    ["cà vạt|nơ|tie|bow tie", "formal", "light"],
    ["khăn len|khăn choàng|găng tay|scarf|gloves|mũ len|nón len|beanie", "casual", "warm"],
    ["đồng hồ|watch|dây chuyền|vòng cổ|necklace|nhẫn|ring|thắt lưng|dây nịt|belt|clutch|túi xách|handbag|ngọc trai|pearl", "smart_casual", "light"],
  ],
};

function guessType(name: Words, category: ClosetCategory): { formality: Formality; warmth: Warmth } {
  // "Áo dài" is formal; "áo dài tay" is any top with long sleeves.
  if (has(name, "áo dài") && !has(name, "áo dài tay") && (category === "dress" || category === "top")) return { formality: "formal", warmth: "light" };
  const rule = RULES[category].find(([names]) => !names || has(name, names));
  let warmth = WARMTHS.indexOf(rule?.[2] ?? "light");
  if (category !== "shoes" && category !== "accessory") {
    if (has(name, THIN)) warmth -= 1;
    if (has(name, THICK)) warmth += 1;
  }
  return { formality: rule?.[1] ?? "casual", warmth: WARMTHS[Math.max(0, Math.min(2, warmth))] };
}

const OPENS = "sơ mi|somi|flannel|cardigan|gile|ghi lê|oxford|button up";
const SHORT = "short|shorts|quần ngắn|quần cộc|đùi|soóc|sooc|lửng|ngố|váy ngắn|mini|miniskirt";
/** Kept apart in a catalog search: a skirt is no answer to trousers, nor sandals to sneakers. */
const SKIRT = "váy|skirt|skirts";
const SANDAL = "sandal|sandals|xăng đan|dép|guốc|slides|flip flops";
const KNITWEAR = "len|cardigan|gile|ghi lê|sweater|knit|dệt kim";
/**
 * Kinds a catalog search never mixes up: a sweater is no answer to a blazer, nor heels to loafers.
 * First match wins. An empty list takes whatever is left; without one the kind stays unknown.
 * Only for searching: this is not the item subtype vocabulary, which has not been agreed on.
 */
const SEARCH_KINDS: Partial<Record<ClosetCategory, [kind: string, names: string][]>> = {
  // Other tops stay unknown, so only a search for a sweater is narrowed.
  top: [["knitwear", KNITWEAR]],
  outerwear: [
    ["blazer", "blazer|vest|suit|suits|com lê|comple|tuxedo"],
    ["sweatshirt", "hoodie|hoodies|sweatshirt|áo nỉ|bộ nỉ"],
    ["knitwear", KNITWEAR],
    ["jacket", ""],
  ],
  shoes: [
    ["heels", "cao gót|gót nhọn|gót vuông|gót kim|heels|heel|pumps|stiletto"],
    ["boots", "boot|boots|bốt|chelsea"],
    ["loafers", "loafer|loafers|giày lười|moca|mocasin|moccasin|mocassin|slip on|slipon"],
    ["mules", "mule|mules|sục|clog|clogs"],
    ["flats", "búp bê|ballet|flats"],
    ["sneakers", "sneaker|sneakers|giày vải|canvas|pickleball|tennis|jogging|chạy|bóng chuyền|cầu lông|" + SPORT],
    ["dress-shoes", "giày tây|oxford|derby|monkstrap|monkstraps|giày da"],
  ],
};
/**
 * How close a garment sits to the body. The word named first decides, and the longest at that place:
 * "suông rộng" is loose, "suông" alone is not. "ôm" and "rộng" only count next to a word for the cut,
 * since cuffs hug the wrist and necklines are wide.
 */
const CUTS: [cut: Cut, names: string][] = [
  ["slim", "slim|slimfit|skinny|bodycon|ôm sát|ôm body|ôm dáng|dáng ôm|form ôm|phom ôm|fit ôm|dáng slim|form dáng ôm|phom dáng ôm"],
  ["regular", "regular|straight|suông|xuông|dáng vừa|ống đứng|ống thẳng|dáng đứng|dáng thẳng"],
  ["loose", "oversize|oversized|over size|over sized|boxy|relaxed|loose|baggy|wide leg|suông rộng|xuông rộng|suông thụng|dáng rộng|form rộng|phom rộng|fit rộng|ống rộng|ống quần rộng|form áo rộng|phom áo rộng|ống loe rộng"],
];
const THIN = "mỏng|thin|lightweight";
const THICK = "=dày|lót lông|lót nỉ|thick|fleece";
/**
 * The word lists the server needs to read catalog items the same way. `rules-export.test.ts` keeps
 * `src/outfitmatch/kb/wardrobe_rules.json` equal to them.
 */
export const WORD_LISTS = { denim: DENIM, darker: DARKER, lighter: LIGHTER, opens: OPENS, short: SHORT, skirt: SKIRT, sandal: SANDAL, thin: THIN, thick: THICK, colors: COLORS, fabricColors: FABRIC_COLORS, types: RULES, kinds: SEARCH_KINDS, cuts: CUTS };

/** The cut a name speaks of, or undefined when it does not say. */
export function namesCut(name: string): Cut | undefined {
  const text = read(name);
  let best: { start: number; length: number; cut: Cut } | undefined;
  for (const [cut, names] of CUTS) for (const term of split(names)) {
    const start = indexOf(text, term), length = term.split(" ").length;
    if (start >= 0 && (!best || start < best.start || (start === best.start && length > best.length))) best = { start, length, cut };
  }
  return best?.cut;
}
export const isSkirt = (name: string) => has(read(name), SKIRT);
export const isSandal = (name: string) => has(read(name), SANDAL);
/** Which of `KINDS` a name belongs to, or undefined when it does not say. */
export function searchKind(name: string, category: ClosetCategory): string | undefined {
  const text = read(name);
  return SEARCH_KINDS[category]?.find(([, names]) => !names || has(text, names))?.[0];
}
const PATTERN = "họa tiết|hoạ tiết|hoa|kẻ|sọc|caro|ca rô|chấm bi|in hình|da báo|rằn ri|=vằn|loang|thổ cẩm|floral|flowers|stripe|stripes|striped|plaid|check|checked|checkered|gingham|tartan|flannel|polka|polka dot|leopard|zebra|camo|paisley|print|printed|patterned|tie dye";
/** Says there is no pattern, or names a color after a flower. */
const NO_PATTERN = "trơn|không họa tiết|không hoạ tiết|màu hoa|hoa cà|hoa đào|plain|solid";
const saysPattern = (name: Words) => (has(name, NO_PATTERN) ? false : has(name, PATTERN) || undefined);
/** Whether the name says the item is patterned or plain. Undefined when it says neither. */
export const namesPattern = (name: string) => saysPattern(read(name));
const canOpen = (name: Words) => has(name, OPENS) || (has(name, "shirt") && !has(name, "t shirt"));

/** Patterns on shoes and accessories are too small to clash. */
export const isClothing = (category: ClosetCategory) => category !== "shoes" && category !== "accessory";

export function guessAttributes(item: Described): GuessedAttributes {
  const name = read(item.name);
  return { ...guessType(name, item.category), colorHex: guessColor(item), wearableOpen: item.category === "top" && canOpen(name), patterned: isClothing(item.category) && saysPattern(name) === true };
}

/** First match wins: "áo khoác" before "áo", and clothes before accessories, so "áo có mũ" is no hat. */
const CATEGORY_WORDS: [ClosetCategory, string][] = [
  ["outerwear", "khoác|blazer|jacket|coat|trench|overcoat|măng tô|windbreaker|parka|puffer|áo gió|áo phao|áo vest|áo dạ|bomber"],
  ["top", "áo dài tay|dress shirt"],
  ["dress", "áo dài|váy liền|đầm liền|váy đầm|shirt dress|sundress|gown"],
  ["top", "áo|sơ mi|somi|shirt|tshirt|tee|blouse|hoodie|sweater|sweatshirt|polo|cardigan|tank top|croptop|crop top|top"],
  ["bottom", "quần|chân váy|skirt|jean|jeans|pants|trousers|shorts|short|chino|chinos|legging|leggings|jogger|joggers"],
  ["shoes", "giày|dép|sandal|sandals|sneaker|sneakers|shoe|shoes|boot|boots|bốt|loafer|loafers|heels|cao gót"],
  ["dress", "váy|đầm|dress|yếm"],
];

/** The type of item a name speaks of, or undefined when it does not say. */
export function guessCategory(value: string): ClosetCategory | undefined {
  const name = read(value);
  return CATEGORY_WORDS.find(([, names]) => has(name, names))?.[0]
    ?? (has(name, "khăn|cà vạt|nơ|tie|scarf|tất|vớ|socks|găng tay|gloves") || KINDS.some(([, names]) => has(name, names)) ? "accessory" : undefined);
}

const KINDS: [AccessoryKind, string][] = [
  ["watch", "đồng hồ|watch|smartwatch"],
  ["necklace", "dây chuyền|vòng cổ|necklace|pendant|chain|choker"],
  ["bracelet", "vòng tay|lắc tay|lắc|vòng|bracelet|bangle|cuff"],
  ["ring", "nhẫn|ring|rings"],
  ["glasses", "kính|mắt kính|glasses|sunglasses|shades"],
  ["belt", "thắt lưng|dây nịt|dây lưng|nịt|belt"],
  ["bag", "túi|balo|ba lô|cặp|ví|bag|handbag|tote|backpack|clutch|purse"],
  ["hat", "mũ|nón|hat|cap|beanie"],
];

export function toPiece(item: ClosetItem): Piece {
  const name = read(item.name);
  const guess = guessAttributes(item);
  const { category } = item;
  const bottom = category === "bottom";
  return {
    id: item.id,
    name: item.name,
    category,
    hex: (/^#[0-9a-f]{6}$/i.test(item.colorHex ?? "") ? item.colorHex! : guess.colorHex).toLowerCase(),
    warmth: WARMTHS.indexOf(item.warmth ?? guess.warmth) + 1,
    formality: FORMALITIES.indexOf(item.formality ?? guess.formality) + 1,
    open: category === "top" && (item.wearableOpen ?? guess.wearableOpen),
    short: bottom && has(name, SHORT),
    hooded: (category === "top" || category === "outerwear") && has(name, "hoodie|hoodies|hood|hooded|có mũ|có nón|liền mũ"),
    patterned: isClothing(category) && (item.patterned ?? guess.patterned),
    takesBelt: bottom && has(name, JEANS + "|" + CHINOS) && !has(name, "váy|skirt"),
    rainShy: category === "shoes" && !has(name, "nhựa|cao su|rubber|chống nước|waterproof") && has(name, "vải|canvas|converse|vans|da lộn|suede|nubuck|nhung|espadrille|sandal|sandals|xăng đan"),
    kind: (category === "accessory" && KINDS.find(([, names]) => has(name, names))?.[0]) || "other",
    gold: category === "accessory" && [name, read(item.color)].some((text) => has(text, "vàng|gold|golden|mạ vàng")),
    inWash: Boolean(item.inWash),
  };
}
