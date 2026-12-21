"use client";

import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { AdminPillTabs } from "@/components/admin/admin-pill-tabs";
import { ADMIN_BASE } from "@/lib/routes";
import type { AdminPartnersSection, AdminReviewKind } from "@/lib/admin/admin-partners-section";

export function AdminPartnersSectionTabs({
  section,
  reviewKind,
  partnersBadge = 0,
  tourPartnersBadge = 0,
  businessBadge = 0,
  reviewsBadge = 0,
}: {
  section: AdminPartnersSection;
  reviewKind?: AdminReviewKind;
  partnersBadge?: number;
  tourPartnersBadge?: number;
  businessBadge?: number;
  reviewsBadge?: number;
}) {
  const { dictionary, locale } = useAdminLocale();
  return (
    <AdminPillTabs
      tabs={[
        {
          href: `${ADMIN_BASE}/partners`,
          label: uiText(locale, "Car partners", "მანქანის პარტნიორები", "Партнёры авто"),
          active: section === "directory",
          badge: partnersBadge,
        },
        {
          href: `${ADMIN_BASE}/partners?section=tours`,
          label: uiText(locale, "Tour partners", "ტურ პარტნიორები", "Тур-партнёры"),
          active: section === "tours",
          badge: tourPartnersBadge,
        },
        {
          href: `${ADMIN_BASE}/partners?section=business`,
          label: dictionary.nav.businessPartners,
          active: section === "business",
          badge: businessBadge,
        },
        {
          href: `${ADMIN_BASE}/partners?section=reviews&reviewKind=${reviewKind === "tours" ? "tours" : "cars"}`,
          label: dictionary.nav.reviews,
          active: section === "reviews",
          badge: reviewsBadge,
        },
        {
          href: `${ADMIN_BASE}/partners?section=customers`,
          label: uiText(locale, "Customers", "მომხმარებლები", "Клиенты"),
          active: section === "customers",
        },
      ]}
    />
  );
}

export function AdminReviewKindTabs({ kind }: { kind: AdminReviewKind }) {
  const { locale } = useAdminLocale();
  return (
    <AdminPillTabs
      tabs={[
        {
          href: `${ADMIN_BASE}/partners?section=reviews&reviewKind=cars`,
          label: uiText(locale, "Car ratings", "მანქანების შეფასებები", "Оценки автомобилей"),
          active: kind === "cars",
        },
        {
          href: `${ADMIN_BASE}/partners?section=reviews&reviewKind=tours`,
          label: uiText(locale, "Tour ratings", "ტურების შეფასებები", "Оценки туров"),
          active: kind === "tours",
        },
      ]}
    />
  );
}
