"use client";

import type { RefObject } from "react";
import { PartnerPhoneChat } from "@/components/admin/partner-phone-chat";
import { PhoneMessengerIcons } from "@/components/partner/phone-messenger-icons";
import { partnerMessengerChatHref } from "@/lib/partners/messenger-chat-link";
import { CountryFlag } from "@/components/ui/country-flag";
import { locationCodesEqual, normalizeLocationCode } from "@/lib/catalog/search-places";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { LOCALES, LOCALE_LABELS } from "@/lib/i18n/config";
import type { AdminLocale } from "@/lib/i18n/admin-config";
import { uiText } from "@/lib/i18n/ui-text";
import { PARTNER_SOCIAL_PLATFORMS, type PartnerSocialPlatform } from "@/lib/partner";
import type { PartnerCompanySettings } from "@/lib/partners/company-settings";
import { SiteImage } from "@/components/ui/site-image";
import { cn } from "@/lib/utils";

type CatalogLocation = {
  id: string;
  iata: string;
  airportId?: string;
  label: string;
  countryIso2: string;
  isActive?: boolean;
};

type LocationOption = {
  id: string;
  label: string;
  countryIso2: string;
  iata: string;
};

type ChangeLookup = (field: string) => { field: string; from: string; to: string } | undefined;

export type TourPartnerFormLabels = {
  mainInfo: string;
  brandName: string;
  firstName: string;
  lastName: string;
  country: string;
  address: string;
  languages: string;
  deliveryCountries: string;
  selectCountry: string;
  selectLocation: string;
  noLocations: string;
  noCountries: string;
  addCountry: string;
  remove: string;
  was: string;
  primaryPhone: string;
  secondaryPhone: string;
  email: string;
  website: string;
  logo: string;
  upload: string;
  replace: string;
  deleteLogo: string;
  credentials: string;
  login: string;
  password: string;
};

const inputClass =
  "min-h-11 w-full min-w-0 rounded-md border border-[#c5ced8] bg-white px-2.5 py-1.5 text-base font-semibold text-[#1f2937] outline-none focus:border-slate-500 sm:min-h-0 sm:text-sm";
const inputChangedClass = "border-red-500 bg-red-50 text-red-950";

function locationMatchesId(loc: CatalogLocation, id: string) {
  if (loc.id === id) return true;
  if (locationCodesEqual(loc.iata || "", id)) return true;
  if (locationCodesEqual(loc.airportId || "", id)) return true;
  return false;
}

function formatLocationChangeValue(raw: string | undefined, catalog: CatalogLocation[]): string {
  if (!raw || raw === "—") return raw || "";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.length) return raw;
  return ids
    .map((id) => {
      const hit = catalog.find((l) => locationMatchesId(l, id));
      if (hit?.label) return hit.label;
      return id.length > 12 && id.includes("-") ? `${id.slice(0, 8)}...` : id;
    })
    .join(", ");
}

function locationsForCountry(iso2: string, catalog: CatalogLocation[]): LocationOption[] {
  const want = iso2.toUpperCase();
  const byCode = new Map<string, LocationOption>();
  for (const loc of catalog) {
    if (loc.isActive === false) continue;
    if (loc.countryIso2.toUpperCase() !== want) continue;
    const code = normalizeLocationCode(loc.iata || loc.airportId || loc.id);
    if (!code || byCode.has(code)) continue;
    byCode.set(code, {
      id: loc.id || code,
      label: loc.label || code,
      countryIso2: want,
      iata: code,
    });
  }
  return [...byCode.values()];
}

function isLocationSelected(loc: LocationOption, selected: string[], catalog: CatalogLocation[]) {
  if (selected.includes(loc.id)) return true;
  const code = normalizeLocationCode(loc.iata);
  return selected.some((id) => {
    if (locationCodesEqual(id, code)) return true;
    const known = catalog.find((l) => l.id === id);
    return known ? locationCodesEqual(known.iata || known.airportId || "", code) : false;
  });
}

