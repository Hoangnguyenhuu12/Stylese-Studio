/** Reads "tối mai đi đám cưới, trời se lạnh" into the settings of the outfit matcher. Runs on this device, without AI. */
import { indexOf, read, type Words } from "./attributes";
import type { LayerChoice, Piece, WardrobeContext, Weather } from "./types";

export type Situation = { context?: WardrobeContext; weather?: Weather; layers?: LayerChoice; keep: string[] };

// Terms follow `indexOf`: "=" keeps the accents required, so "cuoi tuan" (weekend) is no wedding and "mua" (buy) no rain.
type Table<T> = [value: T | null, terms: string][];
const CONTEXT_TERMS: Table<WardrobeContext> = [
  ["wedding", "đám cưới|ăn cưới|tiệc cưới|lễ cưới|đám hỏi|=cưới|=ăn hỏi|wedding"],
  ["interview", "phỏng vấn|xin việc|interview"],
  ["office", "đi làm|công sở|văn phòng|công ty|cơ quan|=họp|gặp khách hàng|gặp đối tác|office|work|meeting"],
  ["school", "đi học|đến trường|tới trường|lên lớp|giảng đường|school|class|campus"],
  ["date", "hẹn hò|người yêu|bạn trai|bạn gái|crush|date|date night"],
  ["party", "tiệc|dạ tiệc|dự tiệc|sinh nhật|liên hoan|tất niên|party|birthday|gala"],
  ["workout", "gym|tập gym|tập luyện|tập thể dục|chạy bộ|yoga|đá bóng|đánh cầu lông|cầu lông|pickleball|thể thao|workout|running"],
  ["travel", "du lịch|đi biển|đi phượt|leo núi|sân bay|chuyến đi|travel|trip|airport|flight"],
  ["home_casual", "ở nhà|trong nhà|at home|stay home"],
  ["cafe_hangout", "cafe|cà phê|coffee|dạo phố|đi dạo|đi chơi|xem phim|đi chợ|siêu thị|mua sắm|brunch|hang out|hanging out|shopping"],
];
const WEATHER_TERMS: Table<Weather> = [
  // Air conditioning says nothing about the weather, and "drinking something cold" even less.
  [null, "máy lạnh|phòng lạnh|điều hòa lạnh|đồ lạnh|nước lạnh"],
  ["rainy", "=mưa|trời mưa|có mưa|mưa phùn|mưa to|rain|rainy|raining"],
  ["cool", "se lạnh|se se lạnh|hơi lạnh|lành lạnh|cool|chilly"],
  ["cold", "lạnh|rét|cold|freezing"],
  ["hot", "nóng|nắng|oi bức|nắng gắt|hot|sunny"],
  ["mild", "mát mẻ|trời mát|=mát|dễ chịu|ấm áp|mild|warm"],
];
const LAYER_TERMS: Table<LayerChoice> = [
  ["none", "không khoác|không áo khoác|không cần áo khoác|không cần khoác|không mặc áo khoác|no jacket|without a jacket"],
  ["two", "hai lớp|2 lớp|nhiều lớp|two layers"],
  ["one", "có áo khoác|thêm áo khoác|khoác thêm|một lớp khoác|with a jacket"],
];
const NOT = new Set(["không", "khong", "chẳng", "chang", "hết", "het", "đừng", "dung", "no", "not", "without"]);

/** The first value the text names. A longer phrase beats a shorter one inside it: "tiệc cưới" is a wedding, not a party. */
function find<T>(text: Words, table: Table<T>): T | undefined {
  const found = table.flatMap(([value, terms]) => terms.split("|").map((term) => ({ value, start: indexOf(text, term), length: term.split(" ").length }))).filter(({ start }) => start >= 0);
  return found
    .filter((one) => !found.some((other) => other.length > one.length && other.start <= one.start && other.start + other.length >= one.start + one.length))
    .filter(({ value, start }) => value !== null && !NOT.has(text.words[start - 1]))
    .sort((a, b) => a.start - b.start || b.length - a.length)[0]?.value ?? undefined;
}

function fromDegrees(value: string): Weather | undefined {
  const degrees = /(?<![\d.,-])(\d{1,2})\s*(?:°|độ|do\b)/iu.exec(value.normalize("NFC"))?.[1];
  if (!degrees) return undefined;
  const warmth = Number(degrees);
  return warmth <= 15 ? "cold" : warmth <= 21 ? "cool" : warmth <= 27 ? "mild" : "hot";
}

/** Closet items written out in full. Of two names inside each other, the longer one counts. */
function findPieces(text: Words, pieces: Piece[]): string[] {
  const named = pieces.map((piece) => ({ id: piece.id, name: read(piece.name).words.join(" ") })).filter(({ name }) => name.includes(" ") && indexOf(text, name) >= 0);
  const seen = new Set<string>();
  return named.filter(({ name }) => {
    if (seen.has(name) || named.some((other) => other.name !== name && ` ${other.name} `.includes(` ${name} `))) return false;
    seen.add(name);
    return true;
  }).map(({ id }) => id);
}

/** What a sentence says about the occasion, the weather, layers and pieces to wear. Left out: what it does not say. */
export function readSituation(value: string, pieces: Piece[] = []): Situation {
  const text = read(value);
  const weather = find(text, WEATHER_TERMS);
  return { context: find(text, CONTEXT_TERMS), weather: weather === "rainy" ? weather : fromDegrees(value) ?? weather, layers: find(text, LAYER_TERMS), keep: findPieces(text, pieces) };
}
