/**
 * Closet persistence in IndexedDB. No React here, so it can be tested on its own.
 *
 * Photos live in their own store: listing the closet never loads image data.
 * Every change is one transaction, so an item and its photo are saved together or not at all.
 */

import { CONTEXTS, FORMALITIES, WARMTHS, WEATHERS, type Formality, type WardrobeContext, type Warmth, type Weather } from "./wardrobe/types";
import { readRating, type Rating } from "./wardrobe/rating";

export type ClosetCategory = "top" | "bottom" | "dress" | "outerwear" | "shoes" | "accessory";
export type ClosetItem = {
  id: string;
  name: string;
  category: ClosetCategory;
  color: string;
  /** The picture to show. */
  imageId?: string;
  /** The full photo, when `imageId` is a cutout made from it. */
  originalImageId?: string;
  /** Width of the shown picture divided by its height. Older items may lack it. */
  aspectRatio?: number;
  folderId?: string;
  createdAt: string;
  /** Keeps the order in which things were added. */
  order: number;
} & MatchDetails;
/** What the outfit matcher uses. A missing value is guessed from the name, type and color. */
type MatchDetails = {
  /** "#rrggbb" */
  colorHex?: string;
  formality?: Formality;
  warmth?: Warmth;
  wearableOpen?: boolean;
  patterned?: boolean;
  inWash?: boolean;
};
export type ClosetFolder = { id: string; name: string; order: number };
/**
 * A saved outfit, or one the user does not want suggested (the `hidden` store).
 * `id` is the outfit's `coreKey`, so storing the same clothes again replaces the entry.
 */
export type SavedLook = { id: string; itemIds: string[]; createdAt: string };
/** What was worn on a day. `date` is the local "YYYY-MM-DD"; there is one entry per day. */
export type WearLog = { date: string; itemIds: string[] };
/** A picture saved for inspiration. `itemIds` is the outfit the user rebuilt from it, empty until then. `mark` finds copies. */
export type Pin = { id: string; imageId: string; ratio: number; mark: string; itemIds: string[]; createdAt: string };
/** Something the user is thinking of buying. It is not in the closet, so outfits never use it. */
export type WishItem = ClosetItem & { priceVnd?: number; url?: string };
export type WishDraft = ClosetDraft & Pick<WishItem, "priceVnd" | "url">;
/** `itemIds` is empty when the closet had no outfit for that day. */
export type PlanDay = { context: WardrobeContext; itemIds: string[] };
/** `packed` holds the ids of pieces and small things already in the bag. */
export type Plan = { id: string; kind: "trip" | "week"; name: string; startDate: string; weather: Weather; laundry: boolean; days: PlanDay[]; packed: string[]; createdAt: string };
/** What the user did with a line of the shopping list. Suggestions are only stored once they are bought or turned down. */
export type ShopNote = { id: string; name: string; state: "open" | "got" | "no"; manual?: boolean; createdAt: string };
export type ClosetData = { items: ClosetItem[]; folders: ClosetFolder[]; looks: SavedLook[]; wears: WearLog[]; hidden: SavedLook[]; ratings: Rating[]; pins: Pin[]; wishes: WishItem[]; plans: Plan[]; shop: ShopNote[] };
export type ClosetDraft = Pick<ClosetItem, "name" | "category" | "color" | "folderId" | "aspectRatio" | keyof MatchDetails>;

