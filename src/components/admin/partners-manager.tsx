"use client";

import { useEffect, useMemo, useState, Fragment, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { fleetAgeLabel, localizedPartnerStatus, partnerStatusLabel, PARTNER_SOCIAL_PLATFORMS } from "@/lib/partner";
import type { PartnerApplicationMessage } from "@/lib/partner-application-messages";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { cn } from "@/lib/utils";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { PartnerRowActions } from "@/components/admin/partner-row-actions";
import { PartnerTelegramBadge } from "@/components/admin/partner-telegram-badge";
import { ADMIN_BASE } from "@/lib/routes";
import { matchesPartnerSearch } from "@/lib/admin/partner-search";
import {
  parseDirectoryPartnerTabs,
  type DirectoryPartnerTab,
} from "@/lib/admin/partner-directory-tabs";
import {
  ResponsiveDataList,
  MobileDataCard,
  MobileDataRow,
} from "@/components/ui/responsive-data-list";
import { PartnerSelectionBar } from "@/components/admin/partner-broadcast/partner-selection-bar";
import { PartnerPhoneChecks } from "@/components/admin/partner-broadcast/partner-phone-checks";
import { PartnerCountriesCell } from "@/components/admin/partner-countries-cell";
import { PartnerFleetLink } from "@/components/admin/partner-fleet-link";
import type { PartnerBroadcastTarget } from "@/lib/partners/broadcast-types";
import { broadcastTargetsFromRows, selectionKeys } from "@/lib/partners/partner-phones";

const PartnerBroadcastModal = dynamic(
  () => import("@/components/admin/partner-broadcast/partner-broadcast-modal"),
  { ssr: false },
);

type PartnerRow = {
  id: string;
  displayName: string;
  kind: "COMPANY" | "PRIVATE";
  status: string;
  statusLabel?: string;
  sequentialNumber: number | null;
  partnerCode?: string | null;
  tourCode?: string | null;
  businessSectors?: Array<"fleet" | "tour">;
  personalId?: string;
  fleetSize: number;
  carCount: number;
  tourCount?: number;
  email: string;
  phone: string;
  secondaryPhone?: string | null;
  country?: string;
  countryIso2s?: string[];
  hasUser?: boolean;
  unreadReapplyCount?: number;
  unreadForAdmin?: number;
  updatedAt?: string;
  source?: "db" | "file";
  searchText?: string;
  telegramActive?: boolean;
  /** Car cabinet of a tour partner who has both cabinets active. */
  fleetLink?: { id: string; code: string } | null;
};

const PRIMARY_STATUSES = new Set([
  "PENDING",
  "INVITED",
  "PENDING_FINAL",
  "NEEDS_CORRECTION",
]);
const PENDING_STATUSES = new Set([
  ...PRIMARY_STATUSES,
  "PENDING_REMODERATION",
]);
const ACTIVE_STATUSES = new Set(["APPROVED", "SUSPENDED"]);

type Filter =
  | "PRIMARY"
  | "PENDING"
  | "COMPANY"
  | "PRIVATE"
  | "CARS"
  | "TOUR"
  | "REJECTED"
  | "CUSTOMERS"
  | "DIRECTORY";

function partnerUnread(p: PartnerRow) {
  return Number(p.unreadForAdmin) || Number(p.unreadReapplyCount) || 0;
}

function partnerSectors(p: PartnerRow): Array<"fleet" | "tour"> {
  if (Array.isArray(p.businessSectors) && p.businessSectors.length) {
    return p.businessSectors.filter((s): s is "fleet" | "tour" => s === "fleet" || s === "tour");
  }
  return ["fleet"];
}

function partnerMatchesSectorTab(p: PartnerRow, tab: "CARS" | "TOUR") {
  const sectors = partnerSectors(p);
  if (tab === "CARS") return sectors.includes("fleet") || sectors.length === 0;
  return sectors.includes("tour");
}

function displayCodeForTab(p: PartnerRow, tabs: DirectoryPartnerTab[]): string | null {
  if (tabs.includes("TOUR") && !tabs.includes("CARS")) {
    return p.tourCode || null;
  }
  return p.partnerCode || p.tourCode || null;
}

/** Unread messages, or applications still waiting on admin action. */
function partnerAttention(p: PartnerRow) {
  const unread = partnerUnread(p);
  if (unread > 0) return unread;
  if (
    p.status === "PENDING" ||
    p.status === "PENDING_FINAL" ||
    p.status === "NEEDS_CORRECTION" ||
    p.status === "PENDING_REMODERATION"
  ) {
    return 1;
  }
  return 0;
}

function partnersInFilter(list: PartnerRow[], filter: Filter) {
  if (filter === "DIRECTORY") {
    return list.filter((p) => ACTIVE_STATUSES.has(p.status));
  }
  if (filter === "PRIMARY" || filter === "PENDING") {
    return list.filter((p) =>
      filter === "PENDING" ? PENDING_STATUSES.has(p.status) : PRIMARY_STATUSES.has(p.status),
    );
  }
  if (filter === "CARS" || filter === "COMPANY" || filter === "PRIVATE") {
    return list.filter(
      (p) =>
        partnerMatchesSectorTab(p, "CARS") &&
        (ACTIVE_STATUSES.has(p.status) || p.status === "PENDING_REMODERATION"),
    );
  }
  if (filter === "TOUR") {
    return list.filter(
      (p) =>
        partnerMatchesSectorTab(p, "TOUR") &&
        (ACTIVE_STATUSES.has(p.status) || p.status === "PENDING_REMODERATION"),
    );
  }
  if (filter === "CUSTOMERS") return [];
  return list.filter((p) => p.status === "REJECTED");
}

function partnersInDirectoryTabs(list: PartnerRow[], tabs: DirectoryPartnerTab[]) {
  const want = new Set(tabs.filter((tab) => tab !== "CUSTOMERS"));
  const seen = new Set<string>();
  const out: PartnerRow[] = [];
  for (const tab of ["CARS", "TOUR", "REJECTED"] as const) {
    if (!want.has(tab)) continue;
    for (const partner of partnersInFilter(list, tab)) {
      if (seen.has(partner.id)) continue;
      seen.add(partner.id);
      out.push(partner);
    }
  }
  return out;
}

/** Total rows in tab + how many need admin attention. */
function tabBadge(list: PartnerRow[]) {
  const pending = list.reduce((sum, p) => sum + partnerAttention(p), 0);
  return { count: list.length, pending };
}

function fleetDisplay(p: { carCount: number; tourCount?: number; businessSectors?: Array<"fleet" | "tour"> }) {
  const sectors = p.businessSectors || [];
  if (sectors.includes("tour") && !sectors.includes("fleet")) {
    return { primary: Number(p.tourCount) || 0 };
  }
  return { primary: Number(p.carCount) || 0 };
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3 border-b border-slate-100 py-2 last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-semibold text-slate-900 break-words">{value || "—"}</dd>
    </div>
  );
}

