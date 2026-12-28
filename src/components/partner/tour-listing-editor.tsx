"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TourEditorBackdrop } from "@/components/partner/tour-editor-backdrop";
import { PartnerEurMoneyInput } from "@/components/partner/partner-eur-money-input";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { usePartnerMoney } from "@/components/providers/partner-money-context";
import { isAutoTourPeopleNote, tourCountryName, tourMinPeopleNote, tourPeopleNote, tourUi } from "@/lib/tours/tour-ui";
import { tourApiError } from "@/lib/tours/tour-api-errors";
import { cityDisplayName } from "@/lib/i18n/place-label";
import { partnerCurrencySymbol } from "@/lib/partners/pricing-currency";
import type { DedicatedTour, TourTicketOption } from "@/lib/tours/dedicated-catalog";
import type { TourLocationChoice } from "@/lib/tours/tour-location-options";
import { PARTNER_BASE } from "@/lib/routes";
import { prepareListingPhoto } from "@/lib/files/compress-image";
import { tourCardSrc } from "@/lib/tours/tour-card-src";

const fieldClass =
  "w-full min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#5b4a8a]";

function peopleCount(value: unknown, fallback: number) {
  const n = Math.trunc(Number(value));
  if (Number.isFinite(n) && n >= 1) return Math.min(500, n);
  return Math.max(1, fallback);
}

function peopleNote(locale: string, people: number) {
  return tourPeopleNote(locale, people);
}

function isAutoPeopleNote(note: string) {
  return isAutoTourPeopleNote(note);
}

function withTicketDefaults(tour: DedicatedTour, locale: string): DedicatedTour {
  const minPeople = peopleCount(tour.minPeople, 1);
  const source = tour.tickets.length
    ? tour.tickets
    : [{ id: "adult", title: tourUi(locale, "Adult", "ზრდასრული", "Взрослый"), note: "", priceEur: tour.priceEur, people: minPeople }];
  const tickets = source.map((ticket, index) => {
    const people = peopleCount(ticket.people, minPeople);
    const note = !ticket.note.trim() || isAutoPeopleNote(ticket.note) ? peopleNote(locale, people) : ticket.note;
    return {
      ...ticket,
      people,
      note,
      priceEur: index === 0 ? tour.priceEur : ticket.priceEur,
    };
  });
  return { ...tour, minPeople: peopleCount(tickets[0]?.people, minPeople), tickets };
}

