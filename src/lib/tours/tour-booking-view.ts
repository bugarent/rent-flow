export type TourBookingView = {
  id: string;
  reference: string;
  tourTitle: string;
  locationName: string;
  tourDate: string;
  timeslot: string;
  language: string;
  ticketTitle: string;
  guests: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  travelerNames: string;
  specialRequirements: string;
  totalEur: number;
  ticketsEur: number;
  startPriceEur: number;
  partnerDiscountPercent: number;
  siteDiscountPercent: number;
  depositPercent: number;
  onlineEur: number;
  cashDueEur: number;
  paymentStatus: string;
  partnerCode: string;
  status: string;
  cancelReason: string;
  imageUrl: string;
  createdAt: string;
};

export function tourBookingRange(date: string, timeslot: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "1970-01-01";
  const time = /^\d{2}:\d{2}$/.test(timeslot) ? timeslot : "09:00";
  return {
    pickupAt: `${day}T${time}:00`,
    dropoffAt: `${day}T23:59:00`,
  };
}
