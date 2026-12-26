import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import * as db from "./closet-db";
import { searchItems } from "./closet";
import { fitWithin } from "./image";
import { sampleDrafts } from "./sample-closet";
import { ratingId, type Rating } from "./wardrobe/rating";

const legacy = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => legacy.get(key) ?? null,
  setItem: (key: string, value: string) => { legacy.set(key, value); },
} as Storage;

const PIXEL = "data:image/png;base64,iVBORw0KGgo=";
const shirt = { id: "a", name: "Áo sơ mi trắng", category: "top", color: "trắng", image: PIXEL, folderId: "f1", createdAt: "2026-01-01T00:00:00.000Z" };
const jeans = { id: "b", name: "Quần jean", category: "bottom", color: "xanh đậm", createdAt: "2026-01-01T00:00:00.000Z" };
function saveLegacy(items: unknown[], folders: unknown[] = [{ id: "f1", name: "Đi làm" }]) {
  legacy.set(db.LEGACY_ITEMS_KEY, JSON.stringify(items));
  legacy.set(db.LEGACY_FOLDERS_KEY, JSON.stringify(folders));
}
async function countImages() {
  await db.closeClosetDb();
  return new Promise<number>((resolve, reject) => {
    const open = indexedDB.open("stylese-closet");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const count = open.result.transaction("images").objectStore("images").count();
      count.onsuccess = () => { open.result.close(); resolve(count.result); };
    };
  });
}

beforeEach(async () => {
  await db.closeClosetDb();
  globalThis.indexedDB = new IDBFactory();
  legacy.clear();
});

