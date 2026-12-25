/* Local images are supplied by the user and stored in the browser. */
/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useState, type ReactNode } from "react";
import { readImage, type PhotoRef } from "@/lib/closet";

/** Shows a photo stored on this device, or `fallback` while it loads or when there is none. */
export function ClosetImage({ imageId, cutout, alt, fallback }: PhotoRef & { alt: string; fallback: ReactNode }) {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!imageId) return;
    let active = true;
    let url = "";
    readImage(imageId).then((blob) => {
      if (!active || !blob) return;
      url = URL.createObjectURL(blob);
      setLoaded({ id: imageId, url });
    }).catch(() => undefined);
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [imageId]);
  return loaded && loaded.id === imageId ? <img src={loaded.url} alt={alt} className={cutout ? "is-cutout" : undefined} /> : <span>{fallback}</span>;
}
