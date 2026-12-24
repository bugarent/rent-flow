import "server-only";

import { createSign } from "node:crypto";
import { after } from "next/server";
import { SITE_URL, absoluteUrl } from "@/lib/seo/config";
import { SITE_DOMAIN } from "@/lib/brand";
import {
  SEO_LANDING_LOCALES,
  clearSeoLocationCache,
  findSeoLocationByCode,
  listSeoLocations,
  locationSeoSlug,
  seoLandingPath,
} from "@/lib/seo/location-landings";
import { normalizeLocationCode } from "@/lib/catalog/search-places";
import { clearSeoCoverageCache } from "@/lib/server/seo-coverage";
import { revalidatePublishedContent } from "@/lib/server/revalidate-public-content";
import { revalidatePath } from "next/cache";

export type IndexingNotifyInput = {
  /** Location code (IATA or CITY-…) that changed. */
  code?: string | null;
  /** Explicit absolute or site-relative paths to ping. */
  paths?: string[];
  /** When true, also ping `/` and `/sitemap.xml`. */
  includeHomeAndSitemap?: boolean;
};

function indexNowKey(): string {
  return String(process.env.INDEXNOW_KEY || "").trim();
}

export function indexNowKeyLocation(): string {
  return `${SITE_URL}/.well-known/indexnow.txt`;
}

function hostFromSiteUrl(): string {
  try {
    return new URL(SITE_URL).host;
  } catch {
    return SITE_DOMAIN;
  }
}

