import { normalizeRegistrationNumber, isValidRegistrationNumber } from "@/lib/cars/registration-number";

/** Drive values partners may pick on the listing form. */
export const LISTING_DRIVE_OPTIONS = [
  { value: "4x2", label: "4x2 (2WD)" },
  { value: "4x4", label: "4x4" },
  { value: "AWD", label: "AWD" },
] as const;

export type ListingDriveValue = (typeof LISTING_DRIVE_OPTIONS)[number]["value"];

/** Map legacy saved values onto the current drive select. */
export function normalizeListingDrive(raw: string | null | undefined): ListingDriveValue | "" {
  const v = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!v) return "";
  if (v === "4X2" || v === "2WD" || v === "FWD" || v === "RWD" || v === "2X4") return "4x2";
  if (v === "4X4" || v === "4WD") return "4x4";
  if (v === "AWD") return "AWD";
  return "";
}

/**
 * Engine displacement in litres (e.g. 1.6, 2.0). Electric may use 0 or leave a
 * battery note — we still accept a decimal for hybrid/ICE.
 */
export function isValidEngineVolume(raw: string | null | undefined, fuelType?: string): boolean {
  const text = String(raw || "").trim().replace(",", ".");
  if (!text) return false;
  const fuel = String(fuelType || "").toUpperCase();
  if (fuel === "ELECTRIC" && /^(0|0\.0|n\/?a|electric|-)$/i.test(text)) return true;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return false;
  const n = Number(text);
  if (!Number.isFinite(n)) return false;
  if (fuel === "ELECTRIC") return n >= 0 && n <= 8;
  return n >= 0.6 && n <= 8;
}

export function isValidFuelConsumption(raw: string | null | undefined, fuelType?: string): boolean {
  const text = String(raw || "").trim().replace(",", ".");
  if (!text) return false;
  const fuel = String(fuelType || "").toUpperCase();
  if (fuel === "ELECTRIC" && /^(0|0\.0|n\/?a|electric|-)$/i.test(text)) return true;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return false;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 40;
}

export type ListingWarningCode =
  | "missing_category"
  | "missing_color"
  | "missing_plate"
  | "invalid_plate"
  | "missing_engine_volume"
  | "invalid_engine_volume"
  | "missing_consumption"
  | "invalid_consumption"
  | "missing_drive"
  | "missing_year"
  | "year_too_old"
  | "year_in_future"
  | "suv_drive_mismatch"
  | "plate_year_echo"
  | "electric_engine_volume";

export type ListingWarningInput = {
  categorySlug?: string | null;
  color?: string | null;
  plate?: string | null;
  year?: string | number | null;
  fuelType?: string | null;
  engineVolume?: string | null;
  consumption?: string | null;
  drive?: string | null;
  make?: string | null;
  model?: string | null;
};

/**
 * Soft checks for partner save hints and admin moderation. Missing required
 * fields are also listed so reviewers see gaps before approve.
 */
export function listingConsistencyWarnings(input: ListingWarningInput): ListingWarningCode[] {
  const out: ListingWarningCode[] = [];
  const category = String(input.categorySlug || "").trim();
  const color = String(input.color || "").trim();
  const plate = normalizeRegistrationNumber(String(input.plate || ""));
  const yearNum = Math.floor(Number(input.year));
  const fuel = String(input.fuelType || "").toUpperCase();
  const engineVolume = String(input.engineVolume || "").trim();
  const consumption = String(input.consumption || "").trim();
  const drive = normalizeListingDrive(input.drive);
  const thisYear = new Date().getFullYear();

  if (!category) out.push("missing_category");
  if (!color) out.push("missing_color");
  if (!plate) out.push("missing_plate");
  else if (!isValidRegistrationNumber(plate)) out.push("invalid_plate");

  if (!Number.isFinite(yearNum) || yearNum < 1980) out.push("missing_year");
  else if (yearNum < 1995) out.push("year_too_old");
  else if (yearNum > thisYear + 1) out.push("year_in_future");

  if (!engineVolume) out.push("missing_engine_volume");
  else if (!isValidEngineVolume(engineVolume, fuel)) out.push("invalid_engine_volume");
  else if (fuel === "ELECTRIC" && Number(engineVolume.replace(",", ".")) > 0) {
    out.push("electric_engine_volume");
  }

  if (!consumption) out.push("missing_consumption");
  else if (!isValidFuelConsumption(consumption, fuel)) out.push("invalid_consumption");

  if (!drive) out.push("missing_drive");

  const cat = category.toLowerCase();
  if ((cat.includes("suv") || cat.includes("4x4") || cat.includes("crossover")) && drive === "4x2") {
    out.push("suv_drive_mismatch");
  }

  if (plate && Number.isFinite(yearNum) && plate.includes(String(yearNum))) {
    out.push("plate_year_echo");
  }

  return out;
}

