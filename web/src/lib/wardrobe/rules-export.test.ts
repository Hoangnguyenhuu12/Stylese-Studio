/**
 * Python reads catalog items with the same word lists and has to reach the same answers
 * (`src/outfitmatch/kb/wardrobe_adapter.py`). After changing the lists in attributes.ts, run
 * `npx vitest run rules-export -u` and then the Python tests.
 */
import { expect, it } from "vitest";
import type { ClosetCategory } from "../closet-db";
import { guessAttributes, namesCut, searchKind, toPiece, WORD_LISTS } from "./attributes";

const EXAMPLES: [ClosetCategory, name: string, color?: string][] = [
  ["top", "Áo thun nam cổ tròn", "đen"], ["top", "Áo sơ mi dài tay oxford", "xanh nhạt"], ["top", "ao so mi trang"], ["top", "Áo len cổ lọ", "kem"],
  ["top", "Áo len mỏng dệt kim", "đỏ đô"], ["top", "Áo hoodie nỉ dày", "ghi đậm"], ["top", "Áo polo thể thao", "xanh navy"], ["top", "Áo dài tay trơn"], ["top", "White T-shirt"],
  ["top", "Áo phông", "Trắng/Đen"], ["top", "do bo the thao do"], ["top", "Áo giữ nhiệt lót lông", "xám than"], ["top", "Áo kiểu lụa", "Hồng nhạt"], ["top", "Áo ba lỗ", "#AABBCC"],
  ["bottom", "Quần jean ống suông", "xanh"], ["bottom", "Quần jeans xanh"], ["bottom", "Quần jean đen"], ["bottom", "Quần tây âu dáng slim", "đen"], ["bottom", "Quần kaki"], ["bottom", "Quần tây ống suông rộng"], ["bottom", "quan jean ong rong"], ["bottom", "Quần jean skinny"],
  ["bottom", "Quần short kaki", "be"], ["bottom", "Quần đùi thể thao", "Xanh Rêu"], ["bottom", "Chân váy mini", "nâu"], ["bottom", "Quần dạ", "ghi"], ["bottom", "Quần da", "đen"],
  ["dress", "Áo dài cách tân", "đỏ"], ["dress", "Đầm dự tiệc cúp ngực", "đen"], ["dress", "Váy hoa nhí", "vàng nhạt"], ["dress", "Đầm len dáng dài"],
  ["outerwear", "Áo khoác phao siêu nhẹ", "đen"], ["outerwear", "Blazer hai hàng khuy", "be"], ["outerwear", "Áo chống nắng", "tím nhạt"], ["outerwear", "Áo măng tô dạ", "nâu bò"], ["outerwear", "Áo khoác bò"],
  ["outerwear", "Áo len cổ tròn", "xanh navy"], ["outerwear", "Áo khoác cardigan"], ["outerwear", "Áo nỉ in hình"], ["outerwear", "Ao khoac blazer nu"], ["outerwear", "Vest nữ dáng blazer"],
  ["shoes", "Giày lười da lộn", "nâu"], ["shoes", "Giày Moca Nam"], ["shoes", "Giày cao gót mũi nhọn"], ["shoes", "Giày búp bê"], ["shoes", "Giày sục mules"], ["shoes", "Giày nữ đai khóa"],
  ["shoes", "Giày sneaker", "trắng"], ["shoes", "Giày tây oxford da bò"], ["shoes", "Giày chạy bộ", "xanh dương đậm"], ["shoes", "Boots chelsea", "nâu"],
  ["accessory", "Túi xách da", "nâu"], ["accessory", "Thắt lưng", "đen"], ["accessory", "Khăn len", "xanh lá đậm"], ["accessory", "Món không tên", "lấp lánh"],
];
const lines = (rows: unknown[]) => rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n");

it("word lists for Python are up to date", async () => {
  const { colors, fabricColors, types, kinds, cuts, ...words } = WORD_LISTS;
  const parts = [
    ...Object.entries(words).map(([key, value]) => `  "${key}": ${JSON.stringify(value)}`),
    `  "colors": [\n${lines(colors)}\n  ]`, `  "fabricColors": [\n${lines(fabricColors)}\n  ]`, `  "cuts": [\n${lines(cuts)}\n  ]`,
    `  "kinds": {\n${Object.entries(kinds).map(([category, rows]) => `    "${category}": [\n${rows.map((row) => `      ${JSON.stringify(row)}`).join(",\n")}\n    ]`).join(",\n")}\n  }`,
    ...Object.entries(types).map(([category, rules]) => `  "${category}": [\n${lines(rules)}\n  ]`),
  ];
  const text = `{\n${parts.join(",\n")}\n}\n`;
  JSON.parse(text);
  await expect(text).toMatchFileSnapshot("../../../../src/outfitmatch/kb/wardrobe_rules.json");
});

it("examples for the Python test are up to date", async () => {
  const rows = EXAMPLES.map(([category, name, color = ""]) => {
    const item = { id: "x", name, category, color, createdAt: "", order: 0 };
    const { colorHex, formality, warmth, wearableOpen } = guessAttributes(item);
    return { category, name, color, colorHex, formality, warmth, wearableOpen, short: toPiece(item).short, kind: searchKind(name, category) ?? null, cut: namesCut(name) ?? null };
  });
  await expect(`[\n${lines(rows)}\n]\n`).toMatchFileSnapshot("../../../../tests/data/wardrobe_adapter_examples.json");
});
