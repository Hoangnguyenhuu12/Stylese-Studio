/* Local images are supplied by the user and stay on the device. */
/* eslint-disable @next/next/no-img-element */
"use client";
import { useCallback } from "react";

/** Shows a picture that has not been stored yet. */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const show = useCallback((image: HTMLImageElement) => {
    const url = URL.createObjectURL(blob);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img ref={show} alt={alt} className={className} />;
}
