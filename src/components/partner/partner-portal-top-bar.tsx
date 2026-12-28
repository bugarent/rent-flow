"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Menu, Plus, UserRound } from "lucide-react";
import { usePartnerExtrasGate } from "@/components/partner/partner-extras-gate";
import { PARTNER_BASE } from "@/lib/routes";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { usePartnerMoney } from "@/components/providers/partner-money-context";
import { PartnerLanguageSelect } from "@/components/partner/partner-language-select";
import { PartnerCurrencySelect } from "@/components/partner/partner-currency-select";
import { PartnerCountryCabinetSwitch } from "@/components/partner/partner-country-cabinet-switch";
import { PartnerTourCabinetSwitch } from "@/components/partner/partner-tour-cabinet-switch";
import type { CabinetSwitchChrome } from "@/lib/partners/cabinet-switch-seed";
import { useCabinetSwitchSeed } from "@/components/partner/use-cabinet-switch-seed";
import { PortalSignOut } from "@/components/auth/portal-sign-out";
import { MobileNavDrawer } from "@/components/ui/mobile-nav-drawer";
import { isPartnerPricingCurrency, type PartnerPricingCurrency } from "@/lib/partners/company-settings";
import { fetchPartnerChromeSettings } from "@/components/partner/partner-chrome-settings";
import { PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE } from "@/lib/i18n/partner-config";
import { persistPref } from "@/lib/i18n/pref-storage";
import {
  primaryBusinessSector,
  type PartnerBusinessSector,
} from "@/lib/partners/business-sectors";
import { CLOSE_FLOATING_UI_EVENT } from "@/lib/ui/floating-ui";
import { tourUi } from "@/lib/tours/tour-ui";
import { cn } from "@/lib/utils";
import { startSequentialPoll } from "@/lib/sequential-poll";

type Variant = "dark" | "light";