function toAbsoluteUrls(paths: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of paths) {
    const value = String(raw || "").trim();
    if (!value) continue;
    const url = value.startsWith("http") ? value.replace(/\/$/, "") || value : absoluteUrl(value);
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

async function resolveLocationPaths(code: string): Promise<string[]> {
  const normalized = normalizeLocationCode(code);
  if (!normalized) return [];
  const locations = await listSeoLocations().catch(() => []);
  const match = findSeoLocationByCode(locations, normalized);
  const slug = match?.slug || locationSeoSlug({
    kind: /^CITY-/i.test(normalized) ? "city" : "airport",
    cityName: match?.cityName || normalized,
    code: normalized,
    iata: /^CITY-/i.test(normalized) ? undefined : normalized,
  });
  const paths: string[] = [];
  if (slug) {
    for (const locale of SEO_LANDING_LOCALES) {
      paths.push(seoLandingPath(locale, slug));
    }
  }
  if (!/^CITY-/i.test(normalized) && normalized.length <= 4) {
    paths.push(`/airport/${encodeURIComponent(normalized)}`);
  }
  paths.push("/locations");
  paths.push("/sitemap-html");
  return paths;
}

export async function collectIndexingUrls(input: IndexingNotifyInput): Promise<string[]> {
  const paths: string[] = [...(input.paths || [])];
  if (input.code) {
    paths.push(...(await resolveLocationPaths(input.code)));
  }
  if (input.includeHomeAndSitemap !== false) {
    paths.push("/", "/sitemap.xml", "/locations", "/sitemap-html");
  }
  return toAbsoluteUrls(paths);
}

export function revalidateLocationSeoPaths(urls: string[]) {
  clearSeoCoverageCache();
  clearSeoLocationCache();
  revalidatePublishedContent();
  try {
    revalidatePath("/sitemap.xml");
    revalidatePath("/robots.txt");
    revalidatePath("/locations");
    revalidatePath("/sitemap-html");
  } catch (error) {
    console.warn("[indexing] revalidate sitemap", error);
  }
  for (const url of urls) {
    try {
      const path = url.startsWith("http") ? new URL(url).pathname : url;
      if (path && path !== "/") revalidatePath(path);
    } catch {
      /* ignore bad url */
    }
  }
}

async function submitIndexNow(urls: string[]): Promise<{ ok: boolean; status?: number; detail?: string }> {
  const key = indexNowKey();
  if (!key) {
    return { ok: false, detail: "INDEXNOW_KEY not set" };
  }
  if (!urls.length) return { ok: true, detail: "no urls" };

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: hostFromSiteUrl(),
        key,
        keyLocation: indexNowKeyLocation(),
        urlList: urls.slice(0, 10_000),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const detail = await res.text().catch(() => "");
    if (res.status === 200 || res.status === 202) {
      console.info("[indexing] IndexNow ok", res.status, urls.length);
      return { ok: true, status: res.status };
    }
    console.warn("[indexing] IndexNow", res.status, detail.slice(0, 300));
    return { ok: false, status: res.status, detail: detail.slice(0, 300) };
  } catch (error) {
    console.warn("[indexing] IndexNow failed", error);
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

type GoogleServiceAccount = {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
};

function parseGoogleCredentials(): GoogleServiceAccount | null {
  const raw = String(process.env.GOOGLE_INDEXING_CREDENTIALS || "").trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GoogleServiceAccount;
  } catch {
    try {
      return JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as GoogleServiceAccount;
    } catch {
      console.warn("[indexing] GOOGLE_INDEXING_CREDENTIALS is not valid JSON");
      return null;
    }
  }
}

function base64Url(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function googleAccessToken(creds: GoogleServiceAccount): Promise<string | null> {
  const email = creds.client_email?.trim();
  const key = creds.private_key?.replace(/\\n/g, "\n");
  if (!email || !key) return null;
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/indexing",
      aud: creds.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = base64Url(signer.sign(key));
  const assertion = `${unsigned}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const res = await fetch(creds.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    console.warn("[indexing] Google token", res.status, (await res.text().catch(() => "")).slice(0, 200));
    return null;
  }
  const json = (await res.json()) as { access_token?: string };
  return json.access_token || null;
}

async function submitGoogleIndexing(
  urls: string[],
  type: "URL_UPDATED" | "URL_DELETED" = "URL_UPDATED",
): Promise<{ ok: boolean; skipped?: boolean; detail?: string }> {
  const creds = parseGoogleCredentials();
  if (!creds) {
    return { ok: true, skipped: true, detail: "GOOGLE_INDEXING_CREDENTIALS not set" };
  }
  try {
    const token = await googleAccessToken(creds);
    if (!token) return { ok: false, detail: "token_failed" };

    let okCount = 0;
    for (const url of urls.slice(0, 100)) {
      const res = await fetch("https://indexing.googleapis.com/v3/urlNotifications:publish", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url, type }),
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) {
        okCount += 1;
      } else {
        console.warn(
          "[indexing] Google URL_UPDATED",
          res.status,
          url,
          (await res.text().catch(() => "")).slice(0, 200),
        );
      }
    }
    console.info("[indexing] Google Indexing", okCount, "/", Math.min(urls.length, 100));
    return { ok: okCount > 0 || urls.length === 0 };
  } catch (error) {
    console.warn("[indexing] Google Indexing failed", error);
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Revalidate public SEO surfaces and notify IndexNow / Google Indexing.
 * Safe to call from `after()` — never throws to the caller.
 */
export async function notifySearchEnginesOfLocationChange(
  input: IndexingNotifyInput,
): Promise<void> {
  try {
    const urls = await collectIndexingUrls(input);
    revalidateLocationSeoPaths(urls);
    await Promise.allSettled([submitIndexNow(urls), submitGoogleIndexing(urls, "URL_UPDATED")]);
  } catch (error) {
    console.warn("[indexing] notify failed", error);
  }
}

/** Fire-and-forget after the admin response is sent. */
export function scheduleLocationIndexing(input: IndexingNotifyInput) {
  try {
    after(() =>
      notifySearchEnginesOfLocationChange(input).catch((error) =>
        console.warn("[indexing] after() failed", error),
      ),
    );
  } catch {
    // `after()` unavailable outside a request — run inline without blocking forever.
    void notifySearchEnginesOfLocationChange(input);
  }
}
