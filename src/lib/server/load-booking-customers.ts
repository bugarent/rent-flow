import "server-only";

import { prisma, reopenDbCircuit } from "@/lib/prisma";
import { normalizeLogin } from "@/lib/crypto";
import { displayInternationalPhone } from "@/lib/catalog/dial-codes";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { parsePartnerMessengers } from "@/lib/partner";
import { formatBookingRef, formatPartnerCode } from "@/lib/ids";
import { findLocalCustomerByEmail, findLocalCustomerById } from "@/lib/auth/local-customer-store";
import { listCustomerBans } from "@/lib/server/customer-bans-store";
import { listAllFileBookings } from "@/lib/server/customer-bookings-store";
import {
  isBookingVisibleBeforePaymentGate,
  prismaExcludeUnpaidOnlineCheckout,
} from "@/lib/bookings/payment-visibility";
import { visibleTourBookingsWhere } from "@/lib/tours/tour-booking-visibility";
import { listFileCars } from "@/lib/server/partner-cars-store";
import { readAllBookingMessengers } from "@/lib/server/booking-messengers-store";
import { readAllBookingResidences } from "@/lib/server/booking-residence-store";
import { isDbOfflineError, shortPrismaError } from "@/lib/server/db-errors";
import type {
  BookingCustomerBooking,
  BookingCustomerKind,
  BookingCustomerRow,
} from "@/lib/admin/booking-customer-row";

export type { BookingCustomerRow };

type AccountSnap = {
  id: string;
  customerNumber: number | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryOfResidence: string;
  messengers: unknown;
  preferredMessenger: string | null;
  status: string;
};

type Hit = {
  at: string;
  bookingId: string;
  customerId: string;
  account: AccountSnap | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryIso: string;
  dateOfBirth: string;
  messengers: string[];
  booking: BookingCustomerBooking;
};

type Draft = {
  key: string;
  userId: string | null;
  customerNumber: number | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryIso: string;
  dateOfBirth: string;
  messengers: string[];
  status: string;
  bookingCount: number;
  carBookingCount: number;
  tourBookingCount: number;
  bookings: BookingCustomerBooking[];
  latestAt: string;
};

function phoneDigits(raw: string) {
  return String(raw || "").replace(/\D/g, "");
}

