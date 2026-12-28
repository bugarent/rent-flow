"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { createPortal } from "react-dom";
import { Crop, Download, Minus, Plus, X } from "lucide-react";
import { PartnerImageEditor } from "@/components/partner/partner-image-editor";
import { LightboxPhoto } from "@/components/partner/lightbox-photo";
import { useVisualViewportBox } from "@/components/partner/use-visual-viewport-box";
import { cn } from "@/lib/utils";

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.25;

function fileNameFromUrl(src: string) {
  try {
    const path = new URL(src, typeof window !== "undefined" ? window.location.origin : "http://local").pathname;
    const base = path.split("/").pop() || "document";
    return base.includes(".") ? base : `${base}.jpg`;
  } catch {
    return "document.jpg";
  }
}

async function downloadImage(src: string) {
  const name = fileNameFromUrl(src);
  try {
    const res = await fetch(src, { mode: "cors" });
    if (!res.ok) throw new Error("fetch failed");
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  } catch {
    const a = document.createElement("a");
    a.href = src;
    a.download = name;
    a.target = "_blank";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

/** Preview dialog with zoom, pan (drag), and download — shared by partner + admin. */
export function PartnerImageLightbox({
  src,
  onClose,
  title,
  /** Kept for callers; dialog always opens centered in the viewport (no page scroll). */
  anchorRef: _anchorRef,
  /** When set, shows Edit — crop / rotate / reshape and replace the saved image. */
  onEdited,
  asDocument = false,
  locale = "en",
  listingPhoto = false,
  thumbnail,
}: {
  src: string | null;
  onClose: () => void;
  title?: string;
  anchorRef?: RefObject<HTMLElement | null>;
  onEdited?: (url: string) => void;
  asDocument?: boolean;
  locale?: string;
  /** Car / tour gallery photo: open a light screen-sized copy. */
  listingPhoto?: boolean;
  thumbnail?: string;
}) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [editing, setEditing] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const viewportBox = useVisualViewportBox(Boolean(src));

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    setEditing(false);
    dragOrigin.current = null;
  }, [src]);

  useEffect(() => {
    if (zoom <= 1) setOffset({ x: 0, y: 0 });
  }, [zoom]);

  useEffect(() => {
    if (!src) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)));
      if (e.key === "-" || e.key === "_") {
        setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)));
      }
      if (zoom > 1) {
        const step = 48;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setOffset((o) => ({ ...o, x: o.x + step }));
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setOffset((o) => ({ ...o, x: o.x - step }));
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setOffset((o) => ({ ...o, y: o.y + step }));
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setOffset((o) => ({ ...o, y: o.y - step }));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [src, onClose, zoom]);

  if (!src || !mounted) return null;

  const zoomIn = () => setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)));
  const zoomOut = () => setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)));
  const canPan = zoom > 1;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canPan || e.button !== 0) return;
    e.preventDefault();
    dragOrigin.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragOrigin.current;
    if (!origin || !canPan) return;
    setOffset({
      x: origin.ox + (e.clientX - origin.x),
      y: origin.oy + (e.clientY - origin.y),
    });
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragOrigin.current) return;
    dragOrigin.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!canPan) return;
    e.preventDefault();
    setOffset((o) => ({
      x: o.x - e.deltaX,
      y: o.y - e.deltaY,
    }));
  };

  const dialog = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-slate-900/45 p-3 sm:p-6"
      style={viewportBox}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="relative mx-auto flex max-h-full w-full min-w-0 max-w-[860px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-b border-slate-100 px-2 py-2 sm:gap-2 sm:px-3">
          {title ? (
            <p className="me-auto min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{title}</p>
          ) : (
            <span className="me-auto" />
          )}
          <button
            type="button"
            className="inline-flex h-10 w-10 shrink-0 items-center sm:h-8 sm:w-8 justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            onClick={zoomOut}
            disabled={zoom <= ZOOM_MIN}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[2.75rem] text-center sm:min-w-[3rem] text-xs font-bold tabular-nums text-slate-600">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="inline-flex h-10 w-10 shrink-0 items-center sm:h-8 sm:w-8 justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            onClick={zoomIn}
            disabled={zoom >= ZOOM_MAX}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
          {onEdited ? (
            <button
              type="button"
              className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full sm:h-8 sm:min-w-0 border border-sky-200 bg-sky-50 px-2.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
              onClick={() => setEditing(true)}
              title={locale === "ka" ? "კორექტირება" : locale === "ru" ? "Править" : "Edit"}
            >
              <Crop className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {locale === "ka" ? "კორექტირება" : locale === "ru" ? "Править" : "Edit"}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full sm:h-8 sm:min-w-0 border border-slate-200 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            onClick={() => void downloadImage(src)}
            title="Download"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>
          <button
            type="button"
            className="inline-flex h-10 w-10 shrink-0 items-center sm:h-8 sm:w-8 justify-center rounded-full text-slate-600 hover:bg-slate-100"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-50 p-3 sm:p-5 touch-none",
            canPan ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onWheel={onWheel}
        >
          {listingPhoto ? (
            <LightboxPhoto
              key={src}
              src={src}
              thumbnail={thumbnail}
              className={cn(
                "max-h-full max-w-full origin-center select-none object-contain",
                !dragging && "transition-transform duration-150",
              )}
              style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt=""
              draggable={false}
              className={cn(
                "max-h-[min(70dvh,640px)] w-auto max-w-full origin-center select-none object-contain",
                !dragging && "transition-transform duration-150",
              )}
              style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
            />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {createPortal(dialog, document.body)}
      {onEdited && src ? (
        <PartnerImageEditor
          src={src}
          open={editing}
          onClose={() => setEditing(false)}
          onSaved={onEdited}
          asDocument={asDocument}
          locale={locale}
        />
      ) : null}
    </>
  );
}
