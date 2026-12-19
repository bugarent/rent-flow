"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import type { TourLocationChoice } from "@/lib/tours/tour-location-options";
import { PARTNER_BASE } from "@/lib/routes";

const fieldClass =
  "w-full min-h-11 rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#5b4a8a]";

export function TourListingEditor({
  initial,
  locations,
}: {
  initial: DedicatedTour;
  locations: TourLocationChoice[];
}) {
  const router = useRouter();
  const { locale } = usePartnerLocale();
  const [tour, setTour] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const groups: { country: string; items: TourLocationChoice[] }[] = [];
  for (const loc of locations) {
    const last = groups[groups.length - 1];
    if (last && last.country === loc.country) last.items.push(loc);
    else groups.push({ country: loc.country, items: [loc] });
  }

  const patch = (partial: Partial<DedicatedTour>) => setTour((prev) => ({ ...prev, ...partial }));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError("");
    try {
      const urls = [...tour.imageUrls];
      for (const file of Array.from(files).slice(0, 8 - urls.length)) {
        const body = new FormData();
        body.append("file", file);
        body.append("kind", "tour");
        const res = await fetch("/api/partners/uploads", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) throw new Error(typeof data.error === "string" ? data.error : "Upload failed");
        urls.push(String(data.url));
      }
      patch({ imageUrls: urls });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const removeTour = async () => {
    if (!initial.slug) return;
    const ok = window.confirm(
      uiText(locale, "Delete this tour?", "წავშალოთ ეს ტური?", "Удалить этот тур?"),
    );
    if (!ok) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/partner/tours", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: initial.slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Delete failed");
      router.push(`${PARTNER_BASE}/tours`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
      setBusy(false);
    }
  };

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/partner/tours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tour),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Save failed");
      router.push(`${PARTNER_BASE}/tours`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
        {initial.slug
          ? uiText(locale, "Edit tour", "ტურის რედაქტირება", "Редактировать тур")
          : uiText(locale, "Add a tour", "ტურის დამატება", "Добавить тур")}
      </h1>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{uiText(locale, "Basic information", "ძირითადი ინფორმაცია", "Основное")}</h2>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Title", "სათაური", "Название")}</span>
          <input className={fieldClass} value={tour.title} onChange={(event) => patch({ title: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Location", "მდებარეობა", "Локация")}</span>
          <select
            className={fieldClass}
            value={tour.locationId}
            onChange={(event) => {
              const loc = locations.find((item) => item.id === event.target.value);
              if (!loc) return;
              patch({ locationId: loc.id, locationName: loc.city, countryName: loc.country, countryIso2: loc.countryIso2 });
            }}
          >
            {groups.map((group) => (
              <optgroup key={group.country} label={group.country}>
                {group.items.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.city}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="mt-1 block text-sm text-slate-500">
            {locations.length
              ? uiText(
                  locale,
                  "Cities and regions of your operating countries.",
                  "ოპერირების ქვეყნების ქალაქები და რეგიონები.",
                  "Города и регионы стран, где вы работаете.",
                )
              : uiText(
                  locale,
                  "Add an operating country on your profile to choose a city.",
                  "ქალაქის ასარჩევად პროფილში დაამატეთ ოპერირების ქვეყანა.",
                  "Добавьте страну работы в профиле, чтобы выбрать город.",
                )}
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Category", "თემა", "Тема")}</span>
          <input className={fieldClass} value={tour.category} onChange={(event) => patch({ category: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Short summary", "მოკლე აღწერა", "Кратко")}</span>
          <textarea className={fieldClass} rows={2} value={tour.summary} onChange={(event) => patch({ summary: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Full description", "სრული აღწერა", "Полное описание")}</span>
          <textarea className={fieldClass} rows={4} value={tour.description} onChange={(event) => patch({ description: event.target.value })} />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-bold">{uiText(locale, "Duration", "ხანგრძლივობა", "Длительность")}</span>
            <input className={fieldClass} value={tour.durationLabel} onChange={(event) => patch({ durationLabel: event.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold">{uiText(locale, "Hours", "საათი", "Часы")}</span>
            <input className={fieldClass} inputMode="decimal" value={String(tour.durationHours)} onChange={(event) => patch({ durationHours: Number(event.target.value) || 0 })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold">{uiText(locale, "Price from, EUR €", "ფასი, EUR €", "Цена, EUR €")}</span>
            <input className={fieldClass} inputMode="decimal" value={String(tour.priceEur)} onChange={(event) => patch({ priceEur: Number(event.target.value) || 0 })} />
          </label>
        </div>
        <ListEditor
          title={uiText(locale, "Times", "დროები", "Время")}
          items={tour.timeslots}
          onChange={(timeslots) => patch({ timeslots })}
        />
      </section>

      <ListEditor title={uiText(locale, "What's included", "რა შედის", "Что входит")} items={tour.includedItems} onChange={(includedItems) => patch({ includedItems })} />
      <ListEditor title={uiText(locale, "What's not included", "რა არ შედის", "Что не входит")} items={tour.notIncludedItems} onChange={(notIncludedItems) => patch({ notIncludedItems })} />
      <ListEditor title={uiText(locale, "Itinerary", "მარშრუტი", "Маршрут")} items={tour.itinerary} onChange={(itinerary) => patch({ itinerary })} />

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Start point", "დასაწყისი", "Старт")}</span>
          <input className={fieldClass} value={tour.startPoint} onChange={(event) => patch({ startPoint: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "End point", "დასასრული", "Финиш")}</span>
          <input className={fieldClass} value={tour.endPoint} onChange={(event) => patch({ endPoint: event.target.value })} />
        </label>
        <ListEditor title={uiText(locale, "Languages", "ენები", "Языки")} items={tour.languages} onChange={(languages) => patch({ languages })} />
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{uiText(locale, "Additional information", "დამატებითი ინფორმაცია", "Дополнительно")}</span>
          <textarea className={fieldClass} rows={3} value={tour.additionalInfo} onChange={(event) => patch({ additionalInfo: event.target.value })} />
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{uiText(locale, "Tickets, EUR €", "ბილეთები, EUR €", "Билеты, EUR €")}</h2>
        {tour.tickets.map((ticket, index) => (
          <div key={`${ticket.id}-${index}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
            <input className={fieldClass} value={ticket.title} onChange={(event) => {
              const tickets = [...tour.tickets];
              tickets[index] = { ...ticket, title: event.target.value };
              patch({ tickets });
            }} />
            <input className={fieldClass} value={ticket.note} onChange={(event) => {
              const tickets = [...tour.tickets];
              tickets[index] = { ...ticket, note: event.target.value };
              patch({ tickets });
            }} />
            <input className={fieldClass} inputMode="decimal" value={String(ticket.priceEur)} onChange={(event) => {
              const tickets = [...tour.tickets];
              tickets[index] = { ...ticket, priceEur: Number(event.target.value) || 0 };
              patch({ tickets });
            }} />
            <button type="button" className="min-h-11 rounded-md px-3 text-sm font-bold text-red-700" onClick={() => patch({ tickets: tour.tickets.filter((_, i) => i !== index) })}>
              {uiText(locale, "Remove", "წაშლა", "Удалить")}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="min-h-11 rounded-md border px-3 text-sm font-bold"
          onClick={() => patch({ tickets: [...tour.tickets, { id: `ticket-${tour.tickets.length + 1}`, title: "Adult", note: "", priceEur: tour.priceEur }] })}
        >
          {uiText(locale, "Add ticket", "ბილეთის დამატება", "Добавить билет")}
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{uiText(locale, "Photos", "ფოტოები", "Фото")}</h2>
        <input type="file" accept="image/*" multiple className="block w-full text-sm" onChange={(event) => void upload(event.target.files)} />
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tour.imageUrls.map((url) => (
            <li key={url} className="min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={tour.title || "Tour photo"} className="aspect-[16/10] w-full rounded-lg object-cover" />
              <button type="button" className="mt-1 min-h-11 text-sm font-bold text-red-700" onClick={() => patch({ imageUrls: tour.imageUrls.filter((item) => item !== url) })}>
                {uiText(locale, "Remove", "წაშლა", "Удалить")}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" disabled={busy} onClick={() => void save()} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60 sm:w-auto">
          {busy ? "…" : uiText(locale, "Save tour", "ტურის შენახვა", "Сохранить тур")}
        </button>
        {initial.slug ? (
          <button type="button" disabled={busy} onClick={() => void removeTour()} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-red-300 bg-white px-4 text-sm font-extrabold text-red-700 disabled:opacity-60 sm:w-auto">
            {uiText(locale, "Delete tour", "ტურის წაშლა", "Удалить тур")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ListEditor({ title, items, onChange }: { title: string; items: string[]; onChange: (items: string[]) => void }) {
  return (
    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-base font-extrabold text-[#0b1f4b]">{title}</h2>
      {items.map((item, index) => (
        <div key={`${title}-${index}`} className="flex gap-2">
          <input
            className={fieldClass}
            value={item}
            onChange={(event) => {
              const next = [...items];
              next[index] = event.target.value;
              onChange(next);
            }}
          />
          <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-bold text-red-700" onClick={() => onChange(items.filter((_, i) => i !== index))}>
            ×
          </button>
        </div>
      ))}
      <button type="button" className="min-h-11 rounded-md border px-3 text-sm font-bold" onClick={() => onChange([...items, ""])}>
        +
      </button>
    </section>
  );
}