function selectedLocationsForCountry(
  iso2: string,
  selectedIds: string[],
  catalog: CatalogLocation[],
): Array<{ id: string; label: string }> {
  const want = iso2.toUpperCase();
  const out: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  for (const loc of locationsForCountry(want, catalog)) {
    if (!isLocationSelected(loc, selectedIds, catalog)) continue;
    const key = normalizeLocationCode(loc.iata || loc.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: loc.id, label: loc.label });
  }
  return out;
}

function MessengerReadOnly({
  selected,
  phone,
}: {
  selected: PartnerSocialPlatform[];
  phone: string;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {PARTNER_SOCIAL_PLATFORMS.map((platform) => {
        const active = selected.includes(platform.value);
        const color =
          platform.value === "WHATSAPP"
            ? "bg-[#25D366] text-white"
            : platform.value === "VIBER"
              ? "bg-[#7360F2] text-white"
              : "bg-[#2AABEE] text-white";
        const className = cn(
          "pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-md text-[10px] font-bold",
          color,
          active ? "ring-2 ring-offset-1 ring-slate-900 opacity-100" : "pointer-events-none opacity-35",
        );
        const mark = platform.value === "WHATSAPP" ? "WA" : platform.value === "VIBER" ? "VB" : "TG";
        const href = active ? partnerMessengerChatHref(platform.value, phone) : null;
        if (!href) {
          return (
            <span key={platform.value} title={platform.label} className={className}>
              {mark}
            </span>
          );
        }
        return (
          <a
            key={platform.value}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={platform.label}
            aria-label={platform.label}
            className={className}
          >
            {mark}
          </a>
        );
      })}
    </div>
  );
}

function CompactField({
  label,
  value,
  onChange,
  changed,
  previous,
  required,
  type = "text",
  editable,
}: {
  label: string;
  value: string;
  onChange?: (next: string) => void;
  changed?: boolean;
  previous?: string;
  required?: boolean;
  type?: string;
  editable: boolean;
}) {
  return (
    <label className="block min-w-0 text-sm">
      <span className={cn("mb-0.5 block text-xs font-semibold", changed ? "text-red-700" : "text-[#3a4553]")}>
        {label}
        {required ? <span className="text-[#e11d48]"> *</span> : null}
      </span>
      {editable && onChange ? (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, changed && inputChangedClass)}
        />
      ) : (
        <p
          className={cn(
            "min-h-9 break-words rounded-md border px-2.5 py-1.5 text-sm font-semibold text-[#1f2937]",
            changed ? "border-red-500 bg-red-50" : "border-[#c5ced8] bg-white",
          )}
        >
          {value || "—"}
        </p>
      )}
      {changed && previous ? (
        <p className="mt-0.5 text-[11px] font-semibold text-red-700">
          იყო: <span className="line-through">{previous}</span>
        </p>
      ) : null}
    </label>
  );
}

