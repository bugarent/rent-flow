"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { ModerationListingCard } from "@/components/admin/moderation-listing-card";
import {
  TourListingModerationCard,
  type ModerationTourListingView,
} from "@/components/admin/tour-listing-moderation-card";
import { ModerationProfilesPanel } from "@/components/admin/moderation-profiles-panel";
import { PartnersManager } from "@/components/admin/partners-manager";
import { isListingInModeration } from "@/lib/cars/listing-visibility";
import { CountryCabinetsModeration } from "@/components/admin/country-cabinets-moderation";
import { TourCabinetsModeration } from "@/components/admin/tour-cabinets-moderation";
import { ADMIN_UNREAD_REFRESH_EVENT } from "@/lib/admin/admin-unread-events";
import { listingStillCleared, readClearedListings } from "@/lib/admin/moderation-cleared-listings";
import { cn } from "@/lib/utils";

export type ModerationListingSector = "fleet" | "tour";

export type ModerationCarView = {
  id: string;
  status: string;
  make: string;
  model: string;
  year: number;
  hiddenReason: string | null;
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  photos: Array<{ id: string; url: string }>;
  passportFrontUrl: string | null;
  passportBackUrl: string | null;
  country: string;
  bodyType: string;
  updatedAt: string;
  /** Partner direction — car listings stay fleet; tour queues stay separate. */
  listingSector: ModerationListingSector;
};

export type { ModerationReviewView } from "@/components/admin/admin-car-reviews-panel";
export type { ModerationTourListingView };

export type ModerationProfileView = {
  id: string;
  companyName: string;
  status: string;
  partnerCode: string | null;
  email: string;
  phone: string;
  unreadCount: number;
  summary: string;
  changedAt: string | null;
  changes: Array<{ field: string; from: string; to: string }>;
};

export type ModerationPartnerRow = {
  id: string;
  displayName: string;
  kind: "COMPANY" | "PRIVATE";
  status: string;
  statusLabel: string;
  sequentialNumber: number | null;
  partnerCode: string | null;
  personalId: string;
  fleetSize: number;
  carCount: number;
  email: string;
  phone: string;
  country?: string;
  hasUser: boolean;
  unreadReapplyCount: number;
  unreadForAdmin: number;
  updatedAt: string;
  source?: "db" | "file";
};

type Labels = {
  title: string;
  body: string;
  primaryBody: string;
  listingsTab: string;
  profilesTab: string;
  listingsTitle: string;
  listingsBody: string;
  carsListingsTab: string;
  tourListingsTab: string;
  carsListingsBody: string;
  tourListingsBody: string;
  noTourListings: string;
  profilesTitle: string;
  profilesBody: string;
  noListings: string;
  noProfiles: string;
  openPartner: string;
  openUser: string;
  openPersonalInfo: string;
  rejectProfile: string;
  dbOfflineHint: string;
};

type Props = {
  partners: ModerationPartnerRow[];
  partnersError: string;
  partnersDbOffline: boolean;
  cars: ModerationCarView[];
  tourListings?: ModerationTourListingView[];
  profiles: ModerationProfileView[];
  listingsError: string;
  profilesError: string;
  listingsDbOffline: boolean;
  profilesDbOffline: boolean;
  /** SSR country-cabinet pending count so the yellow Profile tab is correct on first paint. */
  initialCountryPendingCount?: number;
  /** SSR tour-offer pending count so the yellow Profile tab is correct on first paint. */
  initialTourPendingCount?: number;
};

type TabId = "listings" | "profiles";
type ListingSectorTab = ModerationListingSector;

const PRIMARY_STATUSES = new Set(["PENDING", "INVITED", "PENDING_FINAL", "NEEDS_CORRECTION"]);

function parseListingSectorTab(raw: string | null): ListingSectorTab {
  if (raw === "tour" || raw === "tours") return "tour";
  return "fleet";
}

function carListingSector(car: ModerationCarView): ListingSectorTab {
  return car.listingSector === "tour" ? "tour" : "fleet";
}

