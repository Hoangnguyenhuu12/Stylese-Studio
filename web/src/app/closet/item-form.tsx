"use client";
import { useRef, useState } from "react";
import { addItem, addWish, categories, categoryLabel, isStorageFull, photoOf, readImage, updateItem, updateWish, webAddress, type ClosetCategory, type ClosetFolder, type ClosetItem, type WishItem } from "@/lib/closet";
import { cutPhoto, shrinkImage } from "@/lib/image";
import { colorName } from "@/lib/photo-details";
import { guessAttributes, isClothing, namesColor, namesPattern } from "@/lib/wardrobe/attributes";
import { FORMALITIES, WARMTHS, type Formality, type Warmth } from "@/lib/wardrobe/types";
import { BlobImage } from "./blob-image";
import { ClosetImage } from "./closet-image";

const FORMALITY_LABELS: Record<Formality, [vi: string, en: string]> = { athletic: ["Thể thao", "Athletic"], casual: ["Thường ngày", "Casual"], smart_casual: ["Lịch sự", "Smart casual"], formal: ["Trang trọng", "Formal"] };
const WARMTH_LABELS: Record<Warmth, [vi: string, en: string]> = { light: ["Mỏng, mát", "Light"], medium: ["Vừa", "Medium"], warm: ["Dày, ấm", "Warm"] };

/** `cut` is null when the background could not be removed; `hex` is the item's average color. `stored` means it is the photo the item already had. */
type Photo = { original: Blob; cut: Blob | null; hex?: string; patterned?: boolean; stored: boolean };

type Props = {
  /** The item to edit. Leave out to add a new one. */
  item?: ClosetItem;
  folders: ClosetFolder[];
  defaultFolderId?: string;
  language: "vi" | "en";
  /** The item is something to buy, not something owned. */
  wish?: boolean;
  onSaved: (folderId: string | undefined) => void;
  onCancel: () => void;
};

