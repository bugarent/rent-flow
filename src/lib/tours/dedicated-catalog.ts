import type { PublicTourOffer, TourPlaceCard } from "@/lib/tours/tours-catalog";

export const TOUR_PARTNER_CODE = "TOUR-1112";
export const TOUR_PARTNER_EMAIL = "bugarent@gmail.com";

const IMG = {
  cave: "/images/tours/tour-cave.webp",
  hike: "/images/tours/tour-hike.webp",
  jeep: "/images/tours/tour-jeep.webp",
  active: "/images/tours/tour-active.webp",
  relax: "/images/tours/tour-relax.webp",
} as const;

export type TourThemeImage = keyof typeof IMG;
const THEME_ORDER: TourThemeImage[] = ["cave", "hike", "jeep", "active", "relax"];

export type TourTicketOption = {
  id: string;
  title: string;
  note: string;
  priceEur: number;
};

export type DedicatedTour = {
  id: string;
  slug: string;
  locationId: string;
  countryIso2: string;
  countryName: string;
  locationName: string;
  title: string;
  summary: string;
  description: string;
  category: string;
  durationLabel: string;
  durationHours: number;
  priceEur: number;
  languages: string[];
  timeslots: string[];
  includedItems: string[];
  notIncludedItems: string[];
  itinerary: string[];
  startPoint: string;
  endPoint: string;
  additionalInfo: string;
  tickets: TourTicketOption[];
  imageUrls: string[];
  imageAlt: string;
  groupSize: number;
  minPeople: number;
  partnerCode: string;
};

type Loc = {
  id: string;
  code: string;
  city: string;
  country: string;
  iso: string;
  langs: string[];
};

type Spec = {
  slug: string;
  title: string;
  hours: number;
  duration: string;
  price: number;
  image: TourThemeImage;
  category: string;
  summary: string;
  stops: string[];
};

const INCLUDED: Record<string, string[]> = {
  culture: ["Hotel pickup and return", "Licensed local guide", "Monument entrance tickets in the program", "Bottled water"],
  nature: ["Hotel pickup and return", "Transport", "Local guide", "Scenic stops on the route"],
  food: ["Hotel pickup and return", "Local guide", "Tastings listed in the program", "Walking route"],
  cruise: ["Hotel pickup where listed", "Boat or ferry ticket", "Host or guide", "Safety briefing"],
  adventure: ["Hotel pickup and return", "Transport", "Guide", "Activity equipment named in the program"],
  city: ["Local guide", "Walking route", "Meeting point in the city center", "Voucher on your phone"],
};

const EXCLUDED = [
  "Personal shopping and souvenirs",
  "Meals and drinks unless they are listed as included",
  "Optional tickets that are not named in the program",
  "Tips for the guide and driver",
];

const LANGS: Record<string, string[]> = {
  GE: ["Georgian", "English"],
  DE: ["German", "English"],
  IT: ["Italian", "English"],
  ES: ["Spanish", "English"],
  GR: ["Greek", "English"],
  AL: ["Albanian", "English"],
  ME: ["Montenegrin", "English"],
  AM: ["Armenian", "English"],
  TR: ["Turkish", "English"],
  AE: ["Arabic", "English"],
  EG: ["Arabic", "English"],
  CY: ["Greek", "English"],
  PT: ["Portuguese", "English"],
  AT: ["German", "English"],
  CZ: ["Czech", "English"],
  HU: ["Hungarian", "English"],
  HR: ["Croatian", "English"],
};

function slots(hours: number, duration: string) {
  if (/pass/i.test(duration)) return ["Any time during the pass"];
  if (hours <= 4) return ["09:00", "14:00"];
  if (hours <= 7) return ["08:30", "13:00"];
  return ["07:30"];
}

function makeTour(loc: Loc, spec: Spec): DedicatedTour {
  const child = Math.max(12, Math.round(spec.price * 0.7));
  const group = Math.round(spec.price * 3.5);
  const included = INCLUDED[spec.category] || INCLUDED.city;
  return {
    id: spec.slug,
    slug: spec.slug,
    locationId: loc.id,
    countryIso2: loc.iso,
    countryName: loc.country,
    locationName: loc.city,
    title: spec.title,
    summary: spec.summary,
    description: `${spec.summary} The visit lasts ${spec.duration} and the price starts at €${spec.price} per person.`,
    category: spec.category,
    durationLabel: spec.duration,
    durationHours: spec.hours,
    priceEur: spec.price,
    languages: [...loc.langs, "Live guide", "Written guide"],
    timeslots: slots(spec.hours, spec.duration),
    includedItems: included,
    notIncludedItems: EXCLUDED,
    itinerary: [...spec.stops, `Return to the meeting point in ${loc.city}`],
    startPoint: `Hotel pickup or the central meeting point in ${loc.city}`,
    endPoint: `Drop-off at the meeting point in ${loc.city}`,
    additionalInfo:
      "Comfortable shoes are needed. The tour is not suited to guests who cannot walk for short stretches. Show the voucher on your phone. Children under 4 join free when they do not need their own seat.",
    tickets: [
      { id: "adult", title: "Adult", note: "Per person, age 12 and over", priceEur: spec.price },
      { id: "child", title: "Child", note: "Ages 4–11, per person", priceEur: child },
      { id: "group", title: "Group of 4", note: "One price for up to 4 adults", priceEur: group },
    ],
    imageUrls: [IMG[spec.image], IMG[THEME_ORDER[(THEME_ORDER.indexOf(spec.image) + 1) % THEME_ORDER.length]]],
    imageAlt: `${spec.title} — ${loc.city}, ${loc.country}`,
    groupSize: spec.hours >= 8 ? 16 : 12,
    minPeople: 2,
    partnerCode: TOUR_PARTNER_CODE,
  };
}

