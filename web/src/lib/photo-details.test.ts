import { describe, expect, it } from "vitest";
import { cutPixels } from "./cutout";
import { colorName, firstCategory, isPhotoFile, nameFromFile, plainName } from "./photo-details";
import { colorToHex, guessCategory, namesColor } from "./wardrobe/attributes";

describe("nameFromFile", () => {
  it.each(["IMG_1234.jpg", "IMG_20251225_101010.jpg", "DSC00012.JPG", "PXL_20251225_030201123.jpg", "z6123456789012_0a1b2c3d4e5f60718293a4b5c6d7e8f9.jpg", "WhatsApp Image 2025-12-25 at 10.10.10 (1).jpeg", "Screenshot 2025-12-25 101010.png", "received_123456789.jpeg", "FB_IMG_1735100000000.jpg", "3f2a9c1e-beef-4a5b-9c8d-1a2b3c4d5e6f.jpg", "image.png", "ảnh chụp màn hình 2025.png", "1.jpg", ""])("finds nothing in %s", (file) => expect(nameFromFile(file)).toBe(""));
  it.each([["ao-thun_trang.jpg", "Ao thun trang"], ["Quần jean xanh (2).png", "Quần jean xanh"], ["áo khoác đen.jpeg".normalize("NFD"), "Áo khoác đen"], ["black.tee.webp", "Black tee"], ["cafe.jpg", "Cafe"]])("reads %s", (file, name) => expect(nameFromFile(file)).toBe(name));
});

describe("guessCategory", () => {
  it.each([["Ao khoac den", "outerwear"], ["áo thun có mũ", "top"], ["áo dài tay", "top"], ["Áo dài lụa đỏ", "dress"], ["ao den dam", "top"], ["Chân váy xanh", "bottom"], ["Đầm hoa", "dress"], ["quan jean", "bottom"], ["Giày da nâu", "shoes"], ["Túi tote", "accessory"], ["khăn len", "accessory"], ["white dress shirt", "top"], ["Red dress", "dress"], ["đồng hồ", "accessory"], ["linh tinh", undefined]])("%s", (name, category) => expect(guessCategory(name)).toBe(category));
  it("falls back to the shape of the item", () => {
    expect([firstCategory("", 0.6), firstCategory("", 1), firstCategory("", 2), firstCategory(""), firstCategory("Áo len", 0.5)]).toEqual(["bottom", "top", "shoes", "top", "top"]);
  });
});

describe("colors", () => {
  it.each(["đen", "trắng", "kem", "be", "xám", "nâu", "đỏ", "đỏ đô", "hồng", "cam", "vàng", "tím", "xanh dương", "xanh navy", "xanh lá", "xanh rêu"])("names %s by its own color", (name) => expect(colorName(colorToHex(name)!, "vi")).toBe(name));
  it.each([["#5b7a9d", "xanh jean"], ["#26356b", "xanh navy"], ["#111827", "đen"], ["#e4e4e2", "trắng"], ["#2c2c2e", "đen"]])("names a photographed %s", (hex, name) => expect(colorName(hex, "vi")).toBe(name));
  it("makes a plain name", () => expect([plainName("top", "#f5f5f5", "vi"), plainName("shoes", "#000000", "en")]).toEqual(["Áo trắng", "Black shoes"]));
  it("reads the item's color without its ground", () => {
    const side = 60, data = new Uint8ClampedArray(side * side * 4);
    for (let i = 0; i < side * side; i++) { const x = i % side, y = (i / side) | 0; data.set(x >= 15 && x < 45 && y >= 10 && y < 50 ? [200, 20, 30, 255] : [240, 240, 240, 255], i * 4); }
    expect(cutPixels(data, side, side)).toEqual({ box: { left: 15, top: 10, width: 30, height: 40 }, hex: "#c8141e", patterned: false });
  });
});

it("accepts photos only", () => {
  expect([{ name: "a.HEIC", type: "" }, { name: "a", type: "image/png" }, { name: "a.pdf", type: "application/pdf" }].map(isPhotoFile)).toEqual([true, true, false]);
});

it("knows a named color from a fabric", () => {
  expect(["Áo đỏ", "ao den", "#112233", "Quần jean", "chinos", ""].map(namesColor)).toEqual([true, true, true, false, false, false]);
});
