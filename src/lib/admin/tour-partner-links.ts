import { formatPartnerCode, formatTourCode } from "@/lib/ids";
import { effectiveBusinessSectors } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";

export type TourLinkPartnerInput = {
  id: string;
  companyName: string;
  sequentialNumber: number | null;
  parentPartnerId?: string | null;
  status: string;
  companySettings?: unknown;
};

export type TourLinkPartner = {
  id: string;
  name: string;
  tourCode: string;
  tourDetailId: string;
  fleetCode: string;
  fleetDetailId: string;
};

type Node = {
  id: string;
  name: string;
  status: string;
  parentId: string;
  groupId: string;
  fleet: boolean;
  tour: boolean;
  fleetCode: string;
  tourCode: string;
};

function toNode(row: TourLinkPartnerInput): Node {
  const settings = parseCompanySettings(row.companySettings);
  const sectors = effectiveBusinessSectors(settings.businessSectors);
  return {
    id: row.id,
    name: row.companyName || row.id,
    status: row.status,
    parentId: row.parentPartnerId || "",
    groupId: settings.multiSectorGroupId || "",
    fleet: sectors.includes("fleet"),
    tour: sectors.includes("tour"),
    fleetCode: formatPartnerCode(row.sequentialNumber) || "",
    tourCode: formatTourCode(settings.tourSequentialNumber) || "",
  };
}

function rank(node: Node) {
  if (node.status === "APPROVED" || node.status === "PENDING_REMODERATION") return 0;
  if (node.status === "REJECTED" || node.status === "SUSPENDED") return 2;
  return 1;
}

function best(nodes: Node[] | undefined): Node | undefined {
  return nodes?.slice().sort((a, b) => rank(a) - rank(b))[0];
}

function push(map: Map<string, Node[]>, key: string, node: Node) {
  if (!key) return;
  const list = map.get(key) || [];
  list.push(node);
  map.set(key, list);
}

/**
 * Pair each partner with the car partner and the tour partner of the same account.
 * A PRT number stored on a tour-only row is ignored: that row is not in the car partners list.
 */
export function buildTourPartnerLinks(rows: TourLinkPartnerInput[]) {
  const nodes = rows.map(toNode);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const fleetByGroup = new Map<string, Node[]>();
  const tourByGroup = new Map<string, Node[]>();
  const tourByParent = new Map<string, Node[]>();
  const tourByCode = new Map<string, Node[]>();

  for (const node of nodes) {
    if (node.fleet && node.fleetCode && !node.parentId) push(fleetByGroup, node.groupId, node);
    if (node.tour && node.tourCode) {
      push(tourByGroup, node.groupId, node);
      push(tourByParent, node.parentId, node);
      push(tourByCode, node.tourCode, node);
    }
  }

  const fleetFor = (node: Node): Node | undefined => {
    if (node.fleet && node.fleetCode) return node;
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent?.fleet && parent.fleetCode) return parent;
    return best(fleetByGroup.get(node.groupId || parent?.groupId || ""));
  };

  const tourFor = (node: Node): Node | undefined => {
    if (node.tour && node.tourCode) return node;
    return best(tourByParent.get(node.id)) || best(tourByGroup.get(node.groupId));
  };

  const link = (owner: Node, tour: Node | undefined): TourLinkPartner => {
    const fleet = fleetFor(tour || owner) || fleetFor(owner);
    return {
      id: owner.id,
      name: owner.name,
      tourCode: tour?.tourCode || "",
      tourDetailId: tour?.id || "",
      fleetCode: fleet?.fleetCode || "",
      fleetDetailId: fleet?.id || "",
    };
  };

  const links = new Map<string, TourLinkPartner>();
  for (const node of nodes) links.set(node.id, link(node, tourFor(node)));

  return {
    resolve(partnerId: string, storedCode?: string | null): TourLinkPartner | undefined {
      const code = String(storedCode || "").trim().toUpperCase();
      const owner = byId.get(partnerId);
      const known = links.get(partnerId);
      if (known?.tourCode || !code.startsWith("TOUR-")) return known;
      const tour = best(tourByCode.get(code));
      if (!tour) return known;
      return link(owner || tour, tour);
    },
  };
}
