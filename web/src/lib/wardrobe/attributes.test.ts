import { describe, expect, it } from "vitest";
import type { ClosetCategory, ClosetItem } from "../closet-db";
import { colorToHex, guessAttributes, toPiece, namesPattern } from "./attributes";

const item = (name: string, category: ClosetCategory, extra: Partial<ClosetItem> = {}): ClosetItem => ({ id: "x", name, category, color: "", createdAt: "", order: 0, ...extra });

describe("type of garment", () => {
  it.each([
    ["Áo thun trắng basic", "top", "casual", "light", false],
    ["Áo thun ngắn tay", "top", "casual", "light", false],
    ["Áo dài tay cổ tròn", "top", "casual", "light", false],
    ["Áo sơ mi ngắn tay kẻ sọc", "top", "smart_casual", "light", true],
    ["ao so mi trang", "top", "smart_casual", "light", true],
    ["White T-shirt", "top", "casual", "light", false],
    ["Blue oxford shirt", "top", "smart_casual", "light", true],
    ["Áo polo Yody", "top", "smart_casual", "light", false],
    ["Áo len cổ lọ", "top", "smart_casual", "medium", false],
    ["Áo len dệt kim", "top", "smart_casual", "warm", false],
    ["Áo len mỏng", "top", "smart_casual", "medium", false],
    ["Áo hoodie nỉ", "top", "casual", "medium", false],
    ["Áo thun thể thao", "top", "athletic", "light", false],
    ["Áo hai dây", "top", "casual", "light", false],
    ["ao hai day", "top", "casual", "light", false],
    ["Quần tây đen", "bottom", "formal", "light", false],
    ["Quần jean ống rộng", "bottom", "casual", "medium", false],
    ["Quần bò", "bottom", "casual", "medium", false],
    ["Quần kaki be", "bottom", "smart_casual", "light", false],
    ["Quần short jean", "bottom", "casual", "light", false],
    ["Quần đùi thể thao", "bottom", "athletic", "light", false],
    ["Chân váy xếp ly", "bottom", "smart_casual", "light", false],
    ["Áo dài lụa đỏ", "dress", "formal", "light", false],
    ["Đầm hoa nhí", "dress", "smart_casual", "light", false],
    ["Đầm dự tiệc", "dress", "formal", "light", false],
    ["Áo khoác phao", "outerwear", "casual", "warm", false],
    ["Áo măng tô dạ", "outerwear", "smart_casual", "warm", false],
    ["Áo khoác da", "outerwear", "casual", "medium", false],
    ["ao khoac da", "outerwear", "casual", "medium", false],
    ["Áo blazer xám", "outerwear", "smart_casual", "medium", false],
    ["Áo vest nam", "outerwear", "formal", "medium", false],
    ["Áo chống nắng", "outerwear", "casual", "light", false],
    ["Giày sneaker trắng", "shoes", "casual", "light", false],
    ["Giày thể thao", "shoes", "casual", "light", false],
    ["Giày chạy bộ", "shoes", "athletic", "light", false],
    ["Giày tây", "shoes", "formal", "light", false],
    ["Giày cao gót", "shoes", "formal", "light", false],
    ["Giày loafer nâu", "shoes", "smart_casual", "light", false],
    ["Dép lê", "shoes", "casual", "light", false],
    ["Boot da cổ thấp", "shoes", "smart_casual", "medium", false],
  ] as const)("%s (%s) is %s, %s", (name, category, formality, warmth, wearableOpen) => {
    expect(guessAttributes(item(name, category))).toMatchObject({ formality, warmth, wearableOpen });
  });
});

