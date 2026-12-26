"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function ClosetTabs({ language }: { language: "vi" | "en" }) {
  const pathname = usePathname();
  const tabs = language === "vi" ? [["/closet", "Món đồ"], ["/closet/outfits", "Phối đồ"], ["/closet/plan", "Kế hoạch"], ["/closet/shopping", "Cần mua"], ["/closet/rate", "Chấm điểm"]] : [["/closet", "Items"], ["/closet/outfits", "Outfits"], ["/closet/plan", "Plan"], ["/closet/shopping", "To buy"], ["/closet/rate", "Rate"]];
  return <nav className="closet-tabs" aria-label={language === "vi" ? "Các phần của tủ đồ" : "Closet sections"}>{tabs.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}</nav>;
}