export function AdminTourPartnerMainForm({
  locale,
  labels,
  editable,
  settings,
  detail,
  ch,
  mainChanged,
  logoInputRef,
  logoUploading,
  busy,
  onLogoFile,
  patchDraft,
  toggleClientLanguage,
  catalogLocations,
  countryOptions,
  addCountryIso2,
  setAddCountryIso2,
  addDeliveryCountry,
  removeDeliveryCountry,
  toggleDeliveryLocation,
  showCredentials,
  loginEmail,
  setLoginEmail,
  portalPassword,
  setPortalPassword,
}: {
  locale: AdminLocale;
  labels: TourPartnerFormLabels;
  editable: boolean;
  settings: PartnerCompanySettings;
  detail: {
    displayName: string;
    email: string;
    phone: string;
    secondaryPhone?: string | null;
    logoUrl?: string | null;
    loginEmail?: string;
    portalPassword?: string;
  };
  ch: ChangeLookup;
  mainChanged: boolean;
  logoInputRef: RefObject<HTMLInputElement | null>;
  logoUploading: boolean;
  busy: boolean;
  onLogoFile: (file: File | undefined) => void;
  patchDraft: (partial: Partial<PartnerCompanySettings>) => void;
  toggleClientLanguage: (code: string) => void;
  catalogLocations: CatalogLocation[];
  countryOptions: Array<{ iso2: string; name: string }>;
  addCountryIso2: string;
  setAddCountryIso2: (value: string) => void;
  addDeliveryCountry: (iso2: string) => void;
  removeDeliveryCountry: (iso2: string) => void;
  toggleDeliveryLocation: (locationId: string, countryIso2: string) => void;
  showCredentials: boolean;
  loginEmail: string;
  setLoginEmail: (value: string) => void;
  portalPassword: string;
  setPortalPassword: (value: string) => void;
}) {
  const countriesChanged = Boolean(ch("deliveryCountryIso2s"));
  const locationsChanged = Boolean(ch("deliveryLocationIds"));
  const sectionChanged = countriesChanged || locationsChanged;
  const countryIso2s = (settings.deliveryCountryIso2s || []).map((c) => c.toUpperCase());
  const selectedIds = settings.deliveryLocationIds || [];
  const logoSrc = settings.logoUrl || detail.logoUrl || "";

  return (
    <section
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-white shadow-sm",
        mainChanged ? "border-red-400 ring-2 ring-red-200" : "border-[#d5dde6]",
      )}
    >
      <header
        className={cn(
          "flex shrink-0 items-center justify-between border-b px-3 py-2 text-sm font-bold tracking-wide sm:px-4",
          mainChanged ? "border-red-200 bg-red-50 text-red-900" : "border-[#cfd8e3] bg-[#d9e2e8] text-[#2a3340]",
        )}
      >
        <span>{labels.mainInfo}</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain bg-[#fbfcfd] px-3 py-3 sm:gap-2.5 sm:px-4 sm:py-2.5">
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-start">
          <div
            className={cn(
              "flex w-full shrink-0 flex-wrap items-center gap-2 rounded-md border border-dashed bg-white p-2 sm:block sm:w-[6.5rem] sm:rounded-none sm:p-1.5",
              ch("logoUrl") ? "border-red-500 bg-red-50" : "border-slate-300",
            )}
          >
            <p className={cn("basis-full text-xs font-semibold sm:mb-1 sm:text-[11px]", ch("logoUrl") ? "text-red-700" : "text-[#3a4553]")}>
              {labels.logo}
            </p>
            {logoSrc ? (
              <SiteImage
                src={logoSrc}
                brandFallback={false}
                alt=""
                width={72}
                height={72}
                className="h-14 w-14 object-cover bg-slate-50 sm:h-16 sm:w-16"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center border border-dashed border-slate-200 bg-slate-50 text-[10px] text-slate-400 sm:h-16 sm:w-16">
                —
              </div>
            )}
            {editable ? (
              <div className="flex min-w-0 flex-1 flex-wrap gap-2 sm:mt-1.5 sm:flex-col sm:gap-1">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onLogoFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={logoUploading || busy}
                  className="min-h-10 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 disabled:opacity-60 sm:min-h-8 sm:px-1.5 sm:text-[10px]"
                  onClick={() => logoInputRef.current?.click()}
                >
                  {logoUploading ? "…" : settings.logoUrl ? labels.replace : labels.upload}
                </button>
                {settings.logoUrl ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="min-h-10 rounded border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-800 disabled:opacity-60 sm:min-h-8 sm:px-1.5 sm:text-[10px]"
                    onClick={() => patchDraft({ logoUrl: "" })}
                  >
                    {labels.deleteLogo}
                  </button>
                ) : null}
              </div>
            ) : null}
            {ch("logoUrl") ? (
              <p className="mt-1 text-[10px] font-semibold text-red-700">
                {uiText(locale, "Changed", "შეიცვალა", "Изменено")}
              </p>
            ) : null}
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:flex-1 sm:grid-cols-2 sm:self-center">
            <CompactField
              label={labels.firstName}
              required
              editable={editable}
              value={editable ? settings.firstName || "" : settings.firstName || "—"}
              onChange={(firstName) => patchDraft({ firstName })}
              changed={Boolean(ch("firstName"))}
              previous={ch("firstName")?.from}
            />
            <CompactField
              label={labels.lastName}
              required
              editable={editable}
              value={editable ? settings.lastName || "" : settings.lastName || "—"}
              onChange={(lastName) => patchDraft({ lastName })}
              changed={Boolean(ch("lastName"))}
              previous={ch("lastName")?.from}
            />
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3 sm:gap-2">
            <CompactField
              label={labels.brandName}
              required
              editable={editable}
              value={editable ? settings.title || "" : settings.title || detail.displayName}
              onChange={(title) => patchDraft({ title })}
              changed={Boolean(ch("title"))}
              previous={ch("title")?.from}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-2">
              <CompactField
                label={labels.email}
                required
                type="email"
                editable={editable}
                value={editable ? settings.email || "" : settings.email || detail.email}
                onChange={(email) => patchDraft({ email })}
                changed={Boolean(ch("email"))}
                previous={ch("email")?.from}
              />
              <CompactField
                label={labels.country}
                required
                editable={editable}
                value={editable ? settings.country || "" : settings.country || "—"}
                onChange={(country) => patchDraft({ country })}
                changed={Boolean(ch("country"))}
                previous={ch("country")?.from}
              />
            </div>
            <CompactField
              label={labels.address}
              required
              editable={editable}
              value={editable ? settings.address || "" : settings.address || "—"}
              onChange={(address) => patchDraft({ address })}
              changed={Boolean(ch("address"))}
              previous={ch("address")?.from}
            />
            <div>
              <p
                className={cn(
                  "mb-0.5 text-xs font-semibold",
                  ch("clientLanguages") ? "text-red-700" : "text-[#3a4553]",
                )}
              >
                {labels.languages} <span className="text-[#e11d48]">*</span>
              </p>
              <div
                className={cn(
                  "flex flex-wrap gap-1 rounded-md p-0.5",
                  ch("clientLanguages") && "border border-red-400 bg-red-50",
                )}
              >
                {editable
                  ? LOCALES.map((code) => {
                      const on = (settings.clientLanguages || []).includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => toggleClientLanguage(code)}
                          className={cn(
                            "min-h-10 rounded-md border px-2.5 py-1 text-xs font-semibold sm:min-h-8 sm:px-2 sm:text-[11px]",
                            on
                              ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                          )}
                        >
                          {LOCALE_LABELS[code]}
                        </button>
                      );
                    })
                  : (settings.clientLanguages || []).length
                    ? (settings.clientLanguages || []).map((code) => (
                        <span
                          key={code}
                          className="rounded-md border border-emerald-600 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900"
                        >
                          {LOCALE_LABELS[code as keyof typeof LOCALE_LABELS] || code}
                        </span>
                      ))
                    : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
              </div>
              {ch("clientLanguages") ? (
                <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                  იყო: <span className="line-through">{ch("clientLanguages")?.from}</span>
                </p>
              ) : null}
            </div>
            {showCredentials ? (
              <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-white p-2 sm:grid-cols-2">
                <p className="text-xs font-semibold text-[#3a4553] sm:col-span-2">{labels.credentials}</p>
                {editable ? (
                  <>
                    <CompactField
                      label={labels.login}
                      type="email"
                      editable
                      value={loginEmail}
                      onChange={setLoginEmail}
                    />
                    <CompactField
                      label={labels.password}
                      editable
                      value={portalPassword}
                      onChange={setPortalPassword}
                    />
                  </>
                ) : (
                  <>
                    <CompactField label={labels.login} editable={false} value={detail.loginEmail || "—"} />
                    <CompactField label={labels.password} editable={false} value={detail.portalPassword || "—"} />
                  </>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col gap-3 sm:gap-2">
            <div>
              <p
                className={cn(
                  "mb-0.5 text-xs font-semibold",
                  sectionChanged ? "text-red-700" : "text-[#3a4553]",
                )}
              >
                {labels.deliveryCountries} <span className="text-[#e11d48]">*</span>
              </p>
              <div className={cn("rounded-md", sectionChanged && "border border-red-400 bg-red-50 p-1.5")}>
                {editable ? (
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <select
                      className={cn(inputClass, "min-w-0 flex-1 basis-40 sm:basis-0")}
                      value={addCountryIso2}
                      onChange={(e) => setAddCountryIso2(e.target.value)}
                    >
                      <option value="">{labels.selectCountry}</option>
                      {countryOptions
                        .filter((c) => !countryIso2s.includes(c.iso2))
                        .map((c) => (
                          <option key={c.iso2} value={c.iso2}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addCountryIso2}
                      onClick={() => addDeliveryCountry(addCountryIso2)}
                      className="min-h-11 shrink-0 rounded-md bg-[#28a745] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-45 sm:min-h-9"
                    >
                      {labels.addCountry}
                    </button>
                  </div>
                ) : null}
                {countryIso2s.length === 0 ? (
                  <p className="text-sm text-slate-400">{labels.noCountries}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {countryIso2s.map((iso2) => {
                      const editableLocs = locationsForCountry(iso2, catalogLocations);
                      const readLocs = selectedLocationsForCountry(iso2, selectedIds, catalogLocations);
                      return (
                        <li
                          key={iso2}
                          className={cn(
                            "rounded-md border bg-white px-2 py-1.5",
                            sectionChanged ? "border-red-300" : "border-slate-200",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-800">
                              <CountryFlag iso2={iso2} />
                              <span className="truncate">{worldCountryName(iso2)}</span>
                              <span className="text-xs font-medium text-slate-400">({iso2})</span>
                            </div>
                            {editable ? (
                              <button
                                type="button"
                                className="min-h-10 shrink-0 px-1 text-xs font-semibold text-red-700 sm:min-h-8 sm:px-0"
                                onClick={() => removeDeliveryCountry(iso2)}
                              >
                                {labels.remove}
                              </button>
                            ) : null}
                          </div>
                          {editable ? (
                            <div className="mt-1 space-y-1">
                              <select
                                className={cn(inputClass, "sm:text-xs")}
                                disabled={editableLocs.length === 0}
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) toggleDeliveryLocation(e.target.value, iso2);
                                  e.target.value = "";
                                }}
                              >
                                <option value="">
                                  {editableLocs.length ? labels.selectLocation : labels.noLocations}
                                </option>
                                {editableLocs
                                  .filter((loc) => !isLocationSelected(loc, selectedIds, catalogLocations))
                                  .map((loc) => (
                                    <option key={loc.id} value={loc.id}>
                                      {loc.label}
                                    </option>
                                  ))}
                              </select>
                              <ul className="flex flex-wrap gap-1">
                                {editableLocs
                                  .filter((loc) => isLocationSelected(loc, selectedIds, catalogLocations))
                                  .map((loc) => (
                                    <li
                                      key={loc.id}
                                      className={cn(
                                        "inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[11px]",
                                        locationsChanged
                                          ? "border-red-200 bg-red-50/80"
                                          : "border-slate-100 bg-slate-50",
                                      )}
                                    >
                                      <span className="truncate font-semibold text-slate-800">{loc.label}</span>
                                      <button
                                        type="button"
                                        className="min-h-9 shrink-0 px-1 font-semibold text-red-700 sm:min-h-0 sm:px-0"
                                        onClick={() => toggleDeliveryLocation(loc.id, iso2)}
                                      >
                                        {labels.remove}
                                      </button>
                                    </li>
                                  ))}
                              </ul>
                            </div>
                          ) : (
                            <ul className="mt-1 flex flex-wrap gap-1">
                              {readLocs.length === 0 ? (
                                <li className="text-xs text-slate-400">{labels.noLocations}</li>
                              ) : (
                                readLocs.map((loc) => (
                                  <li
                                    key={loc.id}
                                    className={cn(
                                      "rounded border px-1.5 py-0.5 text-[11px] font-semibold text-slate-800",
                                      locationsChanged
                                        ? "border-red-200 bg-red-50/80"
                                        : "border-slate-100 bg-slate-50",
                                    )}
                                  >
                                    {loc.label}
                                  </li>
                                ))
                              )}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {countriesChanged && ch("deliveryCountryIso2s")?.from ? (
                <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                  {labels.was}: <span className="line-through">{ch("deliveryCountryIso2s")?.from}</span>
                </p>
              ) : null}
              {locationsChanged && ch("deliveryLocationIds")?.from ? (
                <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                  {labels.was}:{" "}
                  <span className="line-through">
                    {formatLocationChangeValue(ch("deliveryLocationIds")?.from, catalogLocations)}
                  </span>
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:gap-2">
              <PhoneBlock
                label={labels.primaryPhone}
                changed={Boolean(ch("primaryPhone") || ch("primaryMessengers"))}
                previous={ch("primaryPhone")?.from}
                locale={locale}
                editable={editable}
                phone={settings.primaryPhone || detail.phone || ""}
                messengers={(settings.primaryMessengers || []) as PartnerSocialPlatform[]}
                onPhone={(primaryPhone) => patchDraft({ primaryPhone })}
                onMessengers={(primaryMessengers) => patchDraft({ primaryMessengers })}
              />
              <PhoneBlock
                label={labels.secondaryPhone}
                changed={Boolean(ch("secondaryPhone") || ch("secondaryMessengers"))}
                previous={ch("secondaryPhone")?.from}
                locale={locale}
                editable={editable}
                phone={settings.secondaryPhone || detail.secondaryPhone || ""}
                messengers={(settings.secondaryMessengers || []) as PartnerSocialPlatform[]}
                onPhone={(secondaryPhone) => patchDraft({ secondaryPhone })}
                onMessengers={(secondaryMessengers) => patchDraft({ secondaryMessengers })}
              />
            </div>
            <CompactField
              label={labels.website}
              editable={editable}
              value={editable ? settings.website || "" : settings.website || "—"}
              onChange={(website) => patchDraft({ website })}
              changed={Boolean(ch("website"))}
              previous={ch("website")?.from}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function PhoneBlock({
  label,
  changed,
  previous,
  locale,
  editable,
  phone,
  messengers,
  onPhone,
  onMessengers,
}: {
  label: string;
  changed: boolean;
  previous?: string;
  locale: AdminLocale;
  editable: boolean;
  phone: string;
  messengers: PartnerSocialPlatform[];
  onPhone: (value: string) => void;
  onMessengers: (value: PartnerSocialPlatform[]) => void;
}) {
  return (
    <div>
      <p className={cn("mb-0.5 text-xs font-semibold", changed ? "text-red-700" : "text-[#3a4553]")}>
        {label} <span className="text-[#e11d48]">*</span>
      </p>
      <div
        className={cn(
          "flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1",
          changed ? "border-red-500 bg-red-50" : "border-[#c5ced8] bg-white",
        )}
      >
        <PartnerPhoneChat
          className="min-w-0 flex-1 basis-52 text-base sm:basis-0 sm:text-sm"
          locale={locale}
          phone={phone}
          messengers={messengers}
          edit={
            editable
              ? {
                  label: uiText(locale, "Edit", "შეცვლა", "Изменить"),
                  onChange: onPhone,
                }
              : undefined
          }
        />
        {editable ? (
          <PhoneMessengerIcons
            selected={messengers}
            labels={{ WHATSAPP: "WhatsApp", TELEGRAM: "Telegram", VIBER: "Viber" }}
            onChange={onMessengers}
          />
        ) : (
          <MessengerReadOnly phone={phone} selected={messengers} />
        )}
      </div>
      {previous ? (
        <p className="mt-0.5 text-[11px] font-semibold text-red-700">
          იყო: <span className="line-through">{previous}</span>
        </p>
      ) : null}
    </div>
  );
}
