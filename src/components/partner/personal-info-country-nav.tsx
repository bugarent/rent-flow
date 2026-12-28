"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy } from "lucide-react";
import {
  PartnerCountryCabinetForm,
  type CountryCabinetPrefill,
} from "@/components/partner/partner-country-cabinet-form";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { PartnerTourOfferToggle } from "@/components/partner/partner-tour-offer-toggle";
import { tourUi } from "@/lib/tours/tour-ui";
import { cn } from "@/lib/utils";

type CabinetRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  countryIso2: string;
};

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      clone: "მომხმარებლის კლონირება",
      cloneShort: "კლონირება",
    };
  }
  if (locale === "ru") {
    return {
      clone: "Клонирование кабинета",
      cloneShort: "Клон",
    };
  }
  return {
    clone: "Clone cabinet",
    cloneShort: "Clone",
  };
}

/** Green-bar clone CTA only — country switcher lives on the dark portal top bar. */
export function PersonalInfoCountryNav({
  prefill,
  className,
  tourCabinet = false,
}: {
  prefill?: CountryCabinetPrefill;
  /** @deprecated Home ISO is resolved by the top-bar switcher API. */
  homeCountryIso2?: string;
  className?: string;
  tourCabinet?: boolean;
}) {
  const { locale } = usePartnerLocale();
  const t = useMemo(() => {
    if (!tourCabinet) return copyFor(locale);
    return {
      clone: tourUi(locale, "Clone cabinet", "მომხმარებლის კლონირება", "Клонирование кабинета"),
      cloneShort: tourUi(locale, "Clone", "კლონირება", "Клон"),
    };
  }, [locale, tourCabinet]);
  const [rows, setRows] = useState<CabinetRow[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  const reload = useCallback(() => {
    fetch("/api/partners/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        setRows(Array.isArray(data.applications) ? data.applications : []);
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const pending = rows.filter((row) => row.status === "PENDING");
  const approved = rows.filter((row) => row.status === "APPROVED");
  const blockedCountries = [
    ...approved.map((row) => row.countryIso2),
    ...pending.map((row) => row.countryIso2),
  ];

  const tabClass =
    "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-xs whitespace-nowrap sm:min-h-9 sm:text-[length:inherit]";

  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-1", className)}>
        {!tourCabinet ? <PartnerTourOfferToggle /> : null}
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className={cn(
            tabClass,
            "font-extrabold shadow-sm",
            pending.length
              ? "bg-[#eab308] text-[#713f12] hover:bg-[#ca8a04]"
              : "text-white ring-1 ring-white/50 hover:brightness-110",
          )}
          style={
            pending.length
              ? undefined
              : { backgroundImage: "linear-gradient(90deg, #7c3aed 0%, #db2777 55%, #f97316 100%)" }
          }
          title={t.clone}
          aria-busy={pending.length > 0}
        >
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="hidden sm:inline">{t.clone}</span>
          <span className="sm:hidden">{t.cloneShort}</span>
          {pending.length ? (
            <span
              className={cn(
                "rounded-full px-1.5 text-[10px] font-extrabold",
                "bg-[#713f12]/15 text-[#713f12]",
              )}
            >
              {pending.length}
            </span>
          ) : null}
        </button>
      </div>

      <PartnerCountryCabinetForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmitted={reload}
        prefill={{ ...prefill, blockedCountries }}
        tourCabinet={tourCabinet}
      />
    </>
  );
}
