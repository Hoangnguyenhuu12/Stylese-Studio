"use client";
import { useState } from "react";
import type { ClosetFolder, ClosetItem } from "@/lib/closet";

const NEW_FOLDER = "new-folder";
type Props = {
  item: ClosetItem;
  folders: ClosetFolder[];
  language: "vi" | "en";
  onMove: (item: ClosetItem, folderId: string) => void;
  /** Resolves to false when the folder could not be made, so the typed name stays. */
  onMoveToNew: (item: ClosetItem, name: string) => Promise<boolean>;
};

/** Pick a folder for an item, or name a new one right here. */
export function MoveTo({ item, folders, language, onMove, onMoveToNew }: Props) {
  const vi = language === "vi";
  const [step, setStep] = useState<"pick" | "name" | "back">("pick");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const known = folders.some((folder) => folder.id === item.folderId);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    const moved = await onMoveToNew(item, name.trim());
    setSaving(false);
    if (moved) { setName(""); setStep("pick"); }
  }

  if (step === "name") return <form className="move-item" onSubmit={create} onKeyDown={(event) => { if (event.key === "Escape") setStep("back"); }}>
    <label>{vi ? "Tên thư mục mới" : "New folder name"}<input autoFocus className="form-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required placeholder={vi ? "Ví dụ: Đi làm" : "e.g. Work"} /></label>
    <div className="move-actions">
      <button type="submit" className="look-action" disabled={saving || !name.trim()}>{vi ? "Tạo và chuyển" : "Create and move"}</button>
      <button type="button" className="look-action" onClick={() => setStep("back")}>{vi ? "Hủy" : "Cancel"}</button>
    </div>
  </form>;
  return <label className="move-item">{vi ? "Chuyển đến" : "Move to"}
    <select autoFocus={step === "back"} className="form-input" value={known ? item.folderId : ""} onChange={(event) => { if (event.target.value === NEW_FOLDER) setStep("name"); else onMove(item, event.target.value); }} aria-label={`${vi ? "Chuyển" : "Move"} ${item.name}`}>
      <option value="">{vi ? "Chưa phân loại" : "Unsorted"}</option>
      {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
      <option value={NEW_FOLDER}>{vi ? "+ Thư mục mới…" : "+ New folder…"}</option>
    </select>
  </label>;
}
