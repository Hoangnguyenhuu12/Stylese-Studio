"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { addItem, categories, categoryLabel, isStorageFull, type ClosetCategory, type ClosetFolder } from "@/lib/closet";
import { cutPhoto, pictureRatio, shrinkImage } from "@/lib/image";
import { colorName, firstCategory, isPhotoFile, nameFromFile, plainName } from "@/lib/photo-details";
import { guessAttributes, isClothing, namesColor, namesPattern } from "@/lib/wardrobe/attributes";
import { BlobImage } from "./blob-image";

type Ready = { original: Blob; cut: Blob | null };
type Row = {
  id: string;
  file: File;
  status: "waiting" | "working" | "ready" | "failed";
  photo?: Ready;
  wantCut: boolean;
  /** Empty means "name it after its type and color". */
  name: string;
  category: ClosetCategory;
  /** Set once the user picks a type, so the guess leaves it alone. */
  categoryPicked: boolean;
  hex: string;
  /** What the photo looks like, and the user's own answer once given. */
  photoPatterned: boolean;
  patterned?: boolean;
};

type Props = {
  folders: ClosetFolder[];
  defaultFolderId?: string;
  language: "vi" | "en";
  /** Called after items were stored. */
  onSaved: (folderId: string | undefined) => void;
};

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
const carriesFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes("Files"));
/** A file field takes its own drops. */
const onFileField = (event: DragEvent) => event.target instanceof Element && Boolean(event.target.closest("input[type=file]"));