function partnerAttention(p: ModerationPartnerRow) {
  const unread = Number(p.unreadForAdmin) || Number(p.unreadReapplyCount) || 0;
  if (unread > 0) return unread;
  if (
    p.status === "PENDING" ||
    p.status === "PENDING_FINAL" ||
    p.status === "NEEDS_CORRECTION" ||
    p.status === "PENDING_REMODERATION"
  ) {
    return 1;
  }
  return 0;
}

export function ModerationHub({
  partners,
  partnersError,
  partnersDbOffline,
  cars,
  tourListings = [],
  profiles,
  listingsError,
  profilesError,
  listingsDbOffline,
  profilesDbOffline,
  initialCountryPendingCount = 0,
  initialTourPendingCount = 0,
}: Props) {
  const { locale, dictionary } = useAdminLocale();
  const labels = useMemo<Labels>(() => {
    const phrase = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
    return {
      title: dictionary.pages.moderation.title,
      body: phrase(
        "Choose a section: profiles or listings.",
        "აირჩიეთ ქვეფანჯარა: პროფილი ან განცხადებები.",
        "Выберите раздел: профиль или объявления.",
      ),
      primaryBody: phrase(
        "New partner applications and personal-info changes waiting for review.",
        "ახალი პარტნიორის განაცხადები და პირადი ინფოს ცვლილებები, რომლებიც გადამოწმებას ელოდება.",
        "Новые заявки партнёров и изменения личных данных, которые ждут проверки.",
      ),
      listingsTab: phrase("Listings", "განცხადებები", "Объявления"),
      profilesTab: phrase("Profile", "პროფილი", "Профиль"),
      listingsTitle: phrase("Listing moderation", "განცხადებების მოდერაცია", "Модерация объявлений"),
      listingsBody: phrase(
        "Approve or reject listings waiting for review.",
        "დაამტკიცეთ ან უარყავით განცხადებები.",
        "Одобряйте или отклоняйте объявления.",
      ),
      carsListingsTab: phrase("Cars", "მანქანები", "Авто"),
      tourListingsTab: phrase("Tours", "ტურები", "Туры"),
      carsListingsBody: phrase(
        "Approve or reject car listings waiting for review.",
        "დაამტკიცეთ ან უარყავით მანქანების განცხადებები.",
        "Одобрение или отклонение автомобилей.",
      ),
      tourListingsBody: phrase(
        "Approve or reject tour listings waiting for review.",
        "დაამტკიცეთ ან უარყავით ტურების განცხადებები.",
        "Одобряйте или отклоняйте объявления туров.",
      ),
      noTourListings: phrase(
        "No tour listings awaiting moderation.",
        "მოდერაციის მოლოდინში ტურის განცხადება არ არის.",
        "Нет туров, ожидающих модерации.",
      ),
      profilesTitle: phrase(
        "Partner profile moderation",
        "პარტნიორის პროფილის მოდერაცია",
        "Модерация профилей партнёров",
      ),
      profilesBody: phrase(
        "Personal-info changes awaiting review — open the partner review page.",
        "პირადი ინფოს ცვლილებები — გახსენით განხილვის გვერდი უნიკალური კოდით.",
        "Изменения личной информации — откройте страницу проверки.",
      ),
      noListings: phrase(
        "No listings awaiting moderation.",
        "მოდერაციის მოლოდინში განცხადება არ არის.",
        "Нет объявлений на модерации.",
      ),
      noProfiles: phrase(
        "No profile changes awaiting review.",
        "პროფილის ცვლილებები ჯერ არ არის.",
        "Изменений профиля пока нет.",
      ),
      openPartner: phrase("Open review", "განხილვის გახსნა", "Открыть проверку"),
      openUser: phrase("User", "მომხმარებელი", "Пользователь"),
      openPersonalInfo: phrase(
        "Open personal info",
        "პირადი ინფოს გახსნა",
        "Открыть личные данные",
      ),
      rejectProfile: phrase("Reject", "უარყოფა", "Отклонить"),
      dbOfflineHint: phrase(
        "No data while the database is offline.",
        "ბაზა მიუწვდომელია — მონაცემები არ ჩანს.",
        "База недоступна — данных нет.",
      ),
    };
  }, [locale, dictionary]);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tab: TabId = useMemo(() => {
    const raw = searchParams.get("tab");
    if (raw === "listings") return "listings";
    return "profiles";
  }, [searchParams]);

  const setTab = useCallback(
    (next: TabId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", next);
      params.delete("partnerTab");
      if (next !== "listings") params.delete("listingSector");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const listingSector: ListingSectorTab = useMemo(
    () => parseListingSectorTab(searchParams.get("listingSector")),
    [searchParams],
  );

  const setListingSector = useCallback(
    (next: ListingSectorTab) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "listings");
      if (next === "fleet") params.delete("listingSector");
      else params.set("listingSector", next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const [removedCarIds, setRemovedCarIds] = useState<string[]>([]);
  const [clearedMarks, setClearedMarks] = useState<ReturnType<typeof readClearedListings>>([]);
  const [removedTourIds, setRemovedTourIds] = useState<string[]>([]);
  const [countryPendingCount, setCountryPendingCount] = useState(
    () => Math.max(0, Number(initialCountryPendingCount) || 0),
  );
  const [tourPendingCount, setTourPendingCount] = useState(
    () => Math.max(0, Number(initialTourPendingCount) || 0),
  );
  const doneFromUrl = (searchParams.get("done") || "").trim();
  const lastRemoteCountsRef = useRef<{
    listings: number;
    primary: number;
    country: number;
    tour: number;
    profiles: number;
  } | null>(null);
  const loadedListingsRef = useRef(cars.length + tourListings.length);
  loadedListingsRef.current = cars.length + tourListings.length;
  const lastDriftRefreshRef = useRef("");

  // After approve/reject from the listing detail page, hide the car immediately
  // (history.back / soft cache can still serve the old pending list).
  useEffect(() => {
    const done = (searchParams.get("done") || "").trim();
    const stored = readClearedListings();
    setClearedMarks(stored);
    if (!done && stored.length === 0) return;
    setRemovedCarIds((prev) => {
      const next = new Set(prev);
      if (done) next.add(done);
      return Array.from(next);
    });
    if (!done) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("done");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [searchParams, pathname, router]);

  const visibleCars = cars.filter(
    (car) =>
      isListingInModeration(car.status) &&
      !removedCarIds.includes(car.id) &&
      car.id !== doneFromUrl &&
      !listingStillCleared(car.id, car.updatedAt, clearedMarks),
  );
  const sectorCars = visibleCars.filter((car) => carListingSector(car) === listingSector);
  const visibleTourListings = tourListings.filter(
    (tour) => isListingInModeration(tour.status) && !removedTourIds.includes(tour.id),
  );
  const listingSectorCounts = {
    fleet: visibleCars.filter((car) => carListingSector(car) === "fleet").length,
    tour: visibleCars.filter((car) => carListingSector(car) === "tour").length + visibleTourListings.length,
  } as const;

  useEffect(() => {
    setCountryPendingCount(Math.max(0, Number(initialCountryPendingCount) || 0));
  }, [initialCountryPendingCount]);

  useEffect(() => {
    setTourPendingCount(Math.max(0, Number(initialTourPendingCount) || 0));
  }, [initialTourPendingCount]);

  // Keep yellow tab badges live: poll unread and soft-refresh when new items arrive.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/moderation/unread", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || cancelled) return;
        const listings = Number(data.listings) || 0;
        const primary = Number(data.partnersPrimary) || 0;
        const country = Number(data.countryCabinets) || 0;
        const tour = Number(data.tourCabinets) || 0;
        const profileCount = Number(data.profiles) || 0;
        setCountryPendingCount(country);
        setTourPendingCount(tour);
        const prev = lastRemoteCountsRef.current;
        const loadedListings = loadedListingsRef.current;
        lastRemoteCountsRef.current = {
          listings,
          primary,
          country,
          tour,
          profiles: profileCount,
        };
        const driftKey = `${listings}:${loadedListings}`;
        const queueDrifted = listings !== loadedListings && lastDriftRefreshRef.current !== driftKey;
        if (queueDrifted) lastDriftRefreshRef.current = driftKey;
        if (
          queueDrifted ||
          (prev &&
            (listings > prev.listings ||
              primary > prev.primary ||
              country > prev.country ||
              tour > prev.tour ||
              profileCount > prev.profiles))
        ) {
          router.refresh();
        }
      } catch {
        /* ignore */
      }
    };
    // Non-overlapping poll: next request only after the previous finished.
    let timer: number | undefined;
    let running = false;
    const run = async () => {
      if (running || cancelled) return;
      running = true;
      try {
        if (document.visibilityState === "visible") await load();
      } finally {
        running = false;
        if (!cancelled) {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => void run(), 10000);
        }
      }
    };
    void run();
    const onRefresh = () => void run();
    window.addEventListener(ADMIN_UNREAD_REFRESH_EVENT, onRefresh);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(ADMIN_UNREAD_REFRESH_EVENT, onRefresh);
    };
  }, [router]);

  const primaryPartners = partners.filter((p) => PRIMARY_STATUSES.has(p.status));

  const profileIds = new Set([
    ...primaryPartners.map((p) => p.id),
    ...profiles.map((p) => p.id),
  ]);
  const tabCounts = {
    listings: visibleCars.length + visibleTourListings.length,
    profiles: profileIds.size + countryPendingCount + tourPendingCount,
  } as const;

  const tabPending = {
    listings: visibleCars.length + visibleTourListings.length,
    profiles:
      primaryPartners.reduce((sum, p) => sum + partnerAttention(p), 0) +
      profiles.length +
      countryPendingCount +
      tourPendingCount,
  } as const;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-2 text-3xl font-extrabold text-[#0b1f4b]">{labels.title}</h1>
      <p className="mb-5 text-sm text-slate-600">{labels.body}</p>

      <div
        className="mb-6 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm sm:grid-cols-2"
        role="tablist"
        aria-label={labels.title}
      >
        {(
          [
            ["profiles", labels.profilesTab],
            ["listings", labels.listingsTab],
          ] as const
        ).map(([id, label]) => {
          const count = tabCounts[id];
          const hasPending = tabPending[id] > 0;
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(id)}
              className={cn(
                "min-h-11 rounded-lg px-2 py-2.5 text-center text-sm font-bold leading-snug transition sm:px-3",
                selected && !hasPending && "bg-[#0b1f4b] text-white",
                selected && hasPending && "bg-amber-400 text-amber-950 ring-2 ring-amber-500",
                !selected && !hasPending && "text-slate-600 hover:bg-slate-50",
                !selected &&
                  hasPending &&
                  "bg-amber-100 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200",
              )}
            >
              {label}
              <span
                className={cn(
                  "ms-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold sm:ms-2",
                  hasPending
                    ? selected
                      ? "bg-amber-950 text-amber-100"
                      : "bg-amber-500 text-white"
                    : selected
                      ? "bg-white/25 text-white"
                      : "bg-slate-200 text-slate-700",
                )}
              >
                {count > 99 ? "99+" : count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "profiles" ? (
        <section role="tabpanel" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-extrabold text-[#0b1f4b]">{labels.profilesTab}</h2>
          <p className="mt-1 mb-4 text-sm text-slate-500">{labels.primaryBody}</p>
          {(partnersDbOffline || partnersError) && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">
                {partnersDbOffline
                  ? "Partner list could not be loaded from the online database"
                  : "Could not load partners"}
              </p>
              <p className="mt-1 leading-relaxed">{partnersError}</p>
            </div>
          )}
          {(() => {
            const partnerPending = primaryPartners.reduce(
              (sum, p) => sum + partnerAttention(p),
              0,
            );
            const queuePending = partnerPending + countryPendingCount + tourPendingCount;
            const applicationTitle = uiText(
              locale,
              "Partner application",
              "პარტნიორის განაცხადი",
              "Заявка партнёра",
            );
            const pendingLabel = uiText(locale, "pending", "მოლოდინში", "ожидает");
            if (queuePending <= 0) {
              return (
                <>
                  <CountryCabinetsModeration
                    countOnly
                    onPendingCountChange={setCountryPendingCount}
                  />
                  <TourCabinetsModeration
                    countOnly
                    onPendingCountChange={setTourPendingCount}
                  />
                </>
              );
            }
            return (
              <section className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 shadow-sm sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-amber-950">{applicationTitle}</h3>
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">
                    {queuePending > 99 ? "99+" : queuePending} {pendingLabel}
                  </span>
                </div>
                {partnerPending > 0 ? (
                  <PartnersManager initialPartners={partners} mode="primary" />
                ) : null}
                {countryPendingCount > 0 ? (
                  <div
                    className={cn(
                      partnerPending > 0 && "mt-4 border-t border-amber-200/80 pt-3",
                    )}
                  >
                    <CountryCabinetsModeration
                      embedded
                      onPendingCountChange={setCountryPendingCount}
                    />
                  </div>
                ) : (
                  <CountryCabinetsModeration
                    countOnly
                    onPendingCountChange={setCountryPendingCount}
                  />
                )}
                {tourPendingCount > 0 ? (
                  <div
                    className={cn(
                      (partnerPending > 0 || countryPendingCount > 0) &&
                        "mt-4 border-t border-amber-200/80 pt-3",
                    )}
                  >
                    <TourCabinetsModeration
                      embedded
                      onPendingCountChange={setTourPendingCount}
                    />
                  </div>
                ) : (
                  <TourCabinetsModeration
                    countOnly
                    onPendingCountChange={setTourPendingCount}
                  />
                )}
              </section>
            );
          })()}
          <ModerationProfilesPanel
            embedded
            profiles={profiles}
            profilesError={profilesError}
            profilesDbOffline={profilesDbOffline}
            labels={{
              profilesTitle: labels.profilesTitle,
              profilesBody: labels.profilesBody,
              openPartner: labels.openPartner,
              rejectProfile: labels.rejectProfile,
              noProfiles: labels.noProfiles,
              dbOfflineHint: labels.dbOfflineHint,
            }}
          />
        </section>
      ) : null}

      {tab === "listings" ? (
        <section role="tabpanel" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-extrabold text-[#0b1f4b]">{labels.listingsTitle}</h2>
          <p className="mt-1 text-sm text-slate-500">{labels.listingsBody}</p>

          <div
            className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 sm:grid-cols-2"
            role="tablist"
            aria-label={labels.listingsTitle}
          >
            {(
              [
                ["fleet", labels.carsListingsTab, listingSectorCounts.fleet],
                ["tour", labels.tourListingsTab, listingSectorCounts.tour],
              ] as const
            ).map(([id, label, count]) => {
              const selected = listingSector === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setListingSector(id)}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold transition",
                    selected ? "bg-[#0b1f4b] text-white" : "bg-white text-[#0b1f4b] hover:bg-slate-100",
                  )}
                >
                  <span>{label}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-extrabold",
                      selected ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700",
                    )}
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-sm text-slate-500">
            {listingSector === "tour" ? labels.tourListingsBody : labels.carsListingsBody}
          </p>

          {(listingsDbOffline || listingsError) && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">
                {listingsDbOffline ? "Database offline — connection refused" : "Could not load listings"}
              </p>
              <p className="mt-1 leading-relaxed">{listingsError}</p>
            </div>
          )}

          <div className="mt-5 space-y-3">
            {listingSector === "tour"
              ? visibleTourListings.map((tour) => (
                  <TourListingModerationCard
                    key={tour.id}
                    tour={tour}
                    onDone={() =>
                      setRemovedTourIds((prev) => (prev.includes(tour.id) ? prev : [...prev, tour.id]))
                    }
                  />
                ))
              : null}
            {sectorCars.map((car) => (
              <ModerationListingCard
                key={car.id}
                car={car}
                openUserLabel={labels.openUser}
                openPersonalInfoLabel={labels.openPersonalInfo}
                onDone={() =>
                  setRemovedCarIds((prev) => (prev.includes(car.id) ? prev : [...prev, car.id]))
                }
              />
            ))}
            {sectorCars.length === 0 && (listingSector !== "tour" || visibleTourListings.length === 0) ? (
              <p className="text-slate-500">
                {listingsDbOffline
                  ? labels.dbOfflineHint
                  : listingSector === "tour"
                    ? labels.noTourListings
                    : labels.noListings}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
