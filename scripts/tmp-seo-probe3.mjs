const xml = await (await fetch("https://rentairportcars.com/sitemap.xml")).text();
const tours = [...xml.matchAll(/<loc>(https:\/\/rentairportcars\.com\/tours\/[^<]+)<\/loc>/g)].map((m) => m[1]);
console.log("tour urls", tours.length);
console.log(tours.filter((u) => !u.includes("/place/")).slice(0, 10));
const sample = tours.find((u) => !u.includes("/place/"));
if (sample) {
  const r = await fetch(sample);
  const t = await r.text();
  console.log({
    sample,
    status: r.status,
    title: (t.match(/<title[^>]*>([^<]+)/i) || [])[1],
    canonical: (t.match(/rel=["']canonical["'][^>]*href=["']([^"']+)/i) || [])[1],
    robots: (t.match(/name=["']robots["'][^>]*content=["']([^"']+)/i) || [])[1],
    h1: (t.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]?.replace(/<[^>]+>/g, "").trim().slice(0, 120),
  });
}
// place redirect
for (const u of [
  "https://rentairportcars.com/tours?place=KUTAISI",
  "https://rentairportcars.com/tours/place/KUTAISI",
]) {
  const r = await fetch(u, { redirect: "manual" });
  console.log("redir", u, r.status, r.headers.get("location"));
}