/** Add many photos at once: pick or drop them, check the guesses, save them together. */
export function PhotoUploader({ folders, defaultFolderId, language, onSaved }: Props) {
  const vi = language === "vi";
  const [rows, setRows] = useState<Row[]>([]);
  const [folderChoice, setFolderChoice] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number>();
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const queue = useRef<Row[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const known = useRef<Row[]>([]);

  const wanted = folderChoice ?? defaultFolderId;
  const folderId = folders.some((folder) => folder.id === wanted) ? wanted! : "";
  const saving = saved !== undefined;
  const ready = rows.filter((row) => row.status === "ready");
  const failed = rows.filter((row) => row.status === "failed").length;
  const finished = ready.length + failed;
  const busy = finished < rows.length;
  const guessedPattern = (row: Row) => namesPattern(row.name) ?? row.photoPatterned;
  const nameOf = (row: Row) => row.name.trim() || plainName(row.category, row.hex, language);

  const change = useCallback((id: string, patch: (row: Row) => Partial<Row>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch(row) } : row)));
  }, []);

  /** Prepare the queued photos one at a time, to keep memory use low on phones. */
  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    for (let row = queue.current.shift(); row && alive.current; row = queue.current.shift()) {
      const { id, file, name } = row;
      change(id, () => ({ status: "working" }));
      try {
        const original = await shrinkImage(file);
        const { cut, hex, patterned } = await cutPhoto(original);
        const ratio = cut ? await pictureRatio(cut) : undefined;
        change(id, (current) => {
          const category = current.categoryPicked ? current.category : firstCategory(name, ratio);
          // A color in the file name beats the average of the photo.
          return { status: "ready", photo: { original, cut }, wantCut: cut !== null, category, hex: namesColor(name) ? guessAttributes({ name, category, color: "" }).colorHex : hex, photoPatterned: patterned };
        });
      } catch { change(id, () => ({ status: "failed" })); }
    }
    running.current = false;
  }, [change]);

  const add = useCallback((files: File[]) => {
    const photos = files.filter(isPhotoFile);
    const fresh: Row[] = [];
    for (const file of photos) {
      if ([...known.current, ...fresh].some((row) => sameFile(row.file, file))) continue;
      const name = nameFromFile(file.name);
      fresh.push({ id: crypto.randomUUID(), file, status: "waiting", wantCut: true, name, category: firstCategory(name), categoryPicked: false, hex: "#8c8c8c", photoPatterned: false });
    }
    const notPhotos = files.length - photos.length, repeated = photos.length - fresh.length;
    setNote([
      notPhotos && (vi ? `Bỏ qua ${notPhotos} tệp không phải ảnh.` : `Skipped ${notPhotos} ${notPhotos === 1 ? "file that is not a photo" : "files that are not photos"}.`),
      repeated && (vi ? `Bỏ qua ${repeated} ảnh đã có trong danh sách.` : `Skipped ${repeated} ${repeated === 1 ? "photo" : "photos"} already in the list.`),
    ].filter(Boolean).join(" "));
    setError("");
    if (!fresh.length) return;
    known.current = [...known.current, ...fresh];
    queue.current.push(...fresh);
    setRows((current) => [...current, ...fresh]);
    void run();
  }, [run, vi]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Photos can be dropped anywhere on the page.
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      const field = onFileField(event);
      if (!field) event.preventDefault();
      setDragging(!field && !saving);
    };
    const leave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false); };
    const drop = (event: DragEvent) => {
      setDragging(false);
      if (!carriesFiles(event) || onFileField(event)) return;
      event.preventDefault();
      if (!saving) add([...event.dataTransfer!.files]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
  }, [add, saving]);

  // Leaving the site would lose photos that are not saved yet.
  const unsaved = rows.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function drop(ids: Set<string>) {
    queue.current = queue.current.filter((row) => !ids.has(row.id));
    known.current = known.current.filter((row) => !ids.has(row.id));
    setRows((current) => current.filter((row) => !ids.has(row.id)));
  }
  function remove(id: string) {
    drop(new Set([id]));
    heading.current?.focus();
  }
  function cancel() {
    if (!window.confirm(vi ? `Bỏ ${rows.length} ảnh chưa lưu?` : `Discard ${rows.length} unsaved ${rows.length === 1 ? "photo" : "photos"}?`)) return;
    drop(new Set(rows.map((row) => row.id)));
    setNote("");
    setError("");
    picker.current?.focus();
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || saving || !ready.length) return;
    setError("");
    setNote("");
    setSaved(0);
    const done = new Set<string>();
    let problem = "";
    for (const row of ready) {
      const cut = row.wantCut ? row.photo!.cut : null;
      try {
        await addItem({ name: nameOf(row), category: row.category, color: colorName(row.hex, language), colorHex: row.hex, patterned: isClothing(row.category) ? row.patterned ?? (guessedPattern(row) || undefined) : undefined, folderId: folderId || undefined }, cut ?? row.photo!.original, cut ? row.photo!.original : undefined);
        done.add(row.id);
        setSaved(done.size);
      } catch (cause) {
        const left = ready.length - done.size;
        problem = isStorageFull(cause)
          ? (vi ? `Thiết bị đã hết chỗ lưu. Đã lưu ${done.size} món, còn ${left} món vẫn ở đây.` : `This device is out of storage. Saved ${done.size}; the other ${left} are still here.`)
          : (vi ? `Đã lưu ${done.size} món, còn ${left} món chưa lưu được. Hãy thử lại.` : `Saved ${done.size}; ${left} could not be saved. Try again.`);
        break;
      }
    }
    drop(done);
    setSaved(undefined);
    setError(problem);
    if (!problem) setNote(vi ? `Đã thêm ${done.size} món vào tủ đồ.` : `Added ${done.size} ${done.size === 1 ? "item" : "items"} to your closet.`);
    if (done.size) onSaved(folderId || undefined);
  }

  const progress = saving
    ? (vi ? `Đang lưu ${saved}/${ready.length} món…` : `Saving ${saved} of ${ready.length}…`)
    : busy ? (vi ? `Đang xử lý ảnh ${finished + 1}/${rows.length}…` : `Preparing photo ${finished + 1} of ${rows.length}…`)
    : rows.length ? (vi ? `${ready.length} ảnh đã sẵn sàng${failed ? `, ${failed} ảnh không đọc được` : ""}.` : `${ready.length} ${ready.length === 1 ? "photo" : "photos"} ready${failed ? `, ${failed} could not be read` : ""}.`) : "";
  const title = vi ? "Thêm nhiều ảnh" : "Add many photos";

  return <div className={dragging ? "uploader is-dragging" : "uploader"}>
    <div className="uploader-drop">
      <p>{dragging ? (vi ? "Thả ảnh ra để thêm vào tủ đồ" : "Drop to add to your closet") : (vi ? "Kéo thả ảnh vào trang này, mỗi ảnh một món. Nền được tách ngay trên thiết bị." : "Drop photos anywhere on this page, one item per photo. Backgrounds are removed on this device.")}</p>
      <label className="glass-button uploader-pick">{vi ? "Chọn nhiều ảnh" : "Choose photos"}<input ref={picker} type="file" accept="image/*" multiple disabled={saving} onChange={(event) => { add([...(event.target.files ?? [])]); event.target.value = ""; }} /></label>
    </div>
    <p className="uploader-note" role="status">{[progress, note].filter(Boolean).join(" ")}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {rows.length > 0 && <form className="glass-panel closet-form" aria-label={title} onSubmit={save}>
      <div className="form-heading"><h2 ref={heading} tabIndex={-1}>{title}</h2><p>{vi ? "Tên, loại, màu và họa tiết được đoán từ tên tệp và hình ảnh. Sửa chỗ nào chưa đúng rồi lưu." : "Names, categories, colors and patterns are guessed from the file name and the photo. Fix any that are wrong, then save."}</p></div>
      <fieldset disabled={saving}>
        <ul className="upload-grid">{rows.map((row) => {
          const cut = row.wantCut ? row.photo?.cut : null;
          const label = row.status === "ready" ? nameOf(row) : row.file.name;
          return <li key={row.id}>
            <div className="closet-image">{row.photo ? <BlobImage blob={cut ?? row.photo.original} alt={label} className={cut ? "is-cutout" : undefined} /> : <span>{row.status === "failed" ? "!" : row.status === "working" ? (vi ? "Đang xử lý…" : "Preparing…") : (vi ? "Đang chờ" : "Waiting")}</span>}</div>
            {row.status === "failed" ? <p className="upload-problem"><strong>{row.file.name}</strong>{vi ? "Không đọc được ảnh này. Hãy dùng ảnh JPEG hoặc PNG, tối đa 40 MB." : "This image could not be read. Use a JPEG or PNG up to 40 MB."}</p> : <>
              <label>{vi ? "Tên" : "Name"}<input className="form-input" value={row.name} maxLength={100} placeholder={row.status === "ready" ? plainName(row.category, row.hex, language) : "…"} onChange={(event) => change(row.id, () => ({ name: event.target.value }))} /></label>
              <label>{vi ? "Loại" : "Category"}<select className="form-input" value={row.category} onChange={(event) => change(row.id, () => ({ category: event.target.value as ClosetCategory, categoryPicked: true }))}>{(Object.keys(categories) as ClosetCategory[]).map((value) => <option key={value} value={value}>{categoryLabel(value, language)}</option>)}</select></label>
              {row.status === "ready" && <>
                <label className="upload-color"><input type="color" value={row.hex} onChange={(event) => change(row.id, () => ({ hex: event.target.value }))} />{vi ? "Màu" : "Color"}: {colorName(row.hex, language)}</label>
                {isClothing(row.category) && <label className="check-label"><input type="checkbox" checked={row.patterned ?? guessedPattern(row)} onChange={(event) => change(row.id, () => ({ patterned: event.target.checked }))} />{vi ? "Có họa tiết" : "Patterned"}</label>}
                {row.photo?.cut ? <label className="check-label"><input type="checkbox" checked={row.wantCut} onChange={(event) => change(row.id, () => ({ wantCut: event.target.checked }))} />{vi ? "Tách nền" : "Remove background"}</label> : <p className="upload-hint">{vi ? "Chưa tách được nền, sẽ dùng ảnh gốc." : "Background not removed; the photo is used as it is."}</p>}
              </>}
            </>}
            <button type="button" className="remove-item" onClick={() => remove(row.id)} aria-label={`${vi ? "Bỏ ảnh" : "Discard"} ${label}`}>{vi ? "Bỏ ảnh này" : "Discard"}</button>
          </li>;
        })}</ul>
        <label className="upload-folder">{vi ? "Lưu tất cả vào thư mục" : "Save all to folder"}<select className="form-input" value={folderId} onChange={(event) => setFolderChoice(event.target.value)}><option value="">{vi ? "Chưa phân loại" : "Unsorted"}</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
        <div className="closet-actions"><button className="glass-primary" type="submit" disabled={busy || !ready.length}>{saving || busy ? progress : vi ? `Lưu ${ready.length} món` : `Save ${ready.length} ${ready.length === 1 ? "item" : "items"}`}</button><button className="glass-button" type="button" onClick={cancel}>{vi ? "Hủy" : "Cancel"}</button></div>
      </fieldset>
    </form>}
  </div>;
}
