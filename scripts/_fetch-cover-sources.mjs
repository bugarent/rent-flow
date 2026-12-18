import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const dir = path.resolve("tmp-tour-cover-src");
await mkdir(dir, { recursive: true });

const photos = {
  city1: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=2400&q=85",
  city2: "https://images.unsplash.com/photo-1515542622106-78bda8ba0e5b?auto=format&fit=crop&w=2400&q=85",
  city3: "https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=2400&q=85",
  hike1: "https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=2400&q=85",
  hike2: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=2400&q=85",
  hike3: "https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&w=2400&q=85",
  jeep1: "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=2400&q=85",
  jeep2: "https://images.unsplash.com/photo-1516426122078-c23e76319801?auto=format&fit=crop&w=2400&q=85",
  jeep3: "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=2400&q=85",
  sea1: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2400&q=85",
  sea2: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=2400&q=85",
  sea3: "https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=2400&q=85",
};

for (const [name, url] of Object.entries(photos)) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "RentAirportCarsTourCover/1.0", Accept: "image/*" },
      redirect: "follow",
    });
    if (!res.ok) {
      console.log("FAIL", name, res.status);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const file = path.join(dir, `${name}.jpg`);
    await writeFile(file, buf);
    const meta = await sharp(buf).metadata();
    const size = (await stat(file)).size;
    console.log("OK", name, meta.width, meta.height, size);
  } catch (error) {
    console.log("ERR", name, error instanceof Error ? error.message : error);
  }
}
