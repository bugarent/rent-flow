import { readFileSync, writeFileSync } from "node:fs";

const p = (name) => `/images/tours/places/${name}.webp`;

const block = `const PLACE_COVER = {
  kutaisi: ${JSON.stringify(p("kutaisi"))},
  tbilisi: ${JSON.stringify(p("tbilisi"))},
  batumi: ${JSON.stringify(p("batumi-garden"))},
  yerevan: ${JSON.stringify(p("yerevan"))},
  "kotor-budva": ${JSON.stringify(p("kotor"))},
  istanbul: ${JSON.stringify(p("hagia"))},
  athens: ${JSON.stringify(p("acropolis"))},
  rome: ${JSON.stringify(p("colosseum"))},
  barcelona: ${JSON.stringify(p("sagrada"))},
  "cairo-giza": ${JSON.stringify(p("pyramids"))},
  prague: ${JSON.stringify(p("charles"))},
  budapest: ${JSON.stringify(p("parliament"))},
  "split-dubrovnik": ${JSON.stringify(p("dubrovnik"))},
  vienna: ${JSON.stringify(p("schonbrunn"))},
};

const LOCATIONS: { id: string; code: string; city: string; country: string; iso: string; tours: DedicatedTour[] }[] = [
  {
    id: "kutaisi",
    code: "KUTAISI",
    city: "Kutaisi",
    country: "Georgia",
    iso: "GE",
    tours: place("kutaisi", "KUTAISI", "Kutaisi", "Georgia", "GE", [
      { slug: "kutaisi-gelati-bagrati-motsameta", title: "Gelati, Bagrati & Motsameta Cultural Half-Day Tour", hours: 4, duration: "4h", price: 32, image: ${JSON.stringify(p("gelati"))}, category: "culture", summary: "A short cultural circuit of Kutaisi’s monasteries and hilltop cathedral.", stops: ["Gelati Monastery", "Bagrati Cathedral", "Motsameta Monastery"] },
      { slug: "kutaisi-sataplia", title: "Sataplia Cave & Nature Reserve", hours: 4, duration: "4h", price: 30, image: ${JSON.stringify(p("sataplia"))}, category: "nature", summary: "The illuminated cave and the dinosaur footprint trail above Kutaisi.", stops: ["Sataplia Cave", "Dinosaur footprint trail", "Forest viewpoint"] },
      { slug: "kutaisi-martvili", title: "Martvili Canyon", hours: 6, duration: "6h", price: 40, image: ${JSON.stringify(p("martvili"))}, category: "nature", summary: "A boat ride between the canyon walls at Martvili.", stops: ["Martvili Canyon walk", "Boat through the canyon"] },
    ]),
  },
  {
    id: "tbilisi",
    code: "TBILISI",
    city: "Tbilisi",
    country: "Georgia",
    iso: "GE",
    tours: place("tbilisi", "TBILISI", "Tbilisi", "Georgia", "GE", [
      { slug: "tbilisi-old-town-narikala", title: "Old Tbilisi, Narikala Fortress & Sulfur Baths Walking Tour", hours: 4, duration: "4h", price: 28, image: ${JSON.stringify(p("narikala"))}, category: "city", summary: "A walk through the old town, the fortress ridge and the bath quarter.", stops: ["Abanotubani sulfur baths", "Narikala Fortress viewpoint", "Old Tbilisi lanes and Leghvtakhevi"] },
      { slug: "tbilisi-kazbegi-gergeti", title: "Kazbegi (Stepantsminda), Gergeti & Aragvi Gorge Day Trip", hours: 11, duration: "11h", price: 55, image: ${JSON.stringify(p("gergeti"))}, category: "nature", summary: "A day over the Georgian Military Highway to Gergeti and the Aragvi gorge.", stops: ["Ananuri fortress stop", "Gudauri viewpoint", "Gergeti Trinity Church"] },
      { slug: "tbilisi-kakheti-wine", title: "Kakheti Wine Region, Sighnaghi & Telavi Tasting Tour", hours: 10, duration: "10h", price: 52, image: ${JSON.stringify(p("sighnaghi"))}, category: "food", summary: "Wine cellars, Sighnaghi’s walls and the Alazani valley in one day.", stops: ["Sighnaghi town walls", "Winery tasting", "Telavi old town"] },
      { slug: "tbilisi-mtskheta-uplistsikhe", title: "Mtskheta, Jvari Monastery & Gori Uplistsikhe Route", hours: 8, duration: "8h", price: 45, image: ${JSON.stringify(p("jvari"))}, category: "culture", summary: "Ancient capitals and a cave city west of Tbilisi.", stops: ["Jvari Monastery", "Svetitskhoveli in Mtskheta", "Uplistsikhe cave town"] },
    ]),
  },
  {
    id: "batumi",
    code: "BATUMI",
    city: "Batumi",
    country: "Georgia",
    iso: "GE",
    tours: place("batumi", "BATUMI", "Batumi", "Georgia", "GE", [
      { slug: "batumi-botanical-gonio", title: "Batumi Botanical Garden, Gonio & Waterfall Day Tour", hours: 6, duration: "6h", price: 38, image: ${JSON.stringify(p("batumi-garden"))}, category: "nature", summary: "Gardens on the coast, the Gonio fort and a waterfall inland.", stops: ["Batumi Botanical Garden", "Gonio fortress", "Waterfall walk"] },
      { slug: "batumi-makhuntseti-wine", title: "Makhuntseti Waterfall, Arch Bridge & Adjara Wine Tour", hours: 7, duration: "7h", price: 42, image: ${JSON.stringify(p("makhuntseti"))}, category: "food", summary: "The Adjara mountains, a stone arch bridge and a local wine stop.", stops: ["Makhuntseti waterfall", "Queen Tamar arch bridge", "Adjarian wine tasting"] },
    ]),
  },
  {
    id: "yerevan",
    code: "YEREVAN",
    city: "Yerevan",
    country: "Armenia",
    iso: "AM",
    tours: place("yerevan", "YEREVAN", "Yerevan", "Armenia", "AM", [
      { slug: "yerevan-garni-geghard", title: "Garni Temple, Geghard Monastery & Symphony of Stones", hours: 6, duration: "6h", price: 39, image: ${JSON.stringify(p("garni"))}, category: "culture", summary: "The temple, the rock monastery and the basalt cliffs.", stops: ["Garni temple", "Symphony of Stones", "Geghard monastery"] },
      { slug: "yerevan-sevan-dilijan", title: "Lake Sevan, Dilijan & Haghartsin Nature Tour", hours: 9, duration: "9h", price: 44, image: ${JSON.stringify(p("sevan"))}, category: "nature", summary: "The lake, the forest town and a mountain monastery.", stops: ["Lake Sevan shore", "Dilijan old streets", "Haghartsin monastery"] },
    ]),
  },
  {
    id: "kotor-budva",
    code: "KOTOR-BUDVA",
    city: "Kotor",
    country: "Montenegro",
    iso: "ME",
    tours: place("kotor-budva", "KOTOR-BUDVA", "Kotor", "Montenegro", "ME", [
      { slug: "kotor-perast-boat", title: "Bay of Kotor, Perast & Our Lady of the Rocks Boat Tour", hours: 6, duration: "6h", price: 47, image: ${JSON.stringify(p("perast"))}, category: "cruise", summary: "A boat day on the bay with a stop in Perast.", stops: ["Kotor bay departure", "Our Lady of the Rocks", "Perast waterfront"] },
      { slug: "kotor-lovcen-cetinje", title: "Lovcen National Park, Njegusi & Cetinje Mountain Tour", hours: 7, duration: "7h", price: 56, image: ${JSON.stringify(p("lovcen"))}, category: "nature", summary: "The mountain park, the village of Njegusi and old Cetinje.", stops: ["Lovcen viewpoint", "Njegusi", "Cetinje old capital"] },
    ]),
  },
  {
    id: "istanbul",
    code: "ISTANBUL",
    city: "Istanbul",
    country: "Turkey",
    iso: "TR",
    tours: place("istanbul", "ISTANBUL", "Istanbul", "Turkey", "TR", [
      { slug: "istanbul-sultanahmet", title: "Sultanahmet, Hagia Sophia & Grand Bazaar Guided Tour", hours: 5, duration: "5h", price: 55, image: ${JSON.stringify(p("hagia"))}, category: "culture", summary: "The historic peninsula with a guide through the main monuments and the bazaar.", stops: ["Hagia Sophia", "Sultanahmet square", "Grand Bazaar"] },
      { slug: "istanbul-bosphorus", title: "Bosphorus Strait Cruise & Two Continents Tour", hours: 4, duration: "4h", price: 38, image: ${JSON.stringify(p("bosphorus"))}, category: "cruise", summary: "A strait cruise with time on both the European and Asian shores.", stops: ["Bosphorus cruise", "Asian-shore landing", "European-shore return"] },
    ]),
  },
  {
    id: "athens",
    code: "ATHENS",
    city: "Athens",
    country: "Greece",
    iso: "GR",
    tours: place("athens", "ATHENS", "Athens", "Greece", "GR", [
      { slug: "athens-acropolis-plaka", title: "Acropolis, Parthenon & Plaka Historic Guided Tour", hours: 4, duration: "4h", price: 58, image: ${JSON.stringify(p("acropolis"))}, category: "culture", summary: "The Acropolis hill and a walk down through Plaka.", stops: ["Acropolis and Parthenon", "Areopagus viewpoint", "Plaka lanes"] },
    ]),
  },
  {
    id: "rome",
    code: "ROME",
    city: "Rome",
    country: "Italy",
    iso: "IT",
    tours: place("rome", "ROME", "Rome", "Italy", "IT", [
      { slug: "rome-colosseum-forum", title: "Colosseum, Roman Forum & Palatine Hill Guided Tour", hours: 3.5, duration: "3.5h", price: 68, image: ${JSON.stringify(p("colosseum"))}, category: "culture", summary: "A guided route through the ancient center with reserved entry.", stops: ["Colosseum", "Roman Forum", "Palatine Hill"] },
    ]),
  },
  {
    id: "barcelona",
    code: "BARCELONA",
    city: "Barcelona",
    country: "Spain",
    iso: "ES",
    tours: place("barcelona", "BARCELONA", "Barcelona", "Spain", "ES", [
      { slug: "barcelona-sagrada-guell", title: "Sagrada Familia & Park Guell Architecture Tour", hours: 4, duration: "4h", price: 69, image: ${JSON.stringify(p("sagrada"))}, category: "culture", summary: "Gaudí’s basilica and the park with timed entry and a guide.", stops: ["Sagrada Familia", "Transfer", "Park Güell"] },
    ]),
  },
  {
    id: "cairo-giza",
    code: "CAIRO-GIZA",
    city: "Cairo & Giza",
    country: "Egypt",
    iso: "EG",
    tours: place("cairo-giza", "CAIRO-GIZA", "Cairo & Giza", "Egypt", "EG", [
      { slug: "cairo-giza-saqqara", title: "Giza Pyramids, Sphinx & Saqqara Step Pyramid Tour", hours: 6, duration: "6h", price: 59, image: ${JSON.stringify(p("pyramids"))}, category: "culture", summary: "The plateau, the Sphinx and the older step pyramid.", stops: ["Giza plateau", "Sphinx", "Saqqara"] },
    ]),
  },
  {
    id: "prague",
    code: "PRAGUE",
    city: "Prague",
    country: "Czechia",
    iso: "CZ",
    tours: place("prague", "PRAGUE", "Prague", "Czechia", "CZ", [
      { slug: "prague-castle-charles", title: "Prague Castle, Charles Bridge & Old Town Square Tour", hours: 4, duration: "4h", price: 44, image: ${JSON.stringify(p("charles"))}, category: "culture", summary: "The castle hill, the bridge and the old square with a guide.", stops: ["Prague Castle", "Charles Bridge", "Old Town Square"] },
    ]),
  },
  {
    id: "budapest",
    code: "BUDAPEST",
    city: "Budapest",
    country: "Hungary",
    iso: "HU",
    tours: place("budapest", "BUDAPEST", "Budapest", "Hungary", "HU", [
      { slug: "budapest-castle-parliament", title: "Buda Castle, Fisherman's Bastion & Parliament Tour", hours: 4, duration: "4h", price: 42, image: ${JSON.stringify(p("parliament"))}, category: "culture", summary: "The castle hill and the parliament from the river side.", stops: ["Buda Castle district", "Fisherman's Bastion", "Parliament viewpoint"] },
    ]),
  },
  {
    id: "split-dubrovnik",
    code: "SPLIT-DUBROVNIK",
    city: "Dubrovnik",
    country: "Croatia",
    iso: "HR",
    tours: place("split-dubrovnik", "SPLIT-DUBROVNIK", "Dubrovnik", "Croatia", "HR", [
      { slug: "dubrovnik-walls-sunset", title: "Dubrovnik Old Town Walls & Cable Car Sunset Tour", hours: 3.5, duration: "3.5h", price: 58, image: ${JSON.stringify(p("dubrovnik"))}, category: "city", summary: "The city walls and the cable car timed for the evening.", stops: ["Old town walls", "Stradun", "Cable car sunset viewpoint"] },
    ]),
  },
  {
    id: "vienna",
    code: "VIENNA",
    city: "Vienna",
    country: "Austria",
    iso: "AT",
    tours: place("vienna", "VIENNA", "Vienna", "Austria", "AT", [
      { slug: "vienna-schonbrunn-ring", title: "Schonbrunn Palace, Hofburg & Imperial Ring Tour", hours: 4, duration: "4h", price: 64, image: ${JSON.stringify(p("schonbrunn"))}, category: "culture", summary: "The palace, the Hofburg quarter and the ring.", stops: ["Schönbrunn", "Hofburg", "Ringstrasse landmarks"] },
    ]),
  },
];
`;

const file = "src/lib/tours/dedicated-catalog.ts";
const src = readFileSync(file, "utf8");
const start = src.indexOf("const LOCATIONS:");
const end = src.indexOf("export function allDedicatedTours");
if (start < 0 || end < 0) throw new Error("markers missing");
writeFileSync(file, src.slice(0, start) + block + "\n" + src.slice(end));
console.log("spliced", end - start, "->", block.length);