export const LEGACY_ITEMS_KEY = "stylese-closet-v1";
export const LEGACY_FOLDERS_KEY = "stylese-closet-folders-v1";
const DB_NAME = "stylese-closet";
const DB_VERSION = 6;
const MIGRATED = "legacy-migrated";
const CATEGORIES: readonly string[] = ["top", "bottom", "dress", "outerwear", "shoes", "accessory"];
type StoreName = "items" | "folders" | "images" | "meta" | "looks" | "wears" | "hidden" | "ratings" | "pins" | "wishes" | "plans" | "shop";
/** Closet items and wishes have the same shape and share the photo store. */
type ItemStore = "items" | "wishes";

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let connection: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore("items", { keyPath: "id" });
        db.createObjectStore("folders", { keyPath: "id" });
        db.createObjectStore("images");
        db.createObjectStore("meta");
      }
      if (event.oldVersion < 2) {
        db.createObjectStore("looks", { keyPath: "id" });
        db.createObjectStore("wears", { keyPath: "date" });
      }
      if (event.oldVersion < 3) db.createObjectStore("hidden", { keyPath: "id" });
      if (event.oldVersion < 4) db.createObjectStore("ratings", { keyPath: "id" });
      if (event.oldVersion < 5) db.createObjectStore("pins", { keyPath: "id" });
      if (event.oldVersion < 6) for (const name of ["wishes", "plans", "shop"]) db.createObjectStore(name, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => { connection = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget;
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => { connection = null; throw error; });
  return connection;
}

/** Close the connection. Only tests need this. */
export async function closeClosetDb() {
  const db = await connection?.catch(() => null);
  db?.close();
  connection = null;
}

/** Run `work` in one transaction and resolve only once it is really saved. */
async function write<T>(stores: StoreName[], work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const tx = (await openDb()).transaction(stores, "readwrite");
  const saved = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Closet change was cancelled"));
  });
  try {
    const value = await work(tx);
    await saved;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* already finished */ }
    await saved.catch(() => undefined);
    throw error;
  }
}

async function nextOrder(store: IDBObjectStore): Promise<number> {
  const rows = (await result(store.getAll())) as { order: number }[];
  return rows.reduce((max, row) => Math.max(max, row.order), -1) + 1;
}