export function listingWarningLabel(
  code: ListingWarningCode,
  locale: "en" | "ka" | "ru" = "en",
): string {
  const en: Record<ListingWarningCode, string> = {
    missing_category: "Car category is empty — pick Mini / Economy / Compact / SUV, etc.",
    missing_color: "Body color is missing.",
    missing_plate: "Registration / plate number is missing.",
    invalid_plate: "Plate must be Latin letters + digits only (e.g. AA123BB).",
    missing_engine_volume: "Engine displacement (litres) is missing.",
    invalid_engine_volume: "Engine displacement should be a litre value like 1.6 or 2.0 (0.6–8.0).",
    missing_consumption: "Fuel consumption is missing.",
    invalid_consumption: "Fuel consumption should be a number (L/100km or kWh/100km).",
    missing_drive: "Drivetrain (4x2 / 4x4 / AWD) is not selected.",
    missing_year: "Model year is missing or invalid.",
    year_too_old: "Model year looks unusually old for a rental fleet — double-check.",
    year_in_future: "Model year is in the future — double-check.",
    suv_drive_mismatch: "Category looks like SUV/Crossover but drivetrain is 4x2 — confirm with the partner.",
    plate_year_echo: "Plate contains the model year digits — verify it is not a placeholder.",
    electric_engine_volume: "Electric car has a non-zero displacement — confirm it is not a hybrid mis-tag.",
  };
  const ka: Record<ListingWarningCode, string> = {
    missing_category: "მანქანის კატეგორია ცარიელია — აირჩიეთ Mini / Economy / Compact / SUV და სხვ.",
    missing_color: "ფერი არ არის მითითებული.",
    missing_plate: "სახელმწიფო ნომერი არ არის მითითებული.",
    invalid_plate: "ნომერი: მხოლოდ ლათინური ასოები და ციფრები (მაგ. AA123BB).",
    missing_engine_volume: "ძრავის მოცულობა (ლ) არ არის მითითებული.",
    invalid_engine_volume: "ძრავის მოცულობა უნდა იყოს ლიტრებში, მაგ. 1.6 ან 2.0 (0.6–8.0).",
    missing_consumption: "საწვავის მოხმარება არ არის მითითებული.",
    invalid_consumption: "საწვავის მოხმარება უნდა იყოს რიცხვი (ლ/100კმ ან კვტსთ/100კმ).",
    missing_drive: "ამძრავი (4x2 / 4x4 / AWD) არ არის არჩეული.",
    missing_year: "გამოშვების წელი არასწორია ან ცარიელია.",
    year_too_old: "გამოშვების წელი უჩვეულოდ ძველია — გადაამოწმეთ.",
    year_in_future: "გამოშვების წელი მომავალშია — გადაამოწმეთ.",
    suv_drive_mismatch: "კატეგორია SUV/Crossover-ია, მაგრამ ამძრავი 4x2 — დაადასტურეთ პარტნიორთან.",
    plate_year_echo: "ნომერში ჩანს მოდელის წელი — შეიძლება placeholder იყოს.",
    electric_engine_volume: "ელექტრომობილს მითითებული აქვს მოცულობა — შეამოწმეთ, ხომ არ არის ჰიბრიდი.",
  };
  const ru: Record<ListingWarningCode, string> = {
    missing_category: "Категория авто пуста — выберите Mini / Economy / Compact / SUV и т.д.",
    missing_color: "Не указан цвет кузова.",
    missing_plate: "Не указан госномер.",
    invalid_plate: "Госномер: только латиница и цифры (напр. AA123BB).",
    missing_engine_volume: "Не указан объём двигателя (л).",
    invalid_engine_volume: "Объём двигателя — в литрах, например 1.6 или 2.0 (0.6–8.0).",
    missing_consumption: "Не указан расход топлива.",
    invalid_consumption: "Расход должен быть числом (л/100км или кВт·ч/100км).",
    missing_drive: "Не выбран привод (4x2 / 4x4 / AWD).",
    missing_year: "Год выпуска отсутствует или некорректен.",
    year_too_old: "Год выпуска слишком старый для аренды — проверьте.",
    year_in_future: "Год выпуска в будущем — проверьте.",
    suv_drive_mismatch: "Категория похожа на SUV/Crossover, но привод 4x2 — уточните у партнёра.",
    plate_year_echo: "В госномере есть цифры года модели — проверьте, не заглушка ли это.",
    electric_engine_volume: "У электромобиля указан объём — проверьте, не гибрид ли это.",
  };
  const pack = locale === "ka" ? ka : locale === "ru" ? ru : en;
  return pack[code];
}
