"use client";
import Link from "next/link";
import { useState } from "react";
import { sampleDrafts } from "@/lib/sample-closet";
import { addFolder, addSample, categories, categoryLabel, photoOf, removeFolder, removeItem, removeSample, renameFolder, restoreItem, SAMPLE_PREFIX, searchItems, updateItem, useClosetState, type ClosetCategory, type ClosetItem, type RemovedItem } from "@/lib/closet";
import { usePreferences } from "../components/preferences";
import GlassFolder from "@/components/ui/glass-folder-cards";
import { ClosetBackup } from "./backup";
import { ClosetImage } from "./closet-image";
import { ClosetTabs } from "./closet-tabs";
import { ItemForm } from "./item-form";
import { MoveTo } from "./move-to";
import { RunningText } from "./running-text";
import { PhotoUploader } from "./photo-uploader";
import { UndoRemove } from "./undo-remove";

const UNSORTED = "unsorted";
export default function ClosetPage() {
  const { status, items, folders, legacyFailed, wishes, plans, shop } = useClosetState();
  const { language, theme } = usePreferences();
  const vi = language === "vi";
  const [active, setActive] = useState<string | null>(null);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  /** "new", the id of the item being edited, or null when the form is closed. */
  const [itemForm, setItemForm] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ClosetCategory | "">("");
  const [error, setError] = useState("");
  /** Items deleted on this visit, the latest last. */
  const [removed, setRemoved] = useState<RemovedItem[]>([]);
  const knownIds = new Set(folders.map(folder => folder.id));
  const unsorted = items.filter(item => !item.folderId || !knownIds.has(item.folderId));
  const selected = active === UNSORTED ? unsorted : items.filter(item => item.folderId === active);
  const activeFolder = folders.find(folder => folder.id === active);
  const editedItem = items.find(item => item.id === itemForm);
  const hasSample = items.some(item => item.id.startsWith(SAMPLE_PREFIX));
  const searching = Boolean(query.trim() || category);
  const results = searching ? searchItems(items, folders, query, category) : [];

  async function attempt(change: () => Promise<unknown>, message: string) {
    try { await change(); setError(""); return true; } catch { setError(message); return false; }
  }
  async function saveFolder(event: React.FormEvent) {
    event.preventDefault();
    const value = folderName.trim();
    if (!value) return;
    if (folders.some(folder => folder.id !== editingFolder && folder.name.toLocaleLowerCase() === value.toLocaleLowerCase())) { setError(vi ? "Tên thư mục đã tồn tại." : "A folder with this name already exists."); return; }
    const saved = await attempt(async () => {
      if (editingFolder) await renameFolder(editingFolder, value);
      else setActive((await addFolder(value)).id);
    }, vi ? "Không thể lưu thư mục trên thiết bị." : "Could not save the folder on this device.");
    if (saved) { setFolderName(""); setEditingFolder(null); setShowFolderForm(false); }
  }
  async function deleteFolder(id: string, title: string) {
    if (!window.confirm(vi ? `Xóa thư mục “${title}”? Các món đồ sẽ được chuyển vào Chưa phân loại.` : `Delete “${title}”? Its items will move to Unsorted.`)) return;
    const next = items.some(item => item.folderId === id) || unsorted.length ? UNSORTED : null;
    if (await attempt(() => removeFolder(id), vi ? "Không thể xóa thư mục." : "Could not delete the folder.")) setActive(next);
  }
  function move(item: ClosetItem, destination: string) {
    void attempt(() => updateItem(item.id, { folderId: destination || undefined }), vi ? "Không thể chuyển món đồ." : "Could not move the item.");
  }
  /** A name that is already taken moves the item to that folder. */
  function moveToNew(item: ClosetItem, name: string) {
    return attempt(async () => {
      const same = folders.find(folder => folder.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      await updateItem(item.id, { folderId: (same ?? await addFolder(name)).id });
    }, vi ? "Không thể chuyển món đồ." : "Could not move the item.");
  }
  async function remove(item: ClosetItem) {
    await attempt(async () => {
      const gone = await removeItem(item.id);
      if (gone) setRemoved((current) => [...current, gone]);
      if (itemForm === item.id) setItemForm(null);
    }, vi ? "Không thể cập nhật tủ đồ." : "Could not update your closet.");
  }
  async function undoRemove(last: RemovedItem) {
    if (!await attempt(() => restoreItem(last), vi ? "Chưa khôi phục được món đồ. Hãy thử lại." : "Could not bring the item back. Try again.")) return;
    setRemoved((current) => current.filter((entry) => entry !== last));
    if (!searching) setActive(knownIds.has(last.item.folderId || "") ? last.item.folderId! : UNSORTED);
    requestAnimationFrame(() => document.getElementById(`edit-${last.item.id}`)?.focus());
  }
  function closeItemForm() {
    const id = itemForm;
    setItemForm(null);
    // Put keyboard focus back on the item that was being edited.
    if (id && id !== "new") requestAnimationFrame(() => document.getElementById(`edit-${id}`)?.focus());
  }
  function itemSaved(folderId: string | undefined) {
    if (itemForm === "new") { setQuery(""); setCategory(""); }
    // A search keeps its results; otherwise open the folder the item is in.
    if (itemForm === "new" || !searching) setActive(folderId || UNSORTED);
    setError("");
    closeItemForm();
  }
  function photosSaved(folderId: string | undefined) {
    clearSearch();
    setActive(folderId || UNSORTED);
  }
  function trySample() {
    return attempt(() => addSample(vi ? "Tủ đồ mẫu" : "Sample closet", sampleDrafts(language)), vi ? "Chưa thêm được tủ đồ mẫu. Hãy thử lại." : "Could not add the sample closet. Try again.");
  }
  async function dropSample() {
    if (await attempt(removeSample, vi ? "Chưa xóa được đồ mẫu. Hãy thử lại." : "Could not remove the sample items. Try again.")) { setActive(null); setItemForm(null); }
  }
  function clearSearch() { setQuery(""); setCategory(""); }

  function folderCard(id: string, title: string, entries: ClosetItem[]) {
    return <article className="folder-card" key={id}>
      <GlassFolder key={`${theme}-${language}-${id}-${entries.map(item => item.id).join("-")}`} label={title} meta={vi ? `${entries.length} món đồ` : `${entries.length} ${entries.length === 1 ? "piece" : "pieces"}`} tone={theme} locale={language} art="none" action="none" width={260} appear={false} open={active === id} onOpenChange={opened => setActive(opened ? id : null)} files={entries.slice(-4).map(item => ({ name: item.name, meta: categoryLabel(item.category, language), href: `#closet-item-${item.id}` }))} />
      <button className="folder-select" type="button" onClick={() => setActive(id)} aria-pressed={active === id}>{vi ? "Xem tất cả" : "View all"} <span aria-hidden="true">↗</span></button>
    </article>;
  }
  function itemGrid(entries: ClosetItem[]) {
    return <div className="closet-grid">{[...entries].reverse().map(item => <article id={`closet-item-${item.id}`} className="closet-card glass-panel" key={item.id}>
      <div className="closet-image"><ClosetImage {...photoOf(item)} alt={item.name} fallback={categoryLabel(item.category, language)} /></div>
      <div className="closet-card-body">
        <div className="closet-card-text"><RunningText as="h3">{item.name}</RunningText><RunningText as="p">{categoryLabel(item.category, language) + (item.color ? ` · ${item.color}` : "")}</RunningText></div>
        <div className="item-actions">
          <button type="button" id={`edit-${item.id}`} className="remove-item" onClick={() => { setItemForm(item.id); setShowFolderForm(false); setError(""); }} aria-label={`${vi ? "Sửa" : "Edit"} ${item.name}`}>{vi ? "Sửa" : "Edit"}</button>
          <button type="button" className="remove-item" onClick={() => remove(item)} aria-label={`${vi ? "Xóa" : "Remove"} ${item.name}`}>{vi ? "Xóa" : "Remove"}</button>
        </div>
      </div>
      <MoveTo item={item} folders={folders} language={language} onMove={move} onMoveToNew={moveToNew} />
    </article>)}</div>;
  }

  const heading = <div><h1>{vi ? "Tủ đồ của bạn" : "Your closet"}</h1><p>{vi ? "Sắp xếp tủ đồ theo cách bạn thích và lưu lại những món mình yêu." : "Create your own folders and keep your favorite pieces together."}</p></div>;
  if (status !== "ready") return <main className="site-shell"><div className="workspace closet-workspace"><div className="workspace-heading">{heading}</div>
    {status === "loading"
      ? <p className="storage-note" role="status">{vi ? "Đang mở tủ đồ…" : "Opening your closet…"}</p>
      : <p className="form-error" role="alert">{vi ? "Trình duyệt không mở được nơi lưu tủ đồ. Đồ của bạn chưa bị xóa. Hãy tải lại trang, hoặc thử tắt chế độ ẩn danh." : "This browser could not open the closet storage. Nothing was deleted. Reload the page, or try leaving private browsing."}</p>}
  </div></main>;

  return <main className="site-shell"><div className="workspace closet-workspace">
    <div className="workspace-heading">{heading}<div className="closet-actions"><button className="glass-button" type="button" aria-expanded={showFolderForm} onClick={() => { setEditingFolder(null); setFolderName(""); setShowFolderForm(!showFolderForm); setError(""); }}>{vi ? "+ Tạo thư mục" : "+ New folder"}</button><button className="glass-primary" type="button" aria-expanded={itemForm === "new"} onClick={() => { setItemForm(itemForm === "new" ? null : "new"); setError(""); }}>{vi ? "+ Thêm món đồ" : "+ Add an item"}</button></div></div>
    <ClosetTabs language={language} />
    <p className="storage-note">{vi ? "Tủ đồ và hình ảnh được lưu trên trình duyệt của thiết bị này, chưa đồng bộ sang thiết bị khác." : "Your closet and images are stored in this browser, not synced across devices."} <Link href="/closet/guide" className="inline-action">{vi ? "Cách dùng tủ đồ" : "How to use your closet"}</Link></p>
    {legacyFailed && <p className="form-error" role="alert">{vi ? "Chưa chuyển được đồ đã lưu trước đây. Dữ liệu cũ vẫn còn trên thiết bị, trang sẽ thử lại khi bạn tải lại." : "Items saved earlier could not be moved yet. The old data is still on this device, and reloading tries again."}</p>}
    {showFolderForm && <form className="glass-panel closet-form folder-form" aria-label={vi ? "Thông tin thư mục" : "Folder details"} onSubmit={saveFolder}><label>{vi ? "Tên thư mục" : "Folder name"}<input autoFocus className="form-input" value={folderName} onChange={e => setFolderName(e.target.value)} maxLength={60} required placeholder={vi ? "Ví dụ: Áo thun" : "e.g. T-shirts"}/></label><div className="closet-actions"><button className="glass-primary" type="submit">{vi ? "Lưu thư mục" : "Save folder"}</button><button className="glass-button" type="button" onClick={() => { setShowFolderForm(false); setEditingFolder(null); }}>{vi ? "Hủy" : "Cancel"}</button></div></form>}
    {(itemForm === "new" || editedItem) && <ItemForm key={itemForm} item={editedItem} folders={folders} defaultFolderId={active ?? undefined} language={language} onSaved={itemSaved} onCancel={closeItemForm} />}
    <PhotoUploader folders={folders} defaultFolderId={active ?? undefined} language={language} onSaved={photosSaved} />
    {error && <p className="form-error" role="alert">{error}</p>}
    {items.length === 0 && <div className="sample-note"><div><h2>{vi ? "Muốn xem thử trước?" : "Want to look around first?"}</h2><p>{vi ? "Mở một tủ đồ mẫu có sẵn áo, quần, giày và phụ kiện để thử phối đồ, lên kế hoạch. Bạn xóa được đồ mẫu bất cứ lúc nào." : "Open a sample closet with clothes, shoes and accessories to try outfits and plans. You can remove it at any time."}</p></div><button type="button" className="glass-primary" onClick={trySample}>{vi ? "Thử tủ đồ mẫu" : "Try the sample closet"}</button></div>}
    {hasSample && <div className="sample-note" role="status"><div><h2>{vi ? "Bạn đang có đồ mẫu trong tủ" : "Your closet has sample items"}</h2><p>{vi ? "Khi thêm đồ của mình, hãy xóa đồ mẫu để gợi ý chỉ dùng món bạn có. Đồ của bạn được giữ nguyên." : "When you add your own clothes, remove the samples so outfits only use what you own. Your own items stay."}</p></div><div className="closet-actions"><Link href="/closet/outfits" className="glass-primary">{vi ? "Xem bộ đồ" : "See outfits"}</Link><button type="button" className="glass-button" onClick={dropSample}>{vi ? "Xóa đồ mẫu" : "Remove samples"}</button></div></div>}
    {items.length > 0 && <div className="closet-search" role="search">
      <label>{vi ? "Tìm trong tủ đồ" : "Search your closet"}<input type="search" className="form-input" value={query} onChange={e => setQuery(e.target.value)} placeholder={vi ? "Tên, màu, loại hoặc thư mục" : "Name, color, type or folder"} /></label>
      <label>{vi ? "Loại" : "Category"}<select className="form-input" value={category} onChange={e => setCategory(e.target.value as ClosetCategory | "")}><option value="">{vi ? "Tất cả" : "All"}</option>{(Object.keys(categories) as ClosetCategory[]).map(value => <option key={value} value={value}>{categoryLabel(value, language)}</option>)}</select></label>
      {searching && <button type="button" className="glass-button" onClick={clearSearch}>{vi ? "Xóa tìm kiếm" : "Clear search"}</button>}
    </div>}
    {searching ? <section className="folder-contents" aria-labelledby="results-heading">
      <div className="section-heading folder-contents-heading"><h2 id="results-heading" role="status">{vi ? `Tìm thấy ${results.length} món` : `${results.length} ${results.length === 1 ? "item" : "items"} found`}</h2></div>
      {results.length ? itemGrid(results) : <div className="folder-empty glass-panel"><p>{vi ? "Không có món nào khớp. Thử từ khác hoặc chọn loại khác nhé." : "Nothing matches. Try another word or category."}</p></div>}
    </section> : <>
      <section aria-labelledby="folders-heading"><div className="section-heading closet-list-heading"><h2 id="folders-heading">{vi ? "Thư mục của bạn" : "Your folders"}</h2></div><p className="folder-hint">{vi ? "Mở thư mục để xem những món đồ bên trong nhé." : "Open a folder to see its pieces."}</p>
        {folders.length || unsorted.length ? <div className="folder-grid">{folders.map(folder => folderCard(folder.id, folder.name, items.filter(item => item.folderId === folder.id)))}{unsorted.length > 0 && folderCard(UNSORTED, vi ? "Chưa phân loại" : "Unsorted", unsorted)}</div> : <div className="empty-closet glass-panel"><div className="empty-mark" aria-hidden="true" /><h2>{vi ? "Bắt đầu với một thư mục" : "Start with a folder"}</h2><p>{vi ? "Tạo thư mục cho áo thun, quần dài hoặc bất kỳ nhóm đồ nào bạn muốn." : "Create a folder for T-shirts, trousers, or any group you like."}</p><button type="button" className="glass-button" onClick={() => { setEditingFolder(null); setFolderName(""); setShowFolderForm(true); }}>{vi ? "Tạo thư mục" : "Create a folder"}</button></div>}
      </section>
      {active && (active === UNSORTED || activeFolder) && <section className="folder-contents" aria-labelledby="contents-heading"><div className="section-heading folder-contents-heading"><div><h2 id="contents-heading">{activeFolder?.name || (vi ? "Chưa phân loại" : "Unsorted")} <span className="item-count">{selected.length}</span></h2></div>{activeFolder && <div className="closet-actions"><button type="button" className="glass-button" onClick={() => { setEditingFolder(activeFolder.id); setFolderName(activeFolder.name); setShowFolderForm(true); window.scrollTo({top:0,behavior:"smooth"}); }}>{vi ? "Đổi tên" : "Rename"}</button><button type="button" className="glass-button" onClick={() => deleteFolder(activeFolder.id, activeFolder.name)}>{vi ? "Xóa thư mục" : "Delete folder"}</button></div>}</div>
        {selected.length ? itemGrid(selected) : <div className="folder-empty glass-panel"><p>{vi ? "Thư mục này còn trống. Thêm món đồ đầu tiên nhé!" : "This folder has no pieces yet."}</p><button type="button" className="glass-button" onClick={() => setItemForm("new")}>{vi ? "Thêm món đồ" : "Add an item"}</button></div>}
      </section>}
    </>}
    <UndoRemove removed={removed} language={language} onUndo={undoRemove} onDone={() => setRemoved([])} />
    <ClosetBackup itemCount={items.length} otherCount={folders.length + wishes.length + plans.length + shop.length} language={language} />
  </div></main>;
}
