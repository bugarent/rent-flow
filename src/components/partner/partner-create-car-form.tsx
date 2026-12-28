"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Trash2, UploadCloud } from "lucide-react";
import {
  CREATE_AUTO_BACKDROP_URL,
  TOUR_MAX_PUBLIC_PHOTOS,
  photoLimitsForListing,
} from "@/lib/brand";
import { isStudioCoverUrl } from "@/lib/cars/studio-cover-url";
import { PARTNER_BASE } from "@/lib/routes";
import { finishAndGo, navigateBack } from "@/lib/navigation/history-back";
import { requestAdminUnreadRefresh } from "@/lib/admin/admin-unread-events";
import {
  moderationListingsHrefAfterDecision,
  rememberClearedListing,
} from "@/lib/admin/moderation-cleared-listings";
import type { ExtraServicePricing } from "@/lib/extras/pricing";
import { isMandatoryFreeExtra } from "@/lib/extras/pricing";
import { partnerStatusLocked } from "@/lib/extras/partner-service-choice";
import { isListingInsuranceService, resolveCheckoutSlot } from "@/lib/extras/checkout-slot";
import type { DeliveryLocationView } from "@/lib/delivery/pricing";
import {
  buildExtraSelections,
  cabinetRowsToPrefs,
  indexExtraPrefs,
  selectionsForCar,
  type CarFormExtraPref,
  type PartnerExtraSelection,
} from "@/components/partner/partner-extras-fields";
import {
  buildPlaceRowsForLocations,
  pickupPlacesToDeliveryPayload,
  type PickupPlaceRow,
} from "@/components/partner/listing-pickup-places";
import { isSyntheticDeliveryId } from "@/lib/delivery/pricing";
import { parseCarDetails } from "@/lib/cars/car-details";
import { diffCarAgainstPublished, fieldChangesMapFromRecord } from "@/lib/cars/car-published-diff";
import type { PublishedCarSnapshot } from "@/lib/server/car-published-store";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { RacInlineLoader } from "@/components/layout/route-loading-spinner";
import { knownText } from "@/lib/i18n/known-record-text";
import { localizedExtraCopy } from "@/lib/extras/localized-copy";
import { usePartnerMoneyOptional } from "@/components/providers/partner-money-context";
import { cn, formatMoney } from "@/lib/utils";
import {
  compressImageForUpload,
  prepareListingPhoto,
  DOCUMENT_MAX_EDGE,
  DOCUMENT_TARGET_BYTES,
} from "@/lib/files/compress-image";
import { uiText } from "@/lib/i18n/ui-text";
import { CAR_COLORS, carColorLabel } from "@/lib/catalog/car-colors";
import { CAR_MAKES_MODELS } from "@/lib/catalog/car-models";
import {
  isValidRegistrationNumber,
  normalizeRegistrationNumber,
  sanitizeRegistrationInput,
} from "@/lib/cars/registration-number";
import {
  DEFAULT_PARTNER_PRICING_CURRENCY,
  DEFAULT_PARTNER_TARIFFS,
  isPartnerPricingCurrency,
  type TariffInterval,
  normalizeTariffIntervals,
  parseMinRentalDays,
  tariffPlusFromDays,
} from "@/lib/partners/company-settings";
import {
  partnerAmountToEur,
  partnerCurrencySymbol,
  eurToPartnerAmount,
  rebasePartnerAmount,
  displayStickyMoney,
  readStickyPin,
  markTypedPartnerAmount,
  partnerAmountOrigin,
  saveEnteredPartnerAmount,
  typedAmountToEur,
  formatPartnerAmount,
  type PartnerDisplayCurrency,
  type StickyMoneyPin,
} from "@/lib/partners/pricing-currency";
import { clientEnteredMoney } from "@/lib/partners/entered-money";
import { DEFAULT_FX_RATES, type FxRates } from "@/lib/fx";
import type { PartnerCreateCarCopy } from "@/lib/i18n/partner-ui";
import { TOUR_SUMMARY_MAX, clampTourText, readTourCount, readTourStory } from "@/lib/tours/tour-story";
import {
  TourGroupPriceSection,
  tourCountsAreValid,
  tourPersonPriceDraft,
} from "@/components/partner/tour-group-price-section";
import { TourItinerarySection } from "@/components/partner/tour-itinerary-section";
import {
  TOUR_TITLE_MAX,
  TourMainInfoSection,
  clampTourTitle,
} from "@/components/partner/tour-main-info-section";
import {
  PartnerCarPhotoGallery,
  filledPhotoCount,
  photosForSave,
} from "@/components/partner/partner-car-photo-gallery";
import { PartnerImageLightbox } from "@/components/partner/partner-image-lightbox";
import { CarIcalImport } from "@/components/partner/integration/car-ical-import";
import { integrationCopy } from "@/components/partner/integration/integration-copy";

function partnerMoney(
  amount: string | number | null | undefined,
  currency: PartnerDisplayCurrency,
  rates: FxRates,
): string {
  if (amount == null || amount === "") return "";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  return eurToPartnerAmount(n, currency, rates);
}

/** Keep an in-progress amount when the header currency changes. Blank stays blank. */
function rebaseMoneyField(
  amount: string,
  from: PartnerDisplayCurrency,
  to: PartnerDisplayCurrency,
  rates: FxRates,
): string {
  const trimmed = String(amount ?? "").trim();
  if (trimmed === "" || trimmed === "." || trimmed === "-") return amount;
  if (from === to) return amount;
  return rebasePartnerAmount(trimmed, from, to, rates);
}

function formatExtrasChange(raw: string, locale: string): string {
  return raw
    .split("; ")
    .filter(Boolean)
    .map((part) => {
      const bits = part.split("\t");
      if (bits.length < 3) return part;
      const [name, from, to] = bits;
      const word = (mode: string) =>
        knownText(locale, mode === "forbidden" ? "Forbidden" : mode === "off" ? "Off" : "Enabled");
      return `${name}: ${word(from)} → ${word(to)}`;
    })
    .join("; ");
}

function readPartnerPin(raw: Parameters<typeof readStickyPin>[0]): StickyMoneyPin {
  const pin = readStickyPin(raw);
  if (raw.enteredAmount != null && String(raw.enteredAmount).trim() !== "") return pin;
  const remembered = pin.priceEur !== "" ? clientEnteredMoney(Number(pin.priceEur)) : null;
  return remembered
    ? { ...pin, amount: formatPartnerAmount(remembered.amount), currency: remembered.currency }
    : pin;
}

function depositFromSaved(
  details: { deposit?: unknown; depositEnteredAmount?: unknown; depositEnteredCurrency?: unknown } | null,
  currency: PartnerDisplayCurrency,
  fx: FxRates,
): { text: string; pin: StickyMoneyPin } {
  const pin = readPartnerPin({
    enteredAmount: details?.depositEnteredAmount,
    enteredCurrency: details?.depositEnteredCurrency,
    priceEur: details?.deposit,
  });
  return { text: displayStickyMoney(pin, currency, fx) || "0", pin };
}

function tiersFromSaved(
  tiers: Array<{ priceEur?: unknown; enteredAmount?: unknown; enteredCurrency?: unknown }>,
  currency: PartnerDisplayCurrency,
  fx: FxRates,
): { prices: string[]; pins: StickyMoneyPin[] } {
  const pins = tiers.map((tier) => readPartnerPin(tier));
  return { prices: pins.map((pin) => displayStickyMoney(pin, currency, fx)), pins };
}

/** Fleet/car form order (original). Tour uses a shorter photo-first set. */
const SECTION_IDS = [
  "main-info",
  "pricing",
  "mileage",
  "deposit",
  "extras",
  "specs",
  "music",
  "photo",
  "certificate",
] as const;

type CreateCarSectionId = (typeof SECTION_IDS)[number];

const SECTION_COPY_KEY: Record<CreateCarSectionId, keyof PartnerCreateCarCopy["sections"]> = {
  "main-info": "mainInfo",
  pricing: "pricing",
  mileage: "mileage",
  deposit: "deposit",
  extras: "extras",
  specs: "specs",
  music: "music",
  photo: "photo",
  certificate: "certificate",
};

const MUSIC_OPTIONS = [
  "Audio-CD",
  "AUX",
  "Bluetooth",
  "Carplay / Android Auto",
  "MP3",
  "Radio",
  "USB",
  "Video-DVD",
] as const;

const YEARS = Array.from({ length: 30 }, (_, i) => new Date().getFullYear() + 1 - i);

type PartnerCarCategoryOption = { id: string; slug: string; name: string };

type DeliveryAdjustment = {
  label: string;
  requested: number;
  saved: number;
  max: number;
};

function SectionCard({
  id,
  title,
  children,
  invalid,
  changed,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  invalid?: boolean;
  changed?: boolean;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-28 overflow-visible rounded-md border bg-white shadow-[0_1px_2px_rgba(26,0,64,0.04)]",
        changed || invalid ? "border-red-500 ring-2 ring-red-200" : "border-[#d5dde6]",
      )}
    >
      <header
        className={cn(
          "rounded-t-md border-b px-3 py-1.5 text-[12px] font-bold tracking-wide sm:px-4",
          changed
            ? "border-red-200 bg-red-100 text-red-900"
            : "border-[#cfd8e3] bg-[#d9e2e8] text-[#2a3340]",
        )}
      >
        {title}
        {changed ? " · შეიცვალა" : ""}
      </header>
      <div className={cn("px-3 py-2.5 sm:px-4 sm:py-3", changed ? "bg-red-50/50" : "bg-[#fbfcfd]")}>
        {children}
      </div>
    </section>
  );
}

const HEADER_BORDER = "#8fbf9a";
const HEADER_TEXT = "#143322";
const HEADER_BAND = "rgba(168, 210, 178, 0.94)";
const HEADER_BAND_ALERT = "rgba(254, 202, 202, 0.97)";
const HEADER_BORDER_ALERT = "#b91c1c";
const HEADER_TEXT_ALERT = "#7f1d1d";
const ACCENT_GREEN = "#28a745";

const CONTENT_MAX = "lg:max-w-[calc(100%-7cm)]";

const inputClass =
  "w-full min-h-11 rounded-md border border-[#c5ced8] bg-white px-2.5 py-2 text-base text-[#1f2937] outline-none transition placeholder:text-[#9aa3af] focus:border-[#5b4a8a] focus:ring-1 focus:ring-[#5b4a8a]/20 sm:min-h-10 sm:py-1.5 sm:text-sm";

function Field({
  label,
  required,
  children,
  hint,
  invalid,
  changed,
  previous,
  className,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  hint?: string;
  invalid?: boolean;
  changed?: boolean;
  previous?: string;
  className?: string;
}) {
  return (
    <label className={cn("block text-xs", changed && "rounded-md border-2 border-red-500 bg-red-50 p-1.5", className)}>
      <span
        className={cn(
          "mb-0.5 block text-[11px] font-semibold leading-tight",
          changed || invalid ? "text-red-700" : "text-[#3a4553]",
        )}
      >
        {label}
        {required ? <span className="text-[#e11d48]"> *</span> : null}
        {changed ? <span className="ms-1 font-bold">· შეიცვალა</span> : null}
      </span>
      <div
        className={
          invalid || changed
            ? "[&_input]:border-red-500 [&_input]:ring-1 [&_input]:ring-red-200 [&_select]:border-red-500"
            : undefined
        }
      >
        {children}
      </div>
      {changed && previous ? (
        <span className="mt-0.5 block text-[10px] font-semibold text-red-700">
          იყო: <span className="line-through">{previous}</span>
        </span>
      ) : null}
      {hint ? <span className="mt-0.5 block text-[10px] leading-snug text-[#6b7785]">{hint}</span> : null}
    </label>
  );
}

export type AdminListingReviewConfig = {
  backHref: string;
  backLabel: string;
};

function MoneyInput({
  value,
  onChange,
  symbol,
  invalid,
  placeholder = "0",
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  symbol: string;
  invalid?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <input
        className={cn(
          inputClass,
          "pe-8",
          invalid && "border-red-500 ring-2 ring-red-200 focus:border-red-500 focus:ring-red-200",
        )}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode="decimal"
        disabled={disabled}
      />
      <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
        {symbol}
      </span>
    </div>
  );
}

const PASSPORT_ACCEPT =
  "image/*,.heic,.heif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.avif,.jfif,application/pdf,.pdf";

function isPdfUrl(url: string) {
  return /\.pdf($|\?)/i.test(url);
}

function DocThumb({ url, onOpen }: { url: string; onOpen: () => void }) {
  if (isPdfUrl(url)) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="mx-auto flex h-28 w-full items-center justify-center rounded bg-white text-sm font-extrabold text-slate-700"
      >
        PDF
      </a>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="mx-auto h-28 cursor-zoom-in rounded object-contain" onClick={onOpen} />
  );
}

function formatUploadError(err: unknown, locale: string, fallback: string): string {
  const raw = err instanceof Error ? err.message : "";
  if (
    !raw ||
    raw === "Upload failed" ||
    /failed to fetch|load failed|networkerror|network request failed|timeout/i.test(raw)
  ) {
    return fallback;
  }
  if (/too large/i.test(raw)) {
    return uiText(locale, "The file is too large.", "ფაილი ზედმეტად დიდია.", "Файл слишком большой.");
  }
  if (/png, jpg|heic or pdf|only/i.test(raw)) {
    return uiText(
      locale,
      "This file could not be read. Take a photo or choose a JPG, PNG or PDF.",
      "ფაილი ვერ წაიკითხა. გადაუღეთ ფოტო ან აირჩიეთ JPG, PNG ან PDF.",
      "Файл не читается. Сделайте фото или выберите JPG, PNG или PDF.",
    );
  }
  return raw;
}

async function postUpload(file: File, document: boolean): Promise<{ url: string; styled: boolean }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", document ? "document" : "listing");
  const res = await fetch("/api/partners/uploads", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Upload failed");
  if (!data.url) throw new Error("Upload failed");
  return { url: String(data.url), styled: Boolean(data.styled) };
}

async function uploadFile(file: File, options?: { original?: boolean; document?: boolean }): Promise<{ url: string; styled: boolean }> {
  const document = Boolean(options?.document);
  // Keep a modest original when it already fits. Anything larger is shrunk first,
  // otherwise the host drops the request and the browser only shows "Failed to fetch".
  const payload = document
    ? await compressImageForUpload(file, {
        maxEdge: DOCUMENT_MAX_EDGE,
        targetBytes: DOCUMENT_TARGET_BYTES,
        preferSharpness: true,
      })
    : options?.original
      ? await prepareListingPhoto(file)
      : await compressImageForUpload(file);
  try {
    return await postUpload(payload, document);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/unauthorized|forbidden|admin access/i.test(message)) throw err;
    // Documents: slightly tighter WebP still keeps text readable under host limits.
    const smaller = await compressImageForUpload(file, {
      maxEdge: document ? 1600 : 1400,
      targetBytes: document ? 320_000 : 480_000,
      preferSharpness: document,
    });
    const network = /failed to fetch|load failed|networkerror|network request failed|timeout/i.test(message);
    if (!network && smaller.size >= payload.size && smaller.type === payload.type) throw err;
    return postUpload(smaller.size < payload.size ? smaller : payload, document);
  }
}

