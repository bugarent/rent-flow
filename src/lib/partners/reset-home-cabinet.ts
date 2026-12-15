/** After login, force the partner portal onto the main (root) country cabinet. */
export async function resetPartnerHomeCabinet() {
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
