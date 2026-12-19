"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { PARTNER_BASE } from "@/lib/routes";
import { RacInlineLoader } from "@/components/layout/route-loading-spinner";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { cn } from "@/lib/utils";
import { formatRegistrationNumberDisplay } from "@/lib/cars/registration-number";
import {
  PartnerBookingDetailModal,
  type FleetBookingDetail,
} from "@/components/partner/partner-booking-detail-modal";
import {
  BookingInfoModal,
  type BookingInfoData,
} from "@/components/bookings/booking-info-modal";
import { formatBookingRef } from "@/lib/ids";
import { clampPickupSelection, earliestPickupIsoDate, isPickupSlotAllowed } from "@/lib/bookings/lead-time";
import { uiLocaleTag } from "@/lib/i18n/ui-text";
import { DateInput } from "@/components/ui/date-input";
import { isInsuranceExpiryReason } from "@/lib/cars/insurance-expiry-reason";

function digitsOnlyBookingQuery(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^[#dD]+/, "")
    .replace(/\D/g, "");
}

type CarRow = {
  id: string;
  label: string;
  make: string;
  model: string;
  year: number;
  status: string;
  registrationNumber?: string | null;
  hiddenReason?: string | null;
  rejectionNote?: string | null;
};

type BookingBar = FleetBookingDetail;

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_SWIPE_PX = 56;

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, "0");
  const m = i % 2 === 0 ? "00" : "30";
  return `${h}:${m}`;
});

type DeliveryPlaceOpt = {
  cityName: string;
  label: string;
  kind?: "airport" | "city";
  iata?: string;
};

