export type BookingCustomerKind = "car" | "tour";

export type BookingCustomerBooking = {
  id: string;
  kind: BookingCustomerKind;
  code: string;
  createdAt: string;
  pickupAt: string;
  dropoffAt: string;
  status: string;
  paymentStatus: string;
  paymentProvider: string;
  totalEur: number;
  paidEur: number;
  balanceDueEur: number;
  /** Car title or tour title. */
  itemTitle: string;
  partnerName: string;
  partnerCode: string;
  pickupPlace: string;
  dropoffPlace: string;
  flightNumber: string;
  dateOfBirth: string;
  promoCode: string;
  extras: string;
  guests: number | null;
  travelerNames: string;
  specialRequirements: string;
  timeslot: string;
  language: string;
  ticketTitle: string;
};

/** One person who has made at least one booking (account or guest checkout). */
export type BookingCustomerRow = {
  id: string;
  userId: string | null;
  customerNumber: number | null;
  displayName: string;
  email: string;
  phone: string;
  countryLabel: string;
  dateOfBirth: string;
  messengers: string[];
  /** ACTIVE, SUSPENDED, or another user status. Guests with no account are ACTIVE until blocked. */
  status: string;
  banned: boolean;
  /** True when the row is tied to a customer account. */
  hasAccount: boolean;
  bookingCount: number;
  carBookingCount: number;
  tourBookingCount: number;
  bookings: BookingCustomerBooking[];
};