function place(id: string, code: string, city: string, country: string, iso: string, specs: Spec[]): DedicatedTour[] {
  const loc: Loc = { id, code, city, country, iso, langs: LANGS[iso] || ["English"] };
  return specs.map((spec) => makeTour(loc, spec));
}

const LOCATIONS: { id: string; code: string; city: string; country: string; iso: string; tours: DedicatedTour[] }[] = [
  {
    id: "kutaisi",
    code: "KUTAISI",
    city: "Kutaisi",
    country: "Georgia",
    iso: "GE",
    tours: place("kutaisi", "KUTAISI", "Kutaisi", "Georgia", "GE", [
      { slug: "kutaisi-prometheus-okatse-martvili", title: "Prometheus Cave, Okatse Canyon & Martvili Day Tour", hours: 8, duration: "8h", price: 48, image: "cave", category: "nature", summary: "A full day through western Georgia’s caves, canyons and river walks.", stops: ["Prometheus Cave", "Okatse Canyon viewpoint", "Martvili Canyon boat and walk"] },
      { slug: "kutaisi-gelati-bagrati-motsameta", title: "Gelati, Bagrati & Motsameta Cultural Half-Day Tour", hours: 4, duration: "4h", price: 32, image: "cave", category: "culture", summary: "A short cultural circuit of Kutaisi’s monasteries and hilltop cathedral.", stops: ["Gelati Monastery", "Bagrati Cathedral", "Motsameta Monastery"] },
      { slug: "kutaisi-racha-shaori", title: "Racha Mountain & Shaori Lake Scenic Escape", hours: 11, duration: "11h", price: 65, image: "jeep", category: "nature", summary: "A long mountain drive to Shaori Lake and the villages of Racha.", stops: ["Mountain road into Racha", "Shaori Lake shore", "Village stop for a short walk"] },
      { slug: "kutaisi-tskaltubo-photo", title: "Tskaltubo Abandoned Sanatoriums & Nature Photo Walk", hours: 5, duration: "5h", price: 35, image: "hike", category: "city", summary: "A guided photo walk through Tskaltubo’s sanatoriums and nearby green paths.", stops: ["Tskaltubo sanatorium façades", "Park and spring area", "Photo stops chosen with the guide"] },
    ]),
  },
  {
    id: "tbilisi",
    code: "TBILISI",
    city: "Tbilisi",
    country: "Georgia",
    iso: "GE",
    tours: place("tbilisi", "TBILISI", "Tbilisi", "Georgia", "GE", [
      { slug: "tbilisi-old-town-narikala", title: "Old Tbilisi, Narikala Fortress & Sulfur Baths Walking Tour", hours: 4, duration: "4h", price: 28, image: "cave", category: "city", summary: "A walk through the old town, the fortress ridge and the bath quarter.", stops: ["Abanotubani sulfur baths", "Narikala Fortress viewpoint", "Old Tbilisi lanes and Leghvtakhevi"] },
      { slug: "tbilisi-kazbegi-gergeti", title: "Kazbegi (Stepantsminda), Gergeti & Aragvi Gorge Day Trip", hours: 11, duration: "11h", price: 55, image: "jeep", category: "nature", summary: "A day over the Georgian Military Highway to Gergeti and the Aragvi gorge.", stops: ["Ananuri fortress stop", "Gudauri viewpoint", "Gergeti Trinity Church"] },
      { slug: "tbilisi-kakheti-wine", title: "Kakheti Wine Region, Sighnaghi & Telavi Tasting Tour", hours: 10, duration: "10h", price: 52, image: "relax", category: "food", summary: "Wine cellars, Sighnaghi’s walls and the Alazani valley in one day.", stops: ["Sighnaghi town walls", "Winery tasting", "Telavi old town"] },
      { slug: "tbilisi-mtskheta-uplistsikhe", title: "Mtskheta, Jvari Monastery & Gori Uplistsikhe Route", hours: 8, duration: "8h", price: 45, image: "cave", category: "culture", summary: "Ancient capitals and a cave city west of Tbilisi.", stops: ["Jvari Monastery", "Svetitskhoveli in Mtskheta", "Uplistsikhe cave town"] },
    ]),
  },
  {
    id: "batumi",
    code: "BATUMI",
    city: "Batumi",
    country: "Georgia",
    iso: "GE",
    tours: place("batumi", "BATUMI", "Batumi", "Georgia", "GE", [
      { slug: "batumi-botanical-gonio", title: "Batumi Botanical Garden, Gonio & Waterfall Day Tour", hours: 6, duration: "6h", price: 38, image: "hike", category: "nature", summary: "Gardens on the coast, the Gonio fort and a waterfall inland.", stops: ["Batumi Botanical Garden", "Gonio fortress", "Waterfall walk"] },
      { slug: "batumi-makhuntseti-wine", title: "Makhuntseti Waterfall, Arch Bridge & Adjara Wine Tour", hours: 7, duration: "7h", price: 42, image: "active", category: "food", summary: "The Adjara mountains, a stone arch bridge and a local wine stop.", stops: ["Makhuntseti waterfall", "Queen Tamar arch bridge", "Adjarian wine tasting"] },
      { slug: "batumi-boulevard-sunset", title: "Batumi Boulevard, Old Town & Cable Car Sunset Tour", hours: 3, duration: "3h", price: 25, image: "relax", category: "city", summary: "An evening walk along the boulevard, old streets and the cable car.", stops: ["Batumi Boulevard", "Old town square", "Cable car viewpoint at sunset"] },
    ]),
  },
  {
    id: "hamburg",
    code: "HAMBURG",
    city: "Hamburg",
    country: "Germany",
    iso: "DE",
    tours: place("hamburg", "HAMBURG", "Hamburg", "Germany", "DE", [
      { slug: "hamburg-city-pass-harbor", title: "Hamburg City Pass & Harbor Sightseeing Experience", hours: 24, duration: "24h pass", price: 49, image: "active", category: "city", summary: "A full-day pass for the harbor, transit and the main city sights.", stops: ["Harbor landing stages", "Speicherstadt from the water", "City-center landmarks on the pass"] },
      { slug: "hamburg-speicherstadt-walk", title: "Speicherstadt, HafenCity & Elbphilharmonie Guided Walk", hours: 3, duration: "3h", price: 29, image: "cave", category: "city", summary: "A guided walk through the warehouse district and the concert hall plaza.", stops: ["Speicherstadt canals", "HafenCity streets", "Elbphilharmonie plaza"] },
      { slug: "hamburg-alster-town-hall", title: "Alster Lake Cruise & Historic Town Hall Tour", hours: 3.5, duration: "3.5h", price: 34, image: "relax", category: "cruise", summary: "A lake cruise followed by the historic town hall.", stops: ["Alster lake cruise", "Jungfernstieg landing", "Historic town hall exterior and hall"] },
    ]),
  },
  {
    id: "munich",
    code: "MUNICH",
    city: "Munich",
    country: "Germany",
    iso: "DE",
    tours: place("munich", "MUNICH", "Munich", "Germany", "DE", [
      { slug: "munich-neuschwanstein", title: "Neuschwanstein Castle & Bavarian Alps Day Trip", hours: 11, duration: "11h", price: 79, image: "jeep", category: "culture", summary: "A day in the Alps with the castle viewpoint and a village stop.", stops: ["Alpine drive", "Neuschwanstein viewpoint and castle grounds", "Village walk"] },
      { slug: "munich-old-town-beer", title: "Munich Old Town, Marienplatz & Beer Culture Tour", hours: 3.5, duration: "3.5h", price: 35, image: "relax", category: "food", summary: "The old town, the glockenspiel and a guided beer-culture stop.", stops: ["Marienplatz", "Old town lanes", "Beer hall or garden tasting"] },
      { slug: "munich-dachau-nymphenburg", title: "Dachau Memorial & Nymphenburg Palace Half-Day Tour", hours: 5, duration: "5h", price: 46, image: "cave", category: "culture", summary: "A respectful memorial visit and the palace grounds in one half day.", stops: ["Dachau memorial site", "Quiet transfer", "Nymphenburg palace park"] },
    ]),
  },
  {
    id: "rome",
    code: "ROME",
    city: "Rome",
    country: "Italy",
    iso: "IT",
    tours: place("rome", "ROME", "Rome", "Italy", "IT", [
      { slug: "rome-colosseum-forum", title: "Colosseum, Roman Forum & Palatine Hill Guided Tour", hours: 3.5, duration: "3.5h", price: 68, image: "cave", category: "culture", summary: "A guided route through the ancient center with reserved entry.", stops: ["Colosseum", "Roman Forum", "Palatine Hill"] },
      { slug: "rome-vatican-skip", title: "Vatican Museums & St. Peter's Basilica Skip-the-Line Tour", hours: 4, duration: "4h", price: 74, image: "cave", category: "culture", summary: "Skip-the-line entry to the museums and the basilica with a guide.", stops: ["Vatican Museums", "Sistine Chapel approach", "St. Peter's Basilica"] },
      { slug: "rome-trastevere-food", title: "Trastevere, Pantheon & Piazzas Evening Food Walk", hours: 3.5, duration: "3.5h", price: 59, image: "relax", category: "food", summary: "An evening walk with small plates between the piazzas and Trastevere.", stops: ["Pantheon square", "Piazza Navona", "Trastevere food stops"] },
      { slug: "rome-tivoli-villas", title: "Tivoli Villa d'Este & Hadrian's Villa Day Excursion", hours: 7, duration: "7h", price: 85, image: "hike", category: "culture", summary: "Fountains and the emperor’s villa outside Rome.", stops: ["Villa d'Este gardens", "Hadrian's Villa", "Return across the Roman countryside"] },
    ]),
  },
  {
    id: "milan-como",
    code: "MILAN-COMO",
    city: "Milan & Lake Como",
    country: "Italy",
    iso: "IT",
    tours: place("milan-como", "MILAN-COMO", "Milan & Lake Como", "Italy", "IT", [
      { slug: "como-bellagio-varenna", title: "Lake Como, Bellagio & Varenna Ferry Day Trip", hours: 10, duration: "10h", price: 76, image: "relax", category: "cruise", summary: "A ferry day between Bellagio and Varenna with time to walk the lakefront.", stops: ["Train or coach to the lake", "Bellagio lanes", "Varenna ferry landing"] },
      { slug: "milan-duomo-brera", title: "Duomo di Milano, Brera & Galleria Guided Walk", hours: 3, duration: "3h", price: 44, image: "cave", category: "city", summary: "The cathedral square, the gallery and the Brera streets with a guide.", stops: ["Duomo square", "Galleria Vittorio Emanuele II", "Brera district"] },
      { slug: "milan-bernina-express", title: "Bernina Express Scenic Alpine Rail Day Excursion", hours: 12, duration: "12h", price: 115, image: "jeep", category: "adventure", summary: "A long scenic rail day across the Alps and back.", stops: ["Morning rail departure", "Alpine viewpoints from the train", "Return to Milan"] },
    ]),
  },
  {
    id: "barcelona",
    code: "BARCELONA",
    city: "Barcelona",
    country: "Spain",
    iso: "ES",
    tours: place("barcelona", "BARCELONA", "Barcelona", "Spain", "ES", [
      { slug: "barcelona-sagrada-guell", title: "Sagrada Familia & Park Guell Architecture Tour", hours: 4, duration: "4h", price: 69, image: "cave", category: "culture", summary: "Gaudí’s basilica and the park with timed entry and a guide.", stops: ["Sagrada Familia", "Transfer", "Park Güell"] },
      { slug: "barcelona-gothic-tapas", title: "Gothic Quarter, El Born & Tapas Tasting Tour", hours: 3.5, duration: "3.5h", price: 54, image: "relax", category: "food", summary: "Old streets and a short tasting route through El Born.", stops: ["Gothic Quarter", "El Born", "Tapas stops"] },
      { slug: "barcelona-montserrat", title: "Montserrat Mountain Monastery & Hiking Day Trip", hours: 7, duration: "7h", price: 64, image: "hike", category: "nature", summary: "The mountain monastery and a marked walking path.", stops: ["Rack railway or road up the mountain", "Monastery basilica", "Short hiking loop"] },
      { slug: "barcelona-costa-brava", title: "Costa Brava Coves & Coastal Villages Day Excursion", hours: 9, duration: "9h", price: 82, image: "active", category: "nature", summary: "Coves and two coastal villages north of the city.", stops: ["First cove stop", "Coastal village walk", "Second viewpoint and swim stop when the sea allows"] },
    ]),
  },
  {
    id: "athens",
    code: "ATHENS",
    city: "Athens",
    country: "Greece",
    iso: "GR",
    tours: place("athens", "ATHENS", "Athens", "Greece", "GR", [
      { slug: "athens-acropolis-plaka", title: "Acropolis, Parthenon & Plaka Historic Guided Tour", hours: 4, duration: "4h", price: 58, image: "cave", category: "culture", summary: "The Acropolis hill and a walk down through Plaka.", stops: ["Acropolis and Parthenon", "Areopagus viewpoint", "Plaka lanes"] },
      { slug: "athens-sounion-sunset", title: "Cape Sounion & Temple of Poseidon Sunset Tour", hours: 5, duration: "5h", price: 52, image: "relax", category: "culture", summary: "The coastal drive to the temple timed for the evening light.", stops: ["Coastal drive", "Temple of Poseidon", "Sunset at the cape"] },
      { slug: "athens-delphi", title: "Delphi Archaeological Site & Parnassus Day Trip", hours: 10, duration: "10h", price: 89, image: "hike", category: "culture", summary: "A full day at Delphi and the mountain road home.", stops: ["Mountain drive", "Delphi archaeological site", "Museum stop"] },
    ]),
  },
  {
    id: "tirana",
    code: "TIRANA",
    city: "Tirana",
    country: "Albania",
    iso: "AL",
    tours: place("tirana", "TIRANA", "Tirana", "Albania", "AL", [
      { slug: "tirana-bovilla-kruja", title: "Bovilla Lake Hiking & Kruja Old Bazaar Day Trip", hours: 8, duration: "8h", price: 45, image: "hike", category: "nature", summary: "A lake walk and the old bazaar at Kruja.", stops: ["Bovilla Lake path", "Kruja castle approach", "Old bazaar"] },
      { slug: "tirana-bunkart-blloku", title: "Tirana Bunk'Art, Pyramid & Blloku Walking Tour", hours: 3.5, duration: "3.5h", price: 26, image: "cave", category: "city", summary: "A city walk through the bunker museum, the pyramid and Blloku.", stops: ["Bunk'Art", "Pyramid of Tirana", "Blloku streets"] },
      { slug: "tirana-berat-belshi", title: "Berat UNESCO Town & Belshi Lakes Day Excursion", hours: 9, duration: "9h", price: 54, image: "jeep", category: "culture", summary: "The white town of Berat and the lakes at Belshi.", stops: ["Berat old quarters", "Castle hill viewpoint", "Belshi lakes"] },
    ]),
  },
  {
    id: "kotor-budva",
    code: "KOTOR-BUDVA",
    city: "Kotor & Budva",
    country: "Montenegro",
    iso: "ME",
    tours: place("kotor-budva", "KOTOR-BUDVA", "Kotor & Budva", "Montenegro", "ME", [
      { slug: "kotor-perast-boat", title: "Bay of Kotor, Perast & Our Lady of the Rocks Boat Tour", hours: 6, duration: "6h", price: 47, image: "relax", category: "cruise", summary: "A boat day on the bay with a stop in Perast.", stops: ["Kotor bay departure", "Our Lady of the Rocks", "Perast waterfront"] },
      { slug: "kotor-lovcen-cetinje", title: "Lovcen National Park, Njegusi & Cetinje Mountain Tour", hours: 7, duration: "7h", price: 56, image: "jeep", category: "nature", summary: "The mountain park, the village of Njegusi and old Cetinje.", stops: ["Lovcen viewpoint", "Njegusi", "Cetinje old capital"] },
      { slug: "kotor-durmitor-tara", title: "Durmitor Canyon & Tara Bridge Full-Day Adventure", hours: 12, duration: "12h", price: 84, image: "hike", category: "adventure", summary: "A long day to the canyon and the Tara bridge.", stops: ["Durmitor approach", "Tara canyon viewpoint", "Bridge stop and short walk"] },
    ]),
  },
  {
    id: "yerevan",
    code: "YEREVAN",
    city: "Yerevan",
    country: "Armenia",
    iso: "AM",
    tours: place("yerevan", "YEREVAN", "Yerevan", "Armenia", "AM", [
      { slug: "yerevan-sevan-dilijan", title: "Lake Sevan, Dilijan & Haghartsin Nature Tour", hours: 9, duration: "9h", price: 44, image: "hike", category: "nature", summary: "The lake, the forest town and a mountain monastery.", stops: ["Lake Sevan shore", "Dilijan old streets", "Haghartsin monastery"] },
      { slug: "yerevan-garni-geghard", title: "Garni Temple, Geghard Monastery & Symphony of Stones", hours: 6, duration: "6h", price: 39, image: "cave", category: "culture", summary: "The temple, the rock monastery and the basalt cliffs.", stops: ["Garni temple", "Symphony of Stones", "Geghard monastery"] },
      { slug: "yerevan-tatev-khor-virap", title: "Tatev Cable Car & Khor Virap Monastery Day Trip", hours: 12, duration: "12h", price: 62, image: "jeep", category: "culture", summary: "A long southern day with the cable car and the monastery by the mountain.", stops: ["Khor Virap", "Drive south", "Tatev cable car and monastery"] },
    ]),
  },
  {
    id: "istanbul",
    code: "ISTANBUL",
    city: "Istanbul",
    country: "Turkey",
    iso: "TR",
    tours: place("istanbul", "ISTANBUL", "Istanbul", "Turkey", "TR", [
      { slug: "istanbul-sultanahmet", title: "Sultanahmet, Hagia Sophia & Grand Bazaar Guided Tour", hours: 5, duration: "5h", price: 55, image: "cave", category: "culture", summary: "The historic peninsula with a guide through the main monuments and the bazaar.", stops: ["Hagia Sophia", "Sultanahmet square", "Grand Bazaar"] },
      { slug: "istanbul-bosphorus", title: "Bosphorus Strait Cruise & Two Continents Tour", hours: 4, duration: "4h", price: 38, image: "relax", category: "cruise", summary: "A strait cruise with time on both the European and Asian shores.", stops: ["Bosphorus cruise", "Asian-shore landing", "European-shore return"] },
      { slug: "istanbul-princes-islands", title: "Princes' Islands Ferry & Cycling/Car-Free Escape", hours: 7, duration: "7h", price: 42, image: "active", category: "adventure", summary: "A ferry to the islands and a car-free ride along the shore.", stops: ["Ferry from the city", "Island bike or electric-cart loop", "Waterfront break"] },
      { slug: "istanbul-dolmabahce-karakoy", title: "Dolmabahce Palace & Karakoy Modern Walk", hours: 4, duration: "4h", price: 49, image: "cave", category: "city", summary: "The palace on the water and a walk through Karakoy.", stops: ["Dolmabahce Palace", "Waterfront promenade", "Karakoy streets"] },
    ]),
  },
  {
    id: "dubai",
    code: "DUBAI",
    city: "Dubai",
    country: "United Arab Emirates",
    iso: "AE",
    tours: place("dubai", "DUBAI", "Dubai", "United Arab Emirates", "AE", [
      { slug: "dubai-desert-safari", title: "Desert Safari, Dune Bashing, Camel Ride & Camp Dinner", hours: 6, duration: "6h", price: 65, image: "jeep", category: "adventure", summary: "An evening in the dunes with a camp dinner.", stops: ["Dune drive", "Camel ride", "Camp dinner"] },
      { slug: "dubai-creek-fahidi", title: "Old Dubai Creek, Gold Souk & Al Fahidi Heritage Tour", hours: 4, duration: "4h", price: 36, image: "cave", category: "culture", summary: "The creek, the gold souk and the heritage quarter.", stops: ["Dubai Creek crossing", "Gold Souk", "Al Fahidi"] },
      { slug: "dubai-marina-yacht", title: "Dubai Marina Yacht Cruise & Skyline Tour", hours: 3, duration: "3h", price: 48, image: "relax", category: "cruise", summary: "A short yacht cruise along the marina skyline.", stops: ["Marina boarding", "Skyline cruise", "Return to the marina"] },
      { slug: "dubai-abu-dhabi-louvre", title: "Abu Dhabi Sheikh Zayed Mosque & Louvre Day Trip", hours: 9, duration: "9h", price: 88, image: "cave", category: "culture", summary: "A day in Abu Dhabi for the mosque and the museum.", stops: ["Sheikh Zayed Grand Mosque", "Louvre Abu Dhabi", "Return to Dubai"] },
    ]),
  },
  {
    id: "cairo-giza",
    code: "CAIRO-GIZA",
    city: "Cairo & Giza",
    country: "Egypt",
    iso: "EG",
    tours: place("cairo-giza", "CAIRO-GIZA", "Cairo & Giza", "Egypt", "EG", [
      { slug: "cairo-giza-saqqara", title: "Giza Pyramids, Sphinx & Saqqara Step Pyramid Tour", hours: 6, duration: "6h", price: 59, image: "jeep", category: "culture", summary: "The plateau, the Sphinx and the older step pyramid.", stops: ["Giza plateau", "Sphinx", "Saqqara"] },
      { slug: "cairo-museum-islamic", title: "Grand Egyptian Museum & Islamic Cairo Walking Tour", hours: 6, duration: "6h", price: 54, image: "cave", category: "culture", summary: "The museum in the morning and the historic streets after.", stops: ["Grand Egyptian Museum", "Islamic Cairo lanes", "A historic gate or mosque courtyard"] },
      { slug: "cairo-nile-felucca", title: "Nile Sunset Felucca Sail & Old Cairo Tour", hours: 3, duration: "3h", price: 32, image: "relax", category: "cruise", summary: "A felucca at sunset and a short walk in old Cairo.", stops: ["Old Cairo stop", "Felucca boarding", "Sunset sail"] },
    ]),
  },
  {
    id: "paphos-limassol",
    code: "PAPHOS-LIMASSOL",
    city: "Paphos & Limassol",
    country: "Cyprus",
    iso: "CY",
    tours: place("paphos-limassol", "PAPHOS-LIMASSOL", "Paphos & Limassol", "Cyprus", "CY", [
      { slug: "cyprus-akamas-blue-lagoon", title: "Akamas Peninsula, Blue Lagoon & Baths of Aphrodite Tour", hours: 7, duration: "7h", price: 57, image: "active", category: "nature", summary: "The peninsula, a swim stop and the baths trail.", stops: ["Akamas coast", "Blue Lagoon", "Baths of Aphrodite"] },
      { slug: "cyprus-kourion-troodos", title: "Kourion Ruins, Omodos Village & Troodos Mountains", hours: 8, duration: "8h", price: 53, image: "hike", category: "culture", summary: "Ruins on the cliff, a wine village and the mountain road.", stops: ["Kourion", "Omodos", "Troodos viewpoint"] },
      { slug: "cyprus-paphos-sunset", title: "Paphos Archaeological Park & Coastal Sunset Walk", hours: 3.5, duration: "3.5h", price: 31, image: "relax", category: "city", summary: "Mosaics in the park and a walk along the coast at sunset.", stops: ["Paphos Archaeological Park", "Harbor", "Coastal sunset walk"] },
    ]),
  },
  {
    id: "lisbon",
    code: "LISBON",
    city: "Lisbon",
    country: "Portugal",
    iso: "PT",
    tours: place("lisbon", "LISBON", "Lisbon", "Portugal", "PT", [
      { slug: "lisbon-sintra-cascais", title: "Sintra Palaces, Cabo da Roca & Cascais Day Trip", hours: 9, duration: "9h", price: 72, image: "hike", category: "culture", summary: "Palaces, the western cape and the Cascais bay.", stops: ["Sintra palace grounds", "Cabo da Roca", "Cascais"] },
      { slug: "lisbon-alfama-fado", title: "Alfama Tram, Miradouros & Fado Evening Walk", hours: 3.5, duration: "3.5h", price: 45, image: "relax", category: "food", summary: "Viewpoints, the tram quarter and an evening fado stop.", stops: ["Miradouro", "Alfama lanes", "Fado house"] },
      { slug: "lisbon-belem-tagus", title: "Belem Tower, Jeronimos & Tagus River Boat Tour", hours: 4, duration: "4h", price: 42, image: "active", category: "cruise", summary: "The riverside monuments and a short boat on the Tagus.", stops: ["Jerónimos", "Belém Tower", "Tagus boat"] },
    ]),
  },
  {
    id: "porto",
    code: "PORTO",
    city: "Porto",
    country: "Portugal",
    iso: "PT",
    tours: place("porto", "PORTO", "Porto", "Portugal", "PT", [
      { slug: "porto-douro-wine", title: "Douro Valley Wine Estates & River Cruise Day Trip", hours: 9, duration: "9h", price: 86, image: "relax", category: "food", summary: "Two estates in the valley and time on the river.", stops: ["Douro estate", "River cruise", "Second estate tasting"] },
      { slug: "porto-ribeira-cellars", title: "Ribeira, Livraria Lello & Port Wine Cellars Tour", hours: 4, duration: "4h", price: 46, image: "cave", category: "food", summary: "The riverfront, the bookshop street and a cellar.", stops: ["Ribeira", "Livraria Lello area", "Port wine cellar"] },
      { slug: "porto-aveiro-costa-nova", title: "Aveiro Canals & Costa Nova Striped Houses Tour", hours: 6, duration: "6h", price: 52, image: "active", category: "city", summary: "The canals and the striped houses on the coast.", stops: ["Aveiro canals", "Moliceiro boat when running", "Costa Nova houses"] },
    ]),
  },
  {
    id: "vienna",
    code: "VIENNA",
    city: "Vienna",
    country: "Austria",
    iso: "AT",
    tours: place("vienna", "VIENNA", "Vienna", "Austria", "AT", [
      { slug: "vienna-schonbrunn-ring", title: "Schonbrunn Palace, Hofburg & Imperial Ring Tour", hours: 4, duration: "4h", price: 64, image: "cave", category: "culture", summary: "The palace, the Hofburg quarter and the ring.", stops: ["Schönbrunn", "Hofburg", "Ringstrasse landmarks"] },
      { slug: "vienna-wachau-melk", title: "Wachau Valley Danube & Melk Abbey Day Trip", hours: 8.5, duration: "8.5h", price: 89, image: "relax", category: "culture", summary: "The abbey and the Danube valley villages.", stops: ["Melk Abbey", "Wachau valley stop", "Danube viewpoint"] },
      { slug: "vienna-coffee-naschmarkt", title: "Vienna Coffee Houses, Naschmarkt & Music Walk", hours: 3, duration: "3h", price: 43, image: "relax", category: "food", summary: "A coffee house, the market and a music-quarter walk.", stops: ["Classic coffee house", "Naschmarkt", "Music quarter"] },
    ]),
  },
  {
    id: "prague",
    code: "PRAGUE",
    city: "Prague",
    country: "Czechia",
    iso: "CZ",
    tours: place("prague", "PRAGUE", "Prague", "Czechia", "CZ", [
      { slug: "prague-castle-charles", title: "Prague Castle, Charles Bridge & Old Town Square Tour", hours: 4, duration: "4h", price: 44, image: "cave", category: "culture", summary: "The castle hill, the bridge and the old square with a guide.", stops: ["Prague Castle", "Charles Bridge", "Old Town Square"] },
      { slug: "prague-cesky-krumlov", title: "Cesky Krumlov UNESCO Town Full-Day Excursion", hours: 10, duration: "10h", price: 78, image: "hike", category: "culture", summary: "A full day in the riverside UNESCO town.", stops: ["Coach south", "Castle and old town", "River bend viewpoint"] },
      { slug: "prague-karlovy-vary", title: "Karlovy Vary Spa Colonnades Day Trip", hours: 9, duration: "9h", price: 66, image: "relax", category: "city", summary: "The spa colonnades and a walk along the hot springs.", stops: ["Spa colonnades", "Hot spring promenade", "Viewpoint above the town"] },
    ]),
  },
  {
    id: "budapest",
    code: "BUDAPEST",
    city: "Budapest",
    country: "Hungary",
    iso: "HU",
    tours: place("budapest", "BUDAPEST", "Budapest", "Hungary", "HU", [
      { slug: "budapest-castle-parliament", title: "Buda Castle, Fisherman's Bastion & Parliament Tour", hours: 4, duration: "4h", price: 42, image: "cave", category: "culture", summary: "The castle hill and the parliament from the river side.", stops: ["Buda Castle district", "Fisherman's Bastion", "Parliament viewpoint"] },
      { slug: "budapest-danube-night", title: "Danube River Night Cruise with Drinks & Panorama", hours: 2, duration: "2h", price: 31, image: "relax", category: "cruise", summary: "A short night cruise with a drink and the lit bridges.", stops: ["Evening boarding", "Bridge panorama", "Return to the pier"] },
      { slug: "budapest-szechenyi-ruins", title: "Szechenyi Thermal Baths & Ruin Bars Experience", hours: 4, duration: "4h", price: 49, image: "active", category: "city", summary: "The thermal baths and an evening walk through the ruin bars.", stops: ["Széchenyi Baths", "City park edge", "Ruin bar quarter"] },
    ]),
  },
  {
    id: "split-dubrovnik",
    code: "SPLIT-DUBROVNIK",
    city: "Split & Dubrovnik",
    country: "Croatia",
    iso: "HR",
    tours: place("split-dubrovnik", "SPLIT-DUBROVNIK", "Split & Dubrovnik", "Croatia", "HR", [
      { slug: "split-blue-cave-hvar", title: "Blue Cave, Hvar & Pakleni Islands Speedboat Tour", hours: 10, duration: "10h", price: 109, image: "active", category: "cruise", summary: "A speedboat day to the cave, Hvar and the Pakleni islands.", stops: ["Blue Cave when the sea allows", "Hvar town", "Pakleni islands swim stop"] },
      { slug: "split-krka-sibenik", title: "Krka Waterfalls & Sibenik Historic Day Excursion", hours: 8, duration: "8h", price: 67, image: "hike", category: "nature", summary: "The waterfalls and the old town of Sibenik.", stops: ["Krka boardwalks", "Waterfall viewpoints", "Sibenik old town"] },
      { slug: "dubrovnik-walls-sunset", title: "Dubrovnik Old Town Walls & Cable Car Sunset Tour", hours: 3.5, duration: "3.5h", price: 58, image: "relax", category: "city", summary: "The city walls and the cable car timed for the evening.", stops: ["Old town walls", "Stradun", "Cable car sunset viewpoint"] },
    ]),
  },
];

