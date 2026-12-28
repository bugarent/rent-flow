"use client";

import { useState, type CSSProperties } from "react";
import { displayImageUrl } from "@/lib/media/display-image";
import { cn } from "@/lib/utils";

/**
 * Listing photo inside the preview: the gallery thumbnail shows at once and a
 * screen-sized copy replaces it, instead of waiting on the full original.
 */
export function LightboxPhoto({
  src,
  thumbnail,
  className,
  style,
}: {
  src: string;
  thumbnail?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const preview = displayImageUrl(src, 1200, { forSrcset: true });
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState(0);
  const shown = failed ? src : preview;
  const placeholder = thumbnail && thumbnail !== shown ? thumbnail : "";

  const measure = (node: HTMLImageElement) => {
    if (node.naturalWidth > 0 && node.naturalHeight > 0) setRatio(node.naturalWidth / node.naturalHeight);
  };
  const ready = (node: HTMLImageElement) => {
    measure(node);
    setLoaded(true);
  };

  return (
    <div
      className="relative max-h-[min(70dvh,640px)] w-full"
      style={{ aspectRatio: ratio || 4 / 3 }}
    >
      {!loaded && placeholder ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={(node) => {
            if (node?.complete && !ratio) measure(node);
          }}
          src={placeholder}
          alt=""
          draggable={false}
          className={cn(className, "absolute inset-0 h-full w-full")}
          style={style}
          onLoad={(e) => measure(e.currentTarget)}
        />
      ) : null}
      {!loaded && !placeholder ? (
        <span
          className="absolute inset-0 m-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700"
          aria-hidden
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={shown}
        ref={(node) => {
          if (!loaded && node?.complete && node.naturalWidth > 0) ready(node);
        }}
        src={shown}
        alt=""
        draggable={false}
        decoding="async"
        className={cn(className, "absolute inset-0 h-full w-full", !loaded && "opacity-0")}
        style={style}
        onLoad={(e) => ready(e.currentTarget)}
        onError={() => {
          if (!failed && shown !== src) setFailed(true);
          else setLoaded(true);
        }}
      />
    </div>
  );
}
