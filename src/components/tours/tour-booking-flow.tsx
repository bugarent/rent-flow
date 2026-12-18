"use client";

import { useMemo, useState } from "react";
import { CardImage } from "@/components/ui/site-image";
import { TourReviewSummaryLine } from "@/components/tours/tour-review-counts";
import { TourReviewsPanel } from "@/components/tours/tour-reviews-panel";
import { uiText } from "@/lib/i18n/ui-text";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { EMPTY_REVIEW_SUMMARY, type PublicTourReview, type TourReviewSummary } from "@/lib/tours/tour-review-types";

function euro(amount: number) {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `€${rounded}` : `€${rounded.toFixed(2)}`;
}

export function TourBookingFlow({
  tour,
  locale,
  initialDate,
  reviewSummary = EMPTY_REVIEW_SUMMARY,
  reviews = [],
}: {
  tour: DedicatedTour;
  locale: string;
  initialDate: string;
  reviewSummary?: TourReviewSummary;
  reviews?: PublicTourReview[];
}) {
  const [step, setStep] = useState<"choose" | "travelers" | "done">("choose");
  const [date, setDate] = useState(initialDate);
  const [timeslot, setTimeslot] = useState(tour.timeslots[0] || "");
  const [language, setLanguage] = useState(tour.languages[0] || "English");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [travelerNames, setTravelerNames] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");

  const total = useMemo(
    () => tour.tickets.reduce((sum, ticket) => sum + ticket.priceEur * (qty[ticket.id] || 0), 0),
    [qty, tour.tickets],
  );

  const setCount = (id: string, next: number) => {
    setQty((prev) => ({ ...prev, [id]: Math.max(0, Math.min(30, next)) }));
  };

  const submit = async () => {
    setError("");
    if (!firstName.trim() || !lastName.trim() || !email.includes("@") || phone.trim().length < 6) {
      setError(uiText(locale, "Enter your name, email and mobile phone.", "ჩაწერეთ სახელი, ელფოსტა და მობილური.", "Укажите имя, почту и телефон."));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/tour-bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: tour.slug,
          tourDate: date,
          timeslot,
          language,
          lines: tour.tickets.map((ticket) => ({ ticketId: ticket.id, qty: qty[ticket.id] || 0 })),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          travelerNames: travelerNames.trim(),
          specialRequirements: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Booking failed");
      setReference(String(data.reference || ""));
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <div className="min-w-0">
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-100">
            <CardImage src={tour.imageUrls[0]} alt={tour.imageAlt || tour.title} loading="eager" />
          </div>
          {tour.imageUrls.length > 1 ? (
            <ul className="mt-2 flex gap-2 overflow-x-auto">
              {tour.imageUrls.map((url) => (
                <li key={url} className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  <CardImage src={url} alt={tour.imageAlt || tour.title} />
                </li>
              ))}
            </ul>
          ) : null}
          <h1 className="mt-4 text-2xl font-extrabold leading-tight text-[#0b1f4b] sm:text-3xl">{tour.title}</h1>
          <TourReviewSummaryLine locale={locale} summary={reviewSummary} />
          <p className="mt-2 text-sm font-bold text-slate-500">
            {tour.locationName}, {tour.countryName} · {tour.durationLabel} · {euro(tour.priceEur)}{" "}
            {uiText(locale, "per person", "ერთ ადამიანზე", "за человека")}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{tour.description || tour.summary}</p>

          <section className="mt-6">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "What's included", "რა შედის", "Что входит")}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-slate-700">
              {tour.includedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="mt-5">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "What's not included", "რა არ შედის", "Что не входит")}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-slate-700">
              {tour.notIncludedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="mt-5">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "Itinerary", "მარშრუტი", "Маршрут")}</h2>
            <ol className="mt-2 space-y-2">
              {tour.itinerary.map((stop, index) => (
                <li key={`${stop}-${index}`} className="text-sm leading-relaxed text-slate-700">
                  <span className="font-extrabold text-[#0b1f4b]">{index + 1}. </span>
                  {stop}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-slate-600">
              <span className="font-bold text-[#0b1f4b]">{uiText(locale, "Start", "დასაწყისი", "Старт")}: </span>
              {tour.startPoint}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-bold text-[#0b1f4b]">{uiText(locale, "End", "დასასრული", "Финиш")}: </span>
              {tour.endPoint}
            </p>
          </section>
          {tour.additionalInfo ? (
            <section className="mt-5">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "Good to know", "დამატებითი ინფორმაცია", "Дополнительно")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{tour.additionalInfo}</p>
            </section>
          ) : null}
        </div>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-4">
          {step === "done" ? (
            <div>
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "Booking confirmed", "ჯავშანი დადასტურებულია", "Бронь создана")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                {uiText(locale, "Your reference is", "თქვენი ნომერია", "Ваш номер")} <span className="font-extrabold">{reference}</span>.
              </p>
              <p className="mt-2 text-sm font-bold text-[#15803d]">
                {tour.title} · {date} · {euro(total)}
              </p>
            </div>
          ) : step === "travelers" ? (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "Traveler details", "მგზავრის მონაცემები", "Данные путешественника")}</h2>
              <Field label={uiText(locale, "First name", "სახელი", "Имя")} value={firstName} onChange={setFirstName} />
              <Field label={uiText(locale, "Last name", "გვარი", "Фамилия")} value={lastName} onChange={setLastName} />
              <Field label="Email" value={email} onChange={setEmail} type="email" />
              <Field label={uiText(locale, "Mobile phone", "მობილური", "Телефон")} value={phone} onChange={setPhone} type="tel" />
              <Field label={uiText(locale, "Traveler names", "მგზავრების სახელები", "Имена путешественников")} value={travelerNames} onChange={setTravelerNames} />
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{uiText(locale, "Special requirements", "განსაკუთრებული მოთხოვნები", "Особые пожелания")}</span>
                <textarea className={fieldClass} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </label>
              {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
              <p className="text-sm font-extrabold text-[#15803d]">{uiText(locale, "Total", "ჯამი", "Итого")} {euro(total)}</p>
              <button type="button" disabled={busy} onClick={submit} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60">
                {busy ? "…" : uiText(locale, "Confirm booking", "ჯავშნის დადასტურება", "Подтвердить бронь")}
              </button>
              <button type="button" onClick={() => setStep("choose")} className="inline-flex min-h-11 w-full items-center justify-center text-sm font-bold text-[#1d6fe8]">
                {uiText(locale, "Back", "უკან", "Назад")}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{uiText(locale, "Choose tickets", "აირჩიეთ ბილეთი", "Выберите билет")}</h2>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{uiText(locale, "Date", "თარიღი", "Дата")}</span>
                <input type="date" className={fieldClass} value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{uiText(locale, "Time", "დრო", "Время")}</span>
                <select className={fieldClass} value={timeslot} onChange={(event) => setTimeslot(event.target.value)}>
                  {tour.timeslots.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{uiText(locale, "Language", "ენა", "Язык")}</span>
                <select className={fieldClass} value={language} onChange={(event) => setLanguage(event.target.value)}>
                  {tour.languages.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <ul className="space-y-2">
                {tour.tickets.map((ticket) => (
                  <li key={ticket.id} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm font-extrabold text-[#0b1f4b]">{ticket.title}</p>
                    <p className="text-xs text-slate-500">{ticket.note}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#15803d]">{euro(ticket.priceEur)}</span>
                      <span className="inline-flex items-center gap-2">
                        <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border text-lg font-bold" onClick={() => setCount(ticket.id, (qty[ticket.id] || 0) - 1)} aria-label="-">−</button>
                        <span className="w-6 text-center text-sm font-extrabold">{qty[ticket.id] || 0}</span>
                        <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border text-lg font-bold" onClick={() => setCount(ticket.id, (qty[ticket.id] || 0) + 1)} aria-label="+">+</button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-base font-extrabold text-[#0b1f4b]">{uiText(locale, "Total", "ჯამი", "Итого")} {euro(total)}</p>
              {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
              <button
                type="button"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60"
                disabled={total <= 0 || !date}
                onClick={() => {
                  if (!date || total <= 0) {
                    setError(uiText(locale, "Choose a date and at least one ticket.", "აირჩიეთ თარიღი და ერთი ბილეთი მაინც.", "Выберите дату и хотя бы один билет."));
                    return;
                  }
                  setError("");
                  setStep("travelers");
                }}
              >
                {uiText(locale, "Continue", "გაგრძელება", "Далее")}
              </button>
            </div>
          )}
        </aside>
      </div>
      <TourReviewsPanel slug={tour.slug} locale={locale} summary={reviewSummary} reviews={reviews} />
    </article>
  );
}

const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 px-3 text-base text-slate-900 outline-none focus:border-[#1d6fe8]";

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>
      <input className={fieldClass} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
