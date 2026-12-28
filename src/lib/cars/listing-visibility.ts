/**
 * Single source of truth for "is this listing shown to customers".
 *
 * Only admin-approved listings are public. Any partner edit sends the listing back
 * to moderation (PENDING_REMODERATION, shown yellow) and hides it from search until
 * the admin approves it again. New and rejected listings stay hidden.
 */

export const PARTNER_EDIT_REMODERATION_REASON = "Partner edited listing — awaiting re-moderation";
export const REJECTED_EDIT_REMODERATION_REASON = "Partner edited rejected listing — awaiting re-moderation";

/** Partner-facing sentence for a stored listing reason. Unknown notes stay as written. */
export function listingHiddenReasonLabel(locale: string, reason: string | null | undefined): string {
  const text = String(reason || "").trim();
  if (!text) return "";
  if (text === PARTNER_EDIT_REMODERATION_REASON || text === REJECTED_EDIT_REMODERATION_REASON) {
    if (locale === "ka") {
      return "განცხადება განახლდა და ხელახალ მოდერაციაზე გაიგზავნა. ძიებაში გამოჩნდება ადმინის დამტკიცების შემდეგ.";
    }
    if (locale === "ru") {
      return "Объявление обновлено и отправлено на повторную модерацию. В поиске появится после одобрения администратором.";
    }
    return "The listing was updated and sent back to moderation. It stays hidden in search until an admin approves it.";
  }
  return text;
}

export type ListingVisibilityInput = {
  status: string;
  hiddenReason?: string | null;
};

export function isPubliclyVisibleListing(car: ListingVisibilityInput): boolean {
  return car.status === "APPROVED";
}

/** Listings waiting for an admin decision on the Moderation page. */
export function isListingInModeration(status: string | null | undefined): boolean {
  const value = String(status || "").toUpperCase();
  return value === "PENDING" || value === "PENDING_REMODERATION";
}

/** Prisma `where` fragment matching {@link isPubliclyVisibleListing}. */
export const publicListingStatusWhere = {
  status: "APPROVED" as const,
};

/**
 * Partner account states that take every listing off the site. Any other state
 * (pending profile review, invited, needs correction…) keeps admin-approved
 * listings public — approving the listing is the admin's explicit decision.
 */
export const PARTNER_BLOCKING_STATUSES = ["REJECTED", "SUSPENDED"] as const;

export function partnerAllowsPublicListings(status?: string | null): boolean {
  return !(PARTNER_BLOCKING_STATUSES as readonly string[]).includes(String(status || ""));
}

/** Prisma `where` fragment for the car's `partner` relation. */
export const publicPartnerWhere = {
  status: { notIn: [...PARTNER_BLOCKING_STATUSES] },
};

export type SearchBlocker = "status" | "partner" | "noDelivery";

/** Why a listing cannot appear in customer search (empty = it can). */
export function listingSearchBlockers(input: {
  status: string;
  hiddenReason?: string | null;
  partnerStatus?: string | null;
  activeAirports: string[];
}): SearchBlocker[] {
  const blockers: SearchBlocker[] = [];
  if (!isPubliclyVisibleListing(input)) blockers.push("status");
  if (!partnerAllowsPublicListings(input.partnerStatus)) blockers.push("partner");
  if (!input.activeAirports.length) blockers.push("noDelivery");
  return blockers;
}

/**
 * hiddenReason after a partner saves a listing. Keeps an earlier reason
 * (e.g. a rejection note) so those listings never become public by editing.
 */
export function hiddenReasonAfterPartnerEdit(input: {
  prevStatus: string;
  prevReason?: string | null;
  nextStatus: string;
}): string | null {
  const prevReason = String(input.prevReason || "").trim() || null;
  if (input.nextStatus === "APPROVED") return null;
  if (input.prevStatus === "REJECTED") return prevReason || REJECTED_EDIT_REMODERATION_REASON;
  if (input.prevStatus === "PENDING_REMODERATION" && prevReason) return prevReason;
  if (input.nextStatus === "PENDING_REMODERATION") return PARTNER_EDIT_REMODERATION_REASON;
  return prevReason;
}