function money(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function place(code: string, address: string) {
  return [code, address].map((part) => String(part || "").trim()).filter(Boolean).join(" · ") || "—";
}

function formatTicketLines(value: unknown) {
  if (!Array.isArray(value)) return "";
  return value
    .map((line) => {
      if (!line || typeof line !== "object") return "";
      const row = line as { qty?: unknown; title?: unknown };
      const qty = Number(row.qty) || 0;
      const title = String(row.title || "").trim();
      if (!qty || !title) return "";
      return `${qty} × ${title}`;
    })
    .filter(Boolean)
    .join(", ");
}

function groupKey(email: string, phone: string, bookingId: string) {
  const mail = normalizeLogin(email);
  if (mail.includes("@")) return `email:${mail}`;
  const digits = phoneDigits(phone);
  if (digits.length >= 6) return `phone:${digits}`;
  return `booking:${bookingId}`;
}

function emptyBooking(kind: BookingCustomerKind, id: string, code: string): BookingCustomerBooking {
  return {
    id,
    kind,
    code,
    createdAt: "",
    pickupAt: "",
    dropoffAt: "",
    status: "",
    paymentStatus: "",
    paymentProvider: "",
    totalEur: 0,
    paidEur: 0,
    balanceDueEur: 0,
    itemTitle: "—",
    partnerName: "—",
    partnerCode: "",
    pickupPlace: "—",
    dropoffPlace: "—",
    flightNumber: "",
    dateOfBirth: "",
    promoCode: "",
    extras: "",
    guests: null,
    travelerNames: "",
    specialRequirements: "",
    timeslot: "",
    language: "",
    ticketTitle: "",
  };
}

function fill(draft: Draft, hit: Hit) {
  const account = hit.account;
  const email = normalizeLogin(account?.email || hit.email);
  if (!draft.email && email) draft.email = email;
  if (!draft.firstName) draft.firstName = (hit.firstName || account?.firstName || "").trim();
  if (!draft.lastName) draft.lastName = (hit.lastName || account?.lastName || "").trim();
  if (!draft.phone) draft.phone = (hit.phone || account?.phone || "").trim();
  if (!draft.countryIso) draft.countryIso = (hit.countryIso || account?.countryOfResidence || "").trim();
  if (!draft.dateOfBirth && hit.dateOfBirth) draft.dateOfBirth = hit.dateOfBirth;
  const fromUser = account
    ? parsePartnerMessengers(account.messengers, account.preferredMessenger)
    : [];
  const incoming = hit.messengers.length ? hit.messengers : fromUser;
  if (incoming.length) {
    draft.messengers = [...new Set([...draft.messengers, ...incoming])];
  }
  if (account && !draft.userId) {
    draft.userId = account.id;
    draft.customerNumber = account.customerNumber;
    draft.status = account.status || "ACTIVE";
  } else if (!draft.userId && hit.customerId && hit.customerId !== "guest") {
    draft.userId = hit.customerId;
  }
}

function applyLocal(
  draft: Draft,
  local: {
    id: string;
    customerNumber: number;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    countryOfResidence: string;
    messengers: string[];
    preferredMessenger: string;
    status: string;
  },
) {
  draft.userId = local.id;
  draft.customerNumber = local.customerNumber;
  draft.status = local.status || draft.status;
  if (!draft.firstName) draft.firstName = local.firstName;
  if (!draft.lastName) draft.lastName = local.lastName;
  if (!draft.email) draft.email = normalizeLogin(local.email);
  if (!draft.phone) draft.phone = local.phone;
  if (!draft.countryIso) draft.countryIso = local.countryOfResidence;
  if (!draft.messengers.length) {
    draft.messengers = local.messengers.length ? local.messengers : [local.preferredMessenger];
  }
}

async function prismaCarsById(ids: string[]) {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  const map = new Map<string, { title: string; partnerName: string; partnerCode: string }>();
  if (!unique.length) return map;
  try {
    const rows = await prisma.car.findMany({
      where: { id: { in: unique } },
      select: {
        id: true,
        title: true,
        make: true,
        model: true,
        year: true,
        registrationNumber: true,
        partner: { select: { companyName: true, sequentialNumber: true } },
      },
    });
    for (const row of rows) {
      const title = row.title || [row.make, row.model, row.year].filter(Boolean).join(" ") || "—";
      const plate = row.registrationNumber ? ` · ${row.registrationNumber}` : "";
      map.set(row.id, {
        title: `${title}${plate}`,
        partnerName: row.partner.companyName || "—",
        partnerCode: formatPartnerCode(row.partner.sequentialNumber) || "",
      });
    }
  } catch (error) {
    console.warn("[admin/booking-customers] cars", error);
  }
  return map;
}

async function partnerNames(): Promise<Map<string, { name: string; code: string }>> {
  const map = new Map<string, { name: string; code: string }>();
  try {
    const rows = await prisma.partner.findMany({
      select: { id: true, companyName: true, sequentialNumber: true },
    });
    for (const row of rows) {
      map.set(row.id, {
        name: row.companyName || row.id,
        code: formatPartnerCode(row.sequentialNumber) || "",
      });
    }
  } catch (error) {
    console.warn("[admin/booking-customers] partners", error);
  }
  return map;
}

export async function loadBookingCustomers(): Promise<{
  customers: BookingCustomerRow[];
  dbOffline: boolean;
  queryError: string;
}> {
  reopenDbCircuit();
  const hits: Hit[] = [];
  let dbOffline = false;
  let queryError = "";
  const partners = await partnerNames();
  const [savedMessengers, savedResidences] = await Promise.all([
    readAllBookingMessengers().catch(() => ({}) as Record<string, string[]>),
    readAllBookingResidences().catch(() => ({}) as Record<string, string>),
  ]);

  try {
    const rows = await prisma.booking.findMany({
      where: prismaExcludeUnpaidOnlineCheckout(),
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        sequentialNumber: true,
        customerId: true,
        pickupAt: true,
        dropoffAt: true,
        pickupAddress: true,
        dropoffAddress: true,
        flightNumber: true,
        status: true,
        createdAt: true,
        totalPriceEur: true,
        depositPaidEur: true,
        balanceDueEur: true,
        paymentStatus: true,
        paymentProvider: true,
        guestFirstName: true,
        guestLastName: true,
        guestPhone: true,
        guestEmail: true,
        guestMessenger: true,
        guestDateOfBirth: true,
        promoCode: true,
        pickupAirport: { select: { iata: true } },
        dropoffAirport: { select: { iata: true } },
        extras: { select: { label: true, priceEur: true } },
        car: {
          select: {
            title: true,
            make: true,
            model: true,
            year: true,
            registrationNumber: true,
            partner: { select: { id: true, companyName: true, sequentialNumber: true } },
          },
        },
        customer: {
          select: {
            id: true,
            customerNumber: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            countryOfResidence: true,
            messengers: true,
            preferredMessenger: true,
            status: true,
          },
        },
      },
    });
    for (const row of rows) {
      const carTitle =
        row.car.title ||
        [row.car.make, row.car.model, row.car.year].filter(Boolean).join(" ") ||
        "—";
      const plate = row.car.registrationNumber ? ` · ${row.car.registrationNumber}` : "";
      hits.push({
        at: row.createdAt.toISOString(),
        bookingId: row.id,
        customerId: row.customerId,
        account: row.customer,
        firstName: row.guestFirstName,
        lastName: row.guestLastName,
        email: row.guestEmail || row.customer.email,
        phone: row.guestPhone || row.customer.phone,
        countryIso: savedResidences[row.id] || row.customer.countryOfResidence || "",
        dateOfBirth: row.guestDateOfBirth || "",
        messengers: savedMessengers[row.id]?.length
          ? savedMessengers[row.id]
          : parsePartnerMessengers(null, row.guestMessenger),
        booking: {
          ...emptyBooking("car", row.id, formatBookingRef(row.sequentialNumber) || String(row.sequentialNumber)),
          createdAt: row.createdAt.toISOString(),
          pickupAt: row.pickupAt.toISOString(),
          dropoffAt: row.dropoffAt.toISOString(),
          status: row.status,
          paymentStatus: row.paymentStatus || "",
          paymentProvider: row.paymentProvider || "",
          totalEur: money(row.totalPriceEur),
          paidEur: money(row.depositPaidEur),
          balanceDueEur: money(row.balanceDueEur),
          itemTitle: `${carTitle}${plate}`,
          partnerName: row.car.partner.companyName || "—",
          partnerCode: formatPartnerCode(row.car.partner.sequentialNumber) || "",
          pickupPlace: place(row.pickupAirport.iata, row.pickupAddress),
          dropoffPlace: place(row.dropoffAirport.iata, row.dropoffAddress),
          flightNumber: row.flightNumber || "",
          dateOfBirth: row.guestDateOfBirth || "",
          promoCode: row.promoCode || "",
          extras: row.extras.map((extra) => `${extra.label} €${money(extra.priceEur)}`).join(", "),
        },
      });
    }
  } catch (error) {
    console.error("[admin/booking-customers]", error);
    dbOffline = isDbOfflineError(error);
    if (!dbOffline) queryError = shortPrismaError(error);
  }

  try {
    const fileCars = await listFileCars();
    const fileCarById = new Map(fileCars.map((car) => [car.id, car]));
    const fileRows = await listAllFileBookings();
    const dbCars = await prismaCarsById(
      fileRows.filter((row) => !fileCarById.has(row.carId)).map((row) => row.carId),
    );
    for (const row of fileRows) {
      if (!isBookingVisibleBeforePaymentGate(row)) continue;
      const messengers = (row.guestMessengers?.length ? row.guestMessengers : [row.guestMessenger]).filter(Boolean);
      const car = fileCarById.get(row.carId);
      const dbCar = dbCars.get(row.carId);
      const partner = car ? partners.get(car.partnerId) : undefined;
      const carTitle =
        (car ? car.title || [car.make, car.model, car.year].filter(Boolean).join(" ") : "") ||
        dbCar?.title ||
        row.carId;
      hits.push({
        at: row.createdAt,
        bookingId: row.id,
        customerId: row.customerId,
        account: null,
        firstName: row.guestFirstName,
        lastName: row.guestLastName,
        email: row.guestEmail,
        phone: row.guestPhone,
        countryIso: row.countryOfResidence || "",
        dateOfBirth: row.dateOfBirth || "",
        messengers,
        booking: {
          ...emptyBooking("car", row.id, formatBookingRef(row.sequentialNumber) || String(row.sequentialNumber)),
          createdAt: row.createdAt,
          pickupAt: row.pickupAt,
          dropoffAt: row.dropoffAt,
          status: row.status,
          paymentStatus: row.paymentStatus || "",
          paymentProvider: row.paymentProvider || "",
          totalEur: money(row.totalPriceEur),
          paidEur: money(row.depositPaidEur),
          balanceDueEur: money(row.balanceDueEur),
          itemTitle: carTitle,
          partnerName: partner?.name || car?.partnerName || dbCar?.partnerName || "—",
          partnerCode: partner?.code || dbCar?.partnerCode || "",
          pickupPlace: place(row.pickupAirportIata, row.pickupAddress),
          dropoffPlace: place(row.dropoffAirportIata, row.dropoffAddress),
          flightNumber: row.flightNumber || "",
          dateOfBirth: row.dateOfBirth || "",
          promoCode: row.promoCode || "",
          extras: (row.extras || []).map((extra) => `${extra.label} €${money(extra.priceEur)}`).join(", "),
        },
      });
    }
  } catch (error) {
    console.error("[admin/booking-customers file]", error);
    if (!queryError) queryError = "Could not read saved bookings";
  }

  try {
    const tourRows = await prisma.tourBooking.findMany({
      where: visibleTourBookingsWhere(),
      orderBy: { createdAt: "desc" },
    });
    for (const row of tourRows) {
      const partner = partners.get(row.partnerId);
      hits.push({
        at: row.createdAt.toISOString(),
        bookingId: `tour:${row.id}`,
        customerId: "",
        account: null,
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        phone: row.phone,
        countryIso: "",
        dateOfBirth: "",
        messengers: [],
        booking: {
          ...emptyBooking("tour", row.id, row.reference || row.id),
          createdAt: row.createdAt.toISOString(),
          pickupAt: row.tourDate,
          dropoffAt: "",
          status: row.status,
          paymentStatus: row.paymentStatus || "",
          totalEur: money(row.totalEur),
          paidEur: money(row.onlineEur),
          balanceDueEur: money(row.cashDueEur),
          itemTitle: row.tourTitle || "—",
          partnerName: partner?.name || row.partnerCode || "—",
          partnerCode: row.partnerCode || partner?.code || "",
          pickupPlace: row.locationName || "—",
          guests: row.guests,
          travelerNames: row.travelerNames || "",
          specialRequirements: row.specialRequirements || "",
          timeslot: row.timeslot || "",
          language: row.language || "",
          ticketTitle: row.ticketTitle || formatTicketLines(row.ticketLines),
        },
      });
    }
  } catch (error) {
    console.error("[admin/booking-customers tours]", error);
    if (isDbOfflineError(error)) dbOffline = true;
    else if (!queryError) queryError = shortPrismaError(error);
  }

  hits.sort((a, b) => b.at.localeCompare(a.at));

  const groups = new Map<string, Draft>();
  const seenBookingIds = new Set<string>();
  for (const hit of hits) {
    if (seenBookingIds.has(hit.bookingId)) continue;
    seenBookingIds.add(hit.bookingId);
    const email = normalizeLogin(hit.account?.email || hit.email);
    const phone = hit.phone || hit.account?.phone || "";
    const key = groupKey(email, phone, hit.bookingId);
    let draft = groups.get(key);
    if (!draft) {
      draft = {
        key,
        userId: null,
        customerNumber: null,
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        countryIso: "",
        dateOfBirth: "",
        messengers: [],
        status: "ACTIVE",
        bookingCount: 0,
        carBookingCount: 0,
        tourBookingCount: 0,
        bookings: [],
        latestAt: hit.at,
      };
      groups.set(key, draft);
    }
    draft.bookingCount += 1;
    if (hit.booking.kind === "tour") draft.tourBookingCount += 1;
    else draft.carBookingCount += 1;
    if (hit.at > draft.latestAt) draft.latestAt = hit.at;
    draft.bookings.push(hit.booking);
    fill(draft, hit);
  }

  for (const draft of groups.values()) {
    if (!draft.userId && draft.email) {
      const local = findLocalCustomerByEmail(draft.email);
      if (local) applyLocal(draft, local);
    } else if (draft.userId && draft.customerNumber == null) {
      const local = findLocalCustomerById(draft.userId);
      if (local) applyLocal(draft, local);
    }
  }

  const bans = await listCustomerBans();
  const customers: BookingCustomerRow[] = [...groups.values()]
    .sort((a, b) => b.latestAt.localeCompare(a.latestAt))
    .map((draft) => {
      const mail = normalizeLogin(draft.email);
      const digits = phoneDigits(draft.phone);
      const banned =
        draft.status === "SUSPENDED" ||
        bans.some(
          (ban) =>
            (mail && ban.email === mail) || (digits.length >= 8 && ban.phoneDigits === digits),
        );
      const iso = draft.countryIso.trim();
      const name = `${draft.firstName} ${draft.lastName}`.trim();
      return {
        id: draft.key,
        userId: draft.userId,
        customerNumber: draft.customerNumber,
        displayName: name || draft.email || "—",
        email: draft.email,
        phone: displayInternationalPhone(draft.phone),
        countryLabel: iso ? worldCountryName(iso) || iso : "—",
        dateOfBirth: draft.dateOfBirth,
        messengers: draft.messengers,
        status: banned ? "SUSPENDED" : draft.status || "ACTIVE",
        banned,
        hasAccount: Boolean(draft.userId),
        bookingCount: draft.bookingCount,
        carBookingCount: draft.carBookingCount,
        tourBookingCount: draft.tourBookingCount,
        bookings: draft.bookings,
      };
    });

  return { customers, dbOffline, queryError };
}
