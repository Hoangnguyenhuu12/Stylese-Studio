"use client";

import { useSyncExternalStore } from "react";
import { pictureRatio } from "./image";
import * as db from "./closet-db";
import type { Rating } from "./wardrobe/rating";
import type { ClosetCategory, ClosetData, ClosetDraft, ClosetFolder, ClosetItem, Pin, Plan, PlanDay, RemovedItem, RemovedPin, SavedLook, ShopNote, WearLog, WishDraft, WishItem } from "./closet-db";

export type { ClosetCategory, ClosetDraft, ClosetFolder, ClosetItem, Pin, Plan, PlanDay, RemovedItem, RemovedPin, SavedLook, ShopNote, WearLog, WishDraft, WishItem };
export { exportCloset, readImage, SAMPLE_PREFIX, webAddress } from "./closet-db";

export const categories: Record<ClosetCategory, string> = { top: "Áo", bottom: "Quần / chân váy", dress: "Váy liền", outerwear: "Áo khoác", shoes: "Giày", accessory: "Phụ kiện" };
const englishCategories: Record<ClosetCategory, string> = { top: "Tops", bottom: "Bottoms", dress: "Dresses", outerwear: "Outerwear", shoes: "Shoes", accessory: "Accessories" };
export function categoryLabel(category: ClosetCategory, language: "vi" | "en") { return (language === "vi" ? categories : englishCategories)[category] || category; }

export type ClosetState = ClosetData & { status: "loading" | "ready" | "error"; legacyFailed: boolean };
const INITIAL: ClosetState = { status: "loading", items: [], folders: [], looks: [], wears: [], hidden: [], ratings: [], pins: [], wishes: [], plans: [], shop: [], legacyFailed: false };

let state = INITIAL;
let started = false;
let latestRead = 0;
let channel: BroadcastChannel | null = null;
const listeners = new Set<() => void>();

function publish(next: ClosetState) {
  state = next;
  listeners.forEach((listener) => listener());
}

async function refresh() {
  const read = ++latestRead;
  const data = await db.readCloset();
  // A newer read has started, so this one may be out of date.
  if (read === latestRead) publish({ status: "ready", ...data, legacyFailed: state.legacyFailed });
}

async function start() {
  try {
    await db.migrateLegacyCloset();
  } catch (error) {
    // The old copy is untouched and the next visit tries again. Keep the closet usable meanwhile.
    console.error("Could not move the old closet", error);
    state = { ...state, legacyFailed: true };
  }
  try {
    await refresh();
  } catch (error) {
    console.error("Could not open the closet", error);
    publish({ ...INITIAL, status: "error" });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("stylese-closet");
      channel.onmessage = () => { refresh().catch(() => undefined); };
    }
    void start();
  }
  return () => { listeners.delete(listener); };
}

export function useClosetState(): ClosetState { return useSyncExternalStore(subscribe, () => state, () => INITIAL); }
export function useCloset(): ClosetItem[] { return useClosetState().items; }

/** Save a change, then refresh this tab and tell the others. */
async function commit<T>(change: Promise<T>): Promise<T> {
  const value = await change;
  channel?.postMessage("changed");
  await refresh();
  return value;
}

/** Ask the browser not to clear the closet when disk space runs low. */
function keepStorage() { void navigator.storage?.persist?.().catch(() => false); }

export function isStorageFull(error: unknown) { return error instanceof DOMException && error.name === "QuotaExceededError"; }