export async function readCloset(): Promise<ClosetData> {
  const tx = (await openDb()).transaction(["items", "folders", "looks", "wears", "hidden", "ratings", "pins", "wishes", "plans", "shop"], "readonly");
  const [items, folders, looks, wears, hidden, ratings, pins, wishes, plans, shop] = await Promise.all([
    result(tx.objectStore("items").getAll()) as Promise<ClosetItem[]>,
    result(tx.objectStore("folders").getAll()) as Promise<ClosetFolder[]>,
    result(tx.objectStore("looks").getAll()) as Promise<SavedLook[]>,
    result(tx.objectStore("wears").getAll()) as Promise<WearLog[]>,
    result(tx.objectStore("hidden").getAll()) as Promise<SavedLook[]>,
    result(tx.objectStore("ratings").getAll()) as Promise<Rating[]>,
    result(tx.objectStore("pins").getAll()) as Promise<Pin[]>,
    result(tx.objectStore("wishes").getAll()) as Promise<WishItem[]>,
    result(tx.objectStore("plans").getAll()) as Promise<Plan[]>,
    result(tx.objectStore("shop").getAll()) as Promise<ShopNote[]>,
  ]);
  const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt);
  const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;
  return {
    items: items.sort(byOrder),
    folders: folders.sort(byOrder),
    looks: looks.sort(newestFirst),
    pins: pins.sort(newestFirst),
    wishes: wishes.sort(newestFirst),
    plans: plans.sort(newestFirst),
    shop: shop.sort(newestFirst),
    hidden: hidden.sort(newestFirst),
    wears: wears.sort((a, b) => b.date.localeCompare(a.date)),
    ratings: ratings.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

export async function readImage(imageId: string): Promise<Blob | undefined> {
  const tx = (await openDb()).transaction("images", "readonly");
  return result(tx.objectStore("images").get(imageId));
}

/** Store an item's pictures and point the item at them. */
function putPhotos(tx: IDBTransaction, item: ClosetItem, image?: Blob, original?: Blob) {
  const put = (blob?: Blob) => {
    if (!blob) return undefined;
    const id = crypto.randomUUID();
    tx.objectStore("images").put(blob, id);
    return id;
  };
  item.imageId = put(image);
  item.originalImageId = image && put(original);
}

function deletePhotos(tx: IDBTransaction, item: ClosetItem) {
  for (const id of [item.imageId, item.originalImageId]) if (id) tx.objectStore("images").delete(id);
}

/** `original` is the full photo when `image` is a cutout. */
export function addItem(draft: WishDraft, image?: Blob, original?: Blob, store: ItemStore = "items"): Promise<ClosetItem> {
  return write([store, "images"], async (tx) => {
    const items = tx.objectStore(store);
    const item: ClosetItem = {
      ...draft,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      order: await nextOrder(items),
    };
    putPhotos(tx, item, image, original);
    items.put(item);
    return item;
  });
}

/** Change an item. `image`: a file replaces the photo and its original, `null` removes both, `undefined` keeps them. */
export function updateItem(id: string, patch: Partial<WishDraft>, image?: Blob | null, original?: Blob, store: ItemStore = "items"): Promise<void> {
  return write([store, "images"], async (tx) => {
    const items = tx.objectStore(store);
    const current = (await result(items.get(id))) as ClosetItem | undefined;
    if (!current) throw new Error("This item is no longer in the closet");
    const next: ClosetItem = { ...current, ...patch };
    if (image !== undefined) {
      deletePhotos(tx, current);
      putPhotos(tx, next, image ?? undefined, original);
    }
    items.put(next);
  });
}

/** Everything needed to bring a deleted item back. */
export type RemovedItem = { item: ClosetItem; photos: [id: string, photo: Blob][] };

/** Delete an item and its photos. Returns them for `restoreItem`, or undefined when it was already gone. */
export async function removeItem(id: string, store: ItemStore = "items"): Promise<RemovedItem | undefined> {
  const removed = await write([store, "images"], async (tx) => {
    const items = tx.objectStore(store), images = tx.objectStore("images");
    const item = (await result(items.get(id))) as ClosetItem | undefined;
    if (!item) return undefined;
    const photos: RemovedItem["photos"] = [];
    for (const photoId of [item.imageId, item.originalImageId]) {
      const photo = photoId && ((await result(images.get(photoId))) as Blob | undefined);
      if (photo) photos.push([photoId, photo]);
    }
    deletePhotos(tx, item);
    items.delete(id);
    return { item, photos };
  });
  if (store === "items") forgetLegacyItem(id);
  return removed;
}

/** Put a deleted item back exactly as it was. Does nothing when it is here again, say from a backup. */
export function restoreItem({ item, photos }: RemovedItem, store: ItemStore = "items"): Promise<void> {
  return write([store, "images"], async (tx) => {
    const items = tx.objectStore(store);
    if (await result(items.get(item.id))) return;
    for (const [photoId, photo] of photos) tx.objectStore("images").put(photo, photoId);
    items.put(item);
  });
}

/** The user bought it: move it into the closet, photos and all. */
export function buyWish(id: string): Promise<void> {
  return write(["wishes", "items"], async (tx) => {
    const wishes = tx.objectStore("wishes"), items = tx.objectStore("items");
    const wish = (await result(wishes.get(id))) as WishItem | undefined;
    if (!wish) throw new Error("This item is no longer on the list");
    const item: WishItem = { ...wish, createdAt: new Date().toISOString(), order: await nextOrder(items) };
    delete item.priceVnd;
    delete item.url;
    items.put(item);
    wishes.delete(id);
  });
}

/** Store a plan, or replace the one with the same id. */
export function savePlan(plan: Plan): Promise<void> {
  return write(["plans"], async (tx) => { tx.objectStore("plans").put(plan); });
}

export function removePlan(id: string): Promise<void> {
  return write(["plans"], async (tx) => { tx.objectStore("plans").delete(id); });
}

export function saveShopNote(note: ShopNote): Promise<void> {
  return write(["shop"], async (tx) => { tx.objectStore("shop").put(note); });
}

/** Items of the sample closet have ids that start with this. */
export const SAMPLE_PREFIX = "sample-";

/** Put a ready-made closet into its own folder. Running it twice changes nothing. */
export function addSample(folderName: string, drafts: ClosetDraft[]): Promise<void> {
  return write(["items", "folders"], async (tx) => {
    const items = tx.objectStore("items"), folders = tx.objectStore("folders");
    const folderId = `${SAMPLE_PREFIX}folder`;
    folders.put({ id: folderId, name: folderName, order: await nextOrder(folders) } satisfies ClosetFolder);
    const order = await nextOrder(items);
    drafts.forEach((draft, index) => items.put({ ...draft, folderId, id: `${SAMPLE_PREFIX}${index}`, createdAt: new Date().toISOString(), order: order + index } satisfies ClosetItem));
  });
}

/** Take the sample closet out again, with outfits and plans made only of sample items. The user's own things stay. */
export function removeSample(): Promise<void> {
  return write(["items", "images", "folders", "looks", "hidden", "wears", "plans"], async (tx) => {
    const isSample = (id: string) => id.startsWith(SAMPLE_PREFIX);
    const onlySample = (ids: string[]) => ids.length > 0 && ids.every(isSample);
    const items = tx.objectStore("items");
    for (const item of (await result(items.getAll())) as ClosetItem[]) if (isSample(item.id)) { deletePhotos(tx, item); items.delete(item.id); }
    tx.objectStore("folders").delete(`${SAMPLE_PREFIX}folder`);
    for (const name of ["looks", "hidden"] as const) {
      const store = tx.objectStore(name);
      for (const look of (await result(store.getAll())) as SavedLook[]) if (onlySample(look.itemIds)) store.delete(look.id);
    }
    const wears = tx.objectStore("wears"), plans = tx.objectStore("plans");
    for (const wear of (await result(wears.getAll())) as WearLog[]) if (onlySample(wear.itemIds)) wears.delete(wear.date);
    for (const plan of (await result(plans.getAll())) as Plan[]) if (onlySample(plan.days.flatMap((day) => day.itemIds))) plans.delete(plan.id);
  });
}

export function addFolder(name: string): Promise<ClosetFolder> {
  return write(["folders"], async (tx) => {
    const folders = tx.objectStore("folders");
    const folder = { id: crypto.randomUUID(), name, order: await nextOrder(folders) };
    folders.put(folder);
    return folder;
  });
}

export function renameFolder(id: string, name: string): Promise<void> {
  return write(["folders"], async (tx) => {
    const folders = tx.objectStore("folders");
    const current = (await result(folders.get(id))) as ClosetFolder | undefined;
    if (!current) throw new Error("This folder no longer exists");
    folders.put({ ...current, name });
  });
}

/** Delete a folder. Its items stay and show up as unsorted. */
export function removeFolder(id: string): Promise<void> {
  return write(["folders"], async (tx) => { tx.objectStore("folders").delete(id); });
}

// Deleting an item leaves these entries alone: the rest of the outfit is still worth showing.

export function saveLook(id: string, itemIds: string[]): Promise<void> {
  return write(["looks"], async (tx) => { tx.objectStore("looks").put({ id, itemIds, createdAt: new Date().toISOString() } satisfies SavedLook); });
}

export function removeLook(id: string): Promise<void> {
  return write(["looks"], async (tx) => { tx.objectStore("looks").delete(id); });
}

/** Stop suggesting an outfit. A saved copy of it stays saved. */
export function hideLook(id: string, itemIds: string[]): Promise<void> {
  return write(["hidden"], async (tx) => { tx.objectStore("hidden").put({ id, itemIds, createdAt: new Date().toISOString() } satisfies SavedLook); });
}

export function unhideLook(id: string): Promise<void> {
  return write(["hidden"], async (tx) => { tx.objectStore("hidden").delete(id); });
}

/** Record what was worn on a day, replacing an earlier entry for that day. */
export function setWear(date: string, itemIds: string[]): Promise<void> {
  return write(["wears"], async (tx) => { tx.objectStore("wears").put({ date, itemIds } satisfies WearLog); });
}

export function removeWear(date: string): Promise<void> {
  return write(["wears"], async (tx) => { tx.objectStore("wears").delete(date); });
}

/** Store an answer. Judging the same outfit again replaces the earlier answer. */
export function saveRating(rating: Rating): Promise<void> {
  return write(["ratings"], async (tx) => { tx.objectStore("ratings").put(rating); });
}

/** Delete every answer of one person. */
export function removeRatings(rater: string): Promise<void> {
  return write(["ratings"], async (tx) => {
    const store = tx.objectStore("ratings");
    for (const rating of (await result(store.getAll())) as Rating[]) if (rating.rater === rater) store.delete(rating.id);
  });
}

/** Save a picture for inspiration. */
export function addPin(image: Blob, ratio: number, mark: string): Promise<Pin> {
  return write(["pins", "images"], async (tx) => {
    const pin: Pin = { id: crypto.randomUUID(), imageId: crypto.randomUUID(), ratio, mark, itemIds: [], createdAt: new Date().toISOString() };
    tx.objectStore("images").put(image, pin.imageId);
    tx.objectStore("pins").put(pin);
    return pin;
  });
}

/** Remember the outfit rebuilt from a picture. */
export function setPinItems(id: string, itemIds: string[]): Promise<void> {
  return write(["pins"], async (tx) => {
    const pins = tx.objectStore("pins");
    const pin = (await result(pins.get(id))) as Pin | undefined;
    if (!pin) throw new Error("This picture is no longer saved");
    pins.put({ ...pin, itemIds });
  });
}

export type RemovedPin = { pin: Pin; image?: Blob };

/** Delete a picture. Returns it for `restorePin`, or undefined when it was already gone. */
export function removePin(id: string): Promise<RemovedPin | undefined> {
  return write(["pins", "images"], async (tx) => {
    const pin = (await result(tx.objectStore("pins").get(id))) as Pin | undefined;
    if (!pin) return undefined;
    const image = (await result(tx.objectStore("images").get(pin.imageId))) as Blob | undefined;
    tx.objectStore("images").delete(pin.imageId);
    tx.objectStore("pins").delete(id);
    return { pin, image };
  });
}

export function restorePin({ pin, image }: RemovedPin): Promise<void> {
  return write(["pins", "images"], async (tx) => {
    if (image) tx.objectStore("images").put(image, pin.imageId);
    tx.objectStore("pins").put(pin);
  });
}

export function dataUrlToBlob(value: unknown): Blob | undefined {
  const match = typeof value === "string" ? /^data:(image\/[^;,]+)[^,]*;base64,(.*)$/.exec(value) : null;
  if (!match) return undefined;
  try {
    return new Blob([Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0))], { type: match[1] });
  } catch { return undefined; }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}