function messengerLabels(values: string[]) {
  return values
    .map((value) => PARTNER_SOCIAL_PLATFORMS.find((p) => p.value === value)?.label ?? value)
    .join(", ");
}

function ApplicationSnapshotView({ snapshot }: { snapshot: PartnerApplicationMessage["snapshot"] }) {
  return (
    <dl className="mt-2 space-y-1 text-[11px] text-slate-700">
      <DetailRow label="First name" value={snapshot.firstName} />
      <DetailRow label="Last name" value={snapshot.lastName} />
      <DetailRow label="Email" value={snapshot.email} />
      <DetailRow
        label="Entity type"
        value={snapshot.kind === "PRIVATE" ? "Private representative" : "Company"}
      />
      <DetailRow
        label={
          snapshot.kind === "PRIVATE"
            ? "Personal identification number"
            : "Company tax / identification number"
        }
        value={snapshot.identificationNumber}
      />
      <DetailRow
        label="Primary phone"
        value={`${snapshot.phone}${snapshot.phoneCountryIso2 ? ` (${snapshot.phoneCountryIso2})` : ""}`}
      />
      <DetailRow label="Active messengers" value={messengerLabels(snapshot.messengers) || "—"} />
      <DetailRow label="Fleet size" value={String(snapshot.fleetSize)} />
      <DetailRow label="Fleet average age" value={fleetAgeLabel(snapshot.fleetAgeRange)} />
      <DetailRow
        label="Partnership request"
        value={
          snapshot.businessSectors?.length
            ? snapshot.businessSectors
                .map((sector) =>
                  sector === "fleet"
                    ? "Car / fleet partnership"
                    : sector === "tour"
                      ? "Tour partnership"
                      : sector,
                )
                .join(" · ")
            : "—"
        }
      />
      <DetailRow
        label="Operating countries"
        value={
          snapshot.countryIso2s.length
            ? snapshot.countryIso2s.map((iso2) => worldCountryName(iso2)).join(", ")
            : "—"
        }
      />
    </dl>
  );
}

type PartnersManagerMode = "directory" | "queue" | "primary" | "catalog";