describe("color", () => {
  it.each([
    ["đỏ", "red"], ["do", "red"], ["Áo thun đỏ", "đỏ"], ["ao thun do", "đỏ"],
    ["xanh rêu", "olive"], ["Áo khoác xanh lá", "green"], ["xanh navy", "navy"], ["xanh dương", "blue"],
    ["rượu vang", "burgundy"], ["ruou vang", "burgundy"], ["vang", "yellow"],
    ["Áo sơ mi trắng sọc xanh", "white"], ["kaki đen", "black"], ["Áo khoác có mũ màu ghi", "grey"],
    ["nâu", "brown"], ["kem", "cream"], ["be", "beige"], ["hồng", "pink"], ["tím", "purple"], ["cam", "orange"],
    ["Light blue", "blue nhạt"], ["#AABBCC", "#aabbcc"],
  ])("reads %s as %s", (text, same) => {
    expect(colorToHex(text)).toMatch(/^#[0-9a-f]{6}$/);
    expect(colorToHex(text)).toBe(colorToHex(same));
  });

  it.each(["", "Áo cổ tròn", "Áo len có cổ", "Quần dài", "do ngu", "Áo bèo", "Đồng hồ"])("finds no color in %j", (text) => {
    expect(colorToHex(text)).toBeUndefined();
  });

  it("makes đậm darker and nhạt lighter", () => {
    const light = (text: string) => parseInt(colorToHex(text)!.slice(1, 3), 16);
    expect(light("nâu đậm")).toBeLessThan(light("nâu"));
    expect(light("nâu nhạt")).toBeGreaterThan(light("nâu"));
  });

  it("prefers the color field, then the name, then the fabric, then grey", () => {
    const hex = (name: string, color = "") => guessAttributes({ name, category: "bottom", color }).colorHex;
    expect(hex("Quần trắng", "đen")).toBe(colorToHex("đen"));
    expect(hex("Quần trắng")).toBe(colorToHex("trắng"));
    expect(hex("Quần trắng", "như hình")).toBe(colorToHex("trắng"));
    expect(hex("Quần jean")).toBe(colorToHex("denim"));
    expect(hex("Quần jean", "xanh")).toBe(colorToHex("denim"));
    expect(hex("Quần jean xanh")).toBe(colorToHex("denim"));
    expect(hex("Quần jean đen")).toBe(colorToHex("đen"));
    expect(hex("Quần dài")).toBe("#8c8c8c");
  });
});

describe("toPiece", () => {
  it.each([
    ["Đồng hồ dây da", "watch"], ["Dây chuyền bạc", "necklace"], ["Vòng tay", "bracelet"], ["nhan vang", "ring"],
    ["Kính râm", "glasses"], ["Thắt lưng da", "belt"], ["Mũ lưỡi trai", "hat"], ["Balo laptop", "bag"], ["Khăn choàng", "other"],
  ])("%s is a %s", (name, kind) => {
    expect(toPiece(item(name, "accessory")).kind).toBe(kind);
  });

  it("sees patterns in names, on clothes only", () => {
    for (const name of ["Áo sơ mi kẻ sọc", "Áo hoa nhí", "ao caro do", "Áo chấm bi", "Striped shirt", "Floral blouse"]) expect(toPiece(item(name, "top")).patterned, name).toBe(true);
    for (const name of ["Áo thun trắng", "Áo màu hoa cà", "Áo thun trơn", "Áo khoác Vans", "ao van den", "Plain shirt"]) expect(toPiece(item(name, "top")).patterned, name).toBe(false);
    expect(["Áo kẻ", "Áo thun trơn", "Áo xanh"].map(namesPattern)).toEqual([true, false, undefined]);
    expect(toPiece(item("Giày hoa", "shoes")).patterned).toBe(false);
    expect(toPiece(item("Áo thun trắng", "top", { patterned: true })).patterned).toBe(true);
    expect(toPiece(item("Áo kẻ", "top", { patterned: false })).patterned).toBe(false);
  });

  it("notices details that matter for matching", () => {
    expect(toPiece(item("Quần short kaki", "bottom"))).toMatchObject({ short: true, takesBelt: true });
    expect(toPiece(item("Chân váy jean", "bottom"))).toMatchObject({ short: false, takesBelt: false });
    for (const name of ["Quần ngắn đen", "Quan ngan chay bo den", "Quần cộc"]) expect(toPiece(item(name, "bottom")).short).toBe(true);
    expect(toPiece(item("Quan dai xam", "bottom")).short).toBe(false);
    expect(toPiece(item("Short sleeve shirt", "top")).short).toBe(false);
    expect(toPiece(item("Áo khoác có mũ", "outerwear")).hooded).toBe(true);
    expect(toPiece(item("Giày vải Converse", "shoes")).rainShy).toBe(true);
    expect(toPiece(item("Sandal nhựa", "shoes")).rainShy).toBe(false);
    expect(toPiece(item("Nhẫn", "accessory", { color: "vàng" })).gold).toBe(true);
  });

  it("lets what the user chose win over the guess", () => {
    const chosen = { colorHex: "#ABCDEF", formality: "formal", warmth: "warm", wearableOpen: false, inWash: true } as const;
    expect(toPiece(item("Áo sơ mi trắng", "top", chosen))).toMatchObject({ hex: "#abcdef", formality: 4, warmth: 3, open: false, inWash: true });
    expect(toPiece(item("Áo thun", "top", { wearableOpen: true })).open).toBe(true);
    expect(toPiece(item("Quần tây", "bottom", { wearableOpen: true })).open).toBe(false);
  });
});