type Entry = Record<string, unknown>;
type PreparedItem = { item: ClosetItem; image?: Blob; original?: Blob };
const text = (value: unknown, max = Infinity) => (typeof value === "string" ? value.slice(0, max) : "");

function entryList(value: unknown): Entry[] {
  if (!Array.isArray(value)) throw new Error("Expected a list");
  return value.filter((entry) => entry && typeof entry === "object");
}

/** Keep only values the matcher knows; anything else goes back to being guessed. */
function matchDetails(entry: Entry): MatchDetails {
  const oneOf = <T extends string>(values: readonly T[], value: unknown) => values.find((known) => known === value);
  const flag = (value: unknown) => (typeof value === "boolean" ? value : undefined);
  return {
    colorHex: /^#[0-9a-f]{6}$/i.test(text(entry.colorHex)) ? text(entry.colorHex).toLowerCase() : undefined,
    formality: oneOf(FORMALITIES, entry.formality),
    warmth: oneOf(WARMTHS, entry.warmth),
    wearableOpen: flag(entry.wearableOpen),
    patterned: flag(entry.patterned),
    inWash: flag(entry.inWash),
  };
}

/** Turn entries from the old closet or a backup file into items. Same shape in both. */
function prepareItems(entries: Entry[]): PreparedItem[] {
  const seen = new Set<string>();
  return entries.map((entry, order) => {
    const id = text(entry.id) && !seen.has(text(entry.id)) ? text(entry.id) : crypto.randomUUID();
    seen.add(id);
    const image = dataUrlToBlob(entry.image);
    return {
      image,
      original: dataUrlToBlob(entry.original),
      item: {
        id,
        name: text(entry.name, 100),
        category: (CATEGORIES.includes(text(entry.category)) ? entry.category : "accessory") as ClosetCategory,
        color: text(entry.color, 60),
        folderId: text(entry.folderId) || undefined,
        createdAt: text(entry.createdAt) || new Date().toISOString(),
        order,
        aspectRatio: image && typeof entry.aspectRatio === "number" && entry.aspectRatio > 0.1 && entry.aspectRatio < 9 ? entry.aspectRatio : undefined,
        ...matchDetails(entry),
      },
    };
  });
}

