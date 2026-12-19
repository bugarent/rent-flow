import { settleBookingMoney } from "@/lib/bookings/booking-money";
import { settleBusinessPartnerBookingMoney } from "@/lib/business-partner/referral-pricing";
import { clampSiteDiscountPercent } from "@/lib/pricing/booking-discount";
import { centsToMoney, moneyToCents } from "@/lib/cars/reserve-pricing";

export type TourBookingMoney = {
  ticketsEur: number;
  partnerDiscountPercent: number;
  partnerDiscountEur: number;
  ticketsAfterPartnerEur: number;
  startPriceEur: number;
  tripBeforeSiteDiscountEur: number;
  siteDiscountPercent: number;
  siteDiscountEur: number;
  tripEur: number;
  depositPercent: number;
  siteFeeEur: number;
  cardSurchargeEur: number;
  onlineEur: number;
  cashDueEur: number;
  chargedEur: number;
};

function clampPartnerDiscount(value: unknown) {
  const n = Math.trunc(Number(value) || 0);
  return Math.min(90, Math.max(0, n));
}

/**
 * Tour checkout money, using the same cent settlement as car bookings.
 * Ticket prices take the partner discount. The start/transfer fee is added once,
 * in full, and is not split again here. The site discount comes out of the
 * online site fee; the cash remainder paid to the tour operator stays the
 * pre-discount on-site share.
 */
export function settleTourBookingMoney(input: {
  ticketsEur: number;
  startPriceEur: number;
  depositPercent: number;
  siteDiscountPercent: number;
  partnerDiscountPercent?: number;
}): TourBookingMoney {
  const tickets = Math.max(0, moneyToCents(input.ticketsEur));
  const start = Math.max(0, moneyToCents(input.startPriceEur));
  const partnerDiscountPercent = clampPartnerDiscount(input.partnerDiscountPercent);
  const ticketsAfterPartner = Math.round((tickets * (100 - partnerDiscountPercent)) / 100);
  const partnerDiscount = tickets - ticketsAfterPartner;
  const tripBefore = ticketsAfterPartner + (ticketsAfterPartner > 0 ? start : 0);
  const depositPercent = Math.max(0, Math.trunc(Number(input.depositPercent) || 0));
  const siteDiscountPercent = clampSiteDiscountPercent(input.siteDiscountPercent, depositPercent);

  const standard = settleBookingMoney({
    rentalEur: centsToMoney(tripBefore),
    extrasEur: 0,
    deliveryEur: 0,
    depositPercent,
  });
  const settled =
    siteDiscountPercent > 0
      ? settleBusinessPartnerBookingMoney({
          rentalEur: centsToMoney(tripBefore),
          extrasEur: 0,
          deliveryEur: 0,
          depositPercent,
          discount: { percent: siteDiscountPercent, cardOnDiscountedFee: true },
        })
      : standard;

  const siteDiscount = Math.max(0, moneyToCents(standard.chargedEur) - moneyToCents(settled.chargedEur));

  return {
    ticketsEur: centsToMoney(tickets),
    partnerDiscountPercent,
    partnerDiscountEur: centsToMoney(partnerDiscount),
    ticketsAfterPartnerEur: centsToMoney(ticketsAfterPartner),
    startPriceEur: centsToMoney(ticketsAfterPartner > 0 ? start : 0),
    tripBeforeSiteDiscountEur: centsToMoney(tripBefore),
    siteDiscountPercent,
    siteDiscountEur: centsToMoney(siteDiscount),
    tripEur: settled.tripEur,
    depositPercent: settled.depositPercent,
    siteFeeEur: settled.siteFeeEur,
    cardSurchargeEur: settled.cardSurchargeEur,
    onlineEur: settled.onlineEur,
    cashDueEur: settled.onSiteEur,
    chargedEur: settled.chargedEur,
  };
}