export function allDedicatedTours(): DedicatedTour[] {
  return LOCATIONS.flatMap((loc) => loc.tours);
}

export function dedicatedLocationOptions() {
  return LOCATIONS.map((loc) => ({
    id: loc.id,
    code: loc.code,
    city: loc.city,
    country: loc.country,
    countryIso2: loc.iso,
  }));
}

export function findDedicatedTour(slug: string): DedicatedTour | null {
  const key = slug.trim().toLowerCase();
  return allDedicatedTours().find((tour) => tour.slug === key || tour.id === key) ?? null;
}

export function toursToPublicCatalog(tours: DedicatedTour[]): { places: TourPlaceCard[]; tours: PublicTourOffer[] } {
  const options = dedicatedLocationOptions();
  const order = new Map(options.map((item, index) => [item.id, index]));
  const grouped = new Map<string, DedicatedTour[]>();
  for (const tour of tours) {
    const list = grouped.get(tour.locationId) || [];
    list.push(tour);
    grouped.set(tour.locationId, list);
  }
  const places: TourPlaceCard[] = [...grouped.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([id, list]) => {
      const loc = options.find((item) => item.id === id);
      const code = loc?.code || id.toUpperCase();
      return {
        code,
        label: list[0]?.locationName || loc?.city || id,
        country: list[0]?.countryName || loc?.country || "",
        countryIso2: list[0]?.countryIso2 || loc?.countryIso2 || "",
        kind: "city" as const,
        imageUrl: list[0]?.imageUrls[0] || "/images/tours/tour-hike.webp",
        tourCount: list.length,
        keys: [code, id],
      };
    });
  const offers: PublicTourOffer[] = tours.map((tour) => {
    const loc = options.find((item) => item.id === tour.locationId);
    return {
      id: tour.slug,
      slug: tour.slug,
      title: tour.title,
      summary: tour.summary,
      dayCount: 1,
      durationLabel: tour.durationLabel,
      imageUrl: tour.imageUrls[0] || "/images/tours/tour-hike.webp",
      priceFromEur: tour.priceEur,
      priceEur: tour.priceEur,
      pricePerPerson: true,
      groupSize: tour.groupSize,
      minPeople: tour.minPeople,
      placeCodes: [loc?.code || tour.locationId.toUpperCase(), tour.locationId],
    };
  });
  return { places, tours: offers };
}