export function ItemForm({ item, folders, defaultFolderId, language, wish = false, onSaved, onCancel }: Props) {
  const vi = language === "vi";
  const known = (id?: string) => (folders.some((folder) => folder.id === id) ? id! : "");
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<ClosetCategory>(item?.category ?? "top");
  const [color, setColor] = useState(item?.color ?? "");
  const [folderId, setFolderId] = useState(known(item ? item.folderId : defaultFolderId));
  // Undefined leaves the stored photo as it is.
  const [photo, setPhoto] = useState<Photo>();
  const [wantCut, setWantCut] = useState(!item?.imageId || Boolean(item.originalImageId));
  const [preparing, setPreparing] = useState(false);
  const latestPick = useRef(0);
  const [dropImage, setDropImage] = useState(false);
  // Undefined means "use the guess", which follows the name, type and color as they change.
  const [formality, setFormality] = useState(item?.formality);
  const [warmth, setWarmth] = useState(item?.warmth);
  const [colorHex, setColorHex] = useState(item?.colorHex);
  const [wearableOpen, setWearableOpen] = useState(item?.wearableOpen);
  const [patterned, setPatterned] = useState(item?.patterned);
  const [price, setPrice] = useState((item as WishItem | undefined)?.priceVnd?.toString() ?? "");
  const [url, setUrl] = useState((item as WishItem | undefined)?.url ?? "");
  const [inWash, setInWash] = useState(item?.inWash ?? false);
  const guess = guessAttributes({ name, category, color });
  const label = ([viLabel, enLabel]: [string, string]) => (vi ? viLabel : enLabel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function selectImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    const pick = ++latestPick.current;
    setPhoto(undefined);
    setWantCut(!item?.imageId || Boolean(item.originalImageId));
    setError("");
    setPreparing(Boolean(file));
    if (!file) return;
    try {
      const original = await shrinkImage(file);
      const { cut, hex, patterned: looks } = await cutPhoto(original).catch(() => ({ cut: null, hex: undefined, patterned: undefined }));
      if (pick !== latestPick.current) return;
      setPhoto({ original, cut, hex, patterned: looks, stored: false });
      setWantCut(true);
      setDropImage(false);
    } catch {
      if (pick !== latestPick.current) return;
      input.value = "";
      setError(vi ? "Không đọc được ảnh này. Hãy dùng ảnh JPEG hoặc PNG, tối đa 40 MB." : "This image could not be read. Use a JPEG or PNG up to 40 MB.");
    }
    if (pick === latestPick.current) setPreparing(false);
  }

  async function toggleCut(on: boolean) {
    setWantCut(on);
    if (photo || !item?.imageId) return;
    // First change to a stored photo: load it, so both versions are at hand.
    const pick = ++latestPick.current;
    setError("");
    setPreparing(true);
    try {
      const original = await readImage(item.originalImageId ?? item.imageId);
      if (!original) throw new Error("The photo is missing");
      const { cut, hex, patterned: looks } = await cutPhoto(original).catch(() => ({ cut: null, hex: undefined, patterned: undefined }));
      if (pick === latestPick.current) setPhoto({ original, cut, hex, patterned: looks, stored: true });
    } catch {
      if (pick !== latestPick.current) return;
      setWantCut(!on);
      setError(vi ? "Không mở được ảnh đã lưu. Ảnh cũ vẫn giữ nguyên." : "The stored photo could not be opened. It was left as it is.");
    }
    if (pick === latestPick.current) setPreparing(false);
  }

  const cut = wantCut ? photo?.cut : null;
  const dropping = dropImage && (!photo || photo.stored);
  const photoHex = dropping ? undefined : photo?.hex;
  // What the user wrote or picked wins. The photo only fills in a color nobody gave.
  const fromPhoto = colorHex || namesColor(color) || namesColor(name) ? undefined : photoHex;
  const shownHex = colorHex ?? fromPhoto ?? guess.colorHex;
  const photoPatterned = !dropping && photo?.patterned && namesPattern(name) === undefined;
  const guessedPattern = guess.patterned || Boolean(photoPatterned);
  const hasPhoto = Boolean(photo || item?.imageId);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving || preparing) return;
    const draft = { name: name.trim(), category, color: color.trim() || (fromPhoto ? colorName(fromPhoto, language) : ""), folderId: known(folderId) || undefined, formality, warmth, colorHex: colorHex ?? fromPhoto, wearableOpen: category === "top" ? wearableOpen : undefined, patterned: isClothing(category) ? patterned ?? (photoPatterned || undefined) : undefined, inWash: inWash || undefined };
    if (wish && url.trim() && !webAddress(url)) { setError(vi ? "Link cần bắt đầu bằng https://" : "The link must start with https://"); return; }
    const details = wish ? { ...draft, priceVnd: Number(price) || undefined, url: webAddress(url) } : draft;
    const [add, update] = wish ? [addWish, updateWish] : [addItem, updateItem];
    setSaving(true);
    setError("");
    try {
      if (item) await update(item.id, details, dropping ? null : photo && (cut ?? photo.original), cut ? photo?.original : undefined);
      else await add(details, photo && (cut ?? photo.original), cut ? photo?.original : undefined);
      onSaved(draft.folderId);
    } catch (cause) {
      setError(isStorageFull(cause)
        ? (vi ? "Thiết bị đã hết chỗ lưu. Hãy xóa bớt món đồ rồi thử lại." : "This device is out of storage. Remove an item and try again.")
        : (vi ? "Chưa lưu được món đồ. Hãy thử lại." : "Could not save the item. Try again."));
      setSaving(false);
    }
  }

  const title = wish && !item ? (vi ? "Món bạn đang cân nhắc" : "Something you might buy") : item ? (vi ? "Sửa món đồ" : "Edit item") : (vi ? "Thêm vào tủ đồ" : "Add to your closet");
  return <form className="glass-panel closet-form" aria-label={title} onSubmit={save}>
    <div className="form-heading"><div><h2>{title}</h2><p>{item ? item.name : wish ? (vi ? "Dùng ảnh cửa hàng hoặc ảnh chụp màn hình đều được. Món này chưa vào tủ đồ cho tới khi bạn mua." : "A store photo or a screenshot works. It stays out of your closet until you buy it.") : (vi ? "Chọn thư mục để cất món đồ này nhé." : "Choose a folder for your piece.")}</p></div></div>
    <div className="form-grid">
      <label>{vi ? "Tên món đồ" : "Item name"}<input autoFocus className="form-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required placeholder={vi ? "Ví dụ: Áo sơ mi trắng" : "e.g. White shirt"} /></label>
      {!wish && <label>{vi ? "Thư mục" : "Folder"}<select className="form-input" value={folderId} onChange={(e) => setFolderId(e.target.value)}><option value="">{vi ? "Chưa phân loại" : "Unsorted"}</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>}
      <label>{vi ? "Loại" : "Category"}<select className="form-input" value={category} onChange={(e) => setCategory(e.target.value as ClosetCategory)}>{(Object.keys(categories) as ClosetCategory[]).map((value) => <option key={value} value={value}>{categoryLabel(value, language)}</option>)}</select></label>
      <label>{vi ? "Màu sắc (tùy chọn)" : "Color (optional)"}<input className="form-input" value={color} onChange={(e) => setColor(e.target.value)} maxLength={60} placeholder={fromPhoto && `${vi ? "Từ ảnh" : "From photo"}: ${colorName(fromPhoto, language)}`} /></label>
      <label>{item?.imageId ? (vi ? "Đổi hình ảnh" : "Replace image") : (vi ? "Hình ảnh (tùy chọn)" : "Image (optional)")}<input className="form-input" type="file" accept="image/*" onChange={(e) => selectImage(e.target)} /></label>
      {wish && <label>{vi ? "Giá, đồng (tùy chọn)" : "Price in VND (optional)"}<input className="form-input" type="number" inputMode="numeric" min={0} step={1000} value={price} onChange={(e) => setPrice(e.target.value)} /></label>}
      {wish && <label>{vi ? "Link sản phẩm (tùy chọn)" : "Product link (optional)"}<input className="form-input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} placeholder="https://" /></label>}
      {hasPhoto && <div className="photo-preview">
        <div className="closet-image">{photo ? <BlobImage blob={cut ?? photo.original} alt={vi ? "Ảnh sẽ lưu" : "Photo to be saved"} className={cut ? "is-cutout" : undefined} /> : item && <ClosetImage {...photoOf(item)} alt={vi ? "Ảnh hiện tại" : "Current image"} fallback="…" />}</div>
        <div className="photo-options">
          <label className="check-label"><input type="checkbox" checked={wantCut && photo?.cut !== null} disabled={preparing || dropping || photo?.cut === null} onChange={(e) => toggleCut(e.target.checked)} />{vi ? "Tách nền" : "Remove background"}</label>
          {item?.imageId && <label className="check-label"><input type="checkbox" checked={dropping} disabled={preparing || Boolean(photo && !photo.stored)} onChange={(e) => setDropImage(e.target.checked)} />{vi ? "Bỏ ảnh này" : "Remove this image"}</label>}
          <p role="status">{preparing ? (vi ? "Đang xử lý ảnh…" : "Preparing image…") : !photo ? "" : photo.cut === null ? (vi ? "Chưa tách được nền ảnh này nên sẽ dùng ảnh gốc. Ảnh chụp trên nền trơn, khác màu món đồ và sáng đều sẽ dễ tách hơn." : "The background could not be removed, so the photo is used as it is. A plain, evenly lit ground in another color works best.") : cut ? (vi ? "Đã tách nền ngay trên thiết bị. Nếu món đồ bị mất góc, bỏ chọn để dùng ảnh gốc." : "Background removed on this device. If part of the item is missing, untick this to use the photo.") : (vi ? "Sẽ lưu ảnh gốc." : "The photo will be saved as it is.")}</p>
          {photoHex && <p className="photo-color"><span style={{ background: photoHex }} aria-hidden="true" />{vi ? "Màu trong ảnh" : "Color in the photo"}: {colorName(photoHex, language)}{shownHex !== photoHex && <button type="button" className="inline-action" onClick={() => { setColorHex(photoHex); setColor(colorName(photoHex, language)); }}>{vi ? "Dùng màu này" : "Use this color"}</button>}</p>}
        </div>
      </div>}
    </div>
    <details className="match-details">
      <summary>{vi ? "Chi tiết để phối đồ" : "Details for outfit matching"}</summary>
      <p>{vi ? "Stylese tự đoán từ tên, loại, màu và ảnh. Chỉ cần sửa khi đoán sai." : "Stylese guesses these from the name, category, color and photo. Change them only if a guess is wrong."}</p>
      <div className="form-grid">
        <label>{vi ? "Độ trang trọng" : "Formality"}<select className="form-input" value={formality ?? ""} onChange={(e) => setFormality((e.target.value || undefined) as Formality | undefined)}><option value="">{vi ? "Tự đoán" : "Guess"}: {label(FORMALITY_LABELS[guess.formality])}</option>{FORMALITIES.map((value) => <option key={value} value={value}>{label(FORMALITY_LABELS[value])}</option>)}</select></label>
        <label>{vi ? "Độ ấm" : "Warmth"}<select className="form-input" value={warmth ?? ""} onChange={(e) => setWarmth((e.target.value || undefined) as Warmth | undefined)}><option value="">{vi ? "Tự đoán" : "Guess"}: {label(WARMTH_LABELS[guess.warmth])}</option>{WARMTHS.map((value) => <option key={value} value={value}>{label(WARMTH_LABELS[value])}</option>)}</select></label>
        <div className="match-color"><label>{vi ? "Màu để phối" : "Matching color"}{colorHex ? "" : fromPhoto ? (vi ? " (từ ảnh)" : " (from the photo)") : vi ? " (tự đoán)" : " (guessed)"}<input type="color" value={shownHex} onChange={(e) => setColorHex(e.target.value)} /></label>{colorHex && <button type="button" className="glass-button" onClick={() => setColorHex(undefined)}>{vi ? "Dùng màu tự đoán" : "Use the guess"}</button>}</div>
        <div className="match-checks">
          {category === "top" && <label className="check-label"><input type="checkbox" checked={wearableOpen ?? guess.wearableOpen} onChange={(e) => setWearableOpen(e.target.checked === guess.wearableOpen ? undefined : e.target.checked)} />{vi ? "Mặc mở như áo khoác được" : "Can be worn open over another top"}</label>}
          {isClothing(category) && <label className="check-label"><input type="checkbox" checked={patterned ?? guessedPattern} onChange={(e) => setPatterned(e.target.checked === guessedPattern ? undefined : e.target.checked)} />{vi ? "Có họa tiết (kẻ, hoa, chấm bi…)" : "Has a pattern (stripes, flowers, dots…)"}{patterned === undefined && photoPatterned && (vi ? " · từ ảnh" : " · from the photo")}</label>}
          {!wish && <label className="check-label"><input type="checkbox" checked={inWash} onChange={(e) => setInWash(e.target.checked)} />{vi ? "Đang giặt, chưa mặc được" : "In the wash"}</label>}
        </div>
      </div>
    </details>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="closet-actions"><button className="glass-primary" type="submit" disabled={saving || preparing}>{preparing ? (vi ? "Đang xử lý ảnh…" : "Preparing image…") : saving ? (vi ? "Đang lưu…" : "Saving…") : item ? (vi ? "Lưu thay đổi" : "Save changes") : (vi ? "Lưu món đồ" : "Save item")}</button><button className="glass-button" type="button" onClick={onCancel}>{vi ? "Hủy" : "Cancel"}</button></div>
  </form>;
}
