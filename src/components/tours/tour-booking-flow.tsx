"use client";

import { useEffect, useMemo, useState } from "react";
import { TourCardImage } from "@/components/tours/tour-card-image";
import { BookingReturnRedirect } from "@/components/layout/booking-return-redirect";
import { TourReviewSummaryLine } from "@/components/tours/tour-review-counts";
import { TourReviewsModal } from "@/components/tours/tour-reviews-modal";
import { regionName } from "@/lib/i18n/place-label";
import { tourFill, tourUi } from "@/lib/tours/tour-ui";
import { tourApiError } from "@/lib/tours/tour-api-errors";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { EMPTY_REVIEW_SUMMARY, type PublicTourReview, type TourReviewSummary } from "@/lib/tours/tour-review-types";
import {
  formatTourEuro as euro,
  tourPeopleForStartPrice,
  tourPerPersonWithStart,
  tourStartShareEur,
} from "@/lib/tours/tour-start-price";
import { settleTourBookingMoney } from "@/lib/tours/tour-booking-money";
import {
  bookableTourTimeslots,
  defaultGuestTourTimeslot,
  earliestTourBookingDate,
  isTourSlotBookable,
  normalizeTourTimeslot,
  tourDateHasBookableStart,
} from "@/lib/tours/tour-booking-window";