export async function addItem(draft: ClosetDraft, image?: Blob, original?: Blob) {
  keepStorage();
  return commit(db.addItem({ ...draft, aspectRatio: image && (await pictureRatio(image)) }, image, original));
}
export async function addWish(draft: WishDraft, image?: Blob, original?: Blob) {
  keepStorage();
  return commit(db.addItem({ ...draft, aspectRatio: image && (await pictureRatio(image)) }, image, original, "wishes"));
}
export async function updateWish(id: string, patch: Partial<WishDraft>, image?: Blob | null, original?: Blob) {
  const change = image === undefined ? patch : { ...patch, aspectRatio: image ? await pictureRatio(image) : undefined };
  return commit(db.updateItem(id, change, image, original, "wishes"));
}
export const removeWish = (id: string) => commit(db.removeItem(id, "wishes"));
export const restoreWish = (removed: RemovedItem) => commit(db.restoreItem(removed, "wishes"));
export const buyWish = (id: string) => commit(db.buyWish(id));
export const savePlan = (plan: Plan) => commit(db.savePlan(plan));
export const removePlan = (id: string) => commit(db.removePlan(id));
export const saveShopNote = (note: ShopNote) => commit(db.saveShopNote(note));
export const addSample = (folderName: string, drafts: ClosetDraft[]) => commit(db.addSample(folderName, drafts));
export const removeSample = () => commit(db.removeSample());
export function importCloset(file: Blob) { keepStorage(); return commit(db.importCloset(file)); }
export async function updateItem(id: string, patch: Partial<ClosetDraft>, image?: Blob | null, original?: Blob) {
  // An undefined image keeps the photo, so its shape stays too.
  const change = image === undefined ? patch : { ...patch, aspectRatio: image ? await pictureRatio(image) : undefined };
  return commit(db.updateItem(id, change, image, original));
}

/** What `ClosetImage` needs to show an item. */
export type PhotoRef = { imageId?: string; cutout?: boolean; ratio?: number };
export const photoOf = (item: ClosetItem): PhotoRef => ({ imageId: item.imageId, cutout: Boolean(item.originalImageId), ratio: item.aspectRatio });
export const removeItem = (id: string) => commit(db.removeItem(id));
export const restoreItem = (removed: RemovedItem) => commit(db.restoreItem(removed));
export const addFolder = (name: string) => commit(db.addFolder(name));
export const renameFolder = (id: string, name: string) => commit(db.renameFolder(id, name));
export const removeFolder = (id: string) => commit(db.removeFolder(id));
export const saveLook = (id: string, itemIds: string[]) => commit(db.saveLook(id, itemIds));
export const removeLook = (id: string) => commit(db.removeLook(id));
export const hideLook = (id: string, itemIds: string[]) => commit(db.hideLook(id, itemIds));
export const unhideLook = (id: string) => commit(db.unhideLook(id));
export const setWear = (date: string, itemIds: string[]) => commit(db.setWear(date, itemIds));
export const saveRating = (rating: Rating) => commit(db.saveRating(rating));
export const removeRatings = (rater: string) => commit(db.removeRatings(rater));
export const addPin = (image: Blob, ratio: number, mark: string) => { keepStorage(); return commit(db.addPin(image, ratio, mark)); };
export const setPinItems = (id: string, itemIds: string[]) => commit(db.setPinItems(id, itemIds));
export const removePin = (id: string) => commit(db.removePin(id));
export const restorePin = (removed: RemovedPin) => commit(db.restorePin(removed));
export const removeWear = (date: string) => commit(db.removeWear(date));

export function combinationCount(items: ClosetItem[]) {
  const count = (category: ClosetCategory) => items.filter((item) => item.category === category).length;
  return count("top") * count("bottom") + count("dress");
}

/** Lower-case and without Vietnamese accents, so "ao so mi" finds "Áo sơ mi". */
export function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();
}

/** Items matching every word of `query` in their name, color, type or folder. */
export function searchItems(items: ClosetItem[], folders: ClosetFolder[], query: string, category: ClosetCategory | "") {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  const folderNames = new Map(folders.map((folder) => [folder.id, folder.name]));
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    const text = normalizeText([item.name, item.color, categories[item.category], englishCategories[item.category], folderNames.get(item.folderId ?? "") ?? ""].join(" "));
    return words.every((word) => text.includes(word));
  });
}