function isActivePath(pathname: string, href: string, mode: "exact" | "prefix" = "prefix") {
  if (mode === "exact") {
    return pathname === href || pathname === `${href}/`;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Top strip: hamburger (mobile) / nav links (desktop) | currency, language, sign out
 */
export function PartnerPortalTopBar({
  variant = "dark",
  className,
  initialPrimarySector = null,
  cabinetSwitches = null,
}: {
  variant?: Variant;
  className?: string;
  /** From layout SSR — avoids flashing “Add car” on tour cabinets. */
  initialPrimarySector?: PartnerBusinessSector | null;
  cabinetSwitches?: CabinetSwitchChrome | null;
}) {
  const switchSeed = useCabinetSwitchSeed(cabinetSwitches);
  const pathname = usePathname();
  const { gate, extrasHref } = usePartnerExtrasGate();
  const { dictionary, locale } = usePartnerLocale();
  const { pricingCurrency, setPricingCurrency } = usePartnerMoney();
  const t = dictionary.calendar;
  const dark = variant === "dark";
  const [menuOpen, setMenuOpen] = useState(false);
  const [primarySector, setPrimarySector] = useState<PartnerBusinessSector | null>(
    initialPrimarySector,
  );
  const [bookingsUnread, setBookingsUnread] = useState(0);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const addLabel =
    primarySector === "tour"
      ? tourUi(locale, "Add tour", "ტურის დამატება", "Добавить тур")
      : primarySector === "fleet"
        ? t.addCar
        : "";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onCloseFloating = () => setMenuOpen(false);
    window.addEventListener(CLOSE_FLOATING_UI_EVENT, onCloseFloating);
    return () => window.removeEventListener(CLOSE_FLOATING_UI_EVENT, onCloseFloating);
  }, []);

  useEffect(() => {
    if (initialPrimarySector) {
      setPrimarySector(initialPrimarySector);
      persistPref(PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE, initialPrimarySector);
    }
    let cancelled = false;
    void fetchPartnerChromeSettings().then((data) => {
      if (cancelled || (data.businessSectors.length === 0 && !data.loaded)) return;
      const next = primaryBusinessSector(data.businessSectors);
      setPrimarySector((current) => (current === next ? current : next));
      persistPref(PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE, next);
    });
    return () => {
      cancelled = true;
    };
  }, [initialPrimarySector]);

  useEffect(() => {
    if (!primarySector) return;
    let cancelled = false;
    // Yellow until every booking is answered: tours use PENDING, fleet uses the response store.
    const endpoint =
      primarySector === "tour"
        ? "/api/partner/tour-bookings/unread"
        : "/api/partners/bookings/pending-response";
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch(endpoint, { cache: "no-store" }).catch(() => null);
      if (!res) return;
      const data = (await res.json().catch(() => ({}))) as { unreadTotal?: number };
      if (!cancelled && res.ok) setBookingsUnread(Number(data.unreadTotal) || 0);
    };
    // One request at a time and not restarted on every page change, so it never competes
    // with the cabinet page that is opening.
    const poll = startSequentialPoll(load, 10000);
    const onRefresh = () => poll.trigger();
    window.addEventListener("rac-tour-booking-unread", onRefresh);
    window.addEventListener("rac-partner-booking-unread", onRefresh);
    return () => {
      cancelled = true;
      poll.stop();
      window.removeEventListener("rac-tour-booking-unread", onRefresh);
      window.removeEventListener("rac-partner-booking-unread", onRefresh);
    };
  }, [primarySector]);

  // After moving to another cabinet window, refresh the badge once the page has opened.
  useEffect(() => {
    const timer = window.setTimeout(
      () => window.dispatchEvent(new Event("rac-partner-booking-unread")),
      2500,
    );
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const onCurrencyChange = useCallback(
    (next: PartnerPricingCurrency) => {
      setPricingCurrency(next);
    },
    [setPricingCurrency],
  );

  const linkClass = (active: boolean, opts?: { addCar?: boolean; stacked?: boolean }) =>
    cn(
      "inline-flex max-w-full items-center gap-1.5 rounded-lg font-semibold transition",
      opts?.stacked
        ? "min-h-11 w-full justify-start px-3 py-2.5 text-sm"
        : "shrink items-center gap-0.5 px-1.5 py-1 text-[11px] leading-tight whitespace-nowrap",
      opts?.addCar
        ? active
          ? dark
            ? "bg-emerald-400 font-bold text-[#0b1f4b] ring-2 ring-white/70"
            : "bg-[#218838] font-bold text-white ring-2 ring-[#0b1f4b]/25"
          : dark
            ? "bg-emerald-500 font-bold text-white hover:bg-emerald-600"
            : "bg-[#28a745] font-bold text-white hover:bg-[#218838]"
        : active
          ? dark
            ? "bg-white font-bold text-[#0b1f4b] shadow-sm"
            : "bg-[#0b1f4b] font-bold text-white"
          : dark
            ? "text-white/85 hover:bg-white/10 hover:text-white"
            : "opacity-80 hover:bg-black/5 hover:opacity-100",
    );

  const iconClass = "hidden h-3 w-3 shrink-0 xl:inline";

  const items = [
    {
      href: PARTNER_BASE,
      label: t.calendar,
      icon: CalendarDays,
      mode: "exact" as const,
    },
    {
      href: `${PARTNER_BASE}/cars/new`,
      label: addLabel,
      icon: Plus,
      mode: "prefix" as const,
      addCar: true,
    },
    {
      href: `${PARTNER_BASE}/personal-info`,
      label: t.personalInfo,
      icon: UserRound,
      mode: "prefix" as const,
    },
    {
      href: `${PARTNER_BASE}/bookings`,
      label: dictionary.nav.bookings,
      mode: "prefix" as const,
    },
    {
      href: `${PARTNER_BASE}/delivery`,
      label: t.delivery,
      mode: "prefix" as const,
    },
    {
      href: `${PARTNER_BASE}/equipment-service`,
      label: t.equipmentService,
      mode: "prefix" as const,
      truncate: true,
    },
    {
      href: `${PARTNER_BASE}/discounts`,
      label: t.discounts,
      mode: "prefix" as const,
    },
    {
      href: `${PARTNER_BASE}/integration`,
      label: t.integration,
      mode: "prefix" as const,
    },
  ];

  const tourCabinet = primarySector === "tour";
  // Tour cabinets: personal info leads the bar; calendar takes its former slot.
  // Integration and additional services are fleet tools, so they stay off this bar.
  const orderedItems = tourCabinet
    ? [items[2], items[1], items[0], ...items.slice(3)]
    : items;
  const hiddenOnTour = new Set([
    `${PARTNER_BASE}/equipment-service`,
    `${PARTNER_BASE}/integration`,
  ]);
  const myToursLabel = tourUi(locale, "My tours", "ჩემი ტურები", "Мои туры");
  const navItems = !primarySector
    ? []
    : (tourCabinet
        ? orderedItems.filter((item) => !hiddenOnTour.has(item.href))
        : orderedItems
      )
        .filter((item) => !(item.addCar && !item.label))
        .map((item) => {
          if (!tourCabinet) return item;
          if (item.href === PARTNER_BASE) {
            return { ...item, href: `${PARTNER_BASE}/tours`, label: myToursLabel, mode: "exact" as const };
          }
          if (item.href === `${PARTNER_BASE}/cars/new`) return { ...item, href: `${PARTNER_BASE}/tours/new` };
          if (item.href === `${PARTNER_BASE}/delivery`) {
            return { ...item, label: tourUi(locale, "Transfer", "ტრანსფერი", "Трансфер") };
          }
          return item;
        });
  if (tourCabinet) {
    const bookingsAt = navItems.findIndex((item) => item.href === `${PARTNER_BASE}/bookings`);
    const reviewItem = {
      href: `${PARTNER_BASE}/tour-reviews`,
      label: tourUi(locale, "Rejected reviews", "უარყოფილი შეფასებები", "Отклонённые отзывы"),
      mode: "prefix" as const,
    };
    if (bookingsAt >= 0) navItems.splice(bookingsAt + 1, 0, reviewItem);
    else navItems.push(reviewItem);
  }

  const activeLabel =
    navItems.find((item) => isActivePath(pathname, item.href, item.mode))?.label ?? "Partner";

  const isExtrasItem = (href: string) => href.startsWith(`${PARTNER_BASE}/equipment-service`);
  const extrasHint = t.equipmentService;

  const itemHref = (href: string) => (gate && isExtrasItem(href) ? extrasHref : href);
  const itemClass = (href: string, active: boolean, opts?: { addCar?: boolean; stacked?: boolean }) =>
    cn(
      linkClass(active && !(gate && isExtrasItem(href)), {
        addCar: Boolean(opts?.addCar) && !(gate && isExtrasItem(href)),
        stacked: opts?.stacked,
      }),
      gate &&
        isExtrasItem(href) &&
        "bg-amber-400 font-extrabold text-amber-950 ring-2 ring-amber-200 hover:bg-amber-300",
    );

  return (
    <div className={cn("flex w-full min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 md:flex-nowrap", className)}>
      <button
        type="button"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg md:hidden",
          gate || bookingsUnread > 0
            ? "bg-amber-400 text-amber-950 ring-2 ring-amber-200"
            : dark
              ? "bg-white/10 text-white hover:bg-white/15"
              : "bg-slate-100 text-[#0b1f4b]",
        )}
        aria-label={tourCabinet ? tourUi(locale, "Open menu", "მენიუს გახსნა", "Открыть меню") : "Open menu"}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(true)}
      >
        <Menu className="h-5 w-5" />
      </button>

      <p className="min-w-0 flex-1 truncate text-xs font-extrabold text-white md:hidden">
        {activeLabel}
      </p>

      <nav
        className="hidden min-w-0 flex-initial flex-nowrap items-center gap-x-0.5 overflow-x-auto overscroll-x-contain md:flex [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label={t.other}
      >
        {navItems.map((item) => {
          const active = isActivePath(pathname, item.href, item.mode);
          const Icon = "icon" in item ? item.icon : null;
          const blocked = gate && !tourCabinet && !isExtrasItem(item.href);
          return (
            <span key={item.href} className="inline-flex shrink-0 items-center gap-x-0.5">
              <Link
                href={itemHref(item.href)}
                aria-current={active ? "page" : undefined}
                aria-disabled={blocked || undefined}
                title={gate && isExtrasItem(item.href) ? extrasHint : undefined}
                onClick={(event) => {
                  if (blocked) event.preventDefault();
                }}
                className={cn(
                  itemClass(item.href, active, { addCar: item.addCar }),
                  item.truncate ? "min-w-0 shrink" : "shrink-0",
                  blocked && "cursor-not-allowed opacity-60",
                  bookingsUnread > 0 &&
                    item.href === `${PARTNER_BASE}/bookings` &&
                    "bg-amber-400 font-extrabold text-[#0b1f4b] ring-2 ring-amber-200 hover:bg-amber-300",
                )}
              >
                {Icon ? (
                  <Icon className={item.addCar ? "h-3 w-3 shrink-0" : iconClass} />
                ) : null}
                {item.truncate ? <span className="truncate">{item.label}</span> : item.label}
                {bookingsUnread > 0 && item.href === `${PARTNER_BASE}/bookings` ? (
                  <span className="rounded-full bg-[#0b1f4b] px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {bookingsUnread > 99 ? "99+" : bookingsUnread}
                  </span>
                ) : null}
              </Link>
            </span>
          );
        })}
      </nav>

      {/* One switch only — after Integration on desktop, on its own row on mobile (no duplicate overlays). */}
      <div className="order-last flex w-full min-w-0 flex-nowrap items-center gap-1.5 empty:hidden md:order-none md:w-auto md:shrink-0 md:gap-1">
        {tourCabinet || switchSeed?.onTourCabinet ? null : (
          <PartnerCountryCabinetSwitch
            variant={dark ? "dark" : "light"}
            className="order-2 min-w-0 flex-1 md:order-none md:ms-0.5 md:flex-none md:shrink-0"
            tourCabinet={tourCabinet}
            initial={switchSeed}
            initialFresh={Boolean(cabinetSwitches?.fresh)}
          />
        )}
        <PartnerTourCabinetSwitch
          variant={dark ? "dark" : "light"}
          className="order-1 max-w-full min-w-0 shrink-0 md:order-none md:ms-0.5"
          initial={switchSeed}
          initialFresh={Boolean(cabinetSwitches?.fresh)}
        />
      </div>

      <div className="ms-auto flex shrink-0 items-center gap-1">
        <PartnerCurrencySelect
          compact
          symbolOnly
          variant={dark ? "dark" : "light"}
          value={isPartnerPricingCurrency(pricingCurrency) ? pricingCurrency : "EUR"}
          onChange={onCurrencyChange}
          label={
            tourCabinet
              ? tourUi(locale, "Currency", "ვალუტა", "Валюта")
              : dictionary.common.currency
          }
        />
        <PartnerLanguageSelect compact flagOnly variant={dark ? "dark" : "light"} />
        <PortalSignOut
          portal="partner"
          label={dictionary.signOut}
          className={cn(
            "hidden shrink-0 whitespace-nowrap rounded px-1.5 py-1 text-[11px] font-semibold sm:inline-flex",
            dark
              ? "bg-white/10 text-red-100 hover:bg-white/15 hover:text-white"
              : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
          )}
        />
      </div>

      <MobileNavDrawer
        open={menuOpen}
        onClose={closeMenu}
        title={tourCabinet ? tourUi(locale, "Partner", "პარტნიორი", "Партнёр") : "Partner"}
        closeLabel={tourCabinet ? tourUi(locale, "Close menu", "მენიუს დახურვა", "Закрыть меню") : "Close menu"}
      >
        <nav className="flex flex-col gap-1" aria-label={t.other}>
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href, item.mode);
            const Icon = "icon" in item ? item.icon : null;
            const blocked = gate && !tourCabinet && !isExtrasItem(item.href);
            return (
              <Link
                key={item.href}
                href={itemHref(item.href)}
                aria-current={active ? "page" : undefined}
                aria-disabled={blocked || undefined}
                onClick={(event) => {
                  if (blocked) {
                    event.preventDefault();
                    return;
                  }
                  closeMenu();
                }}
                className={cn(
                  itemClass(item.href, active, { addCar: item.addCar, stacked: true }),
                  blocked && "cursor-not-allowed opacity-60",
                  bookingsUnread > 0 &&
                    item.href === `${PARTNER_BASE}/bookings` &&
                    "bg-amber-400 font-extrabold text-[#0b1f4b] ring-2 ring-amber-200 hover:bg-amber-300",
                )}
              >
                {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                {item.label}
                {bookingsUnread > 0 && item.href === `${PARTNER_BASE}/bookings` ? (
                  <span className="rounded-full bg-[#0b1f4b] px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {bookingsUnread > 99 ? "99+" : bookingsUnread}
                  </span>
                ) : null}
              </Link>
            );
          })}
          <div className="mt-3 border-t border-white/10 pt-3 sm:hidden">
            <PortalSignOut
              portal="partner"
              label={dictionary.signOut}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-white/10 px-3 text-sm font-semibold text-red-100 hover:bg-white/15"
            />
          </div>
        </nav>
      </MobileNavDrawer>
    </div>
  );
}
