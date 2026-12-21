"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Menu, X } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CurrencySelect, LanguageSelect, headerChipClass, headerGlassChipClass } from "@/components/layout/header-selects";
import { getBusinessPartnershipCopy } from "@/lib/i18n/business-partnership-copy";
import { BUSINESS_PARTNER_LOGIN } from "@/lib/routes";
import { subscribeOpenManageBooking } from "@/components/layout/open-manage-booking";
import { loadManageBookingModal, ManageBookingModal } from "@/components/layout/lazy-modals";
import { preloadProps, usePreloadWhenIdle } from "@/lib/client/preload";

/** Home hero header: plain white text links, no box (Bugarent style). */
const overlayLinkClass =
  "inline-flex h-11 shrink-0 items-center whitespace-nowrap px-2 text-sm font-bold leading-none text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.45)] transition-opacity hover:opacity-80 sm:text-[15px]";
const mobileChipClass = "max-sm:h-9 max-sm:min-h-9 max-sm:gap-1 max-sm:px-2.5 max-sm:text-xs";

const HOME_TOP_KEY = "rac-home-top";

function pinPageTop() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function rememberHomeTop() {
  try {
    sessionStorage.setItem(HOME_TOP_KEY, "1");
  } catch {
    /* private mode */
  }
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
}