describe("moving the old closet", () => {
  it("keeps every item, folder, photo and the order", async () => {
    saveLegacy([shirt, jeans]);
    await db.migrateLegacyCloset();
    const { items, folders } = await db.readCloset();
    expect(items.map((item) => item.id)).toEqual(["a", "b"]);
    expect(items[0]).toMatchObject({ name: shirt.name, category: "top", color: "trắng", folderId: "f1", createdAt: shirt.createdAt });
    expect(folders).toMatchObject([{ id: "f1", name: "Đi làm" }]);
    const photo = await db.readImage(items[0].imageId!);
    expect(photo?.type).toBe("image/png");
    expect(new Uint8Array(await photo!.arrayBuffer())).toEqual(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(items[1].imageId).toBeUndefined();
  });

  it("runs once, so nothing is doubled and deleted items stay deleted", async () => {
    saveLegacy([shirt, jeans]);
    await Promise.all([db.migrateLegacyCloset(), db.migrateLegacyCloset()]);
    expect((await db.readCloset()).items).toHaveLength(2);
    expect(await countImages()).toBe(1);
    await db.removeItem("a");
    await db.migrateLegacyCloset();
    expect((await db.readCloset()).items.map((item) => item.id)).toEqual(["b"]);
  });

  it("leaves the old copy as a backup, minus items deleted later", async () => {
    saveLegacy([shirt, jeans]);
    await db.migrateLegacyCloset();
    expect(JSON.parse(legacy.get(db.LEGACY_ITEMS_KEY)!)).toEqual([shirt, jeans]);
    await db.removeItem("a");
    expect(JSON.parse(legacy.get(db.LEGACY_ITEMS_KEY)!)).toEqual([jeans]);
  });

  it("keeps damaged entries instead of dropping or overwriting them", async () => {
    saveLegacy([shirt, { ...jeans, id: "a", category: "hat", image: "data:image/png;base64,@@" }, null]);
    await db.migrateLegacyCloset();
    const { items } = await db.readCloset();
    expect(items.map((item) => item.name)).toEqual([shirt.name, jeans.name]);
    expect(items[1]).toMatchObject({ category: "accessory", imageId: undefined });
  });

  it("tries again next time when the old data cannot be read", async () => {
    legacy.set(db.LEGACY_ITEMS_KEY, "{broken");
    await expect(db.migrateLegacyCloset()).rejects.toThrow();
    saveLegacy([jeans]);
    await db.migrateLegacyCloset();
    expect((await db.readCloset()).items).toHaveLength(1);
  });
});

describe("changing the closet", () => {
  const draft = { name: "Áo thun", category: "top" as const, color: "đen", folderId: undefined };
  const photo = (text: string) => new Blob([text], { type: "image/png" });

  it("edits the text and keeps the photo", async () => {
    const item = await db.addItem(draft, photo("one"));
    await db.updateItem(item.id, { name: "Áo polo", color: "xám" });
    expect((await db.readCloset()).items[0]).toEqual({ ...item, name: "Áo polo", color: "xám" });
    expect(await (await db.readImage(item.imageId!))!.text()).toBe("one");
  });

  it("replaces, removes and cleans up photos", async () => {
    const item = await db.addItem(draft, photo("one"));
    await db.updateItem(item.id, {}, photo("two"));
    const [replaced] = (await db.readCloset()).items;
    expect(await (await db.readImage(replaced.imageId!))!.text()).toBe("two");
    expect(await countImages()).toBe(1);
    await db.updateItem(item.id, {}, null);
    expect((await db.readCloset()).items[0].imageId).toBeUndefined();
    expect(await countImages()).toBe(0);
  });

  it("does not bring back an item deleted elsewhere", async () => {
    const item = await db.addItem(draft);
    await db.removeItem(item.id);
    await expect(db.updateItem(item.id, { name: "x" }, photo("x"))).rejects.toThrow();
    expect((await db.readCloset()).items).toEqual([]);
    expect(await countImages()).toBe(0);
  });

  it("brings a deleted item back as it was, photos and place included", async () => {
    const first = await db.addItem(draft, photo("cut"), photo("whole"));
    await db.addItem({ ...draft, name: "Sau" });
    const before = await db.readCloset();
    const removed = await db.removeItem(first.id);
    expect(await countImages()).toBe(0);
    await db.restoreItem(removed!);
    await db.restoreItem(removed!);
    expect(await db.readCloset()).toEqual(before);
    expect(await countImages()).toBe(2);
    expect(await (await db.readImage(first.originalImageId!))!.text()).toBe("whole");
    expect(await db.removeItem("nobody")).toBeUndefined();
  });

  it("does not undo over an item that is already back", async () => {
    const item = await db.addItem(draft);
    const file = await db.exportCloset();
    const removed = await db.removeItem(item.id);
    await db.importCloset(file);
    await db.updateItem(item.id, { name: "Tên mới" });
    await db.restoreItem(removed!);
    expect((await db.readCloset()).items.map(({ name }) => name)).toEqual(["Tên mới"]);
  });

  it("keeps items when their folder is deleted", async () => {
    const folder = await db.addFolder("Đi chơi");
    await db.addItem({ ...draft, folderId: folder.id });
    await db.renameFolder(folder.id, "Du lịch");
    expect((await db.readCloset()).folders[0].name).toBe("Du lịch");
    await db.removeFolder(folder.id);
    const { items, folders } = await db.readCloset();
    expect([items.length, folders.length]).toEqual([1, 0]);
  });
});

describe("search", () => {
  it.each([
    ["ao so mi", "", ["a"]],
    ["ĐẬM quần", "", ["b"]],
    ["dam", "", ["b"]],
    ["di lam", "", ["a"]],
    ["shoes", "", []],
    ["", "bottom", ["b"]],
    ["trang", "bottom", []],
  ] as const)("finds %j in category %j", async (query, category, expected) => {
    saveLegacy([shirt, jeans]);
    await db.migrateLegacyCloset();
    const { items, folders } = await db.readCloset();
    expect(searchItems(items, folders, query, category).map((item) => item.id)).toEqual(expected);
  });
});

describe("backup file", () => {
  const draft = { name: "Áo thun", category: "top" as const, color: "đen", folderId: undefined };
  async function freshBrowser() { await db.closeClosetDb(); globalThis.indexedDB = new IDBFactory(); }
  const backup = (data: object) => new Blob([JSON.stringify({ format: "stylese-closet", version: 1, folders: [], items: [], ...data })]);

  it("restores an identical closet on another device", async () => {
    saveLegacy([shirt, jeans]);
    await db.migrateLegacyCloset();
    const before = await db.readCloset();
    const file = await db.exportCloset();
    await freshBrowser();
    expect(await db.importCloset(file)).toEqual({ added: 2, existing: 0, unreadable: 0, photosLost: 0, looks: 0, wears: 0, hidden: 0, ratings: 0, pins: 0, wishes: 0, plans: 0, shop: 0 });
    const after = await db.readCloset();
    const withoutPhotoId = (items: db.ClosetItem[]) => items.map((item) => ({ ...item, imageId: Boolean(item.imageId) }));
    expect(withoutPhotoId(after.items)).toEqual(withoutPhotoId(before.items));
    expect(after.folders).toEqual(before.folders);
    const photo = await db.readImage(after.items[0].imageId!);
    expect(new Uint8Array(await photo!.arrayBuffer())).toEqual(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]));
  });

  it("keeps photos larger than one encoding chunk intact", async () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256);
    await db.addItem(draft, new Blob([bytes], { type: "image/webp" }));
    const file = await db.exportCloset();
    await freshBrowser();
    await db.importCloset(file);
    const [item] = (await db.readCloset()).items;
    const photo = await db.readImage(item.imageId!);
    expect(photo!.type).toBe("image/webp");
    expect(new Uint8Array(await photo!.arrayBuffer())).toEqual(bytes);
  });

  it("keeps the matching details", async () => {
    const details = { colorHex: "#aabbcc", formality: "formal", warmth: "warm", wearableOpen: false, patterned: true, inWash: true } as const;
    await db.addItem({ ...draft, ...details });
    const file = await db.exportCloset();
    await freshBrowser();
    await db.importCloset(file);
    expect((await db.readCloset()).items[0]).toMatchObject(details);
  });

  it("drops matching details it does not know", async () => {
    await db.importCloset(backup({ items: [{ ...jeans, colorHex: "red", formality: "Formal", warmth: 3, wearableOpen: "yes", patterned: "yes", inWash: 1 }] }));
    const [item] = (await db.readCloset()).items;
    expect(item.name).toBe(jeans.name);
    for (const key of ["colorHex", "formality", "warmth", "wearableOpen", "patterned", "inWash"] as const) expect(item[key]).toBeUndefined();
  });

  it("adds only what is missing and never changes current items", async () => {
    const kept = await db.addItem(draft);
    const deleted = await db.addItem({ ...draft, name: "Áo len" });
    const file = await db.exportCloset();
    await db.updateItem(kept.id, { name: "Tên mới" });
    await db.removeItem(deleted.id);
    await db.addItem({ ...draft, name: "Mua sau" });
    expect(await db.importCloset(file)).toMatchObject({ added: 1, existing: 1 });
    expect((await db.readCloset()).items.map((item) => item.name)).toEqual(["Tên mới", "Mua sau", "Áo len"]);
    expect(await db.importCloset(file)).toMatchObject({ added: 0, existing: 2 });
  });

  it("puts items in a folder of the same name instead of making a second one", async () => {
    const folder = await db.addFolder("Đi làm");
    await db.importCloset(backup({ folders: [{ id: "other", name: "đi LÀM" }], items: [{ ...jeans, folderId: "other" }] }));
    const { items, folders } = await db.readCloset();
    expect(folders).toHaveLength(1);
    expect(items[0].folderId).toBe(folder.id);
  });

  it("reports damaged entries and photos", async () => {
    const items = [null, { id: "x" }, { ...jeans, image: "data:text/html;base64,PGI+" }];
    expect(await db.importCloset(backup({ items }))).toEqual({ added: 1, existing: 0, unreadable: 2, photosLost: 1, looks: 0, wears: 0, hidden: 0, ratings: 0, pins: 0, wishes: 0, plans: 0, shop: 0 });
    expect(await countImages()).toBe(0);
  });

  it.each(["{broken", "null", "[]", '{"format":"other","version":1,"items":[]}', '{"format":"stylese-closet","version":2,"items":[],"folders":[]}', '{"format":"stylese-closet","version":1}'])("rejects %s and leaves the closet alone", async (content) => {
    await db.addItem(draft);
    await expect(db.importCloset(new Blob([content]))).rejects.toThrow();
    expect((await db.readCloset()).items).toHaveLength(1);
  });
});