export function TourBookingFlow({
  tour,
  locale,
  initialDate,
  startPriceEur = 0,
  startPlace = "",
  depositPercent = 0,
  siteDiscountPercent = 0,
  partnerDiscountPercent = 0,
  reviewSummary = EMPTY_REVIEW_SUMMARY,
  reviews = [],
}: {
  tour: DedicatedTour;
  locale: string;
  initialDate: string;
  startPriceEur?: number;
  startPlace?: string;
  depositPercent?: number;
  siteDiscountPercent?: number;
  partnerDiscountPercent?: number;
  reviewSummary?: TourReviewSummary;
  reviews?: PublicTourReview[];
}) {
  const [step, setStep] = useState<"choose" | "travelers" | "pay" | "done">("choose");
  const [date, setDate] = useState(initialDate);
  const [minDate, setMinDate] = useState("");
  const [openSlots, setOpenSlots] = useState(tour.timeslots);
  const [timeslot, setTimeslot] = useState(tour.timeslots[0] || "");
  const [language, setLanguage] = useState(tour.languages[0] || "English");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [travelerNames, setTravelerNames] = useState("");
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);

  const ticketTotal = useMemo(
    () => tour.tickets.reduce((sum, ticket) => sum + ticket.priceEur * (qty[ticket.id] || 0), 0),
    [qty, tour.tickets],
  );
  const guests = useMemo(
    () =>
      tour.tickets.reduce((sum, ticket) => {
        const count = qty[ticket.id] || 0;
        return sum + (ticket.id === "group" ? count * 4 : count);
      }, 0),
    [qty, tour.tickets],
  );
  const peopleForShare = tourPeopleForStartPrice(tour.minPeople, guests);
  const startShare = tourStartShareEur(startPriceEur, peopleForShare);
  const perPerson = tourPerPersonWithStart(tour.priceEur, startPriceEur, peopleForShare);
  const money = settleTourBookingMoney({
    ticketsEur: ticketTotal,
    startPriceEur,
    depositPercent,
    siteDiscountPercent,
    partnerDiscountPercent,
  });
  const total = money.chargedEur;

  const setCount = (id: string, next: number) => {
    setQty((prev) => ({ ...prev, [id]: Math.max(0, Math.min(30, next)) }));
  };

  useEffect(() => {
    const earliest = earliestTourBookingDate(tour.timeslots, tour.countryIso2, new Date(), Boolean(tour.guestChoosesTime));
    setMinDate(earliest);
    setDate((current) => {
      if (current && tourDateHasBookableStart(current, tour.timeslots, tour.countryIso2, Boolean(tour.guestChoosesTime))) {
        return current;
      }
      return earliest;
    });
  }, [tour.countryIso2, tour.guestChoosesTime, tour.timeslots]);

  useEffect(() => {
    if (!date) {
      setOpenSlots([]);
      return;
    }
    const slots = bookableTourTimeslots(date, tour.timeslots, tour.countryIso2);
    setOpenSlots(slots);
    setTimeslot((current) => {
      if (tour.guestChoosesTime) {
        const chosen = normalizeTourTimeslot(current);
        if (chosen && isTourSlotBookable(date, chosen, tour.countryIso2)) return chosen;
        return defaultGuestTourTimeslot(date, tour.timeslots, tour.countryIso2);
      }
      return slots.includes(current) ? current : slots[0] || "";
    });
  }, [date, tour.countryIso2, tour.guestChoosesTime, tour.timeslots]);

  const startTourPayment = async (provider: "bog" | "paypal") => {
    setPayError("");
    setPaying(true);
    try {
      const res = await fetch(provider === "bog" ? "/api/tour-payments/bog/create-order" : "/api/tour-payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId, locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.redirect_url !== "string") {
        throw new Error(typeof data.error === "string" ? data.error : tourUi(locale, "Payment could not start", "გადახდა ვერ დაიწყო", "Не удалось начать оплату"));
      }
      window.location.href = data.redirect_url;
    } catch (err) {
      setPayError(tourApiError(locale, err instanceof Error ? err.message : "", tourUi(locale, "Payment could not start", "გადახდა ვერ დაიწყო", "Не удалось начать оплату")));
      setPaying(false);
    }
  };

  const submit = async () => {
    setError("");
    if (!firstName.trim() || !lastName.trim() || !email.includes("@") || phone.trim().length < 6) {
      setError(tourUi(locale, "Enter your name, email and mobile phone.", "ჩაწერეთ სახელი, ელფოსტა და მობილური.", "Укажите имя, почту и телефон."));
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
          place: startPlace,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : tourUi(locale, "Booking failed", "ჯავშანი ვერ შეიქმნა", "Не удалось создать бронь"));
      setReference(String(data.reference || ""));
      setBookingId(String(data.id || ""));
      if (data.paymentRequired) {
        setStep("pay");
        return;
      }
      setStep("done");
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tourUi(locale, "Booking failed", "ჯავშანი ვერ შეიქმნა", "Не удалось создать бронь")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <div className="min-w-0">
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-100">
            <TourCardImage src={tour.imageUrls[0]} alt={tour.imageAlt || tour.title} priority />
          </div>
          {tour.imageUrls.length > 1 ? (
            <ul className="mt-2 flex gap-2 overflow-x-auto">
              {tour.imageUrls.map((url) => (
                <li key={url} className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  <TourCardImage src={url} alt={tour.imageAlt || tour.title} />
                </li>
              ))}
            </ul>
          ) : null}
          <h1 className="mt-4 text-2xl font-extrabold leading-tight text-[#0b1f4b] sm:text-3xl">{tour.title}</h1>
          <TourReviewSummaryLine locale={locale} summary={reviewSummary} onOpen={() => setReviewsOpen(true)} />
          <p className="mt-2 text-sm font-bold text-slate-500">
            {tour.locationName}, {regionName(locale, tour.countryIso2, tour.countryName)} · {tour.durationLabel} · {euro(perPerson)}{" "}
            {tourUi(locale, "per person", "ერთ ადამიანზე", "за человека")}
          </p>
          {startPriceEur > 0 ? (
            <p className="mt-1 text-sm font-bold text-[#0b1f4b]">
              {tourUi(locale, "Transfer", "ტრანსფერი", "Трансфер")} {euro(startPriceEur)}
              {" · "}
              {tourFill(
                tourUi(
                  locale,
                  "+{share} per person for {people}",
                  "+{share} ერთ ადამიანზე {people}-ზე",
                  "+{share} за человека при {people}",
                ),
                { share: euro(startShare), people: peopleForShare },
              )}
            </p>
          ) : null}
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{tour.description || tour.summary}</p>

          <section className="mt-6">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "What's included", "რა შედის", "Что входит")}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-slate-700">
              {tour.includedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="mt-5">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "What's not included", "რა არ შედის", "Что не входит")}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-slate-700">
              {tour.notIncludedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="mt-5">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "Itinerary", "მარშრუტი", "Маршрут")}</h2>
            <ol className="mt-2 space-y-2">
              {tour.itinerary.map((stop, index) => (
                <li key={`${stop}-${index}`} className="text-sm leading-relaxed text-slate-700">
                  <span className="font-extrabold text-[#0b1f4b]">{index + 1}. </span>
                  {stop}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-slate-600">
              <span className="font-bold text-[#0b1f4b]">{tourUi(locale, "Start", "დასაწყისი", "Старт")}: </span>
              {tour.startPoint}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-bold text-[#0b1f4b]">{tourUi(locale, "End", "დასასრული", "Финиш")}: </span>
              {tour.endPoint}
            </p>
          </section>
          {tour.additionalInfo ? (
            <section className="mt-5">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "Good to know", "დამატებითი ინფორმაცია", "Дополнительно")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{tour.additionalInfo}</p>
            </section>
          ) : null}
        </div>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-4">
          {step === "done" ? (
            <div>
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "Booking confirmed", "ჯავშანი დადასტურებულია", "Бронь создана")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                {tourUi(locale, "Your reference is", "თქვენი ნომერია", "Ваш номер")} <span className="font-extrabold">{reference}</span>.
              </p>
              <p className="mt-2 text-sm font-bold text-[#15803d]">
                {tour.title} · {date} · {euro(total)}
              </p>
              <TourMoneyLines locale={locale} money={money} />
              <BookingReturnRedirect locale={locale} target="tours" />
            </div>
          ) : step === "pay" ? (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">
                {tourUi(locale, "Pay online", "ონლაინ გადახდა", "Онлайн-оплата")}
              </h2>
              <p className="text-sm text-slate-700">
                {tourUi(locale, "Reference", "ნომერი", "Номер")} <span className="font-extrabold">{reference}</span>
              </p>
              <TourMoneyLines locale={locale} money={money} />
              {payError ? <p className="text-sm font-semibold text-red-700">{payError}</p> : null}
              <button
                type="button"
                disabled={paying || !bookingId}
                onClick={() => void startTourPayment("bog")}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-extrabold text-white disabled:opacity-60"
              >
                {paying ? "…" : tourUi(locale, "Pay by card", "ბარათით გადახდა", "Оплатить картой")}
              </button>
              <button
                type="button"
                disabled={paying || !bookingId}
                onClick={() => void startTourPayment("paypal")}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#0b1f4b] px-4 text-sm font-extrabold text-[#0b1f4b] disabled:opacity-60"
              >
                PayPal
              </button>
            </div>
          ) : step === "travelers" ? (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "Traveler details", "მგზავრის მონაცემები", "Данные путешественника")}</h2>
              <Field label={tourUi(locale, "First name", "სახელი", "Имя")} value={firstName} onChange={setFirstName} />
              <Field label={tourUi(locale, "Last name", "გვარი", "Фамилия")} value={lastName} onChange={setLastName} />
              <Field label={tourUi(locale, "Email", "ელფოსტა", "Почта")} value={email} onChange={setEmail} type="email" />
              <Field label={tourUi(locale, "Mobile phone", "მობილური", "Телефон")} value={phone} onChange={setPhone} type="tel" />
              <Field label={tourUi(locale, "Traveler names", "მგზავრების სახელები", "Имена путешественников")} value={travelerNames} onChange={setTravelerNames} />
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{tourUi(locale, "Special requirements", "განსაკუთრებული მოთხოვნები", "Особые пожелания")}</span>
                <textarea className={fieldClass} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </label>
              {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
              {startPriceEur > 0 ? (
                <p className="text-sm font-bold text-[#0b1f4b]">
                  {tourUi(locale, "Transfer", "ტრანსფერი", "Трансфер")} {euro(startPriceEur)}
                  {" · "}
                  {tourFill(
                    tourUi(
                      locale,
                      "+{share} per person",
                      "+{share} ერთ ადამიანზე",
                      "+{share} за человека",
                    ),
                    { share: euro(startShare) },
                  )}
                </p>
              ) : null}
              <TourMoneyLines locale={locale} money={money} />
              <button type="button" disabled={busy} onClick={submit} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60">
                {busy ? "…" : tourUi(locale, "Confirm booking", "ჯავშნის დადასტურება", "Подтвердить бронь")}
              </button>
              <button type="button" onClick={() => setStep("choose")} className="inline-flex min-h-11 w-full items-center justify-center text-sm font-bold text-[#1d6fe8]">
                {tourUi(locale, "Back", "უკან", "Назад")}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tourUi(locale, "Choose tickets", "აირჩიეთ ბილეთი", "Выберите билет")}</h2>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{tourUi(locale, "Date", "თარიღი", "Дата")}</span>
                <input
                  type="date"
                  className={fieldClass}
                  min={minDate || undefined}
                  value={date}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (minDate && next && next < minDate) {
                      setDate(minDate);
                      return;
                    }
                    setDate(next);
                  }}
                />
                <span className="mt-1 block text-xs font-semibold text-slate-500">
                  {tourUi(
                    locale,
                    "Choose a date and time at least 24 hours from now.",
                    "აირჩიეთ თარიღი და დრო მიმდინარე დროიდან მინიმუმ 24 საათის შემდეგ.",
                    "Выберите дату и время не раньше чем через 24 часа.",
                  )}
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{tourUi(locale, "Time", "დრო", "Время")}</span>
                {tour.guestChoosesTime ? (
                  <input
                    type="time"
                    className={fieldClass}
                    value={timeslot}
                    onChange={(event) => setTimeslot(event.target.value)}
                  />
                ) : (
                  <select className={fieldClass} value={timeslot} onChange={(event) => setTimeslot(event.target.value)}>
                    {openSlots.map((slot) => (
                      <option key={slot} value={slot}>{slot}</option>
                    ))}
                  </select>
                )}
                {tour.guestChoosesTime && openSlots.length ? (
                  <span className="mt-2 flex flex-wrap gap-2">
                    {openSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-bold ${
                          timeslot === slot ? "border-[#0b1f4b] bg-[#0b1f4b] text-white" : "border-slate-200 text-[#0b1f4b]"
                        }`}
                        onClick={() => setTimeslot(slot)}
                      >
                        {slot}
                      </button>
                    ))}
                  </span>
                ) : null}
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">{tourUi(locale, "Language", "ენა", "Язык")}</span>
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
              <p className="text-sm font-bold text-slate-600">
                {euro(perPerson)} {tourUi(locale, "per person", "ერთ ადამიანზე", "за человека")}
              </p>
              {startPriceEur > 0 ? (
                <p className="text-sm font-bold text-[#0b1f4b]">
                  {tourUi(locale, "Transfer", "ტრანსფერი", "Трансфер")} {euro(startPriceEur)}
                  {" · "}
                  {tourFill(
                    tourUi(
                      locale,
                      "+{share} per person for {people}",
                      "+{share} ერთ ადამიანზე {people}-ზე",
                      "+{share} за человека при {people}",
                    ),
                    { share: euro(startShare), people: peopleForShare },
                  )}
                </p>
              ) : null}
              <TourMoneyLines locale={locale} money={money} />
              {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
              <button
                type="button"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60"
                disabled={total <= 0 || !date || !timeslot}
                onClick={() => {
                  if (!date || !timeslot || total <= 0) {
                    setError(tourUi(locale, "Choose a date and at least one ticket.", "აირჩიეთ თარიღი და ერთი ბილეთი მაინც.", "Выберите дату и хотя бы один билет."));
                    return;
                  }
                  const chosen = tour.guestChoosesTime ? normalizeTourTimeslot(timeslot) : timeslot;
                  const slotOpen = tour.guestChoosesTime
                    ? Boolean(chosen) && isTourSlotBookable(date, chosen, tour.countryIso2)
                    : bookableTourTimeslots(date, tour.timeslots, tour.countryIso2).includes(timeslot);
                  if (!slotOpen) {
                    setError(
                      tourUi(
                        locale,
                        "Choose a date and time at least 24 hours from now.",
                        "აირჩიეთ თარიღი და დრო მიმდინარე დროიდან მინიმუმ 24 საათის შემდეგ.",
                        "Выберите дату и время не раньше чем через 24 часа.",
                      ),
                    );
                    return;
                  }
                  setError("");
                  setStep("travelers");
                }}
              >
                {tourUi(locale, "Continue", "გაგრძელება", "Далее")}
              </button>
            </div>
          )}
        </aside>
      </div>
      <TourReviewsModal
        open={reviewsOpen}
        locale={locale}
        summary={reviewSummary}
        reviews={reviews}
        onClose={() => setReviewsOpen(false)}
      />
    </article>
  );
}

function TourMoneyLines({
  locale,
  money,
}: {
  locale: string;
  money: ReturnType<typeof settleTourBookingMoney>;
}) {
  return (
    <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
      <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
        <span>{tourUi(locale, "Tickets", "ბილეთები", "Билеты")}</span>
        <span className="font-bold">{euro(money.ticketsEur)}</span>
      </p>
      {money.partnerDiscountPercent > 0 ? (
        <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
          <span>
            {tourUi(locale, "Tour discount", "ტურის ფასდაკლება", "Скидка тура")} {money.partnerDiscountPercent}%
          </span>
          <span className="font-bold">−{euro(money.partnerDiscountEur)}</span>
        </p>
      ) : null}
      {money.startPriceEur > 0 ? (
        <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
          <span>{tourUi(locale, "Transfer", "ტრანსფერი", "Трансфер")}</span>
          <span className="font-bold">{euro(money.startPriceEur)}</span>
        </p>
      ) : null}
      {money.siteDiscountPercent > 0 ? (
        <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
          <span>
            {tourUi(locale, "Site discount", "საიტის ფასდაკლება", "Скидка сайта")} {money.siteDiscountPercent}%
          </span>
          <span className="font-bold">−{euro(money.siteDiscountEur)}</span>
        </p>
      ) : null}
      {money.cardSurchargeEur > 0 ? (
        <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
          <span>{tourUi(locale, "Card fee", "ბარათის საფასური", "Комиссия карты")}</span>
          <span className="font-bold">{euro(money.cardSurchargeEur)}</span>
        </p>
      ) : null}
      <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 font-extrabold text-[#0b1f4b]">
        <span>{tourUi(locale, "Total", "ჯამი", "Итого")}</span>
        <span>{euro(money.chargedEur)}</span>
      </p>
      {money.depositPercent > 0 ? (
        <div className="border-t border-slate-200 pt-1.5">
          <p className="flex justify-between gap-3 font-extrabold text-[#15803d]">
            <span className="min-w-0 break-words">
              {tourUi(locale, "Pay online now", "ახლა ონლაინ გადასახდელი", "Оплатить онлайн сейчас")} ({money.depositPercent}%)
            </span>
            <span className="shrink-0">{euro(money.onlineEur)}</span>
          </p>
          <p className="mt-0.5 text-xs leading-snug text-slate-500">
            {tourUi(
              locale,
              "The amount is charged after the tour ends.",
              "თანხა ჩამოიჭრება ტურის დასრულების შემდეგ.",
              "Сумма списывается после окончания тура.",
            )}
          </p>
        </div>
      ) : null}
      <p className="flex justify-between gap-3 pt-1 font-extrabold text-[#0b1f4b]">
        <span className="min-w-0 break-words">{tourUi(locale, "Pay the tour operator in cash at the start", "ტუროპერატორს ტურის დაწყებისას ხელზე", "Туроператору наличными в начале тура")}</span>
        <span className="shrink-0">{euro(money.cashDueEur)}</span>
      </p>
    </div>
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
