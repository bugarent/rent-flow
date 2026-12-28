import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { decode } from "next-auth/jwt";
import { sessionCookieName } from "@/lib/auth/portals";

/**
 * Partner row an admin opened when that row shares a login with another partner.
 * Read from the signed session token, so a partner cannot choose it themselves.
 */
export const adminPinnedPartnerId = cache(async (userId: string): Promise<string> => {
  try {
    const token = (await cookies()).get(sessionCookieName("partner"))?.value;
    if (!token) return "";
    const claims = await decode({ token, secret: process.env.NEXTAUTH_SECRET ?? "dev-rentairportcars-secret" });
    if (!claims?.openedByAdmin || String(claims.id || claims.sub || "") !== userId) return "";
    return typeof claims.adminCabinetPartnerId === "string" ? claims.adminCabinetPartnerId : "";
  } catch {
    return "";
  }
});
