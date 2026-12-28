import type { Locale } from "@/lib/i18n/config";
import { rentalHasEnded } from "@/lib/bookings/table-filters";

/**
 * Car bookings made before this moment never ask for an answer, so partners are not
 * flooded with old rows the first time the alert goes live.
 */
export const FLEET_RESPONSE_SINCE_ISO = "2026-12-21T10:00:00.000Z";

export type BookingAckState = "awaiting" | "acknowledged" | null;

export function carBookingAckState(
  booking: { id: string; status: string; createdAt: string; dropoffAt: string },
  acknowledged: ReadonlySet<string>,
  now = Date.now(),
): BookingAckState {
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") return null;
  if (rentalHasEnded(booking.dropoffAt, now)) return null;
  if (acknowledged.has(booking.id)) return "acknowledged";
  const created = new Date(booking.createdAt).getTime();
  if (!Number.isFinite(created) || created < Date.parse(FLEET_RESPONSE_SINCE_ISO)) return null;
  return "awaiting";
}

export function bookingAckRowClass(state: BookingAckState): string | undefined {
  if (state === "awaiting") return "border-amber-400 bg-amber-100 hover:bg-amber-200/80";
  if (state === "acknowledged") return "border-emerald-400 bg-emerald-100 hover:bg-emerald-200/80";
  return undefined;
}

const ACK_LABEL: Record<Locale, string> = {
  en: "Reviewed, I'm handling it",
  ka: "გავეცანი და ვასრულებ",
  ru: "Ознакомился и выполняю",
  de: "Gesehen, ich kümmere mich",
  es: "Revisado, me encargo",
  fr: "Lu, je m'en occupe",
  it: "Preso visione, me ne occupo",
  nl: "Gezien, ik voer het uit",
  pl: "Zapoznałem się i realizuję",
  tr: "İnceledim, ilgileniyorum",
  ar: "اطلعت وسأتولى التنفيذ",
  zh: "已查看，正在处理",
  ko: "확인했으며 진행합니다",
  th: "รับทราบและกำลังดำเนินการ",
};

export function bookingAckLabel(locale: string): string {
  return ACK_LABEL[locale as Locale] || ACK_LABEL.en;
}

const ACK_HINT: Record<Locale, string> = {
  en: "A booking stays yellow until the partner confirms it, then turns green.",
  ka: "ჯავშანი ყვითელია, სანამ პარტნიორი არ დაადასტურებს, შემდეგ კი მწვანდება.",
  ru: "Бронь остаётся жёлтой, пока партнёр её не подтвердит, затем становится зелёной.",
  de: "Eine Buchung bleibt gelb, bis der Partner sie bestätigt, und wird dann grün.",
  es: "La reserva permanece amarilla hasta que el socio la confirma y luego se vuelve verde.",
  fr: "La réservation reste jaune jusqu’à la confirmation du partenaire, puis passe au vert.",
  it: "La prenotazione resta gialla finché il partner non la conferma, poi diventa verde.",
  nl: "Een boeking blijft geel tot de partner bevestigt en wordt daarna groen.",
  pl: "Rezerwacja pozostaje żółta, dopóki partner jej nie potwierdzi, potem zmienia się na zieloną.",
  tr: "Rezervasyon, ortak onaylayana kadar sarı kalır, ardından yeşile döner.",
  ar: "يبقى الحجز أصفر حتى يؤكده الشريك، ثم يصبح أخضر.",
  zh: "预订在合作伙伴确认前保持黄色，确认后变为绿色。",
  ko: "예약은 파트너가 확인할 때까지 노란색으로 표시되고, 확인 후 초록색으로 바뀝니다.",
  th: "การจองจะเป็นสีเหลืองจนกว่าพาร์ทเนอร์จะยืนยัน จากนั้นจะเปลี่ยนเป็นสีเขียว",
};

export function bookingAckHint(locale: string): string {
  return ACK_HINT[locale as Locale] || ACK_HINT.en;
}

const PENDING_LABEL: Record<Locale, string> = {
  en: "Pending",
  ka: "მოლოდინში",
  ru: "Ожидание",
  de: "Ausstehend",
  es: "Pendiente",
  fr: "En attente",
  it: "In attesa",
  nl: "In afwachting",
  pl: "Oczekuje",
  tr: "Beklemede",
  ar: "قيد الانتظار",
  zh: "待确认",
  ko: "대기 중",
  th: "รอยืนยัน",
};

export function bookingPendingLabel(locale: string): string {
  return PENDING_LABEL[locale as Locale] || PENDING_LABEL.en;
}

const ACK_FAILED: Record<Locale, string> = {
  en: "Could not save. Try again.",
  ka: "შენახვა ვერ მოხერხდა. სცადეთ თავიდან.",
  ru: "Не удалось сохранить. Попробуйте ещё раз.",
  de: "Speichern fehlgeschlagen. Bitte erneut versuchen.",
  es: "No se pudo guardar. Inténtelo de nuevo.",
  fr: "Enregistrement impossible. Réessayez.",
  it: "Salvataggio non riuscito. Riprova.",
  nl: "Opslaan mislukt. Probeer opnieuw.",
  pl: "Nie udało się zapisać. Spróbuj ponownie.",
  tr: "Kaydedilemedi. Tekrar deneyin.",
  ar: "تعذر الحفظ. حاول مرة أخرى.",
  zh: "保存失败，请重试。",
  ko: "저장하지 못했습니다. 다시 시도하세요.",
  th: "บันทึกไม่สำเร็จ โปรดลองอีกครั้ง",
};

export function bookingAckFailedLabel(locale: string): string {
  return ACK_FAILED[locale as Locale] || ACK_FAILED.en;
}