describe("photo size", () => {
  it.each([
    [4000, 3000, 1200, 900],
    [3000, 4000, 900, 1200],
    [800, 600, 800, 600],
    [12000, 5, 1200, 1],
  ])("fits %i × %i into %i × %i", (width, height, w, h) => {
    expect(fitWithin(width, height)).toEqual({ width: w, height: h });
  });
});

describe("saved outfits and wear log", () => {
  it("saves once per outfit and keeps one entry per day", async () => {
    await db.saveLook("a||b", ["a", "b"]);
    await db.saveLook("a||b", ["a", "b", "shoes"]);
    await db.setWear("2026-12-24", ["a", "b"]);
    await db.setWear("2026-12-25", ["a", "b"]);
    await db.setWear("2026-12-25", ["c"]);
    const { looks, wears } = await db.readCloset();
    expect(looks).toMatchObject([{ id: "a||b", itemIds: ["a", "b", "shoes"] }]);
    expect(wears).toEqual([{ date: "2026-12-25", itemIds: ["c"] }, { date: "2026-12-24", itemIds: ["a", "b"] }]);
    await db.removeLook("a||b");
    await db.removeWear("2026-12-25");
    expect(await db.readCloset()).toMatchObject({ looks: [], wears: [{ date: "2026-12-24" }] });
  });

  it("travels in the backup without replacing what is already there", async () => {
    await db.saveLook("a||b", ["a", "b"]);
    await db.setWear("2026-12-24", ["a", "b"]);
    const file = await db.exportCloset();
    await db.closeClosetDb();
    globalThis.indexedDB = new IDBFactory();
    await db.setWear("2026-12-24", ["mine"]);
    expect(await db.importCloset(file)).toMatchObject({ looks: 1, wears: 0 });
    expect(await db.readCloset()).toMatchObject({ looks: [{ id: "a||b" }], wears: [{ itemIds: ["mine"] }] });
  });

  it("hides an outfit without touching its saved copy, and carries it in the backup", async () => {
    await db.saveLook("a||b", ["a", "b"]);
    await db.hideLook("a||b", ["a", "b"]);
    await db.hideLook("a||b", ["a", "b"]);
    const file = await db.exportCloset();
    expect(await db.readCloset()).toMatchObject({ looks: [{ id: "a||b" }], hidden: [{ id: "a||b", itemIds: ["a", "b"] }] });
    await db.unhideLook("a||b");
    expect(await db.readCloset()).toMatchObject({ looks: [{ id: "a||b" }], hidden: [] });
    expect(await db.importCloset(file)).toMatchObject({ looks: 0, hidden: 1 });
  });

  it("opens a version 2 closet and keeps saved outfits", async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("stylese-closet", 2);
      open.onupgradeneeded = () => {
        for (const name of ["images", "meta"]) open.result.createObjectStore(name);
        for (const name of ["items", "folders"]) open.result.createObjectStore(name, { keyPath: "id" });
        open.result.createObjectStore("wears", { keyPath: "date" });
        open.result.createObjectStore("looks", { keyPath: "id" }).put({ id: "a||b", itemIds: ["a", "b"], createdAt: "2026-12-25" });
      };
      open.onsuccess = () => { open.result.close(); resolve(); };
      open.onerror = () => reject(open.error);
    });
    await db.hideLook("x||y", ["x", "y"]);
    expect(await db.readCloset()).toMatchObject({ looks: [{ id: "a||b" }], hidden: [{ id: "x||y" }] });
  });

  it("drops damaged entries from a backup", async () => {
    const looks = [{ id: "", itemIds: ["a"] }, { id: "x", itemIds: [1, null] }, { id: "ok", itemIds: ["a", "a", 3] }];
    const wears = [{ date: "yesterday", itemIds: ["a"] }, { date: "2026-12-20", itemIds: ["a"] }];
    const file = new Blob([JSON.stringify({ format: "stylese-closet", version: 1, items: [], folders: [], looks, wears })]);
    expect(await db.importCloset(file)).toMatchObject({ looks: 1, wears: 1 });
    expect((await db.readCloset()).looks[0].itemIds).toEqual(["a"]);
  });

  it("opens a closet made by the previous version and keeps its items", async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("stylese-closet", 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore("items", { keyPath: "id" }).put({ ...jeans, order: 0 });
        open.result.createObjectStore("folders", { keyPath: "id" });
        open.result.createObjectStore("images");
        open.result.createObjectStore("meta");
      };
      open.onsuccess = () => { open.result.close(); resolve(); };
      open.onerror = () => reject(open.error);
    });
    await db.saveLook("a||b", ["a", "b"]);
    expect(await db.readCloset()).toMatchObject({ items: [{ name: jeans.name }], looks: [{ id: "a||b" }] });
  });
});