export function TourListingEditor({
  initial,
  locations,
}: {
  initial: DedicatedTour & { moderationStatus?: string; rejectionNote?: string };
  locations: TourLocationChoice[];
}) {
  const router = useRouter();
  const { locale } = usePartnerLocale();
  const { pricingCurrency } = usePartnerMoney();
  const currencyMark = `${partnerCurrencySymbol(pricingCurrency)} ${pricingCurrency}`;
  const [tour, setTour] = useState(() => withTicketDefaults(initial, locale));

  useEffect(() => {
    setTour((prev) => withTicketDefaults(prev, locale));
  }, [locale]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const groups: { country: string; items: TourLocationChoice[] }[] = [];
  for (const loc of locations) {
    const country = tourCountryName(locale, loc.countryIso2, loc.country);
    const last = groups[groups.length - 1];
    if (last && last.country === country) last.items.push(loc);
    else groups.push({ country, items: [loc] });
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
        body.append("file", await prepareListingPhoto(file));
        body.append("kind", "listing");
        const res = await fetch("/api/partners/uploads", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) throw new Error(typeof data.error === "string" ? data.error : tourUi(locale, "Upload failed", "ატვირთვა ვერ მოხერხდა", "Не удалось загрузить"));
        urls.push(String(data.url));
      }
      patch({ imageUrls: urls });
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tourUi(locale, "Upload failed", "ატვირთვა ვერ მოხერხდა", "Не удалось загрузить")));
    } finally {
      setBusy(false);
    }
  };

  const removeTour = async () => {
    if (!initial.slug) return;
    const ok = window.confirm(
      tourUi(locale, "Delete this tour?", "წავშალოთ ეს ტური?", "Удалить этот тур?"),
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
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : tourUi(locale, "Delete failed", "წაშლა ვერ მოხერხდა", "Не удалось удалить"));
      router.push(`${PARTNER_BASE}/tours`);
      router.refresh();
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tourUi(locale, "Delete failed", "წაშლა ვერ მოხერხდა", "Не удалось удалить")));
      setBusy(false);
    }
  };

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const payload = withTicketDefaults(
        {
          ...tour,
          summary: tour.summary.trim() || tour.description.trim().slice(0, 180),
        },
        locale,
      );
      const res = await fetch("/api/partner/tours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : tourUi(locale, "Save failed", "შენახვა ვერ მოხერხდა", "Не удалось сохранить"));
      router.push(`${PARTNER_BASE}/tours`);
      router.refresh();
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tourUi(locale, "Save failed", "შენახვა ვერ მოხერხდა", "Не удалось сохранить")));
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4">
      <TourEditorBackdrop />
      <h1 className="w-fit max-w-full rounded-xl bg-white/85 px-3 py-1.5 text-2xl font-extrabold text-[#0b1f4b] shadow-sm backdrop-blur-sm">
        {initial.slug
          ? tourUi(locale, "Edit tour", "ტურის რედაქტირება", "Редактировать тур")
          : tourUi(locale, "Add a tour", "ტურის დამატება", "Добавить тур")}
      </h1>
      {initial.moderationStatus === "REJECTED" ? (
        <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          {tourUi(locale, "Rejected", "უარყოფილია", "Отклонён")}
          {initial.rejectionNote ? `: ${initial.rejectionNote}` : ""}
        </p>
      ) : initial.moderationStatus === "PENDING" || initial.moderationStatus === "PENDING_REMODERATION" ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">
          {tourUi(
            locale,
            "This tour is waiting for review. It appears on the public page after approval.",
            "ეს ტური მოდერაციას ელოდება. საჯარო გვერდზე დამტკიცების შემდეგ გამოჩნდება.",
            "Этот тур ждёт проверки. На публичной странице он появится после одобрения.",
          )}
        </p>
      ) : null}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{tourUi(locale, "Basic information", "ძირითადი ინფორმაცია", "Основное")}</h2>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Title", "სათაური", "Название")}</span>
          <input className={fieldClass} value={tour.title} onChange={(event) => patch({ title: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Location", "მდებარეობა", "Локация")}</span>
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
                  <option key={loc.id} value={loc.id} suppressHydrationWarning>
                    {cityDisplayName(locale, loc.city)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="mt-1 block text-sm text-slate-500">
            {locations.length
              ? tourUi(
                  locale,
                  "Cities and regions of your operating countries.",
                  "ოპერირების ქვეყნების ქალაქები და რეგიონები.",
                  "Города и регионы стран, где вы работаете.",
                )
              : tourUi(
                  locale,
                  "Add an operating country on your profile to choose a city.",
                  "ქალაქის ასარჩევად პროფილში დაამატეთ ოპერირების ქვეყანა.",
                  "Добавьте страну работы в профиле, чтобы выбрать город.",
                )}
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Full description", "სრული აღწერა", "Полное описание")}</span>
          <textarea
            className={fieldClass}
            rows={4}
            value={tour.description}
            placeholder={tourUi(
              locale,
              "Write what the tour is, where it goes, how long it lasts, and what guests will see.",
              "ჩაწერეთ რა ტურია, სად მიდის, რამდენ ხანს გრძელდება და რას ნახავენ სტუმრები.",
              "Напишите, что это за тур, куда он идёт, сколько длится и что увидят гости.",
            )}
            onChange={(event) => patch({ description: event.target.value })}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">
            {tourUi(locale, "Price", "ფასი", "Цена")}, {currencyMark}
          </span>
          <div className="w-full [&>div]:flex [&>div]:w-full [&>div]:items-center">
          <PartnerEurMoneyInput
            eurValue={tour.priceEur > 0 ? String(tour.priceEur) : ""}
            symbolOutside
            className={fieldClass}
            onEurChange={(eur) => {
              const priceEur = Number(eur) || 0;
              setTour((prev) => {
                const tickets = [...prev.tickets];
                if (tickets[0]) tickets[0] = { ...tickets[0], priceEur };
                return { ...prev, priceEur, tickets };
              });
            }}
          />
          </div>
          <span className="mt-1 block text-sm text-slate-500">
            {tourUi(
              locale,
              "This price uses the currency selected on your personal page.",
              "ფასი იწერება იმ ვალუტაში, რომელიც პირად გვერდზე გაქვთ არჩეული.",
              "Цена записывается в валюте, выбранной на личной странице.",
            )}
          </span>
        </label>
        <ListEditor
          title={tourUi(locale, "Times", "დროები", "Время")}
          items={tour.timeslots}
          onChange={(timeslots) => patch({ timeslots })}
        />
        <label className="flex min-h-11 items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 shrink-0"
            checked={Boolean(tour.guestChoosesTime)}
            onChange={(event) => patch({ guestChoosesTime: event.target.checked })}
          />
          <span className="text-sm leading-relaxed text-slate-700">
            {tourUi(
              locale,
              "The guest can choose their own start time when booking this tour.",
              "ამ ტურის ჯავშნისას სტუმარს შეუძლია სასურველი დაწყების დრო თავად აირჩიოს.",
              "При бронировании этого тура гость может сам выбрать удобное время начала.",
            )}
          </span>
        </label>
      </section>

      <ListEditor title={tourUi(locale, "What's included", "რა შედის", "Что входит")} items={tour.includedItems} onChange={(includedItems) => patch({ includedItems })} />
      <ListEditor title={tourUi(locale, "What's not included", "რა არ შედის", "Что не входит")} items={tour.notIncludedItems} onChange={(notIncludedItems) => patch({ notIncludedItems })} />
      <ListEditor title={tourUi(locale, "Itinerary", "მარშრუტი", "Маршрут")} items={tour.itinerary} onChange={(itinerary) => patch({ itinerary })} />

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Start point", "დასაწყისი", "Старт")}</span>
          <input className={fieldClass} value={tour.startPoint} onChange={(event) => patch({ startPoint: event.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "End point", "დასასრული", "Финиш")}</span>
          <input className={fieldClass} value={tour.endPoint} onChange={(event) => patch({ endPoint: event.target.value })} />
        </label>
        <ListEditor title={tourUi(locale, "Languages", "ენები", "Языки")} items={tour.languages} onChange={(languages) => patch({ languages })} />
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Additional information", "დამატებითი ინფორმაცია", "Дополнительно")}</span>
          <textarea
            className={fieldClass}
            rows={3}
            value={tour.additionalInfo}
            placeholder={tourUi(
              locale,
              "Shoes, fitness, voucher, children, weather — anything guests should know.",
              "ფეხსაცმელი, ფიზიკური მომზადება, ვაუჩერი, ბავშვები, ამინდი — რაც სტუმარმა უნდა იცოდეს.",
              "Обувь, подготовка, ваучер, дети, погода — всё, что гостю нужно знать.",
            )}
            onChange={(event) => patch({ additionalInfo: event.target.value })}
          />
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">
          {tourUi(locale, "Tickets", "ბილეთები", "Билеты")}, {currencyMark}
        </h2>
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">
          {tourMinPeopleNote(locale, peopleCount(tour.minPeople, 1))}
        </p>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-800">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0"
            checked={peopleCount(tour.minPeople, 1) === 1}
            onChange={(event) => {
              const minPeople = event.target.checked ? 1 : 2;
              const tickets = tour.tickets.map((ticket, index) => {
                if (index !== 0) return ticket;
                const note = !ticket.note.trim() || isAutoPeopleNote(ticket.note) ? peopleNote(locale, minPeople) : ticket.note;
                return { ...ticket, people: minPeople, note };
              });
              patch({ minPeople, tickets });
            }}
          />
          {tourUi(locale, "Guests can buy one ticket", "ერთი ბილეთის შეძენა შესაძლებელია", "Можно купить один билет")}
        </label>
        {peopleCount(tour.minPeople, 1) > 1 ? (
          <label className="block">
            <span className="mb-1 block text-xs font-bold">
              {tourUi(locale, "People required for this tour", "ტურისთვის აუცილებელი ადამიანები", "Сколько человек нужно для тура")}
            </span>
            <input
              className={fieldClass}
              inputMode="numeric"
              value={String(peopleCount(tour.minPeople, 1))}
              onChange={(event) => {
                const minPeople = Math.max(2, peopleCount(event.target.value.replace(/\D/g, ""), tour.minPeople));
                const tickets = tour.tickets.map((ticket, index) => {
                  if (index !== 0) return ticket;
                  const note = !ticket.note.trim() || isAutoPeopleNote(ticket.note) ? peopleNote(locale, minPeople) : ticket.note;
                  return { ...ticket, people: minPeople, note };
                });
                patch({ minPeople, tickets });
              }}
            />
          </label>
        ) : null}
        {tour.tickets.map((ticket, index) => (
          <TicketRow
            key={`${ticket.id}-${index}`}
            locale={locale}
            ticket={ticket}
            canRemove={tour.tickets.length > 1}
            onChange={(next) => {
              const tickets = [...tour.tickets];
              tickets[index] = next;
              const minPeople = index === 0 ? peopleCount(next.people, tour.minPeople) : tour.minPeople;
              const priceEur = index === 0 ? next.priceEur : tour.priceEur;
              patch({ tickets, minPeople, priceEur });
            }}
            onRemove={() => patch({ tickets: tour.tickets.filter((_, i) => i !== index) })}
          />
        ))}
        <button
          type="button"
          className="min-h-11 rounded-md border px-3 text-sm font-bold"
          onClick={() => {
            const people = peopleCount(tour.minPeople, 1);
            patch({
              tickets: [
                ...tour.tickets,
                {
                  id: `ticket-${tour.tickets.length + 1}`,
                  title: tourUi(locale, "Adult", "ზრდასრული", "Взрослый"),
                  note: peopleNote(locale, people),
                  priceEur: tour.priceEur,
                  people,
                },
              ],
            });
          }}
        >
          {tourUi(locale, "Add ticket", "ბილეთის დამატება", "Добавить билет")}
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{tourUi(locale, "Photos", "ფოტოები", "Фото")}</h2>
        <input type="file" accept="image/*" multiple className="block w-full text-sm" onChange={(event) => void upload(event.target.files)} />
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tour.imageUrls.map((url) => (
            <li key={url} className="min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tourCardSrc(url)} alt={tour.title || tourUi(locale, "Tour photo", "ტურის ფოტო", "Фото тура")} className="aspect-[16/10] w-full rounded-lg object-cover" />
              <button type="button" className="mt-1 min-h-11 text-sm font-bold text-red-700" onClick={() => patch({ imageUrls: tour.imageUrls.filter((item) => item !== url) })}>
                {tourUi(locale, "Remove", "წაშლა", "Удалить")}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" disabled={busy} onClick={() => void save()} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60 sm:w-auto">
          {busy ? "…" : tourUi(locale, "Save tour", "ტურის შენახვა", "Сохранить тур")}
        </button>
        {initial.slug ? (
          <button type="button" disabled={busy} onClick={() => void removeTour()} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-red-300 bg-white px-4 text-sm font-extrabold text-red-700 disabled:opacity-60 sm:w-auto">
            {tourUi(locale, "Delete tour", "ტურის წაშლა", "Удалить тур")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function TicketRow({
  locale,
  ticket,
  canRemove,
  onChange,
  onRemove,
}: {
  locale: string;
  ticket: TourTicketOption;
  canRemove: boolean;
  onChange: (ticket: TourTicketOption) => void;
  onRemove: () => void;
}) {
  const people = peopleCount(ticket.people, 1);
  return (
    <div className="grid gap-2 rounded-xl border border-slate-100 p-3 sm:grid-cols-2">
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Ticket", "ბილეთი", "Билет")}</span>
        <input className={fieldClass} value={ticket.title} onChange={(event) => onChange({ ...ticket, title: event.target.value })} />
      </label>
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-bold">
          {tourUi(locale, "People needed", "მონაწილეობისთვის საჭირო ადამიანები", "Сколько человек нужно")}
        </span>
        <input
          className={fieldClass}
          inputMode="numeric"
          value={String(people)}
          onChange={(event) => {
            const next = peopleCount(event.target.value.replace(/\D/g, ""), people);
            const note = !ticket.note.trim() || isAutoPeopleNote(ticket.note) ? peopleNote(locale, next) : ticket.note;
            onChange({ ...ticket, people: next, note });
          }}
        />
      </label>
      <label className="block min-w-0 sm:col-span-2">
        <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Note", "შენიშვნა", "Примечание")}</span>
        <input className={fieldClass} value={ticket.note} onChange={(event) => onChange({ ...ticket, note: event.target.value })} />
      </label>
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-bold">{tourUi(locale, "Price", "ფასი", "Цена")}</span>
        <div className="w-full [&>div]:flex [&>div]:w-full [&>div]:items-center">
          <PartnerEurMoneyInput
            eurValue={ticket.priceEur > 0 ? String(ticket.priceEur) : ""}
            symbolOutside
            className={fieldClass}
            onEurChange={(eur) => onChange({ ...ticket, priceEur: Number(eur) || 0 })}
          />
        </div>
      </label>
      {canRemove ? (
        <button type="button" className="min-h-11 self-end rounded-md px-3 text-sm font-bold text-red-700" onClick={onRemove}>
          {tourUi(locale, "Remove", "წაშლა", "Удалить")}
        </button>
      ) : null}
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
