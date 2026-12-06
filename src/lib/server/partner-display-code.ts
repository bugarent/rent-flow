import "server-only";

import { formatPartnerCode } from "@/lib/ids";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";

/**
 * One PRT for the whole login family: country cabinets inherit the parent's code.
 */
export async function resolvePartnerDisplayCode(input: {
  id: string;
  sequentialNumber?: number | null;
  parentPartnerId?: string | null;
}): Promise<{ sequentialNumber: number | null; partnerCode: string | null }> {
  const own = input.sequentialNumber ?? null;
  if (!input.parentPartnerId) {
    return { sequentialNumber: own, partnerCode: formatPartnerCode(own) };
  }
  try {
    const parent = await prisma.partner.findUnique({
      where: { id: input.parentPartnerId },
      select: { sequentialNumber: true },
    });
    const seq = parent?.sequentialNumber ?? own;
    return { sequentialNumber: seq, partnerCode: formatPartnerCode(seq) };
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
    return { sequentialNumber: own, partnerCode: formatPartnerCode(own) };
  }
}

/** Batch-resolve display PRT codes for admin lists (parent map). */
export function displayCodesFromParentMap(
  rows: Array<{ id: string; sequentialNumber: number | null; parentPartnerId?: string | null }>,
  parentSeqById: Map<string, number | null>,
): Map<string, { sequentialNumber: number | null; partnerCode: string | null }> {
  const out = new Map<string, { sequentialNumber: number | null; partnerCode: string | null }>();
  for (const row of rows) {
    const seq = row.parentPartnerId
      ? (parentSeqById.get(row.parentPartnerId) ?? null)
      : row.sequentialNumber;
    out.set(row.id, { sequentialNumber: seq, partnerCode: formatPartnerCode(seq) });
  }
  return out;
}