export function PartnersManager({
  initialPartners,
  mode = "directory",
  tourDirectory = false,
}: {
  initialPartners: PartnerRow[];
  /** directory = approved/rejected partners; queue = pending applications for moderation */
  mode?: PartnersManagerMode;
  /** Tour partners window. The car directory keeps its own pills. */
  tourDirectory?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { locale } = useAdminLocale();
  const [filter, setFilter] = useState<Filter>(() => {
    if (mode === "queue") return "PENDING";
    if (mode === "primary") return "PRIMARY";
    if (mode === "catalog") return "DIRECTORY";
    return "COMPANY";
  });
  const partnerTabQuery = mode === "directory" && !tourDirectory ? searchParams.get("partnerTab") : null;
  const countryFilter = mode === "directory" ? (searchParams.get("country") || "").trim().toUpperCase() : "";
  const [tabQuery, setTabQuery] = useState(partnerTabQuery);
  const [tabs, setTabs] = useState<DirectoryPartnerTab[]>(() =>
    tourDirectory
      ? ["TOUR"]
      : parseDirectoryPartnerTabs(mode === "directory" ? searchParams.get("partnerTab") : "company"),
  );
  const [tourRejected, setTourRejected] = useState(false);
  if (!tourDirectory && tourRejected) {
    setTourRejected(false);
    if (mode === "directory") setTabs(parseDirectoryPartnerTabs(partnerTabQuery));
  }
  const tourTab: DirectoryPartnerTab = tourRejected ? "REJECTED" : "TOUR";
  if (tourDirectory && (tabs.length !== 1 || tabs[0] !== tourTab)) {
    setTabs([tourTab]);
  } else if (
    mode === "directory" &&
    !tourDirectory &&
    // Coming back from the Tour partners tab keeps this component mounted with tabs = ["TOUR"],
    // which has no car pill and shows an empty list. Re-read the car tabs from the URL.
    (tabQuery !== partnerTabQuery || tabs.includes("TOUR"))
  ) {
    setTabQuery(partnerTabQuery);
    setTabs(parseDirectoryPartnerTabs(partnerTabQuery));
  }
  const [query, setQuery] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedMessages, setExpandedMessages] = useState<PartnerApplicationMessage[]>([]);
  const [pickedKeys, setPickedKeys] = useState<Set<string>>(() => new Set());
  const [broadcastTargets, setBroadcastTargets] = useState<PartnerBroadcastTarget[] | null>(null);

  const t = useMemo(() => {
    if (locale === "ka") {
      return {
        primary: "პირველადი მოდერაცია",
        company: "კომპანიის პარტნიორები",
        private: "კერძო პარტნიორები",
        partners: "მანქანების პარტნიორი",
        tourPartners: "ტურ-პარტნიორი",
        rejected: "უარყოფილი მოთხოვნები",
        customers: "მომხმარებლები",
        directory: "დირექტორია",
        pending: "დასამტკიცებელი პარტნიორები",
        idCol: "საიდენტიფიკაციო ნომერი",
        nameCol: "სახელი",
        phoneCol: "ტელეფონი",
        countryCol: "ქვეყანა",
        typeCol: "ტიპი",
        fleetCol: "ფლოტი",
        statusCol: "სტატუსი",
        actionsCol: "მოქმედებები",
        companyType: "კომპანია",
        privateType: "კერძო",
        details: "დეტალები",
        close: "დახურვა",
        basicInfo: "ძირითადი ინფორმაცია",
        listedCars: "განცხადებები / მანქანები",
        noCars: "მანქანის განცხადება ჯერ არ არის",
        fleetDeclared: "ფლოტის ზომა (განაცხადი)",
        fleetListed: "ჩამონათვალში",
        empty: "ამ სიაში პარტნიორი არ არის.",
        taxId: "კომპანიის საგადასახადო / საიდენტიფიკაციო ნომერი",
        personalId: "პირადი ნომერი",
        partnerCode: "პარტნიორის კოდი",
        applicationPanel: "პარტნიორის განაცხადი",
        sectorFleet: "ავტოპარკი",
        sectorTour: "ტური",
      };
    }
    if (locale === "ru") {
      return {
        primary: "Первичная модерация",
        company: "Компании-партнёры",
        private: "Частные партнёры",
        partners: "Авто-партнёры",
        tourPartners: "Тур-партнёры",
        rejected: "Отклонённые заявки",
        customers: "Клиенты",
        directory: "Каталог",
        pending: "Партнёры на одобрение",
        idCol: "Идентификационный номер",
        nameCol: "Имя",
        phoneCol: "Телефон",
        countryCol: "Страна",
        typeCol: "Тип",
        fleetCol: "Флот",
        statusCol: "Статус",
        actionsCol: "Действия",
        companyType: "Компания",
        privateType: "Частное лицо",
        details: "Детали",
        close: "Закрыть",
        basicInfo: "Основная информация",
        listedCars: "Объявления / автомобили",
        noCars: "Объявлений пока нет",
        fleetDeclared: "Размер флота (заявка)",
        fleetListed: "В каталоге",
        empty: "В этом списке нет партнёров.",
        taxId: "Налоговый / идентификационный номер компании",
        personalId: "Личный номер",
        partnerCode: "Код партнёра",
        applicationPanel: "Заявка партнёра",
        sectorFleet: "Автопарк",
        sectorTour: "Туры",
      };
    }
    return {
      primary: "Primary moderation",
      company: "Company partners",
      private: "Private partners",
      partners: "Car partners",
      tourPartners: "Tour partners",
      rejected: "Rejected requests",
      customers: "Customers",
      directory: "Directory",
      pending: "Partners pending approval",
      idCol: "Identification number",
      nameCol: "Name",
      phoneCol: "Phone",
      countryCol: "Country",
      typeCol: "Type",
      fleetCol: "Fleet",
      statusCol: "Status",
      actionsCol: "Actions",
      companyType: "Company",
      privateType: "Private",
      details: "Details",
      close: "Close",
      basicInfo: "Basic information",
      listedCars: "Listings / cars",
      noCars: "No car listings yet",
      fleetDeclared: "Fleet size (application)",
      fleetListed: "Listed",
      empty: "No partners in this list.",
      taxId: "Company tax / identification number",
      personalId: "Personal identification number",
      partnerCode: "Partner code",
      applicationPanel: "Partner application",
      sectorFleet: "Fleet",
      sectorTour: "Tour",
    };
  }, [locale]);

  /**
   * Directory "type" column: company partners show their line of business (Cars / Tours)
   * instead of the legal-entity word; private representatives keep their own label.
   */
  const partnerTypeLabel = (p: { kind: "COMPANY" | "PRIVATE"; businessSectors?: Array<"fleet" | "tour"> }) => {
    if (p.kind !== "COMPANY") return t.privateType;
    if (mode !== "directory") return t.companyType;
    const sectors = p.businessSectors || [];
    const tourOnly = tourDirectory || (sectors.includes("tour") && !sectors.includes("fleet"));
    return tourOnly
      ? uiText(locale, "Tours", "ტური", "Туры")
      : uiText(locale, "Cars", "მანქანები", "Авто");
  };

  const filterBadges = useMemo(() => {
    const defs: Filter[] =
      mode === "queue"
        ? ["PENDING"]
        : mode === "primary"
          ? ["PRIMARY"]
          : mode === "catalog"
        ? ["DIRECTORY"]
        : ["CARS", "TOUR", "REJECTED"];
    return Object.fromEntries(
      defs.map((key) => [key, tabBadge(partnersInFilter(initialPartners, key))]),
    ) as Record<Filter, { count: number; pending: number }>;
  }, [initialPartners, mode]);

  const rows = useMemo(() => {
    const filtered = (mode === "directory" ? partnersInDirectoryTabs(initialPartners, tabs) : partnersInFilter(initialPartners, filter))
      .filter((p) =>
        matchesPartnerSearch(p.searchText ?? [p.displayName, p.email, p.phone, p.secondaryPhone].join(" "), query),
      )
      .filter(
        (p) =>
          !countryFilter ||
          (p.countryIso2s || []).some((iso) => iso.trim().toUpperCase() === countryFilter),
      )
      .sort((a, b) => {
        if (mode === "directory") {
          // Highest PRT first; earliest numbers land on the last page.
          const na = a.sequentialNumber ?? Number.NEGATIVE_INFINITY;
          const nb = b.sequentialNumber ?? Number.NEGATIVE_INFINITY;
          if (na !== nb) return nb - na;
          return a.displayName.localeCompare(b.displayName);
        }
        const ua = partnerAttention(a);
        const ub = partnerAttention(b);
        if (ub !== ua) return ub - ua;
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      });
    return filtered.map((p) => ({
      ...p,
      idNumber: (p.personalId || "").trim() || "—",
      partnerCodeLabel:
        tourDirectory
          ? p.tourCode || null
          : mode === "directory"
          ? displayCodeForTab(p, tabs)
          : p.partnerCode || p.tourCode || null,
      statusLabel: p.statusLabel ?? partnerStatusLabel(p.status),
      fleet: fleetDisplay(p),
      sectorBadges: partnerSectors(p),
    }));
  }, [filter, initialPartners, mode, tabs, query, countryFilter, tourDirectory]);

  const searchLabel = uiText(
    locale,
    "Search: email, phone, company, first or last name",
    "ძებნა: მეილი, ტელეფონი, კომპანია, სახელი ან გვარი",
    "Поиск: почта, телефон, компания, имя или фамилия",
  );

  const noPhoneLabel = uiText(locale, "No phone", "ნომერი არ არის", "Нет номера");
  const visibleKeys = useMemo(() => rows.flatMap((partner) => selectionKeys(partner)), [rows]);
  const selectedVisibleCount = visibleKeys.filter((key) => pickedKeys.has(key)).length;
  const isPicked = (partner: (typeof rows)[number]) =>
    selectionKeys(partner).some((key) => pickedKeys.has(key));
  const partnerCheckState = (partner: (typeof rows)[number]) => {
    const keys = selectionKeys(partner);
    const count = keys.filter((key) => pickedKeys.has(key)).length;
    return { checked: count > 0 && count === keys.length, indeterminate: count > 0 && count < keys.length };
  };
  const toggleKey = (key: string) =>
    setPickedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const togglePartnerKeys = (partner: (typeof rows)[number]) =>
    setPickedKeys((prev) => {
      const keys = selectionKeys(partner);
      const all = keys.every((key) => prev.has(key));
      const next = new Set(prev);
      for (const key of keys) {
        if (all) next.delete(key);
        else next.add(key);
      }
      return next;
    });
  const toggleAllPicked = () =>
    setPickedKeys((prev) => {
      const allPicked = visibleKeys.length > 0 && visibleKeys.every((key) => prev.has(key));
      const next = new Set(prev);
      for (const key of visibleKeys) {
        if (allPicked) next.delete(key);
        else next.add(key);
      }
      return next;
    });

  const reviewHref = (id: string) => {
    const onPartnersPage = mode === "directory" || mode === "catalog" || filter === "DIRECTORY";
    const base = onPartnersPage
      ? `${ADMIN_BASE}/partners/${encodeURIComponent(id)}`
      : `${ADMIN_BASE}/moderation/partners/${encodeURIComponent(id)}`;
    if (mode === "primary") return `${base}?returnTab=profiles`;
    if (mode === "catalog" || filter === "DIRECTORY") return `${base}?returnTab=directory`;
    if (tourDirectory) return `${base}?returnTab=tour`;
    if (mode === "directory") {
      const selected = tabs.filter((tab) => tab !== "CUSTOMERS");
      const query = (selected.length ? selected : tabs).map((tab) => tab.toLowerCase()).join(",");
      return `${base}?returnTab=${encodeURIComponent(query)}`;
    }
    return base;
  };

  /** Same full review window as Profiles → Open review (AdminPartnerReviewPanel). */
  const openDetail = (id: string) => {
    setMessage("");
    router.push(reviewHref(id));
  };

  useEffect(() => {
    const partnerId = searchParams.get("partner")?.trim();
    if (!partnerId) return;
    router.replace(reviewHref(partnerId));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once from deep link
  }, [searchParams]);

  const writeDirectoryTabs = (next: DirectoryPartnerTab[]) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    params.set("partnerTab", next.map((tab) => tab.toLowerCase()).join(","));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const selectFilter = (value: Filter) => {
    setFilter(value);
    setExpandedId(null);
    setExpandedMessages([]);
    if (mode !== "directory") return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    if (value === "PRIMARY") params.delete("partnerTab");
    else params.set("partnerTab", value.toLowerCase());
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  /** A pill can stand for several tabs (company + private partners are one pill). */
  const toggleDirectoryTab = (group: DirectoryPartnerTab[]) => {
    if (tourDirectory) {
      const rejected = group[0] === "REJECTED";
      setTourRejected(rejected);
      setTabs([rejected ? "REJECTED" : "TOUR"]);
      setExpandedId(null);
      setExpandedMessages([]);
      return;
    }
    const on = group.some((tab) => tabs.includes(tab));
    const next = on ? tabs.filter((tab) => !group.includes(tab)) : [...tabs, ...group.filter((tab) => !tabs.includes(tab))];
    if (!next.length) return;
    setTabs(next);
    setExpandedId(null);
    setExpandedMessages([]);
    writeDirectoryTabs(next);
  };

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      setExpandedMessages([]);
      return;
    }
    setExpandedId(id);
    const res = await fetch(`/api/admin/partners/${id}`);
    const data = await res.json();
    if (res.ok) {
      setExpandedMessages((data.applicationMessages as PartnerApplicationMessage[]) || []);
      router.refresh();
    } else {
      setExpandedMessages([]);
    }
  };

  const runAction = async (id: string, action: string, extra?: Record<string, unknown>) => {
    setLoadingId(id);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMessage(data.message || `Status → ${data.status}`);
      const nextStatus = String(data.status || "");
      if (tourDirectory) {
        setTourRejected(nextStatus === "REJECTED");
        setTabs([nextStatus === "REJECTED" ? "REJECTED" : "TOUR"]);
      } else if (mode === "directory") {
        const nextTabs: DirectoryPartnerTab[] =
          nextStatus === "APPROVED"
            ? ["CARS"]
            : nextStatus === "REJECTED"
              ? ["REJECTED"]
              : tabs;
        setTabs(nextTabs);
        writeDirectoryTabs(nextTabs);
      } else if (mode === "queue" && PENDING_STATUSES.has(nextStatus)) {
        setFilter("PENDING");
      }
      router.refresh();
      // Open the same review window as Profiles (not the legacy summary modal).
      if (mode === "queue" && nextStatus === "APPROVED") {
        // Stay in history: return to the queue page that opened this action.
        const { navigateBack } = await import("@/lib/navigation/history-back");
        navigateBack(router, `${ADMIN_BASE}/moderation`);
      } else {
        openDetail(id);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Update failed");
    } finally {
      setLoadingId(null);
    }
  };

  const rowReturnTab =
    tourDirectory
      ? "tour"
      : mode === "directory"
      ? (tabs.some((tab) => tab !== "CUSTOMERS") ? tabs.filter((tab) => tab !== "CUSTOMERS") : tabs)
          .map((tab) => tab.toLowerCase())
          .join(",")
      : filter === "CARS" || filter === "COMPANY" || filter === "PRIVATE"
        ? "cars"
        : filter === "TOUR"
          ? "tour"
          : filter === "REJECTED"
            ? "rejected"
            : "directory";
  const isTourModerationRow = (p: PartnerRow) =>
    (mode === "primary" || mode === "queue") &&
    partnerSectors(p).includes("tour") &&
    !partnerSectors(p).includes("fleet");
  const showCustomers = mode === "directory" && tabs.includes("CUSTOMERS");
  const showPartners = !(showCustomers && tabs.length === 1);

  const filters: Array<{ value: Filter; label: string; group?: DirectoryPartnerTab[] }> =
    mode === "queue"
      ? [{ value: "PENDING", label: t.pending }]
      : mode === "primary"
        ? [{ value: "PRIMARY", label: t.primary }]
        : mode === "catalog"
          ? [{ value: "DIRECTORY", label: t.directory }]
          : tourDirectory
            ? [
                { value: "TOUR", label: t.tourPartners, group: ["TOUR"] },
                { value: "REJECTED", label: t.rejected },
              ]
            : [
            { value: "CARS", label: t.partners, group: ["CARS"] },
            { value: "REJECTED", label: t.rejected },
          ];

  return (
    <div>
      {message ? (
        <p className="mb-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-950">
          {message}
        </p>
      ) : null}
      {mode === "directory" ? (
      <div className="relative mb-3">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchLabel}
          aria-label={searchLabel}
          autoComplete="off"
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3 text-base text-slate-900 shadow-sm outline-none focus:border-[#0b1f4b] focus:ring-2 focus:ring-[#0b1f4b]/20 sm:text-sm"
        />
      </div>
      ) : null}
      {(mode === "directory" && !tourDirectory) || filters.length > 1 ? (
      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((item) => {
          const group = item.group ?? [item.value as DirectoryPartnerTab];
          const badge = group
            .map((key) => filterBadges[key as Filter] ?? { count: 0, pending: 0 })
            .reduce((sum, b) => ({ count: sum.count + b.count, pending: sum.pending + b.pending }), {
              count: 0,
              pending: 0,
            });
          const hasPending = badge.pending > 0;
          const count = badge.count;
          const selected =
            mode === "directory"
              ? group.some((tab) => tabs.includes(tab))
              : filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (mode === "directory") toggleDirectoryTab(group);
                else selectFilter(item.value);
              }}
              className={cn(
                "relative min-h-10 rounded-full px-4 py-2 text-sm font-semibold transition",
                selected && !hasPending && "bg-[#0b1f4b] text-white",
                selected && hasPending && "bg-amber-400 text-amber-950 ring-2 ring-amber-500",
                !selected && !hasPending && "border bg-white text-slate-600",
                !selected &&
                  hasPending &&
                  "border border-amber-400 bg-amber-100 font-extrabold text-amber-950",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold",
                  hasPending
                    ? selected
                      ? "bg-amber-950 text-white"
                      : "bg-amber-500 text-white"
                    : selected
                      ? "bg-white/25 text-white"
                      : "bg-slate-200 text-slate-700",
                )}
                title={hasPending ? "Needs attention" : "Items in this list"}
              >
                {count > 99 ? "99+" : count}
              </span>
            </button>
          );
        })}
      </div>
      ) : mode === "queue" ? (
        <div className="mb-4">
          <span className="relative inline-flex rounded-full bg-[#0b1f4b] px-4 py-2 text-sm font-semibold text-white">
            {t.pending}
            <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-[11px] font-extrabold text-white">
              {filterBadges.PENDING.count > 99 ? "99+" : filterBadges.PENDING.count}
            </span>
          </span>
        </div>
      ) : null}

      {showPartners ? (() => {
        const showCountry = filter === "DIRECTORY" || mode === "directory";
        const hideId = filter === "DIRECTORY";
        const colCount = 8 + (hideId ? 0 : 1) + (showCountry ? 1 : 0);
        const allPicked = visibleKeys.length > 0 && selectedVisibleCount === visibleKeys.length;
        const isPrimaryQueue = mode === "primary";
        const list = (
      <>
      {!isPrimaryQueue ? (
      <PartnerSelectionBar
        locale={locale}
        total={visibleKeys.length}
        selected={selectedVisibleCount}
        onToggleAll={toggleAllPicked}
        onClear={() => setPickedKeys(new Set())}
        onSend={() => setBroadcastTargets(broadcastTargetsFromRows(rows, pickedKeys))}
      />
      ) : null}
      <ResponsiveDataList
        breakpoint="xl"
        desktop={
          <div
            className={cn(
              "max-w-full overflow-x-auto rounded-xl border",
              isPrimaryQueue ? "border-amber-200 bg-white/90" : "bg-white",
            )}
          >
            <table className="w-full table-auto text-left text-xs">
              <thead className={isPrimaryQueue ? "bg-amber-100/80" : "bg-slate-100"}>
                <tr>
                  <th className="w-8 px-2 py-1">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allPicked}
                      ref={(el) => {
                        if (el) el.indeterminate = selectedVisibleCount > 0 && !allPicked;
                      }}
                      onChange={toggleAllPicked}
                      disabled={rows.length === 0}
                      className="h-4 w-4 align-middle accent-[#0b1f4b]"
                    />
                  </th>
                  <th className="w-8 whitespace-nowrap px-1 py-1 text-center">#</th>
                  {hideId ? null : <th className="whitespace-nowrap px-2 py-1">{t.idCol}</th>}
                  <th className="whitespace-nowrap px-2 py-1">{t.nameCol}</th>
                  <th className="whitespace-nowrap px-2 py-1">{t.phoneCol}</th>
                  {showCountry ? <th className="whitespace-nowrap px-2 py-1">{t.countryCol}</th> : null}
                  <th className="whitespace-nowrap px-2 py-1">{t.typeCol}</th>
                  <th className="whitespace-nowrap px-2 py-1">{t.fleetCol}</th>
                  <th className="whitespace-nowrap px-2 py-1">{t.statusCol}</th>
                  <th className="whitespace-nowrap px-2 py-1">{t.actionsCol}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={colCount}
                      className={cn(
                        "p-6 text-center",
                        isPrimaryQueue ? "text-amber-900/70" : "text-slate-500",
                      )}
                    >
                      {t.empty}
                    </td>
                  </tr>
                ) : (
                  rows.map((p, index) => {
                    const unread = partnerUnread(p);
                    const attention = partnerAttention(p);
                    const open = expandedId === p.id;
                    return (
                      <Fragment key={p.id}>
                        <tr
                          className={cn(
                            "border-t border-l-4",
                            p.status === "PENDING_REMODERATION"
                              ? "border-l-amber-400 bg-amber-100"
                              : attention > 0
                                ? isPrimaryQueue
                                  ? "border-l-amber-500 bg-amber-100"
                                  : "border-l-orange-500 bg-orange-100"
                                : "border-l-transparent bg-white",
                            isPicked(p) && "bg-sky-50",
                          )}
                        >
                          <td className="px-2 py-0.5 align-middle">
                            <input
                              type="checkbox"
                              aria-label={p.displayName}
                              checked={partnerCheckState(p).checked}
                              ref={(el) => {
                                if (el) el.indeterminate = partnerCheckState(p).indeterminate;
                              }}
                              onChange={() => togglePartnerKeys(p)}
                              className="h-4 w-4 align-middle accent-[#0b1f4b]"
                            />
                          </td>
                          <td className="px-1 py-0.5 text-center align-middle font-bold tabular-nums text-slate-500">
                            {index + 1}
                          </td>
                          {hideId ? null : (
                          <td
                            className={cn(
                              "max-w-[9rem] px-2 py-1 align-middle font-mono font-bold leading-tight",
                              attention > 0
                                ? isPrimaryQueue
                                  ? "text-amber-950"
                                  : "text-orange-950"
                                : "",
                            )}
                          >
                            <span className="block break-all">{p.idNumber}</span>
                            {p.partnerCodeLabel ? (
                              mode === "queue" || isPrimaryQueue ? (
                                <button
                                  type="button"
                                  onClick={() => openDetail(p.id)}
                                  className={cn(
                                    "block text-[10px] font-bold hover:underline",
                                    isPrimaryQueue ? "text-amber-900" : "text-emerald-800",
                                  )}
                                >
                                  {p.partnerCodeLabel}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openDetail(p.id)}
                                  className="block text-left text-sm font-extrabold text-sky-800 hover:underline"
                                >
                                  {p.partnerCodeLabel}
                                </button>
                              )
                            ) : mode === "queue" ? (
                              <button
                                type="button"
                                onClick={() => openDetail(p.id)}
                                className="block text-[10px] font-bold text-emerald-800 hover:underline"
                              >
                                Open review
                              </button>
                            ) : null}
                            {tourDirectory && p.fleetLink ? (
                              <PartnerFleetLink fleet={p.fleetLink} name={p.displayName} />
                            ) : null}
                          </td>
                          )}
                          <td className="min-w-[8rem] max-w-[13rem] px-2 py-1 align-middle leading-tight">
                            <button
                              type="button"
                              onClick={() => openDetail(p.id)}
                              className={cn(
                                "block text-left font-semibold [overflow-wrap:anywhere] hover:underline",
                                attention > 0
                                  ? isPrimaryQueue
                                    ? "font-extrabold text-amber-950"
                                    : "font-extrabold text-orange-950"
                                  : "text-sky-800",
                              )}
                            >
                              {p.displayName}
                            </button>
                            <span
                              className={cn(
                                "block break-all text-[10px]",
                                attention > 0
                                  ? isPrimaryQueue
                                    ? "font-semibold text-amber-900/80"
                                    : "font-semibold text-orange-900/80"
                                  : "text-slate-500",
                              )}
                            >
                              {p.email}
                            </span>
                            {hideId && p.partnerCodeLabel ? (
                              <button
                                type="button"
                                onClick={() => openDetail(p.id)}
                                className="block text-left text-sm font-extrabold text-sky-800 hover:underline"
                              >
                                {p.partnerCodeLabel}
                              </button>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-2 py-0.5 align-middle">
                            <PartnerPhoneChecks
                              partnerId={p.id}
                              phone={p.phone}
                              secondaryPhone={p.secondaryPhone}
                              picked={pickedKeys}
                              onToggle={toggleKey}
                              emptyLabel={noPhoneLabel}
                            />
                          </td>
                          {showCountry ? (
                            <td className="max-w-[10rem] px-2 py-1 align-middle leading-tight text-slate-700">
                              <PartnerCountriesCell country={p.country} countryIso2s={p.countryIso2s} />
                            </td>
                          ) : null}
                          <td
                            className={cn(
                              "whitespace-nowrap px-2 py-0.5 align-middle",
                              attention > 0 &&
                                (isPrimaryQueue
                                  ? "font-semibold text-amber-950"
                                  : "font-semibold text-orange-950"),
                            )}
                          >
                            {partnerTypeLabel(p)}
                          </td>
                          <td
                            className={cn(
                              "whitespace-nowrap px-2 py-0.5 align-middle",
                              attention > 0 &&
                                (isPrimaryQueue
                                  ? "font-semibold text-amber-950"
                                  : "font-semibold text-orange-950"),
                            )}
                          >
                            <span className="font-bold">
                              {(p.businessSectors || []).includes("tour") &&
                              !(p.businessSectors || []).includes("fleet")
                                ? `${p.fleet.primary} ${uiText(locale, "tours", "ტური", "туров")}`
                                : p.fleet.primary}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-0.5 align-middle">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[10px] font-semibold leading-4",
                                p.status === "REJECTED"
                                  ? "bg-red-600 text-white"
                                  : p.status === "APPROVED" || p.status === "SUSPENDED"
                                    ? "bg-emerald-600 text-white"
                                    : attention > 0 ||
                                        p.status === "PENDING" ||
                                        p.status === "INVITED" ||
                                        p.status === "PENDING_FINAL" ||
                                        p.status === "NEEDS_CORRECTION" ||
                                        p.status === "PENDING_REMODERATION"
                                      ? "bg-amber-400 text-amber-950"
                                      : "bg-slate-100",
                              )}
                            >
                              {localizedPartnerStatus(locale, p.status)}
                              {attention > 0 ? (
                                <span
                                  className={cn(
                                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white",
                                    isPrimaryQueue ? "bg-amber-700" : "bg-orange-500",
                                  )}
                                >
                                  {attention > 99 ? "99+" : attention}
                                </span>
                              ) : null}
                            </span>
                            {p.telegramActive !== undefined ? (
                              <div className="mt-1">
                                <PartnerTelegramBadge
                                  active={p.telegramActive}
                                  locale={locale}
                                  className="max-w-[11rem]"
                                />
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-1 align-middle">
                            <div className="flex flex-col items-stretch gap-1">
                              {filter === "REJECTED" || unread > 0 ? (
                                <button
                                  type="button"
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-bold",
                                    attention > 0 &&
                                      (isPrimaryQueue
                                        ? "border-amber-400 bg-white text-amber-950"
                                        : "border-orange-400 bg-white text-orange-950"),
                                  )}
                                  onClick={() => void toggleExpand(p.id)}
                                >
                                  {open ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                  Messages{unread > 0 ? ` (${unread})` : ""}
                                </button>
                              ) : null}
                              {p.status === "PENDING" ? (
                                <button
                                  type="button"
                                  disabled={loadingId === p.id}
                                  className="rounded-lg bg-green-600 px-3 py-1 text-xs font-bold text-white"
                                  onClick={() => runAction(p.id, "INVITE")}
                                >
                                  Approve & invite
                                </button>
                              ) : null}
                              {p.status === "PENDING_FINAL" ||
                              p.status === "NEEDS_CORRECTION" ||
                              p.status === "PENDING_REMODERATION" ? (
                                <button
                                  type="button"
                                  disabled={loadingId === p.id}
                                  className="rounded-lg bg-green-600 px-3 py-1 text-xs font-bold text-white"
                                  onClick={() => runAction(p.id, "FINAL_APPROVE")}
                                >
                                  {p.status === "PENDING_REMODERATION"
                                    ? "Approve remoderation"
                                    : "Final approve"}
                                </button>
                              ) : null}
                              <PartnerRowActions
                                compact
                                partnerId={p.id}
                                email={p.email}
                                phone={p.phone}
                                status={p.status}
                                returnTab={rowReturnTab}
                                tourModerationDelete={isTourModerationRow(p)}
                              />
                            </div>
                          </td>
                        </tr>
                        {open ? (
                          <tr className="border-t bg-slate-50">
                            <td colSpan={colCount} className="p-4">
                              <div className="space-y-3">
                                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                  Application history
                                </p>
                                {expandedMessages.length === 0 ? (
                                  <p className="text-sm text-slate-500">{uiText(locale, "No stored messages yet.", "შენახული შეტყობინება ჯერ არ არის.", "Сохранённых сообщений пока нет.")}</p>
                                ) : (
                                  expandedMessages
                                    .slice()
                                    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                                    .map((msg) => (
                                      <div
                                        key={msg.id}
                                        className={cn(
                                          "rounded-xl border bg-white p-3 text-sm",
                                          msg.kind === "REAPPLY" && !msg.readByAdmin
                                            ? "border-amber-300 ring-1 ring-amber-200"
                                            : "border-slate-200",
                                        )}
                                      >
                                        <div className="mb-2 flex flex-wrap items-center gap-2">
                                          <span
                                            className={cn(
                                              "rounded-full px-2 py-0.5 text-[11px] font-bold uppercase",
                                              msg.kind === "REAPPLY"
                                                ? "bg-amber-100 text-amber-900"
                                                : "bg-slate-100 text-slate-700",
                                            )}
                                          >
                                            {msg.kind === "REAPPLY" ? "New request" : "Original"}
                                          </span>
                                          <span className="text-xs text-slate-500">
                                            {new Date(msg.createdAt).toLocaleString()}
                                          </span>
                                        </div>
                                        <ApplicationSnapshotView snapshot={msg.snapshot} />
                                      </div>
                                    ))
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        }
        mobile={
          rows.length === 0 ? (
            <p
              className={cn(
                "rounded-xl border p-6 text-center text-sm",
                isPrimaryQueue
                  ? "border-amber-200 bg-white/90 text-amber-900/70"
                  : "bg-white text-slate-500",
              )}
            >
              {t.empty}
            </p>
          ) : (
            rows.map((p, index) => {
              const unread = partnerUnread(p);
              const attention = partnerAttention(p);
              const open = expandedId === p.id;
              return (
                <MobileDataCard
                  key={p.id}
                  className={cn(
                    "border-l-4",
                    p.status === "PENDING_REMODERATION"
                      ? "border-l-amber-400 bg-amber-50"
                      : attention > 0
                        ? isPrimaryQueue
                          ? "border-l-amber-500 bg-amber-50"
                          : "border-l-orange-500 bg-orange-50"
                        : "border-l-transparent",
                    isPicked(p) && "ring-2 ring-sky-300",
                  )}
                >
                  <label className="-mt-1 mb-1 flex min-h-10 cursor-pointer items-center gap-2 border-b border-slate-100 pb-1 text-sm font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={partnerCheckState(p).checked}
                      ref={(el) => {
                        if (el) el.indeterminate = partnerCheckState(p).indeterminate;
                      }}
                      onChange={() => togglePartnerKeys(p)}
                      className="h-5 w-5 accent-[#0b1f4b]"
                    />
                    <span className="shrink-0 tabular-nums text-slate-500">{index + 1}.</span>
                    <span className="min-w-0 truncate">{p.displayName}</span>
                  </label>
                  {showCountry && !hideId ? (
                    <MobileDataRow label={t.countryCol}>
                      <div className="flex justify-end font-semibold text-slate-800">
                        <PartnerCountriesCell country={p.country} countryIso2s={p.countryIso2s} />
                      </div>
                    </MobileDataRow>
                  ) : null}
                  <MobileDataRow label={hideId ? t.countryCol : t.idCol}>
                    {hideId ? (
                      <div className="flex justify-end font-semibold text-slate-800">
                        <PartnerCountriesCell country={p.country} countryIso2s={p.countryIso2s} />
                      </div>
                    ) : (
                    <div
                      className={cn(
                        "text-end font-mono font-bold",
                        attention > 0 && (isPrimaryQueue ? "text-amber-950" : "text-orange-950"),
                      )}
                    >
                      <div>{p.idNumber}</div>
                      {p.partnerCodeLabel ? (
                        mode === "queue" || isPrimaryQueue ? (
                          <button
                            type="button"
                            onClick={() => openDetail(p.id)}
                            className={cn(
                              "mt-0.5 block text-[11px] font-bold hover:underline",
                              isPrimaryQueue ? "text-amber-900" : "text-emerald-800",
                            )}
                          >
                            {p.partnerCodeLabel}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openDetail(p.id)}
                            className="mt-0.5 ms-auto block min-h-10 text-end text-sm font-extrabold text-sky-800 hover:underline"
                          >
                            {p.partnerCodeLabel}
                          </button>
                        )
                      ) : mode === "queue" ? (
                        <button
                          type="button"
                          onClick={() => openDetail(p.id)}
                          className="mt-0.5 block text-[11px] font-bold text-emerald-800 hover:underline"
                        >
                          Open review
                        </button>
                      ) : null}
                      {tourDirectory && p.fleetLink ? (
                        <PartnerFleetLink fleet={p.fleetLink} name={p.displayName} mobile />
                      ) : null}
                    </div>
                    )}
                  </MobileDataRow>
                  <MobileDataRow label={t.nameCol}>
                    <div className="text-end">
                      <button
                        type="button"
                        onClick={() => openDetail(p.id)}
                        className={cn(
                          "font-semibold hover:underline",
                          attention > 0
                            ? isPrimaryQueue
                              ? "font-extrabold text-amber-950"
                              : "font-extrabold text-orange-950"
                            : "text-sky-800",
                        )}
                      >
                        {p.displayName}
                      </button>
                      <p
                        className={cn(
                          "text-xs",
                          attention > 0
                            ? isPrimaryQueue
                              ? "font-semibold text-amber-900/80"
                              : "font-semibold text-orange-900/80"
                            : "text-slate-500",
                        )}
                      >
                        {p.email}
                      </p>
                    </div>
                  </MobileDataRow>
                  <MobileDataRow label={t.phoneCol}>
                    <PartnerPhoneChecks
                      partnerId={p.id}
                      phone={p.phone}
                      secondaryPhone={p.secondaryPhone}
                      picked={pickedKeys}
                      onToggle={toggleKey}
                      emptyLabel={noPhoneLabel}
                      align="end"
                    />
                  </MobileDataRow>
                  <MobileDataRow label={t.typeCol}>
                    <span
                      className={cn(
                        attention > 0 &&
                          (isPrimaryQueue
                            ? "font-semibold text-amber-950"
                            : "font-semibold text-orange-950"),
                      )}
                    >
                      {partnerTypeLabel(p)}
                    </span>
                  </MobileDataRow>
                  <MobileDataRow
                    label={
                      (p.businessSectors || []).includes("tour") && !(p.businessSectors || []).includes("fleet")
                        ? uiText(locale, "Tours", "ტურები", "Туры")
                        : t.fleetCol
                    }
                  >
                    <div
                      className={cn(
                        "text-end",
                        attention > 0 &&
                          (isPrimaryQueue
                            ? "font-semibold text-amber-950"
                            : "font-semibold text-orange-950"),
                      )}
                    >
                      <span className="font-bold">
                        {(p.businessSectors || []).includes("tour") &&
                        !(p.businessSectors || []).includes("fleet")
                          ? `${p.fleet.primary} ${uiText(locale, "tours", "ტური", "туров")}`
                          : p.fleet.primary}
                      </span>
                    </div>
                  </MobileDataRow>
                  <MobileDataRow label={t.statusCol}>
                    <span
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full px-2 py-1 text-xs font-semibold",
                        p.status === "REJECTED"
                          ? "bg-red-600 text-white"
                          : p.status === "APPROVED" || p.status === "SUSPENDED"
                            ? "bg-emerald-600 text-white"
                            : attention > 0 ||
                                p.status === "PENDING" ||
                                p.status === "INVITED" ||
                                p.status === "PENDING_FINAL" ||
                                p.status === "NEEDS_CORRECTION" ||
                                p.status === "PENDING_REMODERATION"
                              ? "bg-amber-400 text-amber-950"
                              : "bg-slate-100",
                      )}
                    >
                      {localizedPartnerStatus(locale, p.status)}
                      {attention > 0 ? (
                        <span
                          className={cn(
                            "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white",
                            isPrimaryQueue ? "bg-amber-700" : "bg-orange-500",
                          )}
                        >
                          {attention > 99 ? "99+" : attention}
                        </span>
                      ) : null}
                    </span>
                    {p.telegramActive !== undefined ? (
                      <div className="mt-1 flex justify-end">
                        <PartnerTelegramBadge active={p.telegramActive} locale={locale} className="text-xs" />
                      </div>
                    ) : null}
                  </MobileDataRow>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {filter === "REJECTED" || unread > 0 ? (
                      <button
                        type="button"
                        className={cn(
                          "inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-xs font-bold",
                          attention > 0 &&
                            (isPrimaryQueue
                              ? "border-amber-400 bg-white text-amber-950"
                              : "border-orange-400 bg-white text-orange-950"),
                        )}
                        onClick={() => void toggleExpand(p.id)}
                      >
                        {open ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        Messages{unread > 0 ? ` (${unread})` : ""}
                      </button>
                    ) : null}
                    {p.status === "PENDING" ? (
                      <button
                        type="button"
                        disabled={loadingId === p.id}
                        className="min-h-11 rounded-lg bg-green-600 px-3 text-xs font-bold text-white"
                        onClick={() => runAction(p.id, "INVITE")}
                      >
                        Approve & invite
                      </button>
                    ) : null}
                    {p.status === "PENDING_FINAL" ||
                    p.status === "NEEDS_CORRECTION" ||
                    p.status === "PENDING_REMODERATION" ? (
                      <button
                        type="button"
                        disabled={loadingId === p.id}
                        className="min-h-11 rounded-lg bg-green-600 px-3 text-xs font-bold text-white"
                        onClick={() => runAction(p.id, "FINAL_APPROVE")}
                      >
                        {p.status === "PENDING_REMODERATION"
                          ? "Approve remoderation"
                          : "Final approve"}
                      </button>
                    ) : null}
                    <div className="w-full [&_button]:min-h-11">
                      <PartnerRowActions
                        partnerId={p.id}
                        email={p.email}
                        phone={p.phone}
                        status={p.status}
                        returnTab={rowReturnTab}
                        tourModerationDelete={isTourModerationRow(p)}
                      />
                    </div>
                  </div>
                  {open ? (
                    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Application history
                      </p>
                      {expandedMessages.length === 0 ? (
                        <p className="text-sm text-slate-500">{uiText(locale, "No stored messages yet.", "შენახული შეტყობინება ჯერ არ არის.", "Сохранённых сообщений пока нет.")}</p>
                      ) : (
                        expandedMessages
                          .slice()
                          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                          .map((msg) => (
                            <div
                              key={msg.id}
                              className={cn(
                                "rounded-xl border bg-white p-3 text-sm",
                                msg.kind === "REAPPLY" && !msg.readByAdmin
                                  ? "border-amber-300 ring-1 ring-amber-200"
                                  : "border-slate-200",
                              )}
                            >
                              <div className="mb-2 flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[11px] font-bold uppercase",
                                    msg.kind === "REAPPLY"
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-slate-100 text-slate-700",
                                  )}
                                >
                                  {msg.kind === "REAPPLY" ? "New request" : "Original"}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {new Date(msg.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <ApplicationSnapshotView snapshot={msg.snapshot} />
                            </div>
                          ))
                      )}
                    </div>
                  ) : null}
                </MobileDataCard>
              );
            })
          )
        }
      />
      {selectedVisibleCount > 0 ? <div aria-hidden className="h-24" /> : null}
      </>
        );
        // Primary queue chrome lives in ModerationHub (merged yellow application panel).
        return list;
      })() : null}
      {broadcastTargets ? (
        <PartnerBroadcastModal
          targets={broadcastTargets}
          locale={locale}
          onClose={() => setBroadcastTargets(null)}
        />
      ) : null}
    </div>
  );
}