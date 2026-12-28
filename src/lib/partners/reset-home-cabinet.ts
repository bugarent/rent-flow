import { PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE } from "@/lib/i18n/partner-config";
import { clearPref } from "@/lib/i18n/pref-storage";

/** After login, force the partner portal onto the main (root) country cabinet. */
export async function resetPartnerHomeCabinet() {
  clearPref(PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE);
  try {
    await fetch("/api/partners/country-cabinets/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partnerId: null }),
      cache: "no-store",
    });
  } catch {
    /* best-effort — next page still resolves to root when cookie is missing */
  }
}
