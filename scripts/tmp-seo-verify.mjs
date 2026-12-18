const SITE = "https://rentairportcars.com";

async function fetchMeta(path) {
  const res = await fetch(`${SITE}${path}`, {
    redirect: "manual",
    headers: { "user-agent": "Mozilla/5.0 SEO-verify" },
  });
  const status = res.status;
  const location = res.headers.get("location");
  let html = "";
  if (status === 200) html = await res.text();
  const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || "";
  const canonical =
    (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i) ||
      [])[1] || "";
  const robots =
    (html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']robots["']/i) ||
      [])[1] || "";
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, "").trim()
  );
  const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
    .slice(0, 3);
  return { path, status, location, title: title.trim(), canonical, robots, h1, h2 };
}

async function sitemapStats() {
  const res = await fetch(`${SITE}/sitemap.xml`);
  const xml = await res.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const tours = urls.filter((u) => u.includes("/tours"));
  const places = urls.filter((u) => u.includes("/tours/place/"));
  const details = urls.filter(
    (u) => u.includes("/tours/") && !u.endsWith("/tours") && !u.includes("/tours/place/")
  );
  const landings = urls.filter((u) => /\/(en|ka|ru|de|fr|es|it|pl|tr|ar|zh|ja|ko|pt)\//.test(u) || /\/car-rental\//.test(u));
  const localeHits = {};
  for (const u of urls) {
    const m = u.match(/https:\/\/rentairportcars\.com\/([a-z]{2})(\/|$)/);
    if (m) localeHits[m[1]] = (localeHits[m[1]] || 0) + 1;
  }
  const withLastmod = (xml.match(/<lastmod>/g) || []).length;
  return {
    status: res.status,
    total: urls.length,
    toursHub: urls.filter((u) => u.endsWith("/tours")).length,
    places: places.length,
    details: details.length,
    samplePlaces: places.slice(0, 5),
    sampleDetails: details.slice(0, 5),
    localeHits,
    withLastmod,
    landingsApprox: landings.length,
  };
}

const paths = [
  "/tours",
  "/tours/place/KUTAISI",
  "/tours/kutaisi-gelati-bagrati-motsameta",
  "/tours/this-slug-does-not-exist-xyz",
  "/tours?place=KUT",
  "/tours?date=2026-06-01",
];

const results = [];
for (const p of paths) results.push(await fetchMeta(p));
const sm = await sitemapStats();
console.log(JSON.stringify({ results, sitemap: sm }, null, 2));