function prepareFolders(entries: Entry[]): ClosetFolder[] {
  return entries
    .filter((entry) => text(entry.id) && text(entry.name))
    .map((entry, order) => ({ id: text(entry.id), name: text(entry.name, 60), order }));
}

const idList = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id !== ""))] : []);

function prepareLooks(entries: Entry[]): SavedLook[] {
  return entries
    .map((entry) => ({ id: text(entry.id), itemIds: idList(entry.itemIds), createdAt: text(entry.createdAt) || new Date().toISOString() }))
    .filter((look) => look.id && look.itemIds.length);
}

function prepareWears(entries: Entry[]): WearLog[] {
  return entries
    .map((entry) => ({ date: text(entry.date), itemIds: idList(entry.itemIds) }))
    .filter((wear) => /^\d{4}-\d{2}-\d{2}$/.test(wear.date) && wear.itemIds.length);
}

/** A picture without an image is of no use, so it is left out. */
function preparePins(entries: Entry[]): { pin: Pin; image: Blob }[] {
  return entries.flatMap((entry) => {
    const image = dataUrlToBlob(entry.image);
    if (!image || !text(entry.id)) return [];
    const ratio = typeof entry.ratio === "number" && entry.ratio > 0.1 && entry.ratio < 9 ? entry.ratio : 1;
    return [{ image, pin: { id: text(entry.id), imageId: crypto.randomUUID(), ratio, mark: text(entry.mark, 40), itemIds: idList(entry.itemIds), createdAt: text(entry.createdAt) || new Date().toISOString() } }];
  });
}