describe("cutouts and their originals", () => {
  const draft = { name: "Áo", category: "top" as const, color: "" };
  const blob = (text: string) => new Blob([text], { type: "image/webp" });
  const read = async (id?: string) => (await db.readImage(id!))?.text();

  it("keeps the full photo next to the cutout and cleans up both", async () => {
    const { id } = await db.addItem(draft, blob("cut"), blob("full"));
    const [item] = (await db.readCloset()).items;
    expect([await read(item.imageId), await read(item.originalImageId)]).toEqual(["cut", "full"]);
    await db.updateItem(id, { name: "Áo mới" });
    expect((await db.readCloset()).items[0]).toMatchObject({ imageId: item.imageId, originalImageId: item.originalImageId });
    await db.updateItem(id, {}, blob("full"));
    const [plain] = (await db.readCloset()).items;
    expect([await read(plain.imageId), plain.originalImageId]).toEqual(["full", undefined]);
    expect(await countImages()).toBe(1);
    await db.updateItem(id, {}, blob("cut"), blob("full"));
    expect(await countImages()).toBe(2);
    await db.removeItem(id);
    expect(await countImages()).toBe(0);
  });

  it("removes both when the photo is dropped", async () => {
    const { id } = await db.addItem(draft, blob("cut"), blob("full"));
    await db.updateItem(id, {}, null);
    const [item] = (await db.readCloset()).items;
    expect([item.imageId, item.originalImageId]).toEqual([undefined, undefined]);
    expect(await countImages()).toBe(0);
  });

  it("travel together in the backup", async () => {
    await db.addItem(draft, blob("cut"), blob("full"));
    const file = await db.exportCloset();
    await db.closeClosetDb();
    globalThis.indexedDB = new IDBFactory();
    expect(await db.importCloset(file)).toMatchObject({ added: 1, photosLost: 0 });
    const [item] = (await db.readCloset()).items;
    expect([await read(item.imageId), await read(item.originalImageId)]).toEqual(["cut", "full"]);
  });
});

