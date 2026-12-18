async function check(u) {
  const r = await fetch(u, { redirect: "manual" });
  const loc = r.headers.get("location");
  if (r.status >= 300 && r.status < 400) {
    console.log(JSON.stringify({ u, status: r.status, loc }));
    return;
  }
  const body = await r.text();
  const title = (body.match(/<title[^>]*>([^<]*)/i) || [])[1] || "";
  const canonical =
    (body.match(/rel=["']canonical["'][^>]*href=["']([^"']+)/i) ||
      body.match(/href=["']([^"']+)["'][^>]*rel=["']canonical["']/i) ||
      [])[1] || "";
  const robots =
    (body.match(/name=["']robots["'][^>]*content=["']([^"']+)/i) ||
      body.match(/content=["']([^"']+)["'][^>]*name=["']robots["']/i) ||
      [])[1] || "";
  const h1 =
    (body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]
      ?.replace(/<[^>]+>/g, "")
      .trim()
      .slice(0, 140) || "";
  console.log(
    JSON.stringify({
      u,
      status: r.status,
      title: title.slice(0, 100),
      canonical,
      robots,
      h1,
      notFound: /Page not found/i.test(body),
      noindex: /noindex/i.test(robots) || /noindex/i.test(body.slice(0, 8000)),
    }),
  );
}

async function sitemapStats() {
  const r = await fetch("https://rentairportcars.com/sitemap.xml");
  const xml = await r.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const lastmods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
  const counts = {
    total: urls.length,
    toursHub: urls.filter((u) => /\/tours\/?$/.test(u)).length,
    tourPlaces: urls.filter((u) => u.includes("/tours/place/")).length,
    tourDetails: urls.filter((u) => /\/tours\/[^/]+$/.test(u) && !u.includes("/place/")).length,
    seoLandings: urls.filter((u) => /\/(en|ka|ru|pl|de|es|fr|it|nl|tr|ar|zh|ko|th)\//.test(u)).length,
    cars: urls.filter((u) => u.includes("/cars/")).length,
    airports: urls.filter((u) => u.includes("/airport/")).length,
  };
  const sampleTours = urls.filter((u) => u.includes("/tours/")).slice(0, 12);
  console.log(JSON.stringify({ sitemapStatus: r.status, counts, sampleTours, sampleLastmod: lastmods.slice(0, 5) }, null, 2));
  return { urls, sampleTours };
}

const { sampleTours } = await sitemapStats();
const probes = [
  "https://rentairportcars.com/tours",
  "https://rentairportcars.com/tours?place=KUT",
  "https://rentairportcars.com/tours/nonexistent-tour-slug-xyz-999",
  "https://rentairportcars.com/tours/place/ZZZNOPE",
  ...sampleTours.filter((u) => u.includes("/tours/place/") || /\/tours\/[a-z0-9-]+$/.test(u)).slice(0, 4),
];
for (const u of [...new Set(probes)]) await check(u);