/** Form slots for saved photos; old auto-generated studio covers are dropped so the first real photo is the cover. */
function photoSlotsFromSaved(urls: string[], maxSlots = TOUR_MAX_PUBLIC_PHOTOS) {
  const own = urls.map((url) => String(url || "").trim()).filter((url) => url && !isStudioCoverUrl(url));
  return Array.from({ length: maxSlots }, (_, index) => own[index] || "");
}

function displayExtraPrices(
  rows: PartnerExtraSelection[],
  currency: PartnerDisplayCurrency,
  rates: FxRates,
): PartnerExtraSelection[] {
  return rows.map((row) => ({
    ...row,
    priceEur:
      row.forbidden || !row.priceEur || row.priceEur === "0"
        ? "0"
        : eurToPartnerAmount(row.priceEur, currency, rates),
  }));
}

function sanitizeMoneyDraft(value: string) {
  const cleaned = value.replace(",", ".").replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
}

const NO_DELIVERY_CATALOG: DeliveryLocationView[] = [];
const NO_EXTRAS_CATALOG: ExtraServicePricing[] = [];

export function PartnerCreateCarForm({
  initialDeliveryCatalog = NO_DELIVERY_CATALOG,
  initialExtrasCatalog = NO_EXTRAS_CATALOG,
  initialExtraPrefs,
  initialTariffs,
  initialMinRentalDays = 1,
  initialCategories,
  carId,
  cloneFromId,
  adminReview = null,
  listingSector = null,
  partnerPricingCurrency = null,
}: {
  initialDeliveryCatalog?: DeliveryLocationView[];
  initialExtrasCatalog?: ExtraServicePricing[];
  /** Cabinet state of each service in `initialExtrasCatalog`, so the services section is right on first paint. */
  initialExtraPrefs?: CarFormExtraPref[];
  /** Server list so the category dropdown is never empty on first paint. */
  initialCategories?: PartnerCarCategoryOption[];
  /** Partner day ranges from personal info, so the price columns are right on first paint. */
  initialTariffs?: TariffInterval[];
  /** Partner minimum rental, so the first price column starts on day 1 or day 2. */
  initialMinRentalDays?: 1 | 2;
  /** When set, form loads this listing and saves via PATCH (Update). */
  carId?: string;
  /** Prefill a new listing from this car. Draft save is hidden; the plate must be new. */
  cloneFromId?: string;
  /** Admin remodeation: read-only partner form with red change highlights. */
  adminReview?: AdminListingReviewConfig | null;
  /** Cabinet sector; "tour" switches to the simplified tour form. */
  listingSector?: "fleet" | "tour" | null;
  /** Currency saved on the personal page. Tour prices are entered in this currency. */
  partnerPricingCurrency?: PartnerDisplayCurrency | null;
}) {
  const router = useRouter();
  const { dictionary, locale } = usePartnerLocale();
  const moneyCtx = usePartnerMoneyOptional();
  const cc = dictionary.createCar;
  const common = dictionary.common;
  const isAdminReview = Boolean(adminReview);
  const isEdit = Boolean(carId);
  const isClone = Boolean(cloneFromId) && !isEdit;
  const sourceId = carId || (isClone ? cloneFromId : undefined);
  const [tourTitle, setTourTitle] = useState("");
  const [tourDays, setTourDays] = useState("1");
  const [itinerary, setItinerary] = useState<string[]>([""]);
  const [tourSummary, setTourSummary] = useState("");
  const [tourGroupSize, setTourGroupSize] = useState("");
  const [tourMinPeople, setTourMinPeople] = useState("");
  const [tourPersonPrice, setTourPersonPrice] = useState("");
  const [loadedTourRecord, setLoadedTourRecord] = useState(false);
  const isTour = listingSector === "tour" || loadedTourRecord;
  const photoLimits = photoLimitsForListing(isTour ? "tour" : "fleet");
  useEffect(() => {
    if (!isTour) return;
    const max = Math.max(1, Math.min(30, Number(tourDays) || 1));
    setItinerary((prev) => (prev.length > max ? prev.slice(0, max) : prev));
  }, [isTour, tourDays]);
  const visibleSections: readonly string[] = isTour
    ? ["main-info", "itinerary", "pricing", "photo"]
    : SECTION_IDS;
  const sourcePlateRef = useRef("");
  const sectionLabel = (id: string) => {
    if (id === "itinerary") return uiText(locale, "Plan", "განრიგი", "Программа");
    if (isTour && id === "main-info") return uiText(locale, "Tour", "ტური", "Тур");
    if (isTour && id === "pricing") return uiText(locale, "Price", "ფასი", "Цена");
    return cc.sections[SECTION_COPY_KEY[id as CreateCarSectionId]];
  };
  const [activeSection, setActiveSection] = useState<string>("main-info");
  const [error, setError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(Boolean(sourceId));
  const [serverCaps, setServerCaps] = useState<DeliveryAdjustment[] | null>(null);
  const [listingStatus, setListingStatus] = useState("");
  const [moderationReason, setModerationReason] = useState("");
  const [fieldChanges, setFieldChanges] = useState<Map<string, { previous: string }>>(new Map());
  const [adminNote, setAdminNote] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMessage, setAdminMessage] = useState("");

  const isChanged = (key: string) => fieldChanges.has(key);
  const changePrev = (key: string) => fieldChanges.get(key)?.previous;
  const isNewListing = isAdminReview && listingStatus === "PENDING";
  const isRemoderation = isAdminReview && listingStatus === "PENDING_REMODERATION";
  const awaitingAdminModeration = isNewListing || isRemoderation;

  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [plate, setPlate] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [color, setColor] = useState("");
  if (color === "Other") setColor("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categoryOptions, setCategoryOptionsState] = useState<PartnerCarCategoryOption[]>(
    () => initialCategories ?? [],
  );
  /** A failed or empty category response keeps the list already on screen. */
  const setCategoryOptions = (next: PartnerCarCategoryOption[]) => {
    if (next.length) setCategoryOptionsState(next);
  };
  const [licenseCat, setLicenseCat] = useState("B");
  const [minDriverAge, setMinDriverAge] = useState("18");
  const [minLicenseYears, setMinLicenseYears] = useState("0");
  const [mileageLimit, setMileageLimit] = useState(false);
  const [mileageKm, setMileageKm] = useState("");
  const [deposit, setDeposit] = useState("0");
  const [tariffIntervals, setTariffIntervals] = useState<TariffInterval[]>(() =>
    initialTariffs?.length
      ? normalizeTariffIntervals(initialTariffs, 8, initialMinRentalDays)
      : normalizeTariffIntervals(DEFAULT_PARTNER_TARIFFS, 8, initialMinRentalDays),
  );
  const [tariffPrices, setTariffPrices] = useState<string[]>(() =>
    Array.from({ length: (initialTariffs?.length || 3) + 1 }, () => ""),
  );
  const tierPinsRef = useRef<StickyMoneyPin[]>([]);
  const depositPinRef = useRef<StickyMoneyPin | null>(null);
  const [cardRequired, setCardRequired] = useState(false);
  const [seats, setSeats] = useState("5");
  const [doors, setDoors] = useState("4");
  const [ac, setAc] = useState("Air Conditioning");
  const [interior, setInterior] = useState("Fabric");
  const [windows, setWindows] = useState("none");
  const [airbags, setAirbags] = useState("0");
  const [steering, setSteering] = useState("left");
  const [cruise, setCruise] = useState(false);
  const [rearCam, setRearCam] = useState(false);
  const [parkingAssist, setParkingAssist] = useState(false);
  const [fuel, setFuel] = useState("PETROL");
  const [engineVolume, setEngineVolume] = useState("");
  const [consumption, setConsumption] = useState("");
  const [transmission, setTransmission] = useState("AUTOMATIC");
  const [drive, setDrive] = useState("");
  const [abs, setAbs] = useState(false);
  const [ebd, setEbd] = useState(false);
  const [esp, setEsp] = useState(false);
  const [music, setMusic] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>(() =>
    Array.from({ length: TOUR_MAX_PUBLIC_PHOTOS }, () => ""),
  );
  const [passportFront, setPassportFront] = useState("");
  const [passportBack, setPassportBack] = useState("");
  const [uploading, setUploading] = useState(false);
  const [docPreview, setDocPreview] = useState<{ url: string; side: "front" | "back" } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const serverExtraPrefs = Boolean(initialExtraPrefs?.length) && !isAdminReview;
  const initialExtraPrefsRef = useRef(serverExtraPrefs);
  /** SSR cabinet prefs — used on phone when /extras-prefs is slow or fails. */
  const initialExtraPrefsDataRef = useRef<CarFormExtraPref[] | undefined>(initialExtraPrefs);
  const initialListing =
    serverExtraPrefs && carId && initialExtraPrefs
      ? selectionsForCar(initialExtrasCatalog, initialExtraPrefs, carId)
      : null;
  const [extrasCatalog, setExtrasCatalog] = useState<ExtraServicePricing[]>(
    initialListing?.catalog ?? initialExtrasCatalog,
  );
  /** Edit waits for this car's cabinet list. A new car can paint the partner's list immediately. */
  const [extrasReady, setExtrasReady] = useState(Boolean(initialListing) || (serverExtraPrefs && !carId));
  const [initialExtraRows] = useState<PartnerExtraSelection[]>(() =>
    initialListing
      ? initialListing.selections
      : initialExtraPrefs && serverExtraPrefs
        ? selectionsForCar(initialExtrasCatalog, initialExtraPrefs, carId || "").selections
        : buildExtraSelections(initialExtrasCatalog),
  );
  const [extraSelections, setExtraSelections] = useState<PartnerExtraSelection[]>(() =>
    initialExtraRows.map((row) => ({
      ...row,
      priceEur:
        !row.priceEur || row.priceEur === "0"
          ? row.priceEur || "0"
          : eurToPartnerAmount(row.priceEur, DEFAULT_PARTNER_PRICING_CURRENCY, DEFAULT_FX_RATES, false),
    })),
  );
  const [fullCoverPriceEdit, setFullCoverPriceEdit] = useState<{
    id: string;
    draft: string;
    editing: boolean;
    saved: boolean;
    invalid: boolean;
  } | null>(null);
  const [pickupPlaces, setPickupPlaces] = useState<PickupPlaceRow[]>([]);
  const [pricingCurrency, setPricingCurrency] = useState<PartnerDisplayCurrency>(
    DEFAULT_PARTNER_PRICING_CURRENCY,
  );
  const [fxRates, setFxRates] = useState<FxRates>(DEFAULT_FX_RATES);

  const [tourEnteredCurrency, setTourEnteredCurrency] = useState<PartnerDisplayCurrency | null>(null);
  const tourMoneyCurrency: PartnerDisplayCurrency = isPartnerPricingCurrency(partnerPricingCurrency)
    ? partnerPricingCurrency
    : tourEnteredCurrency && isPartnerPricingCurrency(tourEnteredCurrency)
      ? tourEnteredCurrency
      : isPartnerPricingCurrency(pricingCurrency)
        ? pricingCurrency
        : "USD";
  const tourMoneySymbol = partnerCurrencySymbol(tourMoneyCurrency);
  const moneySymbol = partnerCurrencySymbol(pricingCurrency);
  const toEur = (amount: string | number | null | undefined) =>
    partnerAmountToEur(amount, pricingCurrency, fxRates);
  const commitStickyAt = (
    display: string,
    pin: StickyMoneyPin | undefined,
    currency: PartnerDisplayCurrency,
    rates: FxRates,
  ): StickyMoneyPin => {
    // Unedited pin with a typed amount stays exactly as entered (FX only refreshes EUR snapshot).
    if (pin && !pin.edited && String(pin.amount || "").trim() !== "") {
      return {
        amount: pin.amount,
        currency: pin.currency,
        priceEur: String(typedAmountToEur(pin.amount, pin.currency, rates)),
        edited: false,
      };
    }
    const amount = String(display ?? "").trim();
    const blank = amount === "" || amount === "." || amount === "-";
    return {
      amount: blank ? "" : amount,
      currency,
      priceEur: blank ? "" : String(typedAmountToEur(amount, currency, rates)),
      edited: false,
    };
  };
  const commitSticky = (display: string, pin: StickyMoneyPin | undefined): StickyMoneyPin =>
    commitStickyAt(display, pin, pricingCurrency, fxRates);
  const writeDepositPin = (value: string) => {
    const amount = String(value ?? "").trim();
    const blank = amount === "" || amount === "." || amount === "-";
    depositPinRef.current = {
      amount: blank ? "" : amount,
      currency: pricingCurrency,
      priceEur: blank ? "" : String(typedAmountToEur(amount, pricingCurrency, fxRates)),
      edited: true,
    };
    setDeposit(value);
  };
  const writeTierPin = (index: number, value: string) => {
    const pins = tierPinsRef.current;
    while (pins.length <= index) {
      pins.push({ amount: "", currency: pricingCurrency, priceEur: "", edited: false });
    }
    const amount = String(value ?? "").trim();
    const blank = amount === "" || amount === "." || amount === "-";
    pins[index] = {
      amount: blank ? "" : amount,
      currency: pricingCurrency,
      priceEur: blank ? "" : String(typedAmountToEur(amount, pricingCurrency, fxRates)),
      edited: true,
    };
    setTariffPrices((prev) => {
      const next = [...prev];
      while (next.length <= index) next.push("");
      next[index] = value;
      return next;
    });
  };
  const fromEurLabel = (amountEur: number) => formatMoney(amountEur, pricingCurrency, fxRates);

  const fxStamp = moneyCtx
    ? `${moneyCtx.fxRates.eurUsd}|${moneyCtx.fxRates.eurGbp}|${moneyCtx.fxRates.eurGel}|${moneyCtx.fxRates.eurRub}`
    : "";
  const [fxStampSeen, setFxStampSeen] = useState("");
  if (moneyCtx && fxStamp !== fxStampSeen) {
    setFxStampSeen(fxStamp);
    const rates = moneyCtx.fxRates;
    setFxRates(rates);
    const cur = moneyCtx.pricingCurrency ?? pricingCurrency;
    // Re-show from pins: same currency → exact typed figure; other currency → fresh conversion.
    const dep = depositPinRef.current;
    if (dep && (String(dep.amount || "").trim() !== "" || dep.priceEur !== "")) {
      setDeposit(displayStickyMoney(dep, cur, rates) || "0");
    }
    if (tierPinsRef.current.some((pin) => String(pin.amount || "").trim() !== "" || pin.priceEur !== "")) {
      setTariffPrices((rows) =>
        rows.map((value, i) => {
          const pin = tierPinsRef.current[i];
          if (pin && (String(pin.amount || "").trim() !== "" || pin.priceEur !== "")) {
            return displayStickyMoney(pin, cur, rates);
          }
          return value;
        }),
      );
    }
  }

  const displayCurrencyRef = useRef(pricingCurrency);
  const displayRatesRef = useRef(fxRates);
  displayCurrencyRef.current = moneyCtx?.pricingCurrency ?? pricingCurrency;
  displayRatesRef.current = moneyCtx?.fxRates ?? fxRates;

  const headerCurrency = moneyCtx?.pricingCurrency;
  if (moneyCtx && headerCurrency && headerCurrency !== pricingCurrency) {
    const from = pricingCurrency;
    const to = headerCurrency;
    const rates = moneyCtx.fxRates;
    // Freeze in-progress edits into pins at the currency they were typed in, then
    // refresh every deposit/tariff field from those pins (never chain-rebase the display).
    depositPinRef.current = commitStickyAt(deposit, depositPinRef.current ?? undefined, from, rates);
    const frozenTiers = tariffPrices.map((value, i) =>
      commitStickyAt(value, tierPinsRef.current[i], from, rates),
    );
    tierPinsRef.current = frozenTiers;
    setPricingCurrency(to);
    setDeposit(displayStickyMoney(depositPinRef.current, to, rates) || "0");
    setTariffPrices(frozenTiers.map((pin) => displayStickyMoney(pin, to, rates)));
    setExtraSelections((rows) =>
      rows.map((row) => ({ ...row, priceEur: rebaseMoneyField(row.priceEur, from, to, rates) })),
    );
    setPickupPlaces((rows) =>
      rows.map((row) => ({ ...row, priceEur: rebaseMoneyField(row.priceEur, from, to, rates) })),
    );
  }

  const enteredReady = moneyCtx?.priceFromEur;
  const initialExtrasSynced = useRef(false);
  useEffect(() => {
    if (initialExtrasSynced.current || !enteredReady) return;
    initialExtrasSynced.current = true;
    const cur = displayCurrencyRef.current;
    const rates = displayRatesRef.current;
    const stored = new Map(initialExtraRows.map((row) => [row.extraServiceId, row.priceEur]));
    setExtraSelections((rows) =>
      rows.map((row) => {
        const eur = stored.get(row.extraServiceId);
        if (!eur || eur === "0" || row.forbidden) return row;
        return { ...row, priceEur: eurToPartnerAmount(eur, cur, rates) };
      }),
    );
  }, [enteredReady, initialExtraRows]);

  const extrasFallbackRef = useRef(initialExtrasCatalog);
  if (extrasCatalog.length > 0) extrasFallbackRef.current = extrasCatalog;
  const initialDeliveryRef = useRef(initialDeliveryCatalog);
  initialDeliveryRef.current = initialDeliveryCatalog;
  const errUpdateFailedRef = useRef(cc.errUpdateFailed);
  errUpdateFailedRef.current = cc.errUpdateFailed;
  const passportFrontRef = useRef<HTMLInputElement>(null);
  const passportBackRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        /** Admin remodeation: skip partner-only APIs (they hang/fail when DB is offline). */
        if (isAdminReview && carId) {
          const nextCurrency = displayCurrencyRef.current;
          const nextRates: FxRates = displayRatesRef.current;
          setPricingCurrency(nextCurrency);
          setFxRates(nextRates);

          const loadCar = () =>
            fetch(`/api/cars/${encodeURIComponent(carId)}`, {
              cache: "no-store",
              signal: AbortSignal.timeout(25_000),
            }).catch(() => null);
          const [categoriesRes, firstCarRes] = await Promise.all([
            fetch("/api/partners/car-categories").catch(() => null),
            loadCar(),
          ]);
          const carRes = firstCarRes?.ok ? firstCarRes : await loadCar();
          if (cancelled) return;
          if (!carRes) throw new Error("Failed to fetch");

          const categoriesData = categoriesRes?.ok ? await categoriesRes.json().catch(() => []) : [];
          if (Array.isArray(categoriesData)) {
            setCategoryOptions(
              categoriesData
                .map((row: { id?: string; slug?: string; name?: string }) => ({
                  id: String(row.id || row.slug || ""),
                  slug: String(row.slug || ""),
                  name: String(row.name || row.slug || ""),
                }))
                .filter((row: PartnerCarCategoryOption) => row.slug),
            );
          }

          const car = await carRes.json().catch(() => ({}));
          if (!carRes.ok) {
            throw new Error(typeof car.error === "string" ? car.error : errUpdateFailedRef.current);
          }
          const partnerId = String(car.partner?.id || "");
          const [extrasRes, delRes] = await Promise.all([
            fetch(
              partnerId ? `/api/extras?partnerId=${encodeURIComponent(partnerId)}` : "/api/extras",
            ).catch(() => null),
            partnerId
              ? fetch(`/api/admin/delivery?partnerId=${encodeURIComponent(partnerId)}`, {
                  cache: "no-store",
                }).catch(() => null)
              : Promise.resolve(null),
          ]);
          const extras = extrasRes?.ok ? await extrasRes.json().catch(() => []) : [];

          const details = parseCarDetails(car.description);
          setListingStatus(String(car.status || ""));
          setModerationReason(String((car as { hiddenReason?: string | null }).hiddenReason || ""));
          const snapshot = (car.publishedSnapshot || null) as PublishedCarSnapshot | null;
          const photoUrls = Array.isArray(car.photos)
            ? car.photos
                .map((p: { url?: string } | string) =>
                  typeof p === "string" ? p : String(p?.url || ""),
                )
                .filter(Boolean)
            : [];
          const serverChanges =
            car.fieldChanges && typeof car.fieldChanges === "object"
              ? fieldChangesMapFromRecord(car.fieldChanges as Record<string, { previous: string }>)
              : null;
          const computed = diffCarAgainstPublished({
            live: {
              make: car.make,
              model: car.model,
              year: car.year,
              registrationNumber: car.registrationNumber,
              seats: car.seats,
              doors: car.doors,
              fuelType: car.fuelType,
              transmission: car.transmission,
              dailyRateEur: car.dailyRateEur,
              description: car.description,
              photoUrls,
              passportFrontUrl: car.passport?.frontUrl || "",
              passportBackUrl: car.passport?.backUrl || "",
              insuranceUrl: car.insuranceUrl || car.passport?.insuranceUrl || "",
            },
            details,
            snapshot,
          });
          setFieldChanges(
            serverChanges && serverChanges.size > 0 ? serverChanges : computed,
          );

          setMake(String(car.make || ""));
          setModel(String(car.model || ""));
          setYear(String(car.year || new Date().getFullYear()));
          {
            const story = readTourStory(details, String(car.title || ""));
            if (story) {
              setLoadedTourRecord(true);
              setTourTitle(story.title);
              setTourDays(String(Math.max(story.dayCount, story.days.length)));
              setItinerary(story.days);
              setTourSummary(story.summary);
              setTourGroupSize(story.groupSize ? String(story.groupSize) : "");
              setTourMinPeople(story.minPeople ? String(story.minPeople) : "");
              const savedCurrency = String(details?.tourPriceCurrency || "").toUpperCase();
              const priceCurrency = isPartnerPricingCurrency(partnerPricingCurrency)
                ? partnerPricingCurrency
                : isPartnerPricingCurrency(savedCurrency)
                  ? savedCurrency
                  : nextCurrency;
              setTourEnteredCurrency(priceCurrency);
              setTourPersonPrice(
                tourPersonPriceDraft(
                  details && typeof details === "object" ? (details as Record<string, unknown>) : null,
                  priceCurrency,
                  nextRates,
                ),
              );
            }
          }
          setPlate(
            sanitizeRegistrationInput(String(details?.plate || car.registrationNumber || "")),
          );
          setColor(String(details?.color || ""));
          const savedSlug = String(car.categorySlug || "").trim();
          const savedBody = String(details?.bodyType || "").trim();
          setCategorySlug(savedSlug || savedBody);
          setLicenseCat(String(details?.licenseCat || "B"));
          setMinDriverAge(String(details?.minDriverAge ?? "18"));
          setMinLicenseYears(String(details?.minLicenseYears ?? "0"));
          setSeats(String(car.seats ?? 5));
          setDoors(String(car.doors ?? 4));
          setTransmission(String(car.transmission || "AUTOMATIC"));
          setFuel(String(car.fuelType || "PETROL"));
          setMileageLimit(Boolean(details?.mileageLimit));
          setMileageKm(String(details?.mileageKm ?? ""));
          {
            const savedDeposit = depositFromSaved(details, nextCurrency, nextRates);
            depositPinRef.current = savedDeposit.pin;
            setDeposit(savedDeposit.text);
          }
          setCardRequired(Boolean(details?.cardRequired));
          setAc(String(details?.ac || "Air Conditioning"));
          setInterior(String(details?.interior || "Fabric"));
          setWindows(String(details?.windows || "none"));
          setAirbags(String(details?.airbags ?? "0"));
          setSteering(String(details?.steering || "left"));
          setCruise(Boolean(details?.cruise));
          setRearCam(Boolean(details?.rearCam));
          setParkingAssist(Boolean(details?.parkingAssist));
          setEngineVolume(String(details?.engineVolume || ""));
          setConsumption(String(details?.consumption || ""));
          setDrive(String(details?.drive || ""));
          setAbs(Boolean(details?.abs));
          setEbd(Boolean(details?.ebd));
          setEsp(Boolean(details?.esp));
          setMusic(Array.isArray(details?.music) ? details.music.map(String) : []);
          setPhotos(photoSlotsFromSaved(photoUrls));
          setPassportFront(String(car.passport?.frontUrl || ""));
          setPassportBack(String(car.passport?.backUrl || ""));
          if (!cancelled) setBooting(false);

          const tiers = Array.isArray(details?.pricingTiers) ? details.pricingTiers : [];
          if (tiers.length) {
            const savedTiers = tiersFromSaved(tiers, nextCurrency, nextRates);
            tierPinsRef.current = savedTiers.pins;
            setTariffPrices(savedTiers.prices);
          }

          if (Array.isArray(extras) && extras.length) {
            const cabinetPrefs = cabinetRowsToPrefs(car.cabinetExtras);
            const listing = selectionsForCar(extras, cabinetPrefs, carId, {
              whenUntrusted: "mandatory",
              // Show partner Off (e.g. TPL) as გამორთული instead of forcing ჩართული.
              includeOff: true,
            });
            setExtrasCatalog(listing.catalog);
            setExtrasReady(true);
            setExtraSelections(displayExtraPrices(listing.selections, nextCurrency, nextRates));
          }

          const adminDel = delRes?.ok ? await delRes.json().catch(() => null) : null;
          let deliveryList: DeliveryLocationView[] = (
            Array.isArray(adminDel?.locations)
              ? (adminDel.locations as DeliveryLocationView[])
              : Array.isArray(adminDel)
                ? (adminDel as DeliveryLocationView[])
                : []
          ).filter((loc) => loc.isActive);

          const carDeliveries = Array.isArray(car.deliveryPrices) ? car.deliveryPrices : [];
          // Admin sees only the partner's approved places, plus places already saved
          // on this listing so existing selections are never silently dropped.
          if (carDeliveries.length) {
            const scopedIds = new Set(deliveryList.map((loc) => loc.id));
            const fromCar: DeliveryLocationView[] = [];
            for (const row of carDeliveries) {
              const id = String(row?.deliveryLocationId || "");
              if (!id || scopedIds.has(id)) continue;
              const loc = row?.deliveryLocation;
              const iata = String(loc?.airport?.iata || "").toUpperCase();
              const iso2 = String(loc?.airport?.city?.country?.iso2 || "").toUpperCase();
              fromCar.push({
                id,
                airportId: String(loc?.airport?.id || id),
                iata: iata || id.slice(0, 3).toUpperCase(),
                label: iata || id,
                country: iso2 || "",
                kind: "airport",
                countryIso2: iso2 || "XX",
                maxDeliveryPriceEur: Number(row?.priceEur) || 0,
                isActive: loc?.isActive === true,
                sortOrder: 0,
              });
            }
            deliveryList = [...deliveryList, ...fromCar.filter((loc) => loc.isActive)];
          }

          const selectedIds = carDeliveries
            .map((d: { deliveryLocationId?: string }) => String(d.deliveryLocationId || ""))
            .filter(Boolean);
          const detailPlaces = Array.isArray(details?.pickupPlaces)
            ? (details.pickupPlaces as Array<{
                deliveryLocationId?: string;
                priceEur?: number | string;
                placeLabel?: string;
                placeKind?: string;
                cityLabel?: string;
                cityKey?: string;
                enabled?: boolean;
              }>)
            : [];
          for (const p of detailPlaces) {
            const id = String(p.deliveryLocationId || "");
            if (id && !selectedIds.includes(id) && !isSyntheticDeliveryId(id)) selectedIds.push(id);
          }
          const placeRows = buildPlaceRowsForLocations(deliveryList, selectedIds, []).map((row) => {
            const fromCar = carDeliveries.find(
              (d: { deliveryLocationId: string; priceEur?: number }) =>
                d.deliveryLocationId === row.deliveryLocationId,
            );
            const fromDetail = detailPlaces.find(
              (p) => String(p.deliveryLocationId || "") === row.deliveryLocationId,
            );
            const priceSrc = fromCar?.priceEur ?? fromDetail?.priceEur;
            return {
              ...row,
              enabled: true,
              priceEur: partnerMoney(priceSrc, nextCurrency, nextRates) || row.priceEur || "0",
            };
          });
          for (const p of detailPlaces) {
            const id = String(p.deliveryLocationId || "");
            if (!id || !isSyntheticDeliveryId(id)) continue;
            if (placeRows.some((r) => r.deliveryLocationId === id)) continue;
            placeRows.push({
              id,
              cityKey: String(p.cityKey || id),
              cityLabel: String(p.cityLabel || p.placeLabel || ""),
              placeKind: (p.placeKind as PickupPlaceRow["placeKind"]) || "office",
              placeLabel: String(p.placeLabel || ""),
              deliveryLocationId: id,
              enabled: p.enabled !== false,
              priceEur: partnerMoney(p.priceEur, nextCurrency, nextRates) || "0",
              freeAfterDays: "0",
              travelHours: "0",
              travelMinutes: "0",
            });
          }
          setPickupPlaces(placeRows);
          return;
        }

        const carPromise = sourceId
          ? fetch(`/api/cars/${encodeURIComponent(sourceId)}`, {
              cache: "no-store",
              signal: AbortSignal.timeout(20_000),
            }).catch(() => null)
          : Promise.resolve(null);
        const catalogSignal = AbortSignal.timeout(12_000);
        const [extrasRes, prefsRes, meRes, categoriesRes] = await Promise.all([
          fetch("/api/extras", { signal: catalogSignal }).catch(() => null),
          fetch("/api/partners/extras-prefs", { signal: catalogSignal }).catch(() => null),
          fetch("/api/partners/me", { cache: "no-store", signal: catalogSignal }).catch(() => null),
          fetch("/api/partners/car-categories", { signal: catalogSignal }).catch(() => null),
        ]);
        const extras = extrasRes?.ok ? await extrasRes.json().catch(() => []) : [];
        const prefsData = prefsRes?.ok ? await prefsRes.json().catch(() => null) : null;
        const me = meRes?.ok ? await meRes.json().catch(() => ({})) : {};
        const categoriesData = categoriesRes?.ok ? await categoriesRes.json().catch(() => []) : [];
        if (cancelled) return;

        if (Array.isArray(categoriesData)) {
          setCategoryOptions(
            categoriesData
              .map((row: { id?: string; slug?: string; name?: string }) => ({
                id: String(row.id || row.slug || ""),
                slug: String(row.slug || ""),
                name: String(row.name || row.slug || ""),
              }))
              .filter((row: PartnerCarCategoryOption) => row.slug),
          );
        }

        let nextCurrency: PartnerDisplayCurrency = displayCurrencyRef.current;
        let nextRates: FxRates = displayRatesRef.current;
        if (meRes?.ok && me.fxRates && typeof me.fxRates === "object" && !moneyCtx) {
          nextRates = {
            eurUsd: Number(me.fxRates.eurUsd) || DEFAULT_FX_RATES.eurUsd,
            eurGbp: Number(me.fxRates.eurGbp) || DEFAULT_FX_RATES.eurGbp,
            eurGel: Number(me.fxRates.eurGel) || DEFAULT_FX_RATES.eurGel,
            eurRub: Number(me.fxRates.eurRub) || DEFAULT_FX_RATES.eurRub,
          };
        }
        setPricingCurrency(nextCurrency);
        setFxRates(nextRates);

        if (!carId && !initialExtraPrefsRef.current && extrasRes?.ok && Array.isArray(extras) && extras.length) {
          const prefItems = Array.isArray(prefsData?.items) ? prefsData.items : [];
          const prefs = indexExtraPrefs(prefItems);
          const listing = selectionsForCar(extras, prefItems, "");
          if (!cancelled && (prefs.trusted || listing.catalog.length > 0)) {
            setExtrasCatalog(listing.catalog);
            setExtrasReady(true);
            setExtraSelections(displayExtraPrices(listing.selections, nextCurrency, nextRates));
          }
        }
        if (meRes?.ok) {
          if (Array.isArray(me.tariffs) && me.tariffs.length) {
            const intervals = normalizeTariffIntervals(
              me.tariffs as TariffInterval[],
              8,
              parseMinRentalDays(me.minRentalDays),
            );
            setTariffIntervals(intervals);
            setTariffPrices((prev) =>
              Array.from({ length: intervals.length + 1 }, (_, i) => prev[i] ?? ""),
            );
          }
        }

        if (sourceId) {
          let carRes = await carPromise;
          if (!carRes?.ok) {
            carRes = await fetch(`/api/cars/${encodeURIComponent(sourceId)}`, {
              cache: "no-store",
              signal: AbortSignal.timeout(20_000),
            }).catch(() => null);
          }
          const car = carRes ? await carRes.json().catch(() => ({})) : {};
          if (!carRes?.ok) throw new Error(typeof car.error === "string" ? car.error : errUpdateFailedRef.current);
          if (cancelled) return;

          const details = parseCarDetails(car.description);
          setListingStatus(String(car.status || ""));
          setModerationReason(String((car as { hiddenReason?: string | null }).hiddenReason || ""));
          const snapshot = (car.publishedSnapshot || null) as PublishedCarSnapshot | null;
          const photoUrls = Array.isArray(car.photos)
            ? car.photos
                .map((p: { url?: string } | string) =>
                  typeof p === "string" ? p : String(p?.url || ""),
                )
                .filter(Boolean)
            : [];
          if (isAdminReview) {
            const serverChanges =
              car.fieldChanges && typeof car.fieldChanges === "object"
                ? fieldChangesMapFromRecord(car.fieldChanges as Record<string, { previous: string }>)
                : null;
            const computed = diffCarAgainstPublished({
              live: {
                make: car.make,
                model: car.model,
                year: car.year,
                registrationNumber: car.registrationNumber,
                seats: car.seats,
                doors: car.doors,
                fuelType: car.fuelType,
                transmission: car.transmission,
                dailyRateEur: car.dailyRateEur,
                description: car.description,
                photoUrls,
                passportFrontUrl: car.passport?.frontUrl || "",
                passportBackUrl: car.passport?.backUrl || "",
                insuranceUrl: car.insuranceUrl || car.passport?.insuranceUrl || "",
              },
              details,
              snapshot,
            });
            setFieldChanges(
              serverChanges && serverChanges.size > 0 ? serverChanges : computed,
            );
          }
          setMake(String(car.make || ""));
          setModel(String(car.model || ""));
          setYear(String(car.year || new Date().getFullYear()));
          {
            const story = readTourStory(details, String(car.title || ""));
            if (story) {
              setLoadedTourRecord(true);
              setTourTitle(story.title);
              setTourDays(String(Math.max(story.dayCount, story.days.length)));
              setItinerary(story.days);
              setTourSummary(story.summary);
              setTourGroupSize(story.groupSize ? String(story.groupSize) : "");
              setTourMinPeople(story.minPeople ? String(story.minPeople) : "");
              const savedCurrency = String(details?.tourPriceCurrency || "").toUpperCase();
              const priceCurrency = isPartnerPricingCurrency(partnerPricingCurrency)
                ? partnerPricingCurrency
                : isPartnerPricingCurrency(savedCurrency)
                  ? savedCurrency
                  : nextCurrency;
              setTourEnteredCurrency(priceCurrency);
              setTourPersonPrice(
                tourPersonPriceDraft(
                  details && typeof details === "object" ? (details as Record<string, unknown>) : null,
                  priceCurrency,
                  nextRates,
                ),
              );
            }
          }
          const loadedPlate = sanitizeRegistrationInput(
            String(details?.plate || car.registrationNumber || ""),
          );
          if (isClone) sourcePlateRef.current = loadedPlate;
          setPlate(loadedPlate);
          setColor(String(details?.color || ""));
          const savedSlug = String(car.categorySlug || "").trim();
          const savedBody = String(details?.bodyType || "").trim();
          setCategorySlug(savedSlug || savedBody);
          setLicenseCat(String(details?.licenseCat || "B"));
          setMinDriverAge(String(details?.minDriverAge ?? "18"));
          setMinLicenseYears(String(details?.minLicenseYears ?? "0"));
          setSeats(String(car.seats ?? 5));
          setDoors(String(car.doors ?? 4));
          setTransmission(String(car.transmission || "AUTOMATIC"));
          setFuel(String(car.fuelType || "PETROL"));
          setMileageLimit(Boolean(details?.mileageLimit));
          setMileageKm(String(details?.mileageKm ?? ""));
          {
            const savedDeposit = depositFromSaved(details, nextCurrency, nextRates);
            depositPinRef.current = savedDeposit.pin;
            setDeposit(savedDeposit.text);
          }
          setCardRequired(Boolean(details?.cardRequired));
          setAc(String(details?.ac || "Air Conditioning"));
          setInterior(String(details?.interior || "Fabric"));
          setWindows(String(details?.windows || "none"));
          setAirbags(String(details?.airbags ?? "0"));
          setSteering(String(details?.steering || "left"));
          setCruise(Boolean(details?.cruise));
          setRearCam(Boolean(details?.rearCam));
          setParkingAssist(Boolean(details?.parkingAssist));
          setEngineVolume(String(details?.engineVolume || ""));
          setConsumption(String(details?.consumption || ""));
          setDrive(String(details?.drive || ""));
          setAbs(Boolean(details?.abs));
          setEbd(Boolean(details?.ebd));
          setEsp(Boolean(details?.esp));
          setMusic(Array.isArray(details?.music) ? details.music.map(String) : []);

          setPhotos(photoSlotsFromSaved(photoUrls));
          setPassportFront(String(car.passport?.frontUrl || ""));
          setPassportBack(String(car.passport?.backUrl || ""));
          if (!cancelled) setBooting(false);

          const tiers = Array.isArray(details?.pricingTiers) ? details.pricingTiers : [];
          if (tiers.length) {
            const savedTiers = tiersFromSaved(tiers, nextCurrency, nextRates);
            tierPinsRef.current = savedTiers.pins;
            setTariffPrices(savedTiers.prices);
          }

          const fromApi =
            Array.isArray(prefsData?.items) && prefsData.items.length
              ? (prefsData.items as CarFormExtraPref[])
              : [];
          const fromCar = cabinetRowsToPrefs(car.cabinetExtras);
          const prefItems = fromApi.length
            ? fromApi
            : fromCar.length
              ? fromCar
              : initialExtraPrefsDataRef.current ?? [];
          const catalogSource =
            extrasRes?.ok && Array.isArray(extras) && extras.length
              ? (extras as ExtraServicePricing[])
              : extrasFallbackRef.current;
          // Phone and desktop both paint the cabinet. A failed prefs request keeps the
          // car payload, and a saved offer cannot add or flip a service.
          if (!cancelled && prefItems.length && catalogSource.length) {
            const listing = selectionsForCar(catalogSource, prefItems, sourceId);
            setExtrasCatalog(listing.catalog);
            setExtrasReady(true);
            setExtraSelections(displayExtraPrices(listing.selections, nextCurrency, nextRates));
          }

          let deliveryList =
            meRes?.ok && Array.isArray(me.deliveryCatalog) && me.deliveryCatalog.length
              ? (me.deliveryCatalog as DeliveryLocationView[])
              : initialDeliveryRef.current;
          const carPartnerId = String(car.partner?.id || "");
          if (isAdminReview && !deliveryList.length && carPartnerId) {
            try {
              const adminDelRes = await fetch(
                `/api/admin/delivery?partnerId=${encodeURIComponent(carPartnerId)}`,
                { cache: "no-store" },
              );
              const adminDel = adminDelRes.ok ? await adminDelRes.json() : null;
              const adminRows = (
                Array.isArray(adminDel?.locations)
                  ? (adminDel.locations as DeliveryLocationView[])
                  : Array.isArray(adminDel)
                    ? (adminDel as DeliveryLocationView[])
                    : []
              ).filter((loc) => loc.isActive);
              if (adminRows.length) deliveryList = adminRows;
            } catch {
              /* optional */
            }
          }
          const carDeliveries = Array.isArray(car.deliveryPrices) ? car.deliveryPrices : [];
          const catalogIdSet = new Set(deliveryList.map((l) => l.id));
          const selectedIds = carDeliveries
            .map((d: { deliveryLocationId?: string }) => String(d.deliveryLocationId || ""))
            .filter((id: string) => Boolean(id) && catalogIdSet.has(id));
          const detailPlaces = Array.isArray(details?.pickupPlaces)
            ? (details.pickupPlaces as Array<{
                deliveryLocationId?: string;
                priceEur?: number | string;
                placeLabel?: string;
                placeKind?: string;
                cityLabel?: string;
                cityKey?: string;
                enabled?: boolean;
              }>)
            : [];
          for (const p of detailPlaces) {
            const id = String(p.deliveryLocationId || "");
            // Only keep places that are still ON in Delivery settings (in catalog).
            if (id && catalogIdSet.has(id) && !selectedIds.includes(id) && !isSyntheticDeliveryId(id)) {
              selectedIds.push(id);
            }
          }
          const placeRows = buildPlaceRowsForLocations(deliveryList, selectedIds, []).map((row) => {
            const fromCar = carDeliveries.find(
              (d: { deliveryLocationId: string; priceEur?: number }) =>
                d.deliveryLocationId === row.deliveryLocationId,
            );
            const fromDetail = detailPlaces.find(
              (p) => String(p.deliveryLocationId || "") === row.deliveryLocationId,
            );
            const priceSrc = fromCar?.priceEur ?? fromDetail?.priceEur;
            return {
              ...row,
              enabled: true,
              priceEur: partnerMoney(priceSrc, nextCurrency, nextRates) || row.priceEur || "0",
            };
          });
          for (const p of detailPlaces) {
            const id = String(p.deliveryLocationId || "");
            if (!id || !isSyntheticDeliveryId(id)) continue;
            if (placeRows.some((r) => r.deliveryLocationId === id)) continue;
            placeRows.push({
              id,
              cityKey: String(p.cityKey || id),
              cityLabel: String(p.cityLabel || p.placeLabel || ""),
              placeKind: (p.placeKind as PickupPlaceRow["placeKind"]) || "office",
              placeLabel: String(p.placeLabel || ""),
              deliveryLocationId: id,
              enabled: p.enabled !== false,
              priceEur: partnerMoney(p.priceEur, nextCurrency, nextRates) || "0",
              freeAfterDays: "0",
              travelHours: "0",
              travelMinutes: "0",
            });
          }
          setPickupPlaces(placeRows);
        }
      } catch (err) {
        if (!cancelled && sourceId) {
          setError(err instanceof Error ? err.message : errUpdateFailedRef.current);
        }
      } finally {
        // Always clear boot UI — partner APIs can hang when DB is offline; admin path must not stick.
        // A cancelled run must not flag locations as ready while the live run is still loading them.
        if (!cancelled) {
          setBooting(false);
          setExtrasReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sourceId, isAdminReview, isClone]);

  useEffect(() => {
    const ids: readonly string[] = isTour ? ["main-info", "itinerary", "pricing", "photo"] : SECTION_IDS;
    const nodes = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!nodes.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActiveSection(visible.target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0.1, 0.4, 0.7] },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [isTour]);

  const dailyRate = useMemo(() => {
    const fromTariffs = tariffPrices
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n) && n > 0);
    return fromTariffs[0] ?? 0;
  }, [tariffPrices]);

  const brandOptions = useMemo(
    () => [...CAR_MAKES_MODELS].map((m) => m.make).sort((a, b) => a.localeCompare(b)),
    [],
  );

  const modelOptions = useMemo(() => {
    const entry = CAR_MAKES_MODELS.find((m) => m.make === make);
    return [...(entry?.models ?? [])].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }),
    );
  }, [make]);

  const onBrandChange = (nextMake: string) => {
    setMake(nextMake);
    setModel("");
  };

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const headerOffset = 160;
    const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    setActiveSection(id);
  };

  const showError = (message: string, sectionId?: string, fields?: string[]) => {
    setError(message);
    setInvalidFields(new Set(fields || []));
    if (sectionId) scrollTo(sectionId);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const fieldInvalid = (key: string) => invalidFields.has(key);

  const toggleMusic = (item: string) => {
    setMusic((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const onGalleryFiles = async (
    files: File[],
    _startIndex: number,
  ): Promise<{ urls: string[]; coverUrl?: string }> => {
    if (!files.length) return { urls: [] };
    setUploading(true);
    setError("");
    try {
      const urls: string[] = [];
      for (const file of files) {
        urls.push((await uploadFile(file, { original: true })).url);
      }
      return { urls };
    } catch (err) {
      showError(formatUploadError(err, locale, common.uploadFailed), "photo");
      return { urls: [] };
    } finally {
      setUploading(false);
    }
  };

  const onPassportSide = async (side: "front" | "back", files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = (await uploadFile(file, { document: true })).url;
      if (side === "front") setPassportFront(url);
      else setPassportBack(url);
    } catch (err) {
      showError(formatUploadError(err, locale, common.uploadFailed), "certificate");
    } finally {
      setUploading(false);
      if (side === "front" && passportFrontRef.current) passportFrontRef.current.value = "";
      if (side === "back" && passportBackRef.current) passportBackRef.current.value = "";
    }
  };

  const save = async (
    mode: "sales" | "internal" | "update",
    opts?: { publish?: boolean },
  ): Promise<boolean> => {
    if (isClone && mode === "internal") return false;
    setError("");
    setSaveNotice("");
    setInvalidFields(new Set());
    const forSale = mode === "sales" || mode === "update";
    const fields: string[] = [];
    let firstSection = "";
    const mark = (section: string, keys: string[]) => {
      if (!firstSection) firstSection = section;
      for (const key of keys) {
        if (!fields.includes(key)) fields.push(key);
      }
    };

    const plateNormalized = normalizeRegistrationNumber(plate);
    if (isTour) {
      if (!clampTourTitle(tourTitle).trim()) mark("main-info", ["tourTitle"]);
    } else {
      if (!make.trim()) mark("main-info", ["make"]);
      if (!model.trim()) mark("main-info", ["model"]);
      if (forSale && !color.trim()) mark("main-info", ["color"]);
      if (forSale && !categorySlug.trim()) mark("main-info", ["bodyType"]);
      if (forSale && !plateNormalized) mark("main-info", ["plate"]);
      else if (plateNormalized && !isValidRegistrationNumber(plateNormalized)) mark("main-info", ["plate"]);
    }

    const pickupPayload = pickupPlacesToDeliveryPayload(pickupPlaces);

    if (isTour) {
      const counts = tourCountsAreValid(tourGroupSize, tourMinPeople);
      if (!counts.group) mark("pricing", ["tour-group"]);
      if (!counts.min || counts.minTooHigh) mark("pricing", ["tour-min"]);
      const personPrice = Number(String(tourPersonPrice).trim().replace(",", "."));
      if (!Number.isFinite(personPrice) || personPrice <= 0) mark("pricing", ["tour-price"]);
    } else if (!dailyRate) {
      const tariffKeys = [
        ...tariffPrices.map((_, index) => `tariff-${index}`),
        `tariff-${tariffIntervals.length}`,
      ];
      mark("pricing", tariffKeys);
    }

    if (!isTour) {
      if (forSale && !engineVolume.trim()) mark("specs", ["engineVolume"]);
      if (forSale && !consumption.trim()) mark("specs", ["consumption"]);
      if (forSale && !drive.trim()) mark("specs", ["drive"]);
    }

    if (forSale && filledPhotoCount(photos) < photoLimits.min) mark("photo", ["photos"]);
    if (!isTour) {
      if (forSale && !passportFront) mark("certificate", ["passport-front", "passport"]);
      if (forSale && !passportBack) mark("certificate", ["passport-back", "passport"]);
    }

    if (fields.length) {
      const uniqueGroups = new Set(
        fields.map((key) => {
          if (key === "tourTitle") return "tourTitle";
          if (key === "tour-group" || key === "tour-min" || key === "tour-price") return "tour-price";
          if (key === "make" || key === "model") return "brand";
          if (key === "color" || key === "bodyType") return "body";
          if (key.startsWith("tariff-")) return "price";
          if (key.startsWith("passport")) return "passport";
          return key;
        }),
      );
      let message = common.requiredFields;
      if (uniqueGroups.size === 1) {
        if (uniqueGroups.has("tourTitle")) {
          message = uiText(
            locale,
            `Enter a tour title (max ${TOUR_TITLE_MAX} characters).`,
            `ჩაწერეთ ტურის სათაური (მაქსიმუმ ${TOUR_TITLE_MAX} ასო).`,
            `Введите название тура (максимум ${TOUR_TITLE_MAX} символов).`,
          );
        } else if (uniqueGroups.has("tour-price")) {
          const counts = tourCountsAreValid(tourGroupSize, tourMinPeople);
          message = counts.minTooHigh
            ? uiText(
                locale,
                "The minimum number of people cannot be higher than the group size.",
                "მინიმალური რაოდენობა ჯგუფის რაოდენობაზე მეტი ვერ იქნება.",
                "Минимум не может быть больше числа участников.",
              )
            : uiText(
                locale,
                "Enter the group size, the minimum number of people, and the price per person.",
                "ჩაწერეთ მონაწილეთა რაოდენობა, მინიმუმი და ფასი ერთ ადამიანზე.",
                "Укажите число участников, минимум и цену за человека.",
              );
        } else if (uniqueGroups.has("brand")) message = cc.errBrandModel;
        else if (uniqueGroups.has("body")) message = cc.errColorBody;
        else if (uniqueGroups.has("plate") && plateNormalized) message = cc.errPlateFormat;
        else if (uniqueGroups.has("plate")) message = cc.errPlateRequired;
        else if (uniqueGroups.has("price")) message = cc.errDailyPrice;
        else if (uniqueGroups.has("photos")) {
          message = cc.errPhotos.replace("{n}", String(photoLimits.min));
        }
        else if (uniqueGroups.has("passport")) message = cc.errCertificate;
      } else if (uniqueGroups.has("passport")) {
        message = cc.errCertificate;
      }
      showError(message, firstSection, fields);
      return false;
    }

    if (
      !isTour &&
      isClone &&
      plateNormalized &&
      sourcePlateRef.current &&
      plateNormalized === sourcePlateRef.current
    ) {
      showError(cc.errPlateTaken, "main-info", ["plate"]);
      return false;
    }

    setLoading(true);
    try {
      const savedDeposit = commitSticky(deposit, depositPinRef.current ?? undefined);
      depositPinRef.current = savedDeposit;
      const savedTierPins = [
        ...tariffIntervals.map((_, i) => commitSticky(tariffPrices[i] ?? "", tierPinsRef.current[i])),
        commitSticky(
          tariffPrices[tariffIntervals.length] ?? "",
          tierPinsRef.current[tariffIntervals.length],
        ),
      ];
      tierPinsRef.current = savedTierPins;
      const tierEur = (pin: StickyMoneyPin) => (pin.priceEur === "" ? "0" : pin.priceEur);
      const fullDraft = fullCoverPriceEdit;
      const pricedSelections = extraSelections.map((row) => {
        if (!fullDraft?.editing || row.extraServiceId !== fullDraft.id) return row;
        const n = Number(fullDraft.draft.trim().replace(",", "."));
        if (!Number.isFinite(n) || n < 0) return row;
        markTypedPartnerAmount(n, pricingCurrency);
        return { ...row, priceEur: n.toFixed(2) };
      });
      if (!isAdminReview) {
        for (const p of pickupPayload) saveEnteredPartnerAmount(p.priceEur, pricingCurrency, fxRates);
        for (const row of pricedSelections) {
          if (row.enabled && !row.forbidden) saveEnteredPartnerAmount(row.priceEur, pricingCurrency, fxRates);
        }
      }
      const selectedCategory =
        categoryOptions.find((c) => c.slug === categorySlug) ||
        categoryOptions.find((c) => c.name === categorySlug);
      const tourTitleClean = clampTourTitle(tourTitle).trim();
      const tourDayCount = Math.max(1, Math.min(30, Number(tourDays) || 1));
      const tourTyped = partnerAmountOrigin(tourPersonPrice, tourMoneyCurrency);
      const keepTourOrigin =
        tourTyped.amount > 0 && tourTyped.currency !== tourMoneyCurrency && isPartnerPricingCurrency(tourTyped.currency);
      const details = {
        ...(isTour
          ? {
              listingKind: "tour" as const,
              tourTitle: tourTitleClean,
              tourDays: tourDayCount,
              tourItinerary: itinerary.slice(0, tourDayCount).map((line) => clampTourText(line, 800)),
              tourSummary: clampTourText(tourSummary, TOUR_SUMMARY_MAX),
              tourGroupSize: readTourCount(tourGroupSize),
              tourMinPeople: readTourCount(tourMinPeople),
              tourPricePerPerson: keepTourOrigin
                ? formatPartnerAmount(tourTyped.amount)
                : String(tourPersonPrice).trim().replace(",", "."),
              tourPriceCurrency: keepTourOrigin ? tourTyped.currency : tourMoneyCurrency,
              tourPricePerPersonEur: partnerAmountToEur(tourPersonPrice, tourMoneyCurrency, fxRates),
            }
          : {}),
        plate: plateNormalized || plate,
        color,
        bodyType: selectedCategory?.name || categorySlug,
        categorySlug: selectedCategory?.slug || categorySlug.trim() || undefined,
        licenseCat,
        minDriverAge: Math.max(18, Math.min(70, Number(minDriverAge) || 18)),
        minLicenseYears: Math.max(0, Math.min(10, Number(minLicenseYears) || 0)),
        pickupPlaces: pickupPayload.map((p) => ({
          ...p,
          priceEur: toEur(p.priceEur),
        })),
        mileageLimit,
        mileageKm,
        deposit: tierEur(savedDeposit),
        ...(savedDeposit.amount
          ? {
              depositEnteredAmount: savedDeposit.amount,
              depositEnteredCurrency: savedDeposit.currency,
            }
          : {}),
        pricingCurrency: isTour
          ? tourMoneyCurrency
          : isPartnerPricingCurrency(pricingCurrency)
            ? pricingCurrency
            : "EUR",
        ...(isTour
          ? {}
          : {
        pricingTiers: [
          ...tariffIntervals.map((t, i) => ({
            fromDays: t.fromDays,
            toDays: t.toDays,
            priceEur: tierEur(savedTierPins[i]),
            ...(savedTierPins[i].amount
              ? { enteredAmount: savedTierPins[i].amount, enteredCurrency: savedTierPins[i].currency }
              : {}),
          })),
          {
            fromDays: tariffPlusFromDays(tariffIntervals),
            toDays: 9999,
            priceEur: tierEur(savedTierPins[tariffIntervals.length]),
            ...(savedTierPins[tariffIntervals.length].amount
              ? {
                  enteredAmount: savedTierPins[tariffIntervals.length].amount,
                  enteredCurrency: savedTierPins[tariffIntervals.length].currency,
                }
              : {}),
          },
        ],
            }),
        cardRequired,
        ac,
        interior,
        roof: "",
        windows,
        airbags,
        steering,
        cruise,
        rearCam,
        parkingAssist,
        engineVolume,
        engineHp: "",
        tank: "",
        consumption,
        drive,
        abs,
        ebd,
        esp,
        music,
        extraOffers: pricedSelections.map((row) => {
          const service = extrasCatalog.find((item) => item.id === row.extraServiceId);
          const mandatory = Boolean(service && partnerStatusLocked(service));
          const forbidden = !mandatory && Boolean(row.forbidden);
          const enabled = mandatory || (!forbidden && Boolean(row.enabled));
          return {
            extraServiceId: row.extraServiceId,
            slug: service?.slug || undefined,
            name: service?.name || row.extraServiceId,
            enabled,
            forbidden,
            priceEur: enabled && !forbidden ? toEur(row.priceEur) : 0,
          };
        }),
      };
      const description = `<!--car-details:${JSON.stringify(details)}-->`;
      const extras = pricedSelections.map((row) => {
        const service = extrasCatalog.find((s) => s.id === row.extraServiceId);
        const mandatory = Boolean(service && partnerStatusLocked(service));
        const mandatoryFree = service ? isMandatoryFreeExtra(service) : false;
        const forbidden = !mandatory && Boolean(row.forbidden);
        const enabled = mandatory || (!forbidden && Boolean(row.enabled));
        return {
          extraServiceId: row.extraServiceId,
          enabled,
          forbidden,
          priceEur:
            mandatoryFree || forbidden || !enabled
              ? 0
              : row.priceEur === ""
                ? null
                : toEur(row.priceEur),
        };
      });
      const res = await fetch(isEdit && carId ? `/api/cars/${carId}` : "/api/cars", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          make: isTour ? tourTitleClean || make.trim() || "Tour" : make.trim(),
          model: isTour ? model.trim() || String(tourDayCount) : model.trim(),
          year: isTour ? Number(year) || new Date().getFullYear() : Number(year),
          title: isTour ? tourTitleClean : `${make.trim()} ${model.trim()} ${year}`.trim(),
          ...(isTour ? { listingKind: "tour" } : {}),
          description,
          dailyRateEur: isTour
            ? partnerAmountToEur(tourPersonPrice, tourMoneyCurrency, fxRates)
            : (() => {
            for (let i = 0; i < savedTierPins.length; i++) {
              const n = Number(tariffPrices[i]);
              if (!Number.isFinite(n) || n <= 0) continue;
              const eur = Number(savedTierPins[i].priceEur);
              if (Number.isFinite(eur)) return eur;
            }
            return 0;
          })(),
          seats: isTour ? readTourCount(tourGroupSize) || Number(seats) || 5 : Number(seats) || 5,
          doors: Number(doors) || 4,
          transmission,
          fuelType: fuel,
          photos: photosForSave(photos),
          passportFrontUrl: passportFront || undefined,
          passportBackUrl: passportBack || undefined,
          ...(isAdminReview && extrasCatalog.length === 0 ? {} : { extras }),
          ...(isTour
            ? plateNormalized
              ? { registrationNumber: plateNormalized }
              : {}
            : { registrationNumber: plateNormalized || undefined }),
          categorySlug: categorySlug.trim() || null,
          ...(isAdminReview ? { adminEdit: true, ...(opts?.publish ? { publish: true } : {}) } : {}),
          ...(isEdit
            ? {}
            : { status: mode === "internal" ? "DRAFT" : "PENDING", ...(isClone ? { clone: true } : {}) }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const apiErr =
          typeof data.error === "string"
            ? data.error
            : isEdit
              ? cc.errUpdateFailed
              : cc.errCreateFailed;
        const code = typeof data.code === "string" ? data.code : "";
        if (code === "PLATE_TAKEN" || /registration|plate/i.test(apiErr)) {
          showError(code === "PLATE_TAKEN" ? cc.errPlateTaken : apiErr, "main-info", ["plate"]);
        } else if (/photo/i.test(apiErr)) {
          showError(apiErr, "photo", ["photos"]);
        } else if (/passport|certificate/i.test(apiErr)) {
          showError(apiErr, "certificate", ["passport"]);
        } else if (/delivery|airport|NO_DELIVERY/i.test(apiErr) || code === "NO_DELIVERY") {
          showError(cc.errDeliveryPlace);
        } else if (/partner profile/i.test(apiErr)) {
          showError(apiErr, "main-info");
        } else if (code === "DB_OFFLINE" || /database unavailable/i.test(apiErr)) {
          showError(common.dbOffline);
        } else if (code === "DELIVERY_FK") {
          showError(`${cc.errUpdateFailed}. ${cc.errUpdateDelivery}`);
        } else if (code === "EXTRA_FK" || code === "FK") {
          showError(`${cc.errUpdateFailed}. ${cc.errUpdateExtra}`, "extras");
        } else if (code === "INVALID_FIELD") {
          showError(`${cc.errUpdateFailed}. ${cc.errUpdateInvalid}`);
        } else if (code === "DUPLICATE") {
          showError(`${cc.errUpdateFailed}. ${cc.errUpdateDuplicate}`);
        } else if (code === "NOT_FOUND") {
          showError(`${cc.errUpdateFailed}. ${cc.errUpdateMissing}`);
        } else {
          const headline = isEdit ? cc.errUpdateFailed : cc.errCreateFailed;
          const specific =
            apiErr &&
            apiErr !== "Failed to create car listing" &&
            apiErr !== "Failed to update listing" &&
            apiErr !== headline
              ? apiErr
              : "";
          showError(specific ? `${headline}. ${specific}` : headline);
        }
        setLoading(false);
        return false;
      }
      const adjustments = Array.isArray(data.deliveryAdjustments) ? data.deliveryAdjustments : [];
      if (adjustments.length > 0 && !isAdminReview) {
        setServerCaps(adjustments);
        setLoading(false);
        return false;
      }
      if (isAdminReview) {
        setLoading(false);
        return true;
      }
      const notice =
        data.updateNotice === "REMODERATION"
          ? cc.savedUpdateRemoderation
          : data.updateNotice === "PENDING"
            ? cc.savedUpdatePending
            : isEdit
              ? cc.savedUpdate
              : cc.savedUpdatePending;
      setSaveNotice(notice);
      window.setTimeout(() => {
        // Replace the form entry so Back returns to the prior cabinet page, not this form.
        finishAndGo(router, PARTNER_BASE);
        router.refresh();
      }, 1600);
      return true;
    } catch (err) {
      showError(err instanceof Error ? err.message : isEdit ? cc.errUpdateFailed : cc.errCreateFailed);
      setLoading(false);
      return false;
    }
  };

  const extraLabel = (service: ExtraServicePricing) =>
    localizedExtraCopy(locale, service.name || service.slug, service.nameI18n);

  const deleteListing = async () => {
    if (!carId || deleting) return;
    const confirmMsg =
      dictionary.common.delete === "წაშლა"
        ? "ნამდვილად წავშალოთ ეს განცხადება? მოქმედება შეუქცევადია."
        : dictionary.common.delete === "Удалить"
          ? "Удалить это объявление? Действие необратимо."
          : "Delete this listing permanently? This cannot be undone.";
    if (!window.confirm(confirmMsg)) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/cars/${carId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : common.saveFailed);
      finishAndGo(router, PARTNER_BASE);
      router.refresh();
    } catch (err) {
      showError(err instanceof Error ? err.message : common.saveFailed);
      setDeleting(false);
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-[70dvh] items-center justify-center bg-white">
        <RacInlineLoader
          label={locale === "ka" ? "იტვირთება…" : locale === "ru" ? "Загрузка…" : "Loading…"}
        />
      </div>
    );
  }

  const runAdminAction = async (status: "APPROVED" | "REJECTED") => {
    if (!adminReview || !carId) return;
    if (status === "REJECTED" && !adminNote.trim()) {
      setError(
        locale === "ka"
          ? "უარყოფისთვის საჭიროა კომენტარი"
          : locale === "ru"
            ? "Для отклонения нужен комментарий"
            : "A comment is required to reject",
      );
      setRejectModalOpen(true);
      return;
    }
    setAdminBusy(true);
    setError("");
    setAdminMessage("");
    try {
      if (status === "APPROVED") {
        const saved = await save("update", { publish: true });
        if (!saved) return;
      }
      const res = await fetch(`/api/cars/${encodeURIComponent(carId)}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(status === "REJECTED" ? { rejectionNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed");
      setRejectModalOpen(false);
      setAdminMessage(
        status === "APPROVED"
          ? uiText(locale, "Listing approved", "განცხადება დამტკიცებულია", "Объявление одобрено")
          : uiText(
              locale,
              "Listing rejected",
              "განცხადება უარყოფილია — პარტნიორს გაეგზავნა შეტყობინება",
              "Объявление отклонено — партнёру отправлено сообщение",
            ),
      );
      // Do not history.back() — that restores a stale moderation queue. Replace with a
      // fresh listings URL and mark this car cleared so it disappears immediately.
      rememberClearedListing(carId);
      requestAdminUnreadRefresh();
      finishAndGo(router, moderationListingsHrefAfterDecision(adminReview.backHref, carId));
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      setError(
        !raw || raw === "Failed" || /failed to fetch|load failed|networkerror|network request failed/i.test(raw)
          ? uiText(
              locale,
              "Could not save the decision. Try again.",
              "გადაწყვეტილება ვერ შეინახა. სცადეთ თავიდან.",
              "Не удалось сохранить решение. Попробуйте снова.",
            )
          : raw,
      );
    } finally {
      setAdminBusy(false);
    }
  };

  const shownError =
    error && /failed to fetch|load failed|networkerror|network request failed/i.test(error)
      ? uiText(
          locale,
          "Could not reach the server. Check the connection and try again.",
          "სერვერთან კავშირი ვერ მოხერხდა. შეამოწმეთ ინტერნეტი და სცადეთ თავიდან.",
          "Не удалось связаться с сервером. Проверьте интернет и попробуйте снова.",
        )
      : error;

  const mainInfoChanged =
    isChanged("make") ||
    isChanged("model") ||
    isChanged("color") ||
    isChanged("bodyType") ||
    isChanged("categorySlug") ||
    isChanged("registration") ||
    isChanged("year") ||
    isChanged("licenseCat") ||
    isChanged("minDriverAge") ||
    isChanged("minLicenseYears");

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-clip">
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={CREATE_AUTO_BACKDROP_URL}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b1f4b]/55 via-[#1A3B5D]/35 to-[#0b1f4b]/25" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(24,120,196,0.18),_transparent_60%)]" />
      </div>

      <header
        className={cn("sticky z-40 border-b backdrop-blur-md", isAdminReview ? "top-0" : "top-12")}
        style={{
          backgroundColor: awaitingAdminModeration ? HEADER_BAND_ALERT : HEADER_BAND,
          borderColor: awaitingAdminModeration ? HEADER_BORDER_ALERT : HEADER_BORDER,
          color: awaitingAdminModeration ? HEADER_TEXT_ALERT : HEADER_TEXT,
        }}
      >
        {isAdminReview && adminReview ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-black/10 px-3 py-2 sm:px-5">
            <button
              type="button"
              onClick={() => navigateBack(router, adminReview.backHref)}
              className="rounded bg-white/50 px-2 py-0.5 text-xs font-bold"
            >
              {adminReview.backLabel}
            </button>
            <p className="text-sm font-extrabold">
              {uiText(locale, "Listing moderation", "განცხადების მოდერაცია", "Модерация объявления")}
            </p>
            {isNewListing ? (
              <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                {locale === "ka" ? "ახალი განცხადება" : locale === "ru" ? "Новое объявление" : "New listing"}
                {fieldChanges.size > 0 ? ` · ${fieldChanges.size}` : ""}
              </span>
            ) : isRemoderation ? (
              <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950">
                {locale === "ka"
                  ? "კორექტირება"
                  : locale === "ru"
                    ? "Корректировка"
                    : "Correction"}
                {fieldChanges.size > 0 ? ` · ${fieldChanges.size}` : ""}
              </span>
            ) : null}
          </div>
        ) : null}
        {isClone ? (
          <p className="px-3 py-2 text-xs font-semibold leading-snug sm:px-5">
            {uiText(
              locale,
              "This is a copy. Change the registration number, then add it as a new listing. A draft cannot be saved.",
              "ეს ასლია. შეცვალეთ სახელმწიფო ნომერი და დაამატეთ ახალ განცხადებად. დრაფტად შენახვა შეუძლებელია.",
              "Это копия. Измените госномер и добавьте как новое объявление. Черновик сохранить нельзя.",
            )}
          </p>
        ) : null}
        <nav
          className={cn(
            "mx-auto flex w-full gap-0.5 overflow-x-auto px-2 py-0.5 text-[11px] font-semibold sm:px-4 lg:px-6",
            CONTENT_MAX,
          )}
          aria-label={dictionary.calendar.addCar}
        >
          {visibleSections.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollTo(id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded px-2.5 py-2 whitespace-nowrap",
                activeSection === id
                  ? "underline decoration-2 underline-offset-2"
                  : "opacity-65 hover:bg-black/5 hover:opacity-100",
              )}
              style={
                activeSection === id
                  ? {
                      backgroundColor: awaitingAdminModeration
                        ? "rgba(185, 28, 28, 0.12)"
                        : "rgba(40,167,69,0.14)",
                      color: awaitingAdminModeration ? HEADER_TEXT_ALERT : HEADER_TEXT,
                    }
                  : undefined
              }
            >
              {sectionLabel(id)}
            </button>
          ))}
        </nav>
      </header>

      <div
        className={cn(
          "relative z-10 mx-auto w-full flex-1 px-2 py-2 sm:px-3",
          isAdminReview ? "pb-44" : "pb-28",
          CONTENT_MAX,
        )}
      >
        <div
          className={cn(
            "space-y-2.5 rounded-xl border px-3 py-3 shadow-[0_12px_40px_rgba(11,31,75,0.18)] backdrop-blur-sm sm:px-4 lg:px-5 lg:py-4",
            awaitingAdminModeration
              ? "border-red-500 bg-red-50"
              : "border-white/50 bg-white/95",
          )}
        >
        {shownError ? <div className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{shownError}</div> : null}
        {saveNotice ? (
          <div className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{saveNotice}</div>
        ) : null}
        {awaitingAdminModeration ? (
          <div className="rounded-lg border border-red-600 bg-red-100 px-4 py-3 text-sm font-extrabold text-red-950">
            {isNewListing
                ? fieldChanges.size > 0
                  ? locale === "ka"
                    ? `ახალი განცხადება — პარტნიორმა განაახლა ${fieldChanges.size} ველი. გაწითლებული ადგილები მონიშნავს ცვლილებებს.`
                    : locale === "ru"
                      ? `Новое объявление — партнёр обновил ${fieldChanges.size} пол(ей). Красным отмечены изменения.`
                      : `New listing — the partner updated ${fieldChanges.size} field(s). Red highlights show what changed.`
                  : locale === "ka"
                    ? "ეს არის ახალი განცხადება — პარტნიორი პირველად აგზავნის მოდერაციაზე."
                    : locale === "ru"
                      ? "Это новое объявление — партнёр отправляет его на модерацию впервые."
                      : "This is a new listing — the partner is submitting it for moderation for the first time."
                : fieldChanges.size > 0
                  ? locale === "ka"
                    ? `კორექტირება ძველ განცხადებაში — ${fieldChanges.size} ველი შეცვლილია. გაწითლებული ადგილები მონიშნავს ცვლილებებს.`
                    : locale === "ru"
                      ? `Корректировка существующего объявления — изменено полей: ${fieldChanges.size}. Красным отмечены изменения.`
                      : `Correction to an existing listing — ${fieldChanges.size} field(s) changed. Red highlights show what the partner updated.`
                  : locale === "ka"
                    ? "განცხადება გაგზავნილია მოდერაციაზე."
                    : locale === "ru"
                      ? "Объявление отправлено на модерацию."
                      : "This listing was sent for moderation."}
            {isChanged("extras") && changePrev("extras") ? (
              <p className="mt-2 whitespace-pre-wrap text-sm font-semibold">
                {formatExtrasChange(changePrev("extras") || "", locale)}
              </p>
            ) : null}
            <p className="mt-2 text-sm font-semibold">
              {locale === "ka"
                ? "შეგიძლიათ შეასწოროთ ველები ამ ფანჯრებში. თანხმობის შემდეგ შესწორებული განცხადება მაშინვე ჩნდება საიტზე."
                : locale === "ru"
                  ? "Можно исправить поля в этих разделах и затем нажать «Одобрить» — будет одобрено уже исправленное объявление."
                  : "You can correct the fields in these sections, then approve the updated listing."}
            </p>
          </div>
        ) : null}

        <SectionCard
          id="main-info"
          title={sectionLabel("main-info")}
          changed={mainInfoChanged}
          invalid={
            isTour
              ? fieldInvalid("tourTitle")
              : fieldInvalid("make") ||
                fieldInvalid("model") ||
                fieldInvalid("color") ||
                fieldInvalid("bodyType") ||
                fieldInvalid("plate")
          }
        >
          {isTour ? (
            <TourMainInfoSection
              locale={locale}
              title={tourTitle}
              days={tourDays}
              onTitleChange={setTourTitle}
              onDaysChange={setTourDays}
              titleInvalid={fieldInvalid("tourTitle")}
            />
          ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <Field
              label={cc.brand}
              required
              className="order-1"
              invalid={fieldInvalid("make")}
              changed={isChanged("make")}
              previous={changePrev("make")}
            >
              <select
                className={cn(inputClass, fieldInvalid("make") && "border-red-500 ring-2 ring-red-200")}
                value={make}
                onChange={(e) => onBrandChange(e.target.value)}
                required
              >
                <option value="">{cc.selectBrand}</option>
                {brandOptions.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={cc.bodyColor}
              required
              className="order-3 sm:order-2"
              invalid={fieldInvalid("color")}
              changed={isChanged("color")}
              previous={changePrev("color")}
            >
              <select
                className={cn(
                  inputClass,
                  "text-base sm:text-xs",
                  fieldInvalid("color") && "border-red-500 ring-2 ring-red-200",
                )}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                required
              >
                <option value="">{common.select}</option>
                {CAR_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {carColorLabel(locale, c)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={cc.model}
              required
              className="order-2 sm:order-3"
              invalid={fieldInvalid("model")}
              changed={isChanged("model")}
              previous={changePrev("model")}
            >
              <select
                className={cn(inputClass, fieldInvalid("model") && "border-red-500 ring-2 ring-red-200")}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                disabled={!make}
              >
                <option value="">{make ? cc.selectModel : cc.selectModelFirst}</option>
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={cc.bodyType}
              required
              className="order-4"
              invalid={fieldInvalid("bodyType")}
              changed={isChanged("bodyType") || isChanged("categorySlug")}
              previous={changePrev("bodyType") || changePrev("categorySlug")}
            >
              <select
                className={cn(inputClass, fieldInvalid("bodyType") && "border-red-500 ring-2 ring-red-200")}
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                required
              >
                <option value="">{common.select}</option>
                {categoryOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
                {categorySlug &&
                !categoryOptions.some((c) => c.slug === categorySlug || c.name === categorySlug) ? (
                  <option value={categorySlug}>{categorySlug}</option>
                ) : null}
              </select>
            </Field>
            <div className="order-5 grid min-w-0 grid-cols-2 gap-2">
              <Field
                label={cc.registration}
                required
                invalid={fieldInvalid("plate")}
                changed={isChanged("registration")}
                previous={changePrev("registration")}
              >
                <input
                  className={cn(inputClass, fieldInvalid("plate") && "border-red-500 ring-2 ring-red-200")}
                  value={plate}
                  onChange={(e) => setPlate(sanitizeRegistrationInput(e.target.value))}
                  placeholder="AA123BB"
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="text"
                  lang="en"
                  required
                />
              </Field>
              <Field
                label={cc.year}
                required
                invalid={fieldInvalid("year")}
                changed={isChanged("year")}
                previous={changePrev("year")}
              >
                <select
                  className={cn(inputClass, fieldInvalid("year") && "border-red-500 ring-2 ring-red-200")}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field
              label={cc.licenseCat}
              className="order-6"
              changed={isChanged("licenseCat")}
              previous={changePrev("licenseCat")}
            >
              <select
                className={inputClass}
                value={licenseCat}
                onChange={(e) => setLicenseCat(e.target.value)}
              >
                {["A", "B", "C", "D"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <div className="order-7 grid gap-3 sm:grid-cols-2">
              <Field
                label={cc.minDriverAge}
                changed={isChanged("minDriverAge")}
                previous={changePrev("minDriverAge")}
              >
                <select
                  className={inputClass}
                  value={minDriverAge}
                  onChange={(e) => setMinDriverAge(e.target.value)}
                >
                  {Array.from({ length: 53 }, (_, i) => String(i + 18)).map((age) => (
                    <option key={age} value={age}>
                      {age}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label={cc.minLicenseYears}
                changed={isChanged("minLicenseYears")}
                previous={changePrev("minLicenseYears")}
              >
                <select
                  className={inputClass}
                  value={minLicenseYears}
                  onChange={(e) => setMinLicenseYears(e.target.value)}
                >
                  {Array.from({ length: 11 }, (_, i) => String(i)).map((years) => (
                    <option key={years} value={years}>
                      {years === "10" ? "10+" : years}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
          )}
        </SectionCard>

        {isTour ? (
          <SectionCard id="itinerary" title={sectionLabel("itinerary")}>
            <TourItinerarySection
              locale={locale}
              days={itinerary}
              summary={tourSummary}
              maxDays={Math.max(1, Math.min(30, Number(tourDays) || 1))}
              onDaysChange={setItinerary}
              onSummaryChange={setTourSummary}
            />
          </SectionCard>
        ) : null}

        {isTour ? (
          <SectionCard
            id="pricing"
            title={sectionLabel("pricing")}
            invalid={fieldInvalid("tour-price") || fieldInvalid("tour-group") || fieldInvalid("tour-min")}
          >
            <TourGroupPriceSection
              locale={locale}
              groupSize={tourGroupSize}
              minPeople={tourMinPeople}
              price={tourPersonPrice}
              currencySymbol={tourMoneySymbol}
              onGroupSizeChange={setTourGroupSize}
              onMinPeopleChange={setTourMinPeople}
              onPriceChange={(value) => {
                const next = sanitizeMoneyDraft(value);
                markTypedPartnerAmount(next, tourMoneyCurrency);
                setTourPersonPrice(next);
              }}
              groupInvalid={fieldInvalid("tour-group")}
              minInvalid={fieldInvalid("tour-min")}
              priceInvalid={fieldInvalid("tour-price")}
            />
          </SectionCard>
        ) : null}

        {!isTour ? (
        <SectionCard
          id="pricing"
          title={cc.sections.pricing}
          invalid={fieldInvalid("season-price") || fieldInvalid("tariff-0")}
          changed={
            isChanged("pricingTiers") ||
            isChanged("dailyRateEur") ||
            isChanged("deposit") ||
            [...fieldChanges.keys()].some((k) => k.startsWith("tier:"))
          }
        >
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${tariffIntervals.length + 1}, minmax(0, 1fr))`,
            }}
          >
            {tariffIntervals.map((tier, index) => (
              <Field
                key={`${tier.fromDays}-${tier.toDays}-${index}`}
                label={`${tier.fromDays}–${tier.toDays} ${cc.daysRange}`}
                required={index === 0}
                invalid={fieldInvalid(`tariff-${index}`)}
              >
                <MoneyInput
                  symbol={moneySymbol}
                  value={tariffPrices[index] ?? ""}
                  invalid={fieldInvalid(`tariff-${index}`)}
                  onChange={(v) => writeTierPin(index, v)}
                />
              </Field>
            ))}
            <Field
              label={cc.daysPlus.replace("{n}", String(tariffPlusFromDays(tariffIntervals)))}
              invalid={fieldInvalid(`tariff-${tariffIntervals.length}`)}
            >
              <MoneyInput
                symbol={moneySymbol}
                value={tariffPrices[tariffIntervals.length] ?? ""}
                invalid={fieldInvalid(`tariff-${tariffIntervals.length}`)}
                onChange={(v) => writeTierPin(tariffIntervals.length, v)}
              />
            </Field>
          </div>

          <div id="price" className="scroll-mt-40" aria-hidden />
        </SectionCard>
        ) : null}

        {isTour ? (
          <SectionCard
            id="photo"
            title={cc.sections.photo}
            invalid={fieldInvalid("photos")}
            changed={isChanged("photos")}
          >
            <PartnerCarPhotoGallery
              photos={photos}
              onChange={setPhotos}
              uploading={uploading}
              onUploadFiles={onGalleryFiles}
              invalid={fieldInvalid("photos")}
              accentColor={ACCENT_GREEN}
              slotCount={photoLimits.max}
              showCoverBadge
              labels={{
                upload: cc.selectFiles,
                uploading: cc.uploading,
                remove: cc.removeFile,
                cover: cc.cover,
                formats: cc.photoFormatsTour
                  .replace("{n}", String(photoLimits.min))
                  .replace("{max}", String(photoLimits.max)),
              }}
            />
          </SectionCard>
        ) : null}

        {!isTour ? (
        <>
        {!isAdminReview ? (
          <SectionCard id="ical-import" title={integrationCopy(locale).icalLabel}>
            {carId ? (
              <CarIcalImport carId={carId} showLabel={false} />
            ) : (
              <p className="text-xs text-slate-500">{integrationCopy(locale).saveCarFirst}</p>
            )}
          </SectionCard>
        ) : null}

        <SectionCard id="mileage" title={cc.sections.mileage}>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input type="checkbox" checked={mileageLimit} onChange={(e) => setMileageLimit(e.target.checked)} />
            {cc.mileageLimit}
          </label>
          {mileageLimit ? (
            <div className="mt-3 max-w-xs">
              <Field label={cc.kmPerDay}>
                <input className={inputClass} value={mileageKm} onChange={(e) => setMileageKm(e.target.value)} />
              </Field>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard id="deposit" title={cc.sections.deposit}>
          <div className="mb-1 grid gap-2 sm:grid-cols-2">
            <Field label={`${cc.deposit}`} invalid={fieldInvalid("deposit")}>
              <MoneyInput
                symbol={moneySymbol}
                value={deposit}
                onChange={(v) => writeDepositPin(v)}
                invalid={fieldInvalid("deposit")}
              />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input type="checkbox" checked={cardRequired} onChange={(e) => setCardRequired(e.target.checked)} />
            {cc.cardRequired}
          </label>
        </SectionCard>

        <SectionCard
          id="extras"
          title={knownText(locale, cc.sections.extras)}
          changed={isChanged("extras")}
        >
          {!extrasReady ? (
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-md border border-slate-200 bg-slate-100" />
              ))}
            </div>
          ) : extrasCatalog.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-500">
              {cc.extrasEmpty}
            </p>
          ) : (
            <>
            {(() => {
              const sorted = [...extrasCatalog]
                .filter((service) => {
                  if (service.isActive === false) return false;
                  if (partnerStatusLocked(service)) return true;
                  const row = extraSelections.find((s) => s.extraServiceId === service.id);
                  // Partner listing form hides Off; admin remodeation keeps it visible as გამორთული.
                  if (!isAdminReview && row && !row.forbidden && !row.enabled) return false;
                  return true;
                })
                .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
              const insuranceServices = sorted.filter((service) => isListingInsuranceService(service));
              const otherServices = sorted.filter((service) => !isListingInsuranceService(service));
              const offerCard = (service: ExtraServicePricing, variant: "insurance" | "light" | "desktop") => {
                const row = extraSelections.find((s) => s.extraServiceId === service.id);
                const mandatory = partnerStatusLocked(service);
                const forbidden = !mandatory && Boolean(row?.forbidden);
                const enabled = mandatory || (!forbidden && Boolean(row?.enabled));
                const off = !mandatory && !forbidden && !Boolean(row?.enabled);
                const priceNum = Number(row?.priceEur);
                const isFree =
                  isMandatoryFreeExtra(service) ||
                  forbidden ||
                  !Number.isFinite(priceNum) ||
                  priceNum <= 0;
                const setOffer = (next: "on" | "forbidden" | "off") => {
                  setExtraSelections((prev) =>
                    prev.map((p) =>
                      p.extraServiceId === service.id
                        ? {
                            ...p,
                            enabled: next === "on" || next === "forbidden",
                            forbidden: next === "forbidden",
                            priceEur: next === "forbidden" ? "0" : p.priceEur,
                          }
                        : p,
                    ),
                  );
                };
                const price = (
                  <span className={variant === "desktop" ? "md:whitespace-nowrap md:text-[10px]" : "shrink-0 text-xs"}>
                    {variant !== "light" ? `${knownText(locale, cc.extrasPricePerDay)}: ` : null}
                    {forbidden || off ? (
                      <span className="font-bold text-slate-400">—</span>
                    ) : isFree ? (
                      <span className="font-bold text-emerald-800">{knownText(locale, cc.free)}</span>
                    ) : (
                      <span className="font-bold text-[#0b1f4b]">
                        {Number(row?.priceEur || 0).toFixed(2)}
                        {moneySymbol}
                      </span>
                    )}
                  </span>
                );
                const fullCoverActive = resolveCheckoutSlot(service) === "full" && enabled && !forbidden;
                const priceEditor = fullCoverPriceEdit?.id === service.id ? fullCoverPriceEdit : null;
                const editingPrice = priceEditor ? priceEditor.editing : fullCoverActive && isFree;
                const lockedAmount = Number.isFinite(priceNum) && priceNum > 0 ? priceNum.toFixed(2) : "";
                const priceDraft = editingPrice ? (priceEditor?.draft ?? "") : lockedAmount;
                const saveFullCoverPrice = () => {
                  const raw = priceDraft.trim().replace(",", ".");
                  const n = Number(raw);
                  if (!raw || !Number.isFinite(n) || n < 0) {
                    setFullCoverPriceEdit({
                      id: service.id,
                      draft: priceDraft,
                      editing: true,
                      saved: false,
                      invalid: true,
                    });
                    return;
                  }
                  const amount = n.toFixed(2);
                  markTypedPartnerAmount(amount, pricingCurrency);
                  saveEnteredPartnerAmount(amount, pricingCurrency, fxRates);
                  setExtraSelections((prev) =>
                    prev.map((p) => (p.extraServiceId === service.id ? { ...p, priceEur: amount } : p)),
                  );
                  setFullCoverPriceEdit({
                    id: service.id,
                    draft: amount,
                    editing: false,
                    saved: true,
                    invalid: false,
                  });
                };
                const fullCoverPrice = fullCoverActive ? (
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      {knownText(locale, cc.extrasPricePerDay)}
                    </span>
                    <input
                      value={priceDraft}
                      disabled={!editingPrice}
                      inputMode="decimal"
                      aria-label={knownText(locale, cc.extrasPricePerDay)}
                      onChange={(e) =>
                        setFullCoverPriceEdit({
                          id: service.id,
                          draft: sanitizeMoneyDraft(e.target.value),
                          editing: true,
                          saved: false,
                          invalid: false,
                        })
                      }
                      className={cn(
                        "h-10 w-24 rounded-md border bg-white px-2 text-base font-semibold text-[#0b1f4b] outline-none focus:border-[#5b4a8a] disabled:bg-white/80 md:h-9 md:text-sm",
                        priceEditor?.invalid ? "border-red-500" : "border-[#c5ced8]",
                      )}
                    />
                    <span className="text-sm font-bold text-[#0b1f4b]">{moneySymbol}</span>
                    <button
                      type="button"
                      disabled={!editingPrice}
                      onClick={saveFullCoverPrice}
                      className="inline-flex min-h-10 items-center justify-center rounded bg-[#28a745] px-3 text-sm font-bold text-white disabled:opacity-40 md:min-h-9"
                    >
                      {common.save}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFullCoverPriceEdit({
                          id: service.id,
                          draft: lockedAmount,
                          editing: true,
                          saved: false,
                          invalid: false,
                        })
                      }
                      className="inline-flex min-h-10 items-center justify-center rounded border border-[#0b1f4b] bg-white px-3 text-sm font-bold text-[#0b1f4b] md:min-h-9"
                    >
                      {knownText(locale, cc.fullCoverPriceEdit)}
                    </button>
                    {priceEditor?.saved && !editingPrice ? (
                      <span className="text-xs font-semibold text-emerald-800">
                        {knownText(locale, cc.fullCoverPriceSaved)}
                      </span>
                    ) : null}
                  </div>
                ) : null;
                const buttons = (
                  <div className={cn(variant === "desktop" ? "flex flex-wrap items-center gap-2 md:justify-end md:gap-1" : "grid grid-cols-3 gap-1")}>
                    {(
                      [
                        ["on", knownText(locale, cc.enabled), enabled && !forbidden],
                        ["forbidden", knownText(locale, cc.forbidden), forbidden],
                        ["off", knownText(locale, cc.disabled), off],
                      ] as const
                    ).map(([mode, label, active]) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={mandatory}
                        title={mandatory ? knownText(locale, cc.mandatory) : undefined}
                        onClick={() => setOffer(mode === "on" ? "on" : mode === "forbidden" ? "forbidden" : "off")}
                        className={cn(
                          "inline-flex items-center justify-center rounded border font-bold leading-tight disabled:cursor-not-allowed",
                          mandatory && !active && "opacity-40",
                          variant === "desktop"
                            ? "min-h-11 px-3 text-xs uppercase tracking-wide md:min-h-0 md:px-1 md:py-0.5 md:text-[8px]"
                            : "min-h-10 px-1 text-[11px]",
                          variant === "light"
                            ? active
                              ? mode === "on"
                                ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                                : mode === "forbidden"
                                  ? "border-red-200 bg-red-50 text-red-700"
                                  : "border-slate-300 bg-slate-100 text-slate-700"
                              : "border-slate-200 bg-white text-slate-500"
                            : active
                              ? mode === "on"
                                ? "border-[#28a745] bg-[#28a745] text-white"
                                : mode === "forbidden"
                                  ? "border-red-500 bg-red-600 text-white"
                                  : "border-slate-600 bg-slate-600 text-white"
                              : mode === "on"
                                ? "border-emerald-200 text-emerald-700"
                                : mode === "forbidden"
                                  ? "border-red-200 text-red-600"
                                  : "border-slate-200 text-slate-600",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                );
                if (variant === "light") {
                  return (
                    <div
                      key={service.id}
                      className={cn(
                        "rounded-md border px-2 py-1",
                        forbidden
                          ? "border-red-300 bg-red-50"
                          : off
                            ? "border-slate-300 bg-slate-100"
                            : "border-slate-200 bg-[#f8fafc]",
                      )}
                    >
                      <div className="flex items-center gap-2 py-0.5">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                          {extraLabel(service)}
                        </p>
                        {mandatory ? (
                          <span className="shrink-0 text-[10px] font-bold text-emerald-700">
                            {knownText(locale, cc.mandatory)}
                          </span>
                        ) : null}
                        {fullCoverPrice ? null : price}
                      </div>
                      {fullCoverPrice}
                      {buttons}
                    </div>
                  );
                }
                return (
                  <div
                    key={service.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg border px-3 py-2.5 shadow-sm md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-x-2 md:rounded md:px-2 md:py-1 md:text-xs md:shadow-none",
                      forbidden
                        ? "border-red-400 bg-red-50/70 ring-1 ring-red-200"
                        : enabled
                          ? "border-[#60d1a6] bg-[#bbf2d5]/70 ring-1 ring-[#60d1a6]/40"
                          : "border-slate-300 bg-slate-50",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold leading-snug text-slate-900 md:truncate md:text-[11px] md:leading-tight">
                        {extraLabel(service)}
                      </p>
                      {mandatory ? (
                        <p className="text-xs font-bold leading-tight text-emerald-800 md:truncate md:text-[9px]">
                          {knownText(locale, cc.mandatory)}
                        </p>
                      ) : null}
                      {fullCoverPrice ?? (
                        <p className="mt-0.5 text-xs font-semibold text-slate-600">{price}</p>
                      )}
                    </div>
                    {buttons}
                  </div>
                );
              };
              return (
                <>
                  <div className="flex flex-col gap-1 md:hidden">
                    {insuranceServices.length > 0 ? (
                      <p className="px-0.5 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                        {knownText(locale, cc.sections.insurance)}
                      </p>
                    ) : null}
                    {insuranceServices.map((service) => offerCard(service, "insurance"))}
                    {insuranceServices.length > 0 && otherServices.length > 0 ? (
                      <p className="px-0.5 pt-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                        {knownText(locale, cc.sections.extras)}
                      </p>
                    ) : null}
                    {otherServices.map((service) => offerCard(service, "light"))}
                  </div>
                  <div className="hidden md:block">
                    {insuranceServices.length > 0 ? (
                      <p id="listing-insurance-services" className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                        {knownText(locale, cc.sections.insurance)}
                      </p>
                    ) : null}
                    <div className="grid grid-cols-2 gap-1.5">
                      {insuranceServices.map((service) => offerCard(service, "desktop"))}
                    </div>
                    {otherServices.length > 0 ? (
                      <p className="mb-1 mt-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                        {knownText(locale, cc.sections.extras)}
                      </p>
                    ) : null}
                    <div className="grid grid-cols-2 gap-1.5">
                      {otherServices.map((service) => offerCard(service, "desktop"))}
                    </div>
                  </div>
                </>
              );
            })()}
            </>
          )}
        </SectionCard>

        <SectionCard
          id="specs"
          title={cc.sections.specs}
          invalid={
            fieldInvalid("engineVolume") ||
            fieldInvalid("consumption") ||
            fieldInvalid("drive")
          }
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{cc.general}</p>
              <Field label={cc.seats}>
                <select className={inputClass} value={seats} onChange={(e) => setSeats(e.target.value)}>
                  {[2, 4, 5, 6, 7, 8, 9].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={cc.doors}>
                <select className={inputClass} value={doors} onChange={(e) => setDoors(e.target.value)}>
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={cc.airConditioning}>
                <select className={inputClass} value={ac} onChange={(e) => setAc(e.target.value)}>
                  {["Air Conditioning", "Climate Control", "None"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={cc.interior}>
                <select className={inputClass} value={interior} onChange={(e) => setInterior(e.target.value)}>
                  {["Fabric", "Leather", "Combined"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={cc.poweredWindows}>
                <select className={inputClass} value={windows} onChange={(e) => setWindows(e.target.value)}>
                  {["none", "front", "all"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={cc.airbags}>
                <select className={inputClass} value={airbags} onChange={(e) => setAirbags(e.target.value)}>
                  {["0", "2", "4", "6", "8+"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={cc.steeringSide}>
                <select className={inputClass} value={steering} onChange={(e) => setSteering(e.target.value)}>
                  {["left", "right"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <div className="space-y-0.5 pt-0.5">
                {[
                  [cc.cruiseControl, cruise, setCruise],
                  [cc.rearViewCamera, rearCam, setRearCam],
                  [cc.parkingAssist, parkingAssist, setParkingAssist],
                ].map(([label, val, setVal]) => (
                  <label key={label as string} className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={val as boolean}
                      onChange={(e) => (setVal as (v: boolean) => void)(e.target.checked)}
                    />
                    {label as string}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{cc.engine}</p>
              <Field label={cc.fuel} required>
                <select className={inputClass} value={fuel} onChange={(e) => setFuel(e.target.value)}>
                  {["PETROL", "DIESEL", "HYBRID", "ELECTRIC", "LPG"].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={cc.engineVolume} required invalid={fieldInvalid("engineVolume")}>
                <input className={inputClass} value={engineVolume} onChange={(e) => setEngineVolume(e.target.value)} />
              </Field>
              <Field label={cc.fuelConsumption} required invalid={fieldInvalid("consumption")}>
                <input className={inputClass} value={consumption} onChange={(e) => setConsumption(e.target.value)} />
              </Field>
              <p className="pt-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">{cc.chassis}</p>
              <Field label={cc.transmission} required>
                <select className={inputClass} value={transmission} onChange={(e) => setTransmission(e.target.value)}>
                  <option value="AUTOMATIC">{cc.automatic}</option>
                  <option value="MANUAL">{cc.manual}</option>
                </select>
              </Field>
              <Field label={cc.drive} required invalid={fieldInvalid("drive")}>
                <select className={inputClass} value={drive} onChange={(e) => setDrive(e.target.value)}>
                  <option value="">{common.select}</option>
                  <option value="4x4">4x4</option>
                  <option value="2WD">2WD</option>
                </select>
              </Field>
              <div className="space-y-0.5 pt-0.5">
                {[
                  ["ABS", abs, setAbs],
                  ["EBD", ebd, setEbd],
                  ["ESP", esp, setEsp],
                ].map(([label, val, setVal]) => (
                  <label key={label as string} className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={val as boolean}
                      onChange={(e) => (setVal as (v: boolean) => void)(e.target.checked)}
                    />
                    {label as string}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard id="music" title={cc.sections.music}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MUSIC_OPTIONS.map((item) => (
              <label key={item} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <input type="checkbox" checked={music.includes(item)} onChange={() => toggleMusic(item)} />
                {item}
              </label>
            ))}
          </div>
        </SectionCard>

        {!isTour ? (
          <SectionCard
            id="photo"
            title={cc.sections.photo}
            invalid={fieldInvalid("photos")}
            changed={isChanged("photos")}
          >
            <PartnerCarPhotoGallery
              photos={photos}
              onChange={setPhotos}
              uploading={uploading}
              onUploadFiles={onGalleryFiles}
              invalid={fieldInvalid("photos")}
              accentColor={ACCENT_GREEN}
              slotCount={photoLimits.max}
              showCoverBadge={false}
              labels={{
                upload: cc.selectFiles,
                uploading: cc.uploading,
                remove: cc.removeFile,
                cover: cc.cover,
                formats: cc.photoFormats.replace("{n}", String(photoLimits.min)),
              }}
            />
          </SectionCard>
        ) : null}

        <SectionCard
          id="certificate"
          title={cc.sections.certificate}
          invalid={
            fieldInvalid("passport") ||
            fieldInvalid("passport-front") ||
            fieldInvalid("passport-back")
          }
          changed={isChanged("passport")}
        >
          <p className="mb-1.5 text-xs text-slate-500">{cc.certPrivate}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div
              className={cn(
                "rounded-lg border bg-slate-50 p-3 text-center text-xs",
                fieldInvalid("passport-front") && "border-red-500 bg-red-50 ring-2 ring-red-200",
              )}
            >
              <p className="mb-0.5 text-[11px] font-semibold">{cc.front}</p>
              {passportFront ? (
                <>
                  <DocThumb
                    url={passportFront}
                    onOpen={() => setDocPreview({ url: passportFront, side: "front" })}
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => passportFrontRef.current?.click()}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-60"
                      style={{ backgroundColor: ACCENT_GREEN }}
                      title={cc.selectFront}
                    >
                      <UploadCloud className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassportFront("")}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700"
                    >
                      {cc.removeFile}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-400">{cc.notUploaded}</p>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => passportFrontRef.current?.click()}
                    className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-full text-white disabled:opacity-60"
                    style={{ backgroundColor: ACCENT_GREEN }}
                    title={cc.selectFront}
                  >
                    <UploadCloud className="h-4 w-4" />
                  </button>
                </>
              )}
              <input
                ref={passportFrontRef}
                type="file"
                accept={PASSPORT_ACCEPT}
                className="hidden"
                onChange={(e) => void onPassportSide("front", e.target.files)}
              />
            </div>
            <div
              className={cn(
                "rounded-lg border bg-slate-50 p-3 text-center text-xs",
                fieldInvalid("passport-back") && "border-red-500 bg-red-50 ring-2 ring-red-200",
              )}
            >
              <p className="mb-0.5 text-[11px] font-semibold">{cc.back}</p>
              {passportBack ? (
                <>
                  <DocThumb
                    url={passportBack}
                    onOpen={() => setDocPreview({ url: passportBack, side: "back" })}
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => passportBackRef.current?.click()}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-60"
                      style={{ backgroundColor: ACCENT_GREEN }}
                      title={cc.selectBack}
                    >
                      <UploadCloud className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassportBack("")}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700"
                    >
                      {cc.removeFile}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-400">{cc.notUploaded}</p>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => passportBackRef.current?.click()}
                    className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-full text-white disabled:opacity-60"
                    style={{ backgroundColor: ACCENT_GREEN }}
                    title={cc.selectBack}
                  >
                    <UploadCloud className="h-4 w-4" />
                  </button>
                </>
              )}
              <input
                ref={passportBackRef}
                type="file"
                accept={PASSPORT_ACCEPT}
                className="hidden"
                onChange={(e) => void onPassportSide("back", e.target.files)}
              />
            </div>
          </div>
        </SectionCard>
        </>
        ) : null}
        </div>
      </div>

      <footer
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 border-t px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 lg:px-8",
          isAdminReview && "pointer-events-auto",
        )}
        style={{
          backgroundColor: awaitingAdminModeration ? HEADER_BAND_ALERT : HEADER_BAND,
          borderColor: awaitingAdminModeration ? HEADER_BORDER_ALERT : HEADER_BORDER,
          color: awaitingAdminModeration ? HEADER_TEXT_ALERT : HEADER_TEXT,
        }}
      >
        <div className={cn("mx-auto w-full", CONTENT_MAX)}>
          {shownError ? (
            <div className="mb-2 rounded-md bg-red-500/95 px-3 py-2 text-sm font-semibold text-white">{shownError}</div>
          ) : null}
          {saveNotice ? (
            <div className="mb-2 rounded-md bg-emerald-600/95 px-3 py-2 text-sm font-semibold text-white">{saveNotice}</div>
          ) : null}
          {adminMessage ? (
            <div className="mb-2 rounded-md bg-emerald-600/95 px-3 py-2 text-sm font-semibold text-white">
              {adminMessage}
            </div>
          ) : null}
          {isAdminReview && adminReview ? (
            <div className="space-y-2">
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 sm:text-sm"
                placeholder={uiText(
                  locale,
                  "Comment for partner (required when rejecting)…",
                  "კომენტარი პარტნიორისთვის (უარყოფისას სავალდებულო)…",
                  "Комментарий для партнёра (обязателен при отклонении)…",
                )}
              />
              <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  disabled={adminBusy || loading}
                  onClick={() => void runAdminAction("APPROVED")}
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-green-600 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-60 sm:px-4"
                >
                  {loading
                    ? uiText(locale, "Saving…", "ინახება…", "Сохранение…")
                    : uiText(locale, "Approve", "თანხმობა", "Одобрить")}
                </button>
                <button
                  type="button"
                  disabled={adminBusy || loading}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex min-h-10 items-center justify-center rounded-md bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-60 sm:px-4"
                >
                  {uiText(locale, "Reject", "უარყოფა", "Отклонить")}
                </button>
                <button
                  type="button"
                  onClick={() => navigateBack(router, adminReview.backHref)}
                  className="inline-flex min-h-10 items-center justify-center min-w-0 break-words rounded-md border border-slate-300 bg-white px-3 py-1.5 text-center text-xs font-bold text-slate-700 sm:px-4"
                >
                  {adminReview.backLabel}
                </button>
              </div>
            </div>
          ) : (
          <div className="flex flex-wrap gap-2">
            {isEdit ? (
              <>
                <button
                  type="button"
                  disabled={loading || uploading || booting || deleting}
                  onClick={() => void save("update")}
                  className="inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-60"
                  style={{ backgroundColor: ACCENT_GREEN }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {loading ? common.saving : cc.update}
                </button>
                <button
                  type="button"
                  disabled={loading || uploading || booting || deleting}
                  onClick={() => void deleteListing()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deleting ? common.saving : common.delete}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={loading || uploading}
                  onClick={() => void save("sales")}
                  className="inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-60"
                  style={{ backgroundColor: ACCENT_GREEN }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {loading ? common.saving : cc.saveSales}
                </button>
                {isClone ? null : (
                <button
                  type="button"
                  disabled={loading || uploading}
                  onClick={() => void save("internal")}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-white/70 px-4 py-1.5 text-xs font-bold hover:bg-white disabled:opacity-60"
                  style={{ borderColor: HEADER_BORDER, color: HEADER_TEXT }}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  {loading ? common.saving : cc.saveInternal}
                </button>
                )}
              </>
            )}
          </div>
          )}
        </div>
      </footer>

      {isAdminReview && rejectModalOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">
              {uiText(locale, "Rejection reason", "უარყოფის მიზეზი", "Причина отклонения")}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {uiText(
                locale,
                "Explain why the update was denied. The partner will see this message.",
                "მიუთითეთ, რის გამო არ მოხდა განახლება. შეტყობინება გაეგზავნება პარტნიორს.",
                "Укажите, почему обновление отклонено. Партнёр увидит это сообщение.",
              )}
            </p>
            <textarea
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              rows={4}
              className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              autoFocus
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={adminBusy || !adminNote.trim()}
                onClick={() => void runAdminAction("REJECTED")}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60"
              >
                {uiText(locale, "Send & reject", "გაგზავნა და უარყოფა", "Отправить и отклонить")}
              </button>
              <button
                type="button"
                disabled={adminBusy}
                onClick={() => setRejectModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
              >
                {common.cancel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {serverCaps ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-extrabold">{cc.deliveryAdjusted}</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {serverCaps.map((a) => (
                <li key={`${a.label}-${a.requested}`}>
                  <strong>{a.label}</strong>: {fromEurLabel(a.requested)} → {fromEurLabel(a.saved)}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-5 w-full rounded-xl bg-sky-600 py-2.5 font-bold text-white"
              onClick={() => finishAndGo(router, PARTNER_BASE)}
            >
              {cc.continue}
            </button>
          </div>
        </div>
      ) : null}

      <PartnerImageLightbox
        src={docPreview?.url ?? null}
        onClose={() => setDocPreview(null)}
        locale={locale}
        asDocument
        onEdited={(url) => {
          if (!docPreview) return;
          if (docPreview.side === "front") setPassportFront(url);
          else setPassportBack(url);
          setDocPreview({ url, side: docPreview.side });
        }}
      />
    </div>
  );
}
