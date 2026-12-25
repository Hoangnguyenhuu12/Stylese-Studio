"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function ClosetTabs({ language }: { language: "vi" | "en" }) {
  const pathname = usePathname();
  const tabs = language === "vi" ? [["/closet", "Món đồ"], ["/closet/outfits", "Phối đồ"], ["/closet/rate", "Chấm điểm"]] : [["/closet", "Items"], ["/closet/outfits", "Outfits"], ["/closet/rate", "Rate"]];
  return <nav className="closet-tabs" aria-label={language === "vi" ? "Các phần của tủ đồ" : "Closet sections"}>{tabs.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}</nav>;
}
