"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { tourCardSrc } from "@/lib/tours/tour-card-src";
import { tourPhotoCopy } from "@/lib/tours/tour-photo-copy";
import { tourUi } from "@/lib/tours/tour-ui";

const MAX_PHOTOS = 8;

export function TourPhotoUploader({
  locale,
  urls,
  alt,
  disabled,
  onUpload,
  onRemove,
}: {
  locale: string;
  urls: string[];
  alt: string;
  disabled: boolean;
  onUpload: (files: File[]) => Promise<void>;
  onRemove: (url: string) => void;
}) {
  const copy = tourPhotoCopy(locale);
  const [uploading, setUploading] = useState(false);

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-base font-extrabold text-[#0b1f4b]">{tourUi(locale, "Photos", "ფოტოები", "Фото")}</h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {urls.map((url) => (
          <li key={url} className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={tourCardSrc(url)}
              alt={alt || tourUi(locale, "Tour photo", "ტურის ფოტო", "Фото тура")}
              className="aspect-[16/10] w-full rounded-lg object-cover"
            />
            <button
              type="button"
              disabled={disabled}
              className="mt-1 min-h-11 text-sm font-bold text-red-700 disabled:opacity-60"
              onClick={() => onRemove(url)}
            >
              {tourUi(locale, "Remove", "წაშლა", "Удалить")}
            </button>
          </li>
        ))}
        {urls.length < MAX_PHOTOS ? (
          <li className={urls.length ? "min-w-0" : "col-span-full min-w-0"}>
            <label
              className={`relative flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-3 text-center text-sm font-bold text-slate-600 hover:border-[#5b4a8a] hover:bg-slate-100 focus-within:border-[#5b4a8a] ${
                urls.length ? "aspect-[16/10]" : "min-h-40"
              } ${disabled ? "pointer-events-none opacity-60" : ""}`}
            >
              <ImagePlus className="h-7 w-7 text-slate-400" aria-hidden />
              <span className="break-words">{uploading ? copy.uploading : copy.upload}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={disabled}
                className="sr-only"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (!files.length) return;
                  setUploading(true);
                  void onUpload(files).finally(() => setUploading(false));
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