describe("ratings", () => {
  const piece = (id: string, category: "top" | "bottom") => ({ id, name: id, category, hex: "#808080", warmth: 1, formality: 2, open: false, short: false, hooded: false, patterned: false, takesBelt: false, rainShy: false, kind: "other" as const, gold: false, inWash: false });
  const answer = (rater: string, wear: boolean): Rating => {
    const sample = { context: "office", weather: "hot", score: 1, tier: 0, slots: { top: piece("a", "top"), layer: null, over: null, bottom: piece("b", "bottom"), dress: null, shoes: null, extras: [] } } as const;
    const slots = { ...sample.slots, extras: [] };
    return { ...sample, slots, id: ratingId(rater, { ...sample, slots }), rater, wear, createdAt: "2026-12-25T00:00:00.000Z" };
  };

  it("keeps one answer per person and outfit, and deletes one person's", async () => {
    await db.saveRating(answer("Lan", true));
    await db.saveRating(answer("Lan", false));
    await db.saveRating(answer("Minh", true));
    expect((await db.readCloset()).ratings.map(({ rater, wear }) => [rater, wear])).toEqual([["Lan", false], ["Minh", true]]);
    await db.removeRatings("Lan");
    expect((await db.readCloset()).ratings.map(({ rater }) => rater)).toEqual(["Minh"]);
  });

  it("goes along in a backup without replacing answers", async () => {
    await db.saveRating(answer("Lan", true));
    await db.saveRating(answer("Minh", true));
    const file = await db.exportCloset();
    await db.removeRatings("Minh");
    await db.saveRating(answer("Lan", false));
    expect(await db.importCloset(file)).toMatchObject({ ratings: 1 });
    expect((await db.readCloset()).ratings.map(({ rater, wear }) => [rater, wear])).toEqual([["Lan", false], ["Minh", true]]);
  });
});

describe("inspiration pictures", () => {
  const picture = () => new Blob([Uint8Array.from([1, 2, 3])], { type: "image/webp" });

  it("deletes the picture file too, and brings both back", async () => {
    const pin = await db.addPin(picture(), 0.75, "0123456789abcdef");
    await db.setPinItems(pin.id, ["a", "b"]);
    const removed = await db.removePin(pin.id);
    expect((await db.readCloset()).pins).toEqual([]);
    expect(await db.readImage(pin.imageId)).toBeUndefined();
    await db.restorePin(removed!);
    expect((await db.readCloset()).pins).toEqual([{ ...pin, itemIds: ["a", "b"] }]);
    expect((await db.readImage(pin.imageId))?.size).toBe(3);
    await expect(db.setPinItems("gone", [])).rejects.toThrow();
  });

  it("goes along in the backup file, once", async () => {
    const pin = await db.addPin(picture(), 0.75, "0123456789abcdef");
    const file = await db.exportCloset();
    await db.closeClosetDb();
    globalThis.indexedDB = new IDBFactory();
    expect((await db.importCloset(file)).pins).toBe(1);
    expect((await db.importCloset(file)).pins).toBe(0);
    const [back] = (await db.readCloset()).pins;
    expect(back).toMatchObject({ id: pin.id, ratio: 0.75, mark: pin.mark, itemIds: [], createdAt: pin.createdAt });
    expect((await db.readImage(back.imageId))?.type).toBe("image/webp");
  });
});

