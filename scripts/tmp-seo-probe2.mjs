async function head(u) {
  const r = await fetch(u, { redirect: "manual" });
  console.log(u, r.status, r.headers.get("location") || "");
}
await head("https://rentairportcars.com/tours?place=KUTAISI");
await head("https://rentairportcars.com/tours?place=KUT");
await head("https://rentairportcars.com/tours/kutaisi-prometheus-okatse-martvili");
const r = await fetch("https://rentairportcars.com/tours/kutaisi-prometheus-okatse-martvili");
const t = await r.text();
console.log({
  status: r.status,
  title: (t.match(/<title[^>]*>([^<]+)/i) || [])[1],
  canonical: (t.match(/rel=["']canonical["'][^>]*href=["']([^"']+)/i) || [])[1],
  robots: (t.match(/name=["']robots["'][^>]*content=["']([^"']+)/i) || [])[1],
  h1: (t.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]?.replace(/<[^>]+>/g, "").trim().slice(0, 100),
});