const amount = (value: unknown) => (typeof value === "number" && value > 0 && value < 1e10 ? Math.round(value) : undefined);
/** Only web addresses: a backup file must not be able to plant a script link. */
export const webAddress = (value: string) => (/^https?:\/\/\S+$/i.test(value.trim()) ? value.trim().slice(0, 500) : undefined);

function prepareWishes(entries: Entry[]): PreparedItem[] {
  return prepareItems(entries).map((prepared, index) => ({ ...prepared, item: { ...prepared.item, folderId: undefined, priceVnd: amount(entries[index].priceVnd), url: webAddress(text(entries[index].url)) } as WishItem }));
}

function preparePlans(entries: Entry[]): Plan[] {
  return entries.flatMap((entry) => {
    const weather = WEATHERS.find((known) => known === entry.weather);
    const days = (Array.isArray(entry.days) ? entryList(entry.days) : []).slice(0, 14).map((day): PlanDay => ({ context: CONTEXTS.find((known) => known === day.context) ?? "home_casual", itemIds: idList(day.itemIds) }));
    if (!text(entry.id) || !weather || !days.length || !/^\d{4}-\d{2}-\d{2}$/.test(text(entry.startDate))) return [];
    return [{ id: text(entry.id), kind: entry.kind === "trip" ? "trip" as const : "week" as const, name: text(entry.name, 60), startDate: text(entry.startDate), weather, laundry: entry.laundry === true, days, packed: idList(entry.packed), createdAt: text(entry.createdAt) || new Date().toISOString() }];
  });
}

function prepareShop(entries: Entry[]): ShopNote[] {
  return entries.filter((entry) => text(entry.id) && text(entry.name).trim()).map((entry) => ({
    id: text(entry.id), name: text(entry.name, 80), state: entry.state === "got" || entry.state === "no" ? entry.state : "open", manual: entry.manual === true || undefined, createdAt: text(entry.createdAt) || new Date().toISOString(),
  }));
}

// ---------- backup file ----------