export function Header({ overlay = false }: { overlay?: boolean }) {
  const navLinkClass = overlay ? overlayLinkClass : `${headerChipClass} whitespace-nowrap`;
  const helpButtonClass = navLinkClass;
  const loginButtonClass = overlay ? headerGlassChipClass : `${headerChipClass} sm:px-6`;
  const pathname = usePathname() || "/";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { locale, setLocale, currency, setCurrency, dictionary } = usePreferences();
  const [open, setOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingMounted, setBookingMounted] = useState(false);
  const [lookupRef, setLookupRef] = useState("");
  const [lookupEmail, setLookupEmail] = useState("");
  const isPartnershipPage =
    pathname === "/partnership" ||
    pathname.startsWith("/partnership/") ||
    pathname === "/business-partnership" ||
    pathname.startsWith("/business-partnership/");
  const isBusinessPortalPage =
    pathname === "/business-portal" || pathname.startsWith("/business-portal/");
  /** Hide Help / My booking on partnership & partner cabinet (customer tools only). */
  const hideCustomerNav = isPartnershipPage || isBusinessPortalPage;
  const bpCopy = isPartnershipPage ? getBusinessPartnershipCopy(locale) : null;
  usePreloadWhenIdle(loadManageBookingModal);

  useLayoutEffect(() => {
    let pending = false;
    try {
      pending = sessionStorage.getItem(HOME_TOP_KEY) === "1";
    } catch {
      return;
    }
    if (!pending) return;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    pinPageTop();
    const frame = requestAnimationFrame(() => {
      pinPageTop();
      try {
        sessionStorage.removeItem(HOME_TOP_KEY);
      } catch {
        /* private mode */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    return subscribeOpenManageBooking(() => {
      setOpen(false);
      setLookupRef("");
      setLookupEmail("");
      setBookingMounted(true);
      setBookingOpen(true);
    });
  }, []);

  // `?booked=1&ref=…&email=…` after checkout opens "My booking" once, then the URL is cleaned.
  const bookedFlag = searchParams.get("booked");
  const bookedRef = (searchParams.get("ref") || "").trim();
  const bookedEmail = (searchParams.get("email") || "").trim();
  const bookedKey =
    bookedFlag === "1" || bookedFlag === "true" ? `${bookedRef}|${bookedEmail}` : "";
  const [handledBookedKey, setHandledBookedKey] = useState("");
  if (bookedKey !== handledBookedKey) {
    setHandledBookedKey(bookedKey);
    if (bookedKey) {
      setLookupRef(bookedRef);
      setLookupEmail(bookedEmail);
      setBookingMounted(true);
      setBookingOpen(true);
    }
  }

  useEffect(() => {
    if (!bookedKey) return;
    router.replace(pathname || "/", { scroll: false });
  }, [bookedKey, pathname, router]);

  const myBookingButton = (
    <button
      type="button"
      className={navLinkClass}
      {...preloadProps(loadManageBookingModal)}
      onClick={() => {
        setOpen(false);
        setLookupRef("");
        setLookupEmail("");
        setBookingMounted(true);
        setBookingOpen(true);
      }}
    >
      {dictionary.nav.myBooking}
    </button>
  );

  const locationsButton = (
    <Link href="/locations" className={helpButtonClass} onClick={() => setOpen(false)}>
      {dictionary.nav.locations}
    </Link>
  );

  const helpButton = (
    <Link href="/help" className={helpButtonClass} onClick={() => setOpen(false)}>
      {dictionary.nav.help}
    </Link>
  );

  const authButton = session?.user ? (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        void signOut({ callbackUrl: "/" });
      }}
      className={loginButtonClass}
    >
      {dictionary.nav.logout}
    </button>
  ) : null;

  return (
    <>
      <header
        className={
          overlay
            ? "fixed inset-x-0 top-0 z-[100] border-b border-transparent bg-transparent"
            : "sticky top-0 z-[100] border-b border-slate-200 bg-white"
        }
      >
        <div className="mx-auto flex max-w-[1240px] flex-nowrap items-center gap-1.5 px-3 py-1 sm:h-[76px] sm:gap-4 sm:px-4 sm:py-0 lg:h-[84px] lg:gap-5 lg:px-6">
          <Link
            href="/"
            className={
              overlay
                ? "inline-flex h-9 min-h-9 min-w-0 flex-1 items-center justify-start sm:h-14 sm:w-auto sm:flex-none"
                : `${headerChipClass} h-9 min-h-9 min-w-0 flex-1 justify-start gap-1.5 px-2 sm:h-14 sm:min-h-14 sm:w-auto sm:flex-none sm:gap-3.5 sm:px-6 lg:h-[60px] lg:min-h-[60px] lg:px-7`
            }
            onClick={(e) => {
              setOpen(false);
              rememberHomeTop();
              pinPageTop();
              const onHome = window.location.pathname === "/";
              if (onHome && !window.location.search && !window.location.hash) {
                e.preventDefault();
                window.location.reload();
                return;
              }
              // Keep normal Link navigation (history push) so browser Back returns step-by-step.
            }}
            aria-label="Rent Airport Cars — home"
          >
            <BrandLogo size="lg" light={overlay} className="max-sm:[&_img]:h-8 max-sm:[&_img]:w-8 max-sm:[&_span]:text-[12px]" />
          </Link>

          <div className="ms-auto flex h-8 w-auto min-w-0 items-center justify-end gap-1 sm:h-11 sm:gap-3 lg:gap-4">
            {!hideCustomerNav ? (
              <div className="hidden min-w-0 items-center gap-2 md:flex lg:gap-3">
                <span className="inline-flex items-center gap-2 lg:gap-3">
                  {helpButton}
                  {locationsButton}
                </span>
                <nav className="hidden h-11 items-center lg:flex">{myBookingButton}</nav>
              </div>
            ) : null}
            <div
              className={
                overlay
                  ? "ms-1 flex items-center gap-1.5 sm:ms-2 sm:gap-2 lg:ms-3"
                  : "ms-1 flex items-center gap-1.5 border-s border-slate-200 ps-2.5 sm:ms-2 sm:gap-2 sm:ps-3.5 lg:ms-3 lg:ps-4"
              }
            >
              {!isPartnershipPage ? (
                <CurrencySelect currency={currency} onChange={setCurrency} buttonClassName={mobileChipClass} overlay={overlay} />
              ) : null}
              <LanguageSelect locale={locale} onChange={setLocale} buttonClassName={mobileChipClass} overlay={overlay} />
            </div>
            {isPartnershipPage ? (
              <Link
                href={BUSINESS_PARTNER_LOGIN}
                className={loginButtonClass}
                onClick={() => setOpen(false)}
              >
                {bpCopy?.systemLogin ?? dictionary.nav.login}
              </Link>
            ) : null}
            {authButton}
            {!hideCustomerNav ? (
              <span className="hidden md:inline-flex lg:hidden">
                <button
                  type="button"
                  className={`${overlay ? headerGlassChipClass : headerChipClass} h-11 w-11 justify-center px-0`}
                  aria-label={open ? dictionary.common.closeMenu : dictionary.common.openMenu}
                  onClick={() => setOpen((v) => !v)}
                >
                  {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </span>
            ) : null}
          </div>
        </div>

        {open && !hideCustomerNav ? (
          <nav
            className={
              overlay
                ? "hidden flex-col gap-2 border-t border-white/25 bg-slate-950/55 px-4 py-3 backdrop-blur-sm md:flex lg:hidden"
                : "hidden flex-col gap-2 border-t border-slate-100 bg-white px-4 py-3 md:flex lg:hidden"
            }
          >
            {helpButton}
            {locationsButton}
            {myBookingButton}
          </nav>
        ) : null}
      </header>

      {bookingMounted ? (
        <ManageBookingModal
          open={bookingOpen}
          onClose={() => {
            setBookingOpen(false);
            setLookupRef("");
            setLookupEmail("");
          }}
          onNeedHelp={() => {
            setBookingOpen(false);
            router.push("/help");
          }}
          initialBookingNumber={lookupRef}
          initialEmail={lookupEmail}
        />
      ) : null}
    </>
  );
}
