export type AdminPartnersSection = "directory" | "tours" | "business" | "reviews" | "customers";
export type AdminReviewKind = "cars" | "tours";

export function parseAdminPartnersSection(
  raw?: string | null,
  tab?: string | null,
): AdminPartnersSection {
  const section = String(raw || "").trim().toLowerCase();
  if (section === "business" || section === "business-partners") return "business";
  if (section === "reviews" || section === "ratings") return "reviews";
  if (section === "customers" || section === "users" || section === "customer") return "customers";
  if (section === "tours" || section === "tour" || section === "tour-partners") return "tours";
  const tabRaw = String(tab || "").trim().toLowerCase();
  if (tabRaw === "reviews") return "reviews";
  if (tabRaw === "customers" || tabRaw === "users") return "customers";
  if (tabRaw === "tours" || tabRaw === "tour" || tabRaw === "tour-partners") return "tours";
  return "directory";
}

export function parseAdminReviewKind(raw?: string | null): AdminReviewKind {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "tours" || value === "tour") return "tours";
  return "cars";
}

export function parseAdminBookingsKind(
  kind?: string | null,
  tab?: string | null,
): "cars" | "tours" {
  const kindRaw = String(kind || "").trim().toLowerCase();
  if (kindRaw === "tours" || kindRaw === "tour") return "tours";
  const tabRaw = String(tab || "").trim().toLowerCase();
  if (tabRaw === "tours" || tabRaw === "tour-bookings") return "tours";
  return "cars";
}
