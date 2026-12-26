"use client";
import { useState } from "react";
import { removePlan, savePlan, type Plan } from "@/lib/closet";
import { addDays, lastDay } from "@/lib/wardrobe/planner";
import { localDate } from "@/lib/wardrobe/wear";
import { usePreferences } from "../../components/preferences";
import { ClosetShell, TooFewPieces, useClosetPieces } from "../closet-shell";
import { UndoBar } from "../undo-bar";
import { PlanForm } from "./plan-form";
import { PlanView } from "./plan-view";

export default function PlanPage() {
  const { language } = usePreferences();
  const vi = language === "vi";
  const { plans, pieces } = useClosetPieces();
  const [openId, setOpenId] = useState("");
  const [creating, setCreating] = useState(false);
  const [removed, setRemoved] = useState<Plan | null>(null);
  const [failed, setFailed] = useState(false);
  const has = (category: string) => pieces.some((piece) => piece.category === category);
  const today = localDate();
  // Without a choice, the plan that is on now or comes next.
  const coming = [...plans].filter((plan) => lastDay(plan) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const open = plans.find((plan) => plan.id === openId) ?? coming ?? plans[0];
  const shortDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(vi ? "vi-VN" : "en-US", { day: "numeric", month: "numeric" });

  function run(change: Promise<unknown>, done?: () => void) { change.then(() => { setFailed(false); done?.(); }, () => setFailed(true)); }

  return <ClosetShell title={{ vi: "Kế hoạch mặc", en: "Plan what to wear" }} intro={{ vi: "Chọn sẵn đồ cho chuyến đi hoặc cả tuần, kèm danh sách đồ cần xếp vào vali.", en: "Choose outfits for a trip or the week ahead, with a packing list." }}>
    {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
    {!has("dress") && !(has("top") && has("bottom")) && !open ? <TooFewPieces language={language} /> : <>
      {plans.length > 0 && <div className="plan-switch"><div className="view-switch" role="group" aria-label={vi ? "Kế hoạch của bạn" : "Your plans"}>{plans.map((plan) => <button key={plan.id} type="button" aria-pressed={!creating && plan === open} onClick={() => { setOpenId(plan.id); setCreating(false); }}>{plan.name} <span>{shortDate(plan.startDate)}–{shortDate(addDays(plan.startDate, plan.days.length - 1))}</span></button>)}</div>
        {!creating && <button type="button" className="glass-primary" onClick={() => setCreating(true)}>{vi ? "+ Kế hoạch mới" : "+ New plan"}</button>}</div>}
      {creating || !open
        ? <PlanForm language={language} onSaved={(id) => { setOpenId(id); setCreating(false); }} onCancel={plans.length ? () => setCreating(false) : undefined} />
        : <PlanView key={open.id} plan={open} language={language} onRemove={() => run(removePlan(open.id), () => setRemoved(open))} />}
    </>}
    <UndoBar message={removed ? `${vi ? "Đã xóa kế hoạch" : "Plan deleted"}: ${removed.name}` : ""} language={language} onUndo={() => { if (removed) run(savePlan(removed), () => { setOpenId(removed.id); setRemoved(null); }); }} onDone={() => setRemoved(null)} />
  </ClosetShell>;
}