describe("wishes, plans and the shopping list", () => {
  const picture = () => new Blob([Uint8Array.from([1, 2, 3])], { type: "image/webp" });
  const blazer = { name: "Blazer xám", category: "outerwear" as const, color: "xám", priceVnd: 800000, url: "https://example.com/blazer" };
  const plan: db.Plan = { id: "p1", kind: "trip", name: "Đà Lạt", startDate: "2027-01-02", weather: "cool", laundry: false, days: [{ context: "travel", itemIds: ["a", "b"] }], packed: ["a", "socks"], createdAt: "2026-12-26T00:00:00.000Z" };

  it("keeps a wish out of the closet until it is bought, then moves its photo along", async () => {
    const wish = await db.addItem(blazer, picture(), undefined, "wishes");
    expect(await db.readCloset()).toMatchObject({ items: [], wishes: [{ name: "Blazer xám", priceVnd: 800000 }] });
    await db.buyWish(wish.id);
    const { items, wishes } = await db.readCloset();
    expect(wishes).toEqual([]);
    expect(items[0]).toMatchObject({ id: wish.id, name: "Blazer xám", imageId: wish.imageId });
    expect(items[0]).not.toHaveProperty("priceVnd");
    expect((await db.readImage(wish.imageId!))?.size).toBe(3);
  });

  it("brings a deleted wish back", async () => {
    const wish = await db.addItem(blazer, picture(), undefined, "wishes");
    const removed = await db.removeItem(wish.id, "wishes");
    expect(await countImages()).toBe(0);
    await db.restoreItem(removed!, "wishes");
    expect((await db.readCloset()).wishes).toEqual([wish]);
  });

  it("goes along in a backup, once", async () => {
    await db.addItem(blazer, picture(), undefined, "wishes");
    await db.savePlan(plan);
    await db.saveShopNote({ id: "m1", name: "Tất trắng", state: "open", manual: true, createdAt: plan.createdAt });
    const file = await db.exportCloset();
    expect(await db.importCloset(file)).toMatchObject({ wishes: 0, plans: 0, shop: 0 });
    await db.closeClosetDb();
    globalThis.indexedDB = new IDBFactory();
    expect(await db.importCloset(file)).toMatchObject({ wishes: 1, plans: 1, shop: 1 });
    const { wishes, plans, shop } = await db.readCloset();
    expect(wishes[0]).toMatchObject({ name: "Blazer xám", priceVnd: 800000, url: "https://example.com/blazer" });
    expect(await db.readImage(wishes[0].imageId!)).toBeDefined();
    expect(plans).toEqual([plan]);
    expect(shop).toMatchObject([{ name: "Tất trắng", manual: true }]);
  });

  it("drops what it cannot use from a backup", async () => {
    const file = new Blob([JSON.stringify({ format: "stylese-closet", version: 1, items: [], folders: [],
      wishes: [{ name: "Áo", url: "javascript:alert(1)", priceVnd: -5 }], plans: [{ ...plan, weather: "snow" }, { ...plan, days: [] }], shop: [{ id: "x" }] })]);
    expect(await db.importCloset(file)).toMatchObject({ wishes: 1, plans: 0, shop: 0 });
    const [wish] = (await db.readCloset()).wishes;
    expect([wish.url, wish.priceVnd]).toEqual([undefined, undefined]);
  });
});

describe("sample closet", () => {
  it("can be tried and taken out without touching the user's own things", async () => {
    const mine = await db.addItem({ name: "Áo thun trắng", category: "top", color: "" });
    await db.addSample("Tủ đồ mẫu", sampleDrafts("vi"));
    await db.addSample("Tủ đồ mẫu", sampleDrafts("vi"));
    expect((await db.readCloset()).items).toHaveLength(1 + sampleDrafts("vi").length);
    await db.saveLook("sample", ["sample-0", "sample-6"]);
    await db.saveLook("mixed", [mine.id, "sample-6"]);
    await db.setWear("2026-12-25", ["sample-0", "sample-6"]);
    await db.removeSample();
    const { items, folders, looks, wears } = await db.readCloset();
    expect(items).toEqual([mine]);
    expect(folders).toEqual([]);
    expect(looks.map((look) => look.id)).toEqual(["mixed"]);
    expect(wears).toEqual([]);
  });
});
