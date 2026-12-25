"use client";

import Image from "next/image";
import { useState } from "react";
import { API_URL } from "@/lib/api";

/** Catalog photo that falls back to the category initials when no file is available. */
export function ProductImage({ itemId, category, title, className }: { itemId: string; category: string; title: string; className: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-brand-soft flex items-center justify-center text-brand font-bold ${className}`}>
      {failed ? (
        <span aria-hidden="true">{category.slice(0, 2).toUpperCase()}</span>
      ) : (
        <Image
          src={`${API_URL}/api/images/${encodeURIComponent(itemId)}`}
          alt={title}
          fill
          unoptimized
          className="object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
