"use client";

import { useMemo, useRef, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { compressImageForUpload } from "@/lib/files/compress-image";
import type { TourCoverPlace, TourPlaceCoverMap } from "@/lib/tours/tour-place-covers";

export function TourPlaceCoversManager({
  places: initial,
  embedded = false,
}: {
  places: TourCoverPlace[];
  embedded?: boolean;
}) {
  const { locale } = useAdminLocale();
  const tx = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
  const [places, setPlaces] = useState(initial);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingId = useRef("");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return places;
    return places.filter((place) => `${place.city} ${place.country}`.toLowerCase().includes(needle));
  }, [places, query]);

  const applyCovers = (covers: TourPlaceCoverMap) => {
    setPlaces((prev) => prev.map((place) => ({ ...place, coverUrl: covers[place.id] || "" })));
  };

  const pick = (id: string) => {
    pendingId.current = id;
    fileRef.current?.click();
  };

  const upload = async (file: File) => {
    const id = pendingId.current;
    if (!id) return;
    setBusy(id);
    setNotice(null);
    try {
      const small = await compressImageForUpload(file, { maxEdge: 2400, targetBytes: 1_600_000 });
      const body = new FormData();
      body.set("file", small);
      body.set("kind", "tour");
      const uploaded = await fetch("/api/admin/uploads", { method: "POST", body });
      const uploadedData = (await uploaded.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!uploaded.ok || !uploadedData.url) throw new Error(uploadedData.error || "upload failed");
      const saved = await fetch("/api/admin/tour-covers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: id, url: uploadedData.url }),
      });
      const savedData = (await saved.json().catch(() => ({}))) as { covers?: TourPlaceCoverMap; error?: string };
      if (!saved.ok || !savedData.covers) throw new Error(savedData.error || "save failed");
      applyCovers(savedData.covers);
      setNotice({ id, ok: true, text: tx("Saved — live on the tours page", "შენახულია — უკვე ჩანს ტურების გვერდზე", "Сохранено — уже на странице туров") });
    } catch (error) {
      setNotice({
        id,
        ok: false,
        text: `${tx("Upload failed", "ატვირთვა ვერ მოხერხდა", "Не удалось загрузить")}: ${error instanceof Error ? error.message : ""}`,
      });
    } finally {
      setBusy("");
    }
  };

  const remove = async (id: string) => {
    const ok = window.confirm(
      tx(
        "Remove this cover and show the tour photo again?",
        "წავშალოთ ეს ყდა და დაბრუნდეს ტურის ფოტო?",
        "Удалить обложку и вернуть фото тура?",
      ),
    );
    if (!ok) return;
    setBusy(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/tour-covers?locationId=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { covers?: TourPlaceCoverMap; error?: string };
      if (!res.ok || !data.covers) throw new Error(data.error || "delete failed");
      applyCovers(data.covers);
      setNotice({ id, ok: true, text: tx("Cover removed", "ყდა წაიშალა", "Обложка удалена") });
    } catch (error) {
      setNotice({
        id,
        ok: false,
        text: error instanceof Error ? error.message : tx("Could not delete", "წაშლა ვერ მოხერხდა", "Не удалось удалить"),
      });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className={embedded ? "w-full space-y-4" : "mx-auto w-full max-w-6xl space-y-4 px-3 py-4 sm:px-4"}>
      <div className="space-y-1">
        {embedded ? (
          <h3 className="text-lg font-extrabold text-[#0b1f4b]">
            {tx("Tour destination covers", "ტურების ყდის სურათები", "Обложки направлений")}
          </h3>
        ) : (
          <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
            {tx("Tour destination covers", "ტურების ყდის სურათები", "Обложки направлений")}
          </h1>
        )}
        <p className="text-sm leading-relaxed text-slate-600">
          {tx(
            "These photos are the main cards on the tours page — Kutaisi, Tbilisi, Rome and the other cities. Upload, replace or remove a cover. Without a cover, the card uses the first tour photo.",
            "ეს ფოტოები ტურების გვერდის მთავარი ბარათებია — ქუთაისი, თბილისი, რომი და დანარჩენი ქალაქები. ატვირთეთ, შეცვალეთ ან წაშალეთ ყდა. ყდის გარეშე ბარათი ტურის პირველ ფოტოს იყენებს.",
            "Эти фото — главные карточки на странице туров: Кутаиси, Тбилиси, Рим и другие города. Загрузите, замените или удалите обложку. Без обложки карточка берёт первое фото тура.",
          )}
        </p>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={tx("Search a city", "მოძებნეთ ქალაქი", "Найти город")}
        className="w-full min-h-11 rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#5b4a8a]"
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((place) => {
          const src = place.coverUrl || place.fallbackUrl;
          const working = busy === place.id;
          return (
            <li key={place.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="relative aspect-[16/10] bg-slate-200">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" className="h-full w-full object-cover" />
                ) : null}
                <span
                  className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-extrabold ${
                    place.coverUrl ? "bg-emerald-600 text-white" : "bg-white/90 text-slate-700"
                  }`}
                >
                  {place.coverUrl
                    ? tx("Uploaded cover", "ატვირთული ყდა", "Загруженная обложка")
                    : tx("Tour photo", "ტურის ფოტო", "Фото тура")}
                </span>
              </div>
              <div className="space-y-2 p-3">
                <p className="min-w-0 truncate text-base font-extrabold text-[#0b1f4b]">{place.city}</p>
                <p className="truncate text-sm text-slate-500">{place.country}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => pick(place.id)}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0b1f4b] px-3 text-sm font-bold text-white hover:bg-[#16336e] disabled:opacity-50"
                  >
                    <ImageUp className="h-4 w-4" aria-hidden />
                    {working
                      ? tx("Processing…", "მუშავდება…", "Обработка…")
                      : place.coverUrl
                        ? tx("Replace", "შეცვლა", "Заменить")
                        : tx("Upload", "ატვირთვა", "Загрузить")}
                  </button>
                  {place.coverUrl ? (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void remove(place.id)}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                      {tx("Delete", "წაშლა", "Удалить")}
                    </button>
                  ) : null}
                </div>
                {notice?.id === place.id ? (
                  <p className={`text-sm font-semibold ${notice.ok ? "text-emerald-700" : "text-red-700"}`}>{notice.text}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 ? (
        <p className="text-sm text-slate-500">{tx("No city matches that search.", "ასეთი ქალაქი ვერ მოიძებნა.", "Город не найден.")}</p>
      ) : null}
    </div>
  );
}