export function dedicatedPublicCatalog(): { places: TourPlaceCard[]; tours: PublicTourOffer[] } {
  const places: TourPlaceCard[] = LOCATIONS.map((loc) => ({
    code: loc.code,
    label: loc.city,
    country: loc.country,
    countryIso2: loc.iso,
    kind: "city" as const,
    imageUrl: loc.tours[0]?.imageUrls[0] || IMG.hike,
    tourCount: loc.tours.length,
    keys: [loc.code, loc.id],
  }));
  const tours: PublicTourOffer[] = allDedicatedTours().map((tour) => ({
    id: tour.slug,
    slug: tour.slug,
    title: tour.title,
    summary: tour.summary,
    dayCount: Math.max(1, Math.round(tour.durationHours / 24)),
    durationLabel: tour.durationLabel,
    imageUrl: tour.imageUrls[0] || IMG.hike,
    priceFromEur: tour.priceEur,
    priceEur: tour.priceEur,
    pricePerPerson: true,
    groupSize: tour.groupSize,
    minPeople: tour.minPeople,
    placeCodes: [LOCATIONS.find((loc) => loc.id === tour.locationId)?.code || tour.locationId.toUpperCase()],
  }));
  return { places, tours };
}

export function emptyDedicatedTour(locationId = "tbilisi"): DedicatedTour {
  const loc = LOCATIONS.find((item) => item.id === locationId) || LOCATIONS[1];
  return makeTour(
    { id: loc.id, code: loc.code, city: loc.city, country: loc.country, iso: loc.iso, langs: LANGS[loc.iso] || ["English"] },
    {
      slug: "",
      title: "",
      hours: 4,
      duration: "4h",
      price: 40,
      image: "hike",
      category: "city",
      summary: "",
      stops: ["First stop"],
    },
  );
}