const BACKUP_FORMAT = "stylese-closet";
const BACKUP_VERSION = 1;
export type ImportResult = { added: number; existing: number; unreadable: number; photosLost: number; looks: number; wears: number; hidden: number; ratings: number; pins: number; wishes: number; plans: number; shop: number };

/** The whole closet, with photos, outfits, wear log, ratings, inspiration, plans and shopping list, as one JSON file. */
export async function exportCloset(): Promise<Blob> {
  const { items, folders, looks, wears, hidden, ratings, pins, wishes, plans, shop } = await readCloset();
  const head = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), folders, looks, wears, hidden, ratings, plans, shop };
  // Built in pieces: one string holding every photo could get too long for the browser.
  const parts: string[] = [JSON.stringify(head).slice(0, -1)];
  const picture = async (id?: string) => { const blob = id && (await readImage(id)); return blob ? blobToDataUrl(blob) : undefined; };
  for (const [name, list] of [["items", items], ["wishes", wishes]] as const) {
    parts.push(`,"${name}":[`);
    for (const [index, { imageId, originalImageId, ...item }] of list.entries()) {
      const [image, original] = [await picture(imageId), await picture(originalImageId)];
      parts.push((index ? "," : "") + JSON.stringify({ ...item, image, original }));
    }
    parts.push("]");
  }
  parts.push(',"pins":[');
  for (const [index, { imageId, ...pin }] of pins.entries()) parts.push((index ? "," : "") + JSON.stringify({ ...pin, image: await picture(imageId) }));
  parts.push("]}");
  return new Blob(parts, { type: "application/json" });
}

/**
 * Add what a backup file has and the closet lacks. Items already here are never changed or
 * removed, and nothing is added unless the whole file can be saved.
 */
