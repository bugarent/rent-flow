import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";

/**
 * Login → partner row lookup used by every cabinet page (access check + active cabinet).
 * Only the few identity columns are read, and a hit is reused for a few seconds, so opening
 * another cabinet window does not repeat the same database round trips.
 * Rows that cannot open the portal yet are never kept, so an approval shows up immediately.
 */
export type PartnerIdentity = {
  id: string;
  email: string;
  companyName: string;
  status: string;
  parentPartnerId: string | null;
  operationCountryIso2: string | null;
};

const TTL_MS = 10_000;
const MAX_ENTRIES = 500;
const memory = new Map<string, { at: number; value: PartnerIdentity }>();

async function queryIdentity(userId: string): Promise<PartnerIdentity | null> {
  const hit = memory.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const row = await prisma.partner.findUnique({
    where: { userId },
    select: {
      id: true,
      email: true,
      companyName: true,
      status: true,
      parentPartnerId: true,
      operationCountryIso2: true,
    },
  });
  if (!row) return null;
  if (partnerCanAccessPortal(row.status)) {
    if (memory.size >= MAX_ENTRIES) memory.clear();
    memory.set(userId, { at: Date.now(), value: row });
  }
  return row;
}

export function forgetPartnerIdentity(userId: string) {
  memory.delete(userId);
}

/** Deduplicated within one request, and reused across requests for a few seconds. */
export const loadPartnerIdentityByUserId = cache(queryIdentity);
