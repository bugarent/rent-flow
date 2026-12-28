import type { Locale } from "@/lib/i18n/config";

type GuestTabsCopy = {
  details: string;
  payment: string;
  openPayment: string;
  reviewChanges: string;
  backToDetails: string;
  paymentHint: string;
};

const COPY: Record<Locale, GuestTabsCopy> = {
  en: {
    details: "Booking details",
    payment: "Payment",
    openPayment: "View payment",
    reviewChanges: "Review and pay",
    backToDetails: "Back to details",
    paymentHint: "To change dates or add services, open Booking details.",
  },
  ka: {
    details: "ჯავშნის დეტალები",
    payment: "გადახდა",
    openPayment: "გადახდის ნახვა",
    reviewChanges: "შემოწმება და გადახდა",
    backToDetails: "დეტალებზე დაბრუნება",
    paymentHint: "თარიღების შესაცვლელად ან სერვისის დასამატებლად გახსენით ჯავშნის დეტალები.",
  },
  ru: {
    details: "Детали брони",
    payment: "Оплата",
    openPayment: "Посмотреть оплату",
    reviewChanges: "Проверить и оплатить",
    backToDetails: "Назад к деталям",
    paymentHint: "Чтобы изменить даты или добавить услуги, откройте детали брони.",
  },
  de: {
    details: "Buchungsdetails",
    payment: "Zahlung",
    openPayment: "Zahlung ansehen",
    reviewChanges: "Prüfen und bezahlen",
    backToDetails: "Zurück zu den Details",
    paymentHint: "Um Daten zu ändern oder Leistungen hinzuzufügen, öffnen Sie die Buchungsdetails.",
  },
  es: {
    details: "Detalles de la reserva",
    payment: "Pago",
    openPayment: "Ver pago",
    reviewChanges: "Revisar y pagar",
    backToDetails: "Volver a los detalles",
    paymentHint: "Para cambiar fechas o añadir servicios, abra los detalles de la reserva.",
  },
  fr: {
    details: "Détails de la réservation",
    payment: "Paiement",
    openPayment: "Voir le paiement",
    reviewChanges: "Vérifier et payer",
    backToDetails: "Retour aux détails",
    paymentHint: "Pour modifier les dates ou ajouter des services, ouvrez les détails de la réservation.",
  },
  it: {
    details: "Dettagli prenotazione",
    payment: "Pagamento",
    openPayment: "Vedi pagamento",
    reviewChanges: "Controlla e paga",
    backToDetails: "Torna ai dettagli",
    paymentHint: "Per cambiare le date o aggiungere servizi, apri i dettagli della prenotazione.",
  },
  nl: {
    details: "Boekingsdetails",
    payment: "Betaling",
    openPayment: "Betaling bekijken",
    reviewChanges: "Controleren en betalen",
    backToDetails: "Terug naar details",
    paymentHint: "Open de boekingsdetails om data te wijzigen of diensten toe te voegen.",
  },
  pl: {
    details: "Szczegóły rezerwacji",
    payment: "Płatność",
    openPayment: "Zobacz płatność",
    reviewChanges: "Sprawdź i zapłać",
    backToDetails: "Wróć do szczegółów",
    paymentHint: "Aby zmienić daty lub dodać usługi, otwórz szczegóły rezerwacji.",
  },
  tr: {
    details: "Rezervasyon detayları",
    payment: "Ödeme",
    openPayment: "Ödemeyi gör",
    reviewChanges: "Kontrol et ve öde",
    backToDetails: "Detaylara dön",
    paymentHint: "Tarihleri değiştirmek veya hizmet eklemek için rezervasyon detaylarını açın.",
  },
  ar: {
    details: "تفاصيل الحجز",
    payment: "الدفع",
    openPayment: "عرض الدفع",
    reviewChanges: "مراجعة ودفع",
    backToDetails: "العودة إلى التفاصيل",
    paymentHint: "لتغيير التواريخ أو إضافة خدمات، افتح تفاصيل الحجز.",
  },
  zh: {
    details: "预订详情",
    payment: "付款",
    openPayment: "查看付款",
    reviewChanges: "核对并付款",
    backToDetails: "返回详情",
    paymentHint: "如需更改日期或添加服务，请打开预订详情。",
  },
  ko: {
    details: "예약 상세",
    payment: "결제",
    openPayment: "결제 보기",
    reviewChanges: "확인 후 결제",
    backToDetails: "상세로 돌아가기",
    paymentHint: "날짜를 변경하거나 서비스를 추가하려면 예약 상세를 여세요.",
  },
  th: {
    details: "รายละเอียดการจอง",
    payment: "การชำระเงิน",
    openPayment: "ดูการชำระเงิน",
    reviewChanges: "ตรวจสอบและชำระเงิน",
    backToDetails: "กลับไปที่รายละเอียด",
    paymentHint: "หากต้องการเปลี่ยนวันที่หรือเพิ่มบริการ ให้เปิดรายละเอียดการจอง",
  },
};

export function guestTabsCopy(locale: string): GuestTabsCopy {
  return COPY[locale as Locale] || COPY.en;
}