export async function importCloset(file: Blob): Promise<ImportResult> {
  const data = JSON.parse(await file.text());
  if (data?.format !== BACKUP_FORMAT || data.version !== BACKUP_VERSION) throw new Error("Not a closet backup");
  const listed = Array.isArray(data.items) ? data.items.length : 0;
  const entries = entryList(data.items).filter((entry) => text(entry.name).trim());
  const prepared = prepareItems(entries);
  const newFolders = prepareFolders(entryList(data.folders));
  // Files made before outfits could be saved do not have these.
  const newLooks = prepareLooks(entryList(data.looks ?? []));
  const newWears = prepareWears(entryList(data.wears ?? []));
  const newHidden = prepareLooks(entryList(data.hidden ?? []));
  const newRatings = entryList(data.ratings ?? []).map(readRating).filter((rating) => rating !== null);

  const newPins = preparePins(entryList(data.pins ?? []));
  const newWishes = prepareWishes(entryList(data.wishes ?? []).filter((entry) => text(entry.name).trim()));
  const newPlans = preparePlans(entryList(data.plans ?? []));
  const newShop = prepareShop(entryList(data.shop ?? []));

  return write(["items", "folders", "images", "looks", "wears", "hidden", "ratings", "pins", "wishes", "plans", "shop"], async (tx) => {
    const items = tx.objectStore("items");
    const folders = tx.objectStore("folders");
    const current = (await result(folders.getAll())) as ClosetFolder[];
    let folderOrder = await nextOrder(folders);
    // A folder with the same id or name is the same folder.
    const folderIds = new Map<string, string>();
    for (const folder of newFolders) {
      const name = folder.name.toLocaleLowerCase();
      let match = current.find((entry) => entry.id === folder.id) ?? current.find((entry) => entry.name.toLocaleLowerCase() === name);
      if (!match) {
        match = { ...folder, order: folderOrder++ };
        folders.put(match);
        current.push(match);
      }
      folderIds.set(folder.id, match.id);
    }

    const existingIds = new Set(await result(items.getAllKeys()));
    let order = await nextOrder(items);
    const count: ImportResult = { added: 0, existing: 0, unreadable: listed - entries.length, photosLost: 0, looks: 0, wears: 0, hidden: 0, ratings: 0, pins: 0, wishes: 0, plans: 0, shop: 0 };
    prepared.forEach(({ item, image, original }, index) => {
      if (existingIds.has(item.id)) { count.existing++; return; }
      putPhotos(tx, item, image, original);
      items.put({ ...item, folderId: folderIds.get(item.folderId ?? ""), order: order++ });
      if (!image && entries[index].image) count.photosLost++;
      count.added++;
    });
    const looks = tx.objectStore("looks"), wears = tx.objectStore("wears"), hidden = tx.objectStore("hidden");
    const hiddenIds = new Set(await result(hidden.getAllKeys()));
    for (const look of newHidden) if (!hiddenIds.has(look.id)) { hiddenIds.add(look.id); hidden.put(look); count.hidden++; }
    const ratings = tx.objectStore("ratings");
    const ratingIds = new Set(await result(ratings.getAllKeys()));
    for (const rating of newRatings) if (!ratingIds.has(rating.id)) { ratingIds.add(rating.id); ratings.put(rating); count.ratings++; }
    const pins = tx.objectStore("pins"), pinIds = new Set(await result(pins.getAllKeys()));
    for (const { pin, image } of newPins) if (!pinIds.has(pin.id)) { pinIds.add(pin.id); tx.objectStore("images").put(image, pin.imageId); pins.put(pin); count.pins++; }
    const wishes = tx.objectStore("wishes"), wishIds = new Set(await result(wishes.getAllKeys()));
    for (const { item, image, original } of newWishes) {
      // Something bought since the backup is in the closet now, not on the list.
      if (wishIds.has(item.id) || existingIds.has(item.id)) continue;
      putPhotos(tx, item, image, original);
      wishes.put(item);
      count.wishes++;
    }
    for (const [name, list] of [["plans", newPlans], ["shop", newShop]] as const) {
      const store = tx.objectStore(name), known = new Set(await result(store.getAllKeys()));
      for (const entry of list) if (!known.has(entry.id)) { known.add(entry.id); store.put(entry); count[name]++; }
    }
    const lookIds = new Set(await result(looks.getAllKeys())), wornDates = new Set(await result(wears.getAllKeys()));
    for (const look of newLooks) if (!lookIds.has(look.id)) { lookIds.add(look.id); looks.put(look); count.looks++; }
    for (const wear of newWears) if (!wornDates.has(wear.date)) { wornDates.add(wear.date); wears.put(wear); count.wears++; }
    return count;
  });
}

// ---------- moving the old localStorage closet ----------

function readLegacy(key: string): Entry[] {
  const raw = localStorage.getItem(key);
  return raw ? entryList(JSON.parse(raw)) : [];
}

/**
 * Copy the old closet into IndexedDB, once. All or nothing: if anything fails, nothing is
 * marked as done and the next visit tries again. The old copy is left in place as a backup.
 */
export async function migrateLegacyCloset(): Promise<void> {
  const done = (await openDb()).transaction("meta", "readonly").objectStore("meta").get(MIGRATED);
  if (await result(done)) return;

  const folders = prepareFolders(readLegacy(LEGACY_FOLDERS_KEY));
  const entries = prepareItems(readLegacy(LEGACY_ITEMS_KEY));

  await write(["items", "folders", "images", "meta"], async (tx) => {
    // Another tab may have finished while the photos were being read.
    if (await result(tx.objectStore("meta").get(MIGRATED))) return;
    for (const folder of folders) tx.objectStore("folders").put(folder);
    for (const { item, image, original } of entries) {
      putPhotos(tx, item, image, original);
      tx.objectStore("items").put(item);
    }
    tx.objectStore("meta").put({ at: new Date().toISOString(), items: entries.length }, MIGRATED);
  });
}

/** A deleted item must not live on in the backup copy. */
function forgetLegacyItem(id: string) {
  try {
    const entries = readLegacy(LEGACY_ITEMS_KEY);
    const kept = entries.filter((entry) => entry.id !== id);
    if (kept.length !== entries.length) localStorage.setItem(LEGACY_ITEMS_KEY, JSON.stringify(kept));
  } catch { /* the backup is unreadable, so there is nothing to clean */ }
}