function cityOptionsFromPlaces(places: DeliveryPlaceOpt[]): string[] {
  return [...new Set(places.map((p) => p.cityName.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

function addressOptionsForCity(city: string, places: DeliveryPlaceOpt[], locale: string): string[] {
  const c = city.trim();
  if (!c) return [];
  const office =
    locale === "ka" ? `${c} ოფისი` : locale === "ru" ? `Офис ${c}` : `${c} office`;
  const territory =
    locale === "ka" ? `${c} ტერიტორია` : locale === "ru" ? `Территория ${c}` : `${c} territory`;
  const airportLabel =
    locale === "ka" ? `${c} აეროპორტი` : locale === "ru" ? `Аэропорт ${c}` : `${c} airport`;
  const opts: string[] = [];
  const seen = new Set<string>();
  const push = (v: string) => {
    const t = v.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    opts.push(t);
  };
  for (const p of places) {
    if (p.cityName.trim().toLowerCase() !== c.toLowerCase()) continue;
    if (p.kind === "airport" || (p.iata && !String(p.iata).toUpperCase().startsWith("CITY-"))) {
      push(airportLabel);
      break;
    }
  }
  push(office);
  push(territory);
  return opts;
}

/** Past days shown before today when the calendar opens on the current month. */
const TODAY_LEAD_DAYS = 2;

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function daysInMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function eachDay(from: Date, days: number) {
  return Array.from({ length: days }, (_, i) => addDays(from, i));
}

function yyyyMmDd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function weekdayShort(d: Date, locale: string) {
  return d.toLocaleDateString(uiLocaleTag(locale), {
    weekday: "short",
  });
}

function monthNames(locale: string, format: "long" | "short" = "long") {
  const loc = uiLocaleTag(locale);
  return Array.from({ length: 12 }, (_, i) =>
    new Date(2026, i, 1).toLocaleDateString(loc, { month: format }),
  );
}

/** Site bookings = green; closed/blocked dates = blue; completed = muted. */
function statusBarClass(bar: BookingBar) {
  // Partner manual close / office block → sky (unchanged).
  if (bar.kind === "block" || bar.status === "BLOCKED") {
    return "border-sky-400 bg-sky-300/90 text-sky-950";
  }
  if (bar.status === "CANCELLED") {
    return "border-rose-500 bg-rose-200/95 text-rose-950";
  }
  if (bar.updatedUnread) {
    return "partner-booking-updated-blink border-emerald-600 text-emerald-950";
  }
  // Website customer bookings → green.
  if (bar.status === "COMPLETED") return "border-emerald-500 bg-emerald-300/90 text-emerald-950";
  return "border-emerald-500 bg-emerald-400/90 text-emerald-950";
}

function isWeekBoundaryDay(d: Date) {
  return d.getDay() === 0;
}

function isToday(d: Date) {
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function dayCellClass(d: Date) {
  return cn(
    "box-border h-10 min-h-full w-7 flex-none border-e border-slate-400 [touch-action:pan-x_pan-y] md:h-full md:w-auto md:min-w-0 md:flex-1",
    isWeekBoundaryDay(d) ? "bg-slate-100" : "bg-white",
  );
}

/** Green only after admin APPROVED; awaiting review stays yellow; sent back by admin is red. */
function needsAttentionStatus(status: string) {
  return status !== "APPROVED";
}

function isRejectedStatus(status: string) {
  return status === "REJECTED";
}

function carWindowClass(status: string) {
  if (isRejectedStatus(status)) return "bg-red-600";
  return needsAttentionStatus(status) ? "bg-amber-400" : "bg-emerald-500";
}

/** Whole-row colours for listings that are not live yet. */
const ROW_TONE = {
  pending: {
    row: "border-amber-300 bg-amber-100/80",
    carCell: "border-amber-300 bg-amber-200/90",
    track: "bg-amber-50/90",
    day: "border-amber-200/80",
    dayWeekBoundary: "bg-amber-200/50",
    dayPlain: "bg-amber-100/40",
  },
  rejected: {
    row: "border-red-400 bg-red-100/90",
    carCell: "border-red-400 bg-red-200/90",
    track: "bg-red-50/90",
    day: "border-red-200/80",
    dayWeekBoundary: "bg-red-200/60",
    dayPlain: "bg-red-100/50",
  },
} as const;

function rowTone(status: string) {
  if (!needsAttentionStatus(status)) return null;
  return isRejectedStatus(status) ? ROW_TONE.rejected : ROW_TONE.pending;
}

export function PartnerFleetCalendar() {
  const router = useRouter();
  const gridRef = useRef<HTMLDivElement>(null);
  const { locale, dictionary } = usePartnerLocale();
  const t = dictionary.calendar;
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [carsColumnNarrow, setCarsColumnNarrow] = useState(false);
  const [clientReady, setClientReady] = useState(false);
  const nameMeasureRef = useRef<HTMLDivElement>(null);
  const [fittedColumnPx, setFittedColumnPx] = useState<number | null>(null);

  useLayoutEffect(() => {
    setClientReady(true);
  }, []);
  const [debouncedQ, setDebouncedQ] = useState("");
  const [cars, setCars] = useState<CarRow[]>([]);
  const [bookings, setBookings] = useState<BookingBar[]>([]);
  const [loading, setLoading] = useState(true);
  /** True once the server has answered with the real fleet; until then an empty list is not “no cars”. */
  const [fleetLoaded, setFleetLoaded] = useState(false);
  const [fleetRetrying, setFleetRetrying] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewingInfo, setViewingInfo] = useState<BookingInfoData | null>(null);
  const [catalogExtras, setCatalogExtras] = useState<
    Array<{ id: string; label: string; priceEurPerDay: number }>
  >([]);
  const [blockCarId, setBlockCarId] = useState<string | null>(null);
  const [plusCar, setPlusCar] = useState<CarRow | null>(null);
  const [blockFromDate, setBlockFromDate] = useState("");
  const [blockToDate, setBlockToDate] = useState("");
  const [blockFromTime, setBlockFromTime] = useState("10:00");
  const [blockToTime, setBlockToTime] = useState("10:00");
  const [blockSaving, setBlockSaving] = useState(false);
  const [noticeCar, setNoticeCar] = useState<CarRow | null>(null);
  const [deliveryPlaces, setDeliveryPlaces] = useState<
    Array<{ cityName: string; label: string; kind?: "airport" | "city"; iata?: string }>
  >([]);
  const [pickupCity, setPickupCity] = useState("");
  const [dropoffCity, setDropoffCity] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [showPickupNote, setShowPickupNote] = useState(false);
  const [showDropoffNote, setShowDropoffNote] = useState(false);
  const [pickupNote, setPickupNote] = useState("");
  const [dropoffNote, setDropoffNote] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestMessengers, setGuestMessengers] = useState<string[]>([]);
  const [showAltPhone, setShowAltPhone] = useState(false);
  const [altPhone, setAltPhone] = useState("");
  const [totalAmount, setTotalAmount] = useState("0");
  const [payNow, setPayNow] = useState("0");
  const [payOnPickup, setPayOnPickup] = useState("0");
  const [deposit, setDeposit] = useState("0");
  const [agent, setAgent] = useState("");
  const [monthSwipeArmed, setMonthSwipeArmed] = useState(false);
  const suppressCellClickRef = useRef(false);
  const monthSwipeRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    axis: "x" | "y" | null;
    scrollStart: number;
    committed: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    axis: null,
    scrollStart: 0,
    committed: false,
  });

  const clearMonthSwipe = useCallback(() => {
    const s = monthSwipeRef.current;
    s.pointerId = null;
    s.axis = null;
    s.committed = false;
    setMonthSwipeArmed(false);
  }, []);

  const shiftMonth = useCallback((delta: number) => {
    setMonth((m) => startOfMonth(new Date(m.getFullYear(), m.getMonth() + delta, 1)));
    window.setTimeout(() => {
      const scroller = gridRef.current;
      if (!scroller) return;
      scroller.scrollLeft = delta > 0 ? 0 : scroller.scrollWidth;
    }, 40);
  }, []);

  const onMonthSwipePointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    // Touch and pen must keep the browser's own pan so a finger can drag the
    // days sideways and the car list up and down. Hijacking those gestures
    // (preventDefault / touch-action: none) cancels both axes on a phone.
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const s = monthSwipeRef.current;
    s.pointerId = e.pointerId;
    s.startX = e.clientX;
    s.startY = e.clientY;
    s.axis = null;
    s.scrollStart = gridRef.current?.scrollLeft ?? 0;
    s.committed = false;
    setMonthSwipeArmed(false);
  }, []);

  const onMonthSwipePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const s = monthSwipeRef.current;
      if (s.pointerId !== e.pointerId || s.committed) return;
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      if (!s.axis) {
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (s.axis === "x") {
          setMonthSwipeArmed(true);
          suppressCellClickRef.current = true;
        }
      }
      if (s.axis !== "x") return;
      const scroller = gridRef.current;
      const canScroll = !!scroller && scroller.scrollWidth > scroller.clientWidth + 8;
      if (canScroll && scroller) {
        scroller.scrollLeft = s.scrollStart - dx;
        e.preventDefault();
        return;
      }
      if (Math.abs(dx) < MONTH_SWIPE_PX) return;
      s.committed = true;
      suppressCellClickRef.current = true;
      shiftMonth(dx < 0 ? 1 : -1);
    },
    [shiftMonth],
  );

  const onMonthSwipePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const s = monthSwipeRef.current;
      if (s.pointerId !== e.pointerId) return;
      const dx = e.clientX - s.startX;
      const scroller = gridRef.current;
      const canScroll = !!scroller && scroller.scrollWidth > scroller.clientWidth + 8;
      if (s.axis === "x" && !s.committed && canScroll && scroller) {
        const atStart = scroller.scrollLeft <= 4;
        const atEnd = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4;
        if (dx < -MONTH_SWIPE_PX && atEnd) shiftMonth(1);
        else if (dx > MONTH_SWIPE_PX && atStart) shiftMonth(-1);
      }
      if (s.axis === "x") suppressCellClickRef.current = true;
      clearMonthSwipe();
    },
    [clearMonthSwipe, shiftMonth],
  );

  useEffect(() => () => clearMonthSwipe(), [clearMonthSwipe]);

  const dayCount = daysInMonth(month);
  // The current month opens on today in the 3rd column (2 past days, then the rest — into next
  // month when needed). Other months still show from the 1st.
  const now = new Date();
  const showingCurrentMonth =
    month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const rangeFrom = showingCurrentMonth
    ? addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -TODAY_LEAD_DAYS)
    : month;
  const rangeTo = addDays(rangeFrom, dayCount);
  const rangeFromMs = rangeFrom.getTime();
  const rangeToMs = rangeTo.getTime();
  const days = useMemo(() => eachDay(new Date(rangeFromMs), dayCount), [rangeFromMs, dayCount]);
  const months = useMemo(() => monthNames(locale), [locale]);
  const monthsShort = useMemo(() => monthNames(locale, "short"), [locale]);
  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 12 }, (_, i) => y - 2 + i);
  }, []);

  useEffect(() => {
    const fromUrl = digitsOnlyBookingQuery(
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("q") || ""
        : "",
    );
    if (fromUrl) {
      setQuery(fromUrl);
      setDebouncedQ(fromUrl);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(digitsOnlyBookingQuery(query)), 250);
    return () => window.clearTimeout(id);
  }, [query]);

  const loadSeq = useRef(0);
  const retryTimer = useRef<number | null>(null);
  const retryAttempt = useRef(0);
  const load = useCallback(async (silent = false) => {
    const seq = ++loadSeq.current;
    if (retryTimer.current) window.clearTimeout(retryTimer.current);
    retryTimer.current = null;
    if (!silent) setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        from: new Date(rangeFromMs).toISOString(),
        to: new Date(rangeToMs).toISOString(),
        locale,
      });
      const qDigits = digitsOnlyBookingQuery(debouncedQ);
      if (qDigits) params.set("q", qDigits);
      const res = await fetch(`/api/partners/fleet-calendar?${params}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      const data = await res.json().catch(() => ({}));
      if (seq !== loadSeq.current) return;
      if (!res.ok) throw new Error(data.error || "Failed");
      setCars(data.cars || []);
      setBookings(
        ((data.bookings || []) as BookingBar[]).filter((b) => b.status !== "CANCELLED"),
      );
      setFleetLoaded(true);
      setFleetRetrying(false);
      retryAttempt.current = 0;
    } catch (err) {
      if (seq !== loadSeq.current) return;
      // A late failure must not wipe cars and bookings that a faster request already showed.
      if (retryAttempt.current < 4) {
        const wait = 1500 * 2 ** retryAttempt.current;
        retryAttempt.current += 1;
        setFleetRetrying(true);
        retryTimer.current = window.setTimeout(() => void load(true), wait);
      } else {
        setFleetRetrying(false);
        setError(err instanceof Error && err.name !== "TimeoutError" ? err.message : "Failed");
      }
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [rangeFromMs, rangeToMs, locale, debouncedQ]);

  const retryNow = () => {
    retryAttempt.current = 0;
    void load(false);
  };

  useEffect(() => {
    retryAttempt.current = 0;
    void load(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 60000);
    return () => {
      window.clearInterval(timer);
      if (retryTimer.current) window.clearTimeout(retryTimer.current);
    };
  }, [load]);

  const selected = bookings.find((b) => b.id === selectedId) ?? null;
  const blockCar = cars.find((c) => c.id === blockCarId) ?? null;
  const blockCities = useMemo(() => cityOptionsFromPlaces(deliveryPlaces), [deliveryPlaces]);
  const pickupAddressOptions = useMemo(
    () => addressOptionsForCity(pickupCity, deliveryPlaces, locale),
    [pickupCity, deliveryPlaces, locale],
  );
  const dropoffAddressOptions = useMemo(
    () => addressOptionsForCity(dropoffCity, deliveryPlaces, locale),
    [dropoffCity, deliveryPlaces, locale],
  );

  useEffect(() => {
    if (!pickupCity || !pickupAddressOptions.length) return;
    if (!pickupAddressOptions.includes(pickupAddress)) {
      setPickupAddress(pickupAddressOptions[0] || "");
    }
  }, [pickupCity, pickupAddressOptions, pickupAddress]);

  useEffect(() => {
    if (!dropoffCity || !dropoffAddressOptions.length) return;
    if (!dropoffAddressOptions.includes(dropoffAddress)) {
      setDropoffAddress(dropoffAddressOptions[0] || "");
    }
  }, [dropoffCity, dropoffAddressOptions, dropoffAddress]);

  const openBlockModal = (carId: string, day?: Date) => {
    const start = day || new Date();
    const slot = clampPickupSelection(yyyyMmDd(start), "10:00", TIME_OPTIONS);
    setBlockCarId(carId);
    setBlockFromDate(slot.date);
    setBlockToDate(yyyyMmDd(addDays(new Date(`${slot.date}T12:00:00`), 1)));
    setBlockFromTime(slot.time);
    setBlockToTime("10:00");
    setGuestName("");
    setGuestEmail("");
    setGuestPhone("");
    setGuestMessengers([]);
    setShowAltPhone(false);
    setAltPhone("");
    setShowPickupNote(false);
    setShowDropoffNote(false);
    setPickupNote("");
    setDropoffNote("");
    setTotalAmount("0");
    setPayNow("0");
    setPayOnPickup("0");
    setDeposit("100");
    setAgent("");
    setPickupAddress("");
    setDropoffAddress("");
    void (async () => {
      try {
        const res = await fetch("/api/partners/me", { cache: "no-store" });
        const me = await res.json();
        if (!res.ok) return;
        const catalog = Array.isArray(me.deliveryCatalog) ? me.deliveryCatalog : [];
        const places: DeliveryPlaceOpt[] = catalog
          .map(
            (loc: {
              cityName?: string;
              label?: string;
              iata?: string;
              kind?: "airport" | "city";
            }) => {
              const label = String(loc.label || loc.iata || "").trim();
              const cityName = String(loc.cityName || "").trim();
              if (!cityName && !label) return null;
              return {
                cityName: cityName || label.split("(")[0]?.trim() || label,
                label: label || cityName,
                kind: loc.kind,
                iata: loc.iata,
              };
            },
          )
          .filter(Boolean) as DeliveryPlaceOpt[];
        setDeliveryPlaces(places);
        const cities = cityOptionsFromPlaces(places);
        const first = cities[0] || "";
        setPickupCity(first);
        setDropoffCity(first);
        const addrs = addressOptionsForCity(first, places, locale);
        setPickupAddress(addrs[0] || "");
        setDropoffAddress(addrs[0] || "");
      } catch {
        setDeliveryPlaces([]);
      }
    })();
  };

  const toggleMessenger = (name: string) => {
    setGuestMessengers((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
    );
  };

  const saveBlock = async () => {
    if (!blockCarId || !blockFromDate || !blockToDate) return;
    setBlockSaving(true);
    setError("");
    try {
      const fromIso = new Date(`${blockFromDate}T${blockFromTime}:00`).toISOString();
      const toIso = new Date(`${blockToDate}T${blockToTime}:00`).toISOString();
      if (!(new Date(toIso).getTime() > new Date(fromIso).getTime())) {
        throw new Error(
          locale === "ka"
            ? "დასრულება უნდა იყოს დაწყებაზე მოგვიანებით"
            : locale === "ru"
              ? "Окончание должно быть позже начала"
              : "End must be after start",
        );
      }
      const guestLabel = guestName.trim();
      const label = guestLabel
        ? guestLabel
        : locale === "ka"
          ? "ოფისი / დახურული"
          : locale === "ru"
            ? "Офис / закрыто"
            : "Rental office";
      const res = await fetch("/api/partners/calendar-blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carId: blockCarId,
          from: fromIso,
          to: toIso,
          label,
          meta: {
            pickupCity,
            dropoffCity,
            pickupAddress,
            dropoffAddress,
            pickupNote: showPickupNote ? pickupNote : "",
            dropoffNote: showDropoffNote ? dropoffNote : "",
            guestName,
            guestEmail,
            guestPhone,
            guestLang: locale === "ka" ? "KA" : locale === "ru" ? "RU" : "EN",
            messengers: guestMessengers,
            altPhone: showAltPhone ? altPhone : "",
            totalAmount,
            payNow,
            payOnPickup,
            deposit,
            agent,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setBlockCarId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBlockSaving(false);
    }
  };

  const deleteBlock = async (id: string) => {
    setBlockSaving(true);
    try {
      const res = await fetch(`/api/partners/calendar-blocks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setSelectedId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBlockSaving(false);
    }
  };

  const openBookingInfo = (bar: BookingBar) => {
    const car = cars.find((c) => c.id === bar.carId);
    const carParts = (bar.carLabel || car?.label || "").trim().split(/\s+/);
    setViewingInfo({
      id: bar.id,
      sequentialNumber: bar.sequentialNumber,
      reference: formatBookingRef(bar.sequentialNumber),
      status: bar.status,
      pickupAt: bar.pickupAt,
      dropoffAt: bar.dropoffAt,
      flightNumber: bar.flightNumber,
      totalPriceEur: Number(bar.totalPriceEur) || 0,
      depositPercent: bar.depositPercent,
      depositPaidEur: Number(bar.depositPaidEur) || 0,
      balanceDueEur: Number(bar.balanceDueEur) || 0,
      guestFirstName: bar.guestFirstName,
      guestLastName: bar.guestLastName,
      guestEmail: bar.guestEmail,
      guestPhone: bar.guestPhone,
      guestMessenger: bar.guestMessenger,
      guestMessengers: bar.messengers,
      dateOfBirth: bar.dateOfBirth,
      extras: bar.extras || [],
      carId: bar.carId,
      car: {
        make: car?.make || carParts[0] || "—",
        model: car?.model || carParts.slice(1).join(" ") || "",
        year: car?.year,
        registrationNumber: bar.registrationNumber || car?.registrationNumber || undefined,
      },
      delivery: {
        pickupLabel: bar.pickupLabel || bar.pickupAddress || "—",
        dropoffLabel: bar.dropoffLabel || bar.dropoffAddress || "—",
        pickupShort: bar.barLabel || "",
        dropoffShort: bar.endLabel || "",
        pickupFeeEur: 0,
        dropoffFeeEur: 0,
        totalFeeEur: 0,
      },
      pickupAddress: bar.pickupAddress,
      dropoffAddress: bar.dropoffAddress,
    });
    void (async () => {
      try {
        const res = await fetch(`/api/partners/bookings/${encodeURIComponent(bar.id)}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.booking) {
          const detail = data.booking as BookingInfoData & {
            catalogExtras?: Array<{ id: string; label: string; priceEurPerDay: number }>;
          };
          setCatalogExtras(detail.catalogExtras || []);
          setViewingInfo(detail);
        }
      } catch {
        /* keep optimistic view */
      }
    })();
  };

  const plusCopy =
    locale === "ka"
      ? {
          title: "აირჩიეთ მოქმედება",
          clone: "განცხადების კლონირება",
          cloneHint: "იგივე მონაცემებით ახალი განცხადება. ნომერი უნდა იყოს სხვა.",
        }
      : locale === "ru"
        ? {
            title: "Выберите действие",
            clone: "Клонировать объявление",
            cloneHint: "Новое объявление с теми же данными. Номер должен быть другим.",
          }
        : {
            title: "Choose an action",
            clone: "Clone this listing",
            cloneHint: "A new listing with the same details. The plate must be different.",
          };

  const blockCopy =
    locale === "ka"
      ? {
          title: "პერიოდის დახურვა",
          from: "აღების თარიღი",
          to: "დაბრუნების თარიღი",
          fromTime: "აღების დრო",
          toTime: "დაბრუნების დრო",
          pickupCity: "აყვანის ქალაქი",
          dropoffCity: "დაბრუნების ქალაქი",
          pickupAddress: "აღების მისამართი",
          dropoffAddress: "ჩაბარების მისამართი",
          pickupNote: "აღების ცნობა",
          dropoffNote: "დაბრუნების შენიშვნა",
          customer: "მომხმარებელი",
          guestName: "მომხმარებლის სახელი",
          guestEmail: "მომხმარებლის ელ. ფოსტა",
          guestPhone: "ძირითადი მობილური ნომერი",
          altPhone: "ალტერნატიული ტელეფონის ნომერი",
          dob: "დაბადების თარიღი",
          total: "სულ",
          payNow: "ახლავე გადასახდელი",
          payPickup: "გადახდა აღებისას",
          deposit: "დეპოზიტი",
          noAgent: "აგენტი არ არის",
          save: "შენახვა",
          cancel: "გაუქმება",
        }
      : locale === "ru"
        ? {
            title: "Закрытие периода",
            from: "Дата получения",
            to: "Дата возврата",
            fromTime: "Время получения",
            toTime: "Время возврата",
            pickupCity: "Город получения",
            dropoffCity: "Город возврата",
            pickupAddress: "Адрес получения",
            dropoffAddress: "Адрес возврата",
            pickupNote: "Заметка получения",
            dropoffNote: "Заметка возврата",
            customer: "Клиент",
            guestName: "Имя клиента",
            guestEmail: "Email клиента",
            guestPhone: "Основной мобильный",
            altPhone: "Альтернативный телефон",
            dob: "Дата рождения",
            total: "Итого",
            payNow: "Оплатить сейчас",
            payPickup: "Оплата при получении",
            deposit: "Депозит",
            noAgent: "Без агента",
            save: "Сохранить",
            cancel: "Отмена",
          }
        : {
            title: "Close period",
            from: "Pick-up date",
            to: "Return date",
            fromTime: "Pick-up time",
            toTime: "Return time",
            pickupCity: "Pick-up city",
            dropoffCity: "Return city",
            pickupAddress: "Pick-up address",
            dropoffAddress: "Drop-off address",
            pickupNote: "Pick-up note",
            dropoffNote: "Return note",
            customer: "Customer",
            guestName: "Customer name",
            guestEmail: "Customer Email",
            guestPhone: "Primary mobile number",
            altPhone: "Alternate phone number",
            dob: "Date of birth",
            total: "Total",
            payNow: "To pay now",
            payPickup: "To pay on pickup",
            deposit: "Deposit",
            noAgent: "No agent",
            save: "Save",
            cancel: "Cancel",
          };

  const rangeStartMs = rangeFrom.getTime();
  const rangeSpanMs = dayCount * DAY_MS;

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    window.history.scrollRestoration = "manual";
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const pinToTop = () => {
      window.scrollTo(0, 0);
      html.scrollTop = 0;
      body.scrollTop = 0;
      if (gridRef.current) {
        gridRef.current.scrollTop = 0;
        const mobile = window.matchMedia("(max-width: 767px)").matches;
        if (!mobile) {
          gridRef.current.scrollLeft = 0;
        } else {
          const scroller = gridRef.current;
          const col = scroller.querySelector<HTMLElement>("[data-day-col]");
          const dayWidth = col?.offsetWidth || 28;
          const todayIndex = days.findIndex((d) => isToday(d));
          const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
          const target =
            todayIndex > 0 ? Math.max(0, (todayIndex - TODAY_LEAD_DAYS) * dayWidth) : 0;
          scroller.scrollLeft = Math.min(target, maxLeft);
        }
      }
    };
    pinToTop();
    const frame = window.requestAnimationFrame(pinToTop);
    return () => {
      window.cancelAnimationFrame(frame);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const root = nameMeasureRef.current;
    if (!root || carsColumnNarrow) {
      setFittedColumnPx(null);
      return;
    }
    const measure = () => {
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      let label = 0;
      let text = 0;
      root.querySelectorAll<HTMLElement>("[data-fit]").forEach((el) => {
        const width = el.scrollWidth;
        if (el.dataset.fit === "label") label = Math.max(label, width);
        else text = Math.max(text, width);
      });
      const badge = mobile ? 20 : 24;
      const plus = 40;
      const rowNeed = text + 12 + badge + 6 + (mobile ? 4 : 6) + plus + 2;
      const headerNeed = label + 6 + 24 + 4 + (mobile ? 20 : 24) + 2;
      const raw = Math.ceil(Math.max(rowNeed, headerNeed, mobile ? 96 : 140)) + 4;
      const cap = mobile ? Math.min(220, Math.floor(window.innerWidth * 0.62)) : 281;
      setFittedColumnPx(Math.min(cap, raw));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [cars, carsColumnNarrow, clientReady, locale, t.allCars]);

  // Expanded width follows the longest name and plate. Narrow mode stays a fixed strip.
  const carColumnWidth = carsColumnNarrow
    ? "w-[4.5rem] md:w-[84px]"
    : fittedColumnPx
      ? "shrink-0"
      : "w-[12rem] md:w-[281px]";
  const carColumnStyle =
    !carsColumnNarrow && fittedColumnPx ? { width: fittedColumnPx } : undefined;
  const carColumnToggleLabel = carsColumnNarrow
    ? locale === "ka"
      ? "სვეტის გაშლა"
      : locale === "ru"
        ? "Развернуть колонку"
        : "Expand column"
    : locale === "ka"
      ? "სვეტის შეკეცვა"
      : locale === "ru"
        ? "Свернуть колонку"
        : "Collapse column";

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#f4f6f9]">
      <div className="relative m-1 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#d5dde6] bg-white shadow-[0_1px_2px_rgba(26,0,64,0.04)] sm:m-3">
        {error ? (
          <p className="m-4 shrink-0 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
        ) : null}

        <div ref={nameMeasureRef} aria-hidden className="pointer-events-none fixed start-0 top-0 -z-10 opacity-0">
          <p data-fit="label" className="w-max whitespace-nowrap text-[10px] font-bold md:text-[11px]">
            {t.allCars} ({cars.length})
          </p>
          {cars.map((car) => {
            const plate = [
              car.registrationNumber ? formatRegistrationNumberDisplay(car.registrationNumber) : null,
              car.year,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <div key={car.id}>
                <p data-fit="name" className="w-max whitespace-nowrap text-[11px] font-bold md:text-[12px]">
                  {car.make} {car.model}
                </p>
                <p data-fit="meta" className="w-max whitespace-nowrap text-[10px]">
                  {plate}
                </p>
              </div>
            );
          })}
        </div>

        <div
          ref={gridRef}
          className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain pb-[max(3.5rem,env(safe-area-inset-bottom))] [touch-action:pan-x_pan-y] md:pb-0"
        >
          {/* Sticky header. On a phone each day keeps its own width and the month scrolls sideways. */}
          <div
            className={cn(
              "sticky top-0 z-20 flex h-16 w-max border-b-2 border-slate-300 bg-white md:h-14 md:w-full",
            )}
          >
            <div
              className={cn("sticky start-0 z-30 flex h-full shrink-0 flex-col border-e-2 border-slate-300 bg-white", carColumnWidth)}
              style={carColumnStyle}
            >
              <div
                className={cn(
                  "relative z-50 flex h-10 items-center gap-0.5 border-b border-[#cfd8e3] bg-[#d9e2e8] px-0.5 md:h-8 md:px-1",
                )}
              >
                <button
                  type="button"
                  className="flex h-10 min-h-10 w-full min-w-0 flex-1 items-center justify-center gap-0.5 rounded px-0.5 text-[11px] font-bold text-[#1e1b4b] md:hidden"
                  onClick={() => setMonthMenuOpen(true)}
                  aria-haspopup="listbox"
                  aria-expanded={monthMenuOpen}
                >
                  <span className="min-w-0 truncate">
                    {clientReady ? monthsShort[month.getMonth()] : month.getMonth() + 1}
                  </span>
                  <span className="shrink-0">{String(month.getFullYear()).slice(-2)}</span>
                </button>
                <select
                  aria-label="Month"
                  value={month.getMonth()}
                  onChange={(e) =>
                    setMonth(new Date(month.getFullYear(), Number(e.target.value), 1))
                  }
                  className="hidden min-w-0 flex-1 truncate rounded border-0 bg-transparent py-0.5 text-[11px] font-extrabold text-[#1e1b4b] outline-none md:block"
                >
                  {months.map((name, i) => (
                    <option key={name} value={i}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Year"
                  value={month.getFullYear()}
                  onChange={(e) =>
                    setMonth(new Date(Number(e.target.value), month.getMonth(), 1))
                  }
                  className={cn(
                    "hidden h-auto shrink-0 rounded border-0 bg-transparent px-0 text-[11px] font-extrabold text-[#1e1b4b] outline-none md:block",
                    carsColumnNarrow ? "md:w-12 md:text-[10px]" : "md:w-[4.25rem]",
                  )}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative flex min-h-0 flex-1 items-center justify-between gap-1 px-1.5 pe-6">
                <p className={cn("min-w-0 break-words text-[10px] font-bold leading-tight text-slate-800 md:truncate md:text-[11px]", carsColumnNarrow && "sr-only")}>
                  {t.allCars} ({cars.length})
                </p>
                <Link
                  href={`${PARTNER_BASE}/cars/new`}
                  className={cn(
                    "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white hover:bg-emerald-600 md:h-6 md:w-6",
                  )}
                  title={t.addCar}
                >
                  <Plus className="h-3 w-3 md:h-3.5 md:w-3.5" />
                </Link>
                <button
                  type="button"
                  aria-pressed={carsColumnNarrow}
                  aria-label={carColumnToggleLabel}
                  title={carColumnToggleLabel}
                  onClick={() => setCarsColumnNarrow((open) => !open)}
                  className="absolute end-0 top-1/2 z-40 inline-flex h-10 w-10 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-[#0b1f4b] shadow-sm"
                >
                  {carsColumnNarrow ? (
                    <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                  ) : (
                    <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                  )}
                </button>
              </div>
            </div>

            <div
              className={cn(
                "flex h-full w-max shrink-0 select-none flex-col md:w-auto md:min-w-0 md:flex-1",
                monthSwipeArmed && "cursor-grabbing",
              )}
              style={{ touchAction: monthSwipeArmed ? "none" : "pan-x pan-y" }}
              onPointerDown={onMonthSwipePointerDown}
              onPointerMove={onMonthSwipePointerMove}
              onPointerUp={onMonthSwipePointerEnd}
              onPointerCancel={onMonthSwipePointerEnd}
            >
              <div className="flex h-full min-w-0">
                {days.map((d) => (
                  <div
                    key={`d-${d.toISOString()}`}
                    data-day-col=""
                    className={cn(
                      "box-border flex h-full w-7 flex-none flex-col items-center justify-center overflow-hidden border-e border-b border-slate-400 [touch-action:pan-x_pan-y] md:w-auto md:min-w-0 md:flex-1",
                      isToday(d)
                        ? "bg-sky-100 ring-2 ring-inset ring-sky-500"
                        : isWeekBoundaryDay(d)
                          ? "bg-slate-100"
                          : "bg-white",
                      monthSwipeArmed && "bg-sky-50",
                    )}
                    title={yyyyMmDd(d)}
                  >
                    <span className="text-[11px] font-bold leading-none text-slate-800">
                      {d.getDate()}
                    </span>
                    <span className="mt-0.5 hidden max-w-full truncate px-0.5 text-[9px] font-medium leading-none text-slate-600 md:inline">
                      {weekdayShort(d, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {(loading || fleetRetrying) && cars.length === 0 ? (
            <div className="sticky start-0 w-full max-w-[100vw] bg-white">
              <RacInlineLoader
                label={t.loading}
                message={fleetRetrying ? t.loadRetrying : undefined}
                className="min-h-[50dvh]"
              />
            </div>
          ) : null}

          {cars.map((car) => {
            const rowBookings = bookings.filter((b) => b.carId === car.id);
            const tone = rowTone(car.status);
            return (
              <div
                key={car.id}
                className={cn(
                  "flex min-h-8 w-max items-stretch border-b-2 md:h-[52px] md:w-full",
                  tone ? tone.row : "border-slate-200",
                )}
              >
                <div
                  className={cn(
                    "sticky start-0 z-10 flex h-full shrink-0 items-center gap-1 border-e-2 px-1.5 md:gap-1.5",
                    carColumnWidth,
                    tone ? tone.carCell : "border-slate-300 bg-white",
                  )}
                  style={carColumnStyle}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (needsAttentionStatus(car.status)) {
                        setNoticeCar(car);
                        return;
                      }
                      router.push(`${PARTNER_BASE}/cars/${car.id}/edit`);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-start outline-none ring-sky-400 hover:bg-slate-50 focus-visible:ring-2"
                    title={`${car.make} ${car.model}`}
                  >
                    <span
                      className={cn(
                        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[9px] font-extrabold text-white md:h-6 md:w-6 md:text-[10px]",
                        carWindowClass(car.status),
                      )}
                    >
                      {(car.make || "A").slice(0, 1).toUpperCase()}
                    </span>
                    <div className={cn("min-w-0 flex-1", carsColumnNarrow && "hidden")}>
                      <p className="break-words text-[11px] font-bold leading-tight text-slate-900 md:truncate md:text-[12px]">
                        {car.make} {car.model}
                      </p>
                      <p className="break-words text-[10px] leading-tight text-slate-500 md:truncate">
                        {[
                          car.registrationNumber
                            ? formatRegistrationNumberDisplay(car.registrationNumber)
                            : null,
                          car.year,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    title={plusCopy.title}
                    aria-haspopup="dialog"
                    onClick={() => setPlusCar(car)}
                    className={cn(
                      "inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded border border-sky-300 bg-sky-50 px-0 text-sm font-bold text-sky-800 hover:bg-sky-100",
                    )}
                  >
                    +
                  </button>
                </div>

                <div
                  className={cn(
                    "relative min-h-8 w-[calc(var(--days)*1.75rem)] flex-none self-stretch select-none md:min-h-0 md:w-auto md:min-w-0 md:flex-1",
                    tone?.track,
                    monthSwipeArmed && "cursor-grabbing",
                  )}
                  style={{
                    ["--days" as string]: days.length,
                    touchAction: monthSwipeArmed ? "none" : "pan-x pan-y",
                  }}
                  onPointerDown={onMonthSwipePointerDown}
                  onPointerMove={onMonthSwipePointerMove}
                  onPointerUp={onMonthSwipePointerEnd}
                  onPointerCancel={onMonthSwipePointerEnd}
                >
                  <div className="flex h-full min-h-10">
                    {days.map((d) => (
                      <button
                        key={d.toISOString()}
                        type="button"
                        aria-label={yyyyMmDd(d)}
                        data-date={yyyyMmDd(d)}
                        title={yyyyMmDd(d)}
                        onClick={() => {
                          if (suppressCellClickRef.current) {
                            suppressCellClickRef.current = false;
                            return;
                          }
                          if (yyyyMmDd(d) < earliestPickupIsoDate()) return;
                          openBlockModal(car.id, d);
                        }}
                        className={cn(
                          tone
                            ? cn(
                                "box-border h-10 min-h-full w-7 flex-none border-e border-slate-400 [touch-action:pan-x_pan-y] md:h-full md:w-auto md:min-w-0 md:flex-1",
                                tone.day,
                                isWeekBoundaryDay(d) ? tone.dayWeekBoundary : tone.dayPlain,
                              )
                            : dayCellClass(d),
                          isToday(d) && "bg-sky-100/80 ring-2 ring-inset ring-sky-400",
                          yyyyMmDd(d) < earliestPickupIsoDate()
                            ? "cursor-not-allowed opacity-60"
                            : "cursor-pointer transition-colors hover:bg-sky-50/80 focus-visible:z-[1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400",
                          monthSwipeArmed && "bg-sky-50/90",
                        )}
                      />
                    ))}
                  </div>

                  {rowBookings.map((b) => {
                    const start = new Date(b.pickupAt).getTime();
                    const end = new Date(b.dropoffAt).getTime();
                    const clampedStart = Math.max(start, rangeStartMs);
                    const clampedEnd = Math.min(end, rangeStartMs + rangeSpanMs);
                    if (clampedEnd <= clampedStart) return null;
                    const leftPct = ((clampedStart - rangeStartMs) / rangeSpanMs) * 100;
                    const widthPct = Math.max(
                      1.2,
                      ((clampedEnd - clampedStart) / rangeSpanMs) * 100,
                    );
                    return (
                      <button
                        key={b.id}
                        type="button"
                        title={
                          b.sequentialNumber
                            ? `#${b.sequentialNumber} · ${b.barLabel} → ${b.endLabel}`
                            : `${b.barLabel} → ${b.endLabel}`
                        }
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onMonthSwipePointerDown(e);
                        }}
                        onPointerMove={(e) => {
                          e.stopPropagation();
                          onMonthSwipePointerMove(e);
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          onMonthSwipePointerEnd(e);
                        }}
                        onPointerCancel={(e) => {
                          e.stopPropagation();
                          onMonthSwipePointerEnd(e);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (suppressCellClickRef.current) {
                            suppressCellClickRef.current = false;
                            return;
                          }
                          const isBlock = b.kind === "block" || b.status === "BLOCKED";
                          if (isBlock) {
                            setSelectedId(b.id);
                          } else {
                            openBookingInfo(b);
                          }
                          if (b.updatedUnread) {
                            setBookings((prev) =>
                              prev.map((row) =>
                                row.id === b.id ? { ...row, updatedUnread: false } : row,
                              ),
                            );
                            void fetch("/api/partners/bookings/update-read", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ bookingId: b.id }),
                            })
                              .then(() => {
                                window.dispatchEvent(new Event("rac-partner-booking-unread"));
                              })
                              .catch(() => {
                                /* best-effort */
                              });
                          }
                        }}
                        className={cn(
                          "absolute top-0.5 z-[2] h-5 overflow-hidden rounded border px-0.5 py-0 text-left text-[8px] font-semibold leading-tight shadow-sm select-none md:top-1.5 md:h-10 md:rounded-md md:px-1 md:py-0.5 md:text-[9px]",
                          statusBarClass(b),
                          (selectedId === b.id || viewingInfo?.id === b.id) &&
                            "ring-2 ring-[#1e1b4b]",
                          monthSwipeArmed && "cursor-grabbing ring-1 ring-sky-400",
                        )}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          touchAction: monthSwipeArmed ? "none" : "pan-x pan-y",
                        }}
                      >
                        <div className="flex h-full min-w-0 items-center justify-between gap-0.5 overflow-hidden px-0.5">
                          <span className="min-w-0 flex-1 truncate text-left">
                            {b.status === "CANCELLED"
                              ? `${locale === "ru" ? "Отменено" : locale === "ka" ? "გაუქმებული" : "Cancelled"} · ${b.barLabel}`
                              : b.barLabel}
                          </span>
                          {b.updatedUnread ? (
                            <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-emerald-900 shadow-sm">
                              {t.updated}
                            </span>
                          ) : null}
                          <span className="min-w-0 flex-1 truncate text-right opacity-95">{b.endLabel}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {!loading && !fleetRetrying && !fleetLoaded && cars.length === 0 ? (
            <div className="sticky start-0 w-full bg-white px-4 py-12 text-center text-sm text-slate-600">
              <button
                type="button"
                onClick={retryNow}
                className="inline-flex min-h-11 items-center rounded-md bg-sky-700 px-4 font-semibold text-white"
              >
                {t.retry}
              </button>
            </div>
          ) : null}

          {!loading && fleetLoaded && cars.length === 0 ? (
            <div className="sticky start-0 w-full bg-white px-4 py-12 text-center text-sm text-slate-600">
              <p>{t.noCars}</p>
              <Link
                href={`${PARTNER_BASE}/cars/new`}
                className="mt-3 inline-flex min-h-11 items-center font-semibold text-sky-700"
              >
                {t.addCar}
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {monthMenuOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setMonthMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Month"
            className="flex max-h-[min(85dvh,560px)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-3 py-2">
              <p className="text-sm font-extrabold text-[#0b1f4b]">
                {months[month.getMonth()]} {month.getFullYear()}
              </p>
              <button
                type="button"
                onClick={() => setMonthMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                aria-label={blockCopy.cancel}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex shrink-0 gap-1.5 overflow-x-auto overscroll-x-contain px-3 py-2 [touch-action:pan-x]">
              {yearOptions.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setMonth(new Date(y, month.getMonth(), 1))}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center rounded-full px-3 text-sm font-bold",
                    y === month.getFullYear()
                      ? "bg-[#0b1f4b] text-white"
                      : "bg-slate-100 text-slate-800",
                  )}
                >
                  {y}
                </button>
              ))}
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(0.75rem,env(safe-area-inset-bottom))] [touch-action:pan-y]">
              {months.map((name, i) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => {
                      setMonth(new Date(month.getFullYear(), i, 1));
                      setMonthMenuOpen(false);
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center px-4 text-start text-base",
                      i === month.getMonth()
                        ? "bg-sky-50 font-extrabold text-[#0b1f4b]"
                        : "font-semibold text-slate-800",
                    )}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {selected && (selected.kind === "block" || selected.status === "BLOCKED") ? (
        <PartnerBookingDetailModal
          booking={selected}
          carLabel={cars.find((c) => c.id === selected.carId)?.label}
          locale={locale}
          readOnly={false}
          onClose={() => setSelectedId(null)}
          onChanged={async () => {
            await load();
          }}
          onDeleteBlock={(id) => void deleteBlock(id)}
        />
      ) : null}

      {viewingInfo ? (
        <BookingInfoModal
          open
          booking={viewingInfo}
          locale={locale}
          role="partner"
          catalogExtras={catalogExtras}
          calendarView
          hidePartnerSection
          onClose={() => setViewingInfo(null)}
        />
      ) : null}

      {plusCar ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setPlusCar(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fleet-plus-title"
            className="w-full max-w-sm rounded-t-2xl bg-white p-4 shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p id="fleet-plus-title" className="text-base font-extrabold text-[#0b1f4b]">
                  {plusCopy.title}
                </p>
                <p className="mt-0.5 break-words text-sm text-slate-600">
                  {plusCar.make} {plusCar.model}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlusCar(null)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                aria-label={blockCopy.cancel}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                className="min-h-11 rounded-md bg-sky-700 px-4 text-sm font-bold text-white"
                onClick={() => {
                  const id = plusCar.id;
                  setPlusCar(null);
                  router.push(`${PARTNER_BASE}/cars/new?clone=${encodeURIComponent(id)}`);
                }}
              >
                {plusCopy.clone}
              </button>
              <p className="text-xs leading-snug text-slate-500">{plusCopy.cloneHint}</p>
              <button
                type="button"
                className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800"
                onClick={() => {
                  const id = plusCar.id;
                  setPlusCar(null);
                  openBlockModal(id);
                }}
              >
                {blockCopy.title}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {blockCarId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-3">
          <div className="flex max-h-[min(92dvh,640px)] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-3 py-1.5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {blockCopy.title}
                </p>
                <p className="text-sm font-extrabold text-[#0b1f4b]">
                  {blockCar ? `${blockCar.make} ${blockCar.model}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBlockCarId(null)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label={blockCopy.cancel}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="grid gap-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(220px,0.75fr)]">
                <div className="space-y-1.5 border-b border-slate-100 p-2.5 lg:border-b-0 lg:border-e">
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.from}
                      <DateInput
                        type="date"
                        value={blockFromDate}
                        min={earliestPickupIsoDate()}
                        onChange={(e) => {
                          const slot = clampPickupSelection(e.target.value, blockFromTime, TIME_OPTIONS);
                          setBlockFromDate(slot.date);
                          setBlockFromTime(slot.time);
                        }}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.to}
                      <DateInput
                        type="date"
                        value={blockToDate}
                        min={blockFromDate || earliestPickupIsoDate()}
                        onChange={(e) =>
                          setBlockToDate(
                            e.target.value < (blockFromDate || earliestPickupIsoDate())
                              ? blockFromDate || earliestPickupIsoDate()
                              : e.target.value,
                          )
                        }
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.fromTime}
                      <select
                        value={blockFromTime}
                        onChange={(e) => setBlockFromTime(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {TIME_OPTIONS.map((opt) => (
                          <option key={`f-${opt}`} value={opt} disabled={!isPickupSlotAllowed(blockFromDate, opt)}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.toTime}
                      <select
                        value={blockToTime}
                        onChange={(e) => setBlockToTime(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {TIME_OPTIONS.map((opt) => (
                          <option
                            key={`t-${opt}`}
                            value={opt}
                            disabled={blockToDate === blockFromDate && opt <= blockFromTime}
                          >
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.pickupCity}
                      <select
                        value={pickupCity}
                        onChange={(e) => setPickupCity(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {(blockCities.length ? blockCities : [pickupCity || "—"]).map((c) => (
                          <option key={`pc-${c}`} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.dropoffCity}
                      <select
                        value={dropoffCity}
                        onChange={(e) => setDropoffCity(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {(blockCities.length ? blockCities : [dropoffCity || "—"]).map((c) => (
                          <option key={`dc-${c}`} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.pickupAddress}
                      <select
                        value={pickupAddress}
                        onChange={(e) => setPickupAddress(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {(pickupAddressOptions.length
                          ? pickupAddressOptions
                          : [pickupAddress || "—"]
                        ).map((a) => (
                          <option key={`pa-${a}`} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-700">
                      {blockCopy.dropoffAddress}
                      <select
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      >
                        {(dropoffAddressOptions.length
                          ? dropoffAddressOptions
                          : [dropoffAddress || "—"]
                        ).map((a) => (
                          <option key={`da-${a}`} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-emerald-700">
                    <button type="button" onClick={() => setShowPickupNote((v) => !v)}>
                      {blockCopy.pickupNote}
                    </button>
                    <button type="button" onClick={() => setShowDropoffNote((v) => !v)}>
                      {blockCopy.dropoffNote}
                    </button>
                  </div>
                  {showPickupNote ? (
                    <textarea
                      value={pickupNote}
                      onChange={(e) => setPickupNote(e.target.value)}
                      rows={1}
                      className="w-full rounded-md border border-slate-300 px-1.5 py-1 text-xs"
                      placeholder={blockCopy.pickupNote}
                    />
                  ) : null}
                  {showDropoffNote ? (
                    <textarea
                      value={dropoffNote}
                      onChange={(e) => setDropoffNote(e.target.value)}
                      rows={1}
                      className="w-full rounded-md border border-slate-300 px-1.5 py-1 text-xs"
                      placeholder={blockCopy.dropoffNote}
                    />
                  ) : null}

                  <div className="border-t border-slate-100 pt-2">
                    <div className="mb-1.5 flex items-center gap-2">
                      <p className="text-xs font-extrabold text-slate-900">{blockCopy.customer}</p>
                      <span className="rounded bg-slate-200 px-1 py-px text-[9px] font-bold uppercase text-slate-600">
                        {locale === "ka" ? "KA" : locale === "ru" ? "RU" : "EN"}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <input
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder={blockCopy.guestName}
                        className="h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      />
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder={blockCopy.guestEmail}
                        className="h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      />
                      <input
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder={blockCopy.guestPhone}
                        className="h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-700">
                        {(["Telegram", "WhatsApp", "Viber"] as const).map((m) => (
                          <label key={m} className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={guestMessengers.includes(m)}
                              onChange={() => toggleMessenger(m)}
                            />
                            {m}
                          </label>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-emerald-700"
                        onClick={() => setShowAltPhone((v) => !v)}
                      >
                        {blockCopy.altPhone}
                      </button>
                      {showAltPhone ? (
                        <input
                          type="tel"
                          value={altPhone}
                          onChange={(e) => setAltPhone(e.target.value)}
                          placeholder={blockCopy.altPhone}
                          className="h-7 w-full rounded-md border border-slate-300 px-1.5 text-xs"
                        />
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{blockCopy.total}</span>
                    <input
                      value={totalAmount}
                      onChange={(e) => {
                        setTotalAmount(e.target.value);
                        setPayOnPickup(e.target.value);
                      }}
                      className="h-7 w-24 rounded-md border border-slate-300 bg-white px-1.5 text-right text-xs"
                    />
                  </div>
                  <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                    <span>{blockCopy.payNow}</span>
                    <input
                      value={payNow}
                      onChange={(e) => setPayNow(e.target.value)}
                      className="h-7 w-24 rounded-md border border-slate-300 bg-white px-1.5 text-right text-xs"
                    />
                  </label>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>{blockCopy.payPickup}</span>
                    <span className="font-bold text-slate-900">{payOnPickup || "0"}</span>
                  </div>
                  <div className="border-t border-slate-200 pt-2">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                      <span>{blockCopy.deposit}</span>
                      <input
                        value={deposit}
                        onChange={(e) => setDeposit(e.target.value)}
                        className="h-7 w-24 rounded-md border border-slate-300 bg-white px-1.5 text-right text-xs"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={blockSaving}
                    onClick={() => void saveBlock()}
                    className="mt-1 w-full rounded-md bg-emerald-500 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    {blockCopy.save}
                  </button>
                  <select
                    value={agent}
                    onChange={(e) => setAgent(e.target.value)}
                    className="h-7 w-full rounded-md border border-slate-300 bg-white px-1.5 text-xs"
                  >
                    <option value="">{blockCopy.noAgent}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setBlockCarId(null)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {blockCopy.cancel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {noticeCar ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div
              className={cn(
                "flex items-start justify-between gap-3 border-b px-5 py-3",
                isRejectedStatus(noticeCar.status)
                  ? "border-red-100 bg-red-50"
                  : "border-amber-100 bg-amber-50",
              )}
            >
              <div>
                <p
                  className={cn(
                    "text-xs font-bold uppercase tracking-wide",
                    isRejectedStatus(noticeCar.status) ? "text-red-800" : "text-amber-800",
                  )}
                >
                  {noticeCar.status === "REJECTED"
                    ? locale === "ka"
                      ? "უარყოფილი განცხადება"
                      : locale === "ru"
                        ? "Отклонённое объявление"
                        : "Rejected listing"
                    : locale === "ka"
                      ? "მოდერაციის მოლოდინში"
                      : locale === "ru"
                        ? "Ожидает модерации"
                        : "Awaiting moderation"}
                </p>
                <p className="text-lg font-extrabold text-[#0b1f4b]">
                  {noticeCar.make} {noticeCar.model}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoticeCar(null)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-5 py-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">
                {locale === "ka"
                  ? "ადმინისტრატორის კომენტარი"
                  : locale === "ru"
                    ? "Комментарий администратора"
                    : "Admin comment"}
              </p>
              <div
                className={cn(
                  "rounded-xl border px-3 py-3 text-sm font-medium leading-relaxed",
                  isRejectedStatus(noticeCar.status)
                    ? "border-red-200 bg-red-50 text-red-950"
                    : "border-amber-200 bg-amber-50 text-amber-950",
                )}
              >
                {(
                  noticeCar.rejectionNote ||
                  (isInsuranceExpiryReason(noticeCar.hiddenReason) ? "" : noticeCar.hiddenReason) ||
                  ""
                ).trim() ||
                    (locale === "ka"
                      ? "განცხადება ჯერ არ არის დამტკიცებული. მწვანე გახდება მხოლოდ ადმინის დამტკიცების შემდეგ."
                      : locale === "ru"
                        ? "Объявление ещё не одобрено. Зелёным станет только после одобрения админом."
                        : "This listing is not approved yet. It turns green only after admin approval.")}
              </div>
              <p className="text-xs text-slate-500">
                {isRejectedStatus(noticeCar.status)
                  ? locale === "ka"
                    ? "ადმინისტრატორმა განცხადება უკან დაგიბრუნათ. გაასწორეთ შენიშვნა და ხელახლა გაგზავნეთ — ზოლი გაყვითლდება მოდერაციის დროს და გამწვანდება დამტკიცების შემდეგ."
                    : locale === "ru"
                      ? "Администратор вернул объявление. Исправьте замечание и отправьте снова — строка станет жёлтой на модерации и зелёной после одобрения."
                      : "The administrator sent this listing back. Fix the note and resubmit — the row turns yellow during review and green once approved."
                  : locale === "ka"
                    ? "ფანჯარა დარჩება ყვითელი, სანამ ადმინისტრატორი არ დაამტკიცებს განცხადებას."
                    : locale === "ru"
                      ? "Окно останется жёлтым, пока администратор не одобрит объявление."
                      : "The window stays yellow until an administrator approves the listing."}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                onClick={() => setNoticeCar(null)}
                className="rounded-lg border px-4 py-2 text-sm font-bold text-slate-700"
              >
                {locale === "ka" ? "დახურვა" : locale === "ru" ? "Закрыть" : "Close"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = noticeCar.id;
                  setNoticeCar(null);
                  router.push(`${PARTNER_BASE}/cars/${id}/edit`);
                }}
                className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
              >
                {locale === "ka" ? "რედაქტირება" : locale === "ru" ? "Редактировать" : "Edit"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
